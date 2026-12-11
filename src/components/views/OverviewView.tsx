import { useMemo } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Briefcase,
  Building2,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Flame,
  MessageSquare,
  Plus,
  SearchCheck,
  Send,
  Sparkles,
  Target,
  Upload,
  UserSearch,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BUSINESS_PIPELINE_STAGES,
  type ActivityLog,
  type AiHubSubTab,
  type Company,
  type Contact,
  type JobOpportunity,
  type NavTab,
  type OutreachActivity,
  type TaskItem,
} from '../../types/crm';
import {
  formatDateTime,
  formatShortDate,
  isIndiaRemoteEligible,
  isOverdueDate,
  isTodayDate,
  isWithinNextDays,
  todayIsoDate,
} from '../../lib/validators';
import { StatusTag, StickyHeading } from '../ui/NotebookPrimitives';

const QUALIFIED_STAGES = new Set([
  'Researching',
  'Ready to Contact',
  'Contacted',
  'Replied',
  'Interested',
  'Follow-up Required',
  'Proposal Sent',
  'Negotiation',
]);

const WARM_STAGES = new Set(['Replied', 'Interested', 'Proposal Sent', 'Negotiation']);
const CLOSED_COMPANY_STAGES = new Set(['Archived', 'Not Interested', 'Converted']);

function timestampMs(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'string' || typeof value === 'number') {
    const t = new Date(value).getTime();
    return Number.isNaN(t) ? 0 : t;
  }
  if (value instanceof Date) {
    const t = value.getTime();
    return Number.isNaN(t) ? 0 : t;
  }
  if (typeof value === 'object' && value !== null) {
    const ts = value as { toMillis?: () => number; toDate?: () => Date; seconds?: number };
    if (typeof ts.toMillis === 'function') {
      try {
        const t = ts.toMillis();
        return Number.isNaN(t) ? 0 : t;
      } catch {
        return 0;
      }
    }
    if (typeof ts.toDate === 'function') {
      try {
        const t = ts.toDate().getTime();
        return Number.isNaN(t) ? 0 : t;
      } catch {
        return 0;
      }
    }
    if (typeof ts.seconds === 'number') {
      return ts.seconds * 1000;
    }
  }
  return 0;
}

function stageBarColor(stage: string): string {
  switch (stage) {
    case 'Converted':
      return 'bg-[#B9E8A9] border-[#252525]/30 dark:border-[#111214]';
    case 'Interested':
    case 'Proposal Sent':
    case 'Negotiation':
      return 'bg-[#FFE45C] border-[#252525]/30 dark:border-[#111214]';
    case 'Contacted':
    case 'Replied':
    case 'Ready to Contact':
      return 'bg-[#A9D8FF] border-[#252525]/30 dark:border-[#111214]';
    case 'Follow-up Required':
      return 'bg-[#FFB8C8] border-[#252525]/30 dark:border-[#111214]';
    default:
      return 'bg-[#D6D5CE] dark:bg-[#55545A] border-[#252525]/25 dark:border-[#111214]';
  }
}

function deriveNextAction(company: Company, hasContact: boolean): string {
  if (company.nextAction && company.nextAction.trim()) {
    return company.nextAction.trim();
  }
  if (company.nextFollowUpDate && isOverdueDate(company.nextFollowUpDate)) {
    return 'Send overdue follow-up note';
  }
  if (company.nextFollowUpDate && isTodayDate(company.nextFollowUpDate)) {
    return 'Complete today’s scheduled follow-up';
  }
  if (WARM_STAGES.has(company.pipelineStage)) {
    return 'Advance active thread & share portfolio';
  }
  if (!hasContact) {
    return 'Find decision-maker email or LinkedIn';
  }
  if (!company.officialWebsite || !company.servicesMarket) {
    return 'Run AI research to fill studio profile';
  }
  if (!company.lastContactedDate || company.pipelineStage === 'Ready to Contact' || company.pipelineStage === 'New Lead') {
    return 'Send tailored IGS partnership pitch';
  }
  return 'Check in & schedule next touchpoint';
}

