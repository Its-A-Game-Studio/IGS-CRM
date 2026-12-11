import * as XLSX from 'xlsx';
import type {
  Company,
  Contact,
  JobOpportunity,
  OutreachActivity,
  TaskItem,
} from '../types/crm';
import {
  cleanStr,
  isValidEmail,
  normalizeCompanyName,
  parseDateInput,
  todayIsoDate,
} from './validators';

export type SheetTargetType = 'companies' | 'jobs' | 'outreach' | 'readme';

export interface ParsedSheet {
  name: string;
  target: SheetTargetType;
  headers: string[];
  rows: Record<string, string>[];
  rawText: string;
  selected: boolean;
}

export interface ParsedWorkbook {
  fileName: string;
  sheets: ParsedSheet[];
}

export interface TargetFieldOption {
  key: string;
  label: string;
  required?: boolean;
}

export const COMPANY_FIELD_OPTIONS: TargetFieldOption[] = [
  { key: 'name', label: 'Company', required: true },
  { key: 'region', label: 'Region' },
  { key: 'country', label: 'Country' },
  { key: 'cityBase', label: 'City / Base' },
  { key: 'businessCategory', label: 'Business Category' },
  { key: 'servicesMarket', label: 'Services / Market' },
  { key: 'technologySkills', label: 'Technology / Skills' },
  { key: 'officialWebsite', label: 'Official Website' },
  { key: 'contactEnquiryPage', label: 'Contact / Enquiry Page' },
  { key: 'publicGeneralEmail', label: 'Public General Email' },
  { key: 'publicCareersHrEmail', label: 'Public Careers / HR Email' },
  { key: 'publicPhone', label: 'Public Phone' },
  { key: 'publicFounderLeader', label: 'Public Founder / Leader' },
  { key: 'publicRole', label: 'Public Role' },
  { key: 'publicDirectContact', label: 'Public Direct Contact' },
  { key: 'remoteFromIndiaStatus', label: 'Remote-from-India Status' },
  { key: 'hiringEvidenceRole', label: 'Hiring Evidence / Role' },
  { key: 'sourceVerificationUrl', label: 'Source / Verification URL' },
  { key: 'notes', label: 'Notes' },
  { key: 'linkedinCompanySearch', label: 'LinkedIn Company Search' },
  { key: 'contactDataQuality', label: 'Contact Data Quality' },
  { key: 'suggestedOutreachRoute', label: 'Suggested Outreach Route' },
  { key: 'igsPriority', label: 'IGS Priority' },
  { key: 'pipelineStage', label: 'Pipeline Stage' },
  { key: 'outreachStatus', label: 'Outreach Status' },
  { key: 'lastContactedDate', label: 'Last Contacted Date' },
  { key: 'nextFollowUpDate', label: 'Next Follow-up Date' },
  { key: 'nextAction', label: 'Next Action' },
  { key: '__extra__', label: 'Preserve in Extra Fields' },
  { key: '__ignore__', label: 'Ignore Column' },
];

export const JOB_FIELD_OPTIONS: TargetFieldOption[] = [
  { key: 'companyName', label: 'Company', required: true },
  { key: 'region', label: 'Region' },
  { key: 'country', label: 'Country' },
  { key: 'cityBase', label: 'City / Base' },
  { key: 'remoteFromIndiaStatus', label: 'Remote-from-India Status' },
  { key: 'hiringEvidenceRole', label: 'Hiring Evidence / Role' },
  { key: 'jobTitle', label: 'Job Title' },
  { key: 'officialWebsite', label: 'Official Website' },
  { key: 'contactEnquiryPage', label: 'Contact / Enquiry Page' },
  { key: 'publicCareersHrEmail', label: 'Public Careers / HR Email' },
  { key: 'publicGeneralEmail', label: 'Public General Email' },
  { key: 'publicPhone', label: 'Public Phone' },
  { key: 'publicFounderLeader', label: 'Public Founder / Leader' },
  { key: 'sourceVerificationUrl', label: 'Source / Verification URL' },
  { key: 'notes', label: 'Notes' },
  { key: 'igsPriority', label: 'IGS Priority' },
  { key: 'requiredSkills', label: 'Required Skills' },
  { key: 'salaryRange', label: 'Salary Range' },
  { key: 'workMode', label: 'Remote / Hybrid / On-site' },
  { key: 'jobListingUrl', label: 'Job Listing URL' },
  { key: 'applicationStatus', label: 'Application Status' },
  { key: '__extra__', label: 'Preserve in Extra Fields' },
  { key: '__ignore__', label: 'Ignore Column' },
];

