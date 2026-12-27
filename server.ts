import "dotenv/config";
import express from "express";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === "production";

const ALLOWED_MODELS = new Set(["gemini-helium", "gemini-3.5-flash-lite"]);
const ALLOWED_THINKING = new Set(["minimal", "low", "medium", "high"]);

const DEFAULT_SYSTEM_INSTRUCTION =
  "Ты — дружелюбный, точный и полезный AI-ассистент Gemini Chat. Отвечай ясно, структурированно и на языке пользователя (по умолчанию на русском). Используй Markdown для списков, таблиц и блоков кода с указанием языка.";

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw Object.assign(
      new Error(
        "API-ключ Gemini не обнаружен на сервере. Проверьте параметр GEMINI_API_KEY в разделе Settings > Secrets."
      ),
      { status: 503, code: "MISSING_API_KEY" }
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

interface IncomingAttachment {
  name?: string;
  mimeType: string;
  data: string; // raw base64 without data URL prefix, OR utf8 text when isText is true
  isText?: boolean;
}

interface IncomingMessage {
  role: "user" | "assistant";
  text: string;
  attachments?: IncomingAttachment[];
}

interface GroundingSource {
  url: string;
  title?: string;
}

function formatApiError(err: unknown): { status: number; code: string; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  const statusHint =
    typeof err === "object" && err !== null && "status" in err && typeof (err as { status?: unknown }).status === "number"
      ? (err as { status: number }).status
      : 0;

  if (typeof err === "object" && err !== null && "code" in err && (err as { code?: unknown }).code === "MISSING_API_KEY") {
    return { status: 503, code: "MISSING_API_KEY", message: raw };
  }

  if (
    statusHint === 403 ||
    lower.includes("permission_denied") ||
    lower.includes("api_key_invalid") ||
    lower.includes("invalid api key")
  ) {
    return {
      status: 403,
      code: "API_KEY_INVALID",
      message:
        "Ошибка авторизации API-ключа. Проверьте или выберите действующий ключ в панели Settings > Secrets.",
    };
  }

  if (statusHint === 429 || lower.includes("resource_exhausted") || lower.includes("quota")) {
    return {
      status: 429,
      code: "RESOURCE_EXHAUSTED",
      message:
        "Превышен лимит запросов для текущего ключа. Подождите немного или переключитесь на более лёгкую модель.",
    };
  }

  if (statusHint === 404 || lower.includes("not_found")) {
    return {
      status: 404,
      code: "NOT_FOUND",
      message: "Выбранная модель сейчас недоступна. Попробуйте переключиться на Gemini Helium.",
    };
  }

  return {
    status: statusHint >= 400 && statusHint < 600 ? statusHint : 500,
    code: "UPSTREAM_ERROR",
    message: raw || "Не удалось получить ответ от сервиса Gemini. Попробуйте ещё раз.",
  };
}

function buildContentBlocks(msg: IncomingMessage): Array<Record<string, unknown>> {
  const blocks: Array<Record<string, unknown>> = [];

  if (Array.isArray(msg.attachments)) {
    for (const att of msg.attachments) {
      if (!att || !att.data || !att.mimeType) continue;
      if (att.isText) {
        const label = att.name ? `Файл «${att.name}»:` : "Прикреплённый файл:";
        blocks.push({
          type: "text",
          text: `${label}\n\`\`\`\n${att.data}\n\`\`\``,
        });
      } else if (att.mimeType.startsWith("image/")) {
        blocks.push({
          type: "image",
          mime_type: att.mimeType,
          data: att.data,
        });
      } else if (att.mimeType === "application/pdf") {
        blocks.push({
          type: "document",
          mime_type: att.mimeType,
          data: att.data,
        });
      } else if (att.mimeType.startsWith("audio/")) {
        blocks.push({
          type: "audio",
          mime_type: att.mimeType,
          data: att.data,
        });
      } else if (att.mimeType.startsWith("video/")) {
        blocks.push({
          type: "video",
          mime_type: att.mimeType,
          data: att.data,
        });
      } else {
        blocks.push({
          type: "document",
          mime_type: att.mimeType,
          data: att.data,
        });
      }
    }
  }

  const trimmed = (msg.text ?? "").trim();
  if (trimmed) {
    blocks.push({ type: "text", text: trimmed });
  } else if (blocks.length > 0) {
    blocks.push({ type: "text", text: "Проанализируй прикреплённые материалы." });
  }

  return blocks;
}

function extractSourcesFromSteps(steps: unknown, target: Map<string, GroundingSource>) {
  if (!Array.isArray(steps)) return;
  for (const step of steps) {
    if (!step || typeof step !== "object") continue;
    const typed = step as {
      type?: string;
      content?: Array<{
        type?: string;
        annotations?: Array<{ type?: string; url?: string; title?: string }>;
      }>;
    };
    if (typed.type !== "model_output" || !Array.isArray(typed.content)) continue;
    for (const block of typed.content) {
      if (block?.type !== "text" || !Array.isArray(block.annotations)) continue;
      for (const ann of block.annotations) {
        if (ann?.type === "url_citation" && typeof ann.url === "string" && ann.url.startsWith("http")) {
          if (!target.has(ann.url)) {
            target.set(ann.url, {
              url: ann.url,
              title: typeof ann.title === "string" && ann.title.trim() ? ann.title.trim() : undefined,
            });
          }
        }
      }
    }
  }
}

function extractThoughtText(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    return value
      .filter((c): c is { type?: string; text?: string } => Boolean(c && typeof c === "object"))
      .filter((c) => c.type === "text" && typeof c.text === "string")
      .map((c) => c.text ?? "")
      .join("");
  }
  return "";
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "25mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      configured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.post("/api/title", async (req, res) => {
    try {
      const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
      if (!prompt) {
        res.status(400).json({ error: "Пустой запрос" });
        return;
      }

      const ai = getClient();
      const interaction = await ai.interactions.create({
        model: "gemini-3.5-flash-lite",
        input: `Сформулируй очень короткий заголовок чата (от 2 до 5 слов, без кавычек, без точки в конце) на языке следующего сообщения пользователя:\n\n${prompt.slice(0, 600)}`,
        system_instruction: "Отвечай только самим коротким заголовком без пояснений и кавычек.",
        generation_config: { thinking_level: "minimal" },
        store: false,
      });

      const title = (interaction.output_text ?? "")
        .replace(/^["'«»]+|["'«».,:;!?]+$/g, "")
        .trim()
        .slice(0, 60);

      res.json({ title: title || prompt.slice(0, 42) });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  app.post("/api/chat", async (req, res) => {
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();

    let closed = false;
    res.on("close", () => {
      if (!res.writableEnded) {
        closed = true;
      }
    });

    const keepalive = setInterval(() => {
      if (!closed && !res.writableEnded) {
        res.write(": keepalive\n\n");
      }
    }, 12_000);

    const sendEvent = (payload: Record<string, unknown>) => {
      if (closed || res.writableEnded) return;
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      const rawModel = typeof req.body?.model === "string" ? req.body.model : "gemini-3.5-flash-lite";
      const model = ALLOWED_MODELS.has(rawModel) ? rawModel : "gemini-3.5-flash-lite";

      const rawThinking =
        typeof req.body?.thinkingLevel === "string" ? req.body.thinkingLevel : undefined;
      let thinkingLevel: "minimal" | "low" | "medium" | "high" | undefined;
      if (model === "gemini-3.5-flash-lite") {
        thinkingLevel = "minimal";
      } else if (rawThinking && ALLOWED_THINKING.has(rawThinking)) {
        thinkingLevel = rawThinking as "minimal" | "low" | "medium" | "high";
      }

      const useSearch = Boolean(req.body?.useSearch);
      const customSystem =
        typeof req.body?.systemInstruction === "string" && req.body.systemInstruction.trim()
          ? req.body.systemInstruction.trim().slice(0, 4000)
          : DEFAULT_SYSTEM_INSTRUCTION;

      const messages: IncomingMessage[] = Array.isArray(req.body?.messages)
        ? req.body.messages.filter(
            (m: unknown): m is IncomingMessage =>
              Boolean(
                m &&
                  typeof m === "object" &&
                  ((m as IncomingMessage).role === "user" || (m as IncomingMessage).role === "assistant")
              )
          )
        : [];

      if (messages.length === 0) {
        sendEvent({ type: "error", code: "BAD_REQUEST", message: "Сообщение не может быть пустым." });
        res.end();
        return;
      }

      // Build stateless input array preserving multi-turn context
      let inputPayload: unknown;
      if (messages.length === 1 && messages[0].role === "user") {
        const blocks = buildContentBlocks(messages[0]);
        if (blocks.length === 1 && blocks[0].type === "text") {
          inputPayload = blocks[0].text;
        } else {
          inputPayload = blocks;
        }
      } else {
        const steps: Array<Record<string, unknown>> = [];
        for (const msg of messages) {
          if (msg.role === "user") {
            const blocks = buildContentBlocks(msg);
            if (blocks.length > 0) {
              steps.push({ type: "user_input", content: blocks });
            }
          } else {
            const txt = (msg.text ?? "").trim();
            if (txt) {
              steps.push({ type: "model_output", content: [{ type: "text", text: txt }] });
            }
          }
        }
        inputPayload = steps;
      }

      const ai = getClient();

      const requestParams: Record<string, unknown> = {
        model,
        input: inputPayload,
        system_instruction: customSystem,
        stream: true,
        store: false,
      };

      if (thinkingLevel) {
        requestParams.generation_config = { thinking_level: thinkingLevel };
      }

      if (useSearch) {
        requestParams.tools = [{ type: "google_search" }];
      }

      const stream = (await ai.interactions.create(
        requestParams as Parameters<typeof ai.interactions.create>[0]
      )) as unknown as AsyncIterable<Record<string, unknown>>;

      let fullText = "";
      let thoughtText = "";
      const sourcesMap = new Map<string, GroundingSource>();

      for await (const event of stream) {
        if (closed) break;
        const eventType = typeof event?.event_type === "string" ? event.event_type : "";

        if (eventType === "step.delta") {
          const delta = event.delta as Record<string, unknown> | undefined;
          if (!delta) continue;
          const deltaType = typeof delta.type === "string" ? delta.type : "";
          if (deltaType === "text" && typeof delta.text === "string" && delta.text) {
            fullText += delta.text;
            sendEvent({ type: "delta", text: delta.text });
          } else if (deltaType === "thought_summary") {
            const chunk = extractThoughtText(delta.content ?? delta.text ?? delta.summary);
            if (chunk) {
              thoughtText += chunk;
              sendEvent({ type: "thought", text: chunk });
            }
          } else if (deltaType === "thought" && typeof delta.text === "string" && delta.text) {
            thoughtText += delta.text;
            sendEvent({ type: "thought", text: delta.text });
          }
        } else if (eventType === "step.stop") {
          const step = event.step as Record<string, unknown> | undefined;
          if (step) {
            extractSourcesFromSteps([step], sourcesMap);
            if (step.type === "thought" && !thoughtText) {
              const summaryChunk = extractThoughtText(step.summary);
              if (summaryChunk) {
                thoughtText += summaryChunk;
                sendEvent({ type: "thought", text: summaryChunk });
              }
            }
          }
        } else if (eventType === "interaction.completed") {
          const interaction = event.interaction as Record<string, unknown> | undefined;
          if (interaction) {
            extractSourcesFromSteps(interaction.steps, sourcesMap);
            if (!fullText && typeof interaction.output_text === "string" && interaction.output_text) {
              fullText = interaction.output_text;
              sendEvent({ type: "delta", text: fullText });
            }
          }
        }
      }

      const sources = Array.from(sourcesMap.values());
      if (sources.length > 0) {
        sendEvent({ type: "sources", sources });
      }
      sendEvent({ type: "done", fullText, thoughtText, sources });
      if (!res.writableEnded) {
        res.end();
      }
    } catch (err) {
      const formatted = formatApiError(err);
      console.error("[/api/chat]", formatted.code, err);
      sendEvent({
        type: "error",
        code: formatted.code,
        message: formatted.message,
      });
      if (!res.writableEnded) {
        res.end();
      }
    } finally {
      clearInterval(keepalive);
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
