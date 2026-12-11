import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  RotateCcw,
  Upload,
} from 'lucide-react';
import {
  autoMapHeaders,
  COMPANY_FIELD_OPTIONS,
  downloadIgsWorkbookTemplate,
  exportCompanies,
  exportContacts,
  exportFullAnalyticsReport,
  exportJobs,
  exportOutreach,
  exportTasks,
  JOB_FIELD_OPTIONS,
  OUTREACH_FIELD_OPTIONS,
  parseSpreadsheetFile,
  validateMappedSheet,
  type ParsedWorkbook,
  type SheetTargetType,
  type ValidatedRowIssue,
} from '../../lib/excelService';
import type { BatchImportCommitInput } from '../../lib/crmService';
import {
  cleanExtraFields,
  cleanStr,
  generateDocId,
  normalizeCompanyName,
  parseDateInput,
  todayIsoDate,
  formatDateTime,
} from '../../lib/validators';
import type {
  Company,
  Contact,
  ImportHistoryRecord,
  JobOpportunity,
  OutreachActivity,
  TaskItem,
} from '../../types/crm';
import { ConfirmDialog, StatusTag, StickyHeading } from '../ui/NotebookPrimitives';

type DuplicateStrategy = 'skip' | 'update' | 'add_new_only';

interface ImportReport {
  fileName: string;
  totalRows: number;
  createdCount: number;
  updatedCount: number;
  skippedCount: number;
  reviewCount: number;
  failedCount: number;
  sheetsImported: string[];
}

