import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  cleanExtraFields,
  cleanStr,
  cleanTags,
  generateDocId,
  normalizeCompanyName,
  todayIsoDate,
} from './validators';
import {
  DEFAULT_OUTREACH_STAGES,
  type ActivityLog,
  type AiApprovalItem,
  type AiAutomation,
  type AiUsageLog,
  type Company,
  type Contact,
  type ImportHistoryRecord,
  type JobOpportunity,
  type OutreachActivity,
  type SavedView,
  type TaskItem,
  type UserProfile,
  type WorkspaceMember,
  type WorkspaceRole,
} from '../types/crm';

export interface WorkspaceSnapshot {
  workspaceOwnerId: string;
  currentRole: WorkspaceRole;
  profile: UserProfile;
  workspaceMembers: WorkspaceMember[];
  companies: Company[];
  contacts: Contact[];
  outreachActivities: OutreachActivity[];
  jobOpportunities: JobOpportunity[];
  tasks: TaskItem[];
  importHistory: ImportHistoryRecord[];
  activityLogs: ActivityLog[];
  aiApprovals: AiApprovalItem[];
  aiAutomations: AiAutomation[];
  aiUsageLogs: AiUsageLog[];
}

export function memberEmailToDocId(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 120);
}

function cleanSourceUrls(urls: unknown): string[] {
  if (!Array.isArray(urls)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of urls) {
    const s = cleanStr(item, 500);
    if (s && /^https?:\/\//i.test(s) && !seen.has(s) && out.length < 15) {
      seen.add(s);
      out.push(s);
    }
  }
  return out;
}

function buildCompanyPayload(
  ownerId: string,
  input: Partial<Company>,
  isCreate: boolean,
  existingCreatedAt?: Company['createdAt'],
) {
  const name = cleanStr(input.name, 250) || 'Untitled Company';
  const payload: Record<string, unknown> = {
    ownerId,
    name,
    normalizedName: cleanStr(normalizeCompanyName(name), 250) || name.toLowerCase(),
    region: cleanStr(input.region, 120),
    country: cleanStr(input.country, 120),
    cityBase: cleanStr(input.cityBase, 160),
    businessCategory: cleanStr(input.businessCategory, 180),
    servicesMarket: cleanStr(input.servicesMarket, 1000),
    technologySkills: cleanStr(input.technologySkills, 1000),
    officialWebsite: cleanStr(input.officialWebsite, 500),
    contactEnquiryPage: cleanStr(input.contactEnquiryPage, 500),
    publicGeneralEmail: cleanStr(input.publicGeneralEmail, 250),
    publicCareersHrEmail: cleanStr(input.publicCareersHrEmail, 250),
    publicPhone: cleanStr(input.publicPhone, 120),
    publicFounderLeader: cleanStr(input.publicFounderLeader, 200),
    publicRole: cleanStr(input.publicRole, 160),
    publicDirectContact: cleanStr(input.publicDirectContact, 300),
    remoteFromIndiaStatus: cleanStr(input.remoteFromIndiaStatus, 160),
    hiringEvidenceRole: cleanStr(input.hiringEvidenceRole, 1000),
    sourceVerificationUrl: cleanStr(input.sourceVerificationUrl, 500),
    notes: cleanStr(input.notes, 5000),
    linkedinCompanySearch: cleanStr(input.linkedinCompanySearch, 500),
    contactDataQuality: cleanStr(input.contactDataQuality || 'Needs Verification', 80),
    suggestedOutreachRoute: cleanStr(input.suggestedOutreachRoute, 300),
    igsPriority: cleanStr(input.igsPriority || 'Medium', 60),
    pipelineStage: cleanStr(input.pipelineStage || 'New Lead', 80),
    outreachStatus: cleanStr(input.outreachStatus || 'Not Contacted', 80),
    assignedOwner: cleanStr(input.assignedOwner, 150),
    nextAction: cleanStr(input.nextAction, 500),
    nextFollowUpDate: cleanStr(input.nextFollowUpDate, 40),
    lastContactedDate: cleanStr(input.lastContactedDate, 40),
    tags: cleanTags(input.tags),
    extraFields: cleanExtraFields(input.extraFields),
    importBatchId: cleanStr(input.importBatchId, 128),
    ...(input.lastVerifiedDate !== undefined ? { lastVerifiedDate: cleanStr(input.lastVerifiedDate, 40) } : {}),
    ...(input.aiSourceUrls !== undefined ? { aiSourceUrls: cleanSourceUrls(input.aiSourceUrls) } : {}),
    updatedAt: serverTimestamp(),
  };
  if (isCreate) {
    payload.createdAt = serverTimestamp();
  } else if (existingCreatedAt) {
    payload.createdAt = existingCreatedAt;
  }
  return payload;
}

