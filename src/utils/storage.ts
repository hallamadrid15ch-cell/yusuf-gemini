import { Attachment, Conversation, DEFAULT_SYSTEM_INSTRUCTION } from "../types/chat";

const CONVERSATIONS_KEY = "gemini-chat-conversations-v1";
const THEME_KEY = "gemini-chat-theme";
const SYSTEM_PROMPT_KEY = "gemini-chat-system-prompt-v1";

export type ThemeMode = "light" | "dark";

export function loadTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === "dark" || saved === "light") return saved;
    if (window.matchMedia("(prefers-color-scheme: dark)").matches) return "dark";
  } catch {
    // ignore storage errors
  }
  return "light";
}

export function saveTheme(theme: ThemeMode): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // ignore storage errors
  }
  const root = document.documentElement;
  if (theme === "dark") {
    root.classList.add("dark");
  } else {
    root.classList.remove("dark");
  }
}

export function loadGlobalSystemPrompt(): string {
  try {
    const saved = localStorage.getItem(SYSTEM_PROMPT_KEY);
    if (saved !== null) return saved;
  } catch {
    // ignore
  }
  return DEFAULT_SYSTEM_INSTRUCTION;
}

export function saveGlobalSystemPrompt(prompt: string): void {
  try {
    localStorage.setItem(SYSTEM_PROMPT_KEY, prompt);
  } catch {
    // ignore
  }
}

export function loadConversations(): Conversation[] {
  try {
    const raw = localStorage.getItem(CONVERSATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (c): c is Conversation =>
        Boolean(c && typeof c === "object" && typeof c.id === "string" && Array.isArray(c.messages))
    );
  } catch {
    return [];
  }
}

export function saveConversations(conversations: Conversation[]): void {
  try {
    // Strip heavy binary payloads (> 120 KB) before saving to avoid localStorage quota exhaustion
    const sanitized = conversations.map((conv) => ({
      ...conv,
      messages: conv.messages.map((msg) => ({
        ...msg,
        attachments: msg.attachments?.map((att) => {
          const tooBig = att.data.length > 120_000;
          if (tooBig && !att.isText) {
            return {
              ...att,
              data: "",
              previewUrl: undefined,
            };
          }
          return att;
        }),
      })),
    }));
    localStorage.setItem(CONVERSATIONS_KEY, JSON.stringify(sanitized));
  } catch {
    // If still over quota, strip all attachment data/previews and retry
    try {
      const lean = conversations.map((conv) => ({
        ...conv,
        messages: conv.messages.map((msg) => ({
          ...msg,
          attachments: msg.attachments?.map((att) => ({
            id: att.id,
            name: att.name,
            mimeType: att.mimeType,
            size: att.size,
            data: "",
            isText: att.isText,
          })),
        })),
      }));
      localStorage.setItem(CONVERSATIONS_KEY, JSON.stringify(lean));
    } catch {
      // ignore if storage unavailable
    }
  }
}

export function createId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

const TEXT_EXTENSIONS = [
  ".txt",
  ".md",
  ".csv",
  ".json",
  ".js",
  ".ts",
  ".tsx",
  ".jsx",
  ".py",
  ".html",
  ".css",
  ".xml",
  ".yaml",
  ".yml",
  ".sql",
  ".sh",
  ".log",
];

function isTextFile(file: File): boolean {
  if (file.type.startsWith("text/") || file.type === "application/json" || file.type === "application/xml") {
    return true;
  }
  const lower = file.name.toLowerCase();
  return TEXT_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export async function readFileAsAttachment(file: File): Promise<Attachment> {
  const MAX_SIZE = 15 * 1024 * 1024; // 15 MB
  if (file.size > MAX_SIZE) {
    throw new Error(`Файл «${file.name}» превышает лимит 15 МБ.`);
  }

  if (isTextFile(file)) {
    const text = await file.text();
    return {
      id: createId(),
      name: file.name,
      mimeType: file.type || "text/plain",
      size: file.size,
      data: text.slice(0, 100_000),
      isText: true,
    };
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(new Error(`Не удалось прочитать файл «${file.name}».`));
    reader.readAsDataURL(file);
  });

  const commaIdx = dataUrl.indexOf(",");
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const mimeType = file.type || "application/octet-stream";

  return {
    id: createId(),
    name: file.name,
    mimeType,
    size: file.size,
    data: base64,
    previewUrl: mimeType.startsWith("image/") ? dataUrl : undefined,
    isText: false,
  };
}

export function groupConversationsByDate(
  conversations: Conversation[]
): Array<{ label: string; items: Conversation[] }> {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;
  const startOfWeek = startOfToday - 6 * 24 * 60 * 60 * 1000;

  const pinned: Conversation[] = [];
  const today: Conversation[] = [];
  const yesterday: Conversation[] = [];
  const week: Conversation[] = [];
  const older: Conversation[] = [];

  const sorted = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt);

  for (const conv of sorted) {
    if (conv.pinned) {
      pinned.push(conv);
    } else if (conv.updatedAt >= startOfToday) {
      today.push(conv);
    } else if (conv.updatedAt >= startOfYesterday) {
      yesterday.push(conv);
    } else if (conv.updatedAt >= startOfWeek) {
      week.push(conv);
    } else {
      older.push(conv);
    }
  }

  const groups: Array<{ label: string; items: Conversation[] }> = [];
  if (pinned.length) groups.push({ label: "Закреплённые", items: pinned });
  if (today.length) groups.push({ label: "Сегодня", items: today });
  if (yesterday.length) groups.push({ label: "Вчера", items: yesterday });
  if (week.length) groups.push({ label: "За 7 дней", items: week });
  if (older.length) groups.push({ label: "Ранее", items: older });
  return groups;
}

export function exportConversationMarkdown(conv: Conversation): void {
  const lines: string[] = [`# ${conv.title}`, ""];
  for (const msg of conv.messages) {
    const roleLabel = msg.role === "user" ? "Вы" : "Gemini";
    lines.push(`## ${roleLabel}`);
    lines.push("");
    if (msg.attachments && msg.attachments.length > 0) {
      lines.push(`Прикреплённые файлы: ${msg.attachments.map((a) => a.name).join(", ")}`);
      lines.push("");
    }
    lines.push(msg.text || "");
    lines.push("");
    if (msg.sources && msg.sources.length > 0) {
      lines.push("Источники:");
      for (const s of msg.sources) {
        lines.push(`- [${s.title || s.url}](${s.url})`);
      }
      lines.push("");
    }
  }

  const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const safeName = conv.title.replace(/[^\p{L}\p{N}\s_-]/gu, "").trim().replace(/\s+/g, "-") || "chat";
  a.href = url;
  a.download = `${safeName}.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function getDomainLabel(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
