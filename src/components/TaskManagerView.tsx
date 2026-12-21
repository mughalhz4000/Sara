import { useState } from 'react';
import { Trash2, X, LayoutGrid, List } from 'lucide-react';
import {
  FIELD_LIMITS,
  type LanguageCode,
  type PriorityLevel,
  type TaskCategory,
  type TaskStatus,
  type WorkspaceTask,
} from '../types';
import { DICTIONARY } from '../lib/i18n';
import { suggestTasksFromGoal } from '../lib/saraApi';
import { createTask, removeTask, updateTaskStatus } from '../lib/workspaceData';

interface TaskManagerViewProps {
  uid: string;
  language: LanguageCode;
  tasks: WorkspaceTask[];
  showNewModal: boolean;
  onCloseNewModal: () => void;
  onOpenNewModal: () => void;
}

const PRIORITY_TEXT: Record<PriorityLevel, string> = {
  low: 'text-[#64748B] dark:text-[#94A3B8]',
  medium: 'text-[#1E40AF] dark:text-[#93C5FD]',
  high: 'text-[#D97706] dark:text-[#FBBF24]',
  urgent: 'text-[#DC2626] dark:text-[#F87171]',
};

export function TaskManagerView({
  uid,
  language,
  tasks,
  showNewModal,
  onCloseNewModal,
  onOpenNewModal,
}: TaskManagerViewProps) {
  const t = DICTIONARY[language];
  const [viewMode, setViewMode] = useState<'board' | 'list'>('board');
  const [goalInput, setGoalInput] = useState('');
  const [planning, setPlanning] = useState(false);
  const [planMessage, setPlanMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Manual task creation
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<PriorityLevel>('medium');
  const [category, setCategory] = useState<TaskCategory>('operations');
  const [dueDate, setDueDate] = useState('');
  const [assignee, setAssignee] = useState('');
  const [creating, setCreating] = useState(false);

  const columns: Array<{ id: TaskStatus; label: string }> = [
    { id: 'todo', label: t.taskTodo },
    { id: 'in_progress', label: t.taskInProgress },
    { id: 'review', label: t.taskReview },
    { id: 'done', label: t.taskDone },
  ];

  const handlePlanGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalInput.trim() || planning) return;
    setPlanning(true);
    setError(null);
    setPlanMessage(null);
    try {
      const result = await suggestTasksFromGoal({ goal: goalInput.trim(), language });
      for (const item of result.tasks) {
        const due = new Date(Date.now() + item.dueDays * 86400000).toISOString().slice(0, 10);
        await createTask(uid, {
          title: item.title,
          description: item.description,
          priority: item.priority,
          category: item.category,
          language,
          dueDate: due,
          assignee: 'Sara Planner',
        });
      }
      setPlanMessage(`Added ${result.tasks.length} prioritized tasks to your board.`);
      setGoalInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to break down goal.');
    } finally {
      setPlanning(false);
    }
  };

  const handleCreateManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || creating) return;
    setCreating(true);
    setError(null);
    try {
      await createTask(uid, {
        title: title.trim(),
        description: description.trim(),
        priority,
        category,
        language,
        dueDate: dueDate || undefined,
        assignee: assignee.trim() || undefined,
      });
      setTitle('');
      setDescription('');
      setDueDate('');
      setAssignee('');
      onCloseNewModal();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create task.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* AI Goal Breakdown Bar */}
      <form
        onSubmit={handlePlanGoal}
        className="bg-white dark:bg-[#111827] border border-[#E2E6EC] dark:border-[#1F2937] rounded-xl p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center"
      >
        <input
          type="text"
          value={goalInput}
          onChange={(e) => setGoalInput(e.target.value)}
          placeholder={t.tasksPlanPlaceholder}
          maxLength={600}
          className="flex-1 px-3.5 py-2 text-sm rounded-lg border border-[#E2E6EC] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9] placeholder-[#64748B] focus:outline-none focus:border-[#1E40AF]"
        />
        <button
          type="submit"
          disabled={!goalInput.trim() || planning}
          className="px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {planning ? 'Planning...' : t.tasksPlanGoal}
        </button>
      </form>

      {planMessage && <p className="text-xs text-[#16A34A] dark:text-[#4ADE80]">{planMessage}</p>}
      {error && <p className="text-xs text-[#DC2626] dark:text-[#F87171]">{error}</p>}

      {/* View Switcher */}
      <div className="flex items-center justify-between gap-4">
        <span className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8] tabular-nums">
          {tasks.length} tasks total
        </span>
        <div className="flex items-center gap-1 p-1 bg-[#E2E6EC]/70 dark:bg-[#1E293B] rounded-lg">
          <button
            type="button"
            onClick={() => setViewMode('board')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              viewMode === 'board'
                ? 'bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-[#F1F5F9] shadow-sm'
                : 'text-[#475569] dark:text-[#94A3B8]'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>{t.tasksBoardView}</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              viewMode === 'list'
                ? 'bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-[#F1F5F9] shadow-sm'
                : 'text-[#475569] dark:text-[#94A3B8]'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>{t.tasksListView}</span>
          </button>
        </div>
      </div>

      {tasks.length === 0 ? (
        <div className="bg-white dark:bg-[#111827] border border-[#E2E6EC] dark:border-[#1F2937] rounded-xl p-12 text-center space-y-4">
          <h2 className="font-display text-lg font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            {t.tasksEmptyTitle}
          </h2>
          <p className="text-sm text-[#475569] dark:text-[#94A3B8] max-w-md mx-auto">
            {t.tasksEmptySub}
          </p>
          <button
            type="button"
            onClick={onOpenNewModal}
            className="px-4 py-2 text-sm font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] rounded-lg cursor-pointer"
          >
            {t.tasksNewTask}
          </button>
        </div>
      ) : viewMode === 'board' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 items-start">
          {columns.map((col) => {
            const colTasks = tasks.filter((tk) => tk.status === col.id);
            return (
              <div key={col.id} className="space-y-3">
                <div className="flex items-center justify-between px-1 pb-2 border-b border-[#E2E6EC] dark:border-[#1F2937]">
                  <h3 className="text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    {col.label}
                  </h3>
                  <span className="font-mono text-xs tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                    {colTasks.length}
                  </span>
                </div>

                <div className="space-y-3">
                  {colTasks.map((tk) => (
                      <div
                        key={tk.id}
                        className="bg-white dark:bg-[#111827] border border-[#E2E6EC] dark:border-[#1F2937] rounded-xl p-4 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9] leading-snug">
                            {tk.title}
                          </h4>
                          <button
                            type="button"
                            aria-label={t.deleteLabel}
                            onClick={() => removeTask(tk.id)}
                            className="p-1 text-[#94A3B8] hover:text-[#DC2626] shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {tk.description && (
                          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] line-clamp-3 leading-relaxed">
                            {tk.description}
                          </p>
                        )}

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E2E6EC] dark:border-[#1F2937]">
                          <span className={`text-xs font-medium capitalize truncate ${PRIORITY_TEXT[tk.priority]}`}>
                            {tk.priority}
                            {tk.dueDate ? ` · ${tk.dueDate}` : ''}
                          </span>
                          <select
                            aria-label="Task status"
                            value={tk.status}
                            onChange={(e) =>
                              updateTaskStatus(uid, tk.id, e.target.value as TaskStatus, language, tk.category)
                            }
                            className="text-xs px-2 py-1 rounded border border-[#E2E6EC] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9] cursor-pointer shrink-0"
                          >
                            <option value="todo">{t.taskTodo}</option>
                            <option value="in_progress">{t.taskInProgress}</option>
                            <option value="review">{t.taskReview}</option>
                            <option value="done">{t.taskDone}</option>
                          </select>
                        </div>
                      </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white dark:bg-[#111827] border border-[#E2E6EC] dark:border-[#1F2937] rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#E2E6EC] dark:border-[#1F2937] text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                <th className="px-5 py-3 text-start font-medium">Task</th>
                <th className="px-4 py-3 text-start font-medium">Category</th>
                <th className="px-4 py-3 text-start font-medium">Priority</th>
                <th className="px-4 py-3 text-start font-medium">Status</th>
                <th className="px-4 py-3 text-end font-medium">Due</th>
                <th className="px-5 py-3 text-end font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E6EC] dark:divide-[#1F2937]">
              {tasks.map((tk) => (
                <tr key={tk.id} className="hover:bg-[#F8F9FB] dark:hover:bg-[#1E293B]/30">
                  <td className="px-5 py-3 font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                    {tk.title}
                  </td>
                  <td className="px-4 py-3 text-[#64748B] dark:text-[#94A3B8] capitalize whitespace-nowrap">
                    {tk.category}
                  </td>
                  <td className={`px-4 py-3 text-xs font-medium capitalize whitespace-nowrap ${PRIORITY_TEXT[tk.priority]}`}>
                    {tk.priority}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <select
                      aria-label="Task status"
                      value={tk.status}
                      onChange={(e) =>
                        updateTaskStatus(uid, tk.id, e.target.value as TaskStatus, language, tk.category)
                      }
                      className="text-xs px-2 py-1 rounded border border-[#E2E6EC] dark:border-[#334155] bg-transparent text-[#0F172A] dark:text-[#F1F5F9] cursor-pointer"
                    >
                      <option value="todo">{t.taskTodo}</option>
                      <option value="in_progress">{t.taskInProgress}</option>
                      <option value="review">{t.taskReview}</option>
                      <option value="done">{t.taskDone}</option>
                    </select>
                  </td>
                  <td className="px-4 py-3 text-end font-mono text-xs tabular-nums text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap">
                    {tk.dueDate || '—'}
                  </td>
                  <td className="px-5 py-3 text-end">
                    <button
                      type="button"
                      aria-label={t.deleteLabel}
                      onClick={() => removeTask(tk.id)}
                      className="p-1 text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Task Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white dark:bg-[#111827] border border-[#E2E6EC] dark:border-[#1F2937] rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                {t.tasksNewTask}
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

            <form onSubmit={handleCreateManual} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#475569] dark:text-[#94A3B8] mb-1">
                  Title
                </label>
                <input
                  required
                  maxLength={FIELD_LIMITS.title}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Actionable task name"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#E2E6EC] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#475569] dark:text-[#94A3B8] mb-1">
                  Description
                </label>
                <textarea
                  rows={3}
                  maxLength={FIELD_LIMITS.taskDescription}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Context or completion criteria..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#E2E6EC] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9]"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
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
                <div>
                  <label className="block text-xs font-medium text-[#475569] dark:text-[#94A3B8] mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as TaskCategory)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[#E2E6EC] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9]"
                  >
                    <option value="operations">Operations</option>
                    <option value="support">Support</option>
                    <option value="customer">Customer</option>
                    <option value="product">Product</option>
                    <option value="analytics">Analytics</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#475569] dark:text-[#94A3B8] mb-1">
                    Due date
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[#E2E6EC] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] dark:text-[#94A3B8] mb-1">
                    Assignee
                  </label>
                  <input
                    maxLength={FIELD_LIMITS.assignee}
                    value={assignee}
                    onChange={(e) => setAssignee(e.target.value)}
                    placeholder="Optional owner"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[#E2E6EC] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9]"
                  />
                </div>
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
                  {creating ? 'Saving...' : t.create}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