function buildContactPayload(
  ownerId: string,
  input: Partial<Contact>,
  isCreate: boolean,
  existingCreatedAt?: Contact['createdAt'],
) {
  const payload: Record<string, unknown> = {
    ownerId,
    companyId: cleanStr(input.companyId, 128),
    companyName: cleanStr(input.companyName, 250),
    fullName: cleanStr(input.fullName, 200) || 'Unnamed Contact',
    designation: cleanStr(input.designation, 180),
    department: cleanStr(input.department, 160),
    email: cleanStr(input.email, 250),
    phone: cleanStr(input.phone, 120),
    linkedinProfile: cleanStr(input.linkedinProfile, 500),
    contactType: cleanStr(input.contactType || 'Other', 80),
    contactSource: cleanStr(input.contactSource, 250),
    relationshipStatus: cleanStr(input.relationshipStatus || 'New', 80),
    lastContacted: cleanStr(input.lastContacted, 40),
    nextFollowUp: cleanStr(input.nextFollowUp, 40),
    notes: cleanStr(input.notes, 3000),
    importBatchId: cleanStr(input.importBatchId, 128),
    ...(input.lastVerifiedDate !== undefined ? { lastVerifiedDate: cleanStr(input.lastVerifiedDate, 40) } : {}),
    ...(input.aiSourceUrls !== undefined ? { aiSourceUrls: cleanSourceUrls(input.aiSourceUrls) } : {}),
    updatedAt: serverTimestamp(),
  };
  if (isCreate) {
    payload.createdAt = serverTimestamp();
  } else if (existingCreatedAt) {
    payload.createdAt = existingCreatedAt;
  }
  return payload;
}

function buildOutreachPayload(
  ownerId: string,
  input: Partial<OutreachActivity>,
  isCreate: boolean,
  existingCreatedAt?: OutreachActivity['createdAt'],
) {
  const payload: Record<string, unknown> = {
    ownerId,
    companyId: cleanStr(input.companyId, 128),
    companyName: cleanStr(input.companyName, 250) || 'Unknown Company',
    contactId: cleanStr(input.contactId, 128),
    contactName: cleanStr(input.contactName, 200),
    interactionType: cleanStr(input.interactionType || 'Email', 60),
    dateTime: cleanStr(input.dateTime || new Date().toISOString().slice(0, 16), 60),
    subject: cleanStr(input.subject, 300),
    messageSummary: cleanStr(input.messageSummary, 3000),
    responseReceived: Boolean(input.responseReceived),
    outcome: cleanStr(input.outcome || 'Pending', 120),
    nextAction: cleanStr(input.nextAction, 500),
    followUpDate: cleanStr(input.followUpDate, 40),
    internalNotes: cleanStr(input.internalNotes, 3000),
    importBatchId: cleanStr(input.importBatchId, 128),
    updatedAt: serverTimestamp(),
  };
  if (isCreate) {
    payload.createdAt = serverTimestamp();
  } else if (existingCreatedAt) {
    payload.createdAt = existingCreatedAt;
  }
  return payload;
}

function buildJobPayload(
  ownerId: string,
  input: Partial<JobOpportunity>,
  isCreate: boolean,
  existingCreatedAt?: JobOpportunity['createdAt'],
) {
  const payload: Record<string, unknown> = {
    ownerId,
    companyId: cleanStr(input.companyId, 128),
    companyName: cleanStr(input.companyName, 250) || 'Unknown Company',
    region: cleanStr(input.region, 120),
    country: cleanStr(input.country, 120),
    cityBase: cleanStr(input.cityBase, 160),
    remoteFromIndiaStatus: cleanStr(input.remoteFromIndiaStatus, 160),
    hiringEvidenceRole: cleanStr(input.hiringEvidenceRole, 1000),
    officialWebsite: cleanStr(input.officialWebsite, 500),
    contactEnquiryPage: cleanStr(input.contactEnquiryPage, 500),
    publicCareersHrEmail: cleanStr(input.publicCareersHrEmail, 250),
    publicGeneralEmail: cleanStr(input.publicGeneralEmail, 250),
    publicPhone: cleanStr(input.publicPhone, 120),
    publicFounderLeader: cleanStr(input.publicFounderLeader, 200),
    sourceVerificationUrl: cleanStr(input.sourceVerificationUrl, 500),
    notes: cleanStr(input.notes, 5000),
    igsPriority: cleanStr(input.igsPriority || 'Medium', 60),
    jobTitle: cleanStr(input.jobTitle, 250),
    jobType: cleanStr(input.jobType || 'Full-time', 100),
    employmentType: cleanStr(input.employmentType || 'Permanent', 100),
    requiredSkills: cleanStr(input.requiredSkills, 1000),
    experienceRequired: cleanStr(input.experienceRequired, 160),
    salaryRange: cleanStr(input.salaryRange, 160),
    workLocation: cleanStr(input.workLocation, 180),
    workMode: cleanStr(input.workMode || 'Remote', 60),
    indiaEligibility: cleanStr(input.indiaEligibility || 'Needs Verification', 120),
    jobListingUrl: cleanStr(input.jobListingUrl, 500),
    dateDiscovered: cleanStr(input.dateDiscovered || todayIsoDate(), 40),
    applicationDeadline: cleanStr(input.applicationDeadline, 40),
    applicationDate: cleanStr(input.applicationDate, 40),
    applicationStatus: cleanStr(input.applicationStatus || 'Discovered', 80),
    resumeVersion: cleanStr(input.resumeVersion, 160),
    recruiterContact: cleanStr(input.recruiterContact, 250),
    nextFollowUp: cleanStr(input.nextFollowUp, 40),
    interviewDate: cleanStr(input.interviewDate, 40),
    interviewNotes: cleanStr(input.interviewNotes, 4000),
    finalOutcome: cleanStr(input.finalOutcome, 160),
    isVerifiedVacancy: Boolean(input.isVerifiedVacancy),
    extraFields: cleanExtraFields(input.extraFields),
    importBatchId: cleanStr(input.importBatchId, 128),
    ...(input.lastVerifiedDate !== undefined ? { lastVerifiedDate: cleanStr(input.lastVerifiedDate, 40) } : {}),
    ...(input.aiSourceUrls !== undefined ? { aiSourceUrls: cleanSourceUrls(input.aiSourceUrls) } : {}),
    ...(input.expiryStatus !== undefined ? { expiryStatus: cleanStr(input.expiryStatus, 40) } : {}),
    updatedAt: serverTimestamp(),
  };
  if (isCreate) {
    payload.createdAt = serverTimestamp();
  } else if (existingCreatedAt) {
    payload.createdAt = existingCreatedAt;
  }
  return payload;
}

