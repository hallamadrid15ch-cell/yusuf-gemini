import React, { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  ChevronDown,
  FileText,
  Globe,
  Mic,
  MicOff,
  Paperclip,
  Square,
  X,
} from "lucide-react";
import {
  Attachment,
  MODEL_OPTIONS,
  ModelId,
  THINKING_OPTIONS,
  ThinkingLevel,
} from "../types/chat";
import { formatBytes, readFileAsAttachment } from "../utils/storage";

interface ComposerProps {
  value: string;
  onChange: (next: string) => void;
  attachments: Attachment[];
  onAddAttachments: (next: Attachment[]) => void;
  onRemoveAttachment: (id: string) => void;
  onSend: () => void;
  onStop: () => void;
  isStreaming: boolean;
  useSearch: boolean;
  onToggleSearch: () => void;
  model: ModelId;
  thinkingLevel: ThinkingLevel;
  onChangeThinkingLevel: (level: ThinkingLevel) => void;
  onNotice?: (message: string) => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function Composer({
  value,
  onChange,
  attachments,
  onAddAttachments,
  onRemoveAttachment,
  onSend,
  onStop,
  isStreaming,
  useSearch,
  onToggleSearch,
  model,
  thinkingLevel,
  onChangeThinkingLevel,
  onNotice,
  fileInputRef,
}: ComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const thinkingMenuRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [thinkingOpen, setThinkingOpen] = useState(false);
  const [isListening, setIsListening] = useState(false);

  const currentModel = MODEL_OPTIONS.find((m) => m.id === model) || MODEL_OPTIONS[0];
  const currentThinking =
    THINKING_OPTIONS.find((t) => t.id === thinkingLevel) || THINKING_OPTIONS[2];

  // Auto-resize textarea smoothly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [value]);

  // Close thinking dropdown on outside click
  useEffect(() => {
    if (!thinkingOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (thinkingMenuRef.current && !thinkingMenuRef.current.contains(e.target as Node)) {
        setThinkingOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [thinkingOpen]);

  // Stop speech recognition on unmount
  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const incoming: Attachment[] = [];
    for (const file of Array.from(fileList).slice(0, 6)) {
      try {
        const att = await readFileAsAttachment(file);
        incoming.push(att);
      } catch (err) {
        onNotice?.(err instanceof Error ? err.message : "Не удалось прикрепить файл.");
      }
    }
    if (incoming.length > 0) {
      onAddAttachments(incoming);
    }
  };

  const toggleVoiceInput = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const SpeechCtor = (
      window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionInstance;
        webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
      }
    ).SpeechRecognition || (
      window as unknown as {
        webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
      }
    ).webkitSpeechRecognition;

    if (!SpeechCtor) {
      onNotice?.("Голосовой ввод не поддерживается в этом браузере.");
      return;
    }

    const recognition = new SpeechCtor();
    recognition.lang = "ru-RU";
    recognition.interimResults = false;
    recognition.continuous = false;

    recognition.onresult = (event) => {
      let transcript = "";
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      if (transcript.trim()) {
        onChange(value ? `${value.trimEnd()} ${transcript.trim()}` : transcript.trim());
      }
    };

    recognition.onerror = () => {
      setIsListening(false);
      onNotice?.("Не удалось распознать речь. Проверьте доступ к микрофону.");
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    setIsListening(true);
    try {
      recognition.start();
    } catch {
      setIsListening(false);
    }
  };

  const canSend = (value.trim().length > 0 || attachments.length > 0) && !isStreaming;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (canSend) {
        onSend();
      }
    }
  };

