import { useEffect, useRef, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { Send, Plus, Trash2, Check, ArrowRight, Camera, RotateCcw } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  Conversation,
  ConversationMessage,
  LanguageCode,
  SuggestedAction,
  SupportTicket,
  WorkspaceTask,
} from '../types';
import { DICTIONARY, getLanguageMeta } from '../lib/i18n';
import { sendSaraChat } from '../lib/saraApi';
import {
  appendConversationMessage,
  createConversation,
  createTask,
  createTicket,
  removeConversation,
} from '../lib/workspaceData';

interface SaraChatViewProps {
  uid: string;
  language: LanguageCode;
  conversations: Conversation[];
  tickets: SupportTicket[];
  tasks: WorkspaceTask[];
  activeConversationId: string | null;
  onSelectConversation: (id: string | null) => void;
  saraAvatarUrl: string;
  hasCustomAvatar: boolean;
  onUploadAvatar: (file: File) => Promise<void>;
  onResetAvatar: () => void;
}

export function SaraChatView({
  uid,
  language,
  conversations,
  tickets,
  tasks,
  activeConversationId,
  onSelectConversation,
  saraAvatarUrl,
  hasCustomAvatar,
  onUploadAvatar,
  onResetAvatar,
}: SaraChatViewProps) {
  const t = DICTIONARY[language];
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionsByTurn, setActionsByTurn] = useState<Record<string, SuggestedAction[]>>({});
  const [executedKeys, setExecutedKeys] = useState<Set<string>>(new Set());
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    try {
      await onUploadAvatar(file);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update profile picture.');
    }
  };

  // Subscribe to messages for the active conversation
  useEffect(() => {
    if (!uid || !activeConversationId) {
      setMessages([]);
      return;
    }
    const path = `conversations/${activeConversationId}/messages`;
    const q = query(
      collection(db, 'conversations', activeConversationId, 'messages'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ConversationMessage, 'id'>),
          }))
          .sort((a, b) => {
            const ta = a.createdAt && typeof a.createdAt.toMillis === 'function' ? a.createdAt.toMillis() : Date.now();
            const tb = b.createdAt && typeof b.createdAt.toMillis === 'function' ? b.createdAt.toMillis() : Date.now();
            return ta - tb;
          });
        setMessages(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );
    return unsub;
  }, [uid, activeConversationId]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending]);

  const handleNewThread = async () => {
    setError(null);
    const id = await createConversation(uid, t.chatNewThread, language);
    onSelectConversation(id);
  };

  const handleSend = async (overrideText?: string) => {
    const prompt = (overrideText ?? input).trim();
    if (!prompt || sending) return;

    setError(null);
    setSending(true);
    setInput('');

    try {
      let convId = activeConversationId;
      if (!convId) {
        const shortTitle = prompt.slice(0, 48) || t.chatNewThread;
        convId = await createConversation(uid, shortTitle, language);
        onSelectConversation(convId);
      }

      const historySnapshot = messages.slice(-8).map((m) => ({
        sender: m.sender,
        text: m.text,
      }));

      await appendConversationMessage(uid, convId, {
        sender: 'user',
        text: prompt,
        language,
      });

      const openTicketCount = tickets.filter((tk) => tk.status !== 'resolved').length;
      const pendingTaskCount = tasks.filter((tk) => tk.status !== 'done').length;
      const workspaceContext = `Open support tickets: ${openTicketCount}. Active tasks: ${pendingTaskCount}. Preferred language: ${getLanguageMeta(language).label}.`;

      const aiResult = await sendSaraChat({
        message: prompt,
        language,
        history: historySnapshot,
        workspaceContext,
      });

      await appendConversationMessage(uid, convId, {
        sender: 'sara',
        text: aiResult.reply,
        language: aiResult.detectedLanguage,
        sentiment: aiResult.sentiment,
        category: aiResult.category,
      });

      if (aiResult.suggestedActions.length > 0) {
        setActionsByTurn((prev) => ({
          ...prev,
          [convId!]: aiResult.suggestedActions,
        }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Sara right now.');
    } finally {
      setSending(false);
    }
  };

  const handleExecuteSuggestedAction = async (action: SuggestedAction, key: string) => {
    if (executedKeys.has(key)) return;
    try {
      if (action.type === 'create_ticket') {
        await createTicket(uid, {
          customerName: 'Support Contact',
          subject: action.title,
          message: action.detail || action.title,
          language,
          category: 'general',
          priority: action.priority,
        });
      } else {
        await createTask(uid, {
          title: action.title,
          description: action.detail || '',
          priority: action.priority,
          category: 'support',
          language,
        });
      }
      setExecutedKeys((prev) => new Set(prev).add(key));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create follow-up item.');
    }
  };

  const currentSuggested = activeConversationId ? actionsByTurn[activeConversationId] || [] : [];

  const quickPrompts = [
    t.chatQuickSupport,
    t.chatQuickTask,
    t.chatQuickRecommend,
    t.chatQuickTranslate,
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-[calc(100vh-120px)]">
      {/* Threads Sidebar */}
      <aside className="lg:col-span-3 bg-white dark:bg-[#111827] border border-[#E2E6EC] dark:border-[#1F2937] rounded-xl flex flex-col max-h-[300px] lg:max-h-[calc(100vh-120px)]">
        <div className="p-4 border-b border-[#E2E6EC] dark:border-[#1F2937] flex items-center justify-between">
          <span className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
            Conversations
          </span>
          <button
            type="button"
            onClick={handleNewThread}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#1E40AF] dark:text-[#60A5FA] hover:underline cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t.chatNewThread}</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto sara-scroll divide-y divide-[#E2E6EC] dark:divide-[#1F2937]">
          {conversations.length === 0 ? (
            <div className="p-5 text-xs text-[#64748B] dark:text-[#94A3B8]">
              Your saved chat threads with Sara will appear here.
            </div>
          ) : (
            conversations.map((conv) => {
              const isSelected = conv.id === activeConversationId;
              return (
                <div
                  key={conv.id}
                  className={`group flex items-start justify-between gap-2 px-4 py-3 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[#EFF6FF] dark:bg-[#1E3A8A]/25'
                      : 'hover:bg-[#F8F9FB] dark:hover:bg-[#1E293B]/30'
                  }`}
                  onClick={() => onSelectConversation(conv.id)}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate">
                      {conv.title}
                    </div>
                    <div className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate mt-0.5">
                      {conv.lastMessagePreview || getLanguageMeta(conv.language).label}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Delete conversation"
                    onClick={async (e) => {
                      e.stopPropagation();
                      await removeConversation(conv.id);
                      if (isSelected) onSelectConversation(null);
                    }}
                    className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 text-[#64748B] hover:text-[#DC2626] transition-opacity cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* Conversation Stage */}
      <section className="lg:col-span-9 bg-white dark:bg-[#111827] border border-[#E2E6EC] dark:border-[#1F2937] rounded-xl flex flex-col max-h-[calc(100vh-120px)] min-h-[540px]">
        <div className="px-6 py-4 border-b border-[#E2E6EC] dark:border-[#1F2937] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={saraAvatarUrl}
              alt="Sara"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover object-top border border-[#E2E6EC] dark:border-[#334155] shrink-0"
            />
            <div className="min-w-0">
              <div className="font-display text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                Sara AI Assistant
              </div>
              <div className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate">
                Responding in {getLanguageMeta(language).nativeLabel} · Support, tasks & insights
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileChange}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F172A] dark:text-[#F1F5F9] border border-[#E2E6EC] dark:border-[#334155] hover:bg-[#F8F9FB] dark:hover:bg-[#1E293B] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 shrink-0" />
              <span>{t.changePhoto}</span>
            </button>
            {hasCustomAvatar && (
              <button
                type="button"
                onClick={onResetAvatar}
                title={t.resetPhoto}
                aria-label={t.resetPhoto}
                className="p-1.5 text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white border border-[#E2E6EC] dark:border-[#334155] rounded-lg transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div ref={scrollRef} className="flex-1 overflow-y-auto sara-scroll px-6 py-6 space-y-6">
          {messages.length === 0 && !sending ? (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-lg mx-auto space-y-6 py-10">
              <img
                src={saraAvatarUrl}
                alt="Sara"
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-full object-cover object-top border border-[#E2E6EC] dark:border-[#334155]"
              />
              <div className="space-y-2">
                <h2 className="font-display text-xl font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  {t.chatEmptyTitle}
                </h2>
                <p className="text-sm text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                  {t.chatEmptySub}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
                {quickPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => handleSend(prompt)}
                    className="p-3.5 text-start text-xs font-medium text-[#0F172A] dark:text-[#F1F5F9] bg-[#F8F9FB] dark:bg-[#1E293B]/60 hover:bg-[#EFF6FF] dark:hover:bg-[#1E3A8A]/30 border border-[#E2E6EC] dark:border-[#334155] rounded-lg transition-colors cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const isSara = msg.sender === 'sara';
              return (
                <div
                  key={msg.id}
                  className={`flex gap-3 ${isSara ? 'justify-start' : 'justify-end'}`}
                >
                  {isSara && (
                    <img
                      src={saraAvatarUrl}
                      alt="Sara"
                      referrerPolicy="no-referrer"
                      className="w-8 h-8 rounded-full object-cover object-top border border-[#E2E6EC] dark:border-[#334155] shrink-0 mt-0.5"
                    />
                  )}
                  <div className={`max-w-[78%] space-y-1.5 ${isSara ? '' : 'items-end flex flex-col'}`}>
                    <div
                      className={`px-4 py-3 rounded-xl text-sm leading-relaxed whitespace-pre-wrap ${
                        isSara
                          ? 'bg-[#F8F9FB] dark:bg-[#1E293B]/70 text-[#0F172A] dark:text-[#F1F5F9] border border-[#E2E6EC] dark:border-[#334155]'
                          : 'bg-[#1E40AF] text-white'
                      }`}
                    >
                      {msg.text}
                    </div>
                    {isSara && (
                      <div className="flex items-center gap-2 text-xs text-[#64748B] dark:text-[#94A3B8] px-1">
                        <span>{getLanguageMeta(msg.language).label}</span>
                        {msg.category && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="capitalize">{msg.category}</span>
                          </>
                        )}
                        {msg.sentiment && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="capitalize">{msg.sentiment}</span>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex gap-3 items-start">
              <img
                src={saraAvatarUrl}
                alt="Sara"
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover object-top border border-[#E2E6EC] dark:border-[#334155] shrink-0"
              />
              <div className="px-4 py-3 rounded-xl text-sm bg-[#F8F9FB] dark:bg-[#1E293B]/70 border border-[#E2E6EC] dark:border-[#334155] text-[#64748B] dark:text-[#94A3B8]">
                Sara is thinking...
              </div>
            </div>
          )}

          {currentSuggested.length > 0 && !sending && (
            <div className="pt-2 border-t border-[#E2E6EC] dark:border-[#1F2937] space-y-2.5">
              <div className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                Suggested follow-up actions
              </div>
              <div className="flex flex-wrap gap-2.5">
                {currentSuggested.map((act, idx) => {
                  const key = `${activeConversationId}_${idx}_${act.title}`;
                  const done = executedKeys.has(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={done}
                      onClick={() => handleExecuteSuggestedAction(act, key)}
                      className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#E2E6EC] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F1F5F9] hover:border-[#1E40AF] dark:hover:border-[#60A5FA] disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      {done ? <Check className="w-3.5 h-3.5 text-[#16A34A]" /> : <ArrowRight className="w-3.5 h-3.5 text-[#1E40AF] dark:text-[#60A5FA]" />}
                      <span>{done ? 'Added' : act.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-[#E2E6EC] dark:border-[#1F2937] space-y-2">
          {error && <p className="text-xs text-[#DC2626] dark:text-[#F87171]">{error}</p>}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-end gap-3"
          >
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder={t.chatPlaceholder}
              className="flex-1 resize-none px-4 py-2.5 text-sm rounded-lg border border-[#E2E6EC] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9] placeholder-[#64748B] focus:outline-none focus:border-[#1E40AF] dark:focus:border-[#60A5FA]"
            />
            <button
              type="submit"
              disabled={!input.trim() || sending}
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-lg transition-colors shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4 shrink-0" />
              <span>{t.chatSend}</span>
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