function buildTaskPayload(
  ownerId: string,
  input: Partial<TaskItem>,
  isCreate: boolean,
  existingCreatedAt?: TaskItem['createdAt'],
) {
  const payload: Record<string, unknown> = {
    ownerId,
    title: cleanStr(input.title, 250) || 'Untitled Task',
    companyId: cleanStr(input.companyId, 128),
    companyName: cleanStr(input.companyName, 250),
    contactId: cleanStr(input.contactId, 128),
    contactName: cleanStr(input.contactName, 200),
    jobId: cleanStr(input.jobId, 128),
    jobTitle: cleanStr(input.jobTitle, 250),
    description: cleanStr(input.description, 3000),
    priority: cleanStr(input.priority || 'Medium', 40),
    dueDate: cleanStr(input.dueDate, 40),
    status: cleanStr(input.status || 'To Do', 60),
    assignedTo: cleanStr(input.assignedTo, 150),
    completedDate: cleanStr(input.completedDate, 40),
    updatedAt: serverTimestamp(),
  };
  if (isCreate) {
    payload.createdAt = serverTimestamp();
  } else if (existingCreatedAt) {
    payload.createdAt = existingCreatedAt;
  }
  return payload;
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as Omit<UserProfile, 'id'>;
      return { id: snap.id, ...data };
    }
    const defaultProfile = {
      ownerId: user.uid,
      email: cleanStr(user.email, 200),
      displayName: cleanStr(user.displayName || 'IGS Operator', 150),
      studioName: "IGS (It's a Game Studio)",
      defaultOwnerName: cleanStr(user.displayName || 'IGS Team', 150),
      customOutreachStages: [...DEFAULT_OUTREACH_STAGES],
      savedViews: [] as SavedView[],
      readmeNotes: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, defaultProfile);
    const createdSnap = await getDoc(ref);
    return { id: createdSnap.id, ...(createdSnap.data() as Omit<UserProfile, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function updateUserProfile(
  uid: string,
  patch: Partial<Pick<UserProfile, 'displayName' | 'studioName' | 'defaultOwnerName' | 'customOutreachStages' | 'savedViews' | 'readmeNotes'>>,
): Promise<void> {
  const ref = doc(db, 'users', uid);
  try {
    const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.displayName !== undefined) cleanPatch.displayName = cleanStr(patch.displayName, 150);
    if (patch.studioName !== undefined) cleanPatch.studioName = cleanStr(patch.studioName, 150);
    if (patch.defaultOwnerName !== undefined) cleanPatch.defaultOwnerName = cleanStr(patch.defaultOwnerName, 150);
    if (patch.customOutreachStages !== undefined) {
      cleanPatch.customOutreachStages = patch.customOutreachStages
        .map((s) => cleanStr(s, 80))
        .filter(Boolean)
        .slice(0, 30);
    }
    if (patch.savedViews !== undefined) {
      cleanPatch.savedViews = patch.savedViews.slice(0, 30);
    }
    if (patch.readmeNotes !== undefined) {
      cleanPatch.readmeNotes = cleanStr(patch.readmeNotes, 20000);
    }
    await updateDoc(ref, cleanPatch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

async function listOwned<T>(colName: string, uid: string, maxRows = 1000): Promise<T[]> {
  try {
    const q = query(collection(db, colName), where('ownerId', '==', uid), limit(maxRows));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as T);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colName);
  }
}

function sortByTimestampDesc<T extends { updatedAt?: { toMillis?: () => number } | null; createdAt?: { toMillis?: () => number } | null }>(
  items: T[],
): T[] {
  return [...items].sort((a, b) => {
    const aMs = a.updatedAt?.toMillis?.() ?? a.createdAt?.toMillis?.() ?? 0;
    const bMs = b.updatedAt?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0;
    return bMs - aMs;
  });
}

export async function fetchWorkspaceSnapshot(user: User): Promise<WorkspaceSnapshot> {
  const profile = await ensureUserProfile(user);

  // Resolve shared workspace membership if user was invited as Admin/Manager/Viewer
  let workspaceOwnerId = user.uid;
  let currentRole: WorkspaceRole = 'Admin';
  const emailLower = (user.email || '').trim().toLowerCase();
  if (emailLower) {
    try {
      const memSnap = await getDoc(doc(db, 'workspaceMembers', memberEmailToDocId(emailLower)));
      if (memSnap.exists()) {
        const memData = memSnap.data() as Omit<WorkspaceMember, 'id'>;
        if (memData.status === 'Active' && memData.ownerId) {
          workspaceOwnerId = memData.ownerId;
          currentRole = memData.role;
        }
      }
    } catch {
      // No external membership record — user operates in their own Admin workspace
    }
  }

  const [
    companies,
    contacts,
    outreachActivities,
    jobOpportunities,
    tasks,
    importHistory,
    activityLogs,
    aiApprovals,
    aiAutomations,
    aiUsageLogs,
    workspaceMembers,
  ] = await Promise.all([
    listOwned<Company>('companies', workspaceOwnerId, 1000),
    listOwned<Contact>('contacts', workspaceOwnerId, 1000),
    listOwned<OutreachActivity>('outreachActivities', workspaceOwnerId, 1000),
    listOwned<JobOpportunity>('jobOpportunities', workspaceOwnerId, 1000),
    listOwned<TaskItem>('tasks', workspaceOwnerId, 1000),
    listOwned<ImportHistoryRecord>('importHistory', workspaceOwnerId, 200),
    listOwned<ActivityLog>('activityLogs', workspaceOwnerId, 200),
    listOwned<AiApprovalItem>('aiApprovals', workspaceOwnerId, 200),
    listOwned<AiAutomation>('aiAutomations', workspaceOwnerId, 100),
    listOwned<AiUsageLog>('aiUsageLogs', workspaceOwnerId, 200),
    listOwned<WorkspaceMember>('workspaceMembers', workspaceOwnerId, 50).catch(() => [] as WorkspaceMember[]),
  ]);

  return {
    workspaceOwnerId,
    currentRole,
    profile,
    workspaceMembers: sortByTimestampDesc(workspaceMembers),
    companies: sortByTimestampDesc(companies),
    contacts: sortByTimestampDesc(contacts),
    outreachActivities: sortByTimestampDesc(outreachActivities),
    jobOpportunities: sortByTimestampDesc(jobOpportunities),
    tasks: sortByTimestampDesc(tasks),
    importHistory: sortByTimestampDesc(importHistory),
    activityLogs: sortByTimestampDesc(activityLogs),
    aiApprovals: sortByTimestampDesc(aiApprovals),
    aiAutomations: sortByTimestampDesc(aiAutomations),
    aiUsageLogs: sortByTimestampDesc(aiUsageLogs),
  };
}

export async function logActivity(
  uid: string,
  entityType: string,
  entityId: string,
  entityName: string,
  action: string,
  summary: string,
): Promise<void> {
  const id = generateDocId('log');
  try {
    await setDoc(doc(db, 'activityLogs', id), {
      ownerId: uid,
      entityType: cleanStr(entityType, 60),
      entityId: cleanStr(entityId, 128),
      entityName: cleanStr(entityName, 250),
      action: cleanStr(action, 120),
      summary: cleanStr(summary, 500),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `activityLogs/${id}`);
  }
}

export async function createCompany(uid: string, input: Partial<Company>): Promise<string> {
  const id = generateDocId('cmp');
  const payload = buildCompanyPayload(uid, input, true);
  try {
    await setDoc(doc(db, 'companies', id), payload);
    await logActivity(uid, 'company', id, String(payload.name), 'Company Added', `Added ${payload.name} (${payload.country || 'Unspecified'})`);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `companies/${id}`);
  }
}

export async function updateCompany(uid: string, companyId: string, existing: Company, patch: Partial<Company>): Promise<void> {
  const merged = { ...existing, ...patch };
  const payload = buildCompanyPayload(uid, merged, false, existing.createdAt);
  delete payload.createdAt;
  delete payload.ownerId;
  try {
    await updateDoc(doc(db, 'companies', companyId), payload);
    const statusChanged = patch.pipelineStage && patch.pipelineStage !== existing.pipelineStage;
    await logActivity(
      uid,
      'company',
      companyId,
      String(payload.name),
      statusChanged ? 'Status Changed' : 'Company Updated',
      statusChanged
        ? `${payload.name} moved to ${patch.pipelineStage}`
        : `Updated profile details for ${payload.name}`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `companies/${companyId}`);
  }
}

export async function bulkUpdateCompanies(
  uid: string,
  companyIds: string[],
  existingMap: Map<string, Company>,
  patch: { pipelineStage?: string; outreachStatus?: string; igsPriority?: string; addTag?: string },
): Promise<void> {
  try {
    for (let i = 0; i < companyIds.length; i += 400) {
      const chunk = companyIds.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const id of chunk) {
        const current = existingMap.get(id);
        if (!current) continue;
        const updatePayload: Record<string, unknown> = { updatedAt: serverTimestamp() };
        if (patch.pipelineStage) updatePayload.pipelineStage = cleanStr(patch.pipelineStage, 80);
        if (patch.outreachStatus) updatePayload.outreachStatus = cleanStr(patch.outreachStatus, 80);
        if (patch.igsPriority) updatePayload.igsPriority = cleanStr(patch.igsPriority, 60);
        if (patch.addTag) {
          updatePayload.tags = cleanTags([...(current.tags || []), patch.addTag]);
        }
        batch.update(doc(db, 'companies', id), updatePayload);
      }
      await batch.commit();
    }
    await logActivity(
      uid,
      'company',
      companyIds[0] || 'bulk',
      `${companyIds.length} companies`,
      'Bulk Update',
      `Applied bulk update to ${companyIds.length} companies`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'companies/bulk');
  }
}

export async function deleteCompany(uid: string, company: Company): Promise<void> {
  try {
    await deleteDoc(doc(db, 'companies', company.id));
    await logActivity(uid, 'company', company.id, company.name, 'Company Deleted', `Removed ${company.name} from master directory`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `companies/${company.id}`);
  }
}

export async function createContact(uid: string, input: Partial<Contact>): Promise<string> {
  const id = generateDocId('cnt');
  const payload = buildContactPayload(uid, input, true);
  try {
    await setDoc(doc(db, 'contacts', id), payload);
    await logActivity(
      uid,
      'contact',
      id,
      String(payload.fullName),
      'Contact Added',
      `Added ${payload.fullName} (${payload.designation || payload.contactType}) at ${payload.companyName || 'Unlinked'}`,
    );
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `contacts/${id}`);
  }
}