export const OUTREACH_FIELD_OPTIONS: TargetFieldOption[] = [
  { key: 'companyName', label: 'Company', required: true },
  { key: 'contacted', label: 'Contacted?' },
  { key: 'dateContacted', label: 'Date Contacted' },
  { key: 'followUpDate', label: 'Follow-up Date' },
  { key: 'responseNotes', label: 'Response / Notes' },
  { key: 'nextAction', label: 'Next Action' },
  { key: 'contactName', label: 'Contact Person' },
  { key: 'interactionType', label: 'Interaction Type' },
  { key: 'outreachStatus', label: 'Outreach Status' },
  { key: 'igsPriority', label: 'IGS Priority' },
  { key: 'publicGeneralEmail', label: 'Email' },
  { key: '__extra__', label: 'Preserve in Notes / Extra' },
  { key: '__ignore__', label: 'Ignore Column' },
];

function normHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function detectSheetTarget(sheetName: string, headers: string[]): SheetTargetType {
  const n = sheetName.toLowerCase();
  if (n.includes('read me') || n.includes('readme') || n.includes('guide') || n.includes('instruction')) {
    return 'readme';
  }
  if (n.includes('job') || n.includes('remote') || n.includes('vacancy') || n.includes('hiring')) {
    return 'jobs';
  }
  if (n.includes('contact tracker') || n.includes('outreach') || n.includes('tracker')) {
    return 'outreach';
  }
  const hJoined = headers.map((h) => h.toLowerCase()).join(' | ');
  if (hJoined.includes('contacted?') || (hJoined.includes('date contacted') && hJoined.includes('follow-up'))) {
    return 'outreach';
  }
  if (hJoined.includes('job title') || (hJoined.includes('remote-from-india') && !hJoined.includes('business category'))) {
    return 'jobs';
  }
  return 'companies';
}

