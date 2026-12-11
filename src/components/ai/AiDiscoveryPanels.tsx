import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  Compass,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  UserSearch,
  Users,
} from 'lucide-react';
import type {
  AiProviderId,
  AiRunMeta,
  Company,
  Contact,
  DataAuditIssue,
  DiscoveredCompany,
  DiscoveredContact,
  SimilarCompanyResult,
  WorkspaceRole,
} from '../../types/crm';
import {
  apiDiscoverCompanies,
  apiFindContacts,
  apiFindSimilarCompanies,
  apiResearchCompany,
  apiVerifyData,
} from '../../lib/aiClient';
import { normalizeCompanyName, todayIsoDate } from '../../lib/validators';
import { SafeLink, StatusTag, StickyHeading } from '../ui/NotebookPrimitives';

const CONTACT_ROLE_CHIPS = [
  'Founder',
  'CEO',
  'HR Manager',
  'Recruiter',
  'Business Development Manager',
  'Studio Director',
];

function ConfidenceTag({ confidence }: { confidence?: string }) {
  const c = (confidence || 'Medium').toLowerCase();
  const tone = c === 'high' ? 'success' : c === 'low' ? 'accent' : 'info';
  return <StatusTag tone={tone}>{confidence || 'Medium'} confidence</StatusTag>;
}

// ==================== 1. AI COMPANY DISCOVERY ====================