export async function updateContact(uid: string, contactId: string, existing: Contact, patch: Partial<Contact>): Promise<void> {
  const merged = { ...existing, ...patch };
  const payload = buildContactPayload(uid, merged, false, existing.createdAt);
  delete payload.createdAt;
  delete payload.ownerId;
  try {
    await updateDoc(doc(db, 'contacts', contactId), payload);
    await logActivity(uid, 'contact', contactId, String(payload.fullName), 'Contact Updated', `Updated contact details for ${payload.fullName}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `contacts/${contactId}`);
  }
}

export async function deleteContact(uid: string, contact: Contact): Promise<void> {
  try {
    await deleteDoc(doc(db, 'contacts', contact.id));
    await logActivity(uid, 'contact', contact.id, contact.fullName, 'Contact Deleted', `Removed contact ${contact.fullName}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `contacts/${contact.id}`);
  }
}

export async function createOutreachActivity(
  uid: string,
  input: Partial<OutreachActivity>,
  linkedCompany?: Company,
  nextOutreachStatus?: string,
): Promise<string> {
  const id = generateDocId('out');
  const payload = buildOutreachPayload(uid, input, true);
  try {
    await setDoc(doc(db, 'outreachActivities', id), payload);
    if (linkedCompany) {
      const compUpdate: Record<string, unknown> = {
        lastContactedDate: cleanStr(String(payload.dateTime).slice(0, 10) || todayIsoDate(), 40),
        updatedAt: serverTimestamp(),
      };
      if (payload.followUpDate) compUpdate.nextFollowUpDate = payload.followUpDate;
      if (payload.nextAction) compUpdate.nextAction = payload.nextAction;
      if (nextOutreachStatus) {
        compUpdate.outreachStatus = cleanStr(nextOutreachStatus, 80);
      } else if (payload.responseReceived) {
        compUpdate.outreachStatus = 'Replied';
        if (linkedCompany.pipelineStage === 'New Lead' || linkedCompany.pipelineStage === 'Contacted' || linkedCompany.pipelineStage === 'Ready to Contact') {
          compUpdate.pipelineStage = 'Replied';
        }
      } else if (linkedCompany.outreachStatus === 'Not Contacted' || linkedCompany.outreachStatus === 'Ready to Contact') {
        compUpdate.outreachStatus =
          payload.interactionType === 'Email'
            ? 'Email Sent'
            : payload.interactionType === 'LinkedIn'
              ? 'LinkedIn Contacted'
              : payload.interactionType === 'Phone Call'
                ? 'Phone Contacted'
                : 'Email Sent';
        if (linkedCompany.pipelineStage === 'New Lead' || linkedCompany.pipelineStage === 'Ready to Contact') {
          compUpdate.pipelineStage = 'Contacted';
        }
      }
      await updateDoc(doc(db, 'companies', linkedCompany.id), compUpdate);
    }
    await logActivity(
      uid,
      'outreach',
      id,
      String(payload.companyName),
      payload.responseReceived ? 'Response Received' : `${payload.interactionType} Logged`,
      `${payload.interactionType} with ${payload.companyName}${payload.subject ? ` — ${payload.subject}` : ''}`,
    );
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `outreachActivities/${id}`);
  }
}