export function ImportExportView({
  companies,
  contacts,
  activities,
  jobs,
  tasks,
  importHistory,
  defaultOwner,
  onCommitImport,
  onUndoImport,
}: {
  companies: Company[];
  contacts: Contact[];
  activities: OutreachActivity[];
  jobs: JobOpportunity[];
  tasks: TaskItem[];
  importHistory: ImportHistoryRecord[];
  defaultOwner: string;
  onCommitImport: (input: BatchImportCommitInput) => Promise<void>;
  onUndoImport: (record: ImportHistoryRecord) => Promise<number>;
}) {
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [workbook, setWorkbook] = useState<ParsedWorkbook | null>(null);
  const [mappings, setMappings] = useState<Record<string, Record<string, string>>>({});
  const [deselectedRows, setDeselectedRows] = useState<Record<string, Set<number>>>({});
  const [duplicateStrategy, setDuplicateStrategy] = useState<DuplicateStrategy>('skip');
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [dragActive, setDragActive] = useState(false);
  const [parseError, setParseError] = useState('');
  const [committing, setCommitting] = useState(false);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [undoTarget, setUndoTarget] = useState<ImportHistoryRecord | null>(null);
  const [undoing, setUndoing] = useState(false);

  const existingByNorm = useMemo(() => {
    const map = new Map<string, Company>();
    companies.forEach((c) => map.set(c.normalizedName || normalizeCompanyName(c.name), c));
    return map;
  }, [companies]);

  const existingNormSet = useMemo(() => new Set(existingByNorm.keys()), [existingByNorm]);

  const handleFile = async (file: File) => {
    setParseError('');
    try {
      const parsed = await parseSpreadsheetFile(file);
      if (parsed.sheets.length === 0) {
        setParseError('No readable sheets were found in this file.');
        return;
      }
      const initialMaps: Record<string, Record<string, string>> = {};
      parsed.sheets.forEach((s) => {
        if (s.target !== 'readme') {
          initialMaps[s.name] = autoMapHeaders(s.headers, s.target);
        }
      });
      setWorkbook(parsed);
      setMappings(initialMaps);
      setDeselectedRows({});
      setActiveSheetIdx(0);
      setReport(null);
      setStep(2);
    } catch (err: unknown) {
      setParseError(err instanceof Error ? err.message : 'Unable to parse spreadsheet file.');
    }
  };

  const selectedSheets = useMemo(
    () => (workbook ? workbook.sheets.filter((s) => s.selected) : []),
    [workbook],
  );

  const validationBySheet = useMemo(() => {
    const out: Record<
      string,
      {
        issues: ValidatedRowIssue[];
        duplicateIndices: Set<number>;
        errorIndices: Set<number>;
        blankCellCount: number;
      }
    > = {};
    if (!workbook) return out;
    for (const s of workbook.sheets) {
      if (!s.selected || s.target === 'readme') continue;
      out[s.name] = validateMappedSheet(s, mappings[s.name] || {}, existingNormSet);
    }
    return out;
  }, [workbook, mappings, existingNormSet]);

  const allIssues = useMemo(
    () => Object.values(validationBySheet).flatMap((v) => v.issues),
    [validationBySheet],
  );

  const updateSheetTarget = (sheetName: string, target: SheetTargetType) => {
    if (!workbook) return;
    setWorkbook({
      ...workbook,
      sheets: workbook.sheets.map((s) => (s.name === sheetName ? { ...s, target } : s)),
    });
    const sheet = workbook.sheets.find((s) => s.name === sheetName);
    if (sheet && target !== 'readme') {
      setMappings((prev) => ({
        ...prev,
        [sheetName]: autoMapHeaders(sheet.headers, target),
      }));
    }
  };

  const toggleRowSelection = (sheetName: string, rowIdx: number) => {
    setDeselectedRows((prev) => {
      const nextSet = new Set(prev[sheetName] || []);
      if (nextSet.has(rowIdx)) nextSet.delete(rowIdx);
      else nextSet.add(rowIdx);
      return { ...prev, [sheetName]: nextSet };
    });
  };

  const handleExecuteImport = async () => {
    if (!workbook) return;
    setCommitting(true);
    try {
      const batchId = generateDocId('batch');
      const newCompanies: Array<{ id: string; data: Partial<Company> }> = [];
      const updatedCompanies: Array<{ id: string; existing: Company; patch: Partial<Company> }> = [];
      const newContacts: Array<{ id: string; data: Partial<Contact> }> = [];
      const newJobs: Array<{ id: string; data: Partial<JobOpportunity> }> = [];
      const newActivities: Array<{ id: string; data: Partial<OutreachActivity> }> = [];

      const createdCompByNorm = new Map<string, { id: string; name: string }>();
      let totalRows = 0;
      let skippedCount = 0;
      let reviewCount = 0;
      let failedCount = 0;
      let readmeContent = '';

      const sheetsInOrder = [
        ...selectedSheets.filter((s) => s.target === 'companies'),
        ...selectedSheets.filter((s) => s.target === 'jobs'),
        ...selectedSheets.filter((s) => s.target === 'outreach'),
        ...selectedSheets.filter((s) => s.target === 'readme'),
      ];

      for (const sheet of sheetsInOrder) {
        if (sheet.target === 'readme') {
          if (sheet.rawText.trim()) {
            readmeContent = readmeContent
              ? `${readmeContent}\n\n--- ${sheet.name} ---\n${sheet.rawText}`
              : sheet.rawText;
          }
          continue;
        }

        const colMap = mappings[sheet.name] || {};
        const excluded = deselectedRows[sheet.name] || new Set<number>();

        sheet.rows.forEach((rawRow, rowIdx) => {
          if (excluded.has(rowIdx)) {
            skippedCount++;
            return;
          }
          totalRows++;

          const mapped: Record<string, string> = {};
          const extra: Record<string, string> = {};

          Object.entries(colMap).forEach(([header, targetKey]) => {
            const val = rawRow[header] || '';
            if (!val || targetKey === '__ignore__') return;
            if (targetKey === '__extra__') {
              extra[header] = val;
            } else {
              mapped[targetKey] = mapped[targetKey] ? `${mapped[targetKey]}; ${val}` : val;
            }
          });

          if (sheet.target === 'companies') {
            const name = cleanStr(mapped.name, 250);
            if (!name) {
              failedCount++;
              return;
            }
            const norm = normalizeCompanyName(name);
            const hasContactInfo = Boolean(
              mapped.publicGeneralEmail ||
                mapped.publicCareersHrEmail ||
                mapped.publicPhone ||
                mapped.contactEnquiryPage,
            );
            if (!hasContactInfo) reviewCount++;

            const existing = existingByNorm.get(norm);
            const alreadyNew = createdCompByNorm.get(norm);

            if (alreadyNew) {
              skippedCount++;
              return;
            }

            if (existing) {
              if (duplicateStrategy === 'skip' || duplicateStrategy === 'add_new_only') {
                skippedCount++;
                return;
              }
              const patch: Partial<Company> = {};
              const copyableKeys: Array<keyof Company> = [
                'region', 'country', 'cityBase', 'businessCategory', 'servicesMarket',
                'technologySkills', 'officialWebsite', 'contactEnquiryPage', 'publicGeneralEmail',
                'publicCareersHrEmail', 'publicPhone', 'publicFounderLeader', 'publicRole',
                'publicDirectContact', 'remoteFromIndiaStatus', 'hiringEvidenceRole',
                'sourceVerificationUrl', 'linkedinCompanySearch', 'contactDataQuality',
                'suggestedOutreachRoute', 'igsPriority', 'pipelineStage', 'outreachStatus',
                'nextAction',
              ];
              copyableKeys.forEach((k) => {
                if (mapped[k]) {
                  (patch as Record<string, unknown>)[k] = mapped[k];
                }
              });
              if (mapped.notes) {
                patch.notes = existing.notes
                  ? existing.notes.includes(mapped.notes)
                    ? existing.notes
                    : `${existing.notes}\n\n[Imported]: ${mapped.notes}`
                  : mapped.notes;
              }
              if (mapped.lastContactedDate) patch.lastContactedDate = parseDateInput(mapped.lastContactedDate);
              if (mapped.nextFollowUpDate) patch.nextFollowUpDate = parseDateInput(mapped.nextFollowUpDate);
              if (Object.keys(extra).length > 0) {
                patch.extraFields = cleanExtraFields({ ...(existing.extraFields || {}), ...extra });
              }
              updatedCompanies.push({ id: existing.id, existing, patch });
              return;
            }

            const newId = generateDocId('cmp');
            createdCompByNorm.set(norm, { id: newId, name });
            newCompanies.push({
              id: newId,
              data: {
                name,
                region: mapped.region || '',
                country: mapped.country || '',
                cityBase: mapped.cityBase || '',
                businessCategory: mapped.businessCategory || '',
                servicesMarket: mapped.servicesMarket || '',
                technologySkills: mapped.technologySkills || '',
                officialWebsite: mapped.officialWebsite || '',
                contactEnquiryPage: mapped.contactEnquiryPage || '',
                publicGeneralEmail: mapped.publicGeneralEmail || '',
                publicCareersHrEmail: mapped.publicCareersHrEmail || '',
                publicPhone: mapped.publicPhone || '',
                publicFounderLeader: mapped.publicFounderLeader || '',
                publicRole: mapped.publicRole || '',
                publicDirectContact: mapped.publicDirectContact || '',
                remoteFromIndiaStatus: mapped.remoteFromIndiaStatus || '',
                hiringEvidenceRole: mapped.hiringEvidenceRole || '',
                sourceVerificationUrl: mapped.sourceVerificationUrl || '',
                notes: mapped.notes || '',
                linkedinCompanySearch: mapped.linkedinCompanySearch || '',
                contactDataQuality: mapped.contactDataQuality || (hasContactInfo ? 'Good' : 'Needs Verification'),
                suggestedOutreachRoute: mapped.suggestedOutreachRoute || '',
                igsPriority: mapped.igsPriority || 'Medium',
                pipelineStage: mapped.pipelineStage || (hasContactInfo ? 'New Lead' : 'Researching'),
                outreachStatus: mapped.outreachStatus || 'Not Contacted',
                assignedOwner: defaultOwner,
                nextAction: mapped.nextAction || '',
                lastContactedDate: parseDateInput(mapped.lastContactedDate),
                nextFollowUpDate: parseDateInput(mapped.nextFollowUpDate),
                extraFields: cleanExtraFields(extra),
              },
            });
          } else if (sheet.target === 'jobs') {
            const companyName = cleanStr(mapped.companyName, 250);
            if (!companyName) {
              failedCount++;
              return;
            }
            const norm = normalizeCompanyName(companyName);
            const linked = existingByNorm.get(norm) || createdCompByNorm.get(norm);
            const hasListingUrl = Boolean(mapped.jobListingUrl);
            if (!hasListingUrl) reviewCount++;

            newJobs.push({
              id: generateDocId('job'),
              data: {
                companyId: linked?.id || '',
                companyName,
                region: mapped.region || '',
                country: mapped.country || '',
                cityBase: mapped.cityBase || '',
                remoteFromIndiaStatus: mapped.remoteFromIndiaStatus || '',
                hiringEvidenceRole: mapped.hiringEvidenceRole || '',
                jobTitle: mapped.jobTitle || mapped.hiringEvidenceRole || 'Role Lead (Needs Verification)',
                officialWebsite: mapped.officialWebsite || '',
                contactEnquiryPage: mapped.contactEnquiryPage || '',
                publicCareersHrEmail: mapped.publicCareersHrEmail || '',
                publicGeneralEmail: mapped.publicGeneralEmail || '',
                publicPhone: mapped.publicPhone || '',
                publicFounderLeader: mapped.publicFounderLeader || '',
                sourceVerificationUrl: mapped.sourceVerificationUrl || '',
                notes: mapped.notes || '',
                igsPriority: mapped.igsPriority || 'Medium',
                requiredSkills: mapped.requiredSkills || '',
                salaryRange: mapped.salaryRange || '',
                workMode: mapped.workMode || 'Remote',
                jobListingUrl: mapped.jobListingUrl || '',
                applicationStatus: mapped.applicationStatus || 'Discovered',
                dateDiscovered: todayIsoDate(),
                isVerifiedVacancy: false,
                extraFields: cleanExtraFields(extra),
              },
            });
          } else if (sheet.target === 'outreach') {
            const companyName = cleanStr(mapped.companyName, 250);
            if (!companyName) {
              failedCount++;
              return;
            }
            const norm = normalizeCompanyName(companyName);
            const existingComp = existingByNorm.get(norm);
            const createdComp = createdCompByNorm.get(norm);
            let targetCompanyId = existingComp?.id || createdComp?.id || '';

            const contactedRaw = (mapped.contacted || '').toLowerCase();
            const wasContacted =
              contactedRaw === 'yes' ||
              contactedRaw === 'true' ||
              contactedRaw === '1' ||
              Boolean(mapped.dateContacted);
            const dateContacted = parseDateInput(mapped.dateContacted);
            const followUpDate = parseDateInput(mapped.followUpDate);
            const responseNotes = mapped.responseNotes || '';
            const nextAction = mapped.nextAction || '';
            const extraText = Object.entries(extra)
              .map(([k, v]) => `${k}: ${v}`)
              .join(' | ');

            if (!targetCompanyId) {
              targetCompanyId = generateDocId('cmp');
              createdCompByNorm.set(norm, { id: targetCompanyId, name: companyName });
              newCompanies.push({
                id: targetCompanyId,
                data: {
                  name: companyName,
                  publicGeneralEmail: mapped.publicGeneralEmail || '',
                  igsPriority: mapped.igsPriority || 'Medium',
                  pipelineStage: wasContacted ? 'Contacted' : 'New Lead',
                  outreachStatus: mapped.outreachStatus || (wasContacted ? 'Email Sent' : 'Not Contacted'),
                  lastContactedDate: dateContacted,
                  nextFollowUpDate: followUpDate,
                  nextAction,
                  notes: [responseNotes, extraText].filter(Boolean).join('\n'),
                  assignedOwner: defaultOwner,
                },
              });
            } else if (existingComp && duplicateStrategy !== 'add_new_only') {
              const patch: Partial<Company> = {};
              if (dateContacted) patch.lastContactedDate = dateContacted;
              if (followUpDate) patch.nextFollowUpDate = followUpDate;
              if (nextAction) patch.nextAction = nextAction;
              if (mapped.outreachStatus) patch.outreachStatus = mapped.outreachStatus;
              else if (wasContacted && existingComp.outreachStatus === 'Not Contacted') {
                patch.outreachStatus = 'Email Sent';
                patch.pipelineStage = 'Contacted';
              }
              if (Object.keys(patch).length > 0) {
                updatedCompanies.push({ id: existingComp.id, existing: existingComp, patch });
              }
            }

            if (wasContacted || responseNotes || nextAction) {
              newActivities.push({
                id: generateDocId('out'),
                data: {
                  companyId: targetCompanyId,
                  companyName,
                  contactName: mapped.contactName || '',
                  interactionType: mapped.interactionType || 'Email',
                  dateTime: dateContacted || todayIsoDate(),
                  subject: `Imported from ${sheet.name}`,
                  messageSummary: responseNotes || (wasContacted ? 'Marked as contacted in spreadsheet' : 'Tracked in Contact Tracker'),
                  responseReceived: /repli|respon|interest|call|meet/i.test(responseNotes),
                  outcome: mapped.outreachStatus || (wasContacted ? 'Contacted' : 'Planned'),
                  nextAction,
                  followUpDate,
                  internalNotes: extraText,
                },
              });
            }
          }
        });
      }

      const sheetsImported = selectedSheets.map((s) => s.name);

      await onCommitImport({
        batchId,
        fileName: workbook.fileName,
        sheetsImported,
        newCompanies,
        updatedCompanies,
        newContacts,
        newJobs,
        newActivities,
        totalRows,
        skippedCount,
        reviewCount,
        failedCount,
        readmeContent,
      });

      setReport({
        fileName: workbook.fileName,
        totalRows,
        createdCount: newCompanies.length + newContacts.length + newJobs.length + newActivities.length,
        updatedCount: updatedCompanies.length,
        skippedCount,
        reviewCount,
        failedCount,
        sheetsImported,
      });
      setStep(6);
    } finally {
      setCommitting(false);
    }
  };

  const activeSheet = workbook?.sheets[activeSheetIdx] || null;
  const stepLabels = ['1. Upload', '2. Preview', '3. Column Map', '4. Validate', '5. Options', '6. Report'];

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-zinc-200 dark:border-[#3A3B40]">
        <div>
          <p className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC] mb-1">
            Spreadsheet Pipeline · Supports .xlsx, .xls &amp; .csv
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-[#F5F2E9]">Import &amp; Export</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={downloadIgsWorkbookTemplate}
            className="nb-btn px-3.5 py-2 bg-white dark:bg-[#202124] text-xs text-zinc-700 dark:text-zinc-300 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-zinc-500 dark:text-[#B8B5AC]" />
            <span>Download IGS 4-Sheet Template</span>
          </button>
        </div>
      </div>

      {/* 6-Step Import Wizard */}
      <section className="nb-card p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <StickyHeading color="yellow">Excel / CSV Import Wizard</StickyHeading>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {stepLabels.map((lbl, idx) => {
              const sNum = (idx + 1) as 1 | 2 | 3 | 4 | 5 | 6;
              return (
                <span
                  key={lbl}
                  className={`px-2.5 py-1 rounded-md border font-medium transition-colors ${
                    step === sNum
                      ? 'bg-[#FEF3B3] dark:bg-[#FFE45C]/20 border-[#18181B] dark:border-[#FFE45C]/80 text-zinc-950 dark:text-[#F5F2E9] font-semibold'
                      : step > sNum
                        ? 'bg-[#ECFDF3] dark:bg-emerald-500/15 border-[#86EFAC] dark:border-emerald-500/40 text-[#15803D] dark:text-emerald-400'
                        : 'bg-[#FAFAF6] dark:bg-[#2A2B2F] border-zinc-200 dark:border-[#3A3B40] text-zinc-400'
                  }`}
                >
                  {lbl}
                </span>
              );
            })}
          </div>
        </div>

        {/* STEP 1: UPLOAD */}
        {step === 1 && (
          <div className="space-y-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                const f = e.dataTransfer.files?.[0];
                if (f) handleFile(f);
              }}
              className={`border-2 border-dashed rounded-xl p-10 sm:p-12 text-center transition-colors ${
                dragActive
                  ? 'border-[#18181B] dark:border-[#FFE45C]/80 bg-[#FEF3B3]/35 dark:bg-[#FFE45C]/12'
                  : 'border-zinc-300 dark:border-[#55545A] bg-[#FAFAF6]/70 dark:bg-[#2A2B2F]/70 hover:border-zinc-400 dark:hover:border-zinc-500'
              }`}
            >
              <div className="w-12 h-12 rounded-xl bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] shadow-2xs flex items-center justify-center mx-auto mb-4">
                <Upload className="w-5 h-5 text-zinc-700 dark:text-zinc-300" />
              </div>
              <h2 className="text-base sm:text-lg font-semibold text-zinc-950 dark:text-[#F5F2E9]">
                Drop IGS_Experiential_Tech_Company_CRM.xlsx here
              </h2>
              <p className="text-xs sm:text-sm text-zinc-500 dark:text-[#B8B5AC] max-w-lg mx-auto mt-1.5 mb-6 leading-relaxed">
                Supports multi-sheet Excel workbooks (.xlsx, .xls) and CSV files. Automatically detects Master Company List, Remote Job Leads, Contact Tracker, and Read Me sheets.
              </p>
              <label className="nb-btn-primary px-5 py-2.5 text-xs inline-flex items-center gap-2 cursor-pointer">
                <span>Choose File from Computer</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFile(f);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>

            {parseError && (
              <div className="p-3.5 bg-[#FEF2F2] dark:bg-red-500/15 border border-[#FECACA] dark:border-red-500/35 rounded-lg text-xs font-medium text-[#B91C1C] dark:text-red-400 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{parseError}</span>
              </div>
            )}
          </div>
        )}

        {/* STEP 2: PREVIEW & SHEET SELECTION */}
        {step === 2 && workbook && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-zinc-600 dark:text-[#B8B5AC]">
                File: <strong className="font-semibold text-zinc-950 dark:text-[#F5F2E9]">{workbook.fileName}</strong> ·{' '}
                <span className="tabular-nums">{workbook.sheets.length} sheet(s) detected</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setWorkbook(null);
                  setStep(1);
                }}
                className="text-[#1D4ED8] dark:text-blue-400 font-medium hover:underline underline-offset-2 cursor-pointer"
              >
                Upload a different file
              </button>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {workbook.sheets.map((s, idx) => (
                <div
                  key={s.name}
                  className={`p-3.5 rounded-xl border transition-colors space-y-2.5 ${
                    activeSheetIdx === idx
                      ? 'bg-[#FEF3B3]/30 dark:bg-[#FFE45C]/10 border-[#18181B] dark:border-[#FFE45C]/80 shadow-[0_2px_0_#18181B]'
                      : 'bg-white dark:bg-[#202124] border-zinc-200 dark:border-[#3A3B40]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-[#F5F2E9] cursor-pointer truncate">
                      <input
                        type="checkbox"
                        checked={s.selected}
                        onChange={() => {
                          setWorkbook({
                            ...workbook,
                            sheets: workbook.sheets.map((sh) =>
                              sh.name === s.name ? { ...sh, selected: !sh.selected } : sh,
                            ),
                          });
                        }}
                        className="rounded border-zinc-300 dark:border-[#55545A] accent-zinc-900"
                      />
                      <span className="truncate">{s.name}</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setActiveSheetIdx(idx)}
                      className="text-xs font-medium text-[#1D4ED8] dark:text-blue-400 hover:underline cursor-pointer shrink-0"
                    >
                      Preview
                    </button>
                  </div>
                  <div className="font-mono-tabular text-xs text-zinc-500 dark:text-[#B8B5AC]">
                    {s.target === 'readme' ? 'Documentation Text' : `${s.rows.length} rows · ${s.headers.length} cols`}
                  </div>
                  <select
                    value={s.target}
                    onChange={(e) => updateSheetTarget(s.name, e.target.value as SheetTargetType)}
                    className="nb-input w-full px-2.5 py-1.5 text-xs"
                  >
                    <option value="companies">Import → Companies</option>
                    <option value="jobs">Import → Job Opportunities</option>
                    <option value="outreach">Import → Contact Tracker / Outreach</option>
                    <option value="readme">Store → Read Me Notes</option>
                  </select>
                </div>
              ))}
            </div>

            {/* Active Sheet Preview */}
            {activeSheet && (
              <div className="border border-zinc-200 dark:border-[#3A3B40] rounded-xl bg-white dark:bg-[#202124] p-4 space-y-3">
                <div className="text-xs text-zinc-500 dark:text-[#B8B5AC] flex flex-wrap justify-between gap-2">
                  <span>
                    Previewing: <strong className="font-semibold text-zinc-900 dark:text-[#F5F2E9]">{activeSheet.name}</strong>
                  </span>
                  {activeSheet.target !== 'readme' && (
                    <span className="tabular-nums">
                      Showing first {Math.min(5, activeSheet.rows.length)} of {activeSheet.rows.length} rows
                    </span>
                  )}
                </div>
                {activeSheet.target === 'readme' ? (
                  <pre className="text-xs whitespace-pre-wrap bg-[#FAFAF6] dark:bg-[#2A2B2F] p-3.5 rounded-lg border border-zinc-200 dark:border-[#3A3B40] max-h-48 overflow-y-auto text-zinc-700 dark:text-zinc-300">
                    {activeSheet.rawText || '(Empty sheet)'}
                  </pre>
                ) : (
                  <div className="overflow-x-auto border border-zinc-200 dark:border-[#3A3B40] rounded-lg">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#FAFAF6] dark:bg-[#2A2B2F] border-b border-zinc-200 dark:border-[#3A3B40] font-medium text-zinc-500 dark:text-[#B8B5AC]">
                          {activeSheet.headers.slice(0, 10).map((h) => (
                            <th key={h} className="py-2.5 px-3 whitespace-nowrap font-medium">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100 dark:divide-[#34353A]">
                        {activeSheet.rows.slice(0, 5).map((r, rIdx) => (
                          <tr key={rIdx} className="hover:bg-[#FAFAF6]/70 dark:hover:bg-[#2A2B2F]/80">
                            {activeSheet.headers.slice(0, 10).map((h) => (
                              <td key={h} className="py-2 px-3 max-w-[180px] truncate text-zinc-800 dark:text-zinc-200">
                                {r[h] || <span className="text-zinc-400">blank</span>}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-between pt-2">
              <button type="button" onClick={() => setStep(1)} className="nb-btn px-4 py-2 bg-white dark:bg-[#202124] text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                ← Back
              </button>
              <button
                type="button"
                disabled={selectedSheets.length === 0}
                onClick={() => setStep(3)}
                className="nb-btn-primary px-5 py-2 text-xs cursor-pointer"
              >
                Next: Column Mapping →
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: COLUMN MAPPING */}
        {step === 3 && workbook && (
          <div className="space-y-4">
            <p className="text-xs text-zinc-600 dark:text-[#B8B5AC] leading-relaxed">
              Verify automatic column mappings. Unmatched columns default to <strong className="text-zinc-900 dark:text-[#F5F2E9]">Preserve in Extra Fields</strong> so no data is lost.
            </p>
            {selectedSheets
              .filter((s) => s.target !== 'readme')
              .map((sheet) => {
                const options =
                  sheet.target === 'companies'
                    ? COMPANY_FIELD_OPTIONS
                    : sheet.target === 'jobs'
                      ? JOB_FIELD_OPTIONS
                      : OUTREACH_FIELD_OPTIONS;
                const sheetMap = mappings[sheet.name] || {};
                return (
                  <div key={sheet.name} className="border border-zinc-200 dark:border-[#3A3B40] rounded-xl bg-white dark:bg-[#202124] p-4 space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-zinc-900 dark:text-[#F5F2E9]">
                        {sheet.name} <span className="font-normal text-zinc-500 dark:text-[#B8B5AC]">({sheet.target})</span>
                      </span>
                      <span className="font-mono-tabular text-zinc-500 dark:text-[#B8B5AC]">{sheet.headers.length} columns</span>
                    </div>
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {sheet.headers.map((header) => {
                        const val = sheetMap[header] || '__extra__';
                        return (
                          <div
                            key={header}
                            className={`p-2.5 rounded-lg border text-xs space-y-1.5 ${
                              val === '__extra__'
                                ? 'bg-[#EFF6FF]/60 dark:bg-blue-500/12 border-[#BFDBFE] dark:border-blue-500/30'
                                : 'bg-[#FAFAF6] dark:bg-[#2A2B2F] border-zinc-200 dark:border-[#3A3B40]'
                            }`}
                          >
                            <div className="font-medium text-zinc-800 dark:text-zinc-200 truncate" title={header}>
                              {header}
                            </div>
                            <select
                              value={val}
                              onChange={(e) => {
                                setMappings((prev) => ({
                                  ...prev,
                                  [sheet.name]: { ...(prev[sheet.name] || {}), [header]: e.target.value },
                                }));
                              }}
                              className="nb-input w-full px-2.5 py-1.5 text-xs"
                            >
                              {options.map((opt) => (
                                <option key={opt.key} value={opt.key}>{opt.label}</option>
                              ))}
                            </select>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

            <div className="flex justify-between pt-2">
              <button type="button" onClick={() => setStep(2)} className="nb-btn px-4 py-2 bg-white dark:bg-[#202124] text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                ← Back
              </button>
              <button type="button" onClick={() => setStep(4)} className="nb-btn-primary px-5 py-2 text-xs cursor-pointer">
                Next: Validate Data →
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: DATA VALIDATION & ROW SELECTION */}
        {step === 4 && workbook && (
          <div className="space-y-4">
            <div className="grid sm:grid-cols-4 gap-3 text-xs">
              <div className="p-4 rounded-xl bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40]">
                <div className="font-medium text-zinc-500 dark:text-[#B8B5AC]">Errors (Missing Name)</div>
                <div className="text-2xl font-bold tabular-nums text-zinc-950 dark:text-[#F5F2E9] mt-1">
                  {allIssues.filter((i) => i.severity === 'error').length}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-[#FEF3B3]/40 dark:bg-[#FFE45C]/15 border border-[#E5C940] dark:border-[#FFE45C]/40">
                <div className="font-medium text-zinc-700 dark:text-zinc-300">Duplicates Detected</div>
                <div className="text-2xl font-bold tabular-nums text-zinc-950 dark:text-[#F5F2E9] mt-1">
                  {allIssues.filter((i) => i.code === 'duplicate_existing' || i.code === 'duplicate_file').length}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-[#FEF2F2] dark:bg-red-500/15 border border-[#FECACA] dark:border-red-500/35">
                <div className="font-medium text-[#B91C1C] dark:text-red-400">Email / Contact Flags</div>
                <div className="text-2xl font-bold tabular-nums text-[#B91C1C] dark:text-red-400 mt-1">
                  {allIssues.filter((i) => i.code === 'invalid_email' || i.code === 'incomplete_contact').length}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40]">
                <div className="font-medium text-zinc-500 dark:text-[#B8B5AC]">Blank Cells Preserved</div>
                <div className="text-2xl font-bold tabular-nums text-zinc-950 dark:text-[#F5F2E9] mt-1">
                  {Object.values(validationBySheet).reduce((acc, v) => acc + v.blankCellCount, 0)}
                </div>
              </div>
            </div>

            {allIssues.length > 0 && (
              <div className="border border-zinc-200 dark:border-[#3A3B40] rounded-xl bg-white dark:bg-[#202124] p-4 max-h-52 overflow-y-auto space-y-2 text-xs">
                <div className="font-semibold text-zinc-700 dark:text-zinc-300">Validation Findings (first 50)</div>
                {allIssues.slice(0, 50).map((issue, i) => (
                  <div
                    key={i}
                    className={`px-3 py-2 rounded-lg border ${
                      issue.severity === 'error'
                        ? 'bg-[#FEF2F2] dark:bg-red-500/15 border-[#FECACA] dark:border-red-500/35 text-[#B91C1C] dark:text-red-400'
                        : 'bg-[#FAFAF6] dark:bg-[#2A2B2F] border-zinc-200 dark:border-[#3A3B40] text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    <span className="font-mono-tabular font-semibold">[{issue.sheetName} · Row {issue.rowIndex + 2}]</span>{' '}
                    <strong className="text-zinc-950 dark:text-[#F5F2E9]">{issue.companyName}</strong> — {issue.message}
                  </div>
                ))}
              </div>
            )}

            {/* Row selection preview per sheet */}
            {selectedSheets
              .filter((s) => s.target !== 'readme')
              .map((sheet) => {
                const excluded = deselectedRows[sheet.name] || new Set<number>();
                const nameHeader = Object.entries(mappings[sheet.name] || {}).find(
                  ([, t]) => t === 'name' || t === 'companyName',
                )?.[0];
                return (
                  <div key={sheet.name} className="border border-zinc-200 dark:border-[#3A3B40] rounded-xl bg-white dark:bg-[#202124] p-4 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-zinc-900 dark:text-[#F5F2E9] tabular-nums">
                        Select rows to import from {sheet.name} ({sheet.rows.length - excluded.size}/{sheet.rows.length} selected)
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (excluded.size === 0) {
                            setDeselectedRows((p) => ({
                              ...p,
                              [sheet.name]: new Set(sheet.rows.map((_, idx) => idx)),
                            }));
                          } else {
                            setDeselectedRows((p) => ({ ...p, [sheet.name]: new Set() }));
                          }
                        }}
                        className="text-[#1D4ED8] dark:text-blue-400 font-medium hover:underline cursor-pointer"
                      >
                        {excluded.size === 0 ? 'Deselect all' : 'Select all'}
                      </button>
                    </div>
                    <div className="max-h-40 overflow-y-auto divide-y divide-zinc-100 dark:divide-[#34353A] text-xs">
                      {sheet.rows.slice(0, 80).map((r, idx) => (
                        <label key={idx} className="py-2 flex items-center gap-2.5 cursor-pointer hover:bg-[#FAFAF6]/70 dark:hover:bg-[#2A2B2F]/80 px-1 rounded">
                          <input
                            type="checkbox"
                            checked={!excluded.has(idx)}
                            onChange={() => toggleRowSelection(sheet.name, idx)}
                            className="rounded border-zinc-300 dark:border-[#55545A] accent-zinc-900"
                          />
                          <span className="font-mono-tabular text-zinc-400 w-10">#{idx + 2}</span>
                          <span className="font-medium text-zinc-800 dark:text-zinc-200 truncate">
                            {(nameHeader ? r[nameHeader] : Object.values(r)[0]) || '(Missing Name)'}
                          </span>
                        </label>
                      ))}
                      {sheet.rows.length > 80 && (
                        <div className="py-2 text-zinc-500 dark:text-[#B8B5AC] font-mono-tabular">
                          + {sheet.rows.length - 80} additional rows selected by default
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

            <div className="flex justify-between pt-2">
              <button type="button" onClick={() => setStep(3)} className="nb-btn px-4 py-2 bg-white dark:bg-[#202124] text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                ← Back
              </button>
              <button type="button" onClick={() => setStep(5)} className="nb-btn-primary px-5 py-2 text-xs cursor-pointer">
                Next: Import Options →
              </button>
            </div>
          </div>
        )}

        {/* STEP 5: IMPORT OPTIONS */}
        {step === 5 && workbook && (
          <div className="space-y-4">
            <div className="bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] rounded-xl p-5 space-y-3.5">
              <div className="text-sm font-semibold text-zinc-900 dark:text-[#F5F2E9]">How should duplicate companies be handled?</div>
              <div className="space-y-2.5 text-xs">
                {[
                  {
                    id: 'skip' as DuplicateStrategy,
                    title: 'Skip duplicate companies (Recommended for first import)',
                    desc: 'Creates new company records and leaves existing companies untouched.',
                  },
                  {
                    id: 'update' as DuplicateStrategy,
                    title: 'Update existing records with non-blank spreadsheet values',
                    desc: 'Merges new non-blank columns, appends notes, and preserves existing source URLs without wiping existing fields.',
                  },
                  {
                    id: 'add_new_only' as DuplicateStrategy,
                    title: 'Add new records only (strict no-overwrite)',
                    desc: 'Only adds brand-new companies and ignores matching company rows across sheets.',
                  },
                ].map((opt) => (
                  <label
                    key={opt.id}
                    className={`block p-3.5 rounded-xl border transition-colors cursor-pointer ${
                      duplicateStrategy === opt.id
                        ? 'bg-[#FEF3B3]/35 dark:bg-[#FFE45C]/12 border-[#18181B] dark:border-[#FFE45C]/80'
                        : 'bg-[#FAFAF6]/70 dark:bg-[#2A2B2F]/70 border-zinc-200 dark:border-[#3A3B40] hover:border-zinc-300 dark:hover:border-zinc-600'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 font-semibold text-zinc-900 dark:text-[#F5F2E9]">
                      <input
                        type="radio"
                        name="dupStrategy"
                        checked={duplicateStrategy === opt.id}
                        onChange={() => setDuplicateStrategy(opt.id)}
                        className="accent-zinc-900"
                      />
                      <span>{opt.title}</span>
                    </div>
                    <p className="text-zinc-600 dark:text-[#B8B5AC] mt-1 pl-6 leading-relaxed">{opt.desc}</p>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex justify-between pt-2">
              <button type="button" onClick={() => setStep(4)} className="nb-btn px-4 py-2 bg-white dark:bg-[#202124] text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                ← Back
              </button>
              <button
                type="button"
                disabled={committing}
                onClick={handleExecuteImport}
                className="nb-btn-primary px-6 py-2 text-xs cursor-pointer"
              >
                {committing ? 'Importing into Database...' : 'Confirm & Run Import'}
              </button>
            </div>
          </div>
        )}

        {/* STEP 6: IMPORT REPORT */}
        {step === 6 && report && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-[#ECFDF3] dark:bg-emerald-500/15 border border-[#86EFAC] dark:border-emerald-500/40 flex items-center gap-3">
              <CheckCircle2 className="w-6 h-6 text-[#15803D] dark:text-emerald-400 shrink-0" />
              <div>
                <div className="font-semibold text-sm text-zinc-950 dark:text-[#F5F2E9]">Import Complete — {report.fileName}</div>
                <div className="text-xs text-[#15803D] dark:text-emerald-400 mt-0.5">
                  Sheets processed: {report.sheetsImported.join(', ')}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                { label: 'Rows Processed', val: report.totalRows },
                { label: 'New Created', val: report.createdCount },
                { label: 'Existing Updated', val: report.updatedCount },
                { label: 'Duplicates Skipped', val: report.skippedCount },
                { label: 'Flagged for Review', val: report.reviewCount },
                { label: 'Failed Rows', val: report.failedCount },
              ].map((stat) => (
                <div key={stat.label} className="p-3.5 rounded-xl bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40]">
                  <div className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC]">{stat.label}</div>
                  <div className="text-2xl font-bold tabular-nums text-zinc-950 dark:text-[#F5F2E9] mt-1">{stat.val}</div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setWorkbook(null);
                setReport(null);
                setStep(1);
              }}
              className="nb-btn-primary px-4 py-2 text-xs cursor-pointer"
            >
              Import Another Spreadsheet
            </button>
          </div>
        )}
      </section>

      {/* EXPORT CENTER */}
      <section className="nb-card p-6 space-y-4">
        <StickyHeading color="green">Export Center (.xlsx &amp; .csv)</StickyHeading>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs">
          {[
            {
              title: `All Companies (${companies.length})`,
              desc: 'Preserves all 23 Master Company columns plus CRM pipeline & extra fields.',
              onXlsx: () => exportCompanies(companies, 'xlsx'),
              onCsv: () => exportCompanies(companies, 'csv'),
            },
            {
              title: `Contacts Directory (${contacts.length})`,
              desc: 'Verified decision-makers, roles, emails, phone numbers, and follow-ups.',
              onXlsx: () => exportContacts(contacts, 'xlsx'),
              onCsv: () => exportContacts(contacts, 'csv'),
            },
            {
              title: `Outreach History (${activities.length})`,
              desc: 'Chronological communication log with outcomes and next actions.',
              onXlsx: () => exportOutreach(activities, 'xlsx'),
              onCsv: () => exportOutreach(activities, 'csv'),
            },
            {
              title: `Job Opportunities (${jobs.length})`,
              desc: 'Remote-from-India leads, vacancy verification flags, and interview tracker.',
              onXlsx: () => exportJobs(jobs, 'xlsx'),
              onCsv: () => exportJobs(jobs, 'csv'),
            },
            {
              title: `Tasks & Follow-ups (${tasks.length})`,
              desc: 'Scheduled tasks, due dates, owners, and completion logs.',
              onXlsx: () => exportTasks(tasks, 'xlsx'),
              onCsv: () => exportTasks(tasks, 'csv'),
            },
            {
              title: 'Full Analytics Report',
              desc: 'Multi-sheet Excel report summarizing companies, outreach, and jobs.',
              onXlsx: () => exportFullAnalyticsReport({ companies, contacts, activities, jobs, tasks }),
            },
          ].map((exp) => (
            <div key={exp.title} className="p-4 rounded-xl bg-[#FAFAF6] dark:bg-[#2A2B2F] border border-zinc-200 dark:border-[#3A3B40] flex flex-col justify-between gap-3.5">
              <div>
                <div className="font-semibold text-sm text-zinc-950 dark:text-[#F5F2E9]">{exp.title}</div>
                <p className="text-zinc-600 dark:text-[#B8B5AC] mt-1 leading-relaxed">{exp.desc}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={exp.onXlsx}
                  className="nb-btn px-3 py-1.5 bg-white dark:bg-[#202124] text-xs text-zinc-800 dark:text-zinc-200 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-zinc-500 dark:text-[#B8B5AC]" />
                  <span>Excel (.xlsx)</span>
                </button>
                {exp.onCsv && (
                  <button
                    type="button"
                    onClick={exp.onCsv}
                    className="nb-btn px-3 py-1.5 bg-white dark:bg-[#202124] text-xs text-zinc-700 dark:text-zinc-300 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-zinc-500 dark:text-[#B8B5AC]" />
                    <span>CSV</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* IMPORT HISTORY & UNDO */}
      <section className="nb-card p-6 space-y-4">
        <StickyHeading color="blue">Import History &amp; Batch Undo</StickyHeading>
        {importHistory.length === 0 ? (
          <p className="text-xs text-zinc-500 dark:text-[#B8B5AC]">No spreadsheets imported yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#FAFAF6] dark:bg-[#2A2B2F] border-b border-zinc-200 dark:border-[#3A3B40] font-medium text-zinc-500 dark:text-[#B8B5AC]">
                  <th className="py-2.5 px-3 font-medium">File Name</th>
                  <th className="py-2.5 px-3 font-medium">Sheets</th>
                  <th className="py-2.5 px-3 font-medium">Created / Updated / Skipped</th>
                  <th className="py-2.5 px-3 font-medium">Imported At</th>
                  <th className="py-2.5 px-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-[#34353A]">
                {importHistory.map((h) => (
                  <tr key={h.id} className="hover:bg-[#FAFAF6]/70 dark:hover:bg-[#2A2B2F]/80">
                    <td className="py-3 px-3 font-semibold text-zinc-900 dark:text-[#F5F2E9]">{h.fileName}</td>
                    <td className="py-3 px-3 text-zinc-600 dark:text-[#B8B5AC]">
                      {(h.sheetsImported || []).join(', ')}
                    </td>
                    <td className="py-3 px-3 font-mono-tabular text-zinc-700 dark:text-zinc-300">
                      +{h.createdCount} new · {h.updatedCount} upd · {h.skippedCount} skip
                    </td>
                    <td className="py-3 px-3 font-mono-tabular text-zinc-500 dark:text-[#B8B5AC]">
                      {formatDateTime(h.createdAt)}
                    </td>
                    <td className="py-3 px-3 text-right">
                      {h.undone ? (
                        <StatusTag tone="neutral">Reverted</StatusTag>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setUndoTarget(h)}
                          className="nb-btn px-2.5 py-1 bg-white dark:bg-[#202124] text-xs text-[#B91C1C] dark:text-red-400 hover:bg-[#FEF2F2] dark:hover:bg-red-950/40 hover:border-[#FECACA] dark:hover:border-red-500/40 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Undo Import</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(undoTarget)}
        onClose={() => setUndoTarget(null)}
        title="Undo Import Batch"
        message={`Revert all newly created records from "${undoTarget?.fileName}"? This will delete records created in that batch and cannot be reversed.`}
        confirmLabel="Revert Import"
        loading={undoing}
        onConfirm={async () => {
          if (!undoTarget) return;
          setUndoing(true);
          try {
            await onUndoImport(undoTarget);
            setUndoTarget(null);
          } finally {
            setUndoing(false);
          }
        }}
      />
    </div>
  );
}
