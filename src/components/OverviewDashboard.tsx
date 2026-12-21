import { useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  AreaChart,
  Area,
} from 'recharts';
import { ArrowRight, Download } from 'lucide-react';
import {
  type AnalyticsEvent,
  type LanguageCode,
  type NavSection,
  type Recommendation,
  type SupportTicket,
  type ThemeMode,
  type WorkspaceTask,
} from '../types';
import { DICTIONARY, getLanguageMeta } from '../lib/i18n';

interface OverviewDashboardProps {
  language: LanguageCode;
  theme: ThemeMode;
  tickets: SupportTicket[];
  tasks: WorkspaceTask[];
  recommendations: Recommendation[];
  events: AnalyticsEvent[];
  seeded: boolean;
  seeding: boolean;
  onLoadSample: () => Promise<void>;
  onNavigate: (section: NavSection) => void;
}

const EVENT_LABELS: Record<string, string> = {
  chat_turn: 'AI conversation turn',
  ticket_created: 'Support ticket opened',
  ticket_resolved: 'Support ticket resolved',
  task_created: 'Task created',
  task_completed: 'Task completed',
  recommendation_accepted: 'Recommendation accepted',
  translation_used: 'Message translated',
  payment_submitted: 'JazzCash payment submitted',
  payment_verified: 'JazzCash payment verified',
};

function formatTime(ts: { toDate?: () => Date } | null): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Just now';
  try {
    return ts.toDate().toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Just now';
  }
}