export function OverviewView({
  companies,
  contacts,
  outreachActivities,
  jobs,
  tasks,
  activityLogs,
  onNavigate,
  onOpenCompany,
  onOpenNewCompany,
  onOpenAiTool,
}: {
  companies: Company[];
  contacts: Contact[];
  outreachActivities: OutreachActivity[];
  jobs: JobOpportunity[];
  tasks: TaskItem[];
  activityLogs: ActivityLog[];
  onNavigate: (tab: NavTab) => void;
  onOpenCompany: (company: Company) => void;
  onOpenNewCompany: () => void;
  onOpenAiTool?: (subTab: AiHubSubTab, companyId?: string) => void;
}) {
  const companyContactIds = useMemo(() => {
    const set = new Set<string>();
    contacts.forEach((c) => {
      if (c.companyId) set.add(c.companyId);
    });
    return set;
  }, [contacts]);

  const companyHasContact = (c: Company) =>
    Boolean(
      companyContactIds.has(c.id) ||
        c.publicGeneralEmail ||
        c.publicCareersHrEmail ||
        c.publicPhone,
    );

  // 1. Live KPI & Follow-up Metrics
  const metrics = useMemo(() => {
    const totalCompanies = companies.length;
    const qualifiedProspects = companies.filter((c) => {
      if (CLOSED_COMPANY_STAGES.has(c.pipelineStage)) return false;
      if (QUALIFIED_STAGES.has(c.pipelineStage)) return true;
      const prio = c.igsPriority.toLowerCase();
      return (prio === 'high' || prio === 'medium') && companyHasContact(c);
    }).length;

    const highPriority = companies.filter(
      (c) => c.igsPriority.toLowerCase() === 'high' && !CLOSED_COMPANY_STAGES.has(c.pipelineStage),
    ).length;

    const contactsAvailable =
      contacts.length +
      companies.filter(
        (c) =>
          (c.publicGeneralEmail || c.publicCareersHrEmail || c.publicPhone) &&
          !companyContactIds.has(c.id),
      ).length;

    const companiesContacted = companies.filter(
      (c) =>
        Boolean(c.lastContactedDate) ||
        !['Not Contacted', 'Researching', 'Ready to Contact', ''].includes(c.outreachStatus),
    ).length;

    const repliesReceived = outreachActivities.filter((a) => a.responseReceived).length;
    const responseRate =
      outreachActivities.length > 0
        ? Math.round((repliesReceived / outreachActivities.length) * 100)
        : 0;

    // Follow-up & Task Buckets: Overdue, Today, Upcoming (next 7 days excluding today)
    const today = todayIsoDate();
    const openTasks = tasks.filter(
      (t) => t.status !== 'Completed' && t.status !== 'Cancelled' && Boolean(t.dueDate),
    );
    const activeCompanyFollowUps = companies.filter(
      (c) => Boolean(c.nextFollowUpDate) && !CLOSED_COMPANY_STAGES.has(c.pipelineStage),
    );

    const overdueCompanies = activeCompanyFollowUps.filter((c) => isOverdueDate(c.nextFollowUpDate)).length;
    const overdueTasks = openTasks.filter((t) => isOverdueDate(t.dueDate)).length;
    const overdueTotal = overdueCompanies + overdueTasks;

    const todayCompanies = activeCompanyFollowUps.filter((c) => isTodayDate(c.nextFollowUpDate)).length;
    const todayTasks = openTasks.filter((t) => isTodayDate(t.dueDate)).length;
    const todayTotal = todayCompanies + todayTasks;

    const upcoming7dCompanies = activeCompanyFollowUps.filter(
      (c) => c.nextFollowUpDate > today && isWithinNextDays(c.nextFollowUpDate, 7),
    ).length;
    const upcoming7dTasks = openTasks.filter(
      (t) => t.dueDate > today && isWithinNextDays(t.dueDate, 7),
    ).length;
    const upcomingTotal = upcoming7dCompanies + upcoming7dTasks;

    const activeJobs = jobs.filter(
      (j) => !['Rejected', 'Withdrawn', 'Closed'].includes(j.applicationStatus),
    ).length;

    return {
      totalCompanies,
      qualifiedProspects,
      highPriority,
      contactsAvailable,
      companiesContacted,
      repliesReceived,
      responseRate,
      overdueTotal,
      todayTotal,
      upcomingTotal,
      followUpsDue: overdueTotal + todayTotal + upcomingTotal,
      activeJobs,
    };
  }, [companies, contacts, companyContactIds, outreachActivities, jobs, tasks]);

  // 2. Compact Horizontal Pipeline Breakdown
  const pipelineData = useMemo(() => {
    const map = new Map<string, number>();
    BUSINESS_PIPELINE_STAGES.forEach((s) => map.set(s, 0));
    companies.forEach((c) => {
      const stage = BUSINESS_PIPELINE_STAGES.includes(
        c.pipelineStage as (typeof BUSINESS_PIPELINE_STAGES)[number],
      )
        ? c.pipelineStage
        : 'New Lead';
      map.set(stage, (map.get(stage) || 0) + 1);
    });

    const allStages = BUSINESS_PIPELINE_STAGES.map((stage) => {
      const count = map.get(stage) || 0;
      const pct = companies.length > 0 ? Math.round((count / companies.length) * 100) : 0;
      return { stage, count, pct };
    });

    const populated = allStages.filter((s) => s.count > 0);
    const emptyStages = allStages.filter((s) => s.count === 0).map((s) => s.stage);
    const maxCount = Math.max(1, ...populated.map((s) => s.count));

    const inConversation =
      (map.get('Replied') || 0) +
      (map.get('Interested') || 0) +
      (map.get('Proposal Sent') || 0) +
      (map.get('Negotiation') || 0);
    const converted = map.get('Converted') || 0;

    return { allStages, populated, emptyStages, maxCount, inConversation, converted };
  }, [companies]);

  // 3. Compact AI Business Insights (100% live-calculated)
  const aiInsights = useMemo(() => {
    const activeCompanies = companies.filter((c) => !CLOSED_COMPANY_STAGES.has(c.pipelineStage));

    const researchGaps = activeCompanies.filter(
      (c) => !c.officialWebsite?.trim() || !c.servicesMarket?.trim() || !c.technologySkills?.trim(),
    );
    const missingContacts = activeCompanies.filter((c) => !companyHasContact(c));
    const promising = activeCompanies.filter(
      (c) =>
        WARM_STAGES.has(c.pipelineStage) ||
        (c.igsPriority.toLowerCase() === 'high' &&
          (!c.lastContactedDate || c.outreachStatus === 'Not Contacted' || c.outreachStatus === 'Ready to Contact')),
    );

    return {
      researchGapsCount: researchGaps.length,
      firstGapCompanyId: researchGaps[0]?.id,
      missingContactsCount: missingContacts.length,
      firstMissingContactCompanyId: missingContacts[0]?.id,
      promisingCount: promising.length,
      firstPromisingCompanyId: promising[0]?.id,
      overdueCount: metrics.overdueTotal,
    };
  }, [companies, companyContactIds, metrics.overdueTotal]);

  // 4. Unified Upcoming Follow-ups (Companies + Open Due Tasks)
  const upcomingItems = useMemo(() => {
    const companyRows = companies
      .filter((c) => Boolean(c.nextFollowUpDate) && !CLOSED_COMPANY_STAGES.has(c.pipelineStage))
      .map((c) => ({
        id: `cmp-${c.id}`,
        kind: 'company' as const,
        company: c,
        title: c.name,
        subtitle: contacts.find((cnt) => cnt.companyId === c.id)?.fullName || c.publicFounderLeader || 'Studio follow-up',
        dueDate: c.nextFollowUpDate,
        status: c.outreachStatus || c.pipelineStage,
        action: c.nextAction || 'Follow up with studio',
        overdue: isOverdueDate(c.nextFollowUpDate),
        isToday: isTodayDate(c.nextFollowUpDate),
      }));

    const taskRows = tasks
      .filter((t) => t.status !== 'Completed' && t.status !== 'Cancelled' && Boolean(t.dueDate))
      .map((t) => {
        const linked = t.companyId ? companies.find((c) => c.id === t.companyId) : undefined;
        return {
          id: `tsk-${t.id}`,
          kind: 'task' as const,
          company: linked,
          title: t.title,
          subtitle: t.companyName || t.assignedTo || 'Action item',
          dueDate: t.dueDate,
          status: t.status,
          action: t.priority ? `${t.priority} priority task` : 'Complete task',
          overdue: isOverdueDate(t.dueDate),
          isToday: isTodayDate(t.dueDate),
        };
      });

    return [...companyRows, ...taskRows]
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, 7);
  }, [companies, contacts, tasks]);

  // 5. Priority Targets (Top 5 most important companies to contact)
  const priorityTargets = useMemo(() => {
    const scored = companies
      .filter((c) => !CLOSED_COMPANY_STAGES.has(c.pipelineStage))
      .map((c) => {
        const hasContact = companyHasContact(c);
        const prio = c.igsPriority.toLowerCase();
        let score = prio === 'high' ? 50 : prio === 'medium' ? 25 : 5;
        if (c.nextFollowUpDate && isOverdueDate(c.nextFollowUpDate)) score += 28;
        else if (c.nextFollowUpDate && isWithinNextDays(c.nextFollowUpDate, 7)) score += 16;
        if (WARM_STAGES.has(c.pipelineStage)) score += 22;
        else if (c.pipelineStage === 'Follow-up Required') score += 20;
        else if (c.pipelineStage === 'Ready to Contact') score += 14;
        else if (c.pipelineStage === 'Contacted') score += 8;
        if (hasContact) score += 10;

        return {
          company: c,
          score,
          hasContact,
          recommendedAction: deriveNextAction(c, hasContact),
        };
      })
      .sort((a, b) => b.score - a.score || a.company.name.localeCompare(b.company.name));

    return scored.slice(0, 5);
  }, [companies, companyContactIds]);

  // 6. Job Opportunities Snapshot
  const jobSnapshot = useMemo(() => {
    const total = jobs.length;
    const newLeads = jobs.filter(
      (j) => j.applicationStatus === 'Discovered' || j.applicationStatus === 'To Research',
    ).length;
    const active = jobs.filter(
      (j) => !['Rejected', 'Withdrawn', 'Closed'].includes(j.applicationStatus),
    ).length;
    const remoteIndia = jobs.filter((j) =>
      isIndiaRemoteEligible(j.remoteFromIndiaStatus, j.indiaEligibility),
    ).length;
    const applied = jobs.filter((j) =>
      [
        'Applied',
        'Recruiter Contacted',
        'Assessment',
        'Interview Scheduled',
        'Interview Completed',
        'Offer Received',
      ].includes(j.applicationStatus),
    ).length;
    const responses = jobs.filter((j) =>
      [
        'Recruiter Contacted',
        'Assessment',
        'Interview Scheduled',
        'Interview Completed',
        'Offer Received',
      ].includes(j.applicationStatus),
    ).length;
    const closed = jobs.filter((j) =>
      ['Rejected', 'Withdrawn', 'Closed'].includes(j.applicationStatus),
    ).length;
    const verified = jobs.filter((j) => j.isVerifiedVacancy).length;
    return { total, newLeads, active, remoteIndia, applied, responses, closed, verified };
  }, [jobs]);

  // 7. Outreach Channels Chart Data
  const outreachTrendData = useMemo(() => {
    const map = new Map<string, { channel: string; total: number; replies: number }>();
    outreachActivities.forEach((a) => {
      const key = a.interactionType || 'Other';
      const cur = map.get(key) || { channel: key, total: 0, replies: 0 };
      cur.total += 1;
      if (a.responseReceived) cur.replies += 1;
      map.set(key, cur);
    });
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [outreachActivities]);

  // 8. Chronological Recent Activity Feed (Activity Logs + Live Entity Fallback)
  const recentFeed = useMemo(() => {
    type FeedItem = {
      id: string;
      entityType: 'company' | 'contact' | 'outreach' | 'job' | 'task' | 'workspace';
      title: string;
      summary: string;
      at: unknown;
      ms: number;
    };

    const items: FeedItem[] = activityLogs.map((log) => ({
      id: `log-${log.id}`,
      entityType:
        log.entityType === 'company' ||
        log.entityType === 'contact' ||
        log.entityType === 'outreach' ||
        log.entityType === 'job' ||
        log.entityType === 'task'
          ? log.entityType
          : 'workspace',
      title: log.action || 'Update',
      summary: log.summary || 'Workspace record updated',
      at: log.createdAt,
      ms: timestampMs(log.createdAt),
    }));

    // If activityLogs is sparse, supplement with real timestamped records from DB
    if (items.length < 8) {
      companies.slice(0, 6).forEach((c) => {
        const at = c.updatedAt || c.createdAt;
        const ms = timestampMs(at);
        if (ms > 0) {
          items.push({
            id: `cmp-act-${c.id}`,
            entityType: 'company',
            title: c.name,
            summary: `${c.pipelineStage}${c.region ? ` · ${c.region}` : ''}`,
            at,
            ms,
          });
        }
      });
      contacts.slice(0, 5).forEach((cnt) => {
        const at = cnt.updatedAt || cnt.createdAt;
        const ms = timestampMs(at);
        if (ms > 0) {
          items.push({
            id: `cnt-act-${cnt.id}`,
            entityType: 'contact',
            title: cnt.fullName,
            summary: [cnt.designation, cnt.companyName].filter(Boolean).join(' · ') || 'Contact record',
            at,
            ms,
          });
        }
      });
      outreachActivities.slice(0, 5).forEach((a) => {
        const at = a.createdAt || a.dateTime;
        const ms = timestampMs(at);
        if (ms > 0) {
          items.push({
            id: `out-act-${a.id}`,
            entityType: 'outreach',
            title: `${a.interactionType} · ${a.companyName || 'Studio'}`,
            summary: a.subject || a.messageSummary || (a.responseReceived ? 'Reply logged' : 'Outreach logged'),
            at,
            ms,
          });
        }
      });
      jobs.slice(0, 5).forEach((j) => {
        const at = j.updatedAt || j.createdAt || j.dateDiscovered;
        const ms = timestampMs(at);
        if (ms > 0) {
          items.push({
            id: `job-act-${j.id}`,
            entityType: 'job',
            title: j.jobTitle,
            summary: `${j.companyName || 'Studio'} · ${j.applicationStatus}`,
            at,
            ms,
          });
        }
      });
    }

    return items
      .sort((a, b) => b.ms - a.ms)
      .slice(0, 10);
  }, [activityLogs, companies, contacts, outreachActivities, jobs]);

  const isEmptyWorkspace = companies.length === 0 && jobs.length === 0 && contacts.length === 0;

  const kpiCards = [
    {
      label: 'Total Companies',
      value: metrics.totalCompanies,
      definition: 'All records in directory',
      icon: Building2,
      accentStrip: 'bg-[#FFE45C]',
      tab: 'companies' as NavTab,
    },
    {
      label: 'Qualified Prospects',
      value: metrics.qualifiedProspects,
      definition: 'Vetted active pipeline',
      icon: Target,
      accentStrip: 'bg-[#A9D8FF]',
      tab: 'companies' as NavTab,
    },
    {
      label: 'High Priority',
      value: metrics.highPriority,
      definition: 'Active Tier-1 targets',
      icon: Flame,
      accentStrip: 'bg-[#FFE45C]',
      tab: 'companies' as NavTab,
    },
    {
      label: 'Contacts Available',
      value: metrics.contactsAvailable,
      definition: 'People & studio emails',
      icon: Users,
      accentStrip: 'bg-[#A9D8FF]',
      tab: 'contacts' as NavTab,
    },
    {
      label: 'Companies Contacted',
      value: metrics.companiesContacted,
      definition: `${outreachActivities.length} touchpoints logged`,
      icon: Send,
      accentStrip: 'bg-[#A9D8FF]',
      tab: 'outreach' as NavTab,
    },
    {
      label: 'Replies Received',
      value: metrics.repliesReceived,
      definition: `${metrics.responseRate}% outreach reply rate`,
      icon: MessageSquare,
      accentStrip: 'bg-[#B9E8A9]',
      tab: 'outreach' as NavTab,
    },
    {
      label: 'Follow-ups Due',
      value: metrics.followUpsDue,
      definition:
        metrics.overdueTotal > 0
          ? `${metrics.overdueTotal} overdue · ${metrics.todayTotal} today`
          : metrics.todayTotal > 0
            ? `${metrics.todayTotal} due today`
            : 'Overdue + next 7 days',
      icon: Clock,
      accentStrip: metrics.overdueTotal > 0 ? 'bg-[#FFB8C8]' : 'bg-[#FFE45C]',
      alert: metrics.overdueTotal > 0,
      tab: 'tasks' as NavTab,
    },
    {
      label: 'Active Job Leads',
      value: metrics.activeJobs,
      definition: `${jobSnapshot.remoteIndia} remote from India`,
      icon: Briefcase,
      accentStrip: 'bg-[#B9E8A9]',
      tab: 'jobs' as NavTab,
    },
  ];

  const feedTone = (type: string): 'accent' | 'info' | 'success' | 'danger' | 'neutral' => {
    if (type === 'company') return 'accent';
    if (type === 'outreach') return 'info';
    if (type === 'job') return 'success';
    if (type === 'task') return 'danger';
    return 'neutral';
  };

  return (
    <div className="space-y-6">
      {/* Welcome & Operations Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-[#525252] dark:text-[#B8B5AC]">
            It&apos;s a Game Studio · Operations Notebook
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#171717] dark:text-[#F5F2E9] flex flex-wrap items-center gap-2.5">
            <span>Business Development</span>
            <span className="nb-sticky-tag font-marker text-xl sm:text-2xl font-normal text-[#171717] bg-[#FFE45C] px-2.5 py-0.5 leading-snug">
              Overview
            </span>
          </h1>
          <p className="text-sm text-[#525252] dark:text-[#B8B5AC] max-w-2xl">
            Live snapshot of qualified studios, pipeline movement, follow-up urgency, and remote game-dev opportunities.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('import-export')}
            className="nb-btn px-3.5 py-2 bg-white dark:bg-[#202124] text-sm text-[#171717] dark:text-[#F5F2E9] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#1D4ED8] dark:text-[#A9D8FF]" />
            <span>Import Workbook</span>
          </button>
          <button
            type="button"
            onClick={onOpenNewCompany}
            className="nb-btn-primary px-4 py-2 text-sm inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Add Company</span>
          </button>
        </div>
      </div>

      {/* Onboarding Banner when Workspace is Empty */}
      {isEmptyWorkspace && (
        <div className="nb-card p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <StatusTag tone="accent">Get Started</StatusTag>
            <h2 className="text-base sm:text-lg font-semibold text-[#171717] dark:text-[#F5F2E9]">
              Import IGS_Experiential_Tech_Company_CRM.xlsx to populate your notebook
            </h2>
            <p className="text-sm text-[#525252] dark:text-[#B8B5AC] leading-relaxed">
              Upload your 4-sheet workbook to import Master Company List, Remote Job Leads, and Contact Tracker history.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('import-export')}
              className="nb-btn-primary px-4 py-2 text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Open Import Wizard</span>
            </button>
          </div>
        </div>
      )}

      {/* 8 Live KPI Cards with Clear Definitions */}
      <section aria-label="Key Performance Indicators">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
          {kpiCards.map((kpi) => {
            const Icon = kpi.icon;
            return (
              <button
                key={kpi.label}
                type="button"
                onClick={() => onNavigate(kpi.tab)}
                className="nb-card p-4 text-left group hover:-translate-y-0.5 transition-transform cursor-pointer flex flex-col justify-between"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <span className="text-xs font-semibold text-[#404040] dark:text-[#D5D2C8] leading-snug">
                    {kpi.label}
                  </span>
                  <div
                    className={`w-7 h-7 rounded-md border border-[#252525]/25 dark:border-[#111214] flex items-center justify-center shrink-0 text-[#171717] ${kpi.accentStrip}`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                </div>
                <div className="mt-2.5">
                  <div className="text-2xl sm:text-[28px] font-bold tabular-nums tracking-tight text-[#171717] dark:text-[#F5F2E9] leading-none">
                    {kpi.value}
                  </div>
                  <div
                    className={`text-xs mt-1.5 leading-snug ${
                      kpi.alert
                        ? 'text-[#B91C1C] dark:text-[#FFB8C8] font-medium'
                        : 'text-[#525252] dark:text-[#B8B5AC]'
                    }`}
                  >
                    {kpi.definition}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Compact Horizontal Pipeline + AI Business Insights Row */}
      <div className="grid xl:grid-cols-12 gap-5 items-start">
        {/* Compact Horizontal Pipeline Visualization */}
        <section className="nb-card p-5 xl:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <StickyHeading color="yellow">Business Development Pipeline</StickyHeading>
              <p className="text-xs text-[#525252] dark:text-[#B8B5AC]">
                {companies.length} total studios · {metrics.qualifiedProspects} qualified · {pipelineData.inConversation} in conversation · {pipelineData.converted} converted
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('companies')}
              className="text-xs font-medium text-[#171717] dark:text-[#F5F2E9] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-transparent hover:border-[#D6D5CE] dark:hover:border-[#55545A] hover:bg-[#F3F2EC] dark:hover:bg-[#2A2B2F] transition-colors cursor-pointer"
            >
              <span>Open pipeline</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {companies.length === 0 ? (
            <div className="py-5 px-4 rounded-lg bg-[#F3F2EC] dark:bg-[#2A2B2F] border border-dashed border-[#B8B6AE] dark:border-[#55545A] flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[#525252] dark:text-[#B8B5AC]">
                No companies in the pipeline yet. Add a studio or import your Excel workbook to track stages.
              </p>
              <button
                type="button"
                onClick={onOpenNewCompany}
                className="text-xs font-semibold text-[#171717] dark:text-[#FFE45C] hover:underline cursor-pointer"
              >
                + Add studio
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-2.5">
                {pipelineData.populated.map((row) => {
                  const widthPct = Math.max(6, Math.round((row.count / pipelineData.maxCount) * 100));
                  return (
                    <button
                      key={row.stage}
                      type="button"
                      onClick={() => onNavigate('companies')}
                      className="w-full group text-left grid grid-cols-[136px_1fr_68px] sm:grid-cols-[164px_1fr_76px] items-center gap-3 py-1 px-1.5 -mx-1.5 rounded-md hover:bg-[#F3F2EC] dark:hover:bg-[#2A2B2F] transition-colors cursor-pointer"
                    >
                      <span className="text-xs font-medium text-[#171717] dark:text-[#F5F2E9] truncate">
                        {row.stage}
                      </span>
                      <div className="h-3.5 w-full bg-[#F3F2EC] dark:bg-[#2A2B2F] rounded-sm overflow-hidden border border-[#D6D5CE] dark:border-[#3D3E44]">
                        <div
                          className={`h-full rounded-[2px] border-r transition-all duration-300 ${stageBarColor(row.stage)}`}
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                      <div className="text-right tabular-nums text-xs whitespace-nowrap">
                        <span className="font-bold text-[#171717] dark:text-[#F5F2E9]">{row.count}</span>
                        <span className="text-[#525252] dark:text-[#B8B5AC] ml-1.5">{row.pct}%</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {pipelineData.emptyStages.length > 0 && (
                <div className="pt-2.5 border-t border-[#E5E4DC] dark:border-[#34353A] flex flex-wrap items-center gap-1.5 text-[11px] text-[#525252] dark:text-[#B8B5AC]">
                  <span className="font-medium text-[#404040] dark:text-[#D5D2C8] mr-1">
                    Zero-count stages:
                  </span>
                  {pipelineData.emptyStages.map((stage) => (
                    <span
                      key={stage}
                      className="px-2 py-0.5 rounded bg-[#F3F2EC] dark:bg-[#2A2B2F] border border-[#E5E4DC] dark:border-[#3D3E44] text-[#525252] dark:text-[#B8B5AC]"
                    >
                      {stage} (0)
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Compact AI Business Insights */}
        <section className="nb-card p-5 xl:col-span-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-1">
              <StickyHeading color="blue">AI Business Insights</StickyHeading>
              <p className="text-xs text-[#525252] dark:text-[#B8B5AC]">
                Actionable gaps detected directly from your live CRM records
              </p>
            </div>
            <button
              type="button"
              onClick={() => (onOpenAiTool ? onOpenAiTool('research') : onNavigate('ai-hub'))}
              className="text-xs font-medium text-[#171717] dark:text-[#F5F2E9] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-transparent hover:border-[#D6D5CE] dark:hover:border-[#55545A] hover:bg-[#F3F2EC] dark:hover:bg-[#2A2B2F] transition-colors cursor-pointer"
            >
              <span>Open AI Hub</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* 1. Research Gaps */}
            <button
              type="button"
              onClick={() =>
                onOpenAiTool
                  ? onOpenAiTool('research', aiInsights.firstGapCompanyId)
                  : onNavigate('companies')
              }
              className="text-left p-3.5 rounded-lg bg-[#FAFAF6] dark:bg-[#2A2B2F] border border-[#D6D5CE] dark:border-[#494A50] hover:border-[#252525] dark:hover:border-[#81808A] transition-colors cursor-pointer space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#171717] dark:text-[#F5F2E9]">
                  <span className="w-5 h-5 rounded bg-[#A9D8FF] border border-[#252525]/25 text-[#171717] flex items-center justify-center">
                    <SearchCheck className="w-3 h-3" />
                  </span>
                  <span>Research Gaps</span>
                </span>
                <span className="text-lg font-bold tabular-nums text-[#171717] dark:text-[#F5F2E9]">
                  {aiInsights.researchGapsCount}
                </span>
              </div>
              <p className="text-[11px] text-[#525252] dark:text-[#B8B5AC] leading-relaxed">
                {aiInsights.researchGapsCount > 0
                  ? 'Active studios missing website, services, or tech stack.'
                  : 'All active studio profiles have core research filled.'}
              </p>
              <div className="text-[11px] font-semibold text-[#171717] dark:text-[#A9D8FF] inline-flex items-center gap-1 pt-0.5">
                <span>Run AI Research</span>
                <ArrowRight className="w-3 h-3" />
              </div>
            </button>

            {/* 2. Missing Contact Details */}
            <button
              type="button"
              onClick={() =>
                onOpenAiTool
                  ? onOpenAiTool('research', aiInsights.firstMissingContactCompanyId)
                  : onNavigate('contacts')
              }
              className="text-left p-3.5 rounded-lg bg-[#FAFAF6] dark:bg-[#2A2B2F] border border-[#D6D5CE] dark:border-[#494A50] hover:border-[#252525] dark:hover:border-[#81808A] transition-colors cursor-pointer space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#171717] dark:text-[#F5F2E9]">
                  <span className="w-5 h-5 rounded bg-[#FFB8C8] border border-[#252525]/25 text-[#171717] flex items-center justify-center">
                    <UserSearch className="w-3 h-3" />
                  </span>
                  <span>Missing Contacts</span>
                </span>
                <span className="text-lg font-bold tabular-nums text-[#171717] dark:text-[#F5F2E9]">
                  {aiInsights.missingContactsCount}
                </span>
              </div>
              <p className="text-[11px] text-[#525252] dark:text-[#B8B5AC] leading-relaxed">
                {aiInsights.missingContactsCount > 0
                  ? 'Studios with no linked contact person or public email.'
                  : 'Every active company has a contact path ready.'}
              </p>
              <div className="text-[11px] font-semibold text-[#171717] dark:text-[#FFB8C8] inline-flex items-center gap-1 pt-0.5">
                <span>Find Decision-Makers</span>
                <ArrowRight className="w-3 h-3" />
              </div>
            </button>

            {/* 3. Promising Prospects */}
            <button
              type="button"
              onClick={() =>
                onOpenAiTool
                  ? onOpenAiTool('outreach', aiInsights.firstPromisingCompanyId)
                  : onNavigate('companies')
              }
              className="text-left p-3.5 rounded-lg bg-[#FAFAF6] dark:bg-[#2A2B2F] border border-[#D6D5CE] dark:border-[#494A50] hover:border-[#252525] dark:hover:border-[#81808A] transition-colors cursor-pointer space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#171717] dark:text-[#F5F2E9]">
                  <span className="w-5 h-5 rounded bg-[#B9E8A9] border border-[#252525]/25 text-[#171717] flex items-center justify-center">
                    <Sparkles className="w-3 h-3" />
                  </span>
                  <span>Promising Prospects</span>
                </span>
                <span className="text-lg font-bold tabular-nums text-[#171717] dark:text-[#F5F2E9]">
                  {aiInsights.promisingCount}
                </span>
              </div>
              <p className="text-[11px] text-[#525252] dark:text-[#B8B5AC] leading-relaxed">
                {aiInsights.promisingCount > 0
                  ? 'High-priority or warm studios ready for personalized outreach.'
                  : 'Mark top studios High Priority to queue outreach.'}
              </p>
              <div className="text-[11px] font-semibold text-[#171717] dark:text-[#B9E8A9] inline-flex items-center gap-1 pt-0.5">
                <span>Draft AI Outreach</span>
                <ArrowRight className="w-3 h-3" />
              </div>
            </button>

            {/* 4. Overdue Tasks & Follow-ups */}
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="text-left p-3.5 rounded-lg bg-[#FAFAF6] dark:bg-[#2A2B2F] border border-[#D6D5CE] dark:border-[#494A50] hover:border-[#252525] dark:hover:border-[#81808A] transition-colors cursor-pointer space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#171717] dark:text-[#F5F2E9]">
                  <span
                    className={`w-5 h-5 rounded border border-[#252525]/25 text-[#171717] flex items-center justify-center ${
                      aiInsights.overdueCount > 0 ? 'bg-[#FFB8C8]' : 'bg-[#FFE45C]'
                    }`}
                  >
                    {aiInsights.overdueCount > 0 ? (
                      <AlertCircle className="w-3 h-3" />
                    ) : (
                      <CheckCircle2 className="w-3 h-3" />
                    )}
                  </span>
                  <span>Overdue Actions</span>
                </span>
                <span
                  className={`text-lg font-bold tabular-nums ${
                    aiInsights.overdueCount > 0
                      ? 'text-[#B91C1C] dark:text-[#FFB8C8]'
                      : 'text-[#171717] dark:text-[#F5F2E9]'
                  }`}
                >
                  {aiInsights.overdueCount}
                </span>
              </div>
              <p className="text-[11px] text-[#525252] dark:text-[#B8B5AC] leading-relaxed">
                {aiInsights.overdueCount > 0
                  ? 'Overdue tasks and company follow-ups need immediate attention.'
                  : 'Zero overdue tasks or follow-ups right now.'}
              </p>
              <div className="text-[11px] font-semibold text-[#171717] dark:text-[#FFE45C] inline-flex items-center gap-1 pt-0.5">
                <span>Review Tasks</span>
                <ArrowRight className="w-3 h-3" />
              </div>
            </button>
          </div>
        </section>
      </div>

      {/* Upcoming Follow-ups + Job Opportunities Row */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Improved Upcoming Follow-ups with Overdue / Today / Upcoming Counters */}
        <section className="nb-card p-5 lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <StickyHeading color="pink">Upcoming Follow-ups</StickyHeading>
              <div className="flex flex-wrap items-center gap-1.5 text-xs tabular-nums">
                <span
                  className={`px-2 py-0.5 rounded-md font-semibold border ${
                    metrics.overdueTotal > 0
                      ? 'bg-[#FFB8C8] text-[#171717] border-[#252525]/25'
                      : 'bg-[#F3F2EC] dark:bg-[#2A2B2F] text-[#525252] dark:text-[#B8B5AC] border-[#D6D5CE] dark:border-[#494A50]'
                  }`}
                >
                  Overdue: {metrics.overdueTotal}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md font-semibold border ${
                    metrics.todayTotal > 0
                      ? 'bg-[#FFE45C] text-[#171717] border-[#252525]/25'
                      : 'bg-[#F3F2EC] dark:bg-[#2A2B2F] text-[#525252] dark:text-[#B8B5AC] border-[#D6D5CE] dark:border-[#494A50]'
                  }`}
                >
                  Today: {metrics.todayTotal}
                </span>
                <span className="px-2 py-0.5 rounded-md font-medium bg-[#A9D8FF]/45 dark:bg-[#A9D8FF]/15 text-[#171717] dark:text-[#A9D8FF] border border-[#252525]/15 dark:border-[#A9D8FF]/30">
                  Upcoming: {metrics.upcomingTotal}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="text-xs font-medium text-[#171717] dark:text-[#F5F2E9] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg hover:bg-[#F3F2EC] dark:hover:bg-[#2A2B2F] cursor-pointer"
            >
              <span>Tasks &amp; calendar</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {upcomingItems.length === 0 ? (
            <div className="py-5 px-4 bg-[#FAFAF6] dark:bg-[#2A2B2F] rounded-lg border border-dashed border-[#B8B6AE] dark:border-[#55545A] flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[#525252] dark:text-[#B8B5AC]">
                All clear—no overdue or scheduled follow-ups yet. Set a follow-up date on any studio or create a task.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('tasks')}
                className="text-xs font-semibold text-[#171717] dark:text-[#FFE45C] hover:underline cursor-pointer shrink-0"
              >
                Schedule task →
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#E5E4DC] dark:border-[#34353A] text-xs font-semibold text-[#525252] dark:text-[#B8B5AC]">
                    <th className="py-2 pr-3 font-semibold">Studio / Task</th>
                    <th className="py-2 pr-3 font-semibold">Due</th>
                    <th className="py-2 pr-3 font-semibold">Status</th>
                    <th className="py-2 font-semibold">Next Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECECE6] dark:divide-[#2F3035]">
                  {upcomingItems.map((row) => (
                    <tr
                      key={row.id}
                      onClick={() =>
                        row.kind === 'company' && row.company
                          ? onOpenCompany(row.company)
                          : onNavigate('tasks')
                      }
                      className="cursor-pointer hover:bg-[#FAFAF6] dark:hover:bg-[#2A2B2F] transition-colors"
                    >
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-[#171717] dark:text-[#F5F2E9] text-xs sm:text-sm truncate max-w-[200px]">
                          {row.title}
                        </div>
                        <div className="text-[11px] text-[#525252] dark:text-[#B8B5AC] truncate max-w-[200px]">
                          {row.kind === 'task' ? 'Task · ' : ''}
                          {row.subtitle}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <StatusTag tone={row.overdue ? 'danger' : row.isToday ? 'accent' : 'neutral'}>
                          {formatShortDate(row.dueDate)}
                          {row.overdue ? ' · Overdue' : row.isToday ? ' · Today' : ''}
                        </StatusTag>
                      </td>
                      <td className="py-2.5 pr-3 text-xs text-[#525252] dark:text-[#B8B5AC] whitespace-nowrap">
                        {row.status}
                      </td>
                      <td className="py-2.5 text-xs text-[#262626] dark:text-[#E7E4DC] max-w-[210px] truncate">
                        {row.action}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Improved Job Opportunities Snapshot */}
        <section className="nb-card p-5 lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <StickyHeading color="green">Job Opportunities</StickyHeading>
            <button
              type="button"
              onClick={() => onNavigate('jobs')}
              className="text-xs font-medium text-[#171717] dark:text-[#F5F2E9] inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[#F3F2EC] dark:hover:bg-[#2A2B2F] cursor-pointer"
            >
              <span>Manage jobs</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Highlighted 3-Count Summary Strip */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="p-3 rounded-lg bg-[#FAFAF6] dark:bg-[#2A2B2F] border border-[#D6D5CE] dark:border-[#494A50]">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#525252] dark:text-[#B8B5AC]">
                <span className="w-2 h-2 rounded-xs bg-[#FFE45C] border border-[#252525]/30" />
                <span>New Leads</span>
              </div>
              <div className="text-xl font-bold tabular-nums text-[#171717] dark:text-[#F5F2E9] mt-1">
                {jobSnapshot.newLeads}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-[#FAFAF6] dark:bg-[#2A2B2F] border border-[#D6D5CE] dark:border-[#494A50]">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#525252] dark:text-[#B8B5AC]">
                <span className="w-2 h-2 rounded-xs bg-[#B9E8A9] border border-[#252525]/30" />
                <span>Active</span>
              </div>
              <div className="text-xl font-bold tabular-nums text-[#171717] dark:text-[#F5F2E9] mt-1">
                {jobSnapshot.active}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-[#FAFAF6] dark:bg-[#2A2B2F] border border-[#D6D5CE] dark:border-[#494A50]">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#525252] dark:text-[#B8B5AC]">
                <span className="w-2 h-2 rounded-xs bg-[#A9D8FF] border border-[#252525]/30" />
                <span>India Remote</span>
              </div>
              <div className="text-xl font-bold tabular-nums text-[#171717] dark:text-[#F5F2E9] mt-1">
                {jobSnapshot.remoteIndia}
              </div>
            </div>
          </div>

          {/* Application Funnel Progress Bars */}
          <div className="space-y-3">
            {[
              { label: 'Confirmed active vacancies', val: jobSnapshot.verified, color: 'bg-[#FFE45C]' },
              { label: 'Applications submitted', val: jobSnapshot.applied, color: 'bg-[#A9D8FF]' },
              { label: 'Responses & interviews', val: jobSnapshot.responses, color: 'bg-[#B9E8A9]' },
              { label: 'Closed / rejected', val: jobSnapshot.closed, color: 'bg-[#FFB8C8]' },
            ].map((item) => {
              const pct =
                jobSnapshot.total > 0 ? Math.min(100, Math.round((item.val / jobSnapshot.total) * 100)) : 0;
              return (
                <div key={item.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#525252] dark:text-[#B8B5AC]">{item.label}</span>
                    <span className="font-semibold tabular-nums text-[#171717] dark:text-[#F5F2E9]">
                      {item.val}
                      <span className="font-normal text-[#737373] dark:text-[#8E8C84] ml-1">
                        / {jobSnapshot.total}
                      </span>
                    </span>
                  </div>
                  <div className="h-2 w-full bg-[#F3F2EC] dark:bg-[#2A2B2F] rounded-sm overflow-hidden border border-[#E5E4DC] dark:border-[#3D3E44]">
                    <div
                      className={`h-full rounded-[1px] ${item.color}`}
                      style={{ width: `${item.val > 0 ? Math.max(4, pct) : 0}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Priority Targets (Top 5) + Outreach Activity + Recent Activity Feed */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Priority Targets — Top 5 Most Important Companies to Contact */}
        <section className="nb-card p-5 lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="space-y-1">
              <StickyHeading color="yellow">Priority Targets</StickyHeading>
              <p className="text-xs text-[#525252] dark:text-[#B8B5AC]">
                Top 5 studios ranked by priority, warmth, and outreach urgency
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('companies')}
              className="text-xs font-medium text-[#171717] dark:text-[#F5F2E9] hover:underline cursor-pointer shrink-0"
            >
              View all →
            </button>
          </div>

          {priorityTargets.length === 0 ? (
            <div className="py-5 px-4 text-xs text-[#525252] dark:text-[#B8B5AC] bg-[#FAFAF6] dark:bg-[#2A2B2F] rounded-lg border border-dashed border-[#B8B6AE] dark:border-[#55545A]">
              No active companies yet. Add target studios to see ranked outreach priorities here.
            </div>
          ) : (
            <div className="divide-y divide-[#ECECE6] dark:divide-[#2F3035]">
              {priorityTargets.map((item, idx) => {
                const prio = item.company.igsPriority || 'Medium';
                const prioTone =
                  prio.toLowerCase() === 'high'
                    ? 'danger'
                    : prio.toLowerCase() === 'medium'
                      ? 'accent'
                      : 'neutral';
                return (
                  <button
                    key={item.company.id}
                    type="button"
                    onClick={() => onOpenCompany(item.company)}
                    className="w-full text-left py-2.5 hover:bg-[#FAFAF6] dark:hover:bg-[#2A2B2F] -mx-2 px-2 rounded-lg transition-colors cursor-pointer space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className="w-5 h-5 mt-0.5 rounded bg-[#F3F2EC] dark:bg-[#2A2B2F] border border-[#D6D5CE] dark:border-[#55545A] text-[11px] font-bold tabular-nums text-[#171717] dark:text-[#F5F2E9] flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#171717] dark:text-[#F5F2E9] truncate">
                            {item.company.name}
                          </div>
                          <div className="text-[11px] text-[#525252] dark:text-[#B8B5AC] truncate">
                            {[item.company.region || item.company.country, item.company.businessCategory]
                              .filter(Boolean)
                              .join(' · ') || 'Studio target'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <StatusTag tone={prioTone}>{prio}</StatusTag>
                        <StatusTag tone="neutral">{item.company.pipelineStage}</StatusTag>
                      </div>
                    </div>

                    <div className="pl-7 flex items-center justify-between gap-2 text-xs">
                      <span className="text-[#404040] dark:text-[#D5D2C8] truncate">
                        <span className="font-medium text-[#525252] dark:text-[#B8B5AC]">Next: </span>
                        {item.recommendedAction}
                      </span>
                      <span
                        className={`text-[11px] shrink-0 font-medium ${
                          item.hasContact
                            ? 'text-[#15803D] dark:text-[#B9E8A9]'
                            : 'text-[#B91C1C] dark:text-[#FFB8C8]'
                        }`}
                      >
                        {item.hasContact ? 'Contact ready' : 'No contact'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Outreach Activity Chart */}
        <section className="nb-card p-5 lg:col-span-3 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <StickyHeading color="blue">Outreach Activity</StickyHeading>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="text-xs font-medium text-[#525252] dark:text-[#B8B5AC] hover:text-[#171717] dark:hover:text-[#F5F2E9] cursor-pointer"
            >
              Analytics →
            </button>
          </div>
          {outreachTrendData.length === 0 ? (
            <div className="py-5 px-4 text-xs text-[#525252] dark:text-[#B8B5AC] bg-[#FAFAF6] dark:bg-[#2A2B2F] rounded-lg border border-dashed border-[#B8B6AE] dark:border-[#55545A]">
              Log outreach emails, calls, or LinkedIn messages to compare channel response rates.
            </div>
          ) : (
            <>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={outreachTrendData}
                    layout="vertical"
                    margin={{ top: 4, right: 12, left: 0, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--crm-divider)" />
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: 'var(--crm-muted)' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="channel"
                      width={72}
                      tick={{ fontSize: 11, fill: 'var(--crm-muted)' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'var(--crm-subtle)' }}
                      contentStyle={{
                        backgroundColor: 'var(--crm-surface)',
                        color: 'var(--crm-ink)',
                        borderRadius: '8px',
                        border: '1.5px solid var(--crm-border)',
                        fontSize: '12px',
                      }}
                      itemStyle={{ color: 'var(--crm-ink)' }}
                      labelStyle={{ color: 'var(--crm-muted)', fontWeight: 600 }}
                    />
                    <Bar dataKey="total" name="Logged" fill="#A9D8FF" radius={[0, 3, 3, 0]} barSize={12} />
                    <Bar dataKey="replies" name="Replies" fill="#B9E8A9" radius={[0, 3, 3, 0]} barSize={12} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="flex items-center gap-4 text-[11px] text-[#525252] dark:text-[#B8B5AC] pt-1 border-t border-[#E5E4DC] dark:border-[#34353A]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#A9D8FF] border border-[#252525]/30" />
                  <span>Logged ({outreachActivities.length})</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#B9E8A9] border border-[#252525]/30" />
                  <span>Replies ({metrics.repliesReceived})</span>
                </span>
              </div>
            </>
          )}
        </section>

        {/* Chronological Recent Activity Feed */}
        <section className="nb-card p-5 lg:col-span-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <StickyHeading color="green">Recent Activity</StickyHeading>
            <span className="text-xs text-[#525252] dark:text-[#B8B5AC]">Chronological feed</span>
          </div>

          {recentFeed.length === 0 ? (
            <div className="py-5 px-4 text-xs text-[#525252] dark:text-[#B8B5AC] bg-[#FAFAF6] dark:bg-[#2A2B2F] rounded-lg border border-dashed border-[#B8B6AE] dark:border-[#55545A]">
              Company, contact, outreach, and job updates will appear here in chronological order.
            </div>
          ) : (
            <div className="divide-y divide-[#ECECE6] dark:divide-[#2F3035] max-h-[300px] overflow-y-auto pr-1">
              {recentFeed.map((item) => (
                <div key={item.id} className="py-2.5 flex items-start justify-between gap-2.5 text-xs">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <StatusTag tone={feedTone(item.entityType)}>
                        {item.entityType.charAt(0).toUpperCase() + item.entityType.slice(1)}
                      </StatusTag>
                      <span className="font-semibold text-[#171717] dark:text-[#F5F2E9] truncate">
                        {item.title}
                      </span>
                    </div>
                    <p className="text-[#525252] dark:text-[#B8B5AC] leading-snug line-clamp-2">
                      {item.summary}
                    </p>
                  </div>
                  <span className="tabular-nums text-[11px] text-[#737373] dark:text-[#9D9A90] shrink-0 whitespace-nowrap pt-0.5">
                    {formatDateTime(item.at as string | { toDate?: () => Date } | null | undefined)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
