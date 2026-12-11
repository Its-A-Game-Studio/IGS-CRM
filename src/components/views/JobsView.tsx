import React, { useEffect, useMemo, useState } from 'react';
import { Download, Edit3, Plus, Search, Sparkles, Trash2 } from 'lucide-react';
import {
  JOB_PIPELINE_STAGES,
  PRIORITY_LEVELS,
  WORK_MODES,
  type Company,
  type JobOpportunity,
} from '../../types/crm';
import { exportJobs } from '../../lib/excelService';
import { formatShortDate, isIndiaRemoteEligible, todayIsoDate } from '../../lib/validators';
import { ConfirmDialog, EmptyState, Modal, SafeLink, StatusTag } from '../ui/NotebookPrimitives';

const EMPTY_JOB: Partial<JobOpportunity> = {
  companyId: '',
  companyName: '',
  region: '',
  country: '',
  cityBase: '',
  remoteFromIndiaStatus: '',
  hiringEvidenceRole: '',
  officialWebsite: '',
  contactEnquiryPage: '',
  publicCareersHrEmail: '',
  publicGeneralEmail: '',
  publicPhone: '',
  publicFounderLeader: '',
  sourceVerificationUrl: '',
  notes: '',
  igsPriority: 'Medium',
  jobTitle: '',
  jobType: 'Full-time',
  employmentType: 'Permanent',
  requiredSkills: '',
  experienceRequired: '',
  salaryRange: '',
  workLocation: '',
  workMode: 'Remote',
  indiaEligibility: 'Needs Verification',
  jobListingUrl: '',
  dateDiscovered: todayIsoDate(),
  applicationDeadline: '',
  applicationDate: '',
  applicationStatus: 'Discovered',
  resumeVersion: '',
  recruiterContact: '',
  nextFollowUp: '',
  interviewDate: '',
  interviewNotes: '',
  finalOutcome: '',
  isVerifiedVacancy: false,
};

