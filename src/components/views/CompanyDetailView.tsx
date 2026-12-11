import { useState } from 'react';
import {
  ArrowLeft,
  CalendarPlus,
  Check,
  Copy,
  Edit3,
  ExternalLink,
  Mail,
  MessageSquarePlus,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  BUSINESS_PIPELINE_STAGES,
  PRIORITY_LEVELS,
  type AiHubSubTab,
  type Company,
  type Contact,
  type JobOpportunity,
  type OutreachActivity,
  type TaskItem,
} from '../../types/crm';
import {
  formatDateTime,
  formatShortDate,
  isOverdueDate,
  safeExternalUrl,
} from '../../lib/validators';
import { ConfirmDialog, SafeLink, StatusTag, StickyHeading } from '../ui/NotebookPrimitives';

export function CompanyDetailView({
  company,
  contacts,
  activities,
  jobs,
  tasks,
  outreachStages,
  onBack,
  onEditCompany,
  onQuickUpdateCompany,
  onDeleteCompany,
  onAddContactForCompany,
  onLogOutreachForCompany,
  onScheduleTaskForCompany,
  onOpenAiTool,
}: {
  company: Company;
  contacts: Contact[];
  activities: OutreachActivity[];
  jobs: JobOpportunity[];
  tasks: TaskItem[];
  outreachStages: string[];
  onBack: () => void;
  onEditCompany: (company: Company) => void;
  onQuickUpdateCompany: (company: Company, patch: Partial<Company>) => Promise<void>;
  onDeleteCompany: (company: Company) => Promise<void>;
  onAddContactForCompany: (company: Company) => void;
  onLogOutreachForCompany: (company: Company) => void;
  onScheduleTaskForCompany: (company: Company) => void;
  onOpenAiTool?: (subTab: AiHubSubTab, companyId: string) => void;
}) {
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const primaryEmail = company.publicGeneralEmail || company.publicCareersHrEmail || contacts[0]?.email || '';
  const safeWebsite = safeExternalUrl(company.officialWebsite);
  const safeLinkedin = safeExternalUrl(company.linkedinCompanySearch);
  const followUpOverdue = isOverdueDate(company.nextFollowUpDate);

  const handleCopyEmail = async () => {
    if (!primaryEmail) return;
    try {
      await navigator.clipboard.writeText(primaryEmail);
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 1800);
    } catch {
      // clipboard blocked
    }
  };

  const extraEntries = Object.entries(company.extraFields || {});

  return (
    <div className="space-y-6">
      {/* Breadcrumb + Quick Actions Bar */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-zinc-200 dark:border-[#3A3B40]">
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={onBack}
            className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC] hover:text-zinc-950 dark:hover:text-zinc-50 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Companies</span>
          </button>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-[#F5F2E9]">{company.name}</h1>
            <StatusTag
              tone={company.igsPriority === 'High' ? 'accent' : company.igsPriority === 'Medium' ? 'info' : 'neutral'}
            >
              {company.igsPriority} Priority
            </StatusTag>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm text-zinc-500 dark:text-[#B8B5AC]">
            {company.businessCategory && <span className="font-medium text-zinc-700 dark:text-zinc-300">{company.businessCategory}</span>}
            {company.businessCategory && (company.cityBase || company.country || company.region) && <span>·</span>}
            <span>{[company.cityBase, company.country, company.region].filter(Boolean).join(', ')}</span>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {safeWebsite && (
            <a
              href={safeWebsite}
              target="_blank"
              rel="noopener noreferrer"
              className="nb-btn px-3 py-2 bg-white dark:bg-[#202124] text-xs text-zinc-700 dark:text-zinc-300 inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5 text-zinc-500 dark:text-[#B8B5AC]" />
              <span>Website</span>
            </a>
          )}
          {safeLinkedin && (
            <a
              href={safeLinkedin}
              target="_blank"
              rel="noopener noreferrer"
              className="nb-btn px-3 py-2 bg-white dark:bg-[#202124] text-xs text-zinc-700 dark:text-zinc-300 inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5 text-zinc-500 dark:text-[#B8B5AC]" />
              <span>LinkedIn</span>
            </a>
          )}
          {primaryEmail && (
            <>
              <a
                href={`mailto:${encodeURIComponent(primaryEmail)}`}
                className="nb-btn px-3 py-2 bg-white dark:bg-[#202124] text-xs text-zinc-700 dark:text-zinc-300 inline-flex items-center gap-1.5"
              >
                <Mail className="w-3.5 h-3.5 text-zinc-500 dark:text-[#B8B5AC]" />
                <span>Email</span>
              </a>
              <button
                type="button"
                onClick={handleCopyEmail}
                className="nb-btn px-3 py-2 bg-white dark:bg-[#202124] text-xs text-zinc-700 dark:text-zinc-300 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedEmail ? <Check className="w-3.5 h-3.5 text-[#15803D] dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-zinc-500 dark:text-[#B8B5AC]" />}
                <span>{copiedEmail ? 'Copied' : 'Copy Email'}</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => onAddContactForCompany(company)}
            className="nb-btn px-3 py-2 bg-white dark:bg-[#202124] text-xs text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-blue-400" />
            <span>Add Contact</span>
          </button>
          <button
            type="button"
            onClick={() => onScheduleTaskForCompany(company)}
            className="nb-btn px-3 py-2 bg-white dark:bg-[#202124] text-xs text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <CalendarPlus className="w-3.5 h-3.5 text-[#15803D] dark:text-emerald-400" />
            <span>Schedule Follow-up</span>
          </button>
          <button
            type="button"
            onClick={() => onLogOutreachForCompany(company)}
            className="nb-btn-primary px-3.5 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <span>Log Interaction</span>
          </button>
          <button
            type="button"
            onClick={() => onEditCompany(company)}
            className="nb-btn px-3 py-2 bg-white dark:bg-[#202124] text-xs text-zinc-700 dark:text-zinc-300 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5 text-zinc-500 dark:text-[#B8B5AC]" />
            <span>Edit</span>
          </button>
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="nb-btn px-3 py-2 bg-white dark:bg-[#202124] text-xs text-[#B91C1C] dark:text-red-400 hover:bg-[#FEF2F2] dark:hover:bg-red-950/40 hover:border-[#FECACA] dark:hover:border-red-500/40 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete</span>
          </button>
        </div>
      </div>

      {/* Contextual AI Quick Actions Strip */}
      {onOpenAiTool && (
        <div className="bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-2xs">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
            <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>AI Tools for {company.name}:</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { tab: 'research' as AiHubSubTab, label: 'AI Research & Contacts' },
                { tab: 'similar' as AiHubSubTab, label: 'Find Similar Studios' },
                { tab: 'updater' as AiHubSubTab, label: 'Verify Links & Emails' },
                { tab: 'outreach' as AiHubSubTab, label: 'Draft AI Outreach' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.tab}
                type="button"
                onClick={() => onOpenAiTool(btn.tab, company.id)}
                className="px-2.5 py-1.5 rounded-lg bg-[#FAFAF6] dark:bg-[#2A2B2F] border border-zinc-200 dark:border-[#3A3B40] hover:bg-[#FEF3B3] dark:hover:bg-[#FFE45C]/25 hover:border-zinc-400 dark:hover:border-zinc-500 text-xs font-medium text-zinc-800 dark:text-zinc-200 transition-colors cursor-pointer"
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Main Two-Column Profile Layout */}
      <div className="grid lg:grid-cols-3 gap-6">
        {/* Left 2 Columns */}
        <div className="lg:col-span-2 space-y-6">
          {/* Company Overview */}
          <section className="nb-card p-6 space-y-5">
            <StickyHeading color="yellow">Company Overview</StickyHeading>
            <div className="grid sm:grid-cols-2 gap-5 text-sm">
              <div>
                <div className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC]">Location</div>
                <div className="font-medium text-zinc-900 dark:text-[#F5F2E9] mt-1">
                  {[company.cityBase, company.country, company.region].filter(Boolean).join(' / ') || '—'}
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC]">Business Category</div>
                <div className="font-medium text-zinc-900 dark:text-[#F5F2E9] mt-1">{company.businessCategory || '—'}</div>
              </div>
              <div className="sm:col-span-2">
                <div className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC]">Services &amp; Market</div>
                <div className="text-zinc-800 dark:text-zinc-200 mt-1 leading-relaxed">{company.servicesMarket || '—'}</div>
              </div>
              <div className="sm:col-span-2">
                <div className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC]">Technology &amp; Skills</div>
                <div className="mt-1 font-mono-tabular text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                  {company.technologySkills || '—'}
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC]">Official Website</div>
                <div className="mt-1 text-xs">
                  <SafeLink href={company.officialWebsite} />
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC]">Tags</div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {company.tags && company.tags.length > 0 ? (
                    company.tags.map((tag) => (
                      <StatusTag key={tag} tone="neutral">
                        {tag}
                      </StatusTag>
                    ))
                  ) : (
                    <span className="text-xs text-zinc-400">—</span>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Contact Information + Linked Contacts */}
          <section className="nb-card p-6 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <StickyHeading color="blue">Contact Information</StickyHeading>
              <button
                type="button"
                onClick={() => onAddContactForCompany(company)}
                className="text-xs font-medium text-[#1D4ED8] dark:text-blue-400 hover:underline underline-offset-2 cursor-pointer"
              >
                + Add Contact Person
              </button>
            </div>
            <div className="grid sm:grid-cols-2 gap-5 text-sm">
              <div>
                <div className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC]">Public General Email</div>
                <div className="font-mono-tabular text-xs text-zinc-800 dark:text-zinc-200 mt-1">{company.publicGeneralEmail || '—'}</div>
              </div>
              <div>
                <div className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC]">Public Careers / HR Email</div>
                <div className="font-mono-tabular text-xs text-zinc-800 dark:text-zinc-200 mt-1">{company.publicCareersHrEmail || '—'}</div>
              </div>
              <div>
                <div className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC]">Public Phone</div>
                <div className="font-mono-tabular text-xs text-zinc-800 dark:text-zinc-200 mt-1">{company.publicPhone || '—'}</div>
              </div>
              <div>
                <div className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC]">Public Founder / Leader</div>
                <div className="text-zinc-900 dark:text-[#F5F2E9] mt-1">
                  {company.publicFounderLeader || '—'}
                  {company.publicRole ? ` · ${company.publicRole}` : ''}
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC]">Contact / Enquiry Page</div>
                <div className="mt-1 text-xs">
                  <SafeLink href={company.contactEnquiryPage} />
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC]">Public Direct Contact</div>
                <div className="mt-1 text-xs text-zinc-800 dark:text-zinc-200">{company.publicDirectContact || '—'}</div>
              </div>
            </div>

            <div className="pt-4 border-t border-zinc-100 dark:border-[#3A3B40]/80">
              <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-3 tabular-nums">
                Linked Contacts ({contacts.length})
              </div>
              {contacts.length === 0 ? (
                <p className="text-xs text-zinc-500 dark:text-[#B8B5AC] bg-[#FAFAF6] dark:bg-[#2A2B2F] rounded-lg p-3.5 border border-zinc-200/70 dark:border-[#3A3B40]/70">
                  No individual contacts added yet. Store only verified or user-provided emails.
                </p>
              ) : (
                <div className="divide-y divide-zinc-100 dark:divide-[#34353A] border border-zinc-200 dark:border-[#3A3B40] rounded-lg bg-[#FAFAF6]/50 dark:bg-[#2A2B2F]/50 overflow-hidden">
                  {contacts.map((cnt) => (
                    <div key={cnt.id} className="p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs bg-white dark:bg-[#202124]">
                      <div>
                        <div className="font-semibold text-zinc-900 dark:text-[#F5F2E9] text-sm">
                          {cnt.fullName}{' '}
                          {cnt.designation && (
                            <span className="font-normal text-zinc-500 dark:text-[#B8B5AC] text-xs">· {cnt.designation}</span>
                          )}
                        </div>
                        <div className="font-mono-tabular text-zinc-500 dark:text-[#B8B5AC] mt-0.5">
                          {[cnt.contactType, cnt.email, cnt.phone].filter(Boolean).join(' · ') || 'No direct details'}
                        </div>
                      </div>
                      <StatusTag tone="neutral">{cnt.relationshipStatus}</StatusTag>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Research & Verification */}
          <section className="nb-card p-6 space-y-5">
            <StickyHeading color="green">Research &amp; Verification</StickyHeading>
            <div className="grid sm:grid-cols-2 gap-5 text-sm">
              <div>
                <div className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC]">Remote-from-India Status</div>
                <div className="mt-1 font-medium text-zinc-900 dark:text-[#F5F2E9]">{company.remoteFromIndiaStatus || '—'}</div>
              </div>
              <div>
                <div className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC]">Contact Data Quality</div>
                <div className="mt-1">
                  {company.contactDataQuality ? (
                    <StatusTag tone="info">{company.contactDataQuality}</StatusTag>
                  ) : (
                    <span className="text-xs text-zinc-400">—</span>
                  )}
                </div>
              </div>
              <div className="sm:col-span-2">
                <div className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC]">Hiring Evidence / Role</div>
                <div className="mt-1 text-zinc-800 dark:text-zinc-200 leading-relaxed">{company.hiringEvidenceRole || '—'}</div>
              </div>
              <div className="sm:col-span-2">
                <div className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC]">Source / Verification URL</div>
                <div className="mt-1 text-xs">
                  <SafeLink href={company.sourceVerificationUrl} />
                </div>
              </div>
              {(company.lastVerifiedDate || (company.aiSourceUrls && company.aiSourceUrls.length > 0)) && (
                <div className="sm:col-span-2 bg-[#FAFAF6] dark:bg-[#2A2B2F] border border-zinc-200 dark:border-[#3A3B40] rounded-lg p-3.5 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-zinc-700 dark:text-zinc-300">AI Verification Trail</span>
                    {company.lastVerifiedDate && (
                      <span className="font-mono-tabular text-zinc-500 dark:text-[#B8B5AC]">
                        Last verified: {formatShortDate(company.lastVerifiedDate)}
                      </span>
                    )}
                  </div>
                  {company.aiSourceUrls && company.aiSourceUrls.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {company.aiSourceUrls.map((u) => (
                        <SafeLink key={u} href={u} className="text-[11px]" />
                      ))}
                    </div>
                  )}
                </div>
              )}
              <div className="sm:col-span-2">
                <div className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC] mb-1.5">Internal Research Notes</div>
                <div className="p-4 bg-[#FAFAF6] dark:bg-[#2A2B2F] border border-zinc-200 dark:border-[#3A3B40] rounded-lg text-sm text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap leading-relaxed">
                  {company.notes || 'No research notes recorded yet.'}
                </div>
              </div>
              {extraEntries.length > 0 && (
                <div className="sm:col-span-2">
                  <div className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC] mb-1.5">
                    Preserved Imported Columns
                  </div>
                  <div className="grid sm:grid-cols-2 gap-2.5 text-xs bg-[#FAFAF6] dark:bg-[#2A2B2F] border border-zinc-200 dark:border-[#3A3B40] rounded-lg p-3.5">
                    {extraEntries.map(([k, v]) => (
                      <div key={k}>
                        <span className="font-medium text-zinc-500 dark:text-[#B8B5AC]">{k}: </span>
                        <span className="text-zinc-900 dark:text-[#F5F2E9]">{v}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Activity History */}
          <section className="nb-card p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <StickyHeading color="pink">Activity History</StickyHeading>
              <button
                type="button"
                onClick={() => onLogOutreachForCompany(company)}
                className="text-xs font-medium text-[#1D4ED8] dark:text-blue-400 hover:underline underline-offset-2 cursor-pointer"
              >
                + Log Interaction
              </button>
            </div>
            {activities.length === 0 ? (
              <p className="text-xs text-zinc-500 dark:text-[#B8B5AC] py-8 text-center border border-dashed border-zinc-200 dark:border-[#3A3B40] rounded-lg bg-[#FAFAF6]/50 dark:bg-[#2A2B2F]/50">
                No outreach interactions logged for {company.name} yet.
              </p>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-[#34353A]">
                {activities.map((act) => (
                  <div key={act.id} className="py-3.5 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-[#F5F2E9]">
                        <span>{act.interactionType}</span>
                        {act.subject && <span className="font-normal text-zinc-600 dark:text-[#B8B5AC]">— {act.subject}</span>}
                        {act.responseReceived && <StatusTag tone="success">Replied</StatusTag>}
                      </div>
                      <span className="font-mono-tabular text-xs text-zinc-500 dark:text-[#B8B5AC]">
                        {formatDateTime(act.dateTime)}
                      </span>
                    </div>
                    {act.contactName && (
                      <div className="text-xs text-zinc-500 dark:text-[#B8B5AC]">
                        Contact: <span className="text-zinc-700 dark:text-zinc-300 font-medium">{act.contactName}</span> · Outcome: {act.outcome || 'Recorded'}
                      </div>
                    )}
                    {act.messageSummary && (
                      <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">{act.messageSummary}</p>
                    )}
                    {act.nextAction && (
                      <div className="text-xs text-zinc-600 dark:text-[#B8B5AC] font-mono-tabular">
                        Next: {act.nextAction}
                        {act.followUpDate ? ` (Due ${formatShortDate(act.followUpDate)})` : ''}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Sidebar: Business Development Controls + Linked Jobs & Tasks */}
        <div className="space-y-6">
          <section className="nb-card p-6 space-y-4">
            <StickyHeading color="yellow">Business Development</StickyHeading>
            <div className="space-y-3.5 text-sm">
              <label className="block">
                <span className="text-xs font-medium text-zinc-600 dark:text-[#B8B5AC] block mb-1.5">IGS Priority</span>
                <select
                  value={company.igsPriority}
                  onChange={(e) => onQuickUpdateCompany(company, { igsPriority: e.target.value })}
                  className="nb-input w-full px-3 py-2 text-sm font-medium"
                >
                  {PRIORITY_LEVELS.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-zinc-600 dark:text-[#B8B5AC] block mb-1.5">Pipeline Stage</span>
                <select
                  value={company.pipelineStage}
                  onChange={(e) => onQuickUpdateCompany(company, { pipelineStage: e.target.value })}
                  className="nb-input w-full px-3 py-2 text-sm font-medium"
                >
                  {BUSINESS_PIPELINE_STAGES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-zinc-600 dark:text-[#B8B5AC] block mb-1.5">Outreach Status</span>
                <select
                  value={company.outreachStatus}
                  onChange={(e) => onQuickUpdateCompany(company, { outreachStatus: e.target.value })}
                  className="nb-input w-full px-3 py-2 text-sm font-medium"
                >
                  {outreachStages.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>

              <div className="pt-3 border-t border-zinc-100 dark:border-[#3A3B40]/80 space-y-3 text-xs">
                <div>
                  <span className="text-zinc-500 dark:text-[#B8B5AC] font-medium block">Suggested Outreach Route</span>
                  <span className="text-zinc-900 dark:text-[#F5F2E9] mt-0.5 block">{company.suggestedOutreachRoute || '—'}</span>
                </div>
                <div>
                  <span className="text-zinc-500 dark:text-[#B8B5AC] font-medium block">Assigned Owner</span>
                  <span className="text-zinc-900 dark:text-[#F5F2E9] mt-0.5 block">{company.assignedOwner || '—'}</span>
                </div>
                <div>
                  <span className="text-zinc-500 dark:text-[#B8B5AC] font-medium block">Last Contacted</span>
                  <span className="font-mono-tabular text-zinc-900 dark:text-[#F5F2E9] mt-0.5 block">{formatShortDate(company.lastContactedDate)}</span>
                </div>
                <div className={followUpOverdue ? 'p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-lg' : ''}>
                  <span className="text-zinc-500 dark:text-[#B8B5AC] font-medium block">Next Follow-up</span>
                  <div className="mt-1 flex items-center gap-2">
                    <span className={`font-mono-tabular font-semibold ${followUpOverdue ? 'text-[#B91C1C] dark:text-red-400' : 'text-zinc-900 dark:text-[#F5F2E9]'}`}>
                      {formatShortDate(company.nextFollowUpDate)}
                    </span>
                    {followUpOverdue && <StatusTag tone="danger">Overdue</StatusTag>}
                  </div>
                </div>
                <div>
                  <span className="text-zinc-500 dark:text-[#B8B5AC] font-medium block">Next Action</span>
                  <span className="text-zinc-900 dark:text-[#F5F2E9] mt-0.5 block">{company.nextAction || '—'}</span>
                </div>
              </div>
            </div>
          </section>

          {/* Linked Jobs */}
          <section className="nb-card p-6 space-y-3.5">
            <StickyHeading color="green">Linked Job Leads ({jobs.length})</StickyHeading>
            {jobs.length === 0 ? (
              <p className="text-xs text-zinc-500 dark:text-[#B8B5AC]">No job leads linked to this company yet.</p>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-[#34353A]">
                {jobs.map((j) => (
                  <div key={j.id} className="py-2.5 space-y-1">
                    <div className="text-xs font-semibold text-zinc-900 dark:text-[#F5F2E9]">
                      {j.jobTitle || j.hiringEvidenceRole || 'Role Lead'}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <StatusTag tone="neutral">{j.applicationStatus}</StatusTag>
                      <StatusTag tone={j.isVerifiedVacancy ? 'success' : 'accent'}>
                        {j.isVerifiedVacancy ? 'Confirmed Vacancy' : 'Unverified Lead'}
                      </StatusTag>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Linked Tasks */}
          <section className="nb-card p-6 space-y-3.5">
            <StickyHeading color="pink">Open Tasks ({tasks.length})</StickyHeading>
            {tasks.length === 0 ? (
              <p className="text-xs text-zinc-500 dark:text-[#B8B5AC]">No tasks scheduled for this company.</p>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-[#34353A]">
                {tasks.map((t) => (
                  <div key={t.id} className="py-2.5 text-xs space-y-1">
                    <div className="font-semibold text-zinc-900 dark:text-[#F5F2E9]">{t.title}</div>
                    <div className="flex items-center justify-between text-zinc-500 dark:text-[#B8B5AC] font-mono-tabular">
                      <span>{t.status}</span>
                      <span>Due {formatShortDate(t.dueDate)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete Company"
        message={`Remove "${company.name}" permanently from your master company directory? Linked outreach logs and contacts will remain intact unless removed separately.`}
        loading={deleting}
        onConfirm={async () => {
          setDeleting(true);
          try {
            await onDeleteCompany(company);
            setConfirmDelete(false);
            onBack();
          } finally {
            setDeleting(false);
          }
        }}
      />
    </div>
  );
}
