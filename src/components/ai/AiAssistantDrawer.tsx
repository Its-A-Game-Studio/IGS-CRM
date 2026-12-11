import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  Globe,
  Loader2,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  AiEngineStatus,
  AiProviderId,
  AiRunMeta,
  AssistantActionProposal,
  Company,
  Contact,
  JobOpportunity,
  NavTab,
  OutreachActivity,
  TaskItem,
  WorkspaceRole,
} from '../../types/crm';
import { apiAskCrmAssistant } from '../../lib/aiClient';
import { SafeLink, StatusTag } from '../ui/NotebookPrimitives';
import { AiProviderPicker } from './AiProviderPicker';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sourceUrls?: string[];
  proposedActions?: AssistantActionProposal[];
  providerLabel?: string;
  executedKeys?: Record<number, 'done' | 'queued'>;
}

const SUGGESTED_PROMPTS = [
  'Summarize my pipeline health and top 3 follow-ups due right now',
  'Find 3 Unity/XR game studios in Europe open to remote co-dev',
  'Which companies in my CRM still need contact verification?',
  'Find active remote Unity or Unreal developer jobs open to India',
];

export function AiAssistantDrawer({
  open,
  onClose,
  studioName,
  userRole,
  provider,
  onChangeProvider,
  aiStatus,
  companies,
  contacts,
  outreachActivities,
  jobs,
  tasks,
  pendingApprovalsCount,
  onExecuteAction,
  onNavigate,
  onRecordUsage,
}: {
  open: boolean;
  onClose: () => void;
  studioName: string;
  userRole: WorkspaceRole;
  provider: AiProviderId;
  onChangeProvider: (p: AiProviderId) => void;
  aiStatus: AiEngineStatus | null;
  companies: Company[];
  contacts: Contact[];
  outreachActivities: OutreachActivity[];
  jobs: JobOpportunity[];
  tasks: TaskItem[];
  pendingApprovalsCount: number;
  onExecuteAction: (action: AssistantActionProposal, mode: 'apply' | 'queue') => Promise<void>;
  onNavigate: (tab: NavTab) => void;
  onRecordUsage: (feature: string, meta: AiRunMeta, summary: string, resultsCount: number) => void;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Hi! I am your IGS AI CRM Assistant. Ask me to search your CRM, research companies or contacts on the live web, discover Unity/Unreal/XR jobs, generate executive reports, or create tasks and updates.',
    },
  ]);
  const [input, setInput] = useState('');
  const [useWebSearch, setUseWebSearch] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [runningActionKey, setRunningActionKey] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const canAct = userRole === 'Admin' || userRole === 'Manager';

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open]);

  const sendMessage = async (textOverride?: string) => {
    const trimmed = (textOverride ?? input).trim();
    if (!trimmed || sending) return;
    setError('');
    setInput('');

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: trimmed,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setSending(true);

    try {
      const res = await apiAskCrmAssistant({
        message: trimmed,
        history: nextHistory
          .filter((m) => m.id !== 'welcome')
          .slice(-8)
          .map((m) => ({ role: m.role, content: m.content })),
        workspaceSummary: {
          studioName,
          userRole,
          counts: {
            companies: companies.length,
            contacts: contacts.length,
            outreach: outreachActivities.length,
            jobs: jobs.length,
            tasks: tasks.length,
            pendingApprovals: pendingApprovalsCount,
          },
          companies: companies.slice(0, 40).map((c) => ({
            id: c.id,
            name: c.name,
            country: c.country,
            businessCategory: c.businessCategory,
            pipelineStage: c.pipelineStage,
            outreachStatus: c.outreachStatus,
            igsPriority: c.igsPriority,
            contactDataQuality: c.contactDataQuality,
            nextFollowUpDate: c.nextFollowUpDate,
            nextAction: c.nextAction,
            officialWebsite: c.officialWebsite,
            publicGeneralEmail: c.publicGeneralEmail,
          })),
          contacts: contacts.slice(0, 30).map((c) => ({
            id: c.id,
            fullName: c.fullName,
            companyName: c.companyName,
            designation: c.designation,
            email: c.email,
            relationshipStatus: c.relationshipStatus,
          })),
          jobs: jobs.slice(0, 25).map((j) => ({
            id: j.id,
            jobTitle: j.jobTitle,
            companyName: j.companyName,
            applicationStatus: j.applicationStatus,
            workMode: j.workMode,
            indiaEligibility: j.indiaEligibility,
          })),
          tasks: tasks
            .filter((t) => t.status !== 'Completed' && t.status !== 'Cancelled')
            .slice(0, 25)
            .map((t) => ({
              id: t.id,
              title: t.title,
              companyName: t.companyName,
              priority: t.priority,
              dueDate: t.dueDate,
              status: t.status,
            })),
        },
        useWebSearch,
        provider,
      });

      onRecordUsage('AI CRM Assistant', res.meta, trimmed.slice(0, 140), res.proposedActions.length);

      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: res.reply,
          sourceUrls: res.sourceUrls,
          proposedActions: res.proposedActions,
          providerLabel: `${res.meta.provider} · ${res.meta.model}`,
          executedKeys: {},
        },
      ]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Assistant request failed.');
    } finally {
      setSending(false);
    }
  };

  const handleActionClick = async (
    msgId: string,
    idx: number,
    action: AssistantActionProposal,
    mode: 'apply' | 'queue',
  ) => {
    if (action.actionType === 'navigate' && action.payload?.tab) {
      onNavigate(action.payload.tab as NavTab);
      onClose();
      return;
    }
    if (!canAct) return;
    const key = `${msgId}_${idx}_${mode}`;
    setRunningActionKey(key);
    try {
      await onExecuteAction(action, mode);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? { ...m, executedKeys: { ...(m.executedKeys || {}), [idx]: mode === 'queue' ? 'queued' : 'done' } }
            : m,
        ),
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to execute action.');
    } finally {
      setRunningActionKey(null);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-zinc-950/35 dark:bg-black/65 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="w-full max-w-xl bg-[#FAFAF6] dark:bg-[#2A2B2F] h-full border-l border-zinc-300 dark:border-[#55545A] shadow-2xl flex flex-col">
        {/* Header */}
        <div className="bg-white dark:bg-[#202124] border-b border-zinc-200 dark:border-[#3A3B40] px-5 py-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#FFE45C] border border-zinc-900/20 flex items-center justify-center">
                <Bot className="w-4 h-4 text-zinc-950 dark:text-[#F5F2E9]" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-zinc-950 dark:text-[#F5F2E9] flex items-center gap-1.5">
                  <span>IGS AI CRM Assistant</span>
                  <StatusTag tone="info">{userRole}</StatusTag>
                </h2>
                <p className="text-[11px] text-zinc-500 dark:text-[#B8B5AC]">
                  Live CRM context + web research + authorized actions
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close AI Assistant"
              className="p-1.5 rounded-lg text-zinc-500 dark:text-[#B8B5AC] hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <AiProviderPicker provider={provider} onChange={onChangeProvider} status={aiStatus} compact />
            <label className="inline-flex items-center gap-1.5 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={useWebSearch}
                onChange={(e) => setUseWebSearch(e.target.checked)}
                className="rounded border-zinc-300 dark:border-[#55545A] accent-zinc-900"
              />
              <Globe className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-blue-400" />
              <span>Live Web Search</span>
            </label>
          </div>
        </div>

        {/* Chat Stream */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[92%] rounded-xl px-4 py-3 text-xs leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-zinc-900 text-white'
                    : 'bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] text-zinc-800 dark:text-zinc-200 shadow-2xs'
                }`}
              >
                {m.content}

                {m.sourceUrls && m.sourceUrls.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-zinc-100 dark:border-[#3A3B40]/80 space-y-1">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
                      Verified Sources
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {m.sourceUrls.slice(0, 5).map((u) => (
                        <SafeLink key={u} href={u} className="text-[11px]" />
                      ))}
                    </div>
                  </div>
                )}

                {m.proposedActions && m.proposedActions.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-zinc-100 dark:border-[#3A3B40]/80 space-y-2">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
                      Authorized Actions
                    </div>
                    {m.proposedActions.map((act, idx) => {
                      const status = m.executedKeys?.[idx];
                      return (
                        <div
                          key={`${m.id}_act_${idx}`}
                          className="p-2.5 rounded-lg bg-[#FAFAF6] dark:bg-[#2A2B2F] border border-zinc-200 dark:border-[#3A3B40] flex flex-wrap items-center justify-between gap-2"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold text-zinc-900 dark:text-[#F5F2E9] text-xs">{act.label}</div>
                            <div className="text-[11px] text-zinc-500 dark:text-[#B8B5AC] truncate">
                              {act.actionType.replace('_', ' ')} · {act.targetEntityName}
                            </div>
                          </div>
                          {status ? (
                            <StatusTag tone="success">
                              <Check className="w-3 h-3 mr-1" />
                              {status === 'queued' ? 'Queued for Approval' : 'Applied'}
                            </StatusTag>
                          ) : act.actionType === 'navigate' ? (
                            <button
                              type="button"
                              onClick={() => handleActionClick(m.id, idx, act, 'apply')}
                              className="nb-btn px-2.5 py-1 bg-white dark:bg-[#202124] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <span>Open</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          ) : canAct ? (
                            <div className="flex items-center gap-1.5">
                              {act.requiresApproval && (
                                <button
                                  type="button"
                                  disabled={Boolean(runningActionKey)}
                                  onClick={() => handleActionClick(m.id, idx, act, 'queue')}
                                  className="nb-btn px-2.5 py-1 bg-white dark:bg-[#202124] text-[11px] font-medium text-zinc-700 dark:text-zinc-300 inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <ShieldCheck className="w-3 h-3 text-[#1D4ED8] dark:text-blue-400" />
                                  <span>Queue Approval</span>
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={Boolean(runningActionKey)}
                                onClick={() => handleActionClick(m.id, idx, act, 'apply')}
                                className="nb-btn-primary px-2.5 py-1 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Execute</span>
                              </button>
                            </div>
                          ) : (
                            <StatusTag tone="neutral">Admin/Manager only</StatusTag>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
              {m.providerLabel && (
                <span className="text-[10px] text-zinc-400 mt-1 px-1 font-mono-tabular">
                  {m.providerLabel}
                </span>
              )}
            </div>
          ))}

          {sending && (
            <div className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] text-xs text-zinc-600 dark:text-[#B8B5AC]">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-zinc-900 dark:text-[#F5F2E9]" />
              <span>Analyzing CRM &amp; searching live web...</span>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-lg bg-[#FEF2F2] dark:bg-red-500/15 border border-[#FECACA] dark:border-red-500/35 text-xs text-[#B91C1C] dark:text-red-400">
              {error}
            </div>
          )}

          {messages.length === 1 && (
            <div className="space-y-2 pt-2">
              <div className="text-[11px] font-medium text-zinc-500 dark:text-[#B8B5AC]">Try asking:</div>
              <div className="grid gap-1.5">
                {SUGGESTED_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => sendMessage(q)}
                    className="text-left px-3 py-2 rounded-lg bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] hover:border-zinc-400 dark:hover:border-zinc-500 text-xs text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-zinc-50 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span>{q}</span>
                    <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage();
          }}
          className="bg-white dark:bg-[#202124] border-t border-zinc-200 dark:border-[#3A3B40] p-4 flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask AI to search companies, find jobs, update CRM, or build a report..."
            className="nb-input flex-1 px-3.5 py-2.5 text-xs"
            disabled={sending}
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="nb-btn-primary px-3.5 py-2.5 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Send</span>
          </button>
        </form>
      </aside>
    </div>
  );
}
