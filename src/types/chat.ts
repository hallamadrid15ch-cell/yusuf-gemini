export type ModelId = "gemini-helium" | "gemini-3.5-flash-lite";
export type ThinkingLevel = "minimal" | "low" | "medium" | "high";

export interface Attachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  data: string; // base64 bytes for binary OR utf-8 text for text files
  previewUrl?: string; // data URL for thumbnail rendering
  isText?: boolean;
}

export interface GroundingSource {
  url: string;
  title?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  thoughtText?: string;
  sources?: GroundingSource[];
  attachments?: Attachment[];
  createdAt: number;
  isError?: boolean;
  errorMessage?: string;
  model?: ModelId;
  usedSearch?: boolean;
}

export interface Conversation {
  id: string;
  title: string;
  messages: ChatMessage[];
  pinned?: boolean;
  createdAt: number;
  updatedAt: number;
  model: ModelId;
  thinkingLevel: ThinkingLevel;
  systemInstruction?: string;
}

export interface ModelOption {
  id: ModelId;
  name: string;
  shortName: string;
  description: string;
  supportsThinkingControl: boolean;
}

export const MODEL_OPTIONS: ModelOption[] = [
  {
    id: "gemini-3.5-flash-lite",
    name: "Gemini Flash Lite",
    shortName: "Flash Lite",
    description: "Мгновенные ответы для повседневных задач, текстов и кода",
    supportsThinkingControl: false,
  },
  {
    id: "gemini-helium",
    name: "Gemini Helium",
    shortName: "Helium",
    description: "Глубокий анализ для сложных задач (отвечает дольше)",
    supportsThinkingControl: true,
  },
];

export const THINKING_OPTIONS: Array<{
  id: ThinkingLevel;
  label: string;
  hint: string;
}> = [
  { id: "minimal", label: "Минимум", hint: "Моментальный ответ" },
  { id: "low", label: "Низкая", hint: "Короткие рассуждения" },
  { id: "medium", label: "Средняя", hint: "Баланс скорости и глубины" },
  { id: "high", label: "Высокая", hint: "Максимум анализа и логики" },
];

export const DEFAULT_SYSTEM_INSTRUCTION =
  "Ты — дружелюбный, точный и полезный AI-ассистент Gemini Chat. Отвечай ясно, структурированно и на языке пользователя (по умолчанию на русском). Используй Markdown для списков, таблиц и блоков кода с указанием языка.";
