import type { Timestamp } from 'firebase/firestore';

export type NavTab =
  | 'overview'
  | 'companies'
  | 'contacts'
  | 'outreach'
  | 'jobs'
  | 'tasks'
  | 'analytics'
  | 'ai-hub'
  | 'import-export'
  | 'settings'
  | 'help-docs';

export const BUSINESS_PIPELINE_STAGES = [
  'New Lead',
  'Researching',
  'Ready to Contact',
  'Contacted',
  'Follow-up Required',
  'Replied',
  'Interested',
  'Negotiation',
  'Converted',
  'Not Interested',
  'Archived',
] as const;

export type BusinessPipelineStage = (typeof BUSINESS_PIPELINE_STAGES)[number];

export const DEFAULT_OUTREACH_STAGES = [
  'Not Contacted',
  'Researching',
  'Ready to Contact',
  'Email Sent',
  'LinkedIn Contacted',
  'Phone Contacted',
  'Follow-up Due',
  'Replied',
  'Interested',
  'Meeting Scheduled',
  'Proposal Sent',
  'Negotiation',
  'Client Won',
  'Not Interested',
  'No Response',
  'Archived',
] as const;

export const CONTACT_TYPES = [
  'Founder',
  'CEO',
  'HR / Recruiter',
  'Hiring Manager',
  'Business Development',
  'Project Manager',
  'General Enquiry',
  'Other',
] as const;

export const INTERACTION_TYPES = [
  'Email',
  'Phone Call',
  'LinkedIn',
  'WhatsApp',
  'Meeting',
  'Website Enquiry',
  'Other',
] as const;

export const JOB_PIPELINE_STAGES = [
  'Discovered',
  'To Research',
  'Suitable',
  'Ready to Apply',
  'Applied',
  'Recruiter Contacted',
  'Assessment',
  'Interview Scheduled',
  'Interview Completed',
  'Offer Received',
  'Rejected',
  'Withdrawn',
  'Closed',
] as const;

export const TASK_STATUSES = [
  'To Do',
  'In Progress',
  'Waiting',
  'Completed',
  'Cancelled',
] as const;

export const PRIORITY_LEVELS = ['High', 'Medium', 'Low'] as const;
export const DATA_QUALITY_LEVELS = ['Verified', 'Good', 'Partial', 'Needs Verification', 'Missing'] as const;
export const WORK_MODES = ['Remote', 'Hybrid', 'On-site', 'Unclear'] as const;

export interface SavedView {
  id: string;
  name: string;
  target: 'companies' | 'jobs' | 'tasks';
  filters: Record<string, string>;
}

export const BUILTIN_SAVED_VIEWS: SavedView[] = [
  {
    id: 'preset-high-priority-india',
    name: 'High Priority Indian Companies',
    target: 'companies',
    filters: { country: 'India', priority: 'High' },
  },
  {
    id: 'preset-hiring-unity',
    name: 'Companies Hiring Unity Developers',
    target: 'companies',
    filters: { tech: 'Unity' },
  },
  {
    id: 'preset-arvr-india',
    name: 'AR/VR Companies in India',
    target: 'companies',
    filters: { country: 'India', search: 'AR' },
  },
  {
    id: 'preset-verified-emails',
    name: 'Companies With Verified Emails',
    target: 'companies',
    filters: { quality: 'Verified' },
  },
  {
    id: 'preset-not-contacted',
    name: 'Companies Not Yet Contacted',
    target: 'companies',
    filters: { outreachStatus: 'Not Contacted' },
  },
  {
    id: 'preset-interested-clients',
    name: 'Interested Potential Clients',
    target: 'companies',
    filters: { outreachStatus: 'Interested' },
  },
  {
    id: 'preset-remote-unity-india',
    name: 'Remote Unity Jobs in India',
    target: 'jobs',
    filters: { search: 'Unity', indiaOnly: 'yes' },
  },
  {
    id: 'preset-overdue-followups',
    name: 'Overdue Follow-ups',
    target: 'tasks',
    filters: { view: 'overdue' },
  },
];