  return (
    <div className="mx-auto w-full max-w-[780px] px-4 pb-3 pt-2 sm:px-6">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setIsDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          void handleFiles(e.dataTransfer.files);
        }}
        className={`relative rounded-[28px] border bg-white px-4 pb-3 pt-3 shadow-[0_2px_12px_rgba(15,23,42,0.05)] transition-colors dark:bg-[#1E1F20] dark:shadow-none ${
          isDragging
            ? "border-[#0B57D0] bg-[#EEF4FE] dark:border-[#8AB4F8] dark:bg-[#1F2937]"
            : "border-[#DCE1E8] focus-within:border-[#B6C2D2] dark:border-[#303236] dark:focus-within:border-[#494C52]"
        }`}
      >
        {/* Attached files preview row */}
        {attachments.length > 0 && (
          <div className="mb-3 flex flex-wrap gap-2">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="relative flex items-center gap-2 rounded-2xl border border-[#E1E5EC] bg-[#F5F7FB] pr-2 text-xs text-[#3C4043] dark:border-[#34363B] dark:bg-[#282A2E] dark:text-[#D1D5DB]"
              >
                {att.previewUrl ? (
                  <img
                    src={att.previewUrl}
                    alt={att.name}
                    referrerPolicy="no-referrer"
                    className="h-12 w-12 rounded-l-2xl object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-10 items-center justify-center pl-2">
                    <FileText className="h-4.5 w-4.5 text-[#0B57D0] dark:text-[#A8C7FA]" />
                  </div>
                )}
                <div className="min-w-0 py-1">
                  <div className="max-w-[140px] truncate font-medium">{att.name}</div>
                  <div className="text-[11px] text-[#5F6368] tabular-nums dark:text-[#9AA0A6]">
                    {formatBytes(att.size)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveAttachment(att.id)}
                  className="ml-1 rounded-full p-1 text-[#5F6368] transition-colors hover:bg-black/10 hover:text-[#1F1F1F] dark:text-[#9AA0A6] dark:hover:bg-white/10 dark:hover:text-[#E3E3E3]"
                  aria-label={`Удалить ${att.name}`}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Hidden file input */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,application/pdf,text/*,.md,.csv,.json,.ts,.tsx,.js,.jsx,.py,.html,.css,.sql,.xml,.yaml,.yml"
          onChange={(e) => {
            void handleFiles(e.target.files);
            e.target.value = "";
          }}
          className="hidden"
        />

        {/* Prompt textarea */}
        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={(e) => {
            const items = e.clipboardData?.files;
            if (items && items.length > 0) {
              void handleFiles(items);
            }
          }}
          placeholder="Спросите Gemini..."
          className="chat-scroll max-h-[200px] min-h-[30px] w-full resize-none bg-transparent px-1.5 text-[15px] leading-relaxed text-[#1F1F1F] placeholder:text-[#5F6368] outline-none dark:text-[#E3E3E3] dark:placeholder:text-[#8E918F]"
          aria-label="Текст сообщения"
        />

        {/* Controls toolbar */}
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#444746] transition-colors hover:bg-[#EFF3F8] hover:text-[#1F1F1F] dark:text-[#C4C7C5] dark:hover:bg-[#2C2E31] dark:hover:text-[#E3E3E3]"
              title="Прикрепить изображение или файл"
              aria-label="Прикрепить изображение или файл"
            >
              <Paperclip className="h-4.5 w-4.5" />
            </button>

            <button
              type="button"
              onClick={onToggleSearch}
              className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                useSearch
                  ? "bg-[#D3E3FD] text-[#041E49] dark:bg-[#233A5A] dark:text-[#C2E7FF]"
                  : "text-[#444746] hover:bg-[#EFF3F8] dark:text-[#C4C7C5] dark:hover:bg-[#2C2E31]"
              }`}
              title="Поиск актуальной информации в Google"
              aria-pressed={useSearch}
            >
              <Globe className="h-3.5 w-3.5 shrink-0" />
              <span>Поиск</span>
            </button>

            {currentModel.supportsThinkingControl && (
              <div ref={thinkingMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setThinkingOpen((o) => !o)}
                  className="inline-flex h-9 items-center gap-1 rounded-full px-3 text-[13px] font-medium text-[#444746] transition-colors hover:bg-[#EFF3F8] dark:text-[#C4C7C5] dark:hover:bg-[#2C2E31] whitespace-nowrap shrink-0"
                  title="Глубина рассуждений"
                  aria-expanded={thinkingOpen}
                >
                  <span className="hidden sm:inline text-[#5F6368] dark:text-[#9AA0A6]">Анализ:</span>
                  <span>{currentThinking.label}</span>
                  <ChevronDown className="h-3.5 w-3.5 opacity-70" />
                </button>

                {thinkingOpen && (
                  <div className="absolute bottom-11 left-0 z-20 w-56 rounded-2xl border border-[#DFE3EA] bg-white p-1.5 shadow-[0_12px_32px_rgba(15,23,42,0.12)] dark:border-[#323438] dark:bg-[#232528] dark:shadow-[0_12px_32px_rgba(0,0,0,0.45)]">
                    {THINKING_OPTIONS.map((opt) => {
                      const active = opt.id === thinkingLevel;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            onChangeThinkingLevel(opt.id);
                            setThinkingOpen(false);
                          }}
                          className={`flex w-full flex-col rounded-xl px-3 py-2 text-left transition-colors ${
                            active
                              ? "bg-[#EDF2FA] text-[#041E49] dark:bg-[#2F3642] dark:text-[#E3E3E3]"
                              : "text-[#3C4043] hover:bg-[#F4F7FB] dark:text-[#C4C7C5] dark:hover:bg-[#2C2E32]"
                          }`}
                        >
                          <span className="text-[13px] font-medium">{opt.label}</span>
                          <span className="text-[11.5px] text-[#5F6368] dark:text-[#9AA0A6]">
                            {opt.hint}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleVoiceInput}
              className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                isListening
                  ? "bg-[#FCE8E6] text-[#B3261E] dark:bg-[#412321] dark:text-[#F2B8B5]"
                  : "text-[#444746] hover:bg-[#EFF3F8] dark:text-[#C4C7C5] dark:hover:bg-[#2C2E31]"
              }`}
              title={isListening ? "Остановить запись" : "Голосовой ввод"}
              aria-label={isListening ? "Остановить голосовой ввод" : "Голосовой ввод"}
            >
              {isListening ? <MicOff className="h-4.5 w-4.5" /> : <Mic className="h-4.5 w-4.5" />}
            </button>

            {isStreaming ? (
              <button
                type="button"
                onClick={onStop}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#1F1F1F] text-white transition-colors hover:bg-[#3C4043] dark:bg-[#E3E3E3] dark:text-[#131314] dark:hover:bg-white"
                title="Остановить генерацию"
                aria-label="Остановить генерацию"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onSend}
                disabled={!canSend}
                className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                  canSend
                    ? "bg-[#0B57D0] text-white hover:bg-[#0842A0] dark:bg-[#8AB4F8] dark:text-[#062E6F] dark:hover:bg-[#A8C7FA]"
                    : "bg-[#EFF3F8] text-[#9AA0A6] dark:bg-[#282A2C] dark:text-[#5F6368]"
                }`}
                title="Отправить сообщение"
                aria-label="Отправить сообщение"
              >
                <ArrowUp className="h-4.5 w-4.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      <p className="mt-2 text-center text-[11.5px] text-[#5F6368] dark:text-[#8E918F]">
        Gemini Chat может ошибаться — проверяйте важные факты.
      </p>
    </div>
  );
}
