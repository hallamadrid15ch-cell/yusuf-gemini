import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  Check,
  ChevronDown,
  Code2,
  FileSearch,
  Globe,
  PanelLeft,
  PenLine,
  Plus,
} from "lucide-react";
import {
  Attachment,
  ChatMessage,
  Conversation,
  DEFAULT_SYSTEM_INSTRUCTION,
  GroundingSource,
  MODEL_OPTIONS,
  ModelId,
  ThinkingLevel,
} from "./types/chat";
import {
  createId,
  exportConversationMarkdown,
  loadConversations,
  loadGlobalSystemPrompt,
  loadTheme,
  saveConversations,
  saveGlobalSystemPrompt,
  saveTheme,
  ThemeMode,
} from "./utils/storage";
import { Sidebar } from "./components/Sidebar";
import { MessageItem } from "./components/MessageItem";
import { Composer } from "./components/Composer";
import { InstructionsModal } from "./components/InstructionsModal";
import { GeminiMark } from "./components/GeminiMark";

interface StarterCard {
  title: string;
  subtitle: string;
  prompt?: string;
  enableSearch?: boolean;
  openFilePicker?: boolean;
  icon: typeof Code2;
}

const STARTER_CARDS: StarterCard[] = [
  {
    title: "Написать и разобрать код",
    subtitle: "Создам функцию, найду ошибку или объясню архитектуру",
    prompt: "Напиши чистый пример REST API на TypeScript с Express и валидацией входных данных",
    icon: Code2,
  },
  {
    title: "Составить текст или план",
    subtitle: "Письмо, резюме, структура презентации или план обучения",
    prompt: "Составь подробный план изучения английского языка с уровня B1 до B2 на 3 месяца",
    icon: PenLine,
  },
  {
    title: "Найти свежие данные в сети",
    subtitle: "Поиск актуальных событий, фактов и сравнений со ссылками",
    prompt: "Какие ключевые технологические тренды выделяют в этом году? Дай краткий обзор со ссылками",
    enableSearch: true,
    icon: Globe,
  },
  {
    title: "Разобрать файл или фото",
    subtitle: "Загрузите изображение, PDF, таблицу или исходный код",
    openFilePicker: true,
    icon: FileSearch,
  },
];

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [conversations, setConversations] = useState<Conversation[]>(() => loadConversations());
  const [activeId, setActiveId] = useState<string | null>(() => {
    const initial = loadConversations();
    return initial.length > 0 ? [...initial].sort((a, b) => b.updatedAt - a.updatedAt)[0].id : null;
  });
  const [globalSystemPrompt, setGlobalSystemPrompt] = useState<string>(() =>
    loadGlobalSystemPrompt()
  );

  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true
  );
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [instructionsOpen, setInstructionsOpen] = useState(false);

  const [draft, setDraft] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [selectedModel, setSelectedModel] = useState<ModelId>("gemini-3.5-flash-lite");
  const [thinkingLevel, setThinkingLevel] = useState<ThinkingLevel>("low");
  const [useSearch, setUseSearch] = useState(false);

  const [streamingConvId, setStreamingConvId] = useState<string | null>(null);
  const [streamingMsgId, setStreamingMsgId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef(true);
  const modelMenuRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [conversations, activeId]
  );

  const isStreaming = Boolean(streamingConvId && streamingConvId === activeId);
  const currentModelOption =
    MODEL_OPTIONS.find((m) => m.id === selectedModel) ?? MODEL_OPTIONS[0];

  // Sync theme to document root & localStorage
  useEffect(() => {
    saveTheme(theme);
  }, [theme]);

  // Persist conversations
  useEffect(() => {
    saveConversations(conversations);
  }, [conversations]);

  // Keep model & thinking synced when switching existing conversation
  useEffect(() => {
    if (activeConversation) {
      setSelectedModel(activeConversation.model);
      setThinkingLevel(activeConversation.thinkingLevel);
    }
  }, [activeId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Close model dropdown on outside click
  useEffect(() => {
    if (!modelMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (modelMenuRef.current && !modelMenuRef.current.contains(e.target as Node)) {
        setModelMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [modelMenuOpen]);

  // Stop speech synthesis on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      window.speechSynthesis?.cancel();
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), 4000);
  }, []);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
  }, []);

  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const near = distance < 140;
    isNearBottomRef.current = near;
    setShowScrollBottom(distance > 280);
  }, []);

  // Auto-scroll when messages update and user is near bottom
  useEffect(() => {
    if (isNearBottomRef.current) {
      scrollToBottom("auto");
    }
  }, [activeConversation?.messages, scrollToBottom]);

  const stopGeneration = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreamingConvId(null);
    setStreamingMsgId(null);
  }, []);

  const handleNewChat = useCallback(() => {
    if (isStreaming) {
      stopGeneration();
    }
    window.speechSynthesis?.cancel();
    setSpeakingId(null);
    setActiveId(null);
    setDraft("");
    setAttachments([]);
    isNearBottomRef.current = true;
    setShowScrollBottom(false);
  }, [isStreaming, stopGeneration]);

  const handleToggleSpeak = useCallback(
    (msg: ChatMessage) => {
      const synth = window.speechSynthesis;
      if (!synth) {
        showNotice("Озвучивание текста не поддерживается в этом браузере.");
        return;
      }

      if (speakingId === msg.id) {
        synth.cancel();
        setSpeakingId(null);
        return;
      }

      synth.cancel();
      const plainText = msg.text
        .replace(/```[\s\S]*?```/g, "блок кода опущен")
        .replace(/[#*_`>~]/g, "")
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .trim();

      if (!plainText) return;
      const utterance = new SpeechSynthesisUtterance(plainText);
      utterance.lang = "ru-RU";
      utterance.rate = 1.02;
      utterance.onend = () => setSpeakingId(null);
      utterance.onerror = () => setSpeakingId(null);
      setSpeakingId(msg.id);
      synth.speak(utterance);
    },
    [speakingId, showNotice]
  );

  const generateChatTitle = useCallback(async (convId: string, prompt: string) => {
    try {
      const res = await fetch("/api/title", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { title?: string };
      if (data.title) {
        setConversations((prev) =>
          prev.map((c) => (c.id === convId ? { ...c, title: data.title! } : c))
        );
      }
    } catch {
      // title generation is optional
    }
  }, []);

  const streamAssistantReply = useCallback(
    async (
      convId: string,
      historyMessages: ChatMessage[],
      model: ModelId,
      level: ThinkingLevel,
      searchEnabled: boolean,
      systemPrompt: string,
      isFirstTurn: boolean,
      firstUserPrompt: string
    ) => {
      const assistantMsgId = createId();
      const placeholder: ChatMessage = {
        id: assistantMsgId,
        role: "assistant",
        text: "",
        thoughtText: "",
        sources: [],
        createdAt: Date.now(),
        model,
        usedSearch: searchEnabled,
      };

      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                messages: [...historyMessages, placeholder],
                updatedAt: Date.now(),
                model,
                thinkingLevel: level,
              }
            : c
        )
      );

      setStreamingConvId(convId);
      setStreamingMsgId(assistantMsgId);
      isNearBottomRef.current = true;

      const controller = new AbortController();
      abortRef.current = controller;

      const payloadMessages = historyMessages
        .filter((m) => !m.isError)
        .map((m) => ({
          role: m.role,
          text: m.text,
          attachments: m.attachments
            ?.filter((a) => Boolean(a.data))
            .map((a) => ({
              name: a.name,
              mimeType: a.mimeType,
              data: a.data,
              isText: a.isText,
            })),
        }));

      try {
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model,
            thinkingLevel: level,
            useSearch: searchEnabled,
            systemInstruction: systemPrompt || DEFAULT_SYSTEM_INSTRUCTION,
            messages: payloadMessages,
          }),
          signal: controller.signal,
        });

        if (!response.ok || !response.body) {
          let errText = `Ошибка сервера (${response.status})`;
          try {
            const errJson = (await response.json()) as { message?: string; error?: string };
            errText = errJson.message || errJson.error || errText;
          } catch {
            // ignore
          }
          throw new Error(errText);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buffer = "";
        let accumulatedText = "";
        let accumulatedThought = "";
        let accumulatedSources: GroundingSource[] = [];
        let gotError = false;
        let errorText = "";

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const parts = buffer.split("\n\n");
          buffer = parts.pop() || "";

          for (const part of parts) {
            const line = part.trim();
            if (!line.startsWith("data:")) continue;
            const jsonStr = line.slice(5).trim();
            if (!jsonStr) continue;

            try {
              const evt = JSON.parse(jsonStr) as {
                type: string;
                text?: string;
                sources?: GroundingSource[];
                message?: string;
                fullText?: string;
                thoughtText?: string;
              };

              if (evt.type === "delta" && evt.text) {
                accumulatedText += evt.text;
                const snapshotText = accumulatedText;
                setConversations((prev) =>
                  prev.map((c) =>
                    c.id === convId
                      ? {
                          ...c,
                          messages: c.messages.map((m) =>
                            m.id === assistantMsgId ? { ...m, text: snapshotText } : m
                          ),
                          updatedAt: Date.now(),
                        }
                      : c
                  )
                );
              } else if (evt.type === "thought" && evt.text) {
                accumulatedThought += evt.text;
                const snapshotThought = accumulatedThought;
                setConversations((prev) =>
                  prev.map((c) =>
                    c.id === convId
                      ? {
                          ...c,
                          messages: c.messages.map((m) =>
                            m.id === assistantMsgId ? { ...m, thoughtText: snapshotThought } : m
                          ),
                        }
                      : c
                  )
                );
              } else if (evt.type === "sources" && Array.isArray(evt.sources)) {
                accumulatedSources = evt.sources;
                setConversations((prev) =>
                  prev.map((c) =>
                    c.id === convId
                      ? {
                          ...c,
                          messages: c.messages.map((m) =>
                            m.id === assistantMsgId ? { ...m, sources: accumulatedSources } : m
                          ),
                        }
                      : c
                  )
                );
              } else if (evt.type === "error") {
                gotError = true;
                errorText = evt.message || "Не удалось получить ответ.";
              } else if (evt.type === "done") {
                if (typeof evt.fullText === "string" && evt.fullText && !accumulatedText) {
                  accumulatedText = evt.fullText;
                }
                if (typeof evt.thoughtText === "string" && evt.thoughtText && !accumulatedThought) {
                  accumulatedThought = evt.thoughtText;
                }
                if (Array.isArray(evt.sources) && evt.sources.length > 0) {
                  accumulatedSources = evt.sources;
                }
              }
            } catch {
              // ignore malformed SSE chunk
            }
          }
        }

        if (gotError) {
          setConversations((prev) =>
            prev.map((c) =>
              c.id === convId
                ? {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === assistantMsgId
                        ? {
                            ...m,
                            isError: true,
                            errorMessage: errorText,
                          }
                        : m
                    ),
                  }
                : c
            )
          );
        } else {
          setConversations((prev) =>
            prev.map((c) =>
              c.id === convId
                ? {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === assistantMsgId
                        ? {
                            ...m,
                            text: accumulatedText,
                            thoughtText: accumulatedThought || undefined,
                            sources: accumulatedSources,
                          }
                        : m
                    ),
                    updatedAt: Date.now(),
                  }
                : c
            )
          );

          if (isFirstTurn && firstUserPrompt.trim() && accumulatedText.trim()) {
            void generateChatTitle(convId, firstUserPrompt);
          }
        }
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") {
          // User stopped generation intentionally
          return;
        }
        const message =
          err instanceof Error ? err.message : "Ошибка соединения с сервером. Попробуйте ещё раз.";
        setConversations((prev) =>
          prev.map((c) =>
            c.id === convId
              ? {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id === assistantMsgId
                      ? { ...m, isError: true, errorMessage: message }
                      : m
                  ),
                }
              : c
          )
        );
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setStreamingConvId((prev) => (prev === convId ? null : prev));
        setStreamingMsgId((prev) => (prev === assistantMsgId ? null : prev));
      }
    },
    [generateChatTitle]
  );

  const sendMessage = useCallback(
    (overrideText?: string, overrideSearch?: boolean) => {
      const text = (overrideText ?? draft).trim();
      const currentAttachments = overrideText !== undefined ? [] : attachments;
      const searchFlag = overrideSearch !== undefined ? overrideSearch : useSearch;

      if ((!text && currentAttachments.length === 0) || isStreaming) return;

      const userMsg: ChatMessage = {
        id: createId(),
        role: "user",
        text,
        attachments: currentAttachments.length > 0 ? currentAttachments : undefined,
        createdAt: Date.now(),
      };

      if (overrideText === undefined) {
        setDraft("");
        setAttachments([]);
      } else if (overrideSearch) {
        setUseSearch(true);
      }

      const now = Date.now();
      let convId = activeId;
      let isFirstTurn = false;
      let nextHistory: ChatMessage[] = [];
      let systemPrompt = globalSystemPrompt;

      if (!convId || !conversations.some((c) => c.id === convId)) {
        convId = createId();
        isFirstTurn = true;
        const fallbackTitle = text
          ? text.slice(0, 44) + (text.length > 44 ? "…" : "")
          : currentAttachments[0]?.name || "Новый диалог";
        nextHistory = [userMsg];
        const newConv: Conversation = {
          id: convId,
          title: fallbackTitle,
          messages: nextHistory,
          createdAt: now,
          updatedAt: now,
          model: selectedModel,
          thinkingLevel,
        };
        setConversations((prev) => [newConv, ...prev]);
        setActiveId(convId);
      } else {
        const existing = conversations.find((c) => c.id === convId)!;
        isFirstTurn = existing.messages.length === 0;
        nextHistory = [...existing.messages, userMsg];
        systemPrompt = existing.systemInstruction || globalSystemPrompt;
        setConversations((prev) =>
          prev.map((c) =>
            c.id === convId
              ? {
                  ...c,
                  messages: nextHistory,
                  updatedAt: now,
                  model: selectedModel,
                  thinkingLevel,
                }
              : c
          )
        );
      }

      void streamAssistantReply(
        convId,
        nextHistory,
        selectedModel,
        thinkingLevel,
        searchFlag,
        systemPrompt,
        isFirstTurn,
        text
      );
    },
    [
      draft,
      attachments,
      useSearch,
      isStreaming,
      activeId,
      conversations,
      globalSystemPrompt,
      selectedModel,
      thinkingLevel,
      streamAssistantReply,
    ]
  );

  const handleRegenerate = useCallback(() => {
    if (!activeConversation || isStreaming) return;
    const msgs = activeConversation.messages;
    if (msgs.length === 0) return;

    const lastUserIdx = [...msgs].reverse().findIndex((m) => m.role === "user");
    if (lastUserIdx === -1) return;
    const cutIdx = msgs.length - 1 - lastUserIdx;
    const truncated = msgs.slice(0, cutIdx + 1);
    const lastUserMsg = truncated[truncated.length - 1];

    void streamAssistantReply(
      activeConversation.id,
      truncated,
      selectedModel,
      thinkingLevel,
      useSearch,
      activeConversation.systemInstruction || globalSystemPrompt,
      false,
      lastUserMsg.text
    );
  }, [
    activeConversation,
    isStreaming,
    selectedModel,
    thinkingLevel,
    useSearch,
    globalSystemPrompt,
    streamAssistantReply,
  ]);

  const handleEditUserMessage = useCallback(
    (msgId: string, newText: string) => {
      if (!activeConversation || isStreaming) return;
      const idx = activeConversation.messages.findIndex((m) => m.id === msgId);
      if (idx === -1) return;
      const updatedUserMsg: ChatMessage = {
        ...activeConversation.messages[idx],
        text: newText,
        createdAt: Date.now(),
      };
      const truncated = [...activeConversation.messages.slice(0, idx), updatedUserMsg];

      void streamAssistantReply(
        activeConversation.id,
        truncated,
        selectedModel,
        thinkingLevel,
        useSearch,
        activeConversation.systemInstruction || globalSystemPrompt,
        idx === 0,
        newText
      );
    },
    [
      activeConversation,
      isStreaming,
      selectedModel,
      thinkingLevel,
      useSearch,
      globalSystemPrompt,
      streamAssistantReply,
    ]
  );

  const handleDeleteChat = useCallback(
    (id: string) => {
      if (streamingConvId === id) {
        stopGeneration();
      }
      setConversations((prev) => {
        const next = prev.filter((c) => c.id !== id);
        if (activeId === id) {
          const sorted = [...next].sort((a, b) => b.updatedAt - a.updatedAt);
          setActiveId(sorted[0]?.id ?? null);
        }
        return next;
      });
    },
    [activeId, streamingConvId, stopGeneration]
  );

  const handleRenameChat = useCallback((id: string, title: string) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, title, updatedAt: Date.now() } : c))
    );
  }, []);

  const handleTogglePin = useCallback((id: string) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, pinned: !c.pinned } : c))
    );
  }, []);

  const handleExportActive = useCallback(() => {
    if (!activeConversation) return;
    exportConversationMarkdown(activeConversation);
  }, [activeConversation]);

  const handleSaveGlobalInstruction = useCallback((next: string) => {
    setGlobalSystemPrompt(next);
    saveGlobalSystemPrompt(next);
    showNotice("Инструкции сохранены для всех диалогов.");
  }, [showNotice]);

  const messages = activeConversation?.messages ?? [];
  const lastAssistantId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === "assistant") return messages[i].id;
    }
    return null;
  }, [messages]);

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[#F8FAFD] text-[#1F1F1F] dark:bg-[#131314] dark:text-[#E3E3E3]">
      <Sidebar
        conversations={conversations}
        activeId={activeId}
        isOpen={sidebarOpen}
        onCloseMobile={() => {
          if (window.innerWidth < 1024) setSidebarOpen(false);
        }}
        onNewChat={handleNewChat}
        onSelectChat={(id) => {
          if (streamingConvId && streamingConvId !== id) {
            // allow switching cleanly; abort ongoing stream so UI stays predictable
            stopGeneration();
          }
          window.speechSynthesis?.cancel();
          setSpeakingId(null);
          setActiveId(id);
          isNearBottomRef.current = true;
        }}
        onDeleteChat={handleDeleteChat}
        onRenameChat={handleRenameChat}
        onTogglePin={handleTogglePin}
        onExportActive={handleExportActive}
        onOpenInstructions={() => setInstructionsOpen(true)}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === "dark" ? "light" : "dark"))}
      />

      {/* Main chat column */}
      <div className="relative flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-transparent px-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#444746] transition-colors hover:bg-[#E9EEF6] dark:text-[#C4C7C5] dark:hover:bg-[#232528]"
              title={sidebarOpen ? "Скрыть панель" : "Показать панель"}
              aria-label={sidebarOpen ? "Скрыть панель чатов" : "Показать панель чатов"}
            >
              <PanelLeft className="h-5 w-5" />
            </button>

            {/* Model selector */}
            <div ref={modelMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setModelMenuOpen((o) => !o)}
                className="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[15px] font-semibold tracking-tight text-[#1F1F1F] transition-colors hover:bg-[#E9EEF6] dark:text-[#E3E3E3] dark:hover:bg-[#232528] whitespace-nowrap shrink-0"
                aria-expanded={modelMenuOpen}
                aria-label="Выбор модели"
              >
                <span>{currentModelOption.name}</span>
                <ChevronDown className="h-4 w-4 text-[#5F6368] dark:text-[#9AA0A6]" />
              </button>

              {modelMenuOpen && (
                <div className="absolute left-0 top-12 z-30 w-72 rounded-2xl border border-[#DFE3EA] bg-white p-1.5 shadow-[0_14px_36px_rgba(15,23,42,0.12)] dark:border-[#323438] dark:bg-[#232528] dark:shadow-[0_14px_36px_rgba(0,0,0,0.45)]">
                  {MODEL_OPTIONS.map((opt) => {
                    const active = opt.id === selectedModel;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setSelectedModel(opt.id);
                          if (activeConversation) {
                            setConversations((prev) =>
                              prev.map((c) =>
                                c.id === activeConversation.id ? { ...c, model: opt.id } : c
                              )
                            );
                          }
                          setModelMenuOpen(false);
                        }}
                        className={`flex w-full items-start justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left transition-colors ${
                          active
                            ? "bg-[#EDF2FA] text-[#041E49] dark:bg-[#2F3642] dark:text-[#E3E3E3]"
                            : "text-[#3C4043] hover:bg-[#F4F7FB] dark:text-[#C4C7C5] dark:hover:bg-[#2C2E32]"
                        }`}
                      >
                        <div>
                          <div className="text-[13.5px] font-semibold">{opt.name}</div>
                          <div className="mt-0.5 text-[12px] leading-snug text-[#5F6368] dark:text-[#9AA0A6]">
                            {opt.description}
                          </div>
                        </div>
                        {active && (
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0B57D0] dark:text-[#A8C7FA]" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleNewChat}
              className="inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium text-[#444746] transition-colors hover:bg-[#E9EEF6] dark:text-[#C4C7C5] dark:hover:bg-[#232528] whitespace-nowrap shrink-0 lg:hidden"
              aria-label="Новый чат"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Новый чат</span>
            </button>
          </div>
        </header>

        {/* Scrollable message viewport or welcome screen */}
        <main
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="chat-scroll relative flex-1 overflow-y-auto"
        >
          {messages.length === 0 ? (
            <div className="mx-auto flex min-h-full w-full max-w-[780px] flex-col items-center justify-center px-5 py-10">
              <div className="mb-8 flex flex-col items-center text-center">
                <GeminiMark className="mb-5 h-11 w-11" />
                <h1 className="text-[clamp(1.9rem,4vw,2.75rem)] font-semibold leading-[1.15] tracking-[-0.025em] [text-wrap:balance]">
                  <span className="gemini-gradient-text">Чем помочь сегодня?</span>
                </h1>
                <p className="mt-3 max-w-md text-[15px] leading-relaxed text-[#5F6368] dark:text-[#9AA0A6]">
                  Спрашивайте о чём угодно, загружайте файлы и изображения или включайте поиск актуальной информации.
                </p>
              </div>

              <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
                {STARTER_CARDS.map((card) => {
                  const Icon = card.icon;
                  return (
                    <button
                      key={card.title}
                      type="button"
                      onClick={() => {
                        if (card.openFilePicker) {
                          fileInputRef.current?.click();
                          return;
                        }
                        if (card.prompt) {
                          sendMessage(card.prompt, card.enableSearch);
                        }
                      }}
                      className="group flex flex-col items-start rounded-2xl border border-[#E1E6EE] bg-white px-4.5 py-4 text-left transition-all duration-150 hover:border-[#C5D1E3] hover:bg-[#F4F7FC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B57D0] dark:border-[#2A2C30] dark:bg-[#1B1C1E] dark:hover:border-[#3E4248] dark:hover:bg-[#222427]"
                    >
                      <div className="mb-3 flex h-8 w-8 items-center justify-center rounded-xl bg-[#EDF2FA] text-[#0B57D0] transition-colors group-hover:bg-[#DCE7FA] dark:bg-[#262B36] dark:text-[#A8C7FA] dark:group-hover:bg-[#2F3747]">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="text-[14.5px] font-semibold text-[#1F1F1F] dark:text-[#E3E3E3]">
                        {card.title}
                      </div>
                      <div className="mt-1 text-[13px] leading-snug text-[#5F6368] dark:text-[#9AA0A6]">
                        {card.subtitle}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="mx-auto w-full max-w-[780px] space-y-8 px-4 pb-8 pt-4 sm:px-6">
              {messages.map((msg) => (
                <MessageItem
                  key={msg.id}
                  message={msg}
                  isLastAssistant={msg.id === lastAssistantId}
                  isStreaming={streamingMsgId === msg.id}
                  onRegenerate={msg.id === lastAssistantId ? handleRegenerate : undefined}
                  onEditUserMessage={
                    msg.role === "user" && !isStreaming ? handleEditUserMessage : undefined
                  }
                  speakingId={speakingId}
                  onToggleSpeak={handleToggleSpeak}
                />
              ))}
            </div>
          )}
        </main>

        {/* Scroll to bottom button */}
        {showScrollBottom && messages.length > 0 && (
          <button
            type="button"
            onClick={() => scrollToBottom("smooth")}
            className="absolute bottom-36 left-1/2 z-20 -translate-x-1/2 inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#DCE1E8] bg-white text-[#444746] shadow-md transition-colors hover:bg-[#F0F4F9] dark:border-[#34363B] dark:bg-[#232528] dark:text-[#E3E3E3] dark:hover:bg-[#2D3034]"
            aria-label="Прокрутить вниз"
            title="Вниз"
          >
            <ArrowDown className="h-4 w-4" />
          </button>
        )}

        {/* Toast notice */}
        {notice && (
          <div className="pointer-events-none fixed left-1/2 top-20 z-50 -translate-x-1/2 rounded-2xl bg-[#1F1F1F] px-4 py-2.5 text-[13px] font-medium text-white shadow-lg dark:bg-[#E3E3E3] dark:text-[#131314]">
            {notice}
          </div>
        )}

        {/* Sticky composer footer */}
        <footer className="shrink-0 bg-gradient-to-t from-[#F8FAFD] via-[#F8FAFD] to-transparent pt-2 dark:from-[#131314] dark:via-[#131314]">
          <Composer
            value={draft}
            onChange={setDraft}
            attachments={attachments}
            onAddAttachments={(incoming) => setAttachments((prev) => [...prev, ...incoming].slice(0, 8))}
            onRemoveAttachment={(id) =>
              setAttachments((prev) => prev.filter((a) => a.id !== id))
            }
            onSend={() => sendMessage()}
            onStop={stopGeneration}
            isStreaming={isStreaming}
            useSearch={useSearch}
            onToggleSearch={() => setUseSearch((v) => !v)}
            model={selectedModel}
            thinkingLevel={thinkingLevel}
            onChangeThinkingLevel={(level) => {
              setThinkingLevel(level);
              if (activeConversation) {
                setConversations((prev) =>
                  prev.map((c) =>
                    c.id === activeConversation.id ? { ...c, thinkingLevel: level } : c
                  )
                );
              }
            }}
            onNotice={showNotice}
            fileInputRef={fileInputRef}
          />
        </footer>
      </div>

      <InstructionsModal
        open={instructionsOpen}
        onClose={() => setInstructionsOpen(false)}
        globalInstruction={globalSystemPrompt}
        onSaveGlobal={handleSaveGlobalInstruction}
      />
    </div>
  );
}
