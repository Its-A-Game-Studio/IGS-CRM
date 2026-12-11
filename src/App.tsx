import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, signOutUser, testFirestoreConnection } from './lib/firebase';
import { apiRunAutomation, fetchAiStatus } from './lib/aiClient';
import {
  addWorkspaceMember,
  bulkUpdateCompanies,
  commitExcelImport,
  createAiApproval,
  createAiAutomation,
  createCompany,
  createContact,
  createJobOpportunity,
  createOutreachActivity,
  createTask,
  deleteAiAutomation,
  deleteCompany,
  deleteContact,
  deleteJobOpportunity,
  deleteOutreachActivity,
  deleteTask,
  deleteWorkspaceMember,
  fetchWorkspaceSnapshot,
  logAiUsage,
  recordAiAutomationRun,
  reviewAiApproval,
  toggleAiAutomation,
  undoImportBatch,
  updateCompany,
  updateContact,
  updateJobOpportunity,
  updateTask,
  updateUserProfile,
  updateWorkspaceMember,
  type BatchImportCommitInput,
  type WorkspaceSnapshot,
} from './lib/crmService';
import { isOverdueDate, todayIsoDate } from './lib/validators';
import {
  DEFAULT_OUTREACH_STAGES,
  type AiApprovalItem,
  type AiAutomation,
  type AiEngineStatus,
  type AiHubSubTab,
  type AiProviderId,
  type AiRunMeta,
  type AiWorkflowType,
  type AssistantActionProposal,
  type Company,
  type Contact,
  type DataAuditIssue,
  type DiscoveredCompany,
  type DiscoveredContact,
  type DiscoveredJob,
  type ImportHistoryRecord,
  type JobOpportunity,
  type NavTab,
  type OutreachActivity,
  type SavedView,
  type TaskItem,
  type WorkspaceMember,
  type WorkspaceRole,
} from './types/crm';
import { AppErrorBoundary } from './components/ui/NotebookPrimitives';
import { AuthGate } from './components/layout/AuthGate';
import { TopNav } from './components/layout/TopNav';
import { GlobalSearchModal } from './components/layout/GlobalSearchModal';
import { OverviewView } from './components/views/OverviewView';
import { CompaniesView } from './components/views/CompaniesView';
import { CompanyDetailView } from './components/views/CompanyDetailView';
import { ContactsView } from './components/views/ContactsView';
import { OutreachView } from './components/views/OutreachView';
import { JobsView } from './components/views/JobsView';
import { TasksView } from './components/views/TasksView';
import { AnalyticsView } from './components/views/AnalyticsView';
import { ImportExportView } from './components/views/ImportExportView';
import { SettingsView } from './components/views/SettingsView';
import { AiHubView } from './components/views/AiHubView';
import { HelpDocsView } from './components/views/HelpDocsView';
import { AiAssistantDrawer } from './components/ai/AiAssistantDrawer';
import { CompanyFormModal } from './components/modals/CompanyFormModal';

const AI_PROVIDER_STORAGE_KEY = 'igs_ai_default_provider';
const AI_MODEL_OVERRIDES_KEY = 'igs_ai_model_overrides';
const THEME_STORAGE_KEY = 'igs_crm_theme';
const VALID_AI_PROVIDERS: AiProviderId[] = ['auto', 'gemini', 'openai', 'anthropic', 'local', 'custom'];

function loadStoredTheme(): 'light' | 'dark' {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
    if (window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
  } catch {
    // ignore storage errors
  }
  return 'light';
}

function loadStoredAiProvider(): AiProviderId {
  try {
    const val = window.localStorage.getItem(AI_PROVIDER_STORAGE_KEY);
    if (val && VALID_AI_PROVIDERS.includes(val as AiProviderId)) return val as AiProviderId;
  } catch {
    // ignore storage errors
  }
  return 'auto';
}

