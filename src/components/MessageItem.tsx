import { useState } from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  FileText,
  Pencil,
  RotateCcw,
  Volume2,
  VolumeX,
} from "lucide-react";
import { ChatMessage } from "../types/chat";
import { formatBytes, getDomainLabel } from "../utils/storage";
import { GeminiMark } from "./GeminiMark";
import { MarkdownRenderer } from "./MarkdownRenderer";

interface MessageItemProps {
  message: ChatMessage;
  isLastAssistant?: boolean;
  isStreaming?: boolean;
  onRegenerate?: () => void;
  onEditUserMessage?: (id: string, newText: string) => void;
  speakingId: string | null;
  onToggleSpeak: (msg: ChatMessage) => void;
}

export function MessageItem({
  message,
  isLastAssistant = false,
  isStreaming = false,
  onRegenerate,
  onEditUserMessage,
  speakingId,
  onToggleSpeak,
}: MessageItemProps) {
  const [copied, setCopied] = useState(false);
  const [showThoughts, setShowThoughts] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(message.text);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  if (message.role === "user") {
    return (
      <div className="animate-message flex justify-end">
        <div className="group flex max-w-[85%] flex-col items-end gap-2 sm:max-w-[74%]">
          {message.attachments && message.attachments.length > 0 && (
            <div className="flex flex-wrap justify-end gap-2">
              {message.attachments.map((att) =>
                att.previewUrl ? (
                  <img
                    key={att.id}
                    src={att.previewUrl}
                    alt={att.name}
                    referrerPolicy="no-referrer"
                    className="max-h-56 max-w-[260px] rounded-2xl border border-[#E1E3E1] object-cover dark:border-[#313335]"
                  />
                ) : (
                  <div
                    key={att.id}
                    className="flex items-center gap-2 rounded-xl border border-[#DFE3EA] bg-white px-3 py-2 text-xs text-[#3C4043] dark:border-[#313335] dark:bg-[#1E1F20] dark:text-[#C4C7C5]"
                  >
                    <FileText className="h-4 w-4 shrink-0 text-[#0B57D0] dark:text-[#A8C7FA]" />
                    <span className="max-w-[180px] truncate font-medium">{att.name}</span>
                    <span className="text-[#5F6368] tabular-nums dark:text-[#8E918F]">
                      {formatBytes(att.size)}
                    </span>
                  </div>
                )
              )}
            </div>
          )}

          {isEditing ? (
            <div className="w-full min-w-[260px] rounded-2xl border border-[#0B57D0]/40 bg-white p-3 dark:border-[#8AB4F8]/40 dark:bg-[#1E1F20]">
              <textarea
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                rows={3}
                autoFocus
                className="w-full resize-none bg-transparent text-[15px] leading-relaxed text-[#1F1F1F] outline-none dark:text-[#E3E3E3]"
              />
              <div className="mt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsEditing(false);
                    setEditText(message.text);
                  }}
                  className="rounded-xl px-3 py-1.5 text-xs font-medium text-[#444746] hover:bg-[#F0F4F9] dark:text-[#C4C7C5] dark:hover:bg-[#2B2D30]"
                >
                  Отмена
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = editText.trim();
                    if (next && onEditUserMessage) {
                      onEditUserMessage(message.id, next);
                    }
                    setIsEditing(false);
                  }}
                  className="rounded-xl bg-[#0B57D0] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#0842A0] dark:bg-[#8AB4F8] dark:text-[#062E6F] dark:hover:bg-[#A8C7FA]"
                >
                  Обновить
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-2">
              {onEditUserMessage && (
                <button
                  type="button"
                  onClick={() => {
                    setEditText(message.text);
                    setIsEditing(true);
                  }}
                  className="mt-2 rounded-full p-1.5 text-[#5F6368] opacity-0 transition-opacity hover:bg-[#E8EDF4] hover:text-[#1F1F1F] group-hover:opacity-100 focus-visible:opacity-100 dark:text-[#8E918F] dark:hover:bg-[#282A2D] dark:hover:text-[#E3E3E3]"
                  title="Изменить запрос"
                  aria-label="Изменить запрос"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              )}
              {message.text && (
                <div className="rounded-3xl rounded-tr-lg bg-[#E9EEF6] px-5 py-3 text-[15px] leading-relaxed text-[#1F1F1F] whitespace-pre-wrap break-words dark:bg-[#282A2C] dark:text-[#E3E3E3]">
                  {message.text}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  const isWaitingForFirstToken = isStreaming && !message.text && !message.thoughtText;
  const isSpeaking = speakingId === message.id;

  return (
    <div className="animate-message flex items-start gap-3.5 sm:gap-4">
      <div className="mt-1 shrink-0">
        <GeminiMark className="h-6 w-6" spinning={isStreaming} />
      </div>

      <div className="min-w-0 flex-1">
        {/* Optional reasoning trace disclosure */}
        {message.thoughtText && (
          <div className="mb-3">
            <button
              type="button"
              onClick={() => setShowThoughts((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-medium text-[#5F6368] transition-colors hover:bg-[#EEF2F7] hover:text-[#1F1F1F] dark:text-[#9AA0A6] dark:hover:bg-[#222427] dark:hover:text-[#E3E3E3]"
            >
              <span>Ход рассуждений</span>
              {showThoughts ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
            {showThoughts && (
              <div className="mt-2 rounded-2xl border border-[#E4E7EC] bg-[#F4F7FB] px-4 py-3 text-[13.5px] leading-relaxed text-[#444746] whitespace-pre-wrap dark:border-[#2B2D30] dark:bg-[#1B1C1E] dark:text-[#B6BAB8]">
                {message.thoughtText}
              </div>
            )}
          </div>
        )}

        {/* Loading skeleton before first text delta arrives */}
        {isWaitingForFirstToken ? (
          <div className="space-y-2.5 py-1.5 max-w-[520px]" aria-label="Формируется ответ">
            <div className="gemini-skeleton h-3.5 w-full rounded-full" />
            <div className="gemini-skeleton h-3.5 w-5/6 rounded-full" />
            <div className="gemini-skeleton h-3.5 w-2/3 rounded-full" />
          </div>
        ) : message.isError ? (
          <div className="flex items-start gap-3 rounded-2xl border border-[#F1D4D2] bg-[#FEF4F3] px-4 py-3.5 text-sm text-[#8C1D18] dark:border-[#5C2B29] dark:bg-[#2A1B1A] dark:text-[#F2B8B5]">
            <AlertCircle className="mt-0.5 h-4.5 w-4.5 shrink-0" />
            <div className="flex-1 space-y-2">
              <p className="leading-relaxed">
                {message.errorMessage || "Произошла ошибка при получении ответа."}
              </p>
              {isLastAssistant && onRegenerate && (
                <button
                  type="button"
                  onClick={onRegenerate}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-[#8C1D18] transition-colors hover:bg-[#F8DFDD] dark:text-[#F2B8B5] dark:hover:bg-[#3F2422]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Повторить</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <MarkdownRenderer content={message.text} isStreaming={isStreaming} />
        )}

        {/* Grounded web sources list (clean unboxed style) */}
        {message.sources && message.sources.length > 0 && !isStreaming && (
          <div className="mt-4 border-t border-[#E6E9EE] pt-3 dark:border-[#292B2E]">
            <div className="mb-2 text-xs font-medium text-[#5F6368] dark:text-[#9AA0A6]">
              Источники из сети
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {message.sources.map((src) => (
                <a
                  key={src.url}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group inline-flex max-w-[260px] items-center gap-1.5 text-[13px] text-[#0B57D0] transition-colors hover:text-[#0842A0] hover:underline dark:text-[#A8C7FA] dark:hover:text-[#D3E3FD]"
                >
                  <span className="truncate">{src.title || getDomainLabel(src.url)}</span>
                  <ExternalLink className="h-3 w-3 shrink-0 opacity-70 transition-opacity group-hover:opacity-100" />
                </a>
              ))}
            </div>
          </div>
        )}

        {/* Message action row */}
        {!isStreaming && !message.isError && message.text && (
          <div className="mt-2.5 flex items-center gap-1 text-[#5F6368] dark:text-[#9AA0A6]">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs transition-colors hover:bg-[#EDF1F7] hover:text-[#1F1F1F] dark:hover:bg-[#232528] dark:hover:text-[#E3E3E3]"
              title="Копировать ответ"
              aria-label="Копировать ответ"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#137333] dark:text-[#81C995]" />
                  <span>Скопировано</span>
                </>
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => onToggleSpeak(message)}
              className="inline-flex items-center rounded-full p-1.5 transition-colors hover:bg-[#EDF1F7] hover:text-[#1F1F1F] dark:hover:bg-[#232528] dark:hover:text-[#E3E3E3]"
              title={isSpeaking ? "Остановить озвучивание" : "Озвучить ответ"}
              aria-label={isSpeaking ? "Остановить озвучивание" : "Озвучить ответ"}
            >
              {isSpeaking ? (
                <VolumeX className="h-3.5 w-3.5 text-[#0B57D0] dark:text-[#A8C7FA]" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" />
              )}
            </button>

            {isLastAssistant && onRegenerate && (
              <button
                type="button"
                onClick={onRegenerate}
                className="inline-flex items-center rounded-full p-1.5 transition-colors hover:bg-[#EDF1F7] hover:text-[#1F1F1F] dark:hover:bg-[#232528] dark:hover:text-[#E3E3E3]"
                title="Сгенерировать заново"
                aria-label="Сгенерировать заново"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