export function autoMapHeaders(headers: string[], target: SheetTargetType): Record<string, string> {
  const map: Record<string, string> = {};
  for (const rawHeader of headers) {
    const h = normHeader(rawHeader);
    if (target === 'companies') {
      if (h === 'company' || h === 'company name' || h === 'studio' || h === 'organization') map[rawHeader] = 'name';
      else if (h === 'region') map[rawHeader] = 'region';
      else if (h === 'country') map[rawHeader] = 'country';
      else if (h.includes('city') || h.includes('base') || h === 'location') map[rawHeader] = 'cityBase';
      else if (h.includes('business category') || h === 'category' || h === 'industry') map[rawHeader] = 'businessCategory';
      else if (h.includes('services') || h.includes('market')) map[rawHeader] = 'servicesMarket';
      else if (h.includes('technology') || h.includes('skills') || h.includes('tech stack')) map[rawHeader] = 'technologySkills';
      else if (h.includes('official website') || h === 'website' || h === 'url') map[rawHeader] = 'officialWebsite';
      else if (h.includes('enquiry') || h.includes('contact page')) map[rawHeader] = 'contactEnquiryPage';
      else if (h.includes('general email') || h === 'email' || h === 'public email') map[rawHeader] = 'publicGeneralEmail';
      else if (h.includes('careers') || h.includes('hr email')) map[rawHeader] = 'publicCareersHrEmail';
      else if (h.includes('phone') || h.includes('tel')) map[rawHeader] = 'publicPhone';
      else if (h.includes('founder') || h.includes('leader')) map[rawHeader] = 'publicFounderLeader';
      else if (h === 'public role' || h === 'role' || h === 'designation') map[rawHeader] = 'publicRole';
      else if (h.includes('direct contact')) map[rawHeader] = 'publicDirectContact';
      else if (h.includes('remote from india') || h.includes('remote india')) map[rawHeader] = 'remoteFromIndiaStatus';
      else if (h.includes('hiring evidence')) map[rawHeader] = 'hiringEvidenceRole';
      else if (h.includes('source') || h.includes('verification')) map[rawHeader] = 'sourceVerificationUrl';
      else if (h === 'notes' || h === 'comments' || h === 'remarks') map[rawHeader] = 'notes';
      else if (h.includes('linkedin')) map[rawHeader] = 'linkedinCompanySearch';
      else if (h.includes('data quality') || h.includes('quality')) map[rawHeader] = 'contactDataQuality';
      else if (h.includes('outreach route') || h.includes('suggested outreach')) map[rawHeader] = 'suggestedOutreachRoute';
      else if (h.includes('priority')) map[rawHeader] = 'igsPriority';
      else if (h.includes('pipeline')) map[rawHeader] = 'pipelineStage';
      else if (h.includes('outreach status') || h === 'status') map[rawHeader] = 'outreachStatus';
      else if (h.includes('date contacted') || h.includes('last contacted')) map[rawHeader] = 'lastContactedDate';
      else if (h.includes('follow up')) map[rawHeader] = 'nextFollowUpDate';
      else if (h.includes('next action')) map[rawHeader] = 'nextAction';
      else map[rawHeader] = '__extra__';
    } else if (target === 'jobs') {
      if (h === 'company' || h === 'company name') map[rawHeader] = 'companyName';
      else if (h === 'region') map[rawHeader] = 'region';
      else if (h === 'country') map[rawHeader] = 'country';
      else if (h.includes('city') || h.includes('base')) map[rawHeader] = 'cityBase';
      else if (h.includes('remote from india') || h.includes('remote india')) map[rawHeader] = 'remoteFromIndiaStatus';
      else if (h.includes('hiring evidence')) map[rawHeader] = 'hiringEvidenceRole';
      else if (h.includes('job title') || h === 'role' || h === 'position') map[rawHeader] = 'jobTitle';
      else if (h.includes('official website') || h === 'website') map[rawHeader] = 'officialWebsite';
      else if (h.includes('enquiry') || h.includes('contact page')) map[rawHeader] = 'contactEnquiryPage';
      else if (h.includes('careers') || h.includes('hr email')) map[rawHeader] = 'publicCareersHrEmail';
      else if (h.includes('general email') || h === 'email') map[rawHeader] = 'publicGeneralEmail';
      else if (h.includes('phone')) map[rawHeader] = 'publicPhone';
      else if (h.includes('founder') || h.includes('leader')) map[rawHeader] = 'publicFounderLeader';
      else if (h.includes('source') || h.includes('verification')) map[rawHeader] = 'sourceVerificationUrl';
      else if (h === 'notes' || h === 'comments') map[rawHeader] = 'notes';
      else if (h.includes('priority')) map[rawHeader] = 'igsPriority';
      else if (h.includes('skill')) map[rawHeader] = 'requiredSkills';
      else if (h.includes('salary') || h.includes('compensation')) map[rawHeader] = 'salaryRange';
      else if (h.includes('work mode') || h.includes('hybrid') || h.includes('on site')) map[rawHeader] = 'workMode';
      else if (h.includes('listing url') || h.includes('job url')) map[rawHeader] = 'jobListingUrl';
      else if (h.includes('application status') || h === 'status') map[rawHeader] = 'applicationStatus';
      else map[rawHeader] = '__extra__';
    } else if (target === 'outreach') {
      if (h === 'company' || h === 'company name') map[rawHeader] = 'companyName';
      else if (h === 'contacted' || h.includes('contacted')) {
        if (h.includes('date')) map[rawHeader] = 'dateContacted';
        else map[rawHeader] = 'contacted';
      } else if (h.includes('follow up')) map[rawHeader] = 'followUpDate';
      else if (h.includes('response') || h.includes('notes')) map[rawHeader] = 'responseNotes';
      else if (h.includes('next action')) map[rawHeader] = 'nextAction';
      else if (h.includes('contact person') || h.includes('founder') || h === 'contact') map[rawHeader] = 'contactName';
      else if (h.includes('channel') || h.includes('type') || h.includes('route')) map[rawHeader] = 'interactionType';
      else if (h.includes('status')) map[rawHeader] = 'outreachStatus';
      else if (h.includes('priority')) map[rawHeader] = 'igsPriority';
      else if (h.includes('email')) map[rawHeader] = 'publicGeneralEmail';
      else map[rawHeader] = '__extra__';
    }
  }
  return map;
}