function loadStoredModelOverrides(): Partial<Record<Exclude<AiProviderId, 'auto'>, string>> {
  try {
    const raw = window.localStorage.getItem(AI_MODEL_OVERRIDES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, string>;
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return {};
}

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function CrmWorkspace() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [bannerError, setBannerError] = useState('');
  const [toast, setToast] = useState('');

  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(loadStoredTheme);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // AI State
  const [aiStatus, setAiStatus] = useState<AiEngineStatus | null>(null);
  const [aiProvider, setAiProviderState] = useState<AiProviderId>(loadStoredAiProvider);
  const [modelOverrides, setModelOverrides] = useState<Partial<Record<Exclude<AiProviderId, 'auto'>, string>>>(
    loadStoredModelOverrides,
  );
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [aiHubContext, setAiHubContext] = useState<{ subTab?: AiHubSubTab; companyId?: string } | null>(null);

  const setAiProvider = useCallback((next: AiProviderId) => {
    setAiProviderState(next);
    try {
      window.localStorage.setItem(AI_PROVIDER_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleUpdateModelOverride = useCallback(
    (providerId: Exclude<AiProviderId, 'auto'>, model: string) => {
      setModelOverrides((prev) => {
        const trimmed = model.trim();
        const next = { ...prev };
        if (trimmed) {
          next[providerId] = trimmed;
        } else {
          delete next[providerId];
        }
        try {
          window.localStorage.setItem(AI_MODEL_OVERRIDES_KEY, JSON.stringify(next));
        } catch {
          // ignore storage errors
        }
        return next;
      });
    },
    [],
  );

  const handleResetModelOverrides = useCallback(() => {
    setModelOverrides({});
    try {
      window.localStorage.removeItem(AI_MODEL_OVERRIDES_KEY);
    } catch {
      // ignore storage errors
    }
  }, []);

  // Modals & Cross-view Prefills
  const [companyModalOpen, setCompanyModalOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState<Company | null>(null);
  const [prefillContactCompany, setPrefillContactCompany] = useState<Company | null>(null);
  const [prefillOutreachCompany, setPrefillOutreachCompany] = useState<Company | null>(null);
  const [prefillTaskCompany, setPrefillTaskCompany] = useState<Company | null>(null);
  const [companyInitialFilters, setCompanyInitialFilters] = useState<Record<string, string> | null>(null);
  const [jobInitialFilters, setJobInitialFilters] = useState<Record<string, string> | null>(null);
  const [taskInitialView, setTaskInitialView] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 3400);
  }, []);

  useEffect(() => {
    testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const refreshData = useCallback(async (u: User) => {
    setLoading(true);
    setBannerError('');
    try {
      const snap = await fetchWorkspaceSnapshot(u);
      setWorkspace(snap);
    } catch (err: unknown) {
      let msg = err instanceof Error ? err.message : 'Failed to load workspace.';
      try {
        const parsed = JSON.parse(msg);
        if (parsed?.error) msg = parsed.error;
      } catch {
        // plain error
      }
      setBannerError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authReady && user) {
      refreshData(user);
      fetchAiStatus()
        .then((status) => setAiStatus(status))
        .catch(() => {
          // AI status endpoint unavailable until server boots
        });
    } else if (authReady && !user) {
      setWorkspace(null);
      setSelectedCompanyId(null);
      setAiStatus(null);
    }
  }, [authReady, user, refreshData]);

  // Global Cmd/Ctrl + K shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const outreachStages = useMemo(
    () =>
      workspace?.profile.customOutreachStages?.length
        ? workspace.profile.customOutreachStages
        : [...DEFAULT_OUTREACH_STAGES],
    [workspace],
  );

  const overdueTaskCount = useMemo(() => {
    if (!workspace) return 0;
    return workspace.tasks.filter(
      (t) => t.status !== 'Completed' && t.status !== 'Cancelled' && isOverdueDate(t.dueDate),
    ).length;
  }, [workspace]);

  const pendingApprovalsCount = useMemo(() => {
    if (!workspace) return 0;
    return workspace.aiApprovals.filter((a) => a.status === 'Pending').length;
  }, [workspace]);

  const selectedCompany = useMemo(
    () => workspace?.companies.find((c) => c.id === selectedCompanyId) || null,
    [workspace, selectedCompanyId],
  );

  const openAiHubTool = useCallback((subTab: AiHubSubTab, companyId?: string) => {
    setSelectedCompanyId(null);
    setAiHubContext({ subTab, companyId });
    setActiveTab('ai-hub');
  }, []);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#FAFAF6] dark:bg-[#111214]">
        <div className="nb-card px-6 py-4 text-xs font-medium text-zinc-600 dark:text-zinc-300">
          Opening IGS Studio CRM...
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthGate theme={theme} onToggleTheme={toggleTheme} />;
  }

  const ownerId = workspace?.workspaceOwnerId || user.uid;
  const currentRole: WorkspaceRole = workspace?.currentRole || 'Admin';
  const defaultOwner = workspace?.profile.defaultOwnerName || user.displayName || 'IGS Team';
  const studioName = workspace?.profile.studioName || "IGS (It's a Game Studio)";
  const actorEmail = user.email || '';

  const handleRecordAiUsage = (feature: string, meta: AiRunMeta, summary: string, resultsCount: number) => {
    void logAiUsage(ownerId, {
      feature,
      provider: meta.provider,
      model: meta.model,
      status: 'Success',
      actorEmail,
      summary,
      estimatedTokens: meta.estimatedTokens,
      latencyMs: meta.latencyMs,
      resultsCount,
      sourceUrls: meta.sourceUrls || [],
    });
  };

  // ==================== CORE CRM HANDLERS (SHARED WORKSPACE OWNER) ====================

  const handleSaveCompany = async (data: Partial<Company>, existing?: Company | null) => {
    if (existing) {
      await updateCompany(ownerId, existing.id, existing, data);
      showToast(`Updated ${data.name || existing.name}`);
    } else {
      await createCompany(ownerId, data);
      showToast(`Added ${data.name}`);
    }
    await refreshData(user);
  };

  const handleQuickUpdateCompany = async (company: Company, patch: Partial<Company>) => {
    const prevCompanies = workspace?.companies;
    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            companies: prev.companies.map((c) => (c.id === company.id ? { ...c, ...patch } : c)),
          }
        : prev,
    );
    try {
      await updateCompany(ownerId, company.id, company, patch);
    } catch (err: unknown) {
      if (prevCompanies) {
        setWorkspace((prev) => (prev ? { ...prev, companies: prevCompanies } : prev));
      }
      setBannerError(err instanceof Error ? err.message : 'Failed to update company.');
    }
  };

  const handleBulkUpdateCompanies = async (
    ids: string[],
    patch: { pipelineStage?: string; outreachStatus?: string; igsPriority?: string; addTag?: string },
  ) => {
    if (!workspace) return;
    const map = new Map<string, Company>();
    workspace.companies.forEach((c) => map.set(c.id, c));
    await bulkUpdateCompanies(ownerId, ids, map, patch);
    showToast(`Updated ${ids.length} companies`);
    await refreshData(user);
  };

  const handleDeleteCompany = async (company: Company) => {
    const prevCompanies = workspace?.companies;
    setWorkspace((prev) =>
      prev ? { ...prev, companies: prev.companies.filter((c) => c.id !== company.id) } : prev,
    );
    setSelectedCompanyId(null);
    showToast(`Removed ${company.name}`);
    try {
      await deleteCompany(ownerId, company);
    } catch (err: unknown) {
      if (prevCompanies) {
        setWorkspace((prev) => (prev ? { ...prev, companies: prevCompanies } : prev));
      }
      setBannerError(err instanceof Error ? err.message : 'Failed to delete company.');
    }
  };

  const handleSaveContact = async (data: Partial<Contact>, existing?: Contact | null) => {
    if (existing) {
      await updateContact(ownerId, existing.id, existing, data);
      showToast(`Updated contact ${data.fullName || existing.fullName}`);
    } else {
      await createContact(ownerId, data);
      showToast(`Added contact ${data.fullName}`);
    }
    await refreshData(user);
  };

  const handleDeleteContact = async (contact: Contact) => {
    const prevContacts = workspace?.contacts;
    setWorkspace((prev) =>
      prev ? { ...prev, contacts: prev.contacts.filter((c) => c.id !== contact.id) } : prev,
    );
    showToast(`Removed contact ${contact.fullName}`);
    try {
      await deleteContact(ownerId, contact);
    } catch (err: unknown) {
      if (prevContacts) {
        setWorkspace((prev) => (prev ? { ...prev, contacts: prevContacts } : prev));
      }
      setBannerError(err instanceof Error ? err.message : 'Failed to delete contact.');
    }
  };

  const handleLogOutreach = async (
    data: Partial<OutreachActivity>,
    linkedCompany?: Company,
    nextOutreachStatus?: string,
  ) => {
    await createOutreachActivity(ownerId, data, linkedCompany, nextOutreachStatus);
    showToast(`Logged ${data.interactionType || 'interaction'} for ${data.companyName}`);
    await refreshData(user);
  };

  const handleDeleteOutreach = async (activity: OutreachActivity) => {
    const prevActivities = workspace?.outreachActivities;
    setWorkspace((prev) =>
      prev
        ? { ...prev, outreachActivities: prev.outreachActivities.filter((a) => a.id !== activity.id) }
        : prev,
    );
    showToast('Deleted interaction log');
    try {
      await deleteOutreachActivity(ownerId, activity);
    } catch (err: unknown) {
      if (prevActivities) {
        setWorkspace((prev) => (prev ? { ...prev, outreachActivities: prevActivities } : prev));
      }
      setBannerError(err instanceof Error ? err.message : 'Failed to delete interaction log.');
    }
  };

  const handleSaveJob = async (data: Partial<JobOpportunity>, existing?: JobOpportunity | null) => {
    if (existing) {
      await updateJobOpportunity(ownerId, existing.id, existing, data);
      showToast(`Updated job at ${data.companyName || existing.companyName}`);
    } else {
      await createJobOpportunity(ownerId, data);
      showToast(`Added job lead at ${data.companyName}`);
    }
    await refreshData(user);
  };

  const handleQuickUpdateJob = async (job: JobOpportunity, patch: Partial<JobOpportunity>) => {
    const prevJobs = workspace?.jobOpportunities;
    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            jobOpportunities: prev.jobOpportunities.map((j) =>
              j.id === job.id ? { ...j, ...patch } : j,
            ),
          }
        : prev,
    );
    try {
      await updateJobOpportunity(ownerId, job.id, job, patch);
    } catch (err: unknown) {
      if (prevJobs) {
        setWorkspace((prev) => (prev ? { ...prev, jobOpportunities: prevJobs } : prev));
      }
      setBannerError(err instanceof Error ? err.message : 'Failed to update job opportunity.');
    }
  };

  const handleDeleteJob = async (job: JobOpportunity) => {
    const prevJobs = workspace?.jobOpportunities;
    setWorkspace((prev) =>
      prev
        ? { ...prev, jobOpportunities: prev.jobOpportunities.filter((j) => j.id !== job.id) }
        : prev,
    );
    showToast('Removed job opportunity');
    try {
      await deleteJobOpportunity(ownerId, job);
    } catch (err: unknown) {
      if (prevJobs) {
        setWorkspace((prev) => (prev ? { ...prev, jobOpportunities: prevJobs } : prev));
      }
      setBannerError(err instanceof Error ? err.message : 'Failed to delete job opportunity.');
    }
  };

  const handleSaveTask = async (data: Partial<TaskItem>, existing?: TaskItem | null) => {
    if (existing) {
      await updateTask(ownerId, existing.id, existing, data);
      showToast(`Updated task "${data.title || existing.title}"`);
    } else {
      await createTask(ownerId, data);
      showToast(`Scheduled task "${data.title}"`);
    }
    await refreshData(user);
  };

  const handleQuickUpdateTask = async (task: TaskItem, patch: Partial<TaskItem>) => {
    const prevTasks = workspace?.tasks;
    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            tasks: prev.tasks.map((t) => (t.id === task.id ? { ...t, ...patch } : t)),
          }
        : prev,
    );
    try {
      await updateTask(ownerId, task.id, task, patch);
    } catch (err: unknown) {
      if (prevTasks) {
        setWorkspace((prev) => (prev ? { ...prev, tasks: prevTasks } : prev));
      }
      setBannerError(err instanceof Error ? err.message : 'Failed to update task.');
    }
  };

  const handleDeleteTask = async (task: TaskItem) => {
    const prevTasks = workspace?.tasks;
    setWorkspace((prev) =>
      prev ? { ...prev, tasks: prev.tasks.filter((t) => t.id !== task.id) } : prev,
    );
    showToast('Deleted task');
    try {
      await deleteTask(ownerId, task);
    } catch (err: unknown) {
      if (prevTasks) {
        setWorkspace((prev) => (prev ? { ...prev, tasks: prevTasks } : prev));
      }
      setBannerError(err instanceof Error ? err.message : 'Failed to delete task.');
    }
  };

  const handleCommitImport = async (input: BatchImportCommitInput) => {
    await commitExcelImport(ownerId, input);
    showToast(`Imported ${input.fileName}`);
    await refreshData(user);
  };

  const handleUndoImport = async (record: ImportHistoryRecord) => {
    const count = await undoImportBatch(ownerId, record);
    showToast(`Reverted ${count} records from ${record.fileName}`);
    await refreshData(user);
    return count;
  };

  const handleSaveCustomView = async (view: SavedView) => {
    if (!workspace) return;
    const nextViews = [...(workspace.profile.savedViews || []), view];
    await updateUserProfile(user.uid, { savedViews: nextViews });
    showToast(`Saved view "${view.name}"`);
    await refreshData(user);
  };

  const handleApplySavedView = (view: SavedView) => {
    setSelectedCompanyId(null);
    if (view.target === 'companies') {
      setCompanyInitialFilters(view.filters);
      setActiveTab('companies');
    } else if (view.target === 'jobs') {
      setJobInitialFilters(view.filters);
      setActiveTab('jobs');
    } else if (view.target === 'tasks') {
      setTaskInitialView(view.filters.view || 'all');
      setActiveTab('tasks');
    }
  };

  // ==================== AI HUB & ASSISTANT HANDLERS ====================

  const handleAddAiCompanies = async (items: DiscoveredCompany[]) => {
    const today = todayIsoDate();
    for (const c of items) {
      await createCompany(ownerId, {
        name: c.name,
        region: c.region,
        country: c.country,
        cityBase: c.cityBase,
        businessCategory: c.businessCategory,
        servicesMarket: c.servicesMarket,
        technologySkills: c.technologySkills,
        officialWebsite: c.officialWebsite,
        contactEnquiryPage: c.contactEnquiryPage,
        publicGeneralEmail: c.publicGeneralEmail,
        publicCareersHrEmail: c.publicCareersHrEmail,
        publicPhone: c.publicPhone,
        publicFounderLeader: c.publicFounderLeader,
        publicRole: c.publicRole,
        linkedinCompanySearch: c.linkedinCompanySearch,
        remoteFromIndiaStatus: c.remoteFromIndiaStatus,
        hiringEvidenceRole: c.hiringEvidenceRole,
        suggestedOutreachRoute: c.suggestedOutreachRoute,
        igsPriority: c.igsPriority || 'Medium',
        sourceVerificationUrl: c.sourceVerificationUrl,
        notes: c.notes,
        contactDataQuality: c.confidence === 'High' ? 'Verified' : 'Needs Verification',
        assignedOwner: defaultOwner,
        lastVerifiedDate: today,
        aiSourceUrls: c.sourceUrls || [],
        tags: ['AI-Discovered'],
      });
    }
    showToast(`Added ${items.length} discovered ${items.length === 1 ? 'company' : 'companies'} to CRM`);
    await refreshData(user);
  };

  const handleQueueAiCompanies = async (items: DiscoveredCompany[], sourceFeature: string) => {
    for (const c of items) {
      await createAiApproval(ownerId, {
        entityType: 'company',
        actionType: 'create_company',
        targetEntityId: '',
        targetEntityName: c.name,
        sourceFeature,
        summary: `Add discovered company ${c.name} (${c.country || 'Global'})`,
        proposedChanges: {
          name: c.name,
          region: c.region,
          country: c.country,
          cityBase: c.cityBase,
          businessCategory: c.businessCategory,
          servicesMarket: c.servicesMarket,
          technologySkills: c.technologySkills,
          officialWebsite: c.officialWebsite,
          publicGeneralEmail: c.publicGeneralEmail,
          publicCareersHrEmail: c.publicCareersHrEmail,
          publicFounderLeader: c.publicFounderLeader,
          igsPriority: c.igsPriority || 'Medium',
          sourceVerificationUrl: c.sourceVerificationUrl,
          notes: c.notes,
        },
        previousValues: {},
        sourceUrls: c.sourceUrls || [],
        confidence: c.confidence || 'Medium',
        requestedBy: actorEmail,
      });
    }
    showToast(`Queued ${items.length} ${items.length === 1 ? 'company' : 'companies'} for approval`);
    await refreshData(user);
  };

  const handleQueueCompanyResearch = async (
    company: Company,
    populatedFields: Record<string, string>,
    summary: string,
    sourceUrls: string[],
    confidence: string,
  ) => {
    const prevVals: Record<string, string> = {};
    for (const key of Object.keys(populatedFields)) {
      prevVals[key] = String((company as unknown as Record<string, unknown>)[key] || '');
    }
    await createAiApproval(ownerId, {
      entityType: 'company',
      actionType: 'update_company',
      targetEntityId: company.id,
      targetEntityName: company.name,
      sourceFeature: 'AI Company Research',
      summary: summary || `Update missing fields for ${company.name}`,
      proposedChanges: populatedFields,
      previousValues: prevVals,
      sourceUrls,
      confidence,
      requestedBy: actorEmail,
    });
    showToast(`Queued research update for ${company.name}`);
    await refreshData(user);
  };

  const handleAddAiContacts = async (company: Company, items: DiscoveredContact[]) => {
    const today = todayIsoDate();
    for (const cnt of items) {
      await createContact(ownerId, {
        companyId: company.id,
        companyName: company.name,
        fullName: cnt.fullName,
        designation: cnt.designation,
        department: cnt.department,
        contactType: cnt.contactType || 'Other',
        email: cnt.email,
        phone: cnt.phone,
        linkedinProfile: cnt.linkedinProfile,
        contactSource: cnt.contactSource || 'AI Contact Finder',
        relationshipStatus: 'New',
        notes: cnt.notes,
        lastVerifiedDate: today,
        aiSourceUrls: cnt.sourceUrls || [],
      });
    }
    showToast(`Added ${items.length} contacts for ${company.name}`);
    await refreshData(user);
  };

  const handleQueueAiContacts = async (company: Company, items: DiscoveredContact[]) => {
    for (const cnt of items) {
      await createAiApproval(ownerId, {
        entityType: 'contact',
        actionType: 'create_contact',
        targetEntityId: company.id,
        targetEntityName: `${cnt.fullName} (${company.name})`,
        sourceFeature: 'AI Contact Finder',
        summary: `Add ${cnt.fullName} — ${cnt.designation || cnt.contactType} at ${company.name}`,
        proposedChanges: {
          companyId: company.id,
          companyName: company.name,
          fullName: cnt.fullName,
          designation: cnt.designation,
          department: cnt.department,
          contactType: cnt.contactType,
          email: cnt.email,
          phone: cnt.phone,
          linkedinProfile: cnt.linkedinProfile,
          contactSource: cnt.contactSource,
          notes: cnt.notes,
        },
        previousValues: {},
        sourceUrls: cnt.sourceUrls || [],
        confidence: cnt.confidence || 'Medium',
        requestedBy: actorEmail,
      });
    }
    showToast(`Queued ${items.length} contacts for approval`);
    await refreshData(user);
  };

  const handleApplyAuditIssueFix = async (issue: DataAuditIssue) => {
    if (!workspace || !issue.suggestedValue) return;
    const today = todayIsoDate();
    if (issue.entityType === 'company') {
      const cmp = workspace.companies.find((c) => c.id === issue.entityId);
      if (!cmp) return;
      await updateCompany(ownerId, cmp.id, cmp, {
        [issue.field]: issue.suggestedValue,
        lastVerifiedDate: today,
        aiSourceUrls: Array.from(new Set([...(cmp.aiSourceUrls || []), ...(issue.sourceUrls || [])])).slice(0, 15),
      } as Partial<Company>);
      showToast(`Applied verified fix to ${cmp.name}`);
    } else {
      const cnt = workspace.contacts.find((c) => c.id === issue.entityId);
      if (!cnt) return;
      await updateContact(ownerId, cnt.id, cnt, {
        [issue.field]: issue.suggestedValue,
        lastVerifiedDate: today,
        aiSourceUrls: Array.from(new Set([...(cnt.aiSourceUrls || []), ...(issue.sourceUrls || [])])).slice(0, 15),
      } as Partial<Contact>);
      showToast(`Applied verified fix to ${cnt.fullName}`);
    }
    await refreshData(user);
  };

  const handleQueueAuditIssueFixes = async (issues: DataAuditIssue[]) => {
    for (const issue of issues) {
      if (!issue.suggestedValue) continue;
      await createAiApproval(ownerId, {
        entityType: issue.entityType,
        actionType: issue.entityType === 'company' ? 'update_company' : 'update_contact',
        targetEntityId: issue.entityId,
        targetEntityName: issue.entityName,
        sourceFeature: 'AI Data Updater',
        summary: issue.reason,
        proposedChanges: { [issue.field]: issue.suggestedValue },
        previousValues: { [issue.field]: issue.currentValue },
        sourceUrls: issue.sourceUrls || [],
        confidence: issue.severity === 'High' ? 'High' : 'Medium',
        requestedBy: actorEmail,
      });
    }
    showToast(`Queued ${issues.length} verified fix(es) for approval`);
    await refreshData(user);
  };

  const handleLogGeneratedOutreach = async (payload: {
    company: Company;
    contact?: Contact | null;
    channel: string;
    subject: string;
    message: string;
    nextAction: string;
    followUpDays: number;
  }) => {
    const followUpDate = addDaysIso(payload.followUpDays || 4);
    await createOutreachActivity(
      ownerId,
      {
        companyId: payload.company.id,
        companyName: payload.company.name,
        contactId: payload.contact?.id || '',
        contactName: payload.contact?.fullName || payload.company.publicFounderLeader || '',
        interactionType: payload.channel,
        dateTime: new Date().toISOString().slice(0, 16),
        subject: payload.subject,
        messageSummary: payload.message,
        responseReceived: false,
        outcome: 'Draft Logged via AI Outreach Assistant',
        nextAction: payload.nextAction,
        followUpDate,
      },
      payload.company,
    );
    showToast(`Logged AI outreach draft for ${payload.company.name}`);
    await refreshData(user);
  };

  const handleAddAiJobs = async (items: DiscoveredJob[]) => {
    const today = todayIsoDate();
    for (const j of items) {
      await createJobOpportunity(ownerId, {
        companyName: j.companyName,
        jobTitle: j.jobTitle,
        region: j.region,
        country: j.country,
        cityBase: j.cityBase,
        workMode: j.workMode || 'Remote',
        jobType: j.jobType || 'Full-time',
        employmentType: j.employmentType || 'Permanent',
        requiredSkills: j.requiredSkills,
        experienceRequired: j.experienceRequired,
        salaryRange: j.salaryRange,
        remoteFromIndiaStatus: j.remoteFromIndiaStatus,
        indiaEligibility: j.indiaEligibility,
        officialWebsite: j.officialWebsite,
        jobListingUrl: j.jobListingUrl,
        sourceVerificationUrl: j.sourceVerificationUrl,
        publicCareersHrEmail: j.publicCareersHrEmail,
        hiringEvidenceRole: j.hiringEvidenceRole,
        igsPriority: j.igsPriority || 'Medium',
        notes: j.notes,
        dateDiscovered: today,
        isVerifiedVacancy: j.expiryStatus === 'Active',
        expiryStatus: j.expiryStatus,
        lastVerifiedDate: today,
        aiSourceUrls: j.sourceUrls || [],
      });
    }
    showToast(`Added ${items.length} discovered job ${items.length === 1 ? 'opportunity' : 'opportunities'}`);
    await refreshData(user);
  };

  const handleQueueAiJobs = async (items: DiscoveredJob[]) => {
    for (const j of items) {
      await createAiApproval(ownerId, {
        entityType: 'job',
        actionType: 'create_job',
        targetEntityId: '',
        targetEntityName: `${j.jobTitle} — ${j.companyName}`,
        sourceFeature: 'AI Job Discovery',
        summary: `Add ${j.jobTitle} at ${j.companyName} (${j.workMode}, ${j.expiryStatus})`,
        proposedChanges: {
          companyName: j.companyName,
          jobTitle: j.jobTitle,
          country: j.country,
          workMode: j.workMode,
          requiredSkills: j.requiredSkills,
          remoteFromIndiaStatus: j.remoteFromIndiaStatus,
          jobListingUrl: j.jobListingUrl,
          expiryStatus: j.expiryStatus,
          notes: j.notes,
        },
        previousValues: {},
        sourceUrls: j.sourceUrls || [],
        confidence: j.expiryStatus === 'Active' ? 'High' : 'Medium',
        requestedBy: actorEmail,
      });
    }
    showToast(`Queued ${items.length} discovered jobs for approval`);
    await refreshData(user);
  };

  const handleCreateAutomation = async (input: {
    name: string;
    workflowType: AiWorkflowType;
    triggerType: 'scheduled' | 'manual' | 'on_new_company';
    schedule: 'Daily' | 'Weekly' | 'Bi-Weekly' | 'On Demand';
    requireApproval: boolean;
    config: Record<string, string>;
  }) => {
    await createAiAutomation(ownerId, {
      ...input,
      enabled: true,
      createdBy: actorEmail,
    });
    showToast(`Created automation "${input.name}"`);
    await refreshData(user);
  };

  const handleRunAutomationNow = async (automation: AiAutomation) => {
    if (!workspace) return { summary: 'Workspace unavailable.' };
    const result = await apiRunAutomation({
      workflowType: automation.workflowType,
      config: automation.config || {},
      requireApproval: automation.requireApproval,
      workspaceContext: {
        companies: workspace.companies.slice(0, 30).map((c) => ({
          id: c.id,
          name: c.name,
          country: c.country,
          officialWebsite: c.officialWebsite,
          publicGeneralEmail: c.publicGeneralEmail,
          contactDataQuality: c.contactDataQuality,
          pipelineStage: c.pipelineStage,
          outreachStatus: c.outreachStatus,
          nextFollowUpDate: c.nextFollowUpDate,
          nextAction: c.nextAction,
        })),
        contacts: workspace.contacts.slice(0, 20).map((c) => ({
          id: c.id,
          fullName: c.fullName,
          companyName: c.companyName,
          email: c.email,
        })),
        jobs: workspace.jobOpportunities.slice(0, 20).map((j) => ({
          id: j.id,
          companyName: j.companyName,
          jobTitle: j.jobTitle,
          jobListingUrl: j.jobListingUrl,
          applicationStatus: j.applicationStatus,
        })),
        tasks: workspace.tasks.slice(0, 20).map((t) => ({
          id: t.id,
          title: t.title,
          companyName: t.companyName,
          dueDate: t.dueDate,
          status: t.status,
          priority: t.priority,
        })),
        outreachCount: workspace.outreachActivities.length,
      },
      provider: aiProvider,
    });

    handleRecordAiUsage(
      `Automation: ${automation.name}`,
      result.meta,
      result.summary.slice(0, 200),
      result.proposedApprovals.length + result.autoTasks.length,
    );

    if (automation.requireApproval) {
      for (const prop of result.proposedApprovals) {
        await createAiApproval(ownerId, {
          entityType: prop.entityType,
          actionType: prop.actionType,
          targetEntityId: prop.targetEntityId,
          targetEntityName: prop.targetEntityName,
          sourceFeature: `Automation: ${automation.name}`,
          summary: prop.summary,
          proposedChanges: prop.proposedChanges,
          previousValues: prop.previousValues,
          sourceUrls: prop.sourceUrls,
          confidence: prop.confidence,
          requestedBy: actorEmail,
        });
      }
      for (const t of result.autoTasks) {
        await createAiApproval(ownerId, {
          entityType: 'task',
          actionType: 'create_task',
          targetEntityId: t.companyId,
          targetEntityName: t.title,
          sourceFeature: `Automation: ${automation.name}`,
          summary: t.description || `Create follow-up task: ${t.title}`,
          proposedChanges: {
            title: t.title,
            companyId: t.companyId,
            companyName: t.companyName,
            priority: t.priority,
            dueDate: t.dueDate,
            description: t.description,
          },
          previousValues: {},
          sourceUrls: [],
          confidence: 'High',
          requestedBy: actorEmail,
        });
      }
    } else {
      for (const t of result.autoTasks) {
        await createTask(ownerId, {
          title: t.title,
          companyId: t.companyId,
          companyName: t.companyName,
          priority: t.priority || 'Medium',
          dueDate: t.dueDate || addDaysIso(2),
          description: t.description,
          assignedTo: defaultOwner,
          status: 'To Do',
        });
      }
      for (const prop of result.proposedApprovals) {
        await createAiApproval(ownerId, {
          entityType: prop.entityType,
          actionType: prop.actionType,
          targetEntityId: prop.targetEntityId,
          targetEntityName: prop.targetEntityName,
          sourceFeature: `Automation: ${automation.name}`,
          summary: prop.summary,
          proposedChanges: prop.proposedChanges,
          previousValues: prop.previousValues,
          sourceUrls: prop.sourceUrls,
          confidence: prop.confidence,
          requestedBy: actorEmail,
        });
      }
    }

    await recordAiAutomationRun(automation, {
      status: 'Completed',
      summary: result.summary,
    });
    showToast(`Ran automation "${automation.name}"`);
    await refreshData(user);
    return { summary: result.summary, reportMarkdown: result.reportMarkdown };
  };

  const handleApproveAiChange = async (item: AiApprovalItem) => {
    if (!workspace) return;
    const today = todayIsoDate();
    const ch = item.proposedChanges || {};

    if (item.actionType === 'update_company' && item.targetEntityId) {
      const cmp = workspace.companies.find((c) => c.id === item.targetEntityId);
      if (cmp) {
        await updateCompany(ownerId, cmp.id, cmp, {
          ...(ch as Partial<Company>),
          lastVerifiedDate: today,
          aiSourceUrls: Array.from(new Set([...(cmp.aiSourceUrls || []), ...(item.sourceUrls || [])])).slice(0, 15),
        });
      }
    } else if (item.actionType === 'create_company') {
      await createCompany(ownerId, {
        ...(ch as Partial<Company>),
        name: ch.name || item.targetEntityName,
        assignedOwner: defaultOwner,
        lastVerifiedDate: today,
        aiSourceUrls: item.sourceUrls || [],
      });
    } else if (item.actionType === 'create_contact') {
      await createContact(ownerId, {
        ...(ch as Partial<Contact>),
        fullName: ch.fullName || item.targetEntityName,
        lastVerifiedDate: today,
        aiSourceUrls: item.sourceUrls || [],
      });
    } else if (item.actionType === 'update_contact' && item.targetEntityId) {
      const cnt = workspace.contacts.find((c) => c.id === item.targetEntityId);
      if (cnt) {
        await updateContact(ownerId, cnt.id, cnt, {
          ...(ch as Partial<Contact>),
          lastVerifiedDate: today,
        });
      }
    } else if (item.actionType === 'create_job') {
      await createJobOpportunity(ownerId, {
        ...(ch as Partial<JobOpportunity>),
        companyName: ch.companyName || item.targetEntityName,
        jobTitle: ch.jobTitle || item.targetEntityName,
        dateDiscovered: today,
        lastVerifiedDate: today,
        aiSourceUrls: item.sourceUrls || [],
      });
    } else if (item.actionType === 'create_task') {
      await createTask(ownerId, {
        title: ch.title || item.targetEntityName,
        companyId: ch.companyId || '',
        companyName: ch.companyName || '',
        priority: ch.priority || 'Medium',
        dueDate: ch.dueDate || addDaysIso(2),
        description: ch.description || item.summary,
        assignedTo: defaultOwner,
        status: 'To Do',
      });
    }

    await reviewAiApproval(ownerId, item, 'Approved', actorEmail);
    showToast(`Approved and applied change for ${item.targetEntityName}`);
    await refreshData(user);
  };

  const handleRejectAiChange = async (item: AiApprovalItem) => {
    await reviewAiApproval(ownerId, item, 'Rejected', actorEmail);
    showToast(`Rejected change for ${item.targetEntityName}`);
    await refreshData(user);
  };

  const handleExecuteAssistantAction = async (
    action: AssistantActionProposal,
    mode: 'apply' | 'queue',
  ) => {
    if (!workspace) return;
    const entityType =
      action.actionType === 'create_task'
        ? 'task'
        : action.actionType === 'create_contact'
          ? 'contact'
          : action.actionType === 'create_job'
            ? 'job'
            : 'company';

    if (mode === 'queue') {
      await createAiApproval(ownerId, {
        entityType,
        actionType: action.actionType,
        targetEntityId: action.targetEntityId || '',
        targetEntityName: action.targetEntityName,
        sourceFeature: 'AI CRM Assistant',
        summary: action.label,
        proposedChanges: action.payload || {},
        previousValues: {},
        sourceUrls: action.sourceUrls || [],
        confidence: 'Medium',
        requestedBy: actorEmail,
      });
      showToast(`Queued "${action.label}" for approval`);
      await refreshData(user);
      return;
    }

    const p = action.payload || {};
    if (action.actionType === 'create_task') {
      await createTask(ownerId, {
        title: p.title || action.label,
        companyId: p.companyId || action.targetEntityId || '',
        companyName: p.companyName || action.targetEntityName,
        priority: p.priority || 'Medium',
        dueDate: p.dueDate || addDaysIso(2),
        description: p.description || '',
        assignedTo: defaultOwner,
        status: 'To Do',
      });
    } else if (action.actionType === 'update_company' && action.targetEntityId) {
      const cmp = workspace.companies.find((c) => c.id === action.targetEntityId);
      if (cmp) {
        await updateCompany(ownerId, cmp.id, cmp, {
          ...(p as Partial<Company>),
          lastVerifiedDate: todayIsoDate(),
        });
      }
    } else if (action.actionType === 'create_company') {
      await createCompany(ownerId, {
        ...(p as Partial<Company>),
        name: p.name || action.targetEntityName,
        assignedOwner: defaultOwner,
        lastVerifiedDate: todayIsoDate(),
        aiSourceUrls: action.sourceUrls || [],
      });
    } else if (action.actionType === 'create_contact') {
      await createContact(ownerId, {
        ...(p as Partial<Contact>),
        fullName: p.fullName || action.targetEntityName,
        lastVerifiedDate: todayIsoDate(),
        aiSourceUrls: action.sourceUrls || [],
      });
    } else if (action.actionType === 'create_job') {
      await createJobOpportunity(ownerId, {
        ...(p as Partial<JobOpportunity>),
        companyName: p.companyName || action.targetEntityName,
        jobTitle: p.jobTitle || action.label,
        dateDiscovered: todayIsoDate(),
        aiSourceUrls: action.sourceUrls || [],
      });
    }
    showToast(`Executed: ${action.label}`);
    await refreshData(user);
  };

  return (
    <div className="min-h-screen flex flex-col">
      <TopNav
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          setSelectedCompanyId(null);
        }}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenAssistant={() => setAssistantOpen(true)}
        userEmail={actorEmail}
        userRole={currentRole}
        onSignOut={() => signOutUser()}
        overdueCount={overdueTaskCount}
        pendingApprovalsCount={pendingApprovalsCount}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-6">
        {bannerError && (
          <div className="mb-6 p-4 bg-[#FEF2F2] dark:bg-red-950/40 border border-[#FECACA] dark:border-red-900/60 rounded-xl text-xs font-medium text-[#B91C1C] dark:text-red-300 flex items-center justify-between gap-4">
            <span>{bannerError}</span>
            <button
              type="button"
              onClick={() => refreshData(user)}
              className="nb-btn px-3 py-1.5 bg-white dark:bg-[#2A2B2F] text-xs text-zinc-800 dark:text-zinc-200 font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {toast && (
          <div className="fixed bottom-5 right-5 z-50 bg-zinc-900 dark:bg-[#2A2B2F] text-white border border-zinc-800 dark:border-[#55545A] shadow-[0_12px_30px_-6px_rgba(24,24,27,0.3)] dark:shadow-[0_12px_30px_-6px_rgba(0,0,0,0.75)] rounded-xl px-4 py-2.5 text-xs font-medium flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#4ADE80]" />
            <span>{toast}</span>
          </div>
        )}

        {!workspace && loading ? (
          <div className="space-y-5" role="status" aria-live="polite" aria-label="Loading workspace">
            <div className="flex flex-col items-center justify-center gap-3 py-6">
              <div className="relative flex items-center justify-center w-24 h-24">
                <span
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full border-[3px] border-zinc-200 dark:border-[#3A3B40] border-t-[#FFE45C] animate-spin"
                />
                <img
                  src={`${import.meta.env.BASE_URL}brand/igs-logo.png`}
                  alt=""
                  className="w-14 h-auto object-contain animate-pulse rounded bg-[#18191C] p-1.5"
                />
              </div>
              <p className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC]">Loading your workspace…</p>
            </div>
            <div className="h-14 bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] rounded-xl animate-pulse" />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="h-28 bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] rounded-xl animate-pulse"
                />
              ))}
            </div>
          </div>
        ) : workspace ? (
          selectedCompany ? (
            <CompanyDetailView
              company={selectedCompany}
              contacts={workspace.contacts.filter((c) => c.companyId === selectedCompany.id)}
              activities={workspace.outreachActivities.filter((a) => a.companyId === selectedCompany.id)}
              jobs={workspace.jobOpportunities.filter((j) => j.companyId === selectedCompany.id)}
              tasks={workspace.tasks.filter((t) => t.companyId === selectedCompany.id)}
              outreachStages={outreachStages}
              onBack={() => setSelectedCompanyId(null)}
              onEditCompany={(cmp) => {
                setEditingCompany(cmp);
                setCompanyModalOpen(true);
              }}
              onQuickUpdateCompany={handleQuickUpdateCompany}
              onDeleteCompany={handleDeleteCompany}
              onAddContactForCompany={(cmp) => {
                setPrefillContactCompany(cmp);
                setSelectedCompanyId(null);
                setActiveTab('contacts');
              }}
              onLogOutreachForCompany={(cmp) => {
                setPrefillOutreachCompany(cmp);
                setSelectedCompanyId(null);
                setActiveTab('outreach');
              }}
              onScheduleTaskForCompany={(cmp) => {
                setPrefillTaskCompany(cmp);
                setSelectedCompanyId(null);
                setActiveTab('tasks');
              }}
              onOpenAiTool={(subTab, cid) => openAiHubTool(subTab, cid)}
            />
          ) : activeTab === 'overview' ? (
            <OverviewView
              companies={workspace.companies}
              contacts={workspace.contacts}
              outreachActivities={workspace.outreachActivities}
              jobs={workspace.jobOpportunities}
              tasks={workspace.tasks}
              activityLogs={workspace.activityLogs}
              onNavigate={(tab) => setActiveTab(tab)}
              onOpenCompany={(cmp) => setSelectedCompanyId(cmp.id)}
              onOpenNewCompany={() => {
                setEditingCompany(null);
                setCompanyModalOpen(true);
              }}
              onOpenAiTool={(subTab, cid) => openAiHubTool(subTab, cid)}
            />
          ) : activeTab === 'companies' ? (
            <CompaniesView
              companies={workspace.companies}
              outreachStages={outreachStages}
              customSavedViews={workspace.profile.savedViews || []}
              initialFilters={companyInitialFilters}
              onClearInitialFilters={() => setCompanyInitialFilters(null)}
              onSelectCompany={(cmp) => setSelectedCompanyId(cmp.id)}
              onOpenNewCompany={() => {
                setEditingCompany(null);
                setCompanyModalOpen(true);
              }}
              onQuickUpdateCompany={handleQuickUpdateCompany}
              onBulkUpdate={handleBulkUpdateCompanies}
              onSaveCustomView={handleSaveCustomView}
              onNavigateImport={() => setActiveTab('import-export')}
              onOpenAiDiscover={() => openAiHubTool('discover')}
            />
          ) : activeTab === 'contacts' ? (
            <ContactsView
              contacts={workspace.contacts}
              companies={workspace.companies}
              prefillCompany={prefillContactCompany}
              onClearPrefill={() => setPrefillContactCompany(null)}
              onSaveContact={handleSaveContact}
              onDeleteContact={handleDeleteContact}
              onOpenCompany={(cmp) => setSelectedCompanyId(cmp.id)}
            />
          ) : activeTab === 'outreach' ? (
            <OutreachView
              companies={workspace.companies}
              contacts={workspace.contacts}
              activities={workspace.outreachActivities}
              outreachStages={outreachStages}
              prefillCompany={prefillOutreachCompany}
              onClearPrefill={() => setPrefillOutreachCompany(null)}
              onLogOutreach={handleLogOutreach}
              onDeleteOutreach={handleDeleteOutreach}
              onQuickUpdateCompanyStage={(cmp, stage) =>
                handleQuickUpdateCompany(cmp, { outreachStatus: stage })
              }
              onOpenCompany={(cmp) => setSelectedCompanyId(cmp.id)}
              onOpenAiOutreach={(cid) => openAiHubTool('outreach', cid)}
            />
          ) : activeTab === 'jobs' ? (
            <JobsView
              jobs={workspace.jobOpportunities}
              companies={workspace.companies}
              initialFilters={jobInitialFilters}
              onClearInitialFilters={() => setJobInitialFilters(null)}
              onSaveJob={handleSaveJob}
              onQuickUpdateJob={handleQuickUpdateJob}
              onDeleteJob={handleDeleteJob}
              onOpenAiJobDiscovery={() => openAiHubTool('jobs')}
            />
          ) : activeTab === 'tasks' ? (
            <TasksView
              tasks={workspace.tasks}
              companies={workspace.companies}
              contacts={workspace.contacts}
              jobs={workspace.jobOpportunities}
              defaultOwner={defaultOwner}
              prefillCompany={prefillTaskCompany}
              initialView={taskInitialView}
              onClearPrefill={() => {
                setPrefillTaskCompany(null);
                setTaskInitialView(null);
              }}
              onSaveTask={handleSaveTask}
              onQuickUpdateTask={handleQuickUpdateTask}
              onDeleteTask={handleDeleteTask}
              onOpenCompany={(company) => setSelectedCompanyId(company.id)}
              onBrowseCompanies={() => setActiveTab('companies')}
              onOpenAiOutreach={(companyId) => openAiHubTool('outreach', companyId)}
            />
          ) : activeTab === 'analytics' ? (
            <AnalyticsView
              companies={workspace.companies}
              contacts={workspace.contacts}
              activities={workspace.outreachActivities}
              jobs={workspace.jobOpportunities}
              tasks={workspace.tasks}
            />
          ) : activeTab === 'ai-hub' ? (
            <AiHubView
              initialContext={aiHubContext}
              onClearInitialContext={() => setAiHubContext(null)}
              companies={workspace.companies}
              contacts={workspace.contacts}
              activities={workspace.outreachActivities}
              jobs={workspace.jobOpportunities}
              approvals={workspace.aiApprovals}
              automations={workspace.aiAutomations}
              usageLogs={workspace.aiUsageLogs}
              studioName={studioName}
              senderName={defaultOwner}
              userRole={currentRole}
              provider={aiProvider}
              onChangeProvider={setAiProvider}
              aiStatus={aiStatus}
              onOpenAssistant={() => setAssistantOpen(true)}
              onOpenHelpDocs={() => {
                setSelectedCompanyId(null);
                setActiveTab('help-docs');
              }}
              onAddCompanies={handleAddAiCompanies}
              onQueueCompanies={handleQueueAiCompanies}
              onApplyCompanyPatch={async (cmp, patch) => {
                await handleQuickUpdateCompany(cmp, patch);
                showToast(`Updated ${cmp.name} with verified research`);
              }}
              onQueueCompanyResearch={handleQueueCompanyResearch}
              onAddContacts={handleAddAiContacts}
              onQueueContacts={handleQueueAiContacts}
              onApplyIssueFix={handleApplyAuditIssueFix}
              onQueueIssueFixes={handleQueueAuditIssueFixes}
              onLogGeneratedOutreach={handleLogGeneratedOutreach}
              onAddJobs={handleAddAiJobs}
              onQueueJobs={handleQueueAiJobs}
              onCreateAutomation={handleCreateAutomation}
              onToggleAutomation={async (aut) => {
                await toggleAiAutomation(aut.id, !aut.enabled);
                showToast(`${aut.enabled ? 'Paused' : 'Enabled'} "${aut.name}"`);
                await refreshData(user);
              }}
              onDeleteAutomation={async (aut) => {
                await deleteAiAutomation(aut.id);
                showToast(`Deleted "${aut.name}"`);
                await refreshData(user);
              }}
              onRunAutomationNow={handleRunAutomationNow}
              onApproveChange={handleApproveAiChange}
              onRejectChange={handleRejectAiChange}
              onRecordUsage={handleRecordAiUsage}
            />
          ) : activeTab === 'import-export' ? (
            <ImportExportView
              companies={workspace.companies}
              contacts={workspace.contacts}
              activities={workspace.outreachActivities}
              jobs={workspace.jobOpportunities}
              tasks={workspace.tasks}
              importHistory={workspace.importHistory}
              defaultOwner={defaultOwner}
              onCommitImport={handleCommitImport}
              onUndoImport={handleUndoImport}
            />
          ) : activeTab === 'help-docs' ? (
            <HelpDocsView
              aiStatus={aiStatus}
              activeProvider={aiProvider}
              onChangeProvider={(p) => {
                setAiProvider(p);
                showToast(`Default AI engine set to ${p === 'auto' ? 'Auto (Best Available)' : p.toUpperCase()}`);
              }}
              modelOverrides={modelOverrides}
              onUpdateModelOverride={(providerId, model) => {
                handleUpdateModelOverride(providerId, model);
                showToast(model.trim() ? `Saved ${providerId} model override: ${model.trim()}` : `Reset ${providerId} to server default`);
              }}
              onResetModelOverrides={() => {
                handleResetModelOverrides();
                showToast('Reset all model overrides to server defaults');
              }}
              onRefreshAiStatus={async () => {
                try {
                  const status = await fetchAiStatus();
                  setAiStatus(status);
                  showToast('Refreshed live AI provider status');
                } catch {
                  showToast('Could not reach AI status endpoint');
                }
              }}
              onNavigate={(tab) => {
                setSelectedCompanyId(null);
                setActiveTab(tab);
              }}
            />
          ) : (
            <SettingsView
              profile={workspace.profile}
              currentRole={currentRole}
              workspaceMembers={workspace.workspaceMembers}
              aiStatus={aiStatus}
              onSaveProfile={async (patch) => {
                await updateUserProfile(user.uid, patch);
                await refreshData(user);
              }}
              onAddMember={async (input) => {
                await addWorkspaceMember(ownerId, { ...input, addedBy: actorEmail });
                showToast(`Added ${input.memberEmail} as ${input.role}`);
                await refreshData(user);
              }}
              onUpdateMemberRole={async (member: WorkspaceMember, role: WorkspaceRole) => {
                await updateWorkspaceMember(ownerId, member, { role });
                showToast(`Updated ${member.memberEmail} to ${role}`);
                await refreshData(user);
              }}
              onRemoveMember={async (member: WorkspaceMember) => {
                await deleteWorkspaceMember(ownerId, member);
                showToast(`Removed ${member.memberEmail}`);
                await refreshData(user);
              }}
              onOpenHelpDocs={() => {
                setSelectedCompanyId(null);
                setActiveTab('help-docs');
              }}
            />
          )
        ) : null}
      </main>

      <footer className="w-full px-4 sm:px-6 lg:px-8 py-5 border-t border-zinc-200 dark:border-[#3A3B40] flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-[#B8B5AC]">
        <span>{studioName} · Client &amp; Job CRM</span>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => {
              setSelectedCompanyId(null);
              setActiveTab('help-docs');
            }}
            className="text-xs font-medium text-zinc-600 dark:text-[#B8B5AC] hover:text-zinc-950 dark:hover:text-zinc-100 underline underline-offset-2 cursor-pointer"
          >
            Help &amp; AI Setup Docs
          </button>
          <span className="font-mono-tabular text-[11px] text-zinc-400 dark:text-zinc-500">
            Press ⌘K / Ctrl+K for global search
          </span>
        </div>
      </footer>

      {/* Shared Company Create/Edit Modal */}
      <CompanyFormModal
        open={companyModalOpen}
        onClose={() => {
          setCompanyModalOpen(false);
          setEditingCompany(null);
        }}
        initialCompany={editingCompany}
        outreachStages={outreachStages}
        defaultOwner={defaultOwner}
        onSave={handleSaveCompany}
      />

      {/* Global Search Modal */}
      {workspace && (
        <GlobalSearchModal
          open={searchOpen}
          onClose={() => setSearchOpen(false)}
          companies={workspace.companies}
          contacts={workspace.contacts}
          jobs={workspace.jobOpportunities}
          tasks={workspace.tasks}
          customSavedViews={workspace.profile.savedViews || []}
          onOpenCompany={(cmp) => setSelectedCompanyId(cmp.id)}
          onOpenContact={() => {
            setSelectedCompanyId(null);
            setActiveTab('contacts');
          }}
          onOpenJob={() => {
            setSelectedCompanyId(null);
            setActiveTab('jobs');
          }}
          onOpenTask={() => {
            setSelectedCompanyId(null);
            setActiveTab('tasks');
          }}
          onApplySavedView={handleApplySavedView}
        />
      )}

      {/* Global Conversational AI CRM Assistant Drawer */}
      {workspace && (
        <AiAssistantDrawer
          open={assistantOpen}
          onClose={() => setAssistantOpen(false)}
          studioName={studioName}
          userRole={currentRole}
          provider={aiProvider}
          onChangeProvider={setAiProvider}
          aiStatus={aiStatus}
          companies={workspace.companies}
          contacts={workspace.contacts}
          outreachActivities={workspace.outreachActivities}
          jobs={workspace.jobOpportunities}
          tasks={workspace.tasks}
          pendingApprovalsCount={pendingApprovalsCount}
          onExecuteAction={handleExecuteAssistantAction}
          onNavigate={(tab) => {
            setSelectedCompanyId(null);
            setActiveTab(tab);
          }}
          onRecordUsage={handleRecordAiUsage}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <CrmWorkspace />
    </AppErrorBoundary>
  );
}