export interface UserProfile {
  id: string;
  ownerId: string;
  email: string;
  displayName: string;
  studioName: string;
  defaultOwnerName: string;
  customOutreachStages: string[];
  savedViews: SavedView[];
  readmeNotes: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Company {
  id: string;
  ownerId: string;
  name: string;
  normalizedName: string;
  region: string;
  country: string;
  cityBase: string;
  businessCategory: string;
  servicesMarket: string;
  technologySkills: string;
  officialWebsite: string;
  contactEnquiryPage: string;
  publicGeneralEmail: string;
  publicCareersHrEmail: string;
  publicPhone: string;
  publicFounderLeader: string;
  publicRole: string;
  publicDirectContact: string;
  remoteFromIndiaStatus: string;
  hiringEvidenceRole: string;
  sourceVerificationUrl: string;
  notes: string;
  linkedinCompanySearch: string;
  contactDataQuality: string;
  suggestedOutreachRoute: string;
  igsPriority: string;
  pipelineStage: string;
  outreachStatus: string;
  assignedOwner: string;
  nextAction: string;
  nextFollowUpDate: string;
  lastContactedDate: string;
  tags: string[];
  extraFields: Record<string, string>;
  importBatchId: string;
  lastVerifiedDate?: string;
  aiSourceUrls?: string[];
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Contact {
  id: string;
  ownerId: string;
  companyId: string;
  companyName: string;
  fullName: string;
  designation: string;
  department: string;
  email: string;
  phone: string;
  linkedinProfile: string;
  contactType: string;
  contactSource: string;
  relationshipStatus: string;
  lastContacted: string;
  nextFollowUp: string;
  notes: string;
  importBatchId: string;
  lastVerifiedDate?: string;
  aiSourceUrls?: string[];
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface OutreachActivity {
  id: string;
  ownerId: string;
  companyId: string;
  companyName: string;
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
  importBatchId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface JobOpportunity {
  id: string;
  ownerId: string;
  companyId: string;
  companyName: string;
  region: string;
  country: string;
  cityBase: string;
  remoteFromIndiaStatus: string;
  hiringEvidenceRole: string;
  officialWebsite: string;
  contactEnquiryPage: string;
  publicCareersHrEmail: string;
  publicGeneralEmail: string;
  publicPhone: string;
  publicFounderLeader: string;
  sourceVerificationUrl: string;
  notes: string;
  igsPriority: string;
  jobTitle: string;
  jobType: string;
  employmentType: string;
  requiredSkills: string;
  experienceRequired: string;
  salaryRange: string;
  workLocation: string;
  workMode: string;
  indiaEligibility: string;
  jobListingUrl: string;
  dateDiscovered: string;
  applicationDeadline: string;
  applicationDate: string;
  applicationStatus: string;
  resumeVersion: string;
  recruiterContact: string;
  nextFollowUp: string;
  interviewDate: string;
  interviewNotes: string;
  finalOutcome: string;
  isVerifiedVacancy: boolean;
  extraFields: Record<string, string>;
  importBatchId: string;
  lastVerifiedDate?: string;
  aiSourceUrls?: string[];
  expiryStatus?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface TaskItem {
  id: string;
  ownerId: string;
  title: string;
  companyId: string;
  companyName: string;
  contactId: string;
  contactName: string;
  jobId: string;
  jobTitle: string;
  description: string;
  priority: string;
  dueDate: string;
  status: string;
  assignedTo: string;
  completedDate: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ImportHistoryRecord {
  id: string;
  ownerId: string;
  batchId: string;
  fileName: string;
  sheetsImported: string[];
  totalRows: number;
  createdCount: number;
  updatedCount: number;
  skippedCount: number;
  reviewCount: number;
  failedCount: number;
  undone: boolean;
  readmeContent: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ActivityLog {
  id: string;
  ownerId: string;
  entityType: string;
  entityId: string;
  entityName: string;
  action: string;
  summary: string;
  createdAt?: Timestamp | null;
}

export type WorkspaceRole = 'Admin' | 'Manager' | 'Viewer';

export interface WorkspaceMember {
  id: string;
  ownerId: string;
  memberEmail: string;
  displayName: string;
  role: WorkspaceRole;
  status: 'Active' | 'Revoked';
  addedBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type AiProviderId = 'auto' | 'gemini' | 'openai' | 'anthropic' | 'local' | 'custom';

export interface AiEngineStatus {
  defaultProvider: Exclude<AiProviderId, 'auto'>;
  providers: Array<{
    id: Exclude<AiProviderId, 'auto'>;
    label: string;
    configured: boolean;
    model: string;
    supportsWebSearch: boolean;
    envHint: string;
  }>;
  enrichers: Array<{
    id: 'apollo' | 'hunter';
    label: string;
    configured: boolean;
    envHint: string;
  }>;
}

export interface AiRunMeta {
  provider: string;
  model: string;
  latencyMs: number;
  estimatedTokens: number;
  sourceUrls: string[];
  enrichersUsed: string[];
}

export interface AiApprovalItem {
  id: string;
  ownerId: string;
  entityType: 'company' | 'contact' | 'job' | 'task';
  actionType: string;
  targetEntityId: string;
  targetEntityName: string;
  sourceFeature: string;
  summary: string;
  proposedChanges: Record<string, string>;
  previousValues: Record<string, string>;
  sourceUrls: string[];
  confidence: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  requestedBy: string;
  reviewedBy: string;
  reviewedAt: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type AiWorkflowType =
  | 'company_research'
  | 'data_verification'
  | 'followup_reminders'
  | 'task_creation'
  | 'job_discovery'
  | 'daily_report';

export interface AiAutomation {
  id: string;
  ownerId: string;
  name: string;
  workflowType: AiWorkflowType;
  triggerType: 'scheduled' | 'manual' | 'on_new_company';
  schedule: 'Daily' | 'Weekly' | 'Bi-Weekly' | 'On Demand';
  enabled: boolean;
  requireApproval: boolean;
  config: Record<string, string>;
  lastRunAt: string;
  nextRunAt: string;
  lastRunStatus: string;
  lastRunSummary: string;
  runCount: number;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface AiUsageLog {
  id: string;
  ownerId: string;
  feature: string;
  provider: string;
  model: string;
  status: string;
  actorEmail: string;
  summary: string;
  estimatedTokens: number;
  latencyMs: number;
  resultsCount: number;
  sourceUrls: string[];
  createdAt?: Timestamp | null;
}

export interface DiscoveredCompany {
  name: string;
  region: string;
  country: string;
  cityBase: string;
  businessCategory: string;
  servicesMarket: string;
  technologySkills: string;
  officialWebsite: string;
  contactEnquiryPage: string;
  publicGeneralEmail: string;
  publicCareersHrEmail: string;
  publicPhone: string;
  publicFounderLeader: string;
  publicRole: string;
  linkedinCompanySearch: string;
  remoteFromIndiaStatus: string;
  hiringEvidenceRole: string;
  suggestedOutreachRoute: string;
  igsPriority: 'High' | 'Medium' | 'Low';
  sourceVerificationUrl: string;
  sourceUrls: string[];
  notes: string;
  confidence: 'High' | 'Medium' | 'Low';
}

export interface SimilarCompanyResult extends DiscoveredCompany {
  relevanceScore: number;
  similarityReason: string;
  sharedTechnologies: string[];
}

export interface DiscoveredContact {
  fullName: string;
  designation: string;
  department: string;
  contactType: string;
  email: string;
  phone: string;
  linkedinProfile: string;
  contactSource: string;
  sourceUrls: string[];
  confidence: 'High' | 'Medium' | 'Low';
  notes: string;
}

export interface DataAuditIssue {
  entityType: 'company' | 'contact';
  entityId: string;
  entityName: string;
  severity: 'High' | 'Medium' | 'Low';
  issueType: 'broken_link' | 'redirected_url' | 'invalid_email' | 'outdated_info' | 'missing_info';
  field: string;
  currentValue: string;
  suggestedValue: string;
  reason: string;
  sourceUrls: string[];
}

export interface DiscoveredJob {
  jobTitle: string;
  companyName: string;
  region: string;
  country: string;
  cityBase: string;
  workMode: string;
  jobType: string;
  employmentType: string;
  requiredSkills: string;
  experienceRequired: string;
  salaryRange: string;
  remoteFromIndiaStatus: string;
  indiaEligibility: string;
  officialWebsite: string;
  jobListingUrl: string;
  sourceVerificationUrl: string;
  publicCareersHrEmail: string;
  hiringEvidenceRole: string;
  igsPriority: 'High' | 'Medium' | 'Low';
  notes: string;
  sourceUrls: string[];
  isDuplicate: boolean;
  duplicateReason: string;
  expiryStatus: 'Active' | 'Expired' | 'Unverified';
  linkCheckNote: string;
}

export interface AutomationExecutionResult {
  summary: string;
  reportMarkdown?: string;
  proposedApprovals: Array<{
    entityType: 'company' | 'contact' | 'job' | 'task';
    actionType: string;
    targetEntityId: string;
    targetEntityName: string;
    summary: string;
    proposedChanges: Record<string, string>;
    previousValues: Record<string, string>;
    sourceUrls: string[];
    confidence: 'High' | 'Medium' | 'Low';
  }>;
  autoTasks: Array<{
    title: string;
    companyId: string;
    companyName: string;
    priority: string;
    dueDate: string;
    description: string;
  }>;
  meta: AiRunMeta;
}

export interface AssistantActionProposal {
  actionType: 'create_task' | 'update_company' | 'create_company' | 'create_contact' | 'create_job' | 'navigate';
  label: string;
  targetEntityId?: string;
  targetEntityName: string;
  payload: Record<string, string>;
  requiresApproval: boolean;
  sourceUrls?: string[];
}

export type AiHubSubTab =
  | 'discover'
  | 'similar'
  | 'research'
  | 'updater'
  | 'outreach'
  | 'jobs'
  | 'automations'
  | 'approvals';

