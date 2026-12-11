import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Columns3,
  Download,
  LayoutGrid,
  List,
  Plus,
  Search,
  Sparkles,
  Table as TableIcon,
  X,
} from 'lucide-react';
import {
  BUSINESS_PIPELINE_STAGES,
  BUILTIN_SAVED_VIEWS,
  DATA_QUALITY_LEVELS,
  PRIORITY_LEVELS,
  type Company,
  type SavedView,
} from '../../types/crm';
import { exportCompanies } from '../../lib/excelService';
import { formatShortDate, isOverdueDate } from '../../lib/validators';
import { EmptyState, Modal, SafeLink, StatusTag } from '../ui/NotebookPrimitives';

type ViewMode = 'table' | 'compact' | 'cards';

interface ColumnDef {
  id: string;
  label: string;
  defaultVisible: boolean;
}

const ALL_COLUMNS: ColumnDef[] = [
  { id: 'name', label: 'Company', defaultVisible: true },
  { id: 'location', label: 'Location', defaultVisible: true },
  { id: 'businessCategory', label: 'Category', defaultVisible: true },
  { id: 'technologySkills', label: 'Technology / Skills', defaultVisible: true },
  { id: 'igsPriority', label: 'Priority', defaultVisible: true },
  { id: 'pipelineStage', label: 'Pipeline Stage', defaultVisible: true },
  { id: 'outreachStatus', label: 'Outreach Status', defaultVisible: true },
  { id: 'contactDataQuality', label: 'Data Quality', defaultVisible: true },
  { id: 'publicGeneralEmail', label: 'General Email', defaultVisible: true },
  { id: 'publicCareersHrEmail', label: 'HR Email', defaultVisible: false },
  { id: 'publicFounderLeader', label: 'Founder / Leader', defaultVisible: false },
  { id: 'remoteFromIndiaStatus', label: 'Remote-India', defaultVisible: false },
  { id: 'nextFollowUpDate', label: 'Next Follow-up', defaultVisible: true },
  { id: 'officialWebsite', label: 'Website', defaultVisible: false },
];

function getQualityTone(quality: string): 'success' | 'info' | 'accent' | 'neutral' {
  const q = quality.toLowerCase();
  if (q.includes('high') || q.includes('verified')) return 'success';
  if (q.includes('medium')) return 'info';
  if (q.includes('needs') || q.includes('low')) return 'accent';
  return 'neutral';
}