export async function parseSpreadsheetFile(file: File): Promise<ParsedWorkbook> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  const sheets: ParsedSheet[] = [];

  for (const name of workbook.SheetNames) {
    const ws = workbook.Sheets[name];
    if (!ws) continue;
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
    const nonEmptyRows = matrix.filter(
      (row) => Array.isArray(row) && row.some((cell) => String(cell ?? '').trim() !== ''),
    );

    const rawText = nonEmptyRows
      .map((row) => (row as unknown[]).map((c) => String(c ?? '').trim()).filter(Boolean).join(' — '))
      .join('\n');

    if (nonEmptyRows.length === 0) {
      sheets.push({
        name,
        target: detectSheetTarget(name, []),
        headers: [],
        rows: [],
        rawText: '',
        selected: false,
      });
      continue;
    }

    // Detect if this is Read Me sheet before treating row 0 as headers
    const preliminaryTarget = detectSheetTarget(name, (nonEmptyRows[0] as unknown[]).map((c) => String(c ?? '')));
    if (preliminaryTarget === 'readme') {
      sheets.push({
        name,
        target: 'readme',
        headers: [],
        rows: [],
        rawText,
        selected: true,
      });
      continue;
    }

    const headerRow = (nonEmptyRows[0] as unknown[]).map((cell, idx) => {
      const text = String(cell ?? '').trim();
      return text || `Column ${idx + 1}`;
    });

    const dataRows: Record<string, string>[] = [];
    for (let i = 1; i < nonEmptyRows.length; i++) {
      const arr = nonEmptyRows[i] as unknown[];
      const obj: Record<string, string> = {};
      let hasAny = false;
      headerRow.forEach((header, colIdx) => {
        const rawVal = arr[colIdx];
        const strVal =
          typeof rawVal === 'number' && header.toLowerCase().includes('date')
            ? parseDateInput(rawVal)
            : String(rawVal ?? '').trim();
        obj[header] = strVal;
        if (strVal) hasAny = true;
      });
      if (hasAny) dataRows.push(obj);
    }

    sheets.push({
      name,
      target: detectSheetTarget(name, headerRow),
      headers: headerRow,
      rows: dataRows,
      rawText,
      selected: true,
    });
  }

  return { fileName: file.name, sheets };
}

export interface ValidatedRowIssue {
  sheetName: string;
  rowIndex: number;
  companyName: string;
  severity: 'error' | 'warning';
  code: 'missing_name' | 'duplicate_existing' | 'duplicate_file' | 'invalid_email' | 'incomplete_contact';
  message: string;
}

