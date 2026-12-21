import { useMemo, useState } from 'react';
import {
  Search,
  Languages,
  CheckCircle2,
  AlertTriangle,
  ListPlus,
  Trash2,
  MessageSquare,
  X,
} from 'lucide-react';
import {
  FIELD_LIMITS,
  type LanguageCode,
  type PriorityLevel,
  type SupportTicket,
  type TicketCategory,
  type TicketStatus,
} from '../types';
import { DICTIONARY, LANGUAGES, getLanguageMeta } from '../lib/i18n';
import { draftTicketReply, translateText } from '../lib/saraApi';
import {
  createTask,
  createTicket,
  removeTicket,
  saveTicketDraft,
  saveTicketTranslation,
  updateTicketStatus,
} from '../lib/workspaceData';

interface SupportDeskViewProps {
  uid: string;
  language: LanguageCode;
  tickets: SupportTicket[];
  showNewModal: boolean;
  onCloseNewModal: () => void;
  onOpenNewModal: () => void;
}

const STATUS_FILTERS: Array<TicketStatus | 'all'> = ['all', 'open', 'in_progress', 'escalated', 'resolved'];

const STATUS_LABELS: Record<TicketStatus, string> = {
  open: 'Open',
  in_progress: 'In progress',
  resolved: 'Resolved',
  escalated: 'Escalated',
};

const STATUS_COLORS: Record<TicketStatus, string> = {
  open: 'text-[#1E40AF] dark:text-[#93C5FD]',
  in_progress: 'text-[#D97706] dark:text-[#FBBF24]',
  escalated: 'text-[#DC2626] dark:text-[#F87171]',
  resolved: 'text-[#16A34A] dark:text-[#4ADE80]',
};

