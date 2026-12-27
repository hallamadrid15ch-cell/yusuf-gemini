import React, { useMemo, useState } from "react";
import {
  Download,
  Moon,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  SlidersHorizontal,
  Sun,
  Trash2,
  X,
  Check,
} from "lucide-react";
import { Conversation } from "../types/chat";
import { groupConversationsByDate, ThemeMode } from "../utils/storage";
import { GeminiMark } from "./GeminiMark";

interface SidebarProps {
  conversations: Conversation[];
  activeId: string | null;
  isOpen: boolean;
  onCloseMobile: () => void;
  onNewChat: () => void;
  onSelectChat: (id: string) => void;
  onDeleteChat: (id: string) => void;
  onRenameChat: (id: string, title: string) => void;
  onTogglePin: (id: string) => void;
  onExportActive: () => void;
  onOpenInstructions: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export function Sidebar({
  conversations,
  activeId,
  isOpen,
  onCloseMobile,
  onNewChat,
  onSelectChat,
  onDeleteChat,
  onRenameChat,
  onTogglePin,
  onExportActive,
  onOpenInstructions,
  theme,
  onToggleTheme,
}: SidebarProps) {
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.messages.some((m) => m.text.toLowerCase().includes(q))
    );
  }, [conversations, query]);

  const groups = useMemo(() => groupConversationsByDate(filtered), [filtered]);
  const hasActiveConversation = useMemo(
    () => Boolean(activeId && conversations.some((c) => c.id === activeId && c.messages.length > 0)),
    [activeId, conversations]
  );

  const startEditing = (conv: Conversation, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(conv.id);
    setDraftTitle(conv.title);
  };

  const commitEdit = () => {
    if (editingId && draftTitle.trim()) {
      onRenameChat(editingId, draftTitle.trim());
    }
    setEditingId(null);
    setDraftTitle("");
  };

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/35 backdrop-blur-[1px] lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[276px] shrink-0 flex-col border-r border-[#E4E7EC] bg-[#F0F4F9] transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] dark:border-[#242628] dark:bg-[#1E1F20] lg:static lg:z-auto ${
          isOpen ? "translate-x-0" : "-translate-x-full lg:hidden"
        }`}
        aria-label="История чатов"
      >
        {/* Brand header */}
        <div className="flex h-16 items-center justify-between px-4">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              onCloseMobile();
            }}
            className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B57D0] rounded-lg px-1 py-1"
          >
            <GeminiMark className="h-5 w-5" />
            <span className="text-[17px] font-semibold tracking-tight text-[#1F1F1F] dark:text-[#E3E3E3] whitespace-nowrap shrink-0">
              Gemini Chat
            </span>
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#444746] transition-colors hover:bg-[#E1E7F0] dark:text-[#C4C7C5] dark:hover:bg-[#2C2E31] lg:hidden"
            aria-label="Закрыть панель"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* New chat CTA */}
        <div className="px-3 pb-3">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              onCloseMobile();
            }}
            className="flex w-full items-center gap-2.5 rounded-2xl bg-[#D3E3FD] px-4 py-2.5 text-sm font-medium text-[#041E49] transition-colors hover:bg-[#C2D7FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B57D0] dark:bg-[#2A3342] dark:text-[#D3E3FD] dark:hover:bg-[#323D4F]"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span className="whitespace-nowrap">Новый чат</span>
          </button>
        </div>

        {/* Search input */}
        <div className="px-3 pb-2">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5F6368] dark:text-[#9AA0A6]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск по чатам"
              className="w-full rounded-xl bg-white/75 py-2 pl-9 pr-8 text-[13px] text-[#1F1F1F] placeholder:text-[#5F6368] outline-none transition-colors focus:bg-white focus:ring-1 focus:ring-[#0B57D0]/40 dark:bg-[#131314]/60 dark:text-[#E3E3E3] dark:placeholder:text-[#8E918F] dark:focus:bg-[#131314]"
              aria-label="Поиск по чатам"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-[#5F6368] hover:text-[#1F1F1F] dark:text-[#9AA0A6] dark:hover:text-[#E3E3E3]"
                aria-label="Очистить поиск"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Conversation list */}
        <div className="chat-scroll flex-1 overflow-y-auto px-2 py-2">
          {groups.length === 0 ? (
            <div className="px-3 py-8 text-center text-[13px] text-[#5F6368] dark:text-[#8E918F]">
              {query.trim() ? "Чаты не найдены" : "Здесь появится история ваших диалогов"}
            </div>
          ) : (
            <div className="space-y-4">
              {groups.map((group) => (
                <div key={group.label}>
                  <div className="px-3 pb-1.5 text-[11px] font-medium text-[#5F6368] dark:text-[#9AA0A6]">
                    {group.label}
                  </div>
                  <div className="space-y-0.5">
                    {group.items.map((conv) => {
                      const isActive = conv.id === activeId;
                      const isEditing = editingId === conv.id;

                      return (
                        <div
                          key={conv.id}
                          onClick={() => {
                            if (!isEditing) {
                              onSelectChat(conv.id);
                              onCloseMobile();
                            }
                          }}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !isEditing) {
                              onSelectChat(conv.id);
                              onCloseMobile();
                            }
                          }}
                          className={`group relative flex items-center gap-2 rounded-xl px-3 py-2 text-[13.5px] transition-colors ${
                            isActive
                              ? "bg-[#DFE7F5] font-medium text-[#041E49] dark:bg-[#2F3338] dark:text-[#E3E3E3]"
                              : "text-[#3C4043] hover:bg-[#E4E9F2] dark:text-[#C4C7C5] dark:hover:bg-[#282A2D]"
                          }`}
                        >
                          {isEditing ? (
                            <form
                              className="flex flex-1 items-center gap-1"
                              onSubmit={(e) => {
                                e.preventDefault();
                                commitEdit();
                              }}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <input
                                type="text"
                                autoFocus
                                value={draftTitle}
                                onChange={(e) => setDraftTitle(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Escape") {
                                    setEditingId(null);
                                  }
                                }}
                                onBlur={commitEdit}
                                className="w-full rounded-lg bg-white px-2 py-0.5 text-[13px] text-[#1F1F1F] outline-none ring-1 ring-[#0B57D0] dark:bg-[#131314] dark:text-[#E3E3E3]"
                              />
                              <button
                                type="submit"
                                className="rounded-md p-1 text-[#0B57D0] dark:text-[#A8C7FA]"
                                aria-label="Сохранить название"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                            </form>
                          ) : (
                            <>
                              <span className="flex-1 truncate">{conv.title}</span>
                              <div
                                className={`flex shrink-0 items-center gap-0.5 transition-opacity ${
                                  isActive
                                    ? "opacity-100"
                                    : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
                                }`}
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  onClick={() => onTogglePin(conv.id)}
                                  className="rounded-lg p-1 text-[#5F6368] hover:bg-black/5 hover:text-[#1F1F1F] dark:text-[#9AA0A6] dark:hover:bg-white/10 dark:hover:text-[#E3E3E3]"
                                  title={conv.pinned ? "Открепить" : "Закрепить"}
                                  aria-label={conv.pinned ? "Открепить чат" : "Закрепить чат"}
                                >
                                  {conv.pinned ? (
                                    <PinOff className="h-3.5 w-3.5" />
                                  ) : (
                                    <Pin className="h-3.5 w-3.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => startEditing(conv, e)}
                                  className="rounded-lg p-1 text-[#5F6368] hover:bg-black/5 hover:text-[#1F1F1F] dark:text-[#9AA0A6] dark:hover:bg-white/10 dark:hover:text-[#E3E3E3]"
                                  title="Переименовать"
                                  aria-label="Переименовать чат"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteChat(conv.id)}
                                  className="rounded-lg p-1 text-[#5F6368] hover:bg-[#FEE2E2] hover:text-[#B3261E] dark:text-[#9AA0A6] dark:hover:bg-[#3F1F1F] dark:hover:text-[#F2B8B5]"
                                  title="Удалить"
                                  aria-label="Удалить чат"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Bottom utility controls */}
        <div className="border-t border-[#E0E4EB] px-2 py-2.5 dark:border-[#2B2D30]">
          <button
            type="button"
            onClick={() => {
              onOpenInstructions();
              onCloseMobile();
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-[13.5px] text-[#3C4043] transition-colors hover:bg-[#E4E9F2] dark:text-[#C4C7C5] dark:hover:bg-[#282A2D]"
          >
            <SlidersHorizontal className="h-4 w-4 shrink-0 text-[#5F6368] dark:text-[#9AA0A6]" />
            <span className="truncate">Инструкции для AI</span>
          </button>

          {hasActiveConversation && (
            <button
              type="button"
              onClick={onExportActive}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-[13.5px] text-[#3C4043] transition-colors hover:bg-[#E4E9F2] dark:text-[#C4C7C5] dark:hover:bg-[#282A2D]"
            >
              <Download className="h-4 w-4 shrink-0 text-[#5F6368] dark:text-[#9AA0A6]" />
              <span className="truncate">Экспорт диалога (.md)</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-[13.5px] text-[#3C4043] transition-colors hover:bg-[#E4E9F2] dark:text-[#C4C7C5] dark:hover:bg-[#282A2D]"
          >
            {theme === "dark" ? (
              <>
                <Sun className="h-4 w-4 shrink-0 text-[#9AA0A6]" />
                <span>Светлая тема</span>
              </>
            ) : (
              <>
                <Moon className="h-4 w-4 shrink-0 text-[#5F6368]" />
                <span>Тёмная тема</span>
              </>
            )}
          </button>
        </div>
      </aside>
    </>
  );
}