export async function deleteOutreachActivity(uid: string, activity: OutreachActivity): Promise<void> {
  try {
    await deleteDoc(doc(db, 'outreachActivities', activity.id));
    await logActivity(uid, 'outreach', activity.id, activity.companyName, 'Interaction Deleted', `Deleted ${activity.interactionType} log for ${activity.companyName}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `outreachActivities/${activity.id}`);
  }
}

export async function createJobOpportunity(uid: string, input: Partial<JobOpportunity>): Promise<string> {
  const id = generateDocId('job');
  const payload = buildJobPayload(uid, input, true);
  try {
    await setDoc(doc(db, 'jobOpportunities', id), payload);
    await logActivity(
      uid,
      'job',
      id,
      String(payload.jobTitle || payload.companyName),
      'Job Lead Added',
      `Added job opportunity "${payload.jobTitle || payload.hiringEvidenceRole || 'Role'}" at ${payload.companyName}`,
    );
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `jobOpportunities/${id}`);
  }
}

export async function updateJobOpportunity(
  uid: string,
  jobId: string,
  existing: JobOpportunity,
  patch: Partial<JobOpportunity>,
): Promise<void> {
  const merged = { ...existing, ...patch };
  const payload = buildJobPayload(uid, merged, false, existing.createdAt);
  delete payload.createdAt;
  delete payload.ownerId;
  try {
    await updateDoc(doc(db, 'jobOpportunities', jobId), payload);
    await logActivity(
      uid,
      'job',
      jobId,
      String(payload.jobTitle || payload.companyName),
      'Job Updated',
      `Updated "${payload.jobTitle || payload.companyName}" (${payload.applicationStatus})`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `jobOpportunities/${jobId}`);
  }
}

export async function deleteJobOpportunity(uid: string, job: JobOpportunity): Promise<void> {
  try {
    await deleteDoc(doc(db, 'jobOpportunities', job.id));
    await logActivity(uid, 'job', job.id, job.jobTitle || job.companyName, 'Job Deleted', `Removed job record at ${job.companyName}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `jobOpportunities/${job.id}`);
  }
}