export function SupportDeskView({
  uid,
  language,
  tickets,
  showNewModal,
  onCloseNewModal,
  onOpenNewModal,
}: SupportDeskViewProps) {
  const t = DICTIONARY[language];
  const [statusFilter, setStatusFilter] = useState<TicketStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(tickets[0]?.id || null);
  const [tone, setTone] = useState<'empathetic' | 'concise' | 'formal'>('empathetic');
  const [drafting, setDrafting] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Create form state
  const [customerName, setCustomerName] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [ticketLang, setTicketLang] = useState<LanguageCode>(language);
  const [category, setCategory] = useState<TicketCategory>('general');
  const [priority, setPriority] = useState<PriorityLevel>('medium');
  const [creating, setCreating] = useState(false);

  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tickets.filter((tk) => {
      if (statusFilter !== 'all' && tk.status !== statusFilter) return false;
      if (!q) return true;
      return (
        tk.subject.toLowerCase().includes(q) ||
        tk.customerName.toLowerCase().includes(q) ||
        tk.message.toLowerCase().includes(q)
      );
    });
  }, [tickets, statusFilter, searchQuery]);

  const activeTicket = useMemo(() => {
    return (
      filteredTickets.find((tk) => tk.id === selectedId) ||
      filteredTickets[0] ||
      null
    );
  }, [filteredTickets, selectedId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim() || creating) return;
    setCreating(true);
    setError(null);
    try {
      const id = await createTicket(uid, {
        customerName: customerName.trim() || 'Customer',
        subject: subject.trim(),
        message: message.trim(),
        language: ticketLang,
        category,
        priority,
      });
      setCustomerName('');
      setSubject('');
      setMessage('');
      setSelectedId(id);
      onCloseNewModal();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create ticket.');
    } finally {
      setCreating(false);
    }
  };

  const handleDraftReply = async () => {
    if (!activeTicket || drafting) return;
    setDrafting(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await draftTicketReply({
        customerName: activeTicket.customerName,
        subject: activeTicket.subject,
        message: activeTicket.message,
        language: activeTicket.language,
        tone,
      });
      await saveTicketDraft(activeTicket.id, res.draft, res.sentiment, res.priority);
      setFeedback('AI reply drafted and saved in the customer’s language.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not draft reply.');
    } finally {
      setDrafting(false);
    }
  };

  const handleTranslate = async () => {
    if (!activeTicket || translating) return;
    setTranslating(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await translateText({
        text: activeTicket.message,
        targetLanguage: language,
      });
      await saveTicketTranslation(uid, activeTicket.id, res.translatedText, language, activeTicket.category);
      setFeedback(`Translated into ${getLanguageMeta(language).label}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not translate ticket.');
    } finally {
      setTranslating(false);
    }
  };

  const handleCreateFollowUp = async () => {
    if (!activeTicket) return;
    setError(null);
    try {
      await createTask(uid, {
        title: `Follow up: ${activeTicket.subject}`.slice(0, FIELD_LIMITS.title),
        description: activeTicket.message.slice(0, 400),
        priority: activeTicket.priority,
        category: 'support',
        language,
        sourceTicketId: activeTicket.id,
      });
      setFeedback('Follow-up task added to your Tasks board.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create task.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-[#E2E6EC]/70 dark:bg-[#1E293B] rounded-lg overflow-x-auto">
          {STATUS_FILTERS.map((st) => {
            const active = statusFilter === st;
            const label =
              st === 'all'
                ? t.statusAll
                : st === 'open'
                ? t.statusOpen
                : st === 'in_progress'
                ? t.statusInProgress
                : st === 'escalated'
                ? t.statusEscalated
                : t.statusResolved;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-[#F1F5F9] shadow-sm'
                    : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-[#64748B] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.supportSearch}
            className="w-full ps-9 pe-3 py-2 text-sm rounded-lg border border-[#E2E6EC] dark:border-[#334155] bg-white dark:bg-[#111827] text-[#0F172A] dark:text-[#F1F5F9] placeholder-[#64748B] focus:outline-none focus:border-[#1E40AF]"
          />
        </div>
      </div>

      {/* Main Split View */}
      {filteredTickets.length === 0 ? (
        <div className="bg-white dark:bg-[#111827] border border-[#E2E6EC] dark:border-[#1F2937] rounded-xl p-12 text-center space-y-4">
          <h2 className="font-display text-lg font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            {t.supportEmptyTitle}
          </h2>
          <p className="text-sm text-[#475569] dark:text-[#94A3B8] max-w-md mx-auto">
            {t.supportEmptySub}
          </p>
          <button
            type="button"
            onClick={onOpenNewModal}
            className="px-4 py-2 text-sm font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] rounded-lg transition-colors cursor-pointer"
          >
            {t.supportNewTicket}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Queue List */}
          <div className="lg:col-span-5 bg-white dark:bg-[#111827] border border-[#E2E6EC] dark:border-[#1F2937] rounded-xl divide-y divide-[#E2E6EC] dark:divide-[#1F2937] overflow-hidden max-h-[680px] overflow-y-auto sara-scroll">
            {filteredTickets.map((tk) => {
              const isSelected = activeTicket?.id === tk.id;
              return (
                <button
                  key={tk.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(tk.id);
                    setFeedback(null);
                    setError(null);
                  }}
                  className={`w-full text-start p-4 transition-colors cursor-pointer space-y-1.5 ${
                    isSelected
                      ? 'bg-[#EFF6FF] dark:bg-[#1E3A8A]/25'
                      : 'hover:bg-[#F8F9FB] dark:hover:bg-[#1E293B]/30'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate">
                      {tk.subject}
                    </span>
                    <span className={`text-xs font-medium whitespace-nowrap shrink-0 ${STATUS_COLORS[tk.status]}`}>
                      {STATUS_LABELS[tk.status]}
                    </span>
                  </div>
                  <div className="text-xs text-[#64748B] dark:text-[#94A3B8] flex items-center gap-1.5 flex-wrap">
                    <span>{tk.customerName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{getLanguageMeta(tk.language).label}</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{tk.priority} priority</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Detail Pane */}
          {activeTicket && (
            <div className="lg:col-span-7 bg-white dark:bg-[#111827] border border-[#E2E6EC] dark:border-[#1F2937] rounded-xl p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-[#E2E6EC] dark:border-[#1F2937]">
                <div className="space-y-1 min-w-0">
                  <h2 className="font-display text-lg font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    {activeTicket.subject}
                  </h2>
                  <div className="text-xs text-[#64748B] dark:text-[#94A3B8] flex items-center gap-2 flex-wrap">
                    <span>{activeTicket.customerName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{getLanguageMeta(activeTicket.language).nativeLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{activeTicket.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className={`font-medium ${STATUS_COLORS[activeTicket.status]}`}>
                      {STATUS_LABELS[activeTicket.status]}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  {activeTicket.status !== 'resolved' ? (
                    <button
                      type="button"
                      onClick={() => updateTicketStatus(uid, activeTicket.id, 'resolved', activeTicket.language, activeTicket.category)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#16A34A] dark:text-[#4ADE80] border border-[#BBF7D0] dark:border-[#166534] rounded-lg hover:bg-[#F0FDF4] dark:hover:bg-[#14532D]/30 transition-colors cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{t.supportResolve}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => updateTicketStatus(uid, activeTicket.id, 'open', activeTicket.language, activeTicket.category)}
                      className="px-3 py-1.5 text-xs font-medium text-[#475569] dark:text-[#94A3B8] border border-[#E2E6EC] dark:border-[#334155] rounded-lg hover:bg-[#F8F9FB] dark:hover:bg-[#1E293B] cursor-pointer"
                    >
                      {t.supportReopen}
                    </button>
                  )}

                  {activeTicket.status !== 'escalated' && (
                    <button
                      type="button"
                      onClick={() => updateTicketStatus(uid, activeTicket.id, 'escalated', activeTicket.language, activeTicket.category)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#DC2626] dark:text-[#F87171] border border-[#FECACA] dark:border-[#7F1D1D] rounded-lg hover:bg-[#FEF2F2] dark:hover:bg-[#7F1D1D]/20 transition-colors cursor-pointer"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>{t.supportEscalate}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    aria-label={t.deleteLabel}
                    onClick={async () => {
                      await removeTicket(activeTicket.id);
                      setSelectedId(null);
                    }}
                    className="p-1.5 text-[#64748B] hover:text-[#DC2626] rounded-lg transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                <div className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                  Customer message ({getLanguageMeta(activeTicket.language).label})
                </div>
                <p
                  dir={getLanguageMeta(activeTicket.language).dir}
                  className="text-sm leading-relaxed text-[#0F172A] dark:text-[#F1F5F9] whitespace-pre-wrap"
                >
                  {activeTicket.message}
                </p>
              </div>

              {activeTicket.translatedMessage && (
                <div className="p-4 rounded-lg bg-[#F8F9FB] dark:bg-[#1E293B]/60 border border-[#E2E6EC] dark:border-[#334155] space-y-1.5">
                  <div className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                    Translated preview
                  </div>
                  <p className="text-sm leading-relaxed text-[#0F172A] dark:text-[#F1F5F9] whitespace-pre-wrap">
                    {activeTicket.translatedMessage}
                  </p>
                </div>
              )}

              {/* Actions */}
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <select
                  aria-label="Reply tone"
                  value={tone}
                  onChange={(e) => setTone(e.target.value as 'empathetic' | 'concise' | 'formal')}
                  className="px-3 py-2 text-xs font-medium rounded-lg border border-[#E2E6EC] dark:border-[#334155] bg-white dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9] cursor-pointer"
                >
                  <option value="empathetic">Empathetic tone</option>
                  <option value="concise">Concise tone</option>
                  <option value="formal">Formal tone</option>
                </select>

                <button
                  type="button"
                  disabled={drafting}
                  onClick={handleDraftReply}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>{drafting ? 'Drafting...' : t.supportDraftReply}</span>
                </button>

                <button
                  type="button"
                  disabled={translating}
                  onClick={handleTranslate}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#0F172A] dark:text-[#F1F5F9] border border-[#E2E6EC] dark:border-[#334155] hover:bg-[#F8F9FB] dark:hover:bg-[#1E293B] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                >
                  <Languages className="w-3.5 h-3.5" />
                  <span>{translating ? 'Translating...' : t.supportTranslate}</span>
                </button>

                <button
                  type="button"
                  onClick={handleCreateFollowUp}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#0F172A] dark:text-[#F1F5F9] border border-[#E2E6EC] dark:border-[#334155] hover:bg-[#F8F9FB] dark:hover:bg-[#1E293B] rounded-lg transition-colors cursor-pointer"
                >
                  <ListPlus className="w-3.5 h-3.5" />
                  <span>{t.supportCreateTask}</span>
                </button>
              </div>

              {feedback && <p className="text-xs text-[#16A34A] dark:text-[#4ADE80]">{feedback}</p>}
              {error && <p className="text-xs text-[#DC2626] dark:text-[#F87171]">{error}</p>}

              {activeTicket.aiDraft && (
                <div className="pt-5 border-t border-[#E2E6EC] dark:border-[#1F2937] space-y-2">
                  <div className="text-xs font-medium text-[#1E40AF] dark:text-[#93C5FD]">
                    Sara’s drafted reply ({getLanguageMeta(activeTicket.language).label})
                  </div>
                  <div
                    dir={getLanguageMeta(activeTicket.language).dir}
                    className="p-4 rounded-lg bg-[#EFF6FF]/60 dark:bg-[#1E3A8A]/20 border border-[#BFDBFE] dark:border-[#1E3A8A] text-sm leading-relaxed text-[#0F172A] dark:text-[#F1F5F9] whitespace-pre-wrap"
                  >
                    {activeTicket.aiDraft}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* New Ticket Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white dark:bg-[#111827] border border-[#E2E6EC] dark:border-[#1F2937] rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                {t.supportNewTicket}
              </h3>
              <button
                type="button"
                onClick={onCloseNewModal}
                aria-label="Close modal"
                className="p-1 text-[#64748B] hover:text-[#0F172A] dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#475569] dark:text-[#94A3B8] mb-1">
                    Customer name
                  </label>
                  <input
                    required
                    maxLength={FIELD_LIMITS.customerName}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Nadia Hassan"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[#E2E6EC] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] dark:text-[#94A3B8] mb-1">
                    Customer language
                  </label>
                  <select
                    value={ticketLang}
                    onChange={(e) => setTicketLang(e.target.value as LanguageCode)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[#E2E6EC] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9]"
                  >
                    {LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.label} ({l.nativeLabel})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#475569] dark:text-[#94A3B8] mb-1">
                  Subject
                </label>
                <input
                  required
                  maxLength={FIELD_LIMITS.subject}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Brief summary of the request"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#E2E6EC] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9]"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#475569] dark:text-[#94A3B8] mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as TicketCategory)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[#E2E6EC] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9]"
                  >
                    <option value="general">General</option>
                    <option value="billing">Billing</option>
                    <option value="technical">Technical</option>
                    <option value="account">Account</option>
                    <option value="onboarding">Onboarding</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] dark:text-[#94A3B8] mb-1">
                    Priority
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[#E2E6EC] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9]"
                  >
                    <option value="low">{t.priorityLow}</option>
                    <option value="medium">{t.priorityMedium}</option>
                    <option value="high">{t.priorityHigh}</option>
                    <option value="urgent">{t.priorityUrgent}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#475569] dark:text-[#94A3B8] mb-1">
                  Message
                </label>
                <textarea
                  required
                  rows={4}
                  maxLength={FIELD_LIMITS.message}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Paste the customer’s message in any supported language..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#E2E6EC] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9]"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onCloseNewModal}
                  className="px-4 py-2 text-sm font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-5 py-2 text-sm font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {creating ? 'Creating...' : t.create}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