export function validateMappedSheet(
  sheet: ParsedSheet,
  mapping: Record<string, string>,
  existingCompanyNorms: Set<string>,
): {
  issues: ValidatedRowIssue[];
  duplicateIndices: Set<number>;
  errorIndices: Set<number>;
  blankCellCount: number;
} {
  const issues: ValidatedRowIssue[] = [];
  const duplicateIndices = new Set<number>();
  const errorIndices = new Set<number>();
  const seenInFile = new Set<string>();
  let blankCellCount = 0;

  const findHeaderFor = (fieldKey: string) =>
    Object.entries(mapping).find(([, target]) => target === fieldKey)?.[0];

  const nameHeader =
    sheet.target === 'companies' ? findHeaderFor('name') : findHeaderFor('companyName');
  const generalEmailHeader = findHeaderFor('publicGeneralEmail');
  const hrEmailHeader = findHeaderFor('publicCareersHrEmail');
  const phoneHeader = findHeaderFor('publicPhone');
  const contactPageHeader = findHeaderFor('contactEnquiryPage');

  sheet.rows.forEach((row, idx) => {
    sheet.headers.forEach((h) => {
      if (!row[h]) blankCellCount++;
    });

    const companyName = nameHeader ? cleanStr(row[nameHeader], 250) : '';
    if (!companyName) {
      errorIndices.add(idx);
      issues.push({
        sheetName: sheet.name,
        rowIndex: idx,
        companyName: `(Row ${idx + 2})`,
        severity: 'error',
        code: 'missing_name',
        message: 'Missing required Company name.',
      });
      return;
    }

    const norm = normalizeCompanyName(companyName);
    if (sheet.target === 'companies') {
      if (existingCompanyNorms.has(norm)) {
        duplicateIndices.add(idx);
        issues.push({
          sheetName: sheet.name,
          rowIndex: idx,
          companyName,
          severity: 'warning',
          code: 'duplicate_existing',
          message: 'Matches an existing company in your database.',
        });
      } else if (seenInFile.has(norm)) {
        duplicateIndices.add(idx);
        issues.push({
          sheetName: sheet.name,
          rowIndex: idx,
          companyName,
          severity: 'warning',
          code: 'duplicate_file',
          message: 'Duplicate company name within this sheet.',
        });
      }
      seenInFile.add(norm);
    }

    const genEmail = generalEmailHeader ? row[generalEmailHeader] || '' : '';
    const hrEmail = hrEmailHeader ? row[hrEmailHeader] || '' : '';
    if (genEmail && !isValidEmail(genEmail)) {
      issues.push({
        sheetName: sheet.name,
        rowIndex: idx,
        companyName,
        severity: 'warning',
        code: 'invalid_email',
        message: `Unusual General Email format: "${genEmail}"`,
      });
    }
    if (hrEmail && !isValidEmail(hrEmail)) {
      issues.push({
        sheetName: sheet.name,
        rowIndex: idx,
        companyName,
        severity: 'warning',
        code: 'invalid_email',
        message: `Unusual Careers/HR Email format: "${hrEmail}"`,
      });
    }

    if (sheet.target === 'companies') {
      const phone = phoneHeader ? row[phoneHeader] || '' : '';
      const page = contactPageHeader ? row[contactPageHeader] || '' : '';
      if (!genEmail && !hrEmail && !phone && !page) {
        issues.push({
          sheetName: sheet.name,
          rowIndex: idx,
          companyName,
          severity: 'warning',
          code: 'incomplete_contact',
          message: 'No email, phone, or enquiry page provided (flagged for research).',
        });
      }
    }
  });

  return { issues, duplicateIndices, errorIndices, blankCellCount };
}

function downloadWorkbook(wb: XLSX.WorkBook, fileName: string, format: 'xlsx' | 'csv') {
  if (format === 'csv') {
    const firstSheetName = wb.SheetNames[0];
    const csv = XLSX.utils.sheet_to_csv(wb.Sheets[firstSheetName]);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName.endsWith('.csv') ? fileName : `${fileName}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  } else {
    XLSX.writeFile(wb, fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`);
  }
}

export function exportCompanies(companies: Company[], format: 'xlsx' | 'csv', label = 'IGS_Companies') {
  const rows = companies.map((c) => ({
    Company: c.name,
    Region: c.region,
    Country: c.country,
    'City / Base': c.cityBase,
    'Business Category': c.businessCategory,
    'Services / Market': c.servicesMarket,
    'Technology / Skills': c.technologySkills,
    'Official Website': c.officialWebsite,
    'Contact / Enquiry Page': c.contactEnquiryPage,
    'Public General Email': c.publicGeneralEmail,
    'Public Careers / HR Email': c.publicCareersHrEmail,
    'Public Phone': c.publicPhone,
    'Public Founder / Leader': c.publicFounderLeader,
    'Public Role': c.publicRole,
    'Public Direct Contact': c.publicDirectContact,
    'Remote-from-India Status': c.remoteFromIndiaStatus,
    'Hiring Evidence / Role': c.hiringEvidenceRole,
    'Source / Verification URL': c.sourceVerificationUrl,
    Notes: c.notes,
    'LinkedIn Company Search': c.linkedinCompanySearch,
    'Contact Data Quality': c.contactDataQuality,
    'Suggested Outreach Route': c.suggestedOutreachRoute,
    'IGS Priority': c.igsPriority,
    'Pipeline Stage': c.pipelineStage,
    'Outreach Status': c.outreachStatus,
    'Assigned Owner': c.assignedOwner,
    'Last Contacted': c.lastContactedDate,
    'Next Follow-up': c.nextFollowUpDate,
    'Next Action': c.nextAction,
    Tags: (c.tags || []).join(', '),
    ...(c.extraFields || {}),
  }));
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Master Company List');
  downloadWorkbook(wb, `${label}_${todayIsoDate()}`, format);
}