export function DiscoverCompaniesPanel({
  companies,
  provider,
  userRole,
  onAddCompanies,
  onQueueCompanies,
  onRecordUsage,
}: {
  companies: Company[];
  provider: AiProviderId;
  userRole: WorkspaceRole;
  onAddCompanies: (items: DiscoveredCompany[]) => Promise<void>;
  onQueueCompanies: (items: DiscoveredCompany[], sourceFeature: string) => Promise<void>;
  onRecordUsage: (feature: string, meta: AiRunMeta, summary: string, resultsCount: number) => void;
}) {
  const [industry, setIndustry] = useState('Experiential Technology & Game Development');
  const [location, setLocation] = useState('India, UK, Europe, USA');
  const [services, setServices] = useState('Unity, Unreal Engine, AR/VR, Interactive Installations');
  const [keywords, setKeywords] = useState('XR agency, game co-development studio');
  const [count, setCount] = useState(6);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState<DiscoveredCompany[]>([]);
  const [selectedIdx, setSelectedIdx] = useState<Set<number>>(new Set());
  const [addedNames, setAddedNames] = useState<Set<string>>(new Set());
  const [lastMeta, setLastMeta] = useState<AiRunMeta | null>(null);

  const canWrite = userRole === 'Admin' || userRole === 'Manager';
  const existingNorm = useMemo(
    () => new Set(companies.map((c) => normalizeCompanyName(c.name))),
    [companies],
  );

  const handleSearch = async () => {
    if (loading) return;
    setLoading(true);
    setError('');
    try {
      const res = await apiDiscoverCompanies({
        industry,
        location,
        services,
        keywords,
        count,
        existingNames: companies.slice(0, 80).map((c) => c.name),
        provider,
      });
      setResults(res.companies);
      setLastMeta(res.meta);
      const initialSelect = new Set<number>();
      res.companies.forEach((c, idx) => {
        if (!existingNorm.has(normalizeCompanyName(c.name))) {
          initialSelect.add(idx);
        }
      });
      setSelectedIdx(initialSelect);
      onRecordUsage(
        'AI Company Discovery',
        res.meta,
        `${industry} (${location})`,
        res.companies.length,
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Company discovery failed.');
    } finally {
      setLoading(false);
    }
  };

  const toggleIdx = (idx: number) => {
    setSelectedIdx((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const selectedItems = results.filter((_, idx) => selectedIdx.has(idx));

  const handleCommit = async (mode: 'direct' | 'queue') => {
    if (!canWrite || selectedItems.length === 0 || saving) return;
    setSaving(true);
    setError('');
    try {
      if (mode === 'direct') {
        await onAddCompanies(selectedItems);
      } else {
        await onQueueCompanies(selectedItems, 'AI Company Discovery');
      }
      setAddedNames((prev) => {
        const next = new Set(prev);
        selectedItems.forEach((c) => next.add(normalizeCompanyName(c.name)));
        return next;
      });
      setSelectedIdx(new Set());
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save companies.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="nb-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StickyHeading color="yellow">AI Company Discovery</StickyHeading>
          <span className="text-xs text-zinc-500 dark:text-[#B8B5AC]">
            Live web search for real potential clients, verified websites &amp; public contact details
          </span>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="block">
            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1">Industry</span>
            <input
              type="text"
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              placeholder="e.g. Game Development, Experiential Tech"
              className="nb-input w-full px-3 py-2 text-xs"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1">Location / Region</span>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. India, UK, Germany, UAE"
              className="nb-input w-full px-3 py-2 text-xs"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1">Services / Tech Stack</span>
            <input
              type="text"
              value={services}
              onChange={(e) => setServices(e.target.value)}
              placeholder="Unity, Unreal, WebAR, 3D Installations"
              className="nb-input w-full px-3 py-2 text-xs"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1">Keywords &amp; Result Limit</span>
            <div className="flex gap-2">
              <input
                type="text"
                value={keywords}
                onChange={(e) => setKeywords(e.target.value)}
                placeholder="co-dev, interactive studio..."
                className="nb-input flex-1 px-3 py-2 text-xs"
              />
              <select
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                className="nb-input px-2 py-2 text-xs w-16"
                aria-label="Number of companies"
              >
                {[4, 6, 8, 10].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-[11px] text-zinc-500 dark:text-[#B8B5AC]">
            Zero-fabrication rule active: only publicly listed websites, emails, and sources are returned.
          </p>
          <button
            type="button"
            disabled={loading}
            onClick={handleSearch}
            className="nb-btn-primary px-4 py-2 text-xs inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
            <span>{loading ? 'Searching Live Web...' : 'Discover Potential Clients'}</span>
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-[#FEF2F2] dark:bg-red-500/15 border border-[#FECACA] dark:border-red-500/35 text-xs text-[#B91C1C] dark:text-red-400">
            {error}
          </div>
        )}
      </div>

      {results.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] rounded-xl px-4 py-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-zinc-950 dark:text-[#F5F2E9] tabular-nums">
                {results.length} companies found · {selectedItems.length} selected
              </span>
              {lastMeta && (
                <span className="font-mono-tabular text-[11px] text-zinc-500 dark:text-[#B8B5AC]">
                  via {lastMeta.provider} ({lastMeta.model})
                </span>
              )}
            </div>
            {canWrite && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={saving || selectedItems.length === 0}
                  onClick={() => handleCommit('queue')}
                  className="nb-btn px-3 py-1.5 bg-white dark:bg-[#202124] text-xs text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-blue-400" />
                  <span>Queue for Approval ({selectedItems.length})</span>
                </button>
                <button
                  type="button"
                  disabled={saving || selectedItems.length === 0}
                  onClick={() => handleCommit('direct')}
                  className="nb-btn-primary px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  <span>Add Selected to CRM ({selectedItems.length})</span>
                </button>
              </div>
            )}
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {results.map((cmp, idx) => {
              const norm = normalizeCompanyName(cmp.name);
              const isExisting = existingNorm.has(norm);
              const isAdded = addedNames.has(norm);
              const isSelected = selectedIdx.has(idx);
              return (
                <div
                  key={`${cmp.name}-${idx}`}
                  className={`nb-card p-4 space-y-3 transition-colors ${
                    isSelected ? 'ring-2 ring-[#FFE45C]' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <label className="flex items-start gap-2.5 cursor-pointer min-w-0">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={isAdded}
                        onChange={() => toggleIdx(idx)}
                        className="mt-1 rounded border-zinc-300 dark:border-[#55545A] accent-zinc-900 cursor-pointer"
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-zinc-950 dark:text-[#F5F2E9] truncate">{cmp.name}</div>
                        <div className="text-xs text-zinc-500 dark:text-[#B8B5AC]">
                          {[cmp.cityBase, cmp.country, cmp.businessCategory].filter(Boolean).join(' · ') || 'Studio'}
                        </div>
                      </div>
                    </label>
                    <div className="flex flex-wrap items-center gap-1 shrink-0">
                      {isAdded ? (
                        <StatusTag tone="success">Saved</StatusTag>
                      ) : isExisting ? (
                        <StatusTag tone="accent">In CRM</StatusTag>
                      ) : (
                        <StatusTag tone={cmp.igsPriority === 'High' ? 'accent' : 'neutral'}>
                          {cmp.igsPriority}
                        </StatusTag>
                      )}
                      <ConfidenceTag confidence={cmp.confidence} />
                    </div>
                  </div>

                  {cmp.servicesMarket && (
                    <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">{cmp.servicesMarket}</p>
                  )}

                  <div className="grid grid-cols-2 gap-2 text-[11px] bg-[#FAFAF6] dark:bg-[#2A2B2F] border border-zinc-200/80 dark:border-[#3A3B40]/80 rounded-lg p-2.5">
                    <div>
                      <span className="text-zinc-500 dark:text-[#B8B5AC] block">Tech / Skills</span>
                      <span className="font-mono-tabular text-zinc-800 dark:text-zinc-200">{cmp.technologySkills || '—'}</span>
                    </div>
                    <div>
                      <span className="text-zinc-500 dark:text-[#B8B5AC] block">Public Email</span>
                      <span className="font-mono-tabular text-zinc-800 dark:text-zinc-200 break-all">
                        {cmp.publicGeneralEmail || cmp.publicCareersHrEmail || 'Not publicly listed'}
                      </span>
                    </div>
                    <div>
                      <span className="text-zinc-500 dark:text-[#B8B5AC] block">Founder / Leader</span>
                      <span className="text-zinc-800 dark:text-zinc-200">
                        {cmp.publicFounderLeader ? `${cmp.publicFounderLeader}${cmp.publicRole ? ` (${cmp.publicRole})` : ''}` : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-zinc-500 dark:text-[#B8B5AC] block">Website</span>
                      <SafeLink href={cmp.officialWebsite} />
                    </div>
                  </div>

                  {cmp.notes && <p className="text-[11px] text-zinc-600 dark:text-[#B8B5AC]">{cmp.notes}</p>}

                  {cmp.sourceUrls && cmp.sourceUrls.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-zinc-100 dark:border-[#3A3B40]/80 text-[11px]">
                      <span className="text-zinc-400">Sources:</span>
                      {cmp.sourceUrls.slice(0, 3).map((u) => (
                        <SafeLink key={u} href={u} className="text-[11px]" />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ==================== 2. AI SIMILAR COMPANY FINDER ====================

export function SimilarCompaniesPanel({
  companies,
  initialCompanyId,
  provider,
  userRole,
  onAddCompanies,
  onQueueCompanies,
  onRecordUsage,
}: {
  companies: Company[];
  initialCompanyId?: string;
  provider: AiProviderId;
  userRole: WorkspaceRole;
  onAddCompanies: (items: DiscoveredCompany[]) => Promise<void>;
  onQueueCompanies: (items: DiscoveredCompany[], sourceFeature: string) => Promise<void>;
  onRecordUsage: (feature: string, meta: AiRunMeta, summary: string, resultsCount: number) => void;
}) {
  const [selectedCrmId, setSelectedCrmId] = useState(initialCompanyId || '');
  const [manualName, setManualName] = useState('');
  const [locationPref, setLocationPref] = useState('Global / India-friendly');
  const [count, setCount] = useState(6);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [seedAnalysis, setSeedAnalysis] = useState<{
    companyName: string;
    industry: string;
    services: string;
    technologies: string;
    businessModel: string;
  } | null>(null);
  const [results, setResults] = useState<SimilarCompanyResult[]>([]);
  const [selectedIdx, setSelectedIdx] = useState<Set<number>>(new Set());
  const [addedNames, setAddedNames] = useState<Set<string>>(new Set());

  const canWrite = userRole === 'Admin' || userRole === 'Manager';
  const existingNorm = useMemo(
    () => new Set(companies.map((c) => normalizeCompanyName(c.name))),
    [companies],
  );

  useEffect(() => {
    if (initialCompanyId) {
      setSelectedCrmId(initialCompanyId);
      setManualName('');
    }
  }, [initialCompanyId]);

  const seedCompany = companies.find((c) => c.id === selectedCrmId) || null;
  const effectiveName = manualName.trim() || seedCompany?.name || '';

  const handleFindSimilar = async () => {
    if (!effectiveName || loading) return;
    setLoading(true);
    setError('');
    try {
      const res = await apiFindSimilarCompanies({
        companyName: effectiveName,
        existingContext: seedCompany
          ? {
              businessCategory: seedCompany.businessCategory,
              servicesMarket: seedCompany.servicesMarket,
              technologySkills: seedCompany.technologySkills,
              country: seedCompany.country,
              officialWebsite: seedCompany.officialWebsite,
            }
          : undefined,
        locationPreference: locationPref,
        count,
        existingNames: companies.slice(0, 80).map((c) => c.name),
        provider,
      });
      setSeedAnalysis(res.seedAnalysis);
      setResults(res.similarCompanies);
      const nextSel = new Set<number>();
      res.similarCompanies.forEach((c, idx) => {
        if (!existingNorm.has(normalizeCompanyName(c.name))) nextSel.add(idx);
      });
      setSelectedIdx(nextSel);
      onRecordUsage('AI Similar Company Finder', res.meta, `Similar to ${effectiveName}`, res.similarCompanies.length);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Similar company search failed.');
    } finally {
      setLoading(false);
    }
  };

  const selectedItems = results.filter((_, idx) => selectedIdx.has(idx));

  const handleCommit = async (mode: 'direct' | 'queue') => {
    if (!canWrite || selectedItems.length === 0 || saving) return;
    setSaving(true);
    setError('');
    try {
      if (mode === 'direct') {
        await onAddCompanies(selectedItems);
      } else {
        await onQueueCompanies(selectedItems, 'AI Similar Company Finder');
      }
      setAddedNames((prev) => {
        const next = new Set(prev);
        selectedItems.forEach((c) => next.add(normalizeCompanyName(c.name)));
        return next;
      });
      setSelectedIdx(new Set());
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save similar companies.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="nb-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StickyHeading color="blue">AI Similar Company Finder</StickyHeading>
          <span className="text-xs text-zinc-500 dark:text-[#B8B5AC]">
            Analyze a reference company&apos;s stack &amp; business model to rank lookalike prospects
          </span>
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          <label className="block">
            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1">Pick Existing CRM Company</span>
            <select
              value={selectedCrmId}
              onChange={(e) => {
                setSelectedCrmId(e.target.value);
                if (e.target.value) setManualName('');
              }}
              className="nb-input w-full px-3 py-2 text-xs"
            >
              <option value="">-- Choose from CRM --</option>
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.country ? `(${c.country})` : ''}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1">Or Enter Any Company Name</span>
            <input
              type="text"
              value={manualName}
              onChange={(e) => {
                setManualName(e.target.value);
                if (e.target.value) setSelectedCrmId('');
              }}
              placeholder="e.g. Moment Factory, Framestore, Kwalee..."
              className="nb-input w-full px-3 py-2 text-xs"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1">Region Preference &amp; Limit</span>
            <div className="flex gap-2">
              <input
                type="text"
                value={locationPref}
                onChange={(e) => setLocationPref(e.target.value)}
                className="nb-input flex-1 px-3 py-2 text-xs"
              />
              <select
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                className="nb-input px-2 py-2 text-xs w-16"
              >
                {[4, 6, 8, 10].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            disabled={loading || !effectiveName}
            onClick={handleFindSimilar}
            className="nb-btn-primary px-4 py-2 text-xs inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Compass className="w-3.5 h-3.5" />}
            <span>{loading ? 'Analyzing & Ranking...' : `Find Similar to "${effectiveName || '...'}"`}</span>
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-[#FEF2F2] dark:bg-red-500/15 border border-[#FECACA] dark:border-red-500/35 text-xs text-[#B91C1C] dark:text-red-400">
            {error}
          </div>
        )}
      </div>

      {seedAnalysis && (
        <div className="bg-[#EFF6FF] dark:bg-blue-500/15 border border-[#BFDBFE] dark:border-blue-500/30 rounded-xl p-4 space-y-2">
          <div className="text-xs font-bold text-[#1D4ED8] dark:text-blue-400 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Seed Analysis: {seedAnalysis.companyName}</span>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div>
              <span className="text-zinc-500 dark:text-[#B8B5AC] block text-[11px]">Industry</span>
              <span className="font-medium text-zinc-900 dark:text-[#F5F2E9]">{seedAnalysis.industry || '—'}</span>
            </div>
            <div>
              <span className="text-zinc-500 dark:text-[#B8B5AC] block text-[11px]">Services</span>
              <span className="text-zinc-800 dark:text-zinc-200">{seedAnalysis.services || '—'}</span>
            </div>
            <div>
              <span className="text-zinc-500 dark:text-[#B8B5AC] block text-[11px]">Technologies</span>
              <span className="font-mono-tabular text-zinc-800 dark:text-zinc-200">{seedAnalysis.technologies || '—'}</span>
            </div>
            <div>
              <span className="text-zinc-500 dark:text-[#B8B5AC] block text-[11px]">Business Model</span>
              <span className="text-zinc-800 dark:text-zinc-200">{seedAnalysis.businessModel || '—'}</span>
            </div>
          </div>
        </div>
      )}

      {results.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] rounded-xl px-4 py-3 text-xs">
            <span className="font-semibold text-zinc-950 dark:text-[#F5F2E9] tabular-nums">
              {results.length} similar companies ranked by relevance · {selectedItems.length} selected
            </span>
            {canWrite && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={saving || selectedItems.length === 0}
                  onClick={() => handleCommit('queue')}
                  className="nb-btn px-3 py-1.5 bg-white dark:bg-[#202124] text-xs text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-blue-400" />
                  <span>Queue for Approval</span>
                </button>
                <button
                  type="button"
                  disabled={saving || selectedItems.length === 0}
                  onClick={() => handleCommit('direct')}
                  className="nb-btn-primary px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Selected ({selectedItems.length})</span>
                </button>
              </div>
            )}
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {results.map((cmp, idx) => {
              const norm = normalizeCompanyName(cmp.name);
              const isExisting = existingNorm.has(norm);
              const isAdded = addedNames.has(norm);
              const isSelected = selectedIdx.has(idx);
              return (
                <div
                  key={`${cmp.name}-${idx}`}
                  className={`nb-card p-4 space-y-3 ${isSelected ? 'ring-2 ring-[#FFE45C]' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <label className="flex items-start gap-2.5 cursor-pointer min-w-0">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={isAdded}
                        onChange={() =>
                          setSelectedIdx((prev) => {
                            const next = new Set(prev);
                            if (next.has(idx)) next.delete(idx);
                            else next.add(idx);
                            return next;
                          })
                        }
                        className="mt-1 rounded border-zinc-300 dark:border-[#55545A] accent-zinc-900"
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-zinc-950 dark:text-[#F5F2E9] truncate">{cmp.name}</div>
                        <div className="text-xs text-zinc-500 dark:text-[#B8B5AC]">
                          {[cmp.cityBase, cmp.country].filter(Boolean).join(', ')}
                        </div>
                      </div>
                    </label>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="px-2 py-0.5 rounded-md bg-[#FEF3B3] dark:bg-[#FFE45C]/20 border border-[#E5C940] dark:border-[#FFE45C]/40 text-zinc-950 dark:text-[#F5F2E9] font-mono-tabular text-xs font-bold">
                        {cmp.relevanceScore}% match
                      </span>
                      {isAdded ? (
                        <StatusTag tone="success">Saved</StatusTag>
                      ) : isExisting ? (
                        <StatusTag tone="accent">In CRM</StatusTag>
                      ) : null}
                    </div>
                  </div>

                  <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">{cmp.similarityReason}</p>

                  {cmp.sharedTechnologies && cmp.sharedTechnologies.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {cmp.sharedTechnologies.slice(0, 6).map((t) => (
                        <StatusTag key={t} tone="neutral">
                          {t}
                        </StatusTag>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-2 border-t border-zinc-100 dark:border-[#3A3B40]/80">
                    <SafeLink href={cmp.officialWebsite} />
                    <span className="font-mono-tabular text-[11px] text-zinc-500 dark:text-[#B8B5AC]">
                      {cmp.publicGeneralEmail || cmp.publicCareersHrEmail || 'No public email listed'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ==================== 3 & 4. AI COMPANY RESEARCH & CONTACT FINDER ====================

export function ResearchAndContactsPanel({
  companies,
  contacts,
  initialCompanyId,
  provider,
  userRole,
  onApplyCompanyPatch,
  onQueueCompanyResearch,
  onAddContacts,
  onQueueContacts,
  onRecordUsage,
}: {
  companies: Company[];
  contacts: Contact[];
  initialCompanyId?: string;
  provider: AiProviderId;
  userRole: WorkspaceRole;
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
  onRecordUsage: (feature: string, meta: AiRunMeta, summary: string, resultsCount: number) => void;
}) {
  const [companyId, setCompanyId] = useState(initialCompanyId || companies[0]?.id || '');
  const [selectedRoles, setSelectedRoles] = useState<string[]>([
    'Founder',
    'CEO',
    'HR Manager',
    'Recruiter',
    'Business Development Manager',
  ]);

  const [researchLoading, setResearchLoading] = useState(false);
  const [researchResult, setResearchResult] = useState<{
    summary: string;
    populatedFields: Record<string, string>;
    sourceUrls: string[];
    confidence: 'High' | 'Medium' | 'Low';
    lastVerifiedDate: string;
  } | null>(null);
  const [researchSaved, setResearchSaved] = useState<'none' | 'applied' | 'queued'>('none');

  const [contactsLoading, setContactsLoading] = useState(false);
  const [discoveredContacts, setDiscoveredContacts] = useState<DiscoveredContact[]>([]);
  const [selectedContactIdx, setSelectedContactIdx] = useState<Set<number>>(new Set());
  const [contactsSaved, setContactsSaved] = useState(false);
  const [busySave, setBusySave] = useState(false);
  const [error, setError] = useState('');

  const canWrite = userRole === 'Admin' || userRole === 'Manager';

  useEffect(() => {
    if (initialCompanyId) {
      setCompanyId(initialCompanyId);
      setResearchResult(null);
      setDiscoveredContacts([]);
      setResearchSaved('none');
      setContactsSaved(false);
    }
  }, [initialCompanyId]);

  const company = companies.find((c) => c.id === companyId) || null;
  const existingCompanyContacts = useMemo(
    () => contacts.filter((c) => c.companyId === companyId),
    [contacts, companyId],
  );

  const handleRunResearch = async () => {
    if (!company || researchLoading) return;
    setResearchLoading(true);
    setError('');
    setResearchSaved('none');
    try {
      const res = await apiResearchCompany({
        company: {
          name: company.name,
          region: company.region,
          country: company.country,
          cityBase: company.cityBase,
          businessCategory: company.businessCategory,
          servicesMarket: company.servicesMarket,
          technologySkills: company.technologySkills,
          officialWebsite: company.officialWebsite,
          contactEnquiryPage: company.contactEnquiryPage,
          publicGeneralEmail: company.publicGeneralEmail,
          publicCareersHrEmail: company.publicCareersHrEmail,
          publicPhone: company.publicPhone,
          publicFounderLeader: company.publicFounderLeader,
          publicRole: company.publicRole,
          linkedinCompanySearch: company.linkedinCompanySearch,
          remoteFromIndiaStatus: company.remoteFromIndiaStatus,
          hiringEvidenceRole: company.hiringEvidenceRole,
          notes: company.notes,
        },
        provider,
      });
      setResearchResult({
        summary: res.summary,
        populatedFields: res.populatedFields,
        sourceUrls: res.sourceUrls,
        confidence: res.confidence,
        lastVerifiedDate: res.lastVerifiedDate,
      });
      onRecordUsage(
        'AI Company Research',
        res.meta,
        `Researched ${company.name}`,
        Object.keys(res.populatedFields).length,
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Company research failed.');
    } finally {
      setResearchLoading(false);
    }
  };

  const handleApplyResearch = async (mode: 'direct' | 'queue') => {
    if (!company || !researchResult || !canWrite || busySave) return;
    setBusySave(true);
    setError('');
    try {
      if (mode === 'direct') {
        const patch: Partial<Company> = {
          ...(researchResult.populatedFields as Partial<Company>),
          lastVerifiedDate: researchResult.lastVerifiedDate || todayIsoDate(),
          aiSourceUrls: Array.from(new Set([...(company.aiSourceUrls || []), ...researchResult.sourceUrls])).slice(0, 15),
          contactDataQuality:
            Object.keys(researchResult.populatedFields).length > 0 ? 'Verified' : company.contactDataQuality,
        };
        await onApplyCompanyPatch(company, patch);
        setResearchSaved('applied');
      } else {
        await onQueueCompanyResearch(
          company,
          researchResult.populatedFields,
          researchResult.summary,
          researchResult.sourceUrls,
          researchResult.confidence,
        );
        setResearchSaved('queued');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save research findings.');
    } finally {
      setBusySave(false);
    }
  };

  const handleFindContacts = async () => {
    if (!company || contactsLoading) return;
    setContactsLoading(true);
    setError('');
    setContactsSaved(false);
    try {
      const res = await apiFindContacts({
        companyName: company.name,
        officialWebsite: company.officialWebsite,
        country: company.country,
        targetRoles: selectedRoles,
        provider,
      });
      setDiscoveredContacts(res.contacts);
      setSelectedContactIdx(new Set(res.contacts.map((_, idx) => idx)));
      onRecordUsage('AI Contact Finder', res.meta, `Contacts for ${company.name}`, res.contacts.length);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Contact finder failed.');
    } finally {
      setContactsLoading(false);
    }
  };

  const selectedContacts = discoveredContacts.filter((_, idx) => selectedContactIdx.has(idx));

  const handleSaveContacts = async (mode: 'direct' | 'queue') => {
    if (!company || selectedContacts.length === 0 || !canWrite || busySave) return;
    setBusySave(true);
    setError('');
    try {
      if (mode === 'direct') {
        await onAddContacts(company, selectedContacts);
      } else {
        await onQueueContacts(company, selectedContacts);
      }
      setContactsSaved(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save contacts.');
    } finally {
      setBusySave(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="nb-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StickyHeading color="green">AI Company Research &amp; Contact Finder</StickyHeading>
          <span className="text-xs text-zinc-500 dark:text-[#B8B5AC]">
            Populate missing company profiles &amp; discover verified decision-makers (Web + Apollo + Hunter)
          </span>
        </div>

        <div className="grid md:grid-cols-3 gap-3 items-end">
          <label className="block md:col-span-2">
            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1">Select Target Company</span>
            <select
              value={companyId}
              onChange={(e) => {
                setCompanyId(e.target.value);
                setResearchResult(null);
                setDiscoveredContacts([]);
                setResearchSaved('none');
                setContactsSaved(false);
              }}
              className="nb-input w-full px-3 py-2 text-xs"
            >
              {companies.length === 0 && <option value="">No companies in CRM yet</option>}
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.country ? `(${c.country})` : ''} · {c.contactDataQuality || 'Unverified'}
                </option>
              ))}
            </select>
          </label>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!company || researchLoading}
              onClick={handleRunResearch}
              className="nb-btn-primary flex-1 px-3.5 py-2 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {researchLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Building2 className="w-3.5 h-3.5" />}
              <span>{researchLoading ? 'Researching...' : 'Research Company'}</span>
            </button>
            <button
              type="button"
              disabled={!company || contactsLoading}
              onClick={handleFindContacts}
              className="nb-btn flex-1 px-3.5 py-2 bg-white dark:bg-[#202124] text-xs text-zinc-900 dark:text-[#F5F2E9] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {contactsLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserSearch className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-blue-400" />}
              <span>{contactsLoading ? 'Finding...' : 'Find Contacts'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="text-[11px] font-medium text-zinc-500 dark:text-[#B8B5AC] mr-1">Target contact roles:</span>
          {CONTACT_ROLE_CHIPS.map((role) => {
            const active = selectedRoles.includes(role);
            return (
              <button
                key={role}
                type="button"
                onClick={() =>
                  setSelectedRoles((prev) =>
                    prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role],
                  )
                }
                className={`px-2.5 py-1 rounded-md text-[11px] border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#FEF3B3] dark:bg-[#FFE45C]/20 border-[#E5C940] dark:border-[#FFE45C]/40 text-zinc-950 dark:text-[#F5F2E9] font-semibold'
                    : 'bg-[#FAFAF6] dark:bg-[#2A2B2F] border-zinc-200 dark:border-[#3A3B40] text-zinc-600 dark:text-[#B8B5AC] hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                {role}
              </button>
            );
          })}
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-[#FEF2F2] dark:bg-red-500/15 border border-[#FECACA] dark:border-red-500/35 text-xs text-[#B91C1C] dark:text-red-400">
            {error}
          </div>
        )}
      </div>

      {/* Research Results */}
      {researchResult && company && (
        <div className="nb-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-zinc-950 dark:text-[#F5F2E9]">Research Findings: {company.name}</h3>
              <ConfidenceTag confidence={researchResult.confidence} />
              <span className="text-[11px] font-mono-tabular text-zinc-500 dark:text-[#B8B5AC]">
                Verified {researchResult.lastVerifiedDate}
              </span>
            </div>
            {researchSaved !== 'none' ? (
              <StatusTag tone="success">
                <Check className="w-3 h-3 mr-1" />
                {researchSaved === 'applied' ? 'Applied to CRM' : 'Queued for Approval'}
              </StatusTag>
            ) : (
              canWrite && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busySave || Object.keys(researchResult.populatedFields).length === 0}
                    onClick={() => handleApplyResearch('queue')}
                    className="nb-btn px-3 py-1.5 bg-white dark:bg-[#202124] text-xs text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-blue-400" />
                    <span>Queue Approval</span>
                  </button>
                  <button
                    type="button"
                    disabled={busySave}
                    onClick={() => handleApplyResearch('direct')}
                    className="nb-btn-primary px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Apply Updates</span>
                  </button>
                </div>
              )
            )}
          </div>

          <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed bg-[#FAFAF6] dark:bg-[#2A2B2F] p-3.5 rounded-lg border border-zinc-200 dark:border-[#3A3B40]">
            {researchResult.summary}
          </p>

          {Object.keys(researchResult.populatedFields).length === 0 ? (
            <p className="text-xs text-zinc-500 dark:text-[#B8B5AC]">
              No additional verified fields were found beyond what is already recorded for {company.name}.
            </p>
          ) : (
            <div className="overflow-x-auto border border-zinc-200 dark:border-[#3A3B40] rounded-lg">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#FAFAF6] dark:bg-[#2A2B2F] border-b border-zinc-200 dark:border-[#3A3B40] text-zinc-500 dark:text-[#B8B5AC]">
                    <th className="py-2 px-3 font-medium">CRM Field</th>
                    <th className="py-2 px-3 font-medium">Current Value</th>
                    <th className="py-2 px-3 font-medium">Verified AI Discovery</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-[#34353A]">
                  {Object.entries(researchResult.populatedFields).map(([field, val]) => (
                    <tr key={field}>
                      <td className="py-2 px-3 font-mono-tabular font-medium text-zinc-700 dark:text-zinc-300">{field}</td>
                      <td className="py-2 px-3 text-zinc-400">
                        {String((company as unknown as Record<string, unknown>)[field] || '—')}
                      </td>
                      <td className="py-2 px-3 text-zinc-950 dark:text-[#F5F2E9] font-medium">{val}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {researchResult.sourceUrls.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="text-zinc-500 dark:text-[#B8B5AC] font-medium">Verified Sources:</span>
              {researchResult.sourceUrls.slice(0, 6).map((u) => (
                <SafeLink key={u} href={u} className="text-[11px]" />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Discovered Contacts */}
      {discoveredContacts.length > 0 && company && (
        <div className="nb-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#1D4ED8] dark:text-blue-400" />
              <h3 className="text-sm font-bold text-zinc-950 dark:text-[#F5F2E9]">
                Discovered Contacts at {company.name} ({discoveredContacts.length})
              </h3>
            </div>
            {contactsSaved ? (
              <StatusTag tone="success">Saved / Queued</StatusTag>
            ) : (
              canWrite && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busySave || selectedContacts.length === 0}
                    onClick={() => handleSaveContacts('queue')}
                    className="nb-btn px-3 py-1.5 bg-white dark:bg-[#202124] text-xs text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-blue-400" />
                    <span>Queue Approval ({selectedContacts.length})</span>
                  </button>
                  <button
                    type="button"
                    disabled={busySave || selectedContacts.length === 0}
                    onClick={() => handleSaveContacts('direct')}
                    className="nb-btn-primary px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Selected Contacts ({selectedContacts.length})</span>
                  </button>
                </div>
              )
            )}
          </div>

          <div className="divide-y divide-zinc-100 dark:divide-[#34353A] border border-zinc-200 dark:border-[#3A3B40] rounded-xl overflow-hidden bg-white dark:bg-[#202124]">
            {discoveredContacts.map((cnt, idx) => {
              const dup = existingCompanyContacts.some(
                (ec) =>
                  ec.fullName.toLowerCase() === cnt.fullName.toLowerCase() ||
                  (cnt.email && ec.email.toLowerCase() === cnt.email.toLowerCase()),
              );
              return (
                <div key={`${cnt.fullName}-${idx}`} className="p-3.5 flex flex-wrap items-start justify-between gap-3">
                  <label className="flex items-start gap-2.5 cursor-pointer min-w-0 flex-1">
                    <input
                      type="checkbox"
                      checked={selectedContactIdx.has(idx)}
                      onChange={() =>
                        setSelectedContactIdx((prev) => {
                          const next = new Set(prev);
                          if (next.has(idx)) next.delete(idx);
                          else next.add(idx);
                          return next;
                        })
                      }
                      className="mt-1 rounded border-zinc-300 dark:border-[#55545A] accent-zinc-900"
                    />
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-sm text-zinc-950 dark:text-[#F5F2E9]">{cnt.fullName}</span>
                        <span className="text-xs text-zinc-500 dark:text-[#B8B5AC]">{cnt.designation}</span>
                        <StatusTag tone="neutral">{cnt.contactType}</StatusTag>
                        {dup && <StatusTag tone="accent">Already in CRM</StatusTag>}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs font-mono-tabular text-zinc-600 dark:text-[#B8B5AC]">
                        <span>{cnt.email || 'No public email'}</span>
                        {cnt.linkedinProfile && <SafeLink href={cnt.linkedinProfile} label="LinkedIn Profile" />}
                        <span className="text-zinc-400">Source: {cnt.contactSource}</span>
                      </div>
                      {cnt.notes && <p className="text-[11px] text-zinc-500 dark:text-[#B8B5AC]">{cnt.notes}</p>}
                    </div>
                  </label>
                  <ConfidenceTag confidence={cnt.confidence} />
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ==================== 5. AI DATA UPDATER ====================

export function DataUpdaterPanel({
  companies,
  contacts,
  initialCompanyId,
  provider,
  userRole,
  onApplyIssueFix,
  onQueueIssueFixes,
  onRecordUsage,
}: {
  companies: Company[];
  contacts: Contact[];
  initialCompanyId?: string;
  provider: AiProviderId;
  userRole: WorkspaceRole;
  onApplyIssueFix: (issue: DataAuditIssue) => Promise<void>;
  onQueueIssueFixes: (issues: DataAuditIssue[]) => Promise<void>;
  onRecordUsage: (feature: string, meta: AiRunMeta, summary: string, resultsCount: number) => void;
}) {
  const [scope, setScope] = useState<'single' | 'needs_verification' | 'batch'>(
    initialCompanyId ? 'single' : 'needs_verification',
  );
  const [singleCompanyId, setSingleCompanyId] = useState(initialCompanyId || companies[0]?.id || '');
  const [deepWebCheck, setDeepWebCheck] = useState(true);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [issues, setIssues] = useState<DataAuditIssue[]>([]);
  const [checkedSummary, setCheckedSummary] = useState('');
  const [appliedKeys, setAppliedKeys] = useState<Set<number>>(new Set());

  const canWrite = userRole === 'Admin' || userRole === 'Manager';

  useEffect(() => {
    if (initialCompanyId) {
      setScope('single');
      setSingleCompanyId(initialCompanyId);
    }
  }, [initialCompanyId]);

  const handleRunAudit = async () => {
    if (loading) return;
    let targetCompanies: Company[] = [];
    if (scope === 'single') {
      const c = companies.find((x) => x.id === singleCompanyId);
      if (c) targetCompanies = [c];
    } else if (scope === 'needs_verification') {
      targetCompanies = companies
        .filter((c) => c.contactDataQuality !== 'Verified' || !c.lastVerifiedDate)
        .slice(0, 12);
      if (targetCompanies.length === 0) targetCompanies = companies.slice(0, 12);
    } else {
      targetCompanies = companies.slice(0, 15);
    }

    const targetCompanyIds = new Set(targetCompanies.map((c) => c.id));
    const targetContacts =
      scope === 'single'
        ? contacts.filter((cnt) => targetCompanyIds.has(cnt.companyId))
        : contacts.slice(0, 20);

    if (targetCompanies.length === 0 && targetContacts.length === 0) {
      setError('No CRM records available to verify.');
      return;
    }

    setLoading(true);
    setError('');
    setAppliedKeys(new Set());
    try {
      const res = await apiVerifyData({
        companies: targetCompanies.map((c) => ({
          id: c.id,
          name: c.name,
          officialWebsite: c.officialWebsite,
          contactEnquiryPage: c.contactEnquiryPage,
          sourceVerificationUrl: c.sourceVerificationUrl,
          publicGeneralEmail: c.publicGeneralEmail,
          publicCareersHrEmail: c.publicCareersHrEmail,
          cityBase: c.cityBase,
          country: c.country,
          publicFounderLeader: c.publicFounderLeader,
        })),
        contacts: targetContacts.map((cnt) => ({
          id: cnt.id,
          fullName: cnt.fullName,
          companyName: cnt.companyName,
          email: cnt.email,
          linkedinProfile: cnt.linkedinProfile,
        })),
        deepWebCheck,
        provider,
      });
      setIssues(res.issues);
      setCheckedSummary(
        `Verified ${res.checkedCompanies} companies & ${res.checkedContacts} contacts on ${res.lastVerifiedDate}. Found ${res.issues.length} issue(s).`,
      );
      onRecordUsage('AI Data Updater', res.meta, `Audited ${res.checkedCompanies} companies`, res.issues.length);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Data verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const fixableIssues = issues.filter((i) => i.suggestedValue.trim().length > 0);

  return (
    <div className="space-y-5">
      <div className="nb-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StickyHeading color="pink">AI Data Updater &amp; Live Link / Email Auditor</StickyHeading>
          <span className="text-xs text-zinc-500 dark:text-[#B8B5AC]">
            Live HTTP reachability, DNS MX email checks, Hunter verification &amp; AI freshness check
          </span>
        </div>

        <div className="grid sm:grid-cols-3 gap-3 items-end">
          <label className="block">
            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1">Audit Scope</span>
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as 'single' | 'needs_verification' | 'batch')}
              className="nb-input w-full px-3 py-2 text-xs"
            >
              <option value="needs_verification">Unverified / Needs Verification (up to 12)</option>
              <option value="batch">Top 15 Companies + 20 Contacts</option>
              <option value="single">Single Company &amp; Its Contacts</option>
            </select>
          </label>

          {scope === 'single' ? (
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1">Company</span>
              <select
                value={singleCompanyId}
                onChange={(e) => setSingleCompanyId(e.target.value)}
                className="nb-input w-full px-3 py-2 text-xs"
              >
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label className="flex items-center gap-2 px-3 py-2 border border-zinc-200 dark:border-[#3A3B40] rounded-lg bg-[#FAFAF6] dark:bg-[#2A2B2F] text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={deepWebCheck}
                onChange={(e) => setDeepWebCheck(e.target.checked)}
                className="rounded border-zinc-300 dark:border-[#55545A] accent-zinc-900"
              />
              <span className="font-medium text-zinc-800 dark:text-zinc-200">Deep Web Freshness Check (AI)</span>
            </label>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={handleRunAudit}
            className="nb-btn-primary px-4 py-2 text-xs inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            <span>{loading ? 'Checking Links & Emails...' : 'Run Live Data Verification'}</span>
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-[#FEF2F2] dark:bg-red-500/15 border border-[#FECACA] dark:border-red-500/35 text-xs text-[#B91C1C] dark:text-red-400">
            {error}
          </div>
        )}
      </div>

      {checkedSummary && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] rounded-xl px-4 py-3 text-xs">
            <span className="font-medium text-zinc-800 dark:text-zinc-200">{checkedSummary}</span>
            {canWrite && fixableIssues.length > 0 && (
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  setSaving(true);
                  try {
                    await onQueueIssueFixes(fixableIssues);
                    setAppliedKeys(new Set(issues.map((_, i) => i)));
                  } finally {
                    setSaving(false);
                  }
                }}
                className="nb-btn px-3 py-1.5 bg-white dark:bg-[#202124] text-xs text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-blue-400" />
                <span>Queue All Suggested Fixes for Approval ({fixableIssues.length})</span>
              </button>
            )}
          </div>

          {issues.length === 0 ? (
            <div className="nb-card p-6 text-center space-y-1.5">
              <CheckCircle2 className="w-6 h-6 text-[#15803D] dark:text-emerald-400 mx-auto" />
              <div className="text-sm font-semibold text-zinc-950 dark:text-[#F5F2E9]">All checked links and emails passed</div>
              <p className="text-xs text-zinc-500 dark:text-[#B8B5AC]">No broken websites, invalid domains, or outdated details detected.</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {issues.map((issue, idx) => {
                const done = appliedKeys.has(idx);
                return (
                  <div key={`${issue.entityId}-${issue.field}-${idx}`} className="nb-card p-4 flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <AlertTriangle
                          className={`w-3.5 h-3.5 ${
                            issue.severity === 'High'
                              ? 'text-[#B91C1C] dark:text-red-400'
                              : issue.severity === 'Medium'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-zinc-500 dark:text-[#B8B5AC]'
                          }`}
                        />
                        <span className="font-semibold text-xs text-zinc-950 dark:text-[#F5F2E9]">{issue.entityName}</span>
                        <StatusTag tone={issue.severity === 'High' ? 'danger' : issue.severity === 'Medium' ? 'accent' : 'neutral'}>
                          {issue.issueType.replace('_', ' ')}
                        </StatusTag>
                        <span className="font-mono-tabular text-[11px] text-zinc-500 dark:text-[#B8B5AC]">{issue.field}</span>
                      </div>
                      <p className="text-xs text-zinc-700 dark:text-zinc-300">{issue.reason}</p>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono-tabular">
                        <span className="text-zinc-500 dark:text-[#B8B5AC] line-through">{issue.currentValue || '(empty)'}</span>
                        {issue.suggestedValue && (
                          <span className="text-[#15803D] dark:text-emerald-400 font-semibold">→ {issue.suggestedValue}</span>
                        )}
                      </div>
                      {issue.sourceUrls && issue.sourceUrls.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {issue.sourceUrls.slice(0, 3).map((u) => (
                            <SafeLink key={u} href={u} className="text-[11px]" />
                          ))}
                        </div>
                      )}
                    </div>

                    {canWrite && issue.suggestedValue && (
                      <div className="shrink-0">
                        {done ? (
                          <StatusTag tone="success">Updated / Queued</StatusTag>
                        ) : (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={async () => {
                              setSaving(true);
                              try {
                                await onApplyIssueFix(issue);
                                setAppliedKeys((prev) => new Set(prev).add(idx));
                              } finally {
                                setSaving(false);
                              }
                            }}
                            className="nb-btn-primary px-3 py-1.5 text-xs inline-flex items-center gap-1 cursor-pointer"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Apply Fix</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
