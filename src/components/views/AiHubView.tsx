import { useEffect, useState } from 'react';
import {
  BookOpen,
  Bot,
  Briefcase,
  Building2,
  Compass,
  Mail,
  RefreshCw,
  Search,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import type {
  AiApprovalItem,
  AiAutomation,
  AiEngineStatus,
  AiHubSubTab,
  AiProviderId,
  AiRunMeta,
  AiUsageLog,
  AiWorkflowType,
  Company,
  Contact,
  DataAuditIssue,
  DiscoveredCompany,
  DiscoveredContact,
  DiscoveredJob,
  JobOpportunity,
  OutreachActivity,
  WorkspaceRole,
} from '../../types/crm';
import { AiProviderPicker } from '../ai/AiProviderPicker';
import {
  DataUpdaterPanel,
  DiscoverCompaniesPanel,
  ResearchAndContactsPanel,
  SimilarCompaniesPanel,
} from '../ai/AiDiscoveryPanels';
import {
  ApprovalsAndLogsPanel,
  JobDiscoveryPanel,
  OutreachAssistantPanel,
  WorkflowAutomationsPanel,
} from '../ai/AiOperationsPanels';

const SUB_TABS: Array<{ id: AiHubSubTab; label: string; icon: typeof Search }> = [
  { id: 'discover', label: 'Company Discovery', icon: Search },
  { id: 'similar', label: 'Similar Companies', icon: Compass },
  { id: 'research', label: 'Research & Contacts', icon: Building2 },
  { id: 'updater', label: 'Data Updater', icon: RefreshCw },
  { id: 'outreach', label: 'Outreach Assistant', icon: Mail },
  { id: 'jobs', label: 'Job Discovery', icon: Briefcase },
  { id: 'automations', label: 'Automations', icon: Zap },
  { id: 'approvals', label: 'Approvals & Logs', icon: ShieldCheck },
];

export function AiHubView({
  initialContext,
  onClearInitialContext,
  companies,
  contacts,
  activities,
  jobs,
  approvals,
  automations,
  usageLogs,
  studioName,
  senderName,
  userRole,
  provider,
  onChangeProvider,
  aiStatus,
  onOpenAssistant,
  onOpenHelpDocs,
  onAddCompanies,
  onQueueCompanies,
  onApplyCompanyPatch,
  onQueueCompanyResearch,
  onAddContacts,
  onQueueContacts,
  onApplyIssueFix,
  onQueueIssueFixes,
  onLogGeneratedOutreach,
  onAddJobs,
  onQueueJobs,
  onCreateAutomation,
  onToggleAutomation,
  onDeleteAutomation,
  onRunAutomationNow,
  onApproveChange,
  onRejectChange,
  onRecordUsage,
}: {
  initialContext?: { subTab?: AiHubSubTab; companyId?: string } | null;
  onClearInitialContext?: () => void;
  companies: Company[];
  contacts: Contact[];
  activities: OutreachActivity[];
  jobs: JobOpportunity[];
  approvals: AiApprovalItem[];
  automations: AiAutomation[];
  usageLogs: AiUsageLog[];
  studioName: string;
  senderName: string;
  userRole: WorkspaceRole;
  provider: AiProviderId;
  onChangeProvider: (p: AiProviderId) => void;
  aiStatus: AiEngineStatus | null;
  onOpenAssistant: () => void;
  onOpenHelpDocs?: () => void;
  onAddCompanies: (items: DiscoveredCompany[]) => Promise<void>;
  onQueueCompanies: (items: DiscoveredCompany[], sourceFeature: string) => Promise<void>;
  onApplyCompanyPatch: (company: Company, patch: Partial<Company>) => Promise<void>;
  onQueueCompanyResearch: (
    company: Company,
    populatedFields: Record<string, string>,
    summary: string,
    sourceUrls: string[],
    confidence: string,
  ) => Promise<void>;
  onAddContacts: (company: Company, items: DiscoveredContact[]) => Promise<void>;
  onQueueContacts: (company: Company, items: DiscoveredContact[]) => Promise<void>;
  onApplyIssueFix: (issue: DataAuditIssue) => Promise<void>;
  onQueueIssueFixes: (issues: DataAuditIssue[]) => Promise<void>;
  onLogGeneratedOutreach: (payload: {
    company: Company;
    contact?: Contact | null;
    channel: string;
    subject: string;
    message: string;
    nextAction: string;
    followUpDays: number;
  }) => Promise<void>;
  onAddJobs: (items: DiscoveredJob[]) => Promise<void>;
  onQueueJobs: (items: DiscoveredJob[]) => Promise<void>;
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
  onApproveChange: (item: AiApprovalItem) => Promise<void>;
  onRejectChange: (item: AiApprovalItem) => Promise<void>;
  onRecordUsage: (feature: string, meta: AiRunMeta, summary: string, resultsCount: number) => void;
}) {
  const [subTab, setSubTab] = useState<AiHubSubTab>(initialContext?.subTab || 'discover');
  const [targetCompanyId, setTargetCompanyId] = useState<string | undefined>(initialContext?.companyId);

  useEffect(() => {
    if (initialContext) {
      if (initialContext.subTab) setSubTab(initialContext.subTab);
      if (initialContext.companyId) setTargetCompanyId(initialContext.companyId);
      onClearInitialContext?.();
    }
  }, [initialContext, onClearInitialContext]);

  const pendingCount = approvals.filter((a) => a.status === 'Pending').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-zinc-200 dark:border-[#3A3B40]">
        <div>
          <p className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC] mb-1">
            AI Intelligence Suite · Multi-Provider (Gemini, ChatGPT, Claude, Local AI / Ollama, Custom API)
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-[#F5F2E9]">AI Operations Hub</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <AiProviderPicker provider={provider} onChange={onChangeProvider} status={aiStatus} />
          {onOpenHelpDocs && (
            <button
              type="button"
              onClick={onOpenHelpDocs}
              className="nb-btn px-3 py-2 text-xs text-zinc-700 dark:text-zinc-300 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>AI Setup &amp; Docs</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenAssistant}
            className="nb-btn-primary px-3.5 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Bot className="w-3.5 h-3.5" />
            <span>Open AI Assistant</span>
          </button>
        </div>
      </div>

      {/* Sub-tab Strip */}
      <div className="flex flex-wrap gap-1.5 bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] rounded-xl p-1.5 shadow-2xs">
        {SUB_TABS.map((t) => {
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#FEF3B3] dark:bg-[#FFE45C]/20 border border-[#18181B] dark:border-[#FFE45C]/80 text-zinc-950 dark:text-[#F5F2E9] font-semibold shadow-[0_1px_0_#18181B]'
                  : 'text-zinc-600 dark:text-[#B8B5AC] hover:text-zinc-950 dark:hover:text-zinc-50 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/80 border border-transparent'
              }`}
            >
              <t.icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
              {t.id === 'approvals' && pendingCount > 0 && (
                <span className="tabular-nums text-[10px] font-bold px-1.5 py-0.25 rounded bg-[#EFF6FF] dark:bg-blue-500/15 border border-[#BFDBFE] dark:border-blue-500/30 text-[#1D4ED8] dark:text-blue-400">
                  {pendingCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Active AI Workspace Panel */}
      {subTab === 'discover' && (
        <DiscoverCompaniesPanel
          companies={companies}
          provider={provider}
          userRole={userRole}
          onAddCompanies={onAddCompanies}
          onQueueCompanies={onQueueCompanies}
          onRecordUsage={onRecordUsage}
        />
      )}

      {subTab === 'similar' && (
        <SimilarCompaniesPanel
          companies={companies}
          initialCompanyId={targetCompanyId}
          provider={provider}
          userRole={userRole}
          onAddCompanies={onAddCompanies}
          onQueueCompanies={onQueueCompanies}
          onRecordUsage={onRecordUsage}
        />
      )}

      {subTab === 'research' && (
        <ResearchAndContactsPanel
          companies={companies}
          contacts={contacts}
          initialCompanyId={targetCompanyId}
          provider={provider}
          userRole={userRole}
          onApplyCompanyPatch={onApplyCompanyPatch}
          onQueueCompanyResearch={onQueueCompanyResearch}
          onAddContacts={onAddContacts}
          onQueueContacts={onQueueContacts}
          onRecordUsage={onRecordUsage}
        />
      )}

      {subTab === 'updater' && (
        <DataUpdaterPanel
          companies={companies}
          contacts={contacts}
          initialCompanyId={targetCompanyId}
          provider={provider}
          userRole={userRole}
          onApplyIssueFix={onApplyIssueFix}
          onQueueIssueFixes={onQueueIssueFixes}
          onRecordUsage={onRecordUsage}
        />
      )}

      {subTab === 'outreach' && (
        <OutreachAssistantPanel
          companies={companies}
          contacts={contacts}
          activities={activities}
          studioName={studioName}
          senderName={senderName}
          initialCompanyId={targetCompanyId}
          provider={provider}
          userRole={userRole}
          onLogGeneratedOutreach={onLogGeneratedOutreach}
          onRecordUsage={onRecordUsage}
        />
      )}

      {subTab === 'jobs' && (
        <JobDiscoveryPanel
          jobs={jobs}
          provider={provider}
          userRole={userRole}
          onAddJobs={onAddJobs}
          onQueueJobs={onQueueJobs}
          onRecordUsage={onRecordUsage}
        />
      )}

      {subTab === 'automations' && (
        <WorkflowAutomationsPanel
          automations={automations}
          userRole={userRole}
          onCreateAutomation={onCreateAutomation}
          onToggleAutomation={onToggleAutomation}
          onDeleteAutomation={onDeleteAutomation}
          onRunAutomationNow={onRunAutomationNow}
        />
      )}

      {subTab === 'approvals' && (
        <ApprovalsAndLogsPanel
          approvals={approvals}
          usageLogs={usageLogs}
          userRole={userRole}
          onApprove={onApproveChange}
          onReject={onRejectChange}
        />
      )}
    </div>
  );
}
