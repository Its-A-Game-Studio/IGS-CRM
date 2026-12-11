import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Info,
  List,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  PRIORITY_LEVELS,
  TASK_STATUSES,
  type Company,
  type Contact,
  type JobOpportunity,
  type TaskItem,
} from '../../types/crm';
import { exportTasks } from '../../lib/excelService';
import {
  formatShortDate,
  isOverdueDate,
  isTodayDate,
  isWithinNextDays,
  normalizeCompanyName,
  todayIsoDate,
} from '../../lib/validators';
import { ConfirmDialog, EmptyState, Modal, SafeLink, StatusTag } from '../ui/NotebookPrimitives';

type TaskFilterView = 'today' | 'upcoming' | 'overdue' | 'week' | 'completed' | 'all';

const EMPTY_TASK: Partial<TaskItem> = {
  title: '',
  companyId: '',
  companyName: '',
  contactId: '',
  contactName: '',
  jobId: '',
  jobTitle: '',
  description: '',
  priority: 'Medium',
  dueDate: todayIsoDate(),
  status: 'To Do',
  assignedTo: '',
  completedDate: '',
};

export function TasksView({
  tasks,
  companies,
  contacts,
  jobs,
  defaultOwner,
  prefillCompany,
  initialView,
  onClearPrefill,
  onSaveTask,
  onQuickUpdateTask,
  onDeleteTask,
  onOpenCompany,
  onBrowseCompanies,
  onOpenAiOutreach,
}: {
  tasks: TaskItem[];
  companies: Company[];
  contacts: Contact[];
  jobs: JobOpportunity[];
  defaultOwner: string;
  prefillCompany?: Company | null;
  initialView?: string | null;
  onClearPrefill?: () => void;
  onSaveTask: (data: Partial<TaskItem>, existing?: TaskItem | null) => Promise<void>;
  onQuickUpdateTask: (task: TaskItem, patch: Partial<TaskItem>) => Promise<void>;
  onDeleteTask: (task: TaskItem) => Promise<void>;
  onOpenCompany?: (company: Company) => void;
  onBrowseCompanies?: () => void;
  onOpenAiOutreach?: (companyId: string) => void;
}) {
  const [filterView, setFilterView] = useState<TaskFilterView>('all');
  const [displayMode, setDisplayMode] = useState<'list' | 'calendar'>('list');
  const [calMonth, setCalMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TaskItem | null>(null);
  const [form, setForm] = useState<Partial<TaskItem>>(EMPTY_TASK);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<TaskItem | null>(null);
  const [infoTask, setInfoTask] = useState<TaskItem | null>(null);

  useEffect(() => {
    if (initialView && ['today', 'upcoming', 'overdue', 'week', 'completed', 'all'].includes(initialView)) {
      setFilterView(initialView as TaskFilterView);
      onClearPrefill?.();
    }
  }, [initialView, onClearPrefill]);

  useEffect(() => {
    if (prefillCompany) {
      setEditing(null);
      setForm({
        ...EMPTY_TASK,
        companyId: prefillCompany.id,
        companyName: prefillCompany.name,
        title: `Follow up with ${prefillCompany.name}`,
        assignedTo: defaultOwner,
        dueDate: todayIsoDate(),
      });
      setModalOpen(true);
      onClearPrefill?.();
    }
  }, [prefillCompany, defaultOwner, onClearPrefill]);

  const counts = useMemo(() => {
    const openTasks = tasks.filter((t) => t.status !== 'Completed' && t.status !== 'Cancelled');
    return {
      today: openTasks.filter((t) => isTodayDate(t.dueDate)).length,
      overdue: openTasks.filter((t) => isOverdueDate(t.dueDate)).length,
      week: openTasks.filter((t) => isWithinNextDays(t.dueDate, 7)).length,
      upcoming: openTasks.filter((t) => t.dueDate && t.dueDate >= todayIsoDate()).length,
      completed: tasks.filter((t) => t.status === 'Completed').length,
      all: tasks.length,
    };
  }, [tasks]);

  const filtered = useMemo(() => {
    const isClosed = (t: TaskItem) => t.status === 'Completed' || t.status === 'Cancelled';
    return tasks
      .filter((t) => {
        if (filterView === 'today') return !isClosed(t) && isTodayDate(t.dueDate);
        if (filterView === 'overdue') return !isClosed(t) && isOverdueDate(t.dueDate);
        if (filterView === 'week') return !isClosed(t) && isWithinNextDays(t.dueDate, 7);
        if (filterView === 'upcoming') return !isClosed(t) && Boolean(t.dueDate && t.dueDate >= todayIsoDate());
        if (filterView === 'completed') return t.status === 'Completed';
        return true;
      })
      .sort((a, b) => (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99'));
  }, [tasks, filterView]);

  const calendarDays = useMemo(() => {
    const year = calMonth.getFullYear();
    const month = calMonth.getMonth();
    const firstDayOfWeek = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ iso: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < firstDayOfWeek; i++) cells.push({ iso: null, dayNum: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ iso, dayNum: d });
    }
    return cells;
  }, [calMonth]);

  const tasksByDate = useMemo(() => {
    const map = new Map<string, TaskItem[]>();
    tasks.forEach((t) => {
      if (!t.dueDate) return;
      const list = map.get(t.dueDate) || [];
      list.push(t);
      map.set(t.dueDate, list);
    });
    return map;
  }, [tasks]);

  const openNew = () => {
    setEditing(null);
    setForm({ ...EMPTY_TASK, assignedTo: defaultOwner, dueDate: todayIsoDate() });
    setModalOpen(true);
  };

  const openEdit = (t: TaskItem) => {
    setEditing(t);
    setForm({ ...t });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title?.trim()) return;
    setSaving(true);
    try {
      await onSaveTask(form, editing);
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-zinc-200 dark:border-[#3A3B40]">
        <div>
          <p className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC] mb-1 tabular-nums">
            Action Planner &amp; Follow-ups · {counts.overdue} overdue · {counts.today} due today
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-[#F5F2E9]">Tasks &amp; Follow-ups</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-lg border border-zinc-200 dark:border-[#3A3B40] bg-white dark:bg-[#202124] p-0.5 shadow-2xs">
            <button
              type="button"
              onClick={() => setDisplayMode('list')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                displayMode === 'list'
                  ? 'bg-[#FEF3B3] dark:bg-[#FFE45C]/20 text-zinc-950 dark:text-[#F5F2E9] font-semibold'
                  : 'text-zinc-600 dark:text-[#B8B5AC] hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-[#2A2B2F]'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Task List</span>
            </button>
            <button
              type="button"
              onClick={() => setDisplayMode('calendar')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                displayMode === 'calendar'
                  ? 'bg-[#FEF3B3] dark:bg-[#FFE45C]/20 text-zinc-950 dark:text-[#F5F2E9] font-semibold'
                  : 'text-zinc-600 dark:text-[#B8B5AC] hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-[#2A2B2F]'
              }`}
            >
              <CalendarIcon className="w-3.5 h-3.5" />
              <span>Calendar</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => exportTasks(tasks, 'xlsx')}
            className="nb-btn px-3.5 py-2 bg-white dark:bg-[#202124] text-xs text-zinc-700 dark:text-zinc-300 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-zinc-500 dark:text-[#B8B5AC]" />
            <span>Export</span>
          </button>

          <button
            type="button"
            onClick={openNew}
            className="nb-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Task</span>
          </button>
        </div>
      </div>

      {/* Filter View Tabs */}
      {displayMode === 'list' && (
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              {
                id: 'overdue',
                label: 'Overdue',
                count: counts.overdue,
                active: 'bg-[#FEF2F2] dark:bg-red-500/15 border-[#FECACA] dark:border-red-500/35 text-[#B91C1C] dark:text-red-400 font-semibold',
              },
              {
                id: 'today',
                label: 'Today',
                count: counts.today,
                active: 'bg-[#FEF3B3] dark:bg-[#FFE45C]/20 border-[#18181B] dark:border-[#FFE45C]/80 text-zinc-950 dark:text-[#F5F2E9] font-semibold shadow-[0_1px_0_#18181B]',
              },
              {
                id: 'week',
                label: 'This Week',
                count: counts.week,
                active: 'bg-[#EFF6FF] dark:bg-blue-500/15 border-[#93C5FD] dark:border-blue-500/40 text-[#1D4ED8] dark:text-blue-400 font-semibold',
              },
              {
                id: 'upcoming',
                label: 'Upcoming',
                count: counts.upcoming,
                active: 'bg-[#EFF6FF] dark:bg-blue-500/15 border-[#93C5FD] dark:border-blue-500/40 text-[#1D4ED8] dark:text-blue-400 font-semibold',
              },
              {
                id: 'completed',
                label: 'Completed',
                count: counts.completed,
                active: 'bg-[#ECFDF3] dark:bg-emerald-500/15 border-[#86EFAC] dark:border-emerald-500/40 text-[#15803D] dark:text-emerald-400 font-semibold',
              },
              {
                id: 'all',
                label: 'All Tasks',
                count: counts.all,
                active: 'bg-[#FEF3B3] dark:bg-[#FFE45C]/20 border-[#18181B] dark:border-[#FFE45C]/80 text-zinc-950 dark:text-[#F5F2E9] font-semibold shadow-[0_1px_0_#18181B]',
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterView(tab.id)}
              className={`px-3 py-1.5 text-xs rounded-lg border transition-colors tabular-nums cursor-pointer ${
                filterView === tab.id
                  ? tab.active
                  : 'bg-white dark:bg-[#202124] border-zinc-200 dark:border-[#3A3B40] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-[#2A2B2F]'
              }`}
            >
              {tab.label} <span className="ml-1 opacity-75">({tab.count})</span>
            </button>
          ))}
        </div>
      )}

      {displayMode === 'list' ? (
        filtered.length === 0 ? (
          <EmptyState
            title="No tasks in this view"
            description="Create a follow-up task linked to any company, contact, or job opportunity."
            actionLabel="Schedule Task"
            onAction={openNew}
          />
        ) : (
          <div className="nb-card divide-y divide-zinc-100 dark:divide-[#34353A] overflow-hidden">
            {filtered.map((t) => {
              const completed = t.status === 'Completed';
              const overdue = !completed && t.status !== 'Cancelled' && isOverdueDate(t.dueDate);
              return (
                <div
                  key={t.id}
                  className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 transition-colors ${
                    overdue ? 'bg-[#FEF2F2]/65 dark:bg-red-500/12 hover:bg-[#FEF2F2] dark:hover:bg-red-950/40' : 'bg-white dark:bg-[#202124] hover:bg-[#FAFAF6]/70 dark:hover:bg-[#2A2B2F]/80'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() =>
                        onQuickUpdateTask(t, {
                          status: completed ? 'To Do' : 'Completed',
                          completedDate: completed ? '' : todayIsoDate(),
                        })
                      }
                      aria-label="Toggle task completion"
                      className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                        completed
                          ? 'bg-[#15803D] border-[#15803D] text-white'
                          : 'bg-white dark:bg-[#202124] border-zinc-300 dark:border-[#55545A] hover:border-zinc-900 dark:hover:border-[#FFE45C]'
                      }`}
                    >
                      {completed && <Check className="w-3.5 h-3.5" />}
                    </button>
                    <div className="min-w-0">
                      <div className={`text-sm font-semibold ${completed ? 'line-through text-zinc-400' : 'text-zinc-900 dark:text-[#F5F2E9]'}`}>
                        {t.title}
                      </div>
                      <div className="text-xs text-zinc-500 dark:text-[#B8B5AC] mt-0.5 flex flex-wrap items-center gap-1.5">
                        {t.companyName && <span className="font-medium text-zinc-700 dark:text-zinc-300">{t.companyName}</span>}
                        {t.contactName && <span>· {t.contactName}</span>}
                        {t.jobTitle && <span>· Job: {t.jobTitle}</span>}
                        {t.assignedTo && <span>· Owner: {t.assignedTo}</span>}
                      </div>
                      {t.description && (
                        <p className="text-xs text-zinc-600 dark:text-[#B8B5AC] mt-1.5 leading-relaxed">{t.description}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {overdue ? (
                      <StatusTag tone="danger">{formatShortDate(t.dueDate)} · Overdue</StatusTag>
                    ) : (
                      <StatusTag tone="neutral">{formatShortDate(t.dueDate)}</StatusTag>
                    )}

                    <select
                      value={t.status}
                      onChange={(e) =>
                        onQuickUpdateTask(t, {
                          status: e.target.value,
                          completedDate: e.target.value === 'Completed' ? todayIsoDate() : '',
                        })
                      }
                      className="rounded-md border border-zinc-200 dark:border-[#3A3B40] bg-white dark:bg-[#202124] px-2.5 py-1 text-xs text-zinc-800 dark:text-zinc-200 hover:border-zinc-300 dark:hover:border-zinc-600 focus:outline-none focus:ring-2 focus:ring-[#FFE45C] cursor-pointer"
                    >
                      {TASK_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>

                    <button
                      type="button"
                      onClick={() => setInfoTask(t)}
                      className="p-1.5 rounded-lg border border-zinc-200 dark:border-[#3A3B40] bg-white dark:bg-[#202124] text-zinc-600 dark:text-[#B8B5AC] hover:text-zinc-950 dark:hover:text-zinc-50 hover:bg-zinc-50 dark:hover:bg-[#2A2B2F] transition-colors cursor-pointer"
                      aria-label="View task and company info"
                      title="Task and company info"
                    >
                      <Info className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(t)}
                      className="p-1.5 rounded-lg border border-zinc-200 dark:border-[#3A3B40] bg-white dark:bg-[#202124] text-zinc-600 dark:text-[#B8B5AC] hover:text-zinc-950 dark:hover:text-zinc-50 hover:bg-zinc-50 dark:hover:bg-[#2A2B2F] transition-colors cursor-pointer"
                      aria-label="Edit task"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(t)}
                      className="p-1.5 rounded-lg border border-zinc-200 dark:border-[#3A3B40] bg-white dark:bg-[#202124] text-zinc-500 dark:text-[#B8B5AC] hover:text-[#B91C1C] dark:hover:text-red-300 hover:bg-[#FEF2F2] dark:hover:bg-red-950/40 hover:border-[#FECACA] dark:hover:border-red-500/40 transition-colors cursor-pointer"
                      aria-label="Delete task"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        /* Calendar View */
        <div className="nb-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold tracking-tight text-zinc-950 dark:text-[#F5F2E9]">
              {calMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1))}
                className="nb-btn p-1.5 bg-white dark:bg-[#202124] text-zinc-700 dark:text-zinc-300 cursor-pointer"
                aria-label="Previous month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const n = new Date();
                  setCalMonth(new Date(n.getFullYear(), n.getMonth(), 1));
                }}
                className="nb-btn px-3 py-1.5 bg-white dark:bg-[#202124] text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1))}
                className="nb-btn p-1.5 bg-white dark:bg-[#202124] text-zinc-700 dark:text-zinc-300 cursor-pointer"
                aria-label="Next month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 border border-zinc-200 dark:border-[#3A3B40] rounded-xl overflow-hidden text-xs">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div
                key={d}
                className="py-2.5 px-2 bg-[#FAFAF6] dark:bg-[#2A2B2F] border-b border-r last:border-r-0 border-zinc-200 dark:border-[#3A3B40] font-medium text-zinc-500 dark:text-[#B8B5AC] text-center"
              >
                {d}
              </div>
            ))}
            {calendarDays.map((cell, idx) => {
              const dayTasks = cell.iso ? tasksByDate.get(cell.iso) || [] : [];
              const isToday = cell.iso === todayIsoDate();
              return (
                <div
                  key={idx}
                  className={`min-h-[104px] p-2 border-r border-b border-zinc-200 dark:border-[#3A3B40] ${
                    !cell.iso ? 'bg-[#FAFAF6]/70 dark:bg-[#2A2B2F]/70' : isToday ? 'bg-[#FEF3B3]/35 dark:bg-[#FFE45C]/12' : 'bg-white dark:bg-[#202124]'
                  }`}
                >
                  {cell.dayNum && (
                    <div
                      className={`font-mono-tabular text-xs mb-1.5 inline-flex items-center justify-center ${
                        isToday
                          ? 'w-6 h-6 rounded-full bg-zinc-900 text-white font-semibold'
                          : 'text-zinc-500 dark:text-[#B8B5AC] font-medium'
                      }`}
                    >
                      {cell.dayNum}
                    </div>
                  )}
                  <div className="space-y-1">
                    {dayTasks.map((t) => {
                      const overdue = t.status !== 'Completed' && isOverdueDate(t.dueDate);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => openEdit(t)}
                          className={`w-full text-left px-2 py-1 text-[11px] font-medium rounded-md truncate cursor-pointer transition-opacity hover:opacity-85 ${
                            t.status === 'Completed'
                              ? 'bg-[#ECFDF3] dark:bg-emerald-500/15 text-[#15803D] dark:text-emerald-400 line-through'
                              : overdue
                                ? 'bg-[#FEF2F2] dark:bg-red-500/15 text-[#B91C1C] dark:text-red-400'
                                : 'bg-[#EFF6FF] dark:bg-blue-500/15 text-[#1D4ED8] dark:text-blue-400'
                          }`}
                          title={t.title}
                        >
                          {t.title}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <Modal open={Boolean(infoTask)} onClose={() => setInfoTask(null)} title="Task & Company Info" accentColor="pink" maxWidth="max-w-3xl">
        {infoTask && (() => {
          const taskCompanyName = infoTask.companyName || infoTask.title.replace(/^(email\s+outreach\s+to|outreach\s+to|follow\s+up\s+with|contact)\s+/i, '').trim();
          const normalizedTaskCompany = normalizeCompanyName(taskCompanyName);
          const company = companies.find((c) => c.id === infoTask.companyId)
            || (normalizedTaskCompany ? companies.find((c) => normalizeCompanyName(c.name) === normalizedTaskCompany) : null)
            || null;
          const contact = contacts.find((c) => c.id === infoTask.contactId) || null;
          const job = jobs.find((j) => j.id === infoTask.jobId) || null;
          const detail = (label: string, value?: string) => value ? (
            <div key={label} className="rounded-lg bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] p-3">
              <div className="text-[10px] uppercase tracking-wide text-zinc-500 dark:text-[#B8B5AC]">{label}</div>
              <div className="mt-1 text-xs text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap break-words">{value}</div>
            </div>
          ) : null;
          const linkedDetail = (label: string, href: string | undefined, kind: 'web' | 'email' | 'phone') => {
            if (!href) return null;
            const linkHref = kind === 'email' ? `mailto:${href}` : kind === 'phone' ? `tel:${href.replace(/[^+\d]/g, '')}` : href;
            const linkLabel = kind === 'email' || kind === 'phone' ? href : undefined;
            return <div key={label} className="rounded-lg bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] p-3">
              <div className="text-[10px] uppercase tracking-wide text-zinc-500 dark:text-[#B8B5AC]">{label}</div>
              <div className="mt-1 text-xs"><SafeLink href={linkHref} label={linkLabel} /></div>
            </div>;
          };
          return <div className="space-y-5">
            <section className="space-y-2">
              <h3 className="text-sm font-bold text-zinc-900 dark:text-[#F5F2E9]">What to do</h3>
              <div className="rounded-xl border border-zinc-200 dark:border-[#3A3B40] bg-white dark:bg-[#202124] p-4 space-y-2">
                <div className="font-semibold text-sm text-zinc-900 dark:text-[#F5F2E9]">{infoTask.title}</div>
                <p className="text-xs leading-relaxed text-zinc-600 dark:text-[#B8B5AC]">{infoTask.description || 'No extra instructions recorded. Use the task title as the main action.'}</p>
                <div className="flex flex-wrap gap-2 text-xs"><StatusTag tone="neutral">{infoTask.status}</StatusTag><StatusTag tone={infoTask.priority === 'High' ? 'danger' : 'info'}>{infoTask.priority} priority</StatusTag><StatusTag tone="neutral">Due {formatShortDate(infoTask.dueDate)}</StatusTag>{infoTask.assignedTo && <StatusTag tone="neutral">Owner: {infoTask.assignedTo}</StatusTag>}</div>
              </div>
            </section>
            {company ? <section className="space-y-2">
              <div className="flex items-center justify-between gap-3"><h3 className="text-sm font-bold text-zinc-900 dark:text-[#F5F2E9]">{company.name}</h3>{onOpenCompany && <button type="button" onClick={() => { setInfoTask(null); onOpenCompany(company); }} className="nb-btn px-3 py-1.5 text-xs bg-white dark:bg-[#202124] text-zinc-700 dark:text-zinc-300 cursor-pointer">Open full company record</button>}</div>
              <div className="grid sm:grid-cols-2 gap-2">
                {detail('What the company does', company.businessCategory)}{detail('Services / market', company.servicesMarket)}{detail('Technology skills', company.technologySkills)}{detail('Location', [company.cityBase, company.region, company.country].filter(Boolean).join(', '))}{linkedDetail('Company website', company.officialWebsite, 'web')}{linkedDetail('Contact / enquiry page', company.contactEnquiryPage, 'web')}{linkedDetail('General email', company.publicGeneralEmail, 'email')}{linkedDetail('Careers / HR email', company.publicCareersHrEmail, 'email')}{linkedDetail('Phone', company.publicPhone, 'phone')}{linkedDetail('LinkedIn / company search', company.linkedinCompanySearch, 'web')}{detail('Founder / leader', [company.publicFounderLeader, company.publicRole].filter(Boolean).join(' · '))}{detail('IGS fit / hiring evidence', [company.hiringEvidenceRole, company.remoteFromIndiaStatus].filter(Boolean).join(' · '))}{detail('Suggested outreach route', company.suggestedOutreachRoute)}{detail('Company notes', company.notes)}{detail('Pipeline / outreach', [company.pipelineStage, company.outreachStatus].filter(Boolean).join(' · '))}{detail('Company next action', company.nextAction)}
              </div>
              {onOpenAiOutreach && <button type="button" onClick={() => { setInfoTask(null); onOpenAiOutreach(company.id); }} className="nb-btn-primary px-3.5 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"><Sparkles className="w-3.5 h-3.5" />Draft or revise email with AI</button>}
            </section> : <section className="space-y-2 rounded-xl border border-amber-300/60 dark:border-amber-500/30 bg-amber-50/60 dark:bg-amber-500/5 p-4"><p className="text-xs text-zinc-700 dark:text-zinc-300">No matching company record was found for <strong>{taskCompanyName || 'this task'}</strong>.</p><p className="text-xs text-zinc-500 dark:text-[#B8B5AC]">You can still browse the company list and select its profile.</p><button type="button" onClick={() => { setInfoTask(null); onBrowseCompanies?.(); }} disabled={!onBrowseCompanies} className="nb-btn px-3 py-1.5 text-xs bg-white dark:bg-[#202124] text-zinc-700 dark:text-zinc-300 cursor-pointer disabled:opacity-50">Browse company records</button></section>}
            {(contact || job) && <section className="grid sm:grid-cols-2 gap-2">{contact && <div className="space-y-2"><h3 className="text-sm font-bold text-zinc-900 dark:text-[#F5F2E9]">Contact</h3>{detail('Name / role', [contact.fullName, contact.designation].filter(Boolean).join(' · '))}{linkedDetail('Email', contact.email, 'email')}{linkedDetail('Phone', contact.phone, 'phone')}{linkedDetail('LinkedIn profile', contact.linkedinProfile, 'web')}</div>}{job && <div className="space-y-2"><h3 className="text-sm font-bold text-zinc-900 dark:text-[#F5F2E9]">Related job</h3>{detail('Role', job.jobTitle || job.hiringEvidenceRole)}{detail('Company', job.companyName)}{detail('Skills / requirements', job.requiredSkills)}{linkedDetail('Job listing', job.jobListingUrl, 'web')}{linkedDetail('Company website', job.officialWebsite, 'web')}</div>}</section>}
          </div>;
        })()}
      </Modal>

      {/* Add / Edit Task Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Task' : 'Create Task / Follow-up'}
        accentColor="pink"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] rounded-xl p-5 grid sm:grid-cols-2 gap-3.5">
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Task Title *</span>
              <input
                type="text"
                required
                value={form.title || ''}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="e.g. Send Unity interactive reel to founder"
                className="nb-input w-full px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Related Company</span>
              <select
                value={form.companyId || ''}
                onChange={(e) => {
                  const c = companies.find((cmp) => cmp.id === e.target.value);
                  setForm((f) => ({ ...f, companyId: e.target.value, companyName: c?.name || '' }));
                }}
                className="nb-input w-full px-3 py-2 text-sm"
              >
                <option value="">None</option>
                {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Related Contact</span>
              <select
                value={form.contactId || ''}
                onChange={(e) => {
                  const cnt = contacts.find((x) => x.id === e.target.value);
                  setForm((f) => ({ ...f, contactId: e.target.value, contactName: cnt?.fullName || '' }));
                }}
                className="nb-input w-full px-3 py-2 text-sm"
              >
                <option value="">None</option>
                {contacts.map((c) => <option key={c.id} value={c.id}>{c.fullName} ({c.companyName})</option>)}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Related Job</span>
              <select
                value={form.jobId || ''}
                onChange={(e) => {
                  const j = jobs.find((x) => x.id === e.target.value);
                  setForm((f) => ({ ...f, jobId: e.target.value, jobTitle: j?.jobTitle || j?.companyName || '' }));
                }}
                className="nb-input w-full px-3 py-2 text-sm"
              >
                <option value="">None</option>
                {jobs.map((j) => <option key={j.id} value={j.id}>{j.jobTitle || j.hiringEvidenceRole || j.companyName}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Due Date</span>
              <input
                type="date"
                value={form.dueDate || ''}
                onChange={(e) => setForm((f) => ({ ...f, dueDate: e.target.value }))}
                className="nb-input w-full px-3 py-2 text-sm font-mono-tabular"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Priority</span>
              <select
                value={form.priority || 'Medium'}
                onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))}
                className="nb-input w-full px-3 py-2 text-sm"
              >
                {PRIORITY_LEVELS.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Status</span>
              <select
                value={form.status || 'To Do'}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                className="nb-input w-full px-3 py-2 text-sm"
              >
                {TASK_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Assigned To</span>
              <input
                type="text"
                value={form.assignedTo || ''}
                onChange={(e) => setForm((f) => ({ ...f, assignedTo: e.target.value }))}
                className="nb-input w-full px-3 py-2 text-sm"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Description</span>
              <textarea
                rows={3}
                value={form.description || ''}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                className="nb-input w-full px-3 py-2 text-sm"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2.5 pt-1">
            <button type="button" onClick={() => setModalOpen(false)} className="nb-btn px-4 py-2 bg-white dark:bg-[#202124] text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="nb-btn-primary px-4 py-2 text-xs cursor-pointer">
              {saving ? 'Saving...' : editing ? 'Save Task' : 'Create Task'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Task"
        message={`Delete task "${deleteTarget?.title}" permanently?`}
        onConfirm={() => {
          const target = deleteTarget;
          setDeleteTarget(null);
          if (target) void onDeleteTask(target);
        }}
      />
    </div>
  );
}