export async function createTask(uid: string, input: Partial<TaskItem>): Promise<string> {
  const id = generateDocId('tsk');
  const payload = buildTaskPayload(uid, input, true);
  try {
    await setDoc(doc(db, 'tasks', id), payload);
    await logActivity(uid, 'task', id, String(payload.title), 'Task Created', `Scheduled task: ${payload.title}`);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `tasks/${id}`);
  }
}

export async function updateTask(uid: string, taskId: string, existing: TaskItem, patch: Partial<TaskItem>): Promise<void> {
  const merged = { ...existing, ...patch };
  if (patch.status === 'Completed' && !merged.completedDate) {
    merged.completedDate = todayIsoDate();
  }
  const payload = buildTaskPayload(uid, merged, false, existing.createdAt);
  delete payload.createdAt;
  delete payload.ownerId;
  try {
    await updateDoc(doc(db, 'tasks', taskId), payload);
    const completedNow = patch.status === 'Completed' && existing.status !== 'Completed';
    await logActivity(
      uid,
      'task',
      taskId,
      String(payload.title),
      completedNow ? 'Follow-up Completed' : 'Task Updated',
      completedNow ? `Completed: ${payload.title}` : `Updated task: ${payload.title}`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tasks/${taskId}`);
  }
}

export async function deleteTask(uid: string, task: TaskItem): Promise<void> {
  try {
    await Promise.all([
      deleteDoc(doc(db, 'tasks', task.id)),
      logActivity(uid, 'task', task.id, task.title, 'Task Deleted', `Deleted task: ${task.title}`),
    ]);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `tasks/${task.id}`);
  }
}

export interface BatchImportCommitInput {
  batchId: string;
  fileName: string;
  sheetsImported: string[];
  newCompanies: Array<{ id: string; data: Partial<Company> }>;
  updatedCompanies: Array<{ id: string; existing: Company; patch: Partial<Company> }>;
  newContacts: Array<{ id: string; data: Partial<Contact> }>;
  newJobs: Array<{ id: string; data: Partial<JobOpportunity> }>;
  newActivities: Array<{ id: string; data: Partial<OutreachActivity> }>;
  totalRows: number;
  skippedCount: number;
  reviewCount: number;
  failedCount: number;
  readmeContent: string;
}

export async function commitExcelImport(uid: string, input: BatchImportCommitInput): Promise<void> {
  type Op = { type: 'set'; col: string; id: string; data: Record<string, unknown> } | { type: 'update'; col: string; id: string; data: Record<string, unknown> };
  const ops: Op[] = [];

  for (const c of input.newCompanies) {
    ops.push({
      type: 'set',
      col: 'companies',
      id: c.id,
      data: buildCompanyPayload(uid, { ...c.data, importBatchId: input.batchId }, true),
    });
  }
  for (const u of input.updatedCompanies) {
    const merged = { ...u.existing, ...u.patch, importBatchId: input.batchId };
    const payload = buildCompanyPayload(uid, merged, false, u.existing.createdAt);
    delete payload.createdAt;
    delete payload.ownerId;
    ops.push({ type: 'update', col: 'companies', id: u.id, data: payload });
  }
  for (const cnt of input.newContacts) {
    ops.push({
      type: 'set',
      col: 'contacts',
      id: cnt.id,
      data: buildContactPayload(uid, { ...cnt.data, importBatchId: input.batchId }, true),
    });
  }
  for (const j of input.newJobs) {
    ops.push({
      type: 'set',
      col: 'jobOpportunities',
      id: j.id,
      data: buildJobPayload(uid, { ...j.data, importBatchId: input.batchId }, true),
    });
  }
  for (const a of input.newActivities) {
    ops.push({
      type: 'set',
      col: 'outreachActivities',
      id: a.id,
      data: buildOutreachPayload(uid, { ...a.data, importBatchId: input.batchId }, true),
    });
  }

  const createdCount =
    input.newCompanies.length +
    input.newContacts.length +
    input.newJobs.length +
    input.newActivities.length;

  const historyId = generateDocId('imp');
  ops.push({
    type: 'set',
    col: 'importHistory',
    id: historyId,
    data: {
      ownerId: uid,
      batchId: cleanStr(input.batchId, 128),
      fileName: cleanStr(input.fileName, 250),
      sheetsImported: input.sheetsImported.map((s) => cleanStr(s, 80)).slice(0, 20),
      totalRows: input.totalRows,
      createdCount,
      updatedCount: input.updatedCompanies.length,
      skippedCount: input.skippedCount,
      reviewCount: input.reviewCount,
      failedCount: input.failedCount,
      undone: false,
      readmeContent: cleanStr(input.readmeContent, 20000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
  });

  try {
    for (let i = 0; i < ops.length; i += 400) {
      const chunk = ops.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const op of chunk) {
        const ref = doc(db, op.col, op.id);
        if (op.type === 'set') batch.set(ref, op.data);
        else batch.update(ref, op.data);
      }
      await batch.commit();
    }
    if (input.readmeContent.trim()) {
      await updateUserProfile(uid, { readmeNotes: input.readmeContent });
    }
    await logActivity(
      uid,
      'import',
      historyId,
      input.fileName,
      'Workbook Imported',
      `Imported ${createdCount} new & ${input.updatedCompanies.length} updated records from ${input.fileName}`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `importHistory/${historyId}`);
  }
}

export async function undoImportBatch(uid: string, record: ImportHistoryRecord): Promise<number> {
  const cols = ['companies', 'contacts', 'jobOpportunities', 'outreachActivities'];
  const refsToDelete: Array<{ col: string; id: string }> = [];

  try {
    for (const colName of cols) {
      const q = query(
        collection(db, colName),
        where('ownerId', '==', uid),
        where('importBatchId', '==', record.batchId),
        limit(1000),
      );
      const snap = await getDocs(q);
      snap.docs.forEach((d) => refsToDelete.push({ col: colName, id: d.id }));
    }

    for (let i = 0; i < refsToDelete.length; i += 400) {
      const chunk = refsToDelete.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const item of chunk) {
        batch.delete(doc(db, item.col, item.id));
      }
      await batch.commit();
    }

    await updateDoc(doc(db, 'importHistory', record.id), {
      undone: true,
      updatedAt: serverTimestamp(),
    });

    await logActivity(
      uid,
      'import',
      record.id,
      record.fileName,
      'Import Undone',
      `Reverted ${refsToDelete.length} imported records from ${record.fileName}`,
    );
    return refsToDelete.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `importHistory/${record.id}`);
  }
}

// ==================== WORKSPACE RBAC MEMBERS ====================

export async function addWorkspaceMember(
  workspaceOwnerId: string,
  input: { memberEmail: string; displayName: string; role: WorkspaceRole; addedBy: string },
): Promise<string> {
  const emailLower = cleanStr(input.memberEmail, 200).toLowerCase();
  const id = memberEmailToDocId(emailLower);
  if (!id || emailLower.length < 3) {
    throw new Error('Valid email address is required.');
  }
  try {
    await setDoc(doc(db, 'workspaceMembers', id), {
      ownerId: workspaceOwnerId,
      memberEmail: emailLower,
      displayName: cleanStr(input.displayName || emailLower.split('@')[0], 150),
      role: input.role,
      status: 'Active',
      addedBy: cleanStr(input.addedBy, 200),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logActivity(
      workspaceOwnerId,
      'workspace',
      id,
      emailLower,
      'Member Added',
      `Granted ${input.role} access to ${emailLower}`,
    );
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `workspaceMembers/${id}`);
  }
}

export async function updateWorkspaceMember(
  workspaceOwnerId: string,
  member: WorkspaceMember,
  patch: Partial<Pick<WorkspaceMember, 'displayName' | 'role' | 'status'>>,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'workspaceMembers', member.id), {
      displayName: cleanStr(patch.displayName ?? member.displayName, 150),
      role: patch.role ?? member.role,
      status: patch.status ?? member.status,
      updatedAt: serverTimestamp(),
    });
    await logActivity(
      workspaceOwnerId,
      'workspace',
      member.id,
      member.memberEmail,
      'Member Updated',
      `Updated ${member.memberEmail} (${patch.role ?? member.role}, ${patch.status ?? member.status})`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `workspaceMembers/${member.id}`);
  }
}

export async function deleteWorkspaceMember(workspaceOwnerId: string, member: WorkspaceMember): Promise<void> {
  try {
    await Promise.all([
      deleteDoc(doc(db, 'workspaceMembers', member.id)),
      logActivity(
        workspaceOwnerId,
        'workspace',
        member.id,
        member.memberEmail,
        'Member Removed',
        `Removed ${member.memberEmail} from shared workspace`,
      ),
    ]);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `workspaceMembers/${member.id}`);
  }
}

// ==================== AI APPROVAL QUEUE ====================

export async function createAiApproval(
  workspaceOwnerId: string,
  input: Omit<AiApprovalItem, 'id' | 'ownerId' | 'status' | 'reviewedBy' | 'reviewedAt' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = generateDocId('apr');
  try {
    await setDoc(doc(db, 'aiApprovals', id), {
      ownerId: workspaceOwnerId,
      entityType: input.entityType,
      actionType: cleanStr(input.actionType, 60),
      targetEntityId: cleanStr(input.targetEntityId, 128),
      targetEntityName: cleanStr(input.targetEntityName, 250) || 'AI Change',
      sourceFeature: cleanStr(input.sourceFeature, 100) || 'AI Research',
      summary: cleanStr(input.summary, 500),
      proposedChanges: cleanExtraFields(input.proposedChanges),
      previousValues: cleanExtraFields(input.previousValues),
      sourceUrls: cleanSourceUrls(input.sourceUrls),
      confidence: cleanStr(input.confidence || 'Medium', 40),
      status: 'Pending',
      requestedBy: cleanStr(input.requestedBy, 200),
      reviewedBy: '',
      reviewedAt: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `aiApprovals/${id}`);
  }
}

export async function reviewAiApproval(
  workspaceOwnerId: string,
  approval: AiApprovalItem,
  decision: 'Approved' | 'Rejected',
  reviewerEmail: string,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'aiApprovals', approval.id), {
      status: decision,
      reviewedBy: cleanStr(reviewerEmail, 200),
      reviewedAt: new Date().toISOString().slice(0, 19),
      updatedAt: serverTimestamp(),
    });
    await logActivity(
      workspaceOwnerId,
      'ai_approval',
      approval.id,
      approval.targetEntityName,
      `AI Change ${decision}`,
      `${decision} ${approval.sourceFeature} change for ${approval.targetEntityName}`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `aiApprovals/${approval.id}`);
  }
}

export async function deleteAiApproval(approvalId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'aiApprovals', approvalId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `aiApprovals/${approvalId}`);
  }
}

// ==================== AI WORKFLOW AUTOMATIONS ====================

export async function createAiAutomation(
  workspaceOwnerId: string,
  input: Partial<AiAutomation>,
): Promise<string> {
  const id = generateDocId('aut');
  try {
    await setDoc(doc(db, 'aiAutomations', id), {
      ownerId: workspaceOwnerId,
      name: cleanStr(input.name, 200) || 'Untitled Automation',
      workflowType: cleanStr(input.workflowType || 'daily_report', 60),
      triggerType: cleanStr(input.triggerType || 'scheduled', 60),
      schedule: cleanStr(input.schedule || 'Daily', 60),
      enabled: input.enabled !== false,
      requireApproval: input.requireApproval !== false,
      config: cleanExtraFields(input.config),
      lastRunAt: cleanStr(input.lastRunAt, 60),
      nextRunAt: cleanStr(input.nextRunAt, 60),
      lastRunStatus: cleanStr(input.lastRunStatus || 'Never Run', 60),
      lastRunSummary: cleanStr(input.lastRunSummary, 3000),
      runCount: 0,
      createdBy: cleanStr(input.createdBy, 200),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logActivity(
      workspaceOwnerId,
      'ai_automation',
      id,
      cleanStr(input.name, 200) || 'Automation',
      'Automation Created',
      `Created ${input.workflowType || 'workflow'} automation (${input.schedule || 'Daily'})`,
    );
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `aiAutomations/${id}`);
  }
}

export async function toggleAiAutomation(automationId: string, enabled: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'aiAutomations', automationId), {
      enabled,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `aiAutomations/${automationId}`);
  }
}

export async function recordAiAutomationRun(
  automation: AiAutomation,
  result: { status: string; summary: string; nextRunAt?: string },
): Promise<void> {
  try {
    await updateDoc(doc(db, 'aiAutomations', automation.id), {
      lastRunAt: new Date().toISOString().slice(0, 19),
      nextRunAt: cleanStr(result.nextRunAt || automation.nextRunAt, 60),
      lastRunStatus: cleanStr(result.status, 60),
      lastRunSummary: cleanStr(result.summary, 3000),
      runCount: (automation.runCount || 0) + 1,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `aiAutomations/${automation.id}`);
  }
}

export async function deleteAiAutomation(automationId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'aiAutomations', automationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `aiAutomations/${automationId}`);
  }
}

// ==================== AI ACTIVITY & API USAGE TRACKER ====================

export async function logAiUsage(
  workspaceOwnerId: string,
  input: Omit<AiUsageLog, 'id' | 'ownerId' | 'createdAt'>,
): Promise<void> {
  const id = generateDocId('aiu');
  try {
    await setDoc(doc(db, 'aiUsageLogs', id), {
      ownerId: workspaceOwnerId,
      feature: cleanStr(input.feature, 100) || 'AI Feature',
      provider: cleanStr(input.provider, 80) || 'AI Engine',
      model: cleanStr(input.model, 100),
      status: cleanStr(input.status || 'Success', 40),
      actorEmail: cleanStr(input.actorEmail, 200),
      summary: cleanStr(input.summary, 500),
      estimatedTokens: Math.min(1000000, Math.max(0, Math.round(input.estimatedTokens || 0))),
      latencyMs: Math.min(600000, Math.max(0, Math.round(input.latencyMs || 0))),
      resultsCount: Math.min(1000, Math.max(0, Math.round(input.resultsCount || 0))),
      sourceUrls: cleanSourceUrls(input.sourceUrls),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    // Non-fatal logging error — surface cleanly in console without breaking AI result display
    console.warn('Failed to log AI usage:', error);
  }
}

