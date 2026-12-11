import { useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, Briefcase, Building2, CheckSquare, Search, User, X } from 'lucide-react';
import {
  BUILTIN_SAVED_VIEWS,
  type Company,
  type Contact,
  type JobOpportunity,
  type SavedView,
  type TaskItem,
} from '../../types/crm';

export function GlobalSearchModal({
  open,
  onClose,
  companies,
  contacts,
  jobs,
  tasks,
  customSavedViews,
  onOpenCompany,
  onOpenContact,
  onOpenJob,
  onOpenTask,
  onApplySavedView,
}: {
  open: boolean;
  onClose: () => void;
  companies: Company[];
  contacts: Contact[];
  jobs: JobOpportunity[];
  tasks: TaskItem[];
  customSavedViews: SavedView[];
  onOpenCompany: (company: Company) => void;
  onOpenContact: (contact: Contact) => void;
  onOpenJob: (job: JobOpportunity) => void;
  onOpenTask: (task: TaskItem) => void;
  onApplySavedView: (view: SavedView) => void;
}) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 30);
    } else {
      setQuery('');
    }
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (open && e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return null;

    const matchedCompanies = companies
      .filter((c) =>
        [
          c.name,
          c.region,
          c.country,
          c.cityBase,
          c.businessCategory,
          c.servicesMarket,
          c.technologySkills,
          c.publicGeneralEmail,
          c.publicCareersHrEmail,
          c.publicPhone,
          c.publicFounderLeader,
          c.notes,
          (c.tags || []).join(' '),
        ]
          .join(' ')
          .toLowerCase()
          .includes(q),
      )
      .slice(0, 8);

    const matchedContacts = contacts
      .filter((c) =>
        [c.fullName, c.companyName, c.designation, c.email, c.phone, c.contactType, c.notes]
          .join(' ')
          .toLowerCase()
          .includes(q),
      )
      .slice(0, 6);

    const matchedJobs = jobs
      .filter((j) =>
        [
          j.jobTitle,
          j.companyName,
          j.hiringEvidenceRole,
          j.requiredSkills,
          j.country,
          j.remoteFromIndiaStatus,
          j.notes,
        ]
          .join(' ')
          .toLowerCase()
          .includes(q),
      )
      .slice(0, 6);

    const matchedTasks = tasks
      .filter((t) =>
        [t.title, t.companyName, t.contactName, t.jobTitle, t.description].join(' ').toLowerCase().includes(q),
      )
      .slice(0, 5);

    return { matchedCompanies, matchedContacts, matchedJobs, matchedTasks };
  }, [query, companies, contacts, jobs, tasks]);

  if (!open) return null;

  const allSavedViews = [...BUILTIN_SAVED_VIEWS, ...customSavedViews];
  const totalMatches = results
    ? results.matchedCompanies.length +
      results.matchedContacts.length +
      results.matchedJobs.length +
      results.matchedTasks.length
    : 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-zinc-950/45 dark:bg-black/70 backdrop-blur-[2px] flex items-start justify-center p-4 pt-16"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-white dark:bg-[#202124] border border-zinc-300 dark:border-[#55545A] rounded-xl shadow-[0_24px_60px_-12px_rgba(24,24,27,0.28)] dark:shadow-[0_24px_60px_-12px_rgba(0,0,0,0.8)] overflow-hidden">
        <div className="flex items-center gap-3 px-4 py-3.5 bg-white dark:bg-[#202124] border-b border-zinc-200 dark:border-[#3A3B40]">
          <Search className="w-4 h-4 text-zinc-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search companies, contacts, emails, technologies, jobs, or notes..."
            className="w-full text-sm bg-transparent focus:outline-none text-zinc-900 dark:text-[#F5F2E9] placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="p-1.5 rounded-lg text-zinc-500 dark:text-[#B8B5AC] hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[70vh] overflow-y-auto p-4 bg-[#FAFAF6] dark:bg-[#111214] space-y-5">
          {!results ? (
            <div className="space-y-3">
              <div className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC] flex items-center gap-1.5">
                <Bookmark className="w-3.5 h-3.5" />
                <span>Saved Filter Views &amp; Quick Presets</span>
              </div>
              <div className="grid sm:grid-cols-2 gap-2.5">
                {allSavedViews.map((view) => (
                  <button
                    key={view.id}
                    type="button"
                    onClick={() => {
                      onApplySavedView(view);
                      onClose();
                    }}
                    className="text-left p-3 bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] rounded-lg hover:border-zinc-900 dark:hover:border-[#FFE45C] hover:bg-[#FEF9C3]/35 dark:hover:bg-[#FFE45C]/10 transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-zinc-900 dark:text-[#F5F2E9]">{view.name}</div>
                    <div className="text-[11px] text-zinc-500 dark:text-[#B8B5AC] mt-1 truncate">
                      {view.target} · {Object.entries(view.filters).map(([k, v]) => `${k}: ${v}`).join(' · ')}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : totalMatches === 0 ? (
            <div className="py-12 text-center text-sm text-zinc-500 dark:text-[#B8B5AC]">
              No matching records found for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            <div className="space-y-4">
              {results.matchedCompanies.length > 0 && (
                <div>
                  <div className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC] mb-2 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5" />
                    <span>Companies ({results.matchedCompanies.length})</span>
                  </div>
                  <div className="divide-y divide-zinc-100 dark:divide-[#34353A] border border-zinc-200 dark:border-[#3A3B40] rounded-lg bg-white dark:bg-[#202124] overflow-hidden">
                    {results.matchedCompanies.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          onOpenCompany(c);
                          onClose();
                        }}
                        className="w-full text-left px-3.5 py-2.5 hover:bg-[#FAFAF6] dark:hover:bg-[#2A2B2F] flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-zinc-900 dark:text-[#F5F2E9] truncate">{c.name}</div>
                          <div className="text-xs text-zinc-500 dark:text-[#B8B5AC] truncate">
                            {[c.cityBase, c.country, c.businessCategory].filter(Boolean).join(' · ')}
                          </div>
                        </div>
                        <span className="text-xs text-zinc-500 dark:text-[#B8B5AC] shrink-0">
                          {c.igsPriority} · {c.pipelineStage}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {results.matchedContacts.length > 0 && (
                <div>
                  <div className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC] mb-2 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5" />
                    <span>Contacts ({results.matchedContacts.length})</span>
                  </div>
                  <div className="divide-y divide-zinc-100 dark:divide-[#34353A] border border-zinc-200 dark:border-[#3A3B40] rounded-lg bg-white dark:bg-[#202124] overflow-hidden">
                    {results.matchedContacts.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          onOpenContact(c);
                          onClose();
                        }}
                        className="w-full text-left px-3.5 py-2.5 hover:bg-[#FAFAF6] dark:hover:bg-[#2A2B2F] flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-zinc-900 dark:text-[#F5F2E9] truncate">{c.fullName}</div>
                          <div className="text-xs text-zinc-500 dark:text-[#B8B5AC] truncate">
                            {[c.designation, c.companyName, c.email].filter(Boolean).join(' · ')}
                          </div>
                        </div>
                        <span className="text-xs text-zinc-500 dark:text-[#B8B5AC] shrink-0">{c.contactType}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {results.matchedJobs.length > 0 && (
                <div>
                  <div className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC] mb-2 flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5" />
                    <span>Job Opportunities ({results.matchedJobs.length})</span>
                  </div>
                  <div className="divide-y divide-zinc-100 dark:divide-[#34353A] border border-zinc-200 dark:border-[#3A3B40] rounded-lg bg-white dark:bg-[#202124] overflow-hidden">
                    {results.matchedJobs.map((j) => (
                      <button
                        key={j.id}
                        type="button"
                        onClick={() => {
                          onOpenJob(j);
                          onClose();
                        }}
                        className="w-full text-left px-3.5 py-2.5 hover:bg-[#FAFAF6] dark:hover:bg-[#2A2B2F] flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-zinc-900 dark:text-[#F5F2E9] truncate">
                            {j.jobTitle || j.hiringEvidenceRole || 'Untitled Role'}
                          </div>
                          <div className="text-xs text-zinc-500 dark:text-[#B8B5AC] truncate">
                            {j.companyName} · {j.remoteFromIndiaStatus || j.workMode}
                          </div>
                        </div>
                        <span className="text-xs text-zinc-500 dark:text-[#B8B5AC] shrink-0">{j.applicationStatus}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {results.matchedTasks.length > 0 && (
                <div>
                  <div className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC] mb-2 flex items-center gap-1.5">
                    <CheckSquare className="w-3.5 h-3.5" />
                    <span>Tasks ({results.matchedTasks.length})</span>
                  </div>
                  <div className="divide-y divide-zinc-100 dark:divide-[#34353A] border border-zinc-200 dark:border-[#3A3B40] rounded-lg bg-white dark:bg-[#202124] overflow-hidden">
                    {results.matchedTasks.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          onOpenTask(t);
                          onClose();
                        }}
                        className="w-full text-left px-3.5 py-2.5 hover:bg-[#FAFAF6] dark:hover:bg-[#2A2B2F] flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-zinc-900 dark:text-[#F5F2E9] truncate">{t.title}</div>
                          <div className="text-xs text-zinc-500 dark:text-[#B8B5AC] truncate">
                            {t.companyName || 'General Task'} · Due {t.dueDate || 'Unscheduled'}
                          </div>
                        </div>
                        <span className="text-xs text-zinc-500 dark:text-[#B8B5AC] shrink-0">{t.status}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
