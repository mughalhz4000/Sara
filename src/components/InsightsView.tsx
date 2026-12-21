import { useState } from 'react';
import { RefreshCw, Check, X } from 'lucide-react';
import {
  type FocusArea,
  type LanguageCode,
  type Recommendation,
  type SupportTicket,
  type WorkspaceTask,
} from '../types';
import { DICTIONARY, getLanguageMeta } from '../lib/i18n';
import { generateRecommendations } from '../lib/saraApi';
import {
  createTask,
  saveRecommendations,
  updateRecommendationStatus,
  updateUserPreference,
} from '../lib/workspaceData';

interface InsightsViewProps {
  uid: string;
  language: LanguageCode;
  focusArea: FocusArea;
  tickets: SupportTicket[];
  tasks: WorkspaceTask[];
  recommendations: Recommendation[];
}

export function InsightsView({
  uid,
  language,
  focusArea,
  tickets,
  tasks,
  recommendations,
}: InsightsViewProps) {
  const t = DICTIONARY[language];
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const activeRecs = recommendations.filter((r) => r.status === 'active');
  const pastRecs = recommendations.filter((r) => r.status !== 'active');

  const handleGenerate = async () => {
    if (generating) return;
    setGenerating(true);
    setError(null);
    setStatusMessage(null);
    try {
      const langCounts = new Map<string, number>();
      tickets.forEach((tk) => {
        const name = getLanguageMeta(tk.language).label;
        langCounts.set(name, (langCounts.get(name) || 0) + 1);
      });
      const topLanguages = Array.from(langCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([k]) => k);

      const res = await generateRecommendations({
        language,
        focusArea,
        tickets: tickets.slice(0, 12).map((tk) => ({
          subject: tk.subject,
          status: tk.status,
          priority: tk.priority,
          language: tk.language,
          sentiment: tk.sentiment,
        })),
        tasks: tasks.slice(0, 12).map((tk) => ({
          title: tk.title,
          status: tk.status,
          priority: tk.priority,
          category: tk.category,
        })),
        topLanguages,
      });

      await saveRecommendations(uid, language, res.recommendations);
      setStatusMessage(`Generated ${res.recommendations.length} personalized recommendations.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate recommendations.');
    } finally {
      setGenerating(false);
    }
  };

  const handleAccept = async (rec: Recommendation) => {
    try {
      await createTask(uid, {
        title: rec.suggestedTaskTitle || rec.title,
        description: rec.rationale,
        priority: rec.impact === 'high' ? 'high' : rec.impact === 'medium' ? 'medium' : 'low',
        category: rec.category === 'language' || rec.category === 'support' ? 'support' : 'operations',
        language,
      });
      await updateRecommendationStatus(uid, rec.id, 'accepted', language, rec.category);
      setStatusMessage(`Added "${rec.suggestedTaskTitle || rec.title}" to your Tasks board.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not accept recommendation.');
    }
  };

  const handleDismiss = async (rec: Recommendation) => {
    try {
      await updateRecommendationStatus(uid, rec.id, 'dismissed', language, rec.category);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not dismiss recommendation.');
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-[#111827] border border-[#E2E6EC] dark:border-[#1F2937] rounded-xl p-5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
            Focus area
          </span>
          <select
            aria-label="Workspace focus area"
            value={focusArea}
            onChange={(e) => updateUserPreference(uid, { focusArea: e.target.value as FocusArea })}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E2E6EC] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9] cursor-pointer"
          >
            <option value="support">Customer support</option>
            <option value="operations">Operations</option>
            <option value="sales">Sales & retention</option>
            <option value="product">Product feedback</option>
            <option value="general">General</option>
          </select>
        </div>

        <button
          type="button"
          disabled={generating}
          onClick={handleGenerate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${generating ? 'animate-spin' : ''}`} />
          <span>{generating ? t.insightsRefreshing : t.insightsRefresh}</span>
        </button>
      </div>

      {statusMessage && <p className="text-xs text-[#16A34A] dark:text-[#4ADE80]">{statusMessage}</p>}
      {error && <p className="text-xs text-[#DC2626] dark:text-[#F87171]">{error}</p>}

      {activeRecs.length === 0 ? (
        <div className="bg-white dark:bg-[#111827] border border-[#E2E6EC] dark:border-[#1F2937] rounded-xl p-12 text-center space-y-4">
          <h2 className="font-display text-lg font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            {t.insightsEmptyTitle}
          </h2>
          <p className="text-sm text-[#475569] dark:text-[#94A3B8] max-w-md mx-auto">
            {t.insightsEmptySub}
          </p>
          <button
            type="button"
            disabled={generating}
            onClick={handleGenerate}
            className="px-4 py-2 text-sm font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] disabled:opacity-60 rounded-lg cursor-pointer"
          >
            {generating ? t.insightsRefreshing : t.insightsRefresh}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {activeRecs.map((rec) => (
            <article
              key={rec.id}
              className="bg-white dark:bg-[#111827] border border-[#E2E6EC] dark:border-[#1F2937] rounded-xl p-6 flex flex-col justify-between gap-5"
            >
              <div className="space-y-2.5">
                <div className="text-xs text-[#64748B] dark:text-[#94A3B8] capitalize flex items-center gap-2">
                  <span>{rec.category}</span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      rec.impact === 'high'
                        ? 'text-[#DC2626] dark:text-[#F87171] font-medium'
                        : rec.impact === 'medium'
                        ? 'text-[#D97706] dark:text-[#FBBF24] font-medium'
                        : 'text-[#64748B] dark:text-[#94A3B8]'
                    }
                  >
                    {rec.impact} impact
                  </span>
                </div>
                <h3 className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  {rec.title}
                </h3>
                <p className="text-sm text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                  {rec.rationale}
                </p>
              </div>

              <div className="flex items-center justify-between gap-3 pt-4 border-t border-[#E2E6EC] dark:border-[#1F2937]">
                <button
                  type="button"
                  onClick={() => handleAccept(rec)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] rounded-lg transition-colors cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{rec.actionLabel || t.insightsAccept}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDismiss(rec)}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>{t.insightsDismiss}</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {pastRecs.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
            Previously reviewed
          </h3>
          <div className="bg-white dark:bg-[#111827] border border-[#E2E6EC] dark:border-[#1F2937] rounded-xl divide-y divide-[#E2E6EC] dark:divide-[#1F2937]">
            {pastRecs.slice(0, 6).map((rec) => (
              <div key={rec.id} className="px-5 py-3 flex items-center justify-between gap-4 text-sm">
                <span className="text-[#475569] dark:text-[#94A3B8] truncate">{rec.title}</span>
                <span className="text-xs font-medium capitalize text-[#64748B] dark:text-[#94A3B8] shrink-0">
                  {rec.status}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
