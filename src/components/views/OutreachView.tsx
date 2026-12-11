import React, { useEffect, useMemo, useState } from 'react';
import { Download, MessageSquarePlus, Search, Sparkles, Trash2 } from 'lucide-react';
import {
  INTERACTION_TYPES,
  type Company,
  type Contact,
  type OutreachActivity,
} from '../../types/crm';
import { exportOutreach } from '../../lib/excelService';
import { formatDateTime, formatShortDate, isOverdueDate } from '../../lib/validators';
import { ConfirmDialog, EmptyState, Modal, StatusTag, StickyHeading } from '../ui/NotebookPrimitives';

export function OutreachView({
  companies,
  contacts,
  activities,
  outreachStages,
  prefillCompany,
  onClearPrefill,
  onLogOutreach,
  onDeleteOutreach,
  onQuickUpdateCompanyStage,
  onOpenCompany,
  onOpenAiOutreach,
}: {
  companies: Company[];
  contacts: Contact[];
  activities: OutreachActivity[];
  outreachStages: string[];
  prefillCompany?: Company | null;
  onClearPrefill?: () => void;
  onLogOutreach: (
    data: Partial<OutreachActivity>,
    linkedCompany?: Company,
    nextOutreachStatus?: string,
  ) => Promise<void>;
  onDeleteOutreach: (activity: OutreachActivity) => Promise<void>;
  onQuickUpdateCompanyStage: (company: Company, outreachStatus: string) => Promise<void>;
  onOpenCompany: (company: Company) => void;
  onOpenAiOutreach?: (companyId?: string) => void;
}) {
  const [subTab, setSubTab] = useState<'pipeline' | 'history'>('pipeline');
  const [selectedStage, setSelectedStage] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<OutreachActivity | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState<{
    companyId: string;
    contactId: string;
    contactName: string;
    interactionType: string;
    dateTime: string;
    subject: string;
    messageSummary: string;
    responseReceived: boolean;
    outcome: string;
    nextAction: string;
    followUpDate: string;
    internalNotes: string;
    nextOutreachStatus: string;
  }>({
    companyId: '',
    contactId: '',
    contactName: '',
    interactionType: 'Email',
    dateTime: new Date().toISOString().slice(0, 16),
    subject: '',
    messageSummary: '',
    responseReceived: false,
    outcome: 'Awaiting Reply',
    nextAction: '',
    followUpDate: '',
    internalNotes: '',
    nextOutreachStatus: '',
  });

  useEffect(() => {
    if (prefillCompany) {
      const firstContact = contacts.find((c) => c.companyId === prefillCompany.id);
      setForm({
        companyId: prefillCompany.id,
        contactId: firstContact?.id || '',
        contactName: firstContact?.fullName || prefillCompany.publicFounderLeader || '',
        interactionType: 'Email',
        dateTime: new Date().toISOString().slice(0, 16),
        subject: '',
        messageSummary: '',
        responseReceived: false,
        outcome: 'Awaiting Reply',
        nextAction: '',
        followUpDate: '',
        internalNotes: '',
        nextOutreachStatus: '',
      });
      setModalOpen(true);
      onClearPrefill?.();
    }
  }, [prefillCompany, contacts, onClearPrefill]);

  const stageSummary = useMemo(() => {
    return outreachStages.map((stage) => ({
      stage,
      count: companies.filter((c) => (c.outreachStatus || 'Not Contacted') === stage).length,
    }));
  }, [companies, outreachStages]);

  const filteredCompanies = useMemo(() => {
    const q = search.trim().toLowerCase();
    return companies.filter((c) => {
      if (selectedStage !== 'ALL' && (c.outreachStatus || 'Not Contacted') !== selectedStage) return false;
      if (q) {
        const hay = [c.name, c.publicFounderLeader, c.publicGeneralEmail, c.nextAction, c.outreachStatus]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [companies, selectedStage, search]);

  const filteredActivities = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activities.filter((a) => {
      if (typeFilter && a.interactionType !== typeFilter) return false;
      if (q) {
        const hay = [a.companyName, a.contactName, a.subject, a.messageSummary, a.outcome, a.nextAction]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activities, typeFilter, search]);

  const companyContacts = useMemo(
    () => contacts.filter((c) => c.companyId === form.companyId),
    [contacts, form.companyId],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const company = companies.find((c) => c.id === form.companyId);
    if (!company) return;
    setSaving(true);
    try {
      await onLogOutreach(
        {
          companyId: company.id,
          companyName: company.name,
          contactId: form.contactId,
          contactName: form.contactName,
          interactionType: form.interactionType,
          dateTime: form.dateTime,
          subject: form.subject,
          messageSummary: form.messageSummary,
          responseReceived: form.responseReceived,
          outcome: form.outcome,
          nextAction: form.nextAction,
          followUpDate: form.followUpDate,
          internalNotes: form.internalNotes,
        },
        company,
        form.nextOutreachStatus || undefined,
      );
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
            Outreach Tracking &amp; Interaction Log · {activities.length.toLocaleString()} Interactions
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-[#F5F2E9]">Outreach</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-lg border border-zinc-200 dark:border-[#3A3B40] bg-white dark:bg-[#202124] p-0.5 shadow-2xs">
            <button
              type="button"
              onClick={() => setSubTab('pipeline')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                subTab === 'pipeline'
                  ? 'bg-[#FEF3B3] dark:bg-[#FFE45C]/20 text-zinc-950 dark:text-[#F5F2E9] font-semibold'
                  : 'text-zinc-600 dark:text-[#B8B5AC] hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-[#2A2B2F]'
              }`}
            >
              Outreach Pipeline
            </button>
            <button
              type="button"
              onClick={() => setSubTab('history')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors tabular-nums cursor-pointer ${
                subTab === 'history'
                  ? 'bg-[#FEF3B3] dark:bg-[#FFE45C]/20 text-zinc-950 dark:text-[#F5F2E9] font-semibold'
                  : 'text-zinc-600 dark:text-[#B8B5AC] hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-[#2A2B2F]'
              }`}
            >
              Interaction History ({activities.length})
            </button>
          </div>

          {onOpenAiOutreach && (
            <button
              type="button"
              onClick={() => onOpenAiOutreach()}
              className="nb-btn px-3.5 py-2 bg-white dark:bg-[#202124] text-xs text-zinc-900 dark:text-[#F5F2E9] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>AI Outreach Draft</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => exportOutreach(activities, 'xlsx')}
            className="nb-btn px-3.5 py-2 bg-white dark:bg-[#202124] text-xs text-zinc-700 dark:text-zinc-300 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-zinc-500 dark:text-[#B8B5AC]" />
            <span>Export Log</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setForm({
                companyId: companies[0]?.id || '',
                contactId: '',
                contactName: companies[0]?.publicFounderLeader || '',
                interactionType: 'Email',
                dateTime: new Date().toISOString().slice(0, 16),
                subject: '',
                messageSummary: '',
                responseReceived: false,
                outcome: 'Awaiting Reply',
                nextAction: '',
                followUpDate: '',
                internalNotes: '',
                nextOutreachStatus: '',
              });
              setModalOpen(true);
            }}
            disabled={companies.length === 0}
            className="nb-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <span>Log Interaction</span>
          </button>
        </div>
      </div>

      {subTab === 'pipeline' ? (
        <div className="space-y-5">
          {/* Interactive Stage Strip */}
          <div className="nb-card p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StickyHeading color="yellow">Outreach Stages</StickyHeading>
              <span className="text-xs text-zinc-500 dark:text-[#B8B5AC]">
                Click a stage to filter · Customize stages in Settings
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedStage('ALL')}
                className={`px-3 py-1.5 text-xs rounded-lg border transition-colors tabular-nums cursor-pointer ${
                  selectedStage === 'ALL'
                    ? 'bg-[#FEF3B3] dark:bg-[#FFE45C]/20 border-[#18181B] dark:border-[#FFE45C]/80 text-zinc-950 dark:text-[#F5F2E9] font-semibold shadow-[0_1px_0_#18181B]'
                    : 'bg-white dark:bg-[#202124] border-zinc-200 dark:border-[#3A3B40] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-[#2A2B2F]'
                }`}
              >
                All ({companies.length})
              </button>
              {stageSummary.map((s) => (
                <button
                  key={s.stage}
                  type="button"
                  onClick={() => setSelectedStage(s.stage)}
                  className={`px-3 py-1.5 text-xs rounded-lg border transition-colors tabular-nums cursor-pointer ${
                    selectedStage === s.stage
                      ? 'bg-[#EFF6FF] dark:bg-blue-500/15 border-[#93C5FD] dark:border-blue-500/40 text-[#1D4ED8] dark:text-blue-400 font-semibold'
                      : s.count > 0
                        ? 'bg-white dark:bg-[#202124] border-zinc-200 dark:border-[#3A3B40] text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-[#2A2B2F]'
                        : 'bg-[#FAFAF6] dark:bg-[#2A2B2F] border-zinc-200/70 dark:border-[#3A3B40]/70 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300'
                  }`}
                >
                  {s.stage} <span className="ml-1 opacity-75">({s.count})</span>
                </button>
              ))}
            </div>
          </div>

          <div className="relative max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter companies in outreach pipeline..."
              className="nb-input w-full pl-9 pr-3 py-2 text-xs"
            />
          </div>

          {filteredCompanies.length === 0 ? (
            <EmptyState
              title="No companies in this stage"
              description="Select another outreach stage or log a new outreach interaction to advance a prospect."
            />
          ) : (
            <div className="nb-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#FAFAF6] dark:bg-[#2A2B2F] border-b border-zinc-200 dark:border-[#3A3B40] font-medium text-zinc-500 dark:text-[#B8B5AC]">
                      <th className="py-3 px-4 font-medium">Company</th>
                      <th className="py-3 px-4 font-medium">Outreach Stage</th>
                      <th className="py-3 px-4 font-medium">Suggested Route</th>
                      <th className="py-3 px-4 font-medium">Last Contacted</th>
                      <th className="py-3 px-4 font-medium">Next Follow-up</th>
                      <th className="py-3 px-4 font-medium">Next Action</th>
                      <th className="py-3 px-4 font-medium text-right">Quick Log</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-[#34353A]">
                    {filteredCompanies.map((c) => {
                      const overdue = isOverdueDate(c.nextFollowUpDate);
                      return (
                        <tr
                          key={c.id}
                          className={
                            overdue
                              ? 'bg-[#FEF2F2]/60 dark:bg-red-500/12 hover:bg-[#FEF2F2] dark:hover:bg-red-950/40'
                              : 'hover:bg-[#FAFAF6]/80 dark:hover:bg-[#2A2B2F] transition-colors'
                          }
                        >
                          <td className="py-3 px-4 font-semibold text-sm text-zinc-900 dark:text-[#F5F2E9] whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => onOpenCompany(c)}
                              className="hover:text-[#1D4ED8] dark:hover:text-blue-300 hover:underline underline-offset-2 text-left cursor-pointer"
                            >
                              {c.name}
                            </button>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <select
                              value={c.outreachStatus || 'Not Contacted'}
                              onChange={(e) => onQuickUpdateCompanyStage(c, e.target.value)}
                              className="rounded-md border border-zinc-200 dark:border-[#3A3B40] bg-white dark:bg-[#202124] px-2.5 py-1 text-xs text-zinc-800 dark:text-zinc-200 hover:border-zinc-300 dark:hover:border-zinc-600 focus:outline-none focus:ring-2 focus:ring-[#FFE45C] cursor-pointer"
                            >
                              {outreachStages.map((s) => (
                                <option key={s} value={s}>{s}</option>
                              ))}
                            </select>
                          </td>
                          <td className="py-3 px-4 text-zinc-600 dark:text-[#B8B5AC] max-w-[200px] truncate">{c.suggestedOutreachRoute || '—'}</td>
                          <td className="py-3 px-4 font-mono-tabular text-zinc-500 dark:text-[#B8B5AC] whitespace-nowrap">
                            {formatShortDate(c.lastContactedDate)}
                          </td>
                          <td className="py-3 px-4 font-mono-tabular whitespace-nowrap">
                            {overdue ? (
                              <StatusTag tone="danger">{formatShortDate(c.nextFollowUpDate)}</StatusTag>
                            ) : (
                              <span className="text-zinc-600 dark:text-[#B8B5AC]">{formatShortDate(c.nextFollowUpDate)}</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-zinc-700 dark:text-zinc-300 max-w-[220px] truncate">{c.nextAction || '—'}</td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                const firstCnt = contacts.find((cnt) => cnt.companyId === c.id);
                                setForm({
                                  companyId: c.id,
                                  contactId: firstCnt?.id || '',
                                  contactName: firstCnt?.fullName || c.publicFounderLeader || '',
                                  interactionType: 'Email',
                                  dateTime: new Date().toISOString().slice(0, 16),
                                  subject: '',
                                  messageSummary: '',
                                  responseReceived: false,
                                  outcome: 'Awaiting Reply',
                                  nextAction: c.nextAction || '',
                                  followUpDate: '',
                                  internalNotes: '',
                                  nextOutreachStatus: '',
                                });
                                setModalOpen(true);
                              }}
                              className="nb-btn px-2.5 py-1 bg-[#FEF3B3] dark:bg-[#FFE45C]/20 border-[#E5C940] dark:border-[#FFE45C]/40 text-zinc-950 dark:text-[#F5F2E9] text-xs font-semibold hover:bg-[#FFE45C] cursor-pointer"
                            >
                              + Log Touchpoint
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="nb-card p-4 grid sm:grid-cols-2 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search interactions by company, subject, outcome, notes..."
                className="nb-input w-full pl-9 pr-3 py-2 text-xs"
              />
            </div>
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="nb-input px-3 py-2 text-xs">
              <option value="">All Interaction Channels</option>
              {INTERACTION_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>

          {filteredActivities.length === 0 ? (
            <EmptyState
              title="No interactions logged yet"
              description="Record every email, call, LinkedIn note, and meeting chronologically without overwriting previous history."
              actionLabel={companies.length > 0 ? 'Log First Interaction' : undefined}
              onAction={companies.length > 0 ? () => setModalOpen(true) : undefined}
            />
          ) : (
            <div className="space-y-3">
              {filteredActivities.map((act) => {
                const cmp = companies.find((c) => c.id === act.companyId);
                return (
                  <div key={act.id} className="nb-card p-5 space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                          <StatusTag tone="info">{act.interactionType}</StatusTag>
                          {cmp ? (
                            <button
                              type="button"
                              onClick={() => onOpenCompany(cmp)}
                              className="font-semibold text-zinc-950 dark:text-[#F5F2E9] hover:text-[#1D4ED8] dark:hover:text-blue-300 hover:underline underline-offset-2 cursor-pointer"
                            >
                              {act.companyName}
                            </button>
                          ) : (
                            <span className="font-semibold text-zinc-950 dark:text-[#F5F2E9]">{act.companyName}</span>
                          )}
                          {act.contactName && (
                            <span className="text-xs text-zinc-500 dark:text-[#B8B5AC]">· {act.contactName}</span>
                          )}
                          {act.responseReceived && <StatusTag tone="success">Response Received</StatusTag>}
                        </div>
                        {act.subject && (
                          <div className="text-sm font-medium text-zinc-900 dark:text-[#F5F2E9] mt-1.5">{act.subject}</div>
                        )}
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="font-mono-tabular text-xs text-zinc-500 dark:text-[#B8B5AC]">
                          {formatDateTime(act.dateTime)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(act)}
                          aria-label="Delete interaction"
                          className="p-1.5 rounded-lg border border-zinc-200 dark:border-[#3A3B40] bg-white dark:bg-[#202124] text-zinc-500 dark:text-[#B8B5AC] hover:text-[#B91C1C] dark:hover:text-red-300 hover:bg-[#FEF2F2] dark:hover:bg-red-950/40 hover:border-[#FECACA] dark:hover:border-red-500/40 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {act.messageSummary && (
                      <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">{act.messageSummary}</p>
                    )}

                    <div className="pt-2.5 border-t border-zinc-100 dark:border-[#3A3B40]/80 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-[#B8B5AC]">
                      <span>
                        Outcome: <strong className="font-medium text-zinc-900 dark:text-[#F5F2E9]">{act.outcome || '—'}</strong>
                      </span>
                      <span className="font-mono-tabular">
                        Next: <strong className="font-medium text-zinc-900 dark:text-[#F5F2E9]">{act.nextAction || '—'}</strong>
                        {act.followUpDate ? ` · Follow-up ${formatShortDate(act.followUpDate)}` : ''}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Log Outreach Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Log Outreach Interaction" accentColor="yellow">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] rounded-xl p-5 grid sm:grid-cols-2 gap-3.5">
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Company *</span>
              <select
                required
                value={form.companyId}
                onChange={(e) => {
                  const cmp = companies.find((c) => c.id === e.target.value);
                  setForm((f) => ({
                    ...f,
                    companyId: e.target.value,
                    contactId: '',
                    contactName: cmp?.publicFounderLeader || '',
                  }));
                }}
                className="nb-input w-full px-3 py-2 text-sm"
              >
                <option value="">Select company...</option>
                {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Contact Person</span>
              {companyContacts.length > 0 ? (
                <select
                  value={form.contactId}
                  onChange={(e) => {
                    const cnt = companyContacts.find((c) => c.id === e.target.value);
                    setForm((f) => ({
                      ...f,
                      contactId: e.target.value,
                      contactName: cnt?.fullName || '',
                    }));
                  }}
                  className="nb-input w-full px-3 py-2 text-sm"
                >
                  <option value="">General / Manual Name</option>
                  {companyContacts.map((c) => <option key={c.id} value={c.id}>{c.fullName} ({c.contactType})</option>)}
                </select>
              ) : (
                <input
                  type="text"
                  value={form.contactName}
                  onChange={(e) => setForm((f) => ({ ...f, contactName: e.target.value }))}
                  placeholder="Founder / HR / Contact name"
                  className="nb-input w-full px-3 py-2 text-sm"
                />
              )}
            </label>

            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Interaction Type</span>
              <select
                value={form.interactionType}
                onChange={(e) => setForm((f) => ({ ...f, interactionType: e.target.value }))}
                className="nb-input w-full px-3 py-2 text-sm"
              >
                {INTERACTION_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Date &amp; Time</span>
              <input
                type="datetime-local"
                value={form.dateTime}
                onChange={(e) => setForm((f) => ({ ...f, dateTime: e.target.value }))}
                className="nb-input w-full px-3 py-2 text-sm font-mono-tabular"
              />
            </label>

            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Subject</span>
              <input
                type="text"
                value={form.subject}
                onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
                placeholder="e.g. IGS Interactive Showreel & Unity Co-Dev Intro"
                className="nb-input w-full px-3 py-2 text-sm"
              />
            </label>

            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Message Summary</span>
              <textarea
                rows={3}
                value={form.messageSummary}
                onChange={(e) => setForm((f) => ({ ...f, messageSummary: e.target.value }))}
                className="nb-input w-full px-3 py-2 text-sm"
              />
            </label>

            <label className="flex items-center gap-2.5 sm:col-span-2 bg-[#FAFAF6] dark:bg-[#2A2B2F] border border-zinc-200 dark:border-[#3A3B40] rounded-lg px-3.5 py-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={form.responseReceived}
                onChange={(e) => setForm((f) => ({ ...f, responseReceived: e.target.checked }))}
                className="rounded border-zinc-300 dark:border-[#55545A] accent-zinc-900"
              />
              <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200">Response received from company / contact</span>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Outcome</span>
              <input
                type="text"
                value={form.outcome}
                onChange={(e) => setForm((f) => ({ ...f, outcome: e.target.value }))}
                placeholder="Awaiting Reply / Interested / Meeting Set"
                className="nb-input w-full px-3 py-2 text-sm"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Update Company Outreach Stage</span>
              <select
                value={form.nextOutreachStatus}
                onChange={(e) => setForm((f) => ({ ...f, nextOutreachStatus: e.target.value }))}
                className="nb-input w-full px-3 py-2 text-sm"
              >
                <option value="">Auto-detect based on channel/reply</option>
                {outreachStages.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Next Action</span>
              <input
                type="text"
                value={form.nextAction}
                onChange={(e) => setForm((f) => ({ ...f, nextAction: e.target.value }))}
                placeholder="Send portfolio deck / follow up"
                className="nb-input w-full px-3 py-2 text-sm"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Next Follow-up Date</span>
              <input
                type="date"
                value={form.followUpDate}
                onChange={(e) => setForm((f) => ({ ...f, followUpDate: e.target.value }))}
                className="nb-input w-full px-3 py-2 text-sm font-mono-tabular"
              />
            </label>

            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Internal Notes</span>
              <textarea
                rows={2}
                value={form.internalNotes}
                onChange={(e) => setForm((f) => ({ ...f, internalNotes: e.target.value }))}
                className="nb-input w-full px-3 py-2 text-sm"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2.5 pt-1">
            <button type="button" onClick={() => setModalOpen(false)} className="nb-btn px-4 py-2 bg-white dark:bg-[#202124] text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="nb-btn-primary px-4 py-2 text-xs cursor-pointer">
              {saving ? 'Logging...' : 'Save Interaction'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Interaction"
        message={`Delete this ${deleteTarget?.interactionType} interaction with "${deleteTarget?.companyName}"?`}
        onConfirm={() => {
          const target = deleteTarget;
          setDeleteTarget(null);
          if (target) void onDeleteOutreach(target);
        }}
      />
    </div>
  );
}