export function OverviewDashboard({
  language,
  theme,
  tickets,
  tasks,
  recommendations,
  events,
  seeded,
  seeding,
  onLoadSample,
  onNavigate,
}: OverviewDashboardProps) {
  const t = DICTIONARY[language];
  const isEmpty = tickets.length === 0 && tasks.length === 0 && events.length === 0;
  const isDark = theme === 'dark';

  const metrics = useMemo(() => {
    const openTickets = tickets.filter((tk) => tk.status === 'open' || tk.status === 'in_progress' || tk.status === 'escalated').length;
    const resolvedTickets = tickets.filter((tk) => tk.status === 'resolved').length;
    const resolutionRate = tickets.length > 0 ? Math.round((resolvedTickets / tickets.length) * 100) : 0;
    const completedTasks = tasks.filter((tk) => tk.status === 'done').length;

    const langSet = new Set<string>();
    tickets.forEach((tk) => langSet.add(tk.language));
    events.forEach((ev) => langSet.add(ev.language));
    if (langSet.size === 0) langSet.add(language);

    return {
      openTickets,
      resolvedTickets,
      resolutionRate,
      completedTasks,
      totalTasks: tasks.length,
      languagesActive: langSet.size,
      activeRecommendations: recommendations.filter((r) => r.status === 'active').length,
    };
  }, [tickets, tasks, recommendations, events, language]);

  const activitySeries = useMemo(() => {
    const counts = new Map<string, number>();
    const order: string[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const label = d.toLocaleDateString(undefined, { weekday: 'short' });
      counts.set(label, 0);
      order.push(label);
    }

    const bumpDate = (ts: { toDate?: () => Date } | null) => {
      if (!ts || typeof ts.toDate !== 'function') {
        const today = order[order.length - 1];
        counts.set(today, (counts.get(today) || 0) + 1);
        return;
      }
      const label = ts.toDate().toLocaleDateString(undefined, { weekday: 'short' });
      if (counts.has(label)) {
        counts.set(label, (counts.get(label) || 0) + 1);
      }
    };

    events.forEach((e) => bumpDate(e.createdAt));
    tickets.forEach((tk) => bumpDate(tk.createdAt));
    tasks.forEach((tk) => bumpDate(tk.createdAt));

    return order.map((day) => ({ day, actions: counts.get(day) || 0 }));
  }, [events, tickets, tasks]);

  const languageData = useMemo(() => {
    const map = new Map<LanguageCode, number>();
    tickets.forEach((tk) => map.set(tk.language, (map.get(tk.language) || 0) + 1));
    events.forEach((ev) => map.set(ev.language, (map.get(ev.language) || 0) + 1));
    if (map.size === 0) map.set(language, 0);

    return Array.from(map.entries())
      .map(([code, count]) => ({
        language: getLanguageMeta(code).label,
        count,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [tickets, events, language]);

  const sentimentSummary = useMemo(() => {
    const counts = { positive: 0, neutral: 0, concerned: 0, urgent: 0 };
    tickets.forEach((tk) => {
      if (tk.sentiment in counts) counts[tk.sentiment]++;
    });
    const total = tickets.length || 1;
    return [
      { key: 'positive', label: 'Positive', count: counts.positive, pct: Math.round((counts.positive / total) * 100), color: '#16A34A' },
      { key: 'neutral', label: 'Neutral', count: counts.neutral, pct: Math.round((counts.neutral / total) * 100), color: '#64748B' },
      { key: 'concerned', label: 'Concerned', count: counts.concerned, pct: Math.round((counts.concerned / total) * 100), color: '#D97706' },
      { key: 'urgent', label: 'Urgent', count: counts.urgent, pct: Math.round((counts.urgent / total) * 100), color: '#DC2626' },
    ];
  }, [tickets]);

  const axisColor = isDark ? '#94A3B8' : '#64748B';
  const gridColor = isDark ? '#1F2937' : '#E2E6EC';
  const tooltipBg = isDark ? '#0F172A' : '#FFFFFF';
  const tooltipBorder = isDark ? '#334155' : '#E2E6EC';

  return (
    <div className="space-y-8">
      {/* Intro & Sample Loader */}
      {isEmpty && !seeded && (
        <div className="bg-white dark:bg-[#111827] border border-[#E2E6EC] dark:border-[#1F2937] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 max-w-xl">
            <h2 className="font-display text-lg font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              Welcome to your Sara workspace
            </h2>
            <p className="text-sm text-[#475569] dark:text-[#94A3B8]">
              Start fresh with a chat or ticket, or populate your dashboard with sample multilingual support tickets, tasks, and insights.
            </p>
          </div>
          <button
            type="button"
            disabled={seeding}
            onClick={onLoadSample}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>{seeding ? t.loadingSample : t.loadSample}</span>
          </button>
        </div>
      )}

      {/* KPI Strip — flat single-elevation row with subtle dividers */}
      <section className="grid grid-cols-2 lg:grid-cols-4 bg-white dark:bg-[#111827] border border-[#E2E6EC] dark:border-[#1F2937] rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-[#E2E6EC] dark:divide-[#1F2937] rtl:lg:divide-x-reverse">
        <button
          type="button"
          onClick={() => onNavigate('support')}
          className="p-6 text-start hover:bg-[#F8F9FB] dark:hover:bg-[#1E293B]/40 transition-colors cursor-pointer"
        >
          <div className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
            {t.kpiTicketsOpen}
          </div>
          <div className="mt-2 font-mono text-3xl font-semibold tracking-tight tabular-nums text-[#0F172A] dark:text-[#F1F5F9]">
            {metrics.openTickets}
          </div>
          <div className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
            {tickets.length} total recorded
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('tasks')}
          className="p-6 text-start hover:bg-[#F8F9FB] dark:hover:bg-[#1E293B]/40 transition-colors cursor-pointer"
        >
          <div className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
            {t.kpiTasksCompleted}
          </div>
          <div className="mt-2 font-mono text-3xl font-semibold tracking-tight tabular-nums text-[#0F172A] dark:text-[#F1F5F9]">
            {metrics.completedTasks}
          </div>
          <div className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
            of {metrics.totalTasks} tasks
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('support')}
          className="p-6 text-start hover:bg-[#F8F9FB] dark:hover:bg-[#1E293B]/40 transition-colors cursor-pointer"
        >
          <div className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
            {t.kpiResolutionRate}
          </div>
          <div className="mt-2 font-mono text-3xl font-semibold tracking-tight tabular-nums text-[#0F172A] dark:text-[#F1F5F9]">
            {metrics.resolutionRate}%
          </div>
          <div className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
            {metrics.resolvedTickets} resolved
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('insights')}
          className="p-6 text-start hover:bg-[#F8F9FB] dark:hover:bg-[#1E293B]/40 transition-colors cursor-pointer"
        >
          <div className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
            {t.kpiLanguagesActive}
          </div>
          <div className="mt-2 font-mono text-3xl font-semibold tracking-tight tabular-nums text-[#0F172A] dark:text-[#F1F5F9]">
            {metrics.languagesActive}
          </div>
          <div className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
            {metrics.activeRecommendations} pending insights
          </div>
        </button>
      </section>

      {/* Primary Charts Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-[#111827] border border-[#E2E6EC] dark:border-[#1F2937] rounded-xl p-6 space-y-5">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              {t.chartActivityTitle}
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5">
              {t.chartActivitySub}
            </p>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={activitySeries} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <defs>
                  <linearGradient id="saraActivityFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={isDark ? '#3B82F6' : '#1E40AF'} stopOpacity={0.22} />
                    <stop offset="95%" stopColor={isDark ? '#3B82F6' : '#1E40AF'} stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="day" tick={{ fill: axisColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: axisColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: tooltipBg,
                    borderColor: tooltipBorder,
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: isDark ? '#F1F5F9' : '#0F172A',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="actions"
                  stroke={isDark ? '#60A5FA' : '#1E40AF'}
                  strokeWidth={2}
                  fill="url(#saraActivityFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-[#111827] border border-[#E2E6EC] dark:border-[#1F2937] rounded-xl p-6 space-y-5">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              {t.chartLanguageTitle}
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5">
              {t.chartLanguageSub}
            </p>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={languageData} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fill: axisColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="language" width={72} tick={{ fill: axisColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: tooltipBg,
                    borderColor: tooltipBorder,
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: isDark ? '#F1F5F9' : '#0F172A',
                  }}
                />
                <Bar dataKey="count" fill={isDark ? '#3B82F6' : '#1E40AF'} radius={[0, 4, 4, 0]} barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Sentiment + Recent Activity */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white dark:bg-[#111827] border border-[#E2E6EC] dark:border-[#1F2937] rounded-xl p-6 space-y-5">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              {t.chartSentimentTitle}
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5">
              {t.chartSentimentSub}
            </p>
          </div>

          <div className="space-y-4">
            {sentimentSummary.map((item) => (
              <div key={item.key} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">{item.label}</span>
                  <span className="font-mono tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                    {item.count} · {item.pct}%
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-[#F1F5F9] dark:bg-[#1F2937] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${item.pct}%`, backgroundColor: item.color }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-[#E2E6EC] dark:border-[#1F2937]">
            <button
              type="button"
              onClick={() => onNavigate('insights')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1E40AF] dark:text-[#60A5FA] hover:underline cursor-pointer"
            >
              <span>Review Sara’s personalized recommendations</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white dark:bg-[#111827] border border-[#E2E6EC] dark:border-[#1F2937] rounded-xl overflow-hidden flex flex-col">
          <div className="px-6 py-5 border-b border-[#E2E6EC] dark:border-[#1F2937] flex items-center justify-between gap-4">
            <h2 className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              {t.recentActivityTitle}
            </h2>
            <div className="flex items-center gap-3 shrink-0">
              <span className="font-mono text-xs tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                {events.length}
              </span>
              {events.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;
                    const header = ['Event', 'Language', 'Category', 'Sentiment', 'Time'].join(',');
                    const rows = events.map((ev) =>
                      [
                        escapeCsv(EVENT_LABELS[ev.eventType] || ev.eventType),
                        escapeCsv(getLanguageMeta(ev.language).label),
                        escapeCsv(ev.category),
                        escapeCsv(ev.sentiment || ''),
                        escapeCsv(formatTime(ev.createdAt)),
                      ].join(',')
                    );
                    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = `sara-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
                    link.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1E40AF] dark:text-[#60A5FA] hover:underline whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t.exportCsv}</span>
                </button>
              )}
            </div>
          </div>

          {events.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#64748B] dark:text-[#94A3B8]">
              Activity will appear here as you chat with Sara, resolve tickets, translate messages, and complete tasks.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#E2E6EC] dark:border-[#1F2937] text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                    <th className="px-6 py-3 text-start font-medium">Event</th>
                    <th className="px-4 py-3 text-start font-medium">Language</th>
                    <th className="px-4 py-3 text-start font-medium">Category</th>
                    <th className="px-6 py-3 text-end font-medium">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E6EC] dark:divide-[#1F2937]">
                  {events.slice(0, 7).map((ev) => (
                    <tr key={ev.id} className="hover:bg-[#F8F9FB] dark:hover:bg-[#1E293B]/30 transition-colors">
                      <td className="px-6 py-3 text-[#0F172A] dark:text-[#F1F5F9] whitespace-nowrap">
                        {EVENT_LABELS[ev.eventType] || ev.eventType}
                      </td>
                      <td className="px-4 py-3 text-[#475569] dark:text-[#94A3B8] whitespace-nowrap">
                        {getLanguageMeta(ev.language).label}
                      </td>
                      <td className="px-4 py-3 text-[#475569] dark:text-[#94A3B8] capitalize whitespace-nowrap">
                        {ev.category}
                      </td>
                      <td className="px-6 py-3 text-end font-mono text-xs tabular-nums text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap">
                        {formatTime(ev.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