export function exportContacts(contacts: Contact[], format: 'xlsx' | 'csv') {
  const rows = contacts.map((c) => ({
    'Full Name': c.fullName,
    Company: c.companyName,
    Designation: c.designation,
    Department: c.department,
    Email: c.email,
    Phone: c.phone,
    'LinkedIn Profile': c.linkedinProfile,
    'Contact Type': c.contactType,
    'Contact Source': c.contactSource,
    'Relationship Status': c.relationshipStatus,
    'Last Contacted': c.lastContacted,
    'Next Follow-up': c.nextFollowUp,
    Notes: c.notes,
  }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Contacts');
  downloadWorkbook(wb, `IGS_Contacts_${todayIsoDate()}`, format);
}

export function exportOutreach(activities: OutreachActivity[], format: 'xlsx' | 'csv') {
  const rows = activities.map((a) => ({
    Company: a.companyName,
    'Contact Person': a.contactName,
    'Interaction Type': a.interactionType,
    'Date & Time': a.dateTime,
    Subject: a.subject,
    'Message Summary': a.messageSummary,
    'Response Received': a.responseReceived ? 'Yes' : 'No',
    Outcome: a.outcome,
    'Next Action': a.nextAction,
    'Follow-up Date': a.followUpDate,
    'Internal Notes': a.internalNotes,
  }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Outreach History');
  downloadWorkbook(wb, `IGS_Outreach_${todayIsoDate()}`, format);
}

export function exportJobs(jobs: JobOpportunity[], format: 'xlsx' | 'csv') {
  const rows = jobs.map((j) => ({
    Company: j.companyName,
    'Job Title': j.jobTitle,
    'Verified Vacancy': j.isVerifiedVacancy ? 'Confirmed Active' : 'Unverified Lead',
    'Application Status': j.applicationStatus,
    Region: j.region,
    Country: j.country,
    'City / Base': j.cityBase,
    'Remote-from-India Status': j.remoteFromIndiaStatus,
    'India Eligibility': j.indiaEligibility,
    'Work Mode': j.workMode,
    'Hiring Evidence / Role': j.hiringEvidenceRole,
    'Required Skills': j.requiredSkills,
    'Salary Range': j.salaryRange,
    'Job Listing URL': j.jobListingUrl,
    'Public Careers / HR Email': j.publicCareersHrEmail,
    'Public General Email': j.publicGeneralEmail,
    'Public Founder / Leader': j.publicFounderLeader,
    'Date Discovered': j.dateDiscovered,
    'Application Date': j.applicationDate,
    'Interview Date': j.interviewDate,
    'Next Follow-up': j.nextFollowUp,
    'Final Outcome': j.finalOutcome,
    'IGS Priority': j.igsPriority,
    'Source / Verification URL': j.sourceVerificationUrl,
    Notes: j.notes,
  }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Remote Job Leads');
  downloadWorkbook(wb, `IGS_Job_Opportunities_${todayIsoDate()}`, format);
}

export function exportTasks(tasks: TaskItem[], format: 'xlsx' | 'csv') {
  const rows = tasks.map((t) => ({
    'Task Title': t.title,
    Status: t.status,
    Priority: t.priority,
    'Due Date': t.dueDate,
    'Related Company': t.companyName,
    'Related Contact': t.contactName,
    'Related Job': t.jobTitle,
    'Assigned To': t.assignedTo,
    'Completed Date': t.completedDate,
    Description: t.description,
  }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Tasks');
  downloadWorkbook(wb, `IGS_Tasks_${todayIsoDate()}`, format);
}

export function exportFullAnalyticsReport(data: {
  companies: Company[];
  contacts: Contact[];
  activities: OutreachActivity[];
  jobs: JobOpportunity[];
  tasks: TaskItem[];
}) {
  const wb = XLSX.utils.book_new();

  const summaryRows = [
    { Metric: 'Total Companies', Value: data.companies.length },
    { Metric: 'High Priority Companies', Value: data.companies.filter((c) => c.igsPriority === 'High').length },
    { Metric: 'Total Contacts', Value: data.contacts.length },
    { Metric: 'Total Outreach Activities', Value: data.activities.length },
    { Metric: 'Replies Received', Value: data.activities.filter((a) => a.responseReceived).length },
    { Metric: 'Total Job Leads', Value: data.jobs.length },
    { Metric: 'Verified Active Vacancies', Value: data.jobs.filter((j) => j.isVerifiedVacancy).length },
    { Metric: 'Open Tasks', Value: data.tasks.filter((t) => t.status !== 'Completed' && t.status !== 'Cancelled').length },
  ];

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Analytics Summary');
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      data.companies.map((c) => ({
        Company: c.name,
        Region: c.region,
        Country: c.country,
        Category: c.businessCategory,
        Priority: c.igsPriority,
        Stage: c.pipelineStage,
        Outreach: c.outreachStatus,
        Quality: c.contactDataQuality,
      })),
    ),
    'Companies Breakdown',
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      data.jobs.map((j) => ({
        Company: j.companyName,
        Title: j.jobTitle,
        Status: j.applicationStatus,
        Verified: j.isVerifiedVacancy ? 'Yes' : 'No',
        WorkMode: j.workMode,
        IndiaStatus: j.remoteFromIndiaStatus,
      })),
    ),
    'Jobs Breakdown',
  );
  downloadWorkbook(wb, `IGS_Analytics_Report_${todayIsoDate()}`, 'xlsx');
}

export function downloadIgsWorkbookTemplate() {
  const wb = XLSX.utils.book_new();

  const masterHeaders = ['Company', 'Region', 'Country', 'City / Base', 'Business Category', 'Services / Market', 'Technology / Skills', 'Official Website', 'Contact / Enquiry Page', 'Public General Email', 'Public Careers / HR Email', 'Public Phone', 'Public Founder / Leader', 'Public Role', 'Public Direct Contact', 'Remote-from-India Status', 'Hiring Evidence / Role', 'Source / Verification URL', 'Notes', 'LinkedIn Company Search', 'Contact Data Quality', 'Suggested Outreach Route', 'IGS Priority'];

  const jobHeaders = ['Company', 'Region', 'Country', 'City / Base', 'Remote-from-India Status', 'Hiring Evidence / Role', 'Official Website', 'Contact / Enquiry Page', 'Public Careers / HR Email', 'Public General Email', 'Public Phone', 'Public Founder / Leader', 'Source / Verification URL', 'Notes', 'IGS Priority'];

  const trackerHeaders = ['Company', 'Contacted?', 'Date Contacted', 'Follow-up Date', 'Response / Notes', 'Next Action'];

  const readMeRows = [
    ['IGS_Experiential_Tech_Company_CRM — Research & Data Quality Guide'],
    ['Sheet 1: Master Company List — Source of truth for target companies and studios.'],
    ['Sheet 2: Remote Job Leads — Potential remote-from-India job opportunities and hiring signals.'],
    ['Sheet 3: Contact Tracker — Historical outreach log, contact dates, follow-up dates, and next actions.'],
    ['Data Integrity Rule: Never guess personal emails; leave blank if unverified.'],
  ];

  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([masterHeaders]), 'Master Company List');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([jobHeaders]), 'Remote Job Leads');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([trackerHeaders]), 'Contact Tracker');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(readMeRows), 'Read Me');

  XLSX.writeFile(wb, 'IGS_Experiential_Tech_Company_CRM_Template.xlsx');
}
