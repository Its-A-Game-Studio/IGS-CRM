import { auth } from './firebase';
import type {
  AiEngineStatus,
  AiProviderId,
  AiRunMeta,
  AssistantActionProposal,
  AutomationExecutionResult,
  DataAuditIssue,
  DiscoveredCompany,
  DiscoveredContact,
  DiscoveredJob,
  SimilarCompanyResult,
} from '../types/crm';

const MODEL_OVERRIDES_STORAGE_KEY = 'igs_ai_model_overrides';

function resolveClientModelOverride(url: string, body?: BodyInit | null): string | undefined {
  if (url === '/api/ai/test-provider' || typeof window === 'undefined') return undefined;
  try {
    const raw = window.localStorage.getItem(MODEL_OVERRIDES_STORAGE_KEY);
    if (!raw) return undefined;
    const overrides = JSON.parse(raw) as Record<string, string>;
    let provider: string | undefined;
    if (typeof body === 'string') {
      const parsed = JSON.parse(body) as { provider?: string };
      provider = parsed.provider;
    }
    if (!provider || provider === 'auto') return undefined;
    const candidate = overrides[provider];
    return typeof candidate === 'string' && candidate.trim() ? candidate.trim() : undefined;
  } catch {
    return undefined;
  }
}

async function authedFetch<T>(url: string, options?: RequestInit): Promise<T> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to use AI features.');
  }
  const token = await user.getIdToken();
  const modelOverride = resolveClientModelOverride(url, options?.body);
  // Optional: point AI calls at a separately hosted backend (GitHub Pages is static-only).
  const apiBase = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '').replace(/\/$/, '');
  const resp = await fetch(`${apiBase}${url}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(modelOverride ? { 'X-AI-Model-Override': modelOverride } : {}),
      ...(options?.headers || {}),
    },
  });

  const text = await resp.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    throw new Error(resp.ok ? 'Invalid JSON response from server.' : `Server error (${resp.status}).`);
  }

  if (!resp.ok) {
    throw new Error(typeof parsed.error === 'string' ? parsed.error : `AI request failed (${resp.status}).`);
  }

  return parsed as T;
}

export async function fetchAiStatus(): Promise<AiEngineStatus> {
  const res = await authedFetch<{ status: AiEngineStatus }>('/api/ai/status', { method: 'GET' });
  return res.status;
}

export async function apiTestAiProvider(payload: {
  provider: AiProviderId;
  modelOverride?: string;
}): Promise<{
  ok: boolean;
  provider: string;
  model: string;
  latencyMs: number;
  reply: string;
}> {
  return authedFetch('/api/ai/test-provider', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function apiDiscoverCompanies(payload: {
  industry: string;
  location: string;
  services: string;
  keywords: string;
  count?: number;
  existingNames?: string[];
  provider?: AiProviderId;
}): Promise<{ companies: DiscoveredCompany[]; meta: AiRunMeta }> {
  return authedFetch('/api/ai/discover-companies', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function apiFindSimilarCompanies(payload: {
  companyName: string;
  existingContext?: Record<string, string>;
  locationPreference?: string;
  count?: number;
  existingNames?: string[];
  provider?: AiProviderId;
}): Promise<{
  seedAnalysis: {
    companyName: string;
    industry: string;
    services: string;
    technologies: string;
    businessModel: string;
  };
  similarCompanies: SimilarCompanyResult[];
  meta: AiRunMeta;
}> {
  return authedFetch('/api/ai/similar-companies', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function apiResearchCompany(payload: {
  company: Record<string, string>;
  provider?: AiProviderId;
}): Promise<{
  summary: string;
  populatedFields: Record<string, string>;
  sourceUrls: string[];
  confidence: 'High' | 'Medium' | 'Low';
  lastVerifiedDate: string;
  meta: AiRunMeta;
}> {
  return authedFetch('/api/ai/research-company', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function apiFindContacts(payload: {
  companyName: string;
  officialWebsite?: string;
  country?: string;
  targetRoles?: string[];
  provider?: AiProviderId;
}): Promise<{ contacts: DiscoveredContact[]; meta: AiRunMeta }> {
  return authedFetch('/api/ai/find-contacts', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function apiVerifyData(payload: {
  companies: Array<Record<string, string>>;
  contacts: Array<Record<string, string>>;
  deepWebCheck?: boolean;
  provider?: AiProviderId;
}): Promise<{
  issues: DataAuditIssue[];
  checkedCompanies: number;
  checkedContacts: number;
  lastVerifiedDate: string;
  meta: AiRunMeta;
}> {
  return authedFetch('/api/ai/verify-data', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function apiGenerateOutreach(payload: {
  company: Record<string, string>;
  contact?: Record<string, string> | null;
  recentHistory?: Array<{
    dateTime: string;
    interactionType: string;
    subject: string;
    messageSummary: string;
    outcome: string;
  }>;
  channel: 'Email' | 'LinkedIn' | 'Proposal' | 'Follow-up';
  tone?: string;
  goal?: string;
  studioName?: string;
  senderName?: string;
  provider?: AiProviderId;
}): Promise<{
  subject: string;
  message: string;
  suggestedFollowUpAction: string;
  suggestedFollowUpDays: number;
  talkingPoints: string[];
  meta: AiRunMeta;
}> {
  return authedFetch('/api/ai/generate-outreach', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function apiDiscoverJobs(payload: {
  keywords: string;
  skills?: string;
  location?: string;
  indiaRemoteOnly?: boolean;
  count?: number;
  existingJobs?: Array<{ companyName: string; jobTitle: string; jobListingUrl: string }>;
  provider?: AiProviderId;
}): Promise<{ jobs: DiscoveredJob[]; meta: AiRunMeta }> {
  return authedFetch('/api/ai/discover-jobs', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function apiRunAutomation(payload: {
  workflowType: string;
  config: Record<string, string>;
  requireApproval: boolean;
  workspaceContext: {
    companies: Array<Record<string, string>>;
    contacts: Array<Record<string, string>>;
    jobs: Array<Record<string, string>>;
    tasks: Array<Record<string, string>>;
    outreachCount: number;
  };
  provider?: AiProviderId;
}): Promise<AutomationExecutionResult> {
  return authedFetch('/api/ai/run-automation', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function apiAskCrmAssistant(payload: {
  message: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  workspaceSummary: {
    studioName: string;
    userRole: string;
    counts: {
      companies: number;
      contacts: number;
      outreach: number;
      jobs: number;
      tasks: number;
      pendingApprovals: number;
    };
    companies: Array<Record<string, string>>;
    contacts: Array<Record<string, string>>;
    jobs: Array<Record<string, string>>;
    tasks: Array<Record<string, string>>;
  };
  useWebSearch?: boolean;
  provider?: AiProviderId;
}): Promise<{
  reply: string;
  proposedActions: AssistantActionProposal[];
  sourceUrls: string[];
  meta: AiRunMeta;
}> {
  return authedFetch('/api/ai/assistant', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
