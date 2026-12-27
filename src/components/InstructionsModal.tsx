import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { DEFAULT_SYSTEM_INSTRUCTION } from "../types/chat";

interface InstructionsModalProps {
  open: boolean;
  onClose: () => void;
  globalInstruction: string;
  onSaveGlobal: (next: string) => void;
}

const PRESETS: Array<{ label: string; prompt: string }> = [
  {
    label: "По умолчанию",
    prompt: DEFAULT_SYSTEM_INSTRUCTION,
  },
  {
    label: "Кратко и по делу",
    prompt:
      "Отвечай максимально кратко, чётко и без воды. Сразу давай суть и конкретные шаги на русском языке.",
  },
  {
    label: "Разработчик",
    prompt:
      "Ты — опытный senior-разработчик. Пиши чистый, безопасный и типизированный код с пояснениями ключевых решений и возможных ошибок.",
  },
  {
    label: "Репетитор",
    prompt:
      "Объясняй сложные темы простым языком на понятных примерах и аналогиях. В конце предлагай короткий проверочный вопрос.",
  },
];

export function InstructionsModal({
  open,
  onClose,
  globalInstruction,
  onSaveGlobal,
}: InstructionsModalProps) {
  const [draft, setDraft] = useState(globalInstruction);

  useEffect(() => {
    if (open) {
      setDraft(globalInstruction);
    }
  }, [open, globalInstruction]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="instructions-title"
    >
      <div
        className="w-full max-w-lg rounded-3xl border border-[#DFE3EA] bg-white p-6 shadow-xl dark:border-[#323438] dark:bg-[#1E1F20]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4">
          <h2
            id="instructions-title"
            className="text-lg font-semibold text-[#1F1F1F] dark:text-[#E3E3E3]"
          >
            Инструкции для AI
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-[#5F6368] hover:bg-[#EFF3F8] hover:text-[#1F1F1F] dark:text-[#9AA0A6] dark:hover:bg-[#2C2E31] dark:hover:text-[#E3E3E3]"
            aria-label="Закрыть окно"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#5F6368] dark:text-[#9AA0A6]">
          Задайте стиль общения, роль или правила, которым Gemini будет следовать в ваших диалогах.
        </p>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => setDraft(preset.prompt)}
              className="rounded-xl border border-[#DCE1E8] px-3 py-1.5 text-xs font-medium text-[#3C4043] transition-colors hover:bg-[#F0F4F9] dark:border-[#34363B] dark:text-[#C4C7C5] dark:hover:bg-[#2B2D30]"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={5}
          maxLength={4000}
          placeholder="Например: отвечай кратко, используй списки, объясняй термины..."
          className="chat-scroll mt-4 w-full resize-none rounded-2xl border border-[#DCE1E8] bg-[#F8FAFD] px-4 py-3 text-[14px] leading-relaxed text-[#1F1F1F] outline-none focus:border-[#0B57D0] dark:border-[#34363B] dark:bg-[#131314] dark:text-[#E3E3E3] dark:focus:border-[#8AB4F8]"
        />

        <div className="mt-5 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-sm font-medium text-[#444746] transition-colors hover:bg-[#F0F4F9] dark:text-[#C4C7C5] dark:hover:bg-[#2B2D30]"
          >
            Отмена
          </button>
          <button
            type="button"
            onClick={() => {
              onSaveGlobal(draft.trim() || DEFAULT_SYSTEM_INSTRUCTION);
              onClose();
            }}
            className="rounded-xl bg-[#0B57D0] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0842A0] dark:bg-[#8AB4F8] dark:text-[#062E6F] dark:hover:bg-[#A8C7FA]"
          >
            Сохранить
          </button>
        </div>
      </div>
    </div>
  );
}