export function CompaniesView({
  companies,
  outreachStages,
  customSavedViews,
  initialFilters,
  onClearInitialFilters,
  onSelectCompany,
  onOpenNewCompany,
  onQuickUpdateCompany,
  onBulkUpdate,
  onSaveCustomView,
  onNavigateImport,
  onOpenAiDiscover,
}: {
  companies: Company[];
  outreachStages: string[];
  customSavedViews: SavedView[];
  initialFilters?: Record<string, string> | null;
  onClearInitialFilters?: () => void;
  onSelectCompany: (company: Company) => void;
  onOpenNewCompany: () => void;
  onQuickUpdateCompany: (company: Company, patch: Partial<Company>) => Promise<void>;
  onBulkUpdate: (
    ids: string[],
    patch: { pipelineStage?: string; outreachStatus?: string; igsPriority?: string; addTag?: string },
  ) => Promise<void>;
  onSaveCustomView: (view: SavedView) => Promise<void>;
  onNavigateImport: () => void;
  onOpenAiDiscover?: () => void;
}) {
  const [search, setSearch] = useState('');
  const [regionFilter, setRegionFilter] = useState('');
  const [countryFilter, setCountryFilter] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [techFilter, setTechFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [qualityFilter, setQualityFilter] = useState('');
  const [outreachFilter, setOutreachFilter] = useState('');
  const [sortBy, setSortBy] = useState<'updated' | 'name' | 'priority'>('updated');
  const [viewMode, setViewMode] = useState<ViewMode>('table');

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkStage, setBulkStage] = useState('');
  const [bulkOutreach, setBulkOutreach] = useState('');
  const [bulkPriority, setBulkPriority] = useState('');
  const [bulkTag, setBulkTag] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);

  const [columnModalOpen, setColumnModalOpen] = useState(false);
  const [columnOrder, setColumnOrder] = useState<string[]>(ALL_COLUMNS.map((c) => c.id));
  const [visibleCols, setVisibleCols] = useState<Set<string>>(
    new Set(ALL_COLUMNS.filter((c) => c.defaultVisible).map((c) => c.id)),
  );

  const [saveViewModalOpen, setSaveViewModalOpen] = useState(false);
  const [newViewName, setNewViewName] = useState('');

  useEffect(() => {
    if (initialFilters) {
      setSearch(initialFilters.search || '');
      setRegionFilter(initialFilters.region || '');
      setCountryFilter(initialFilters.country || '');
      setCityFilter(initialFilters.city || '');
      setCategoryFilter(initialFilters.category || '');
      setTechFilter(initialFilters.tech || '');
      setPriorityFilter(initialFilters.priority || '');
      setQualityFilter(initialFilters.quality || '');
      setOutreachFilter(initialFilters.outreachStatus || '');
      onClearInitialFilters?.();
    }
  }, [initialFilters, onClearInitialFilters]);

  const filterOptions = useMemo(() => {
    const uniq = (arr: string[]) => Array.from(new Set(arr.filter(Boolean))).sort();
    return {
      regions: uniq(companies.map((c) => c.region)),
      countries: uniq(companies.map((c) => c.country)),
      cities: uniq(companies.map((c) => c.cityBase)),
      categories: uniq(companies.map((c) => c.businessCategory)),
    };
  }, [companies]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const tq = techFilter.trim().toLowerCase();

    const list = companies.filter((c) => {
      if (q) {
        const hay = [
          c.name,
          c.businessCategory,
          c.servicesMarket,
          c.technologySkills,
          c.cityBase,
          c.country,
          c.publicGeneralEmail,
          c.publicFounderLeader,
          c.notes,
          (c.tags || []).join(' '),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (regionFilter && c.region !== regionFilter) return false;
      if (countryFilter && c.country.toLowerCase() !== countryFilter.toLowerCase()) return false;
      if (cityFilter && c.cityBase !== cityFilter) return false;
      if (categoryFilter && c.businessCategory !== categoryFilter) return false;
      if (tq && !c.technologySkills.toLowerCase().includes(tq) && !(c.tags || []).some((t) => t.toLowerCase().includes(tq))) {
        return false;
      }
      if (priorityFilter && c.igsPriority.toLowerCase() !== priorityFilter.toLowerCase()) return false;
      if (qualityFilter && c.contactDataQuality.toLowerCase() !== qualityFilter.toLowerCase()) return false;
      if (outreachFilter && c.outreachStatus.toLowerCase() !== outreachFilter.toLowerCase()) return false;
      return true;
    });

    const prioWeight = (p: string) => (p === 'High' ? 0 : p === 'Medium' ? 1 : 2);

    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'priority') {
        const diff = prioWeight(a.igsPriority) - prioWeight(b.igsPriority);
        return diff !== 0 ? diff : a.name.localeCompare(b.name);
      }
      const aMs = a.updatedAt?.toMillis?.() ?? 0;
      const bMs = b.updatedAt?.toMillis?.() ?? 0;
      return bMs - aMs;
    });
  }, [
    companies,
    search,
    regionFilter,
    countryFilter,
    cityFilter,
    categoryFilter,
    techFilter,
    priorityFilter,
    qualityFilter,
    outreachFilter,
    sortBy,
  ]);

  const activeFiltersCount = [
    search,
    regionFilter,
    countryFilter,
    cityFilter,
    categoryFilter,
    techFilter,
    priorityFilter,
    qualityFilter,
    outreachFilter,
  ].filter(Boolean).length;

  const clearFilters = () => {
    setSearch('');
    setRegionFilter('');
    setCountryFilter('');
    setCityFilter('');
    setCategoryFilter('');
    setTechFilter('');
    setPriorityFilter('');
    setQualityFilter('');
    setOutreachFilter('');
  };

  const applyView = (view: SavedView) => {
    clearFilters();
    if (view.filters.search) setSearch(view.filters.search);
    if (view.filters.region) setRegionFilter(view.filters.region);
    if (view.filters.country) setCountryFilter(view.filters.country);
    if (view.filters.city) setCityFilter(view.filters.city);
    if (view.filters.category) setCategoryFilter(view.filters.category);
    if (view.filters.tech) setTechFilter(view.filters.tech);
    if (view.filters.priority) setPriorityFilter(view.filters.priority);
    if (view.filters.quality) setQualityFilter(view.filters.quality);
    if (view.filters.outreachStatus) setOutreachFilter(view.filters.outreachStatus);
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === filtered.length && filtered.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filtered.map((c) => c.id)));
    }
  };

  const handleApplyBulk = async () => {
    if (selectedIds.size === 0) return;
    if (!bulkStage && !bulkOutreach && !bulkPriority && !bulkTag.trim()) return;
    setBulkBusy(true);
    try {
      await onBulkUpdate(Array.from(selectedIds), {
        pipelineStage: bulkStage || undefined,
        outreachStatus: bulkOutreach || undefined,
        igsPriority: bulkPriority || undefined,
        addTag: bulkTag.trim() || undefined,
      });
      setBulkStage('');
      setBulkOutreach('');
      setBulkPriority('');
      setBulkTag('');
      setSelectedIds(new Set());
    } finally {
      setBulkBusy(false);
    }
  };

  const orderedVisibleCols = columnOrder
    .filter((id) => visibleCols.has(id))
    .map((id) => ALL_COLUMNS.find((c) => c.id === id)!)
    .filter(Boolean);

  const moveColumn = (idx: number, dir: -1 | 1) => {
    const next = [...columnOrder];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setColumnOrder(next);
  };

  const companySavedViews = [
    ...BUILTIN_SAVED_VIEWS.filter((v) => v.target === 'companies'),
    ...customSavedViews.filter((v) => v.target === 'companies'),
  ];

  const renderCell = (colId: string, c: Company) => {
    switch (colId) {
      case 'name':
        return (
          <button
            type="button"
            onClick={() => onSelectCompany(c)}
            className="font-semibold text-zinc-900 dark:text-[#F5F2E9] hover:text-[#1D4ED8] dark:hover:text-blue-300 hover:underline underline-offset-2 text-left cursor-pointer"
          >
            {c.name}
          </button>
        );
      case 'location':
        return (
          <span className="text-xs text-zinc-600 dark:text-[#B8B5AC]">
            {[c.cityBase, c.country].filter(Boolean).join(', ') || c.region || '—'}
          </span>
        );
      case 'businessCategory':
        return <span className="text-xs text-zinc-600 dark:text-[#B8B5AC]">{c.businessCategory || '—'}</span>;
      case 'technologySkills':
        return (
          <span className="text-xs font-mono-tabular text-zinc-600 dark:text-[#B8B5AC] block max-w-[190px] truncate" title={c.technologySkills}>
            {c.technologySkills || '—'}
          </span>
        );
      case 'igsPriority':
        return (
          <select
            value={c.igsPriority}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => onQuickUpdateCompany(c, { igsPriority: e.target.value })}
            aria-label={`Priority for ${c.name}`}
            className={`text-xs font-medium rounded-md border px-2 py-1 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#FFE45C] ${
              c.igsPriority === 'High'
                ? 'bg-[#FEF3B3] dark:bg-[#FFE45C]/20 border-[#E5C940] dark:border-[#FFE45C]/40 text-zinc-950 dark:text-[#F5F2E9] font-semibold'
                : c.igsPriority === 'Medium'
                  ? 'bg-[#EFF6FF] dark:bg-blue-500/15 border-[#BFDBFE] dark:border-blue-500/30 text-[#1D4ED8] dark:text-blue-400'
                  : 'bg-zinc-50 dark:bg-[#2A2B2F] border-zinc-200 dark:border-[#3A3B40] text-zinc-700 dark:text-zinc-300'
            }`}
          >
            {PRIORITY_LEVELS.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        );
      case 'pipelineStage':
        return (
          <select
            value={c.pipelineStage}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => onQuickUpdateCompany(c, { pipelineStage: e.target.value })}
            aria-label={`Pipeline stage for ${c.name}`}
            className="text-xs rounded-md border border-zinc-200 dark:border-[#3A3B40] bg-white dark:bg-[#202124] text-zinc-800 dark:text-zinc-200 px-2 py-1 hover:border-zinc-300 dark:hover:border-zinc-600 focus:outline-none focus:ring-2 focus:ring-[#FFE45C] cursor-pointer"
          >
            {BUSINESS_PIPELINE_STAGES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        );
      case 'outreachStatus':
        return (
          <StatusTag
            tone={
              c.outreachStatus.toLowerCase().includes('replied') || c.outreachStatus.toLowerCase().includes('meeting')
                ? 'success'
                : c.outreachStatus.toLowerCase().includes('not contacted')
                  ? 'neutral'
                  : 'info'
            }
          >
            {c.outreachStatus || 'Not Contacted'}
          </StatusTag>
        );
      case 'contactDataQuality':
        return c.contactDataQuality ? (
          <StatusTag tone={getQualityTone(c.contactDataQuality)}>{c.contactDataQuality}</StatusTag>
        ) : (
          <span className="text-xs text-zinc-400">—</span>
        );
      case 'publicGeneralEmail':
        return (
          <span className="text-xs font-mono-tabular text-zinc-700 dark:text-zinc-300 block max-w-[190px] truncate" title={c.publicGeneralEmail}>
            {c.publicGeneralEmail || '—'}
          </span>
        );
      case 'publicCareersHrEmail':
        return <span className="text-xs font-mono-tabular text-zinc-700 dark:text-zinc-300">{c.publicCareersHrEmail || '—'}</span>;
      case 'publicFounderLeader':
        return <span className="text-xs text-zinc-700 dark:text-zinc-300">{c.publicFounderLeader || '—'}</span>;
      case 'remoteFromIndiaStatus':
        return <span className="text-xs text-zinc-700 dark:text-zinc-300">{c.remoteFromIndiaStatus || '—'}</span>;
      case 'nextFollowUpDate': {
        const over = isOverdueDate(c.nextFollowUpDate);
        return over ? (
          <StatusTag tone="danger">{formatShortDate(c.nextFollowUpDate)}</StatusTag>
        ) : (
          <span className="text-xs font-mono-tabular text-zinc-500 dark:text-[#B8B5AC]">
            {formatShortDate(c.nextFollowUpDate)}
          </span>
        );
      }
      case 'officialWebsite':
        return (
          <div onClick={(e) => e.stopPropagation()} className="text-xs">
            <SafeLink href={c.officialWebsite} />
          </div>
        );
      default:
        return '—';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-zinc-200 dark:border-[#3A3B40]">
        <div>
          <p className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC] mb-1 tabular-nums">
            Master Company Directory · Showing {filtered.length.toLocaleString()} of {companies.length.toLocaleString()}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-[#F5F2E9]">Companies</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-lg border border-zinc-200 dark:border-[#3A3B40] bg-white dark:bg-[#202124] p-0.5 shadow-2xs">
            {(
              [
                { id: 'table', icon: TableIcon, label: 'Detailed' },
                { id: 'compact', icon: List, label: 'Compact' },
                { id: 'cards', icon: LayoutGrid, label: 'Cards' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setViewMode(m.id)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  viewMode === m.id
                    ? 'bg-[#FEF3B3] dark:bg-[#FFE45C]/20 text-zinc-950 dark:text-[#F5F2E9] font-semibold'
                    : 'text-zinc-600 dark:text-[#B8B5AC] hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-[#2A2B2F]'
                }`}
              >
                <m.icon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{m.label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setColumnModalOpen(true)}
            className="nb-btn px-3 py-2 bg-white dark:bg-[#202124] text-xs text-zinc-700 dark:text-zinc-300 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Columns3 className="w-3.5 h-3.5 text-zinc-500 dark:text-[#B8B5AC]" />
            <span>Columns</span>
          </button>

          <button
            type="button"
            onClick={() => exportCompanies(selectedIds.size > 0 ? filtered.filter((c) => selectedIds.has(c.id)) : filtered, 'xlsx')}
            className="nb-btn px-3 py-2 bg-white dark:bg-[#202124] text-xs text-zinc-700 dark:text-zinc-300 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-zinc-500 dark:text-[#B8B5AC]" />
            <span className="tabular-nums">Export ({selectedIds.size > 0 ? selectedIds.size : filtered.length})</span>
          </button>

          {onOpenAiDiscover && (
            <button
              type="button"
              onClick={onOpenAiDiscover}
              className="nb-btn px-3 py-2 bg-white dark:bg-[#202124] text-xs text-zinc-900 dark:text-[#F5F2E9] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>AI Discover</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenNewCompany}
            className="nb-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Company</span>
          </button>
        </div>
      </div>

      {/* Saved Views Strip */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-zinc-500 dark:text-[#B8B5AC] font-medium mr-1">Saved views:</span>
        {companySavedViews.map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => applyView(v)}
            className="px-3 py-1.5 bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] rounded-lg text-zinc-700 dark:text-zinc-300 font-medium hover:bg-[#FEF3B3] dark:hover:bg-[#FFE45C]/25 hover:border-zinc-300 dark:hover:border-zinc-600 hover:text-zinc-950 dark:hover:text-zinc-50 transition-colors cursor-pointer"
          >
            {v.name}
          </button>
        ))}
        {activeFiltersCount > 0 && (
          <button
            type="button"
            onClick={() => setSaveViewModalOpen(true)}
            className="px-3 py-1.5 bg-[#EFF6FF] dark:bg-blue-500/15 border border-[#BFDBFE] dark:border-blue-500/30 text-[#1D4ED8] dark:text-blue-400 rounded-lg font-medium inline-flex items-center gap-1.5 hover:bg-[#DBEAFE] dark:hover:bg-blue-500/25 transition-colors cursor-pointer"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            <span>Save Current Filter</span>
          </button>
        )}
      </div>

      {/* Filter Toolbar */}
      <div className="nb-card p-4 space-y-3">
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="relative sm:col-span-2">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search company, services, email, founder, notes..."
              className="nb-input w-full pl-9 pr-3 py-2 text-xs"
            />
          </div>
          <input
            type="text"
            value={techFilter}
            onChange={(e) => setTechFilter(e.target.value)}
            placeholder="Filter tech/skills (e.g. Unity, AR)"
            className="nb-input w-full px-3 py-2 text-xs"
          />
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="nb-input w-full px-2.5 py-2 text-xs"
          >
            <option value="">All Priorities</option>
            {PRIORITY_LEVELS.map((p) => (
              <option key={p} value={p}>{p} Priority</option>
            ))}
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'updated' | 'name' | 'priority')}
            className="nb-input w-full px-2.5 py-2 text-xs"
          >
            <option value="updated">Sort: Recently Updated</option>
            <option value="name">Sort: Company Name (A–Z)</option>
            <option value="priority">Sort: IGS Priority</option>
          </select>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <select value={regionFilter} onChange={(e) => setRegionFilter(e.target.value)} className="nb-input px-2.5 py-2 text-xs">
            <option value="">All Regions</option>
            {filterOptions.regions.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <select value={countryFilter} onChange={(e) => setCountryFilter(e.target.value)} className="nb-input px-2.5 py-2 text-xs">
            <option value="">All Countries</option>
            {filterOptions.countries.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <select value={cityFilter} onChange={(e) => setCityFilter(e.target.value)} className="nb-input px-2.5 py-2 text-xs">
            <option value="">All Cities</option>
            {filterOptions.cities.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="nb-input px-2.5 py-2 text-xs">
            <option value="">All Categories</option>
            {filterOptions.categories.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <select value={qualityFilter} onChange={(e) => setQualityFilter(e.target.value)} className="nb-input px-2.5 py-2 text-xs">
            <option value="">All Data Quality</option>
            {DATA_QUALITY_LEVELS.map((q) => <option key={q} value={q}>{q}</option>)}
          </select>
          <select value={outreachFilter} onChange={(e) => setOutreachFilter(e.target.value)} className="nb-input px-2.5 py-2 text-xs">
            <option value="">All Outreach Stages</option>
            {outreachStages.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>

        {activeFiltersCount > 0 && (
          <div className="flex items-center justify-between pt-2 border-t border-zinc-100 dark:border-[#3A3B40]/80 text-xs">
            <span className="text-zinc-500 dark:text-[#B8B5AC] tabular-nums">{activeFiltersCount} active filter(s)</span>
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 text-zinc-700 dark:text-zinc-300 font-medium hover:text-[#B91C1C] dark:hover:text-red-300 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Clear all filters</span>
            </button>
          </div>
        )}
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.size > 0 && (
        <div className="bg-[#FEF3B3] dark:bg-[#FFE45C]/20 border border-[#18181B] dark:border-[#FFE45C]/80 shadow-[0_2px_0_#18181B] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-semibold text-zinc-950 dark:text-[#F5F2E9] tabular-nums">
            {selectedIds.size} {selectedIds.size === 1 ? 'company' : 'companies'} selected
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select value={bulkStage} onChange={(e) => setBulkStage(e.target.value)} className="nb-input px-2.5 py-1.5 text-xs">
              <option value="">Set Pipeline Stage...</option>
              {BUSINESS_PIPELINE_STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <select value={bulkOutreach} onChange={(e) => setBulkOutreach(e.target.value)} className="nb-input px-2.5 py-1.5 text-xs">
              <option value="">Set Outreach Status...</option>
              {outreachStages.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <select value={bulkPriority} onChange={(e) => setBulkPriority(e.target.value)} className="nb-input px-2.5 py-1.5 text-xs">
              <option value="">Set Priority...</option>
              {PRIORITY_LEVELS.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
            <input
              type="text"
              value={bulkTag}
              onChange={(e) => setBulkTag(e.target.value)}
              placeholder="Add tag..."
              className="nb-input px-2.5 py-1.5 text-xs w-28"
            />
            <button
              type="button"
              disabled={bulkBusy}
              onClick={handleApplyBulk}
              className="nb-btn px-3 py-1.5 bg-zinc-900 border-zinc-900 dark:border-[#FFE45C] text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer"
            >
              {bulkBusy ? 'Updating...' : 'Apply Bulk Update'}
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-zinc-50 underline underline-offset-2 px-1 cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Results Area */}
      {companies.length === 0 ? (
        <EmptyState
          title="No companies in your workspace yet"
          description="Import your IGS_Experiential_Tech_Company_CRM.xlsx spreadsheet or add your first target studio manually."
          actionLabel="Import Excel Workbook"
          onAction={onNavigateImport}
          secondaryLabel="Add First Company"
          onSecondary={onOpenNewCompany}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No matching companies"
          description="Adjust or clear your active search filters to see more records."
          actionLabel="Clear Filters"
          onAction={clearFilters}
        />
      ) : viewMode === 'table' ? (
        <div className="nb-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#FAFAF6] dark:bg-[#2A2B2F] border-b border-zinc-200 dark:border-[#3A3B40] text-xs font-medium text-zinc-500 dark:text-[#B8B5AC]">
                  <th className="py-3 pl-4 pr-2 w-10">
                    <input
                      type="checkbox"
                      checked={selectedIds.size === filtered.length && filtered.length > 0}
                      onChange={toggleSelectAll}
                      aria-label="Select all companies"
                      className="rounded border-zinc-300 dark:border-[#55545A] accent-zinc-900 cursor-pointer"
                    />
                  </th>
                  {orderedVisibleCols.map((col) => (
                    <th key={col.id} className="py-3 px-3.5 font-medium whitespace-nowrap">
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-[#34353A] text-sm">
                {filtered.map((c) => {
                  const isSelected = selectedIds.has(c.id);
                  return (
                    <tr
                      key={c.id}
                      className={`transition-colors ${
                        isSelected ? 'bg-[#FEF3B3]/30 dark:bg-[#FFE45C]/10' : 'hover:bg-[#FAFAF6]/80 dark:hover:bg-[#2A2B2F]'
                      }`}
                    >
                      <td className="py-3 pl-4 pr-2">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelect(c.id)}
                          aria-label={`Select ${c.name}`}
                          className="rounded border-zinc-300 dark:border-[#55545A] accent-zinc-900 cursor-pointer"
                        />
                      </td>
                      {orderedVisibleCols.map((col) => (
                        <td key={col.id} className="py-3 px-3.5 whitespace-nowrap">
                          {renderCell(col.id, c)}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : viewMode === 'compact' ? (
        <div className="nb-card divide-y divide-zinc-100 dark:divide-[#34353A] overflow-hidden">
          {filtered.map((c) => {
            const isSelected = selectedIds.has(c.id);
            return (
              <div
                key={c.id}
                className={`px-4 py-3 flex flex-wrap items-center justify-between gap-3 transition-colors ${
                  isSelected ? 'bg-[#FEF3B3]/30 dark:bg-[#FFE45C]/10' : 'hover:bg-[#FAFAF6] dark:hover:bg-[#2A2B2F]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleSelect(c.id)}
                    className="rounded border-zinc-300 dark:border-[#55545A] accent-zinc-900 cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => onSelectCompany(c)}
                    className="text-sm font-semibold text-zinc-900 dark:text-[#F5F2E9] hover:text-[#1D4ED8] dark:hover:text-blue-300 hover:underline underline-offset-2 truncate cursor-pointer"
                  >
                    {c.name}
                  </button>
                  <span className="text-xs text-zinc-500 dark:text-[#B8B5AC] truncate hidden md:inline">
                    {[c.cityBase, c.country, c.businessCategory].filter(Boolean).join(' · ')}
                  </span>
                </div>
                <div className="flex items-center gap-2.5 text-xs shrink-0">
                  <StatusTag
                    tone={c.igsPriority === 'High' ? 'accent' : c.igsPriority === 'Medium' ? 'info' : 'neutral'}
                  >
                    {c.igsPriority}
                  </StatusTag>
                  <span className="text-zinc-700 dark:text-zinc-300 font-medium">{c.pipelineStage}</span>
                  <span className="text-zinc-300">·</span>
                  <span className="text-zinc-500 dark:text-[#B8B5AC]">{c.outreachStatus}</span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((c) => {
            const isSelected = selectedIds.has(c.id);
            return (
              <div
                key={c.id}
                className={`nb-card p-5 flex flex-col justify-between gap-4 transition-colors ${
                  isSelected ? 'ring-2 ring-[#FFE45C]' : ''
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelect(c.id)}
                        className="rounded border-zinc-300 dark:border-[#55545A] accent-zinc-900 cursor-pointer shrink-0"
                      />
                      <button
                        type="button"
                        onClick={() => onSelectCompany(c)}
                        className="text-base font-semibold text-zinc-950 dark:text-[#F5F2E9] hover:text-[#1D4ED8] dark:hover:text-blue-300 hover:underline underline-offset-2 truncate text-left cursor-pointer"
                      >
                        {c.name}
                      </button>
                    </div>
                    <StatusTag
                      tone={c.igsPriority === 'High' ? 'accent' : c.igsPriority === 'Medium' ? 'info' : 'neutral'}
                    >
                      {c.igsPriority}
                    </StatusTag>
                  </div>
                  <div className="text-xs text-zinc-500 dark:text-[#B8B5AC]">
                    {[c.cityBase, c.country, c.businessCategory].filter(Boolean).join(' · ') || 'Unspecified'}
                  </div>
                  {c.technologySkills && (
                    <div className="text-xs font-mono-tabular text-zinc-600 dark:text-[#B8B5AC] line-clamp-2 pt-1">
                      {c.technologySkills}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-zinc-100 dark:border-[#3A3B40]/80 flex items-center justify-between text-xs">
                  <StatusTag tone="neutral">{c.pipelineStage}</StatusTag>
                  <button
                    type="button"
                    onClick={() => onSelectCompany(c)}
                    className="font-medium text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-zinc-50 hover:underline underline-offset-2 cursor-pointer"
                  >
                    Open Profile →
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Custom Columns Modal */}
      <Modal open={columnModalOpen} onClose={() => setColumnModalOpen(false)} title="Customize Columns" accentColor="blue" maxWidth="max-w-md">
        <div className="space-y-4">
          <p className="text-xs text-zinc-600 dark:text-[#B8B5AC] leading-relaxed">
            Toggle column visibility and reorder fields for the detailed company table.
          </p>
          <div className="divide-y divide-zinc-100 dark:divide-[#34353A] border border-zinc-200 dark:border-[#3A3B40] rounded-lg bg-white dark:bg-[#202124] overflow-hidden">
            {columnOrder.map((colId, idx) => {
              const col = ALL_COLUMNS.find((c) => c.id === colId);
              if (!col) return null;
              return (
                <div key={colId} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={colId === 'name'}
                      checked={visibleCols.has(colId)}
                      onChange={() => {
                        setVisibleCols((prev) => {
                          const next = new Set(prev);
                          if (next.has(colId)) next.delete(colId);
                          else next.add(colId);
                          return next;
                        });
                      }}
                      className="rounded border-zinc-300 dark:border-[#55545A] accent-zinc-900"
                    />
                    <span className="font-medium text-zinc-800 dark:text-zinc-200">{col.label}</span>
                  </label>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveColumn(idx, -1)}
                      disabled={idx === 0}
                      className="p-1 rounded border border-zinc-200 dark:border-[#3A3B40] hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3 h-3 text-zinc-600 dark:text-[#B8B5AC]" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveColumn(idx, 1)}
                      disabled={idx === columnOrder.length - 1}
                      className="p-1 rounded border border-zinc-200 dark:border-[#3A3B40] hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3 h-3 text-zinc-600 dark:text-[#B8B5AC]" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={() => setColumnModalOpen(false)}
              className="nb-btn-primary px-4 py-2 text-xs cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </Modal>

      {/* Save Custom Filter View Modal */}
      <Modal open={saveViewModalOpen} onClose={() => setSaveViewModalOpen(false)} title="Save Custom View" accentColor="yellow" maxWidth="max-w-md">
        <div className="space-y-4">
          <label className="block">
            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">View Name</span>
            <input
              type="text"
              value={newViewName}
              onChange={(e) => setNewViewName(e.target.value)}
              placeholder="e.g. UK Unreal Co-Dev Targets"
              className="nb-input w-full px-3 py-2 text-sm"
            />
          </label>
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setSaveViewModalOpen(false)}
              className="nb-btn px-4 py-2 bg-white dark:bg-[#202124] text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                if (!newViewName.trim()) return;
                const filters: Record<string, string> = {};
                if (search) filters.search = search;
                if (regionFilter) filters.region = regionFilter;
                if (countryFilter) filters.country = countryFilter;
                if (cityFilter) filters.city = cityFilter;
                if (categoryFilter) filters.category = categoryFilter;
                if (techFilter) filters.tech = techFilter;
                if (priorityFilter) filters.priority = priorityFilter;
                if (qualityFilter) filters.quality = qualityFilter;
                if (outreachFilter) filters.outreachStatus = outreachFilter;
                await onSaveCustomView({
                  id: `view_${Date.now()}`,
                  name: newViewName.trim(),
                  target: 'companies',
                  filters,
                });
                setNewViewName('');
                setSaveViewModalOpen(false);
              }}
              className="nb-btn-primary px-4 py-2 text-xs cursor-pointer"
            >
              Save View
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