export function JobsView({
  jobs,
  companies,
  initialFilters,
  onClearInitialFilters,
  onSaveJob,
  onQuickUpdateJob,
  onDeleteJob,
  onOpenAiJobDiscovery,
}: {
  jobs: JobOpportunity[];
  companies: Company[];
  initialFilters?: Record<string, string> | null;
  onClearInitialFilters?: () => void;
  onSaveJob: (data: Partial<JobOpportunity>, existing?: JobOpportunity | null) => Promise<void>;
  onQuickUpdateJob: (job: JobOpportunity, patch: Partial<JobOpportunity>) => Promise<void>;
  onDeleteJob: (job: JobOpportunity) => Promise<void>;
  onOpenAiJobDiscovery?: () => void;
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [indiaOnly, setIndiaOnly] = useState(false);
  const [verifiedFilter, setVerifiedFilter] = useState<'all' | 'verified' | 'unverified'>('all');
  const [workModeFilter, setWorkModeFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<JobOpportunity | null>(null);
  const [form, setForm] = useState<Partial<JobOpportunity>>(EMPTY_JOB);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<JobOpportunity | null>(null);

  useEffect(() => {
    if (initialFilters) {
      setSearch(initialFilters.search || '');
      setIndiaOnly(initialFilters.indiaOnly === 'yes');
      setStatusFilter(initialFilters.status || '');
      onClearInitialFilters?.();
    }
  }, [initialFilters, onClearInitialFilters]);

  const stats = useMemo(() => {
    const total = jobs.length;
    const indiaSuitable = jobs.filter((j) => isIndiaRemoteEligible(j.remoteFromIndiaStatus, j.indiaEligibility)).length;
    const readyToApply = jobs.filter((j) => j.applicationStatus === 'Ready to Apply' || j.applicationStatus === 'Suitable').length;
    const applied = jobs.filter((j) =>
      ['Applied', 'Recruiter Contacted', 'Assessment', 'Interview Scheduled', 'Interview Completed', 'Offer Received', 'Rejected'].includes(
        j.applicationStatus,
      ),
    ).length;
    const interviews = jobs.filter((j) =>
      ['Interview Scheduled', 'Interview Completed', 'Offer Received'].includes(j.applicationStatus),
    ).length;
    const offers = jobs.filter((j) => j.applicationStatus === 'Offer Received').length;
    const rejections = jobs.filter((j) => j.applicationStatus === 'Rejected').length;
    const conversionRate = applied > 0 ? Math.round((interviews / applied) * 100) : 0;
    return { total, indiaSuitable, readyToApply, applied, interviews, offers, rejections, conversionRate };
  }, [jobs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return jobs.filter((j) => {
      if (q) {
        const hay = [
          j.companyName,
          j.jobTitle,
          j.hiringEvidenceRole,
          j.requiredSkills,
          j.country,
          j.region,
          j.remoteFromIndiaStatus,
          j.notes,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (statusFilter && j.applicationStatus !== statusFilter) return false;
      if (indiaOnly && !isIndiaRemoteEligible(j.remoteFromIndiaStatus, j.indiaEligibility)) return false;
      if (verifiedFilter === 'verified' && !j.isVerifiedVacancy) return false;
      if (verifiedFilter === 'unverified' && j.isVerifiedVacancy) return false;
      if (workModeFilter && j.workMode !== workModeFilter) return false;
      return true;
    });
  }, [jobs, search, statusFilter, indiaOnly, verifiedFilter, workModeFilter]);

  const openNew = () => {
    setEditing(null);
    setForm({ ...EMPTY_JOB, dateDiscovered: todayIsoDate() });
    setModalOpen(true);
  };

  const openEdit = (job: JobOpportunity) => {
    setEditing(job);
    setForm({ ...job });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.companyName?.trim()) return;
    setSaving(true);
    try {
      await onSaveJob(form, editing);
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
            Remote Job Leads &amp; Applications · Showing {filtered.length.toLocaleString()} of {jobs.length.toLocaleString()}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-[#F5F2E9]">Job Opportunities</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {onOpenAiJobDiscovery && (
            <button
              type="button"
              onClick={onOpenAiJobDiscovery}
              className="nb-btn px-3.5 py-2 bg-white dark:bg-[#202124] text-xs text-zinc-900 dark:text-[#F5F2E9] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>AI Job Discovery</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => exportJobs(filtered, 'xlsx')}
            className="nb-btn px-3.5 py-2 bg-white dark:bg-[#202124] text-xs text-zinc-700 dark:text-zinc-300 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-zinc-500 dark:text-[#B8B5AC]" />
            <span>Export Jobs</span>
          </button>
          <button
            type="button"
            onClick={openNew}
            className="nb-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Job Lead</span>
          </button>
        </div>
      </div>

      {/* Job Dashboard KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        {[
          { label: 'Total Leads', val: stats.total, accent: 'text-zinc-950 dark:text-[#F5F2E9]', dot: 'bg-zinc-300' },
          { label: 'India Remote', val: stats.indiaSuitable, accent: 'text-[#1D4ED8] dark:text-blue-400', dot: 'bg-[#60A5FA]' },
          { label: 'Ready to Apply', val: stats.readyToApply, accent: 'text-zinc-950 dark:text-[#F5F2E9]', dot: 'bg-[#FFE45C]' },
          { label: 'Applied', val: stats.applied, accent: 'text-zinc-950 dark:text-[#F5F2E9]', dot: 'bg-zinc-400' },
          { label: 'Interviews', val: stats.interviews, accent: 'text-[#15803D] dark:text-emerald-400', dot: 'bg-[#4ADE80]' },
          { label: 'Offers', val: stats.offers, accent: 'text-[#15803D] dark:text-emerald-400', dot: 'bg-[#22C55E]' },
          { label: 'Rejections', val: stats.rejections, accent: 'text-[#B91C1C] dark:text-red-400', dot: 'bg-[#F87171]' },
          { label: 'Interview Rate', val: `${stats.conversionRate}%`, accent: 'text-zinc-950 dark:text-[#F5F2E9]', dot: 'bg-zinc-900' },
        ].map((item) => (
          <div key={item.label} className="nb-card p-3.5 flex flex-col justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${item.dot}`} />
              <span className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC] truncate">{item.label}</span>
            </div>
            <div className={`text-2xl font-bold tabular-nums tracking-tight ${item.accent}`}>
              {item.val}
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="nb-card p-4 grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search role, company, skills..."
            className="nb-input w-full pl-9 pr-3 py-2 text-xs"
          />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="nb-input px-3 py-2 text-xs">
          <option value="">All Pipeline Stages</option>
          {JOB_PIPELINE_STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select
          value={verifiedFilter}
          onChange={(e) => setVerifiedFilter(e.target.value as 'all' | 'verified' | 'unverified')}
          className="nb-input px-3 py-2 text-xs"
        >
          <option value="all">All Vacancy Types</option>
          <option value="verified">Confirmed Active Vacancies</option>
          <option value="unverified">Unverified Hiring Leads</option>
        </select>
        <select value={workModeFilter} onChange={(e) => setWorkModeFilter(e.target.value)} className="nb-input px-3 py-2 text-xs">
          <option value="">All Work Modes</option>
          {WORK_MODES.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <label className="flex items-center gap-2.5 px-3 py-2 border border-zinc-200 dark:border-[#3A3B40] rounded-lg bg-[#FAFAF6] dark:bg-[#2A2B2F] text-xs cursor-pointer hover:border-zinc-300 dark:hover:border-zinc-600 transition-colors">
          <input
            type="checkbox"
            checked={indiaOnly}
            onChange={(e) => setIndiaOnly(e.target.checked)}
            className="rounded border-zinc-300 dark:border-[#55545A] accent-zinc-900"
          />
          <span className="font-medium text-zinc-800 dark:text-zinc-200">Remote-from-India only</span>
        </label>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No job opportunities yet"
          description="Track remote-from-India job leads separately from client prospects, clearly marking unverified leads vs confirmed active vacancies."
          actionLabel="Add First Job Opportunity"
          onAction={openNew}
        />
      ) : (
        <div className="nb-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#FAFAF6] dark:bg-[#2A2B2F] border-b border-zinc-200 dark:border-[#3A3B40] font-medium text-zinc-500 dark:text-[#B8B5AC]">
                  <th className="py-3 px-4 font-medium">Role &amp; Company</th>
                  <th className="py-3 px-4 font-medium">Vacancy Status</th>
                  <th className="py-3 px-4 font-medium">Application Stage</th>
                  <th className="py-3 px-4 font-medium">Remote-India / Mode</th>
                  <th className="py-3 px-4 font-medium">Skills / Salary</th>
                  <th className="py-3 px-4 font-medium">Key Dates</th>
                  <th className="py-3 px-4 font-medium">Links</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-[#34353A]">
                {filtered.map((j) => (
                  <tr key={j.id} className="hover:bg-[#FAFAF6]/80 dark:hover:bg-[#2A2B2F] transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-sm text-zinc-900 dark:text-[#F5F2E9]">
                        {j.jobTitle || j.hiringEvidenceRole || 'Untitled Role Lead'}
                      </div>
                      <div className="text-xs text-zinc-500 dark:text-[#B8B5AC] mt-0.5">
                        {j.companyName}
                        {j.country ? ` · ${j.country}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onQuickUpdateJob(j, { isVerifiedVacancy: !j.isVerifiedVacancy })}
                          title="Click to toggle verified status"
                          className="cursor-pointer transition-opacity hover:opacity-80"
                        >
                          <StatusTag tone={j.isVerifiedVacancy ? 'success' : 'accent'}>
                            {j.isVerifiedVacancy ? 'Confirmed Vacancy' : 'Unverified Lead'}
                          </StatusTag>
                        </button>
                        {j.expiryStatus === 'Expired' && <StatusTag tone="danger">Expired</StatusTag>}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <select
                        value={j.applicationStatus}
                        onChange={(e) => onQuickUpdateJob(j, { applicationStatus: e.target.value })}
                        className="rounded-md border border-zinc-200 dark:border-[#3A3B40] bg-white dark:bg-[#202124] px-2.5 py-1 text-xs text-zinc-800 dark:text-zinc-200 hover:border-zinc-300 dark:hover:border-zinc-600 focus:outline-none focus:ring-2 focus:ring-[#FFE45C] cursor-pointer"
                      >
                        {JOB_PIPELINE_STAGES.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-zinc-900 dark:text-[#F5F2E9]">{j.remoteFromIndiaStatus || j.indiaEligibility || '—'}</div>
                      <div className="text-zinc-500 dark:text-[#B8B5AC] mt-0.5">{j.workMode}</div>
                    </td>
                    <td className="py-3 px-4 max-w-[200px]">
                      <div className="truncate font-mono-tabular text-zinc-700 dark:text-zinc-300">{j.requiredSkills || '—'}</div>
                      {j.salaryRange && <div className="font-mono-tabular text-zinc-500 dark:text-[#B8B5AC] mt-0.5">{j.salaryRange}</div>}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular whitespace-nowrap text-zinc-500 dark:text-[#B8B5AC]">
                      {j.interviewDate && <div className="text-[#15803D] dark:text-emerald-400 font-semibold">Interview: {formatShortDate(j.interviewDate)}</div>}
                      {j.applicationDate && <div>Applied: {formatShortDate(j.applicationDate)}</div>}
                      {!j.applicationDate && <div>Found: {formatShortDate(j.dateDiscovered)}</div>}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <SafeLink href={j.jobListingUrl || j.sourceVerificationUrl || j.officialWebsite} label="Source" />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(j)}
                          className="p-1.5 rounded-lg border border-zinc-200 dark:border-[#3A3B40] bg-white dark:bg-[#202124] text-zinc-600 dark:text-[#B8B5AC] hover:text-zinc-950 dark:hover:text-zinc-50 hover:bg-zinc-50 dark:hover:bg-[#2A2B2F] transition-colors cursor-pointer"
                          aria-label="Edit job"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(j)}
                          className="p-1.5 rounded-lg border border-zinc-200 dark:border-[#3A3B40] bg-white dark:bg-[#202124] text-zinc-500 dark:text-[#B8B5AC] hover:text-[#B91C1C] dark:hover:text-red-300 hover:bg-[#FEF2F2] dark:hover:bg-red-950/40 hover:border-[#FECACA] dark:hover:border-red-500/40 transition-colors cursor-pointer"
                          aria-label="Delete job"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Job Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Job Opportunity' : 'Add Job Opportunity'}
        accentColor="green"
        maxWidth="max-w-4xl"
      >
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] rounded-xl p-5 space-y-4">
            <div className="text-sm font-semibold text-zinc-900 dark:text-[#F5F2E9] border-b border-zinc-100 dark:border-[#3A3B40]/80 pb-2">
              1. Company &amp; Remote Lead Details
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <label className="block">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Link Existing Company</span>
                <select
                  value={form.companyId || ''}
                  onChange={(e) => {
                    const cmp = companies.find((c) => c.id === e.target.value);
                    if (cmp) {
                      setForm((f) => ({
                        ...f,
                        companyId: cmp.id,
                        companyName: cmp.name,
                        region: f.region || cmp.region,
                        country: f.country || cmp.country,
                        cityBase: f.cityBase || cmp.cityBase,
                        officialWebsite: f.officialWebsite || cmp.officialWebsite,
                        publicCareersHrEmail: f.publicCareersHrEmail || cmp.publicCareersHrEmail,
                        publicGeneralEmail: f.publicGeneralEmail || cmp.publicGeneralEmail,
                        publicFounderLeader: f.publicFounderLeader || cmp.publicFounderLeader,
                      }));
                    } else {
                      setForm((f) => ({ ...f, companyId: '' }));
                    }
                  }}
                  className="nb-input w-full px-3 py-2 text-sm"
                >
                  <option value="">Manual / Standalone Company</option>
                  {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Company Name *</span>
                <input
                  type="text"
                  required
                  value={form.companyName || ''}
                  onChange={(e) => setForm((f) => ({ ...f, companyName: e.target.value }))}
                  className="nb-input w-full px-3 py-2 text-sm"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Job Title</span>
                <input
                  type="text"
                  value={form.jobTitle || ''}
                  onChange={(e) => setForm((f) => ({ ...f, jobTitle: e.target.value }))}
                  placeholder="e.g. Senior Unity Gameplay Engineer"
                  className="nb-input w-full px-3 py-2 text-sm"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Region</span>
                <input
                  type="text"
                  value={form.region || ''}
                  onChange={(e) => setForm((f) => ({ ...f, region: e.target.value }))}
                  className="nb-input w-full px-3 py-2 text-sm"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Country</span>
                <input
                  type="text"
                  value={form.country || ''}
                  onChange={(e) => setForm((f) => ({ ...f, country: e.target.value }))}
                  className="nb-input w-full px-3 py-2 text-sm"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">City / Base</span>
                <input
                  type="text"
                  value={form.cityBase || ''}
                  onChange={(e) => setForm((f) => ({ ...f, cityBase: e.target.value }))}
                  className="nb-input w-full px-3 py-2 text-sm"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Remote-from-India Status</span>
                <input
                  type="text"
                  value={form.remoteFromIndiaStatus || ''}
                  onChange={(e) => setForm((f) => ({ ...f, remoteFromIndiaStatus: e.target.value }))}
                  placeholder="Yes — Worldwide / Unclear"
                  className="nb-input w-full px-3 py-2 text-sm"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Work Mode</span>
                <select
                  value={form.workMode || 'Remote'}
                  onChange={(e) => setForm((f) => ({ ...f, workMode: e.target.value }))}
                  className="nb-input w-full px-3 py-2 text-sm"
                >
                  {WORK_MODES.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">India Eligibility</span>
                <input
                  type="text"
                  value={form.indiaEligibility || ''}
                  onChange={(e) => setForm((f) => ({ ...f, indiaEligibility: e.target.value }))}
                  className="nb-input w-full px-3 py-2 text-sm"
                />
              </label>
              <label className="block sm:col-span-2 lg:col-span-3">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Hiring Evidence / Role Details</span>
                <input
                  type="text"
                  value={form.hiringEvidenceRole || ''}
                  onChange={(e) => setForm((f) => ({ ...f, hiringEvidenceRole: e.target.value }))}
                  className="nb-input w-full px-3 py-2 text-sm"
                />
              </label>
              <label className="flex items-center gap-2.5 sm:col-span-2 lg:col-span-3 bg-[#FAFAF6] dark:bg-[#2A2B2F] border border-zinc-200 dark:border-[#3A3B40] rounded-lg px-3.5 py-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.isVerifiedVacancy)}
                  onChange={(e) => setForm((f) => ({ ...f, isVerifiedVacancy: e.target.checked }))}
                  className="rounded border-zinc-300 dark:border-[#55545A] accent-zinc-900"
                />
                <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                  Confirmed Active Vacancy (leave unchecked if this is an unverified hiring lead)
                </span>
              </label>
            </div>
          </div>

          <div className="bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] rounded-xl p-5 space-y-4">
            <div className="text-sm font-semibold text-zinc-900 dark:text-[#F5F2E9] border-b border-zinc-100 dark:border-[#3A3B40]/80 pb-2">
              2. Application, Requirements &amp; Interview Tracking
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <label className="block">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Application Status</span>
                <select
                  value={form.applicationStatus || 'Discovered'}
                  onChange={(e) => setForm((f) => ({ ...f, applicationStatus: e.target.value }))}
                  className="nb-input w-full px-3 py-2 text-sm"
                >
                  {JOB_PIPELINE_STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">IGS Priority</span>
                <select
                  value={form.igsPriority || 'Medium'}
                  onChange={(e) => setForm((f) => ({ ...f, igsPriority: e.target.value }))}
                  className="nb-input w-full px-3 py-2 text-sm"
                >
                  {PRIORITY_LEVELS.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Job Type / Employment</span>
                <input
                  type="text"
                  value={form.employmentType || ''}
                  onChange={(e) => setForm((f) => ({ ...f, employmentType: e.target.value }))}
                  placeholder="Full-time / Contract"
                  className="nb-input w-full px-3 py-2 text-sm"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Required Skills</span>
                <input
                  type="text"
                  value={form.requiredSkills || ''}
                  onChange={(e) => setForm((f) => ({ ...f, requiredSkills: e.target.value }))}
                  className="nb-input w-full px-3 py-2 text-sm"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Experience Required</span>
                <input
                  type="text"
                  value={form.experienceRequired || ''}
                  onChange={(e) => setForm((f) => ({ ...f, experienceRequired: e.target.value }))}
                  className="nb-input w-full px-3 py-2 text-sm"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Salary Range</span>
                <input
                  type="text"
                  value={form.salaryRange || ''}
                  onChange={(e) => setForm((f) => ({ ...f, salaryRange: e.target.value }))}
                  className="nb-input w-full px-3 py-2 text-sm font-mono-tabular"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Job Listing URL</span>
                <input
                  type="text"
                  value={form.jobListingUrl || ''}
                  onChange={(e) => setForm((f) => ({ ...f, jobListingUrl: e.target.value }))}
                  className="nb-input w-full px-3 py-2 text-sm"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Source / Verification URL</span>
                <input
                  type="text"
                  value={form.sourceVerificationUrl || ''}
                  onChange={(e) => setForm((f) => ({ ...f, sourceVerificationUrl: e.target.value }))}
                  className="nb-input w-full px-3 py-2 text-sm"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Careers / HR Email</span>
                <input
                  type="email"
                  value={form.publicCareersHrEmail || ''}
                  onChange={(e) => setForm((f) => ({ ...f, publicCareersHrEmail: e.target.value }))}
                  className="nb-input w-full px-3 py-2 text-sm font-mono-tabular"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Date Discovered</span>
                <input
                  type="date"
                  value={form.dateDiscovered || ''}
                  onChange={(e) => setForm((f) => ({ ...f, dateDiscovered: e.target.value }))}
                  className="nb-input w-full px-3 py-2 text-sm font-mono-tabular"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Application Date</span>
                <input
                  type="date"
                  value={form.applicationDate || ''}
                  onChange={(e) => setForm((f) => ({ ...f, applicationDate: e.target.value }))}
                  className="nb-input w-full px-3 py-2 text-sm font-mono-tabular"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Interview Date</span>
                <input
                  type="date"
                  value={form.interviewDate || ''}
                  onChange={(e) => setForm((f) => ({ ...f, interviewDate: e.target.value }))}
                  className="nb-input w-full px-3 py-2 text-sm font-mono-tabular"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Resume Version</span>
                <input
                  type="text"
                  value={form.resumeVersion || ''}
                  onChange={(e) => setForm((f) => ({ ...f, resumeVersion: e.target.value }))}
                  className="nb-input w-full px-3 py-2 text-sm"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Recruiter Contact</span>
                <input
                  type="text"
                  value={form.recruiterContact || ''}
                  onChange={(e) => setForm((f) => ({ ...f, recruiterContact: e.target.value }))}
                  className="nb-input w-full px-3 py-2 text-sm"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Next Follow-up</span>
                <input
                  type="date"
                  value={form.nextFollowUp || ''}
                  onChange={(e) => setForm((f) => ({ ...f, nextFollowUp: e.target.value }))}
                  className="nb-input w-full px-3 py-2 text-sm font-mono-tabular"
                />
              </label>
              <label className="block sm:col-span-2 lg:col-span-3">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Interview Notes &amp; General Notes</span>
                <textarea
                  rows={3}
                  value={form.interviewNotes || form.notes || ''}
                  onChange={(e) => setForm((f) => ({ ...f, interviewNotes: e.target.value, notes: e.target.value }))}
                  className="nb-input w-full px-3 py-2 text-sm"
                />
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-1">
            <button type="button" onClick={() => setModalOpen(false)} className="nb-btn px-4 py-2 bg-white dark:bg-[#202124] text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="nb-btn-primary px-4 py-2 text-xs cursor-pointer">
              {saving ? 'Saving...' : editing ? 'Save Job' : 'Create Job Lead'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Job Opportunity"
        message={`Delete "${deleteTarget?.jobTitle || deleteTarget?.companyName}" permanently?`}
        onConfirm={() => {
          const target = deleteTarget;
          setDeleteTarget(null);
          if (target) void onDeleteJob(target);
        }}
      />
    </div>
  );
}
