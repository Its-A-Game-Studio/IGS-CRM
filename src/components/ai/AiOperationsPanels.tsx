import { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  History,
  Loader2,
  Mail,
  Play,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle,
  Zap,
} from 'lucide-react';
import type {
  AiApprovalItem,
  AiAutomation,
  AiProviderId,
  AiRunMeta,
  AiUsageLog,
  AiWorkflowType,
  Company,
  Contact,
  DiscoveredJob,
  JobOpportunity,
  OutreachActivity,
  WorkspaceRole,
} from '../../types/crm';
import { apiDiscoverJobs, apiGenerateOutreach } from '../../lib/aiClient';
import { formatShortDate } from '../../lib/validators';
import { SafeLink, StatusTag, StickyHeading } from '../ui/NotebookPrimitives';

// ==================== 6. AI OUTREACH ASSISTANT ====================

export function OutreachAssistantPanel({
  companies,
  contacts,
  activities,
  studioName,
  senderName,
  initialCompanyId,
  provider,
  userRole,
  onLogGeneratedOutreach,
  onRecordUsage,
}: {
  companies: Company[];
  contacts: Contact[];
  activities: OutreachActivity[];
  studioName: string;
  senderName: string;
  initialCompanyId?: string;
  provider: AiProviderId;
  userRole: WorkspaceRole;
  onLogGeneratedOutreach: (payload: {
    company: Company;
    contact?: Contact | null;
    channel: string;
    subject: string;
    message: string;
    nextAction: string;
    followUpDays: number;
  }) => Promise<void>;
  onRecordUsage: (feature: string, meta: AiRunMeta, summary: string, resultsCount: number) => void;
}) {
  const [companyId, setCompanyId] = useState(initialCompanyId || companies[0]?.id || '');
  const [contactId, setContactId] = useState('');
  const [channel, setChannel] = useState<'Email' | 'LinkedIn' | 'Proposal' | 'Follow-up'>('Email');
  const [tone, setTone] = useState('Professional & Consultative');
  const [goal, setGoal] = useState('Introduce IGS Unity/Unreal/XR co-development & interactive capabilities');

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [talkingPoints, setTalkingPoints] = useState<string[]>([]);
  const [followUpAction, setFollowUpAction] = useState('');
  const [followUpDays, setFollowUpDays] = useState(4);
  const [copied, setCopied] = useState(false);
  const [logged, setLogged] = useState(false);

  const canWrite = userRole === 'Admin' || userRole === 'Manager';

  useEffect(() => {
    if (initialCompanyId) {
      setCompanyId(initialCompanyId);
      setContactId('');
    }
  }, [initialCompanyId]);

  const company = companies.find((c) => c.id === companyId) || null;
  const companyContacts = useMemo(
    () => contacts.filter((c) => c.companyId === companyId),
    [contacts, companyId],
  );
  const companyHistory = useMemo(
    () => activities.filter((a) => a.companyId === companyId).slice(0, 6),
    [activities, companyId],
  );
  const selectedContact = companyContacts.find((c) => c.id === contactId) || null;

  const handleGenerate = async () => {
    if (!company || loading) return;
    setLoading(true);
    setError('');
    setLogged(false);
    try {
      const res = await apiGenerateOutreach({
        company: {
          name: company.name,
          businessCategory: company.businessCategory,
          servicesMarket: company.servicesMarket,
          technologySkills: company.technologySkills,
          country: company.country,
          cityBase: company.cityBase,
          publicFounderLeader: company.publicFounderLeader,
          publicRole: company.publicRole,
          hiringEvidenceRole: company.hiringEvidenceRole,
          notes: company.notes,
        },
        contact: selectedContact
          ? {
              fullName: selectedContact.fullName,
              designation: selectedContact.designation,
              contactType: selectedContact.contactType,
              email: selectedContact.email,
              notes: selectedContact.notes,
            }
          : null,
        recentHistory: companyHistory.map((h) => ({
          dateTime: h.dateTime,
          interactionType: h.interactionType,
          subject: h.subject,
          messageSummary: h.messageSummary,
          outcome: h.outcome,
        })),
        channel,
        tone,
        goal,
        studioName,
        senderName,
        provider,
      });
      setSubject(res.subject);
      setMessage(res.message);
      setTalkingPoints(res.talkingPoints || []);
      setFollowUpAction(res.suggestedFollowUpAction || '');
      setFollowUpDays(res.suggestedFollowUpDays || 4);
      onRecordUsage('AI Outreach Assistant', res.meta, `${channel} for ${company.name}`, 1);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to generate outreach.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    const fullText = subject ? `Subject: ${subject}\n\n${message}` : message;
    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard blocked
    }
  };

  return (
    <div className="grid lg:grid-cols-5 gap-5">
      <div className="lg:col-span-2 nb-card p-5 space-y-4">
        <StickyHeading color="yellow">AI Outreach Assistant</StickyHeading>
        <p className="text-xs text-zinc-500 dark:text-[#B8B5AC] leading-relaxed">
          Generates personalized emails, LinkedIn notes, proposals, and follow-ups using the selected company&apos;s profile and past CRM history.
        </p>

        <div className="space-y-3">
          <label className="block">
            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1">Target Company</span>
            <select
              value={companyId}
              onChange={(e) => {
                setCompanyId(e.target.value);
                setContactId('');
              }}
              className="nb-input w-full px-3 py-2 text-xs"
            >
              {companies.length === 0 && <option value="">No companies in CRM</option>}
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.outreachStatus || 'Not Contacted'})
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1">Contact Person (optional)</span>
            <select
              value={contactId}
              onChange={(e) => setContactId(e.target.value)}
              className="nb-input w-full px-3 py-2 text-xs"
            >
              <option value="">
                {company?.publicFounderLeader ? `${company.publicFounderLeader} (Company Record)` : 'General Studio Leadership'}
              </option>
              {companyContacts.map((cnt) => (
                <option key={cnt.id} value={cnt.id}>
                  {cnt.fullName} — {cnt.designation || cnt.contactType}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1">Channel</span>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as 'Email' | 'LinkedIn' | 'Proposal' | 'Follow-up')}
                className="nb-input w-full px-2.5 py-2 text-xs"
              >
                <option value="Email">Business Email</option>
                <option value="LinkedIn">LinkedIn Message</option>
                <option value="Proposal">Project Proposal</option>
                <option value="Follow-up">Follow-up Bump</option>
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1">Tone</span>
              <select value={tone} onChange={(e) => setTone(e.target.value)} className="nb-input w-full px-2.5 py-2 text-xs">
                <option value="Professional & Consultative">Consultative</option>
                <option value="Concise & Executive">Concise &amp; Direct</option>
                <option value="Warm & Creative Studio">Warm &amp; Creative</option>
                <option value="Technical Co-Development">Technical Peer</option>
              </select>
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1">Outreach Goal</span>
            <textarea
              rows={3}
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              className="nb-input w-full px-3 py-2 text-xs"
            />
          </label>

          <div className="text-[11px] text-zinc-500 dark:text-[#B8B5AC] bg-[#FAFAF6] dark:bg-[#2A2B2F] border border-zinc-200 dark:border-[#3A3B40] rounded-lg px-3 py-2">
            Context included: <strong className="text-zinc-800 dark:text-zinc-200">{companyHistory.length}</strong> prior CRM interactions
            {company?.technologySkills ? ` · Tech: ${company.technologySkills.slice(0, 60)}` : ''}
          </div>

          <button
            type="button"
            disabled={!company || loading}
            onClick={handleGenerate}
            className="nb-btn-primary w-full py-2.5 text-xs inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            <span>{loading ? 'Drafting Personalized Outreach...' : `Generate ${channel}`}</span>
          </button>

          {error && (
            <div className="p-3 rounded-lg bg-[#FEF2F2] dark:bg-red-500/15 border border-[#FECACA] dark:border-red-500/35 text-xs text-[#B91C1C] dark:text-red-400">
              {error}
            </div>
          )}
        </div>
      </div>

      <div className="lg:col-span-3 nb-card p-5 space-y-4 flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Mail className="w-4 h-4 text-zinc-700 dark:text-zinc-300" />
            <h3 className="text-sm font-bold text-zinc-950 dark:text-[#F5F2E9]">Draft Preview &amp; CRM Logging</h3>
          </div>
          {message && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="nb-btn px-3 py-1.5 bg-white dark:bg-[#202124] text-xs text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#15803D] dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy Draft'}</span>
              </button>
              {canWrite && company && (
                <button
                  type="button"
                  disabled={saving || logged}
                  onClick={async () => {
                    setSaving(true);
                    try {
                      await onLogGeneratedOutreach({
                        company,
                        contact: selectedContact,
                        channel: channel === 'LinkedIn' ? 'LinkedIn' : 'Email',
                        subject,
                        message,
                        nextAction: followUpAction || `Follow up on ${channel.toLowerCase()}`,
                        followUpDays,
                      });
                      setLogged(true);
                    } finally {
                      setSaving(false);
                    }
                  }}
                  className="nb-btn-primary px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {logged ? <Check className="w-3.5 h-3.5" /> : <Send className="w-3.5 h-3.5" />}
                  <span>{logged ? 'Logged to Outreach' : 'Log to Outreach'}</span>
                </button>
              )}
            </div>
          )}
        </div>

        <label className="block">
          <span className="text-xs font-medium text-zinc-600 dark:text-[#B8B5AC] block mb-1">Subject / Opening Line</span>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Generated subject line will appear here..."
            className="nb-input w-full px-3 py-2 text-xs font-medium"
          />
        </label>

        <label className="block flex-1">
          <span className="text-xs font-medium text-zinc-600 dark:text-[#B8B5AC] block mb-1">Message Body (Editable)</span>
          <textarea
            rows={12}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Select a company and click Generate to create a tailored pitch..."
            className="nb-input w-full p-3.5 text-xs leading-relaxed"
          />
        </label>

        {talkingPoints.length > 0 && (
          <div className="bg-[#FAFAF6] dark:bg-[#2A2B2F] border border-zinc-200 dark:border-[#3A3B40] rounded-lg p-3.5 space-y-1.5 text-xs">
            <div className="font-semibold text-zinc-900 dark:text-[#F5F2E9]">Key Personalization Hooks Used</div>
            <ul className="list-disc pl-4 space-y-1 text-zinc-700 dark:text-zinc-300">
              {talkingPoints.map((tp, i) => (
                <li key={i}>{tp}</li>
              ))}
            </ul>
            {followUpAction && (
              <div className="pt-1.5 text-[11px] font-mono-tabular text-zinc-600 dark:text-[#B8B5AC]">
                Suggested next step ({followUpDays}d): <strong className="text-zinc-900 dark:text-[#F5F2E9]">{followUpAction}</strong>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ==================== 7. AI JOB DISCOVERY ====================

export function JobDiscoveryPanel({
  jobs,
  provider,
  userRole,
  onAddJobs,
  onQueueJobs,
  onRecordUsage,
}: {
  jobs: JobOpportunity[];
  provider: AiProviderId;
  userRole: WorkspaceRole;
  onAddJobs: (items: DiscoveredJob[]) => Promise<void>;
  onQueueJobs: (items: DiscoveredJob[]) => Promise<void>;
  onRecordUsage: (feature: string, meta: AiRunMeta, summary: string, resultsCount: number) => void;
}) {
  const [keywords, setKeywords] = useState('Unity, Unreal Engine, Game Development, 3D, AR/VR, XR');
  const [skills, setSkills] = useState('C#, C++, Unity3D, Unreal 5, Quest/VisionOS, Shaders');
  const [location, setLocation] = useState('Remote Worldwide / India');
  const [indiaRemoteOnly, setIndiaRemoteOnly] = useState(true);
  const [count, setCount] = useState(6);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState<DiscoveredJob[]>([]);
  const [selectedIdx, setSelectedIdx] = useState<Set<number>>(new Set());
  const [savedIndices, setSavedIndices] = useState<Set<number>>(new Set());

  const canWrite = userRole === 'Admin' || userRole === 'Manager';

  const handleDiscover = async () => {
    if (loading) return;
    setLoading(true);
    setError('');
    setSavedIndices(new Set());
    try {
      const res = await apiDiscoverJobs({
        keywords,
        skills,
        location,
        indiaRemoteOnly,
        count,
        existingJobs: jobs.slice(0, 80).map((j) => ({
          companyName: j.companyName,
          jobTitle: j.jobTitle,
          jobListingUrl: j.jobListingUrl,
        })),
        provider,
      });
      setResults(res.jobs);
      const nextSel = new Set<number>();
      res.jobs.forEach((j, idx) => {
        if (!j.isDuplicate && j.expiryStatus !== 'Expired') nextSel.add(idx);
      });
      setSelectedIdx(nextSel);
      onRecordUsage('AI Job Discovery', res.meta, `${keywords} (${location})`, res.jobs.length);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Job discovery failed.');
    } finally {
      setLoading(false);
    }
  };

  const selectedJobs = results.filter((_, idx) => selectedIdx.has(idx));

  const handleCommit = async (mode: 'direct' | 'queue') => {
    if (!canWrite || selectedJobs.length === 0 || saving) return;
    setSaving(true);
    setError('');
    try {
      if (mode === 'direct') {
        await onAddJobs(selectedJobs);
      } else {
        await onQueueJobs(selectedJobs);
      }
      setSavedIndices((prev) => {
        const next = new Set(prev);
        selectedIdx.forEach((i) => next.add(i));
        return next;
      });
      setSelectedIdx(new Set());
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save jobs.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="nb-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StickyHeading color="green">AI Job Discovery (Unity / Unreal / 3D / XR)</StickyHeading>
          <span className="text-xs text-zinc-500 dark:text-[#B8B5AC]">
            Extracts live roles, checks duplicate CRM records &amp; tests listing URLs for expiry
          </span>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="block">
            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1">Role Keywords</span>
            <input
              type="text"
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
              className="nb-input w-full px-3 py-2 text-xs"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1">Required Skills</span>
            <input
              type="text"
              value={skills}
              onChange={(e) => setSkills(e.target.value)}
              className="nb-input w-full px-3 py-2 text-xs"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1">Location / Remote</span>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="nb-input w-full px-3 py-2 text-xs"
            />
          </label>
          <div className="flex items-end gap-2">
            <label className="flex items-center gap-2 px-3 py-2 border border-zinc-200 dark:border-[#3A3B40] rounded-lg bg-[#FAFAF6] dark:bg-[#2A2B2F] text-xs cursor-pointer flex-1">
              <input
                type="checkbox"
                checked={indiaRemoteOnly}
                onChange={(e) => setIndiaRemoteOnly(e.target.checked)}
                className="rounded border-zinc-300 dark:border-[#55545A] accent-zinc-900"
              />
              <span className="font-medium text-zinc-800 dark:text-zinc-200">India-remote friendly</span>
            </label>
            <select
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="nb-input px-2 py-2 text-xs w-14"
            >
              {[4, 6, 8, 10].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            disabled={loading}
            onClick={handleDiscover}
            className="nb-btn-primary px-4 py-2 text-xs inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Briefcase className="w-3.5 h-3.5" />}
            <span>{loading ? 'Scanning Live Job Boards...' : 'Discover Active Roles'}</span>
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-[#FEF2F2] dark:bg-red-500/15 border border-[#FECACA] dark:border-red-500/35 text-xs text-[#B91C1C] dark:text-red-400">
            {error}
          </div>
        )}
      </div>

      {results.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] rounded-xl px-4 py-3 text-xs">
            <span className="font-semibold text-zinc-950 dark:text-[#F5F2E9] tabular-nums">
              {results.length} roles extracted · {selectedJobs.length} selected
            </span>
            {canWrite && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={saving || selectedJobs.length === 0}
                  onClick={() => handleCommit('queue')}
                  className="nb-btn px-3 py-1.5 bg-white dark:bg-[#202124] text-xs text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-blue-400" />
                  <span>Queue for Approval</span>
                </button>
                <button
                  type="button"
                  disabled={saving || selectedJobs.length === 0}
                  onClick={() => handleCommit('direct')}
                  className="nb-btn-primary px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Selected to Jobs ({selectedJobs.length})</span>
                </button>
              </div>
            )}
          </div>

          <div className="space-y-3">
            {results.map((job, idx) => {
              const saved = savedIndices.has(idx);
              const selected = selectedIdx.has(idx);
              return (
                <div
                  key={`${job.companyName}-${job.jobTitle}-${idx}`}
                  className={`nb-card p-4 space-y-2.5 ${selected ? 'ring-2 ring-[#FFE45C]' : ''}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <label className="flex items-start gap-2.5 cursor-pointer min-w-0 flex-1">
                      <input
                        type="checkbox"
                        checked={selected}
                        disabled={saved}
                        onChange={() =>
                          setSelectedIdx((prev) => {
                            const next = new Set(prev);
                            if (next.has(idx)) next.delete(idx);
                            else next.add(idx);
                            return next;
                          })
                        }
                        className="mt-1 rounded border-zinc-300 dark:border-[#55545A] accent-zinc-900"
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-zinc-950 dark:text-[#F5F2E9]">{job.jobTitle}</div>
                        <div className="text-xs text-zinc-600 dark:text-[#B8B5AC]">
                          {job.companyName} · {[job.cityBase, job.country, job.workMode].filter(Boolean).join(' · ')}
                        </div>
                      </div>
                    </label>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {saved && <StatusTag tone="success">Added</StatusTag>}
                      {job.isDuplicate && <StatusTag tone="accent">Duplicate</StatusTag>}
                      <StatusTag
                        tone={
                          job.expiryStatus === 'Active'
                            ? 'success'
                            : job.expiryStatus === 'Expired'
                              ? 'danger'
                              : 'neutral'
                        }
                      >
                        {job.expiryStatus}
                      </StatusTag>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-3 gap-2 text-[11px] bg-[#FAFAF6] dark:bg-[#2A2B2F] border border-zinc-200/80 dark:border-[#3A3B40]/80 rounded-lg p-2.5">
                    <div>
                      <span className="text-zinc-500 dark:text-[#B8B5AC] block">Skills</span>
                      <span className="font-mono-tabular text-zinc-800 dark:text-zinc-200">{job.requiredSkills || '—'}</span>
                    </div>
                    <div>
                      <span className="text-zinc-500 dark:text-[#B8B5AC] block">India Remote / Salary</span>
                      <span className="text-zinc-800 dark:text-zinc-200">
                        {job.remoteFromIndiaStatus || job.indiaEligibility || '—'}
                        {job.salaryRange ? ` · ${job.salaryRange}` : ''}
                      </span>
                    </div>
                    <div>
                      <span className="text-zinc-500 dark:text-[#B8B5AC] block">Application Link</span>
                      <SafeLink href={job.jobListingUrl || job.sourceVerificationUrl} label="Open Listing" />
                      {job.linkCheckNote && <span className="block text-[10px] text-zinc-500 dark:text-[#B8B5AC]">{job.linkCheckNote}</span>}
                    </div>
                  </div>

                  {job.duplicateReason && (
                    <div className="text-[11px] text-amber-700 dark:text-amber-300 font-medium">{job.duplicateReason}</div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ==================== 8. AI WORKFLOW AUTOMATION ====================

const WORKFLOW_LABELS: Record<AiWorkflowType, string> = {
  company_research: 'Scheduled Company Research',
  data_verification: 'Automated Data Verification',
  followup_reminders: 'Follow-up Reminders & Alerts',
  task_creation: 'Smart Task Creation',
  job_discovery: 'Automated Unity/Unreal/XR Job Discovery',
  daily_report: 'Daily Business Development Report',
};

export function WorkflowAutomationsPanel({
  automations,
  userRole,
  onCreateAutomation,
  onToggleAutomation,
  onDeleteAutomation,
  onRunAutomationNow,
}: {
  automations: AiAutomation[];
  userRole: WorkspaceRole;
  onCreateAutomation: (input: {
    name: string;
    workflowType: AiWorkflowType;
    triggerType: 'scheduled' | 'manual' | 'on_new_company';
    schedule: 'Daily' | 'Weekly' | 'Bi-Weekly' | 'On Demand';
    requireApproval: boolean;
    config: Record<string, string>;
  }) => Promise<void>;
  onToggleAutomation: (automation: AiAutomation) => Promise<void>;
  onDeleteAutomation: (automation: AiAutomation) => Promise<void>;
  onRunAutomationNow: (automation: AiAutomation) => Promise<{ summary: string; reportMarkdown?: string }>;
}) {
  const [name, setName] = useState('Morning IGS BD Briefing & Follow-up Check');
  const [workflowType, setWorkflowType] = useState<AiWorkflowType>('daily_report');
  const [triggerType, setTriggerType] = useState<'scheduled' | 'manual' | 'on_new_company'>('scheduled');
  const [schedule, setSchedule] = useState<'Daily' | 'Weekly' | 'Bi-Weekly' | 'On Demand'>('Daily');
  const [requireApproval, setRequireApproval] = useState(true);
  const [keywords, setKeywords] = useState('Unity, Unreal, XR, Interactive');
  const [region, setRegion] = useState('India, UK, Europe');

  const [creating, setCreating] = useState(false);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [activeReport, setActiveReport] = useState<{ title: string; content: string } | null>(null);
  const [error, setError] = useState('');

  const canWrite = userRole === 'Admin' || userRole === 'Manager';

  const handleCreate = async () => {
    if (!name.trim() || !canWrite || creating) return;
    setCreating(true);
    setError('');
    try {
      await onCreateAutomation({
        name: name.trim(),
        workflowType,
        triggerType,
        schedule,
        requireApproval,
        config: { keywords, region },
      });
      setName('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create automation.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-5">
      {canWrite && (
        <div className="nb-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <StickyHeading color="yellow">Configure AI Workflow Automation</StickyHeading>
            <span className="text-xs text-zinc-500 dark:text-[#B8B5AC]">
              Schedule recurring CRM operations with optional human-in-the-loop approval
            </span>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1">Workflow Name</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Weekly Unverified Studio Audit"
                className="nb-input w-full px-3 py-2 text-xs"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1">Action Type</span>
              <select
                value={workflowType}
                onChange={(e) => setWorkflowType(e.target.value as AiWorkflowType)}
                className="nb-input w-full px-3 py-2 text-xs"
              >
                {(Object.entries(WORKFLOW_LABELS) as Array<[AiWorkflowType, string]>).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1">Trigger &amp; Schedule</span>
              <div className="flex gap-1.5">
                <select
                  value={triggerType}
                  onChange={(e) => setTriggerType(e.target.value as 'scheduled' | 'manual' | 'on_new_company')}
                  className="nb-input flex-1 px-2 py-2 text-xs"
                >
                  <option value="scheduled">Scheduled</option>
                  <option value="on_new_company">On New Company</option>
                  <option value="manual">Manual</option>
                </select>
                <select
                  value={schedule}
                  onChange={(e) => setSchedule(e.target.value as 'Daily' | 'Weekly' | 'Bi-Weekly' | 'On Demand')}
                  className="nb-input flex-1 px-2 py-2 text-xs"
                >
                  <option value="Daily">Daily</option>
                  <option value="Weekly">Weekly</option>
                  <option value="Bi-Weekly">Bi-Weekly</option>
                  <option value="On Demand">On Demand</option>
                </select>
              </div>
            </label>
          </div>

          <div className="grid sm:grid-cols-3 gap-3 items-center">
            <input
              type="text"
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
              placeholder="Keywords (for research / job discovery)"
              className="nb-input px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              placeholder="Target regions"
              className="nb-input px-3 py-2 text-xs"
            />
            <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={requireApproval}
                onChange={(e) => setRequireApproval(e.target.checked)}
                className="rounded border-zinc-300 dark:border-[#55545A] accent-zinc-900"
              />
              <span>Require Admin/Manager approval before applying CRM edits</span>
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={creating || !name.trim()}
              onClick={handleCreate}
              className="nb-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>{creating ? 'Creating...' : 'Create Automation'}</span>
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-[#FEF2F2] dark:bg-red-500/15 border border-[#FECACA] dark:border-red-500/35 text-xs text-[#B91C1C] dark:text-red-400">
              {error}
            </div>
          )}
        </div>
      )}

      {/* Active Report Output */}
      {activeReport && (
        <div className="nb-card p-5 space-y-3 bg-[#FFFDF2] dark:bg-[#FFE45C]/10 border-[#E5C940] dark:border-[#FFE45C]/40">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-zinc-950 dark:text-[#F5F2E9]">
              <FileText className="w-4 h-4 text-amber-700 dark:text-amber-300" />
              <span>{activeReport.title}</span>
            </div>
            <button
              type="button"
              onClick={() => setActiveReport(null)}
              className="text-xs text-zinc-500 dark:text-[#B8B5AC] hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
          <div className="text-xs text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap leading-relaxed font-mono-tabular bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] rounded-lg p-4">
            {activeReport.content}
          </div>
        </div>
      )}

      {/* Automation List */}
      <div className="space-y-3">
        {automations.length === 0 ? (
          <div className="nb-card p-8 text-center space-y-1.5">
            <Zap className="w-6 h-6 text-zinc-400 mx-auto" />
            <div className="text-sm font-semibold text-zinc-900 dark:text-[#F5F2E9]">No workflow automations configured yet</div>
            <p className="text-xs text-zinc-500 dark:text-[#B8B5AC]">
              Create your first scheduled research, link audit, follow-up reminder, job discovery, or daily report workflow above.
            </p>
          </div>
        ) : (
          automations.map((aut) => (
            <div key={aut.id} className="nb-card p-4 flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-sm text-zinc-950 dark:text-[#F5F2E9]">{aut.name}</span>
                  <StatusTag tone={aut.enabled ? 'success' : 'neutral'}>
                    {aut.enabled ? 'Active' : 'Paused'}
                  </StatusTag>
                  <StatusTag tone="info">{WORKFLOW_LABELS[aut.workflowType] || aut.workflowType}</StatusTag>
                  <StatusTag tone="neutral">
                    <Clock className="w-3 h-3 mr-1" />
                    {aut.schedule}
                  </StatusTag>
                  {aut.requireApproval && <StatusTag tone="accent">Approval Gate</StatusTag>}
                </div>
                <div className="text-[11px] font-mono-tabular text-zinc-500 dark:text-[#B8B5AC]">
                  Runs: {aut.runCount || 0} · Last status: {aut.lastRunStatus || 'Never Run'}
                  {aut.lastRunAt ? ` · Last run: ${aut.lastRunAt.slice(0, 16).replace('T', ' ')}` : ''}
                </div>
                {aut.lastRunSummary && (
                  <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed whitespace-pre-wrap line-clamp-3">
                    {aut.lastRunSummary}
                  </p>
                )}
              </div>

              {canWrite && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={runningId === aut.id}
                    onClick={async () => {
                      setRunningId(aut.id);
                      setError('');
                      try {
                        const res = await onRunAutomationNow(aut);
                        if (res.reportMarkdown || res.summary) {
                          setActiveReport({
                            title: `Run Output: ${aut.name}`,
                            content: res.reportMarkdown || res.summary,
                          });
                        }
                      } catch (err: unknown) {
                        setError(err instanceof Error ? err.message : 'Automation execution failed.');
                      } finally {
                        setRunningId(null);
                      }
                    }}
                    className="nb-btn-primary px-3 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {runningId === aut.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    <span>{runningId === aut.id ? 'Running...' : 'Run Now'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleAutomation(aut)}
                    className="nb-btn px-3 py-1.5 bg-white dark:bg-[#202124] text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer"
                  >
                    {aut.enabled ? 'Pause' : 'Enable'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteAutomation(aut)}
                    aria-label="Delete automation"
                    className="p-1.5 rounded-lg border border-zinc-200 dark:border-[#3A3B40] bg-white dark:bg-[#202124] text-zinc-500 dark:text-[#B8B5AC] hover:text-[#B91C1C] dark:hover:text-red-300 hover:bg-[#FEF2F2] dark:hover:bg-red-950/40 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// ==================== 9. APPROVAL QUEUE & AI USAGE LOGS ====================

export function ApprovalsAndLogsPanel({
  approvals,
  usageLogs,
  userRole,
  onApprove,
  onReject,
}: {
  approvals: AiApprovalItem[];
  usageLogs: AiUsageLog[];
  userRole: WorkspaceRole;
  onApprove: (item: AiApprovalItem) => Promise<void>;
  onReject: (item: AiApprovalItem) => Promise<void>;
}) {
  const [filterStatus, setFilterStatus] = useState<'Pending' | 'Approved' | 'Rejected' | 'All'>('Pending');
  const [busyId, setBusyId] = useState<string | null>(null);

  const canReview = userRole === 'Admin' || userRole === 'Manager';
  const filteredApprovals = useMemo(
    () => (filterStatus === 'All' ? approvals : approvals.filter((a) => a.status === filterStatus)),
    [approvals, filterStatus],
  );

  const totalTokens = useMemo(
    () => usageLogs.reduce((acc, log) => acc + (log.estimatedTokens || 0), 0),
    [usageLogs],
  );

  return (
    <div className="space-y-6">
      {/* Approval Queue */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <StickyHeading color="blue">AI Approval Queue</StickyHeading>
            <span className="text-xs text-zinc-500 dark:text-[#B8B5AC]">
              Review AI-proposed CRM updates and new records before applying
            </span>
          </div>
          <div className="inline-flex rounded-lg border border-zinc-200 dark:border-[#3A3B40] bg-white dark:bg-[#202124] p-0.5 text-xs">
            {(['Pending', 'Approved', 'Rejected', 'All'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setFilterStatus(st)}
                className={`px-2.5 py-1 rounded-md cursor-pointer ${
                  filterStatus === st ? 'bg-[#FEF3B3] dark:bg-[#FFE45C]/20 text-zinc-950 dark:text-[#F5F2E9] font-semibold' : 'text-zinc-600 dark:text-[#B8B5AC] hover:bg-zinc-50 dark:hover:bg-[#2A2B2F]'
                }`}
              >
                {st} ({st === 'All' ? approvals.length : approvals.filter((a) => a.status === st).length})
              </button>
            ))}
          </div>
        </div>

        {filteredApprovals.length === 0 ? (
          <div className="nb-card p-6 text-center text-xs text-zinc-500 dark:text-[#B8B5AC]">
            No {filterStatus.toLowerCase()} approval items in the queue.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredApprovals.map((item) => (
              <div key={item.id} className="nb-card p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-zinc-950 dark:text-[#F5F2E9]">{item.targetEntityName}</span>
                      <StatusTag tone="info">{item.sourceFeature}</StatusTag>
                      <StatusTag tone="neutral">{item.actionType}</StatusTag>
                      <StatusTag
                        tone={
                          item.status === 'Approved'
                            ? 'success'
                            : item.status === 'Rejected'
                              ? 'danger'
                              : 'accent'
                        }
                      >
                        {item.status}
                      </StatusTag>
                    </div>
                    <p className="text-xs text-zinc-700 dark:text-zinc-300">{item.summary}</p>
                    <div className="text-[11px] font-mono-tabular text-zinc-500 dark:text-[#B8B5AC]">
                      Requested by {item.requestedBy || 'AI'}
                      {item.reviewedBy ? ` · Reviewed by ${item.reviewedBy} (${formatShortDate(item.reviewedAt)})` : ''}
                    </div>
                  </div>

                  {item.status === 'Pending' && canReview && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={async () => {
                          setBusyId(item.id);
                          try {
                            await onReject(item);
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="nb-btn px-3 py-1.5 bg-white dark:bg-[#202124] text-xs text-[#B91C1C] dark:text-red-400 hover:bg-[#FEF2F2] dark:hover:bg-red-950/40 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={async () => {
                          setBusyId(item.id);
                          try {
                            await onApprove(item);
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="nb-btn-primary px-3.5 py-1.5 text-xs inline-flex items-center gap-1 cursor-pointer"
                      >
                        {busyId === item.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        <span>Approve &amp; Apply</span>
                      </button>
                    </div>
                  )}
                </div>

                {Object.keys(item.proposedChanges || {}).length > 0 && (
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 text-[11px] bg-[#FAFAF6] dark:bg-[#2A2B2F] border border-zinc-200 dark:border-[#3A3B40] rounded-lg p-3">
                    {Object.entries(item.proposedChanges).map(([k, v]) => (
                      <div key={k} className="min-w-0">
                        <span className="font-mono-tabular text-zinc-500 dark:text-[#B8B5AC] block">{k}</span>
                        {item.previousValues?.[k] && (
                          <span className="text-zinc-400 line-through block truncate">{item.previousValues[k]}</span>
                        )}
                        <span className="text-zinc-900 dark:text-[#F5F2E9] font-medium break-words">{v}</span>
                      </div>
                    ))}
                  </div>
                )}

                {item.sourceUrls && item.sourceUrls.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="text-zinc-400">Sources:</span>
                    {item.sourceUrls.slice(0, 4).map((u) => (
                      <SafeLink key={u} href={u} className="text-[11px]" />
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* AI Activity & API Usage Logs */}
      <section className="nb-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-zinc-700 dark:text-zinc-300" />
            <StickyHeading color="green">AI Activity &amp; API Usage History</StickyHeading>
          </div>
          <div className="text-xs font-mono-tabular text-zinc-500 dark:text-[#B8B5AC]">
            {usageLogs.length} runs logged · ~{totalTokens.toLocaleString()} est. tokens
          </div>
        </div>

        {usageLogs.length === 0 ? (
          <p className="text-xs text-zinc-500 dark:text-[#B8B5AC]">No AI operations logged yet. Run any AI tool to track history and usage here.</p>
        ) : (
          <div className="overflow-x-auto border border-zinc-200 dark:border-[#3A3B40] rounded-lg">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#FAFAF6] dark:bg-[#2A2B2F] border-b border-zinc-200 dark:border-[#3A3B40] text-zinc-500 dark:text-[#B8B5AC]">
                  <th className="py-2.5 px-3 font-medium">Feature</th>
                  <th className="py-2.5 px-3 font-medium">Provider / Model</th>
                  <th className="py-2.5 px-3 font-medium">Summary</th>
                  <th className="py-2.5 px-3 font-medium">Results</th>
                  <th className="py-2.5 px-3 font-medium">Tokens / Latency</th>
                  <th className="py-2.5 px-3 font-medium">Actor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-[#34353A]">
                {usageLogs.slice(0, 40).map((log) => (
                  <tr key={log.id} className="hover:bg-[#FAFAF6]/70 dark:hover:bg-[#2A2B2F]/80">
                    <td className="py-2.5 px-3 font-semibold text-zinc-900 dark:text-[#F5F2E9] whitespace-nowrap">{log.feature}</td>
                    <td className="py-2.5 px-3 font-mono-tabular text-zinc-600 dark:text-[#B8B5AC] whitespace-nowrap">
                      {log.provider} · {log.model}
                    </td>
                    <td className="py-2.5 px-3 text-zinc-700 dark:text-zinc-300 max-w-[260px] truncate">{log.summary}</td>
                    <td className="py-2.5 px-3 font-mono-tabular text-zinc-700 dark:text-zinc-300">{log.resultsCount}</td>
                    <td className="py-2.5 px-3 font-mono-tabular text-zinc-500 dark:text-[#B8B5AC] whitespace-nowrap">
                      {log.estimatedTokens.toLocaleString()} tok · {(log.latencyMs / 1000).toFixed(1)}s
                    </td>
                    <td className="py-2.5 px-3 text-zinc-500 dark:text-[#B8B5AC] whitespace-nowrap">{log.actorEmail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
