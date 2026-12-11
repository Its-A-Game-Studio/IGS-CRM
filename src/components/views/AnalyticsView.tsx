import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download } from 'lucide-react';
import type {
  Company,
  Contact,
  JobOpportunity,
  OutreachActivity,
  TaskItem,
} from '../../types/crm';
import { exportFullAnalyticsReport } from '../../lib/excelService';
import { StickyHeading } from '../ui/NotebookPrimitives';

type TimeRange = 'all' | '7d' | '30d' | '90d' | '12m' | 'custom';

const CHART_COLORS = ['#FFE45C', '#60A5FA', '#22C55E', '#F87171', '#818CF8', '#94A3B8'];

const TOOLTIP_STYLE = {
  backgroundColor: 'var(--crm-surface)',
  border: '1px solid var(--crm-border)',
  borderRadius: '8px',
  boxShadow: '0 8px 20px -4px rgba(0, 0, 0, 0.22)',
  fontSize: '12px',
  color: 'var(--crm-ink)',
};

function countBy(items: string[], maxBars = 8): Array<{ name: string; count: number }> {
  const map = new Map<string, number>();
  items.forEach((raw) => {
    const label = raw.trim() || 'Unspecified';
    map.set(label, (map.get(label) || 0) + 1);
  });
  return Array.from(map.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, maxBars);
}

export function AnalyticsView({
  companies,
  contacts,
  activities,
  jobs,
  tasks,
}: {
  companies: Company[];
  contacts: Contact[];
  activities: OutreachActivity[];
  jobs: JobOpportunity[];
  tasks: TaskItem[];
}) {
  const [range, setRange] = useState<TimeRange>('all');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  const dateBounds = useMemo(() => {
    if (range === 'all') return { startMs: 0, endMs: Infinity };
    const now = Date.now();
    if (range === '7d') return { startMs: now - 7 * 86400000, endMs: Infinity };
    if (range === '30d') return { startMs: now - 30 * 86400000, endMs: Infinity };
    if (range === '90d') return { startMs: now - 90 * 86400000, endMs: Infinity };
    if (range === '12m') return { startMs: now - 365 * 86400000, endMs: Infinity };
    const startMs = customStart ? new Date(`${customStart}T00:00:00`).getTime() : 0;
    const endMs = customEnd ? new Date(`${customEnd}T23:59:59`).getTime() : Infinity;
    return { startMs, endMs };
  }, [range, customStart, customEnd]);

  const inRange = (isoOrTs?: string | { toMillis?: () => number } | null) => {
    if (range === 'all') return true;
    let ms = 0;
    if (typeof isoOrTs === 'string' && isoOrTs) {
      ms = new Date(isoOrTs.length === 10 ? `${isoOrTs}T12:00:00` : isoOrTs).getTime();
    } else if (isoOrTs && typeof isoOrTs === 'object' && typeof isoOrTs.toMillis === 'function') {
      ms = isoOrTs.toMillis();
    }
    if (!ms || Number.isNaN(ms)) return true;
    return ms >= dateBounds.startMs && ms <= dateBounds.endMs;
  };

  const scopedCompanies = useMemo(
    () => companies.filter((c) => inRange(c.createdAt)),
    [companies, dateBounds, range],
  );
  const scopedActivities = useMemo(
    () => activities.filter((a) => inRange(a.dateTime || a.createdAt)),
    [activities, dateBounds, range],
  );
  const scopedJobs = useMemo(
    () => jobs.filter((j) => inRange(j.dateDiscovered || j.createdAt)),
    [jobs, dateBounds, range],
  );

  // Company Analytics
  const byRegion = useMemo(() => countBy(scopedCompanies.map((c) => c.region)), [scopedCompanies]);
  const byCountry = useMemo(() => countBy(scopedCompanies.map((c) => c.country), 8), [scopedCompanies]);
  const byCategory = useMemo(() => countBy(scopedCompanies.map((c) => c.businessCategory), 8), [scopedCompanies]);
  const byPriority = useMemo(() => countBy(scopedCompanies.map((c) => c.igsPriority)), [scopedCompanies]);
  const byQuality = useMemo(() => countBy(scopedCompanies.map((c) => c.contactDataQuality)), [scopedCompanies]);
  const byOutreachStage = useMemo(() => countBy(scopedCompanies.map((c) => c.outreachStatus || 'Not Contacted'), 10), [scopedCompanies]);

  // Outreach Metrics
  const outreachMetrics = useMemo(() => {
    const contactedCompanies = new Set(scopedActivities.map((a) => a.companyId || a.companyName)).size;
    const emailsSent = scopedActivities.filter((a) => a.interactionType === 'Email').length;
    const linkedinContacts = scopedActivities.filter((a) => a.interactionType === 'LinkedIn').length;
    const replies = scopedActivities.filter((a) => a.responseReceived).length;
    const positive = scopedActivities.filter(
      (a) =>
        a.responseReceived &&
        /interest|positive|meeting|call|proposal|yes|warm|request/i.test(`${a.outcome} ${a.messageSummary}`),
    ).length;
    const meetings = scopedActivities.filter((a) => a.interactionType === 'Meeting').length;
    const converted = scopedCompanies.filter(
      (c) => c.pipelineStage === 'Converted' || c.outreachStatus === 'Client Won',
    ).length;
    const responseRate = scopedActivities.length > 0 ? Math.round((replies / scopedActivities.length) * 100) : 0;
    const conversionRate = contactedCompanies > 0 ? Math.round((converted / contactedCompanies) * 100) : 0;
    const byChannel = countBy(scopedActivities.map((a) => a.interactionType));

    return {
      contactedCompanies,
      emailsSent,
      linkedinContacts,
      replies,
      positive,
      meetings,
      converted,
      responseRate,
      conversionRate,
      byChannel,
    };
  }, [scopedActivities, scopedCompanies]);

  // Job Analytics
  const jobAnalytics = useMemo(() => {
    const applied = scopedJobs.filter((j) =>
      ['Applied', 'Recruiter Contacted', 'Assessment', 'Interview Scheduled', 'Interview Completed', 'Offer Received', 'Rejected'].includes(
        j.applicationStatus,
      ),
    ).length;
    const interviews = scopedJobs.filter((j) =>
      ['Interview Scheduled', 'Interview Completed', 'Offer Received'].includes(j.applicationStatus),
    ).length;
    const offers = scopedJobs.filter((j) => j.applicationStatus === 'Offer Received').length;
    const interviewRate = applied > 0 ? Math.round((interviews / applied) * 100) : 0;

    const monthMap = new Map<string, number>();
    scopedJobs.forEach((j) => {
      const m = (j.dateDiscovered || '').slice(0, 7) || 'Unknown';
      monthMap.set(m, (monthMap.get(m) || 0) + 1);
    });
    const perMonth = Array.from(monthMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name));

    const byWorkMode = countBy(scopedJobs.map((j) => j.workMode || 'Remote'));
    const byJobRegion = countBy(scopedJobs.map((j) => j.region || j.country));

    return { applied, interviews, offers, interviewRate, perMonth, byWorkMode, byJobRegion };
  }, [scopedJobs]);

  return (
    <div className="space-y-8">
      {/* Header + Time Filter */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-zinc-200 dark:border-[#3A3B40]">
        <div>
          <p className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC] mb-1">
            Business Intelligence · Computed from live workspace records
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-[#F5F2E9]">Analytics</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex flex-wrap rounded-lg border border-zinc-200 dark:border-[#3A3B40] bg-white dark:bg-[#202124] p-0.5 shadow-2xs">
            {(
              [
                { id: 'all', label: 'All Time' },
                { id: '7d', label: '7d' },
                { id: '30d', label: '30d' },
                { id: '90d', label: '90d' },
                { id: '12m', label: '12m' },
                { id: 'custom', label: 'Custom' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRange(opt.id)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  range === opt.id
                    ? 'bg-[#FEF3B3] dark:bg-[#FFE45C]/20 text-zinc-950 dark:text-[#F5F2E9] font-semibold'
                    : 'text-zinc-600 dark:text-[#B8B5AC] hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-[#2A2B2F]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {range === 'custom' && (
            <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-[#B8B5AC] font-mono-tabular">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="nb-input px-2.5 py-1.5 text-xs"
              />
              <span>to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="nb-input px-2.5 py-1.5 text-xs"
              />
            </div>
          )}

          <button
            type="button"
            onClick={() => exportFullAnalyticsReport({ companies, contacts, activities, jobs, tasks })}
            className="nb-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Report (.xlsx)</span>
          </button>
        </div>
      </div>

      {/* SECTION 1: COMPANY ANALYTICS */}
      <section className="space-y-4">
        <StickyHeading color="yellow">1. Company Analytics ({scopedCompanies.length})</StickyHeading>
        <div className="grid lg:grid-cols-2 gap-5">
          <div className="nb-card p-5">
            <h3 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200 mb-4">Companies by Region</h3>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byRegion} margin={{ top: 6, right: 14, left: -14, bottom: 6 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--crm-divider)" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--crm-muted)' }} axisLine={{ stroke: 'var(--crm-border)' }} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--crm-muted)' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} itemStyle={{ color: 'var(--crm-ink)' }} cursor={{ fill: 'var(--crm-subtle)' }} />
                  <Bar dataKey="count" name="Companies" fill="#FFE45C" radius={[6, 6, 0, 0]} maxBarSize={44} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="nb-card p-5">
            <h3 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200 mb-4">Companies by Country (Top 8)</h3>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byCountry} margin={{ top: 6, right: 14, left: -14, bottom: 6 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--crm-divider)" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--crm-muted)' }} axisLine={{ stroke: 'var(--crm-border)' }} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--crm-muted)' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} itemStyle={{ color: 'var(--crm-ink)' }} cursor={{ fill: 'var(--crm-subtle)' }} />
                  <Bar dataKey="count" name="Companies" fill="#60A5FA" radius={[6, 6, 0, 0]} maxBarSize={44} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="nb-card p-5">
            <h3 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200 mb-4">Companies by Category</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byCategory} layout="vertical" margin={{ top: 4, right: 20, left: 16, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--crm-divider)" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--crm-muted)' }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="name" width={132} tick={{ fontSize: 11, fill: 'var(--crm-muted)' }} axisLine={{ stroke: 'var(--crm-border)' }} tickLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} itemStyle={{ color: 'var(--crm-ink)' }} cursor={{ fill: 'var(--crm-subtle)' }} />
                  <Bar dataKey="count" name="Companies" fill="#22C55E" radius={[0, 6, 6, 0]} maxBarSize={24} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="nb-card p-5 grid sm:grid-cols-2 gap-4">
            <div>
              <h3 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200 mb-2">By Priority</h3>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={byPriority}
                      dataKey="count"
                      nameKey="name"
                      innerRadius={40}
                      outerRadius={68}
                      paddingAngle={2}
                      stroke="var(--crm-surface)"
                      strokeWidth={2}
                    >
                      {byPriority.map((_, idx) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={TOOLTIP_STYLE} itemStyle={{ color: 'var(--crm-ink)' }} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200 mb-2">Contact Data Quality</h3>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={byQuality}
                      dataKey="count"
                      nameKey="name"
                      innerRadius={40}
                      outerRadius={68}
                      paddingAngle={2}
                      stroke="var(--crm-surface)"
                      strokeWidth={2}
                    >
                      {byQuality.map((_, idx) => (
                        <Cell key={idx} fill={CHART_COLORS[(idx + 1) % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={TOOLTIP_STYLE} itemStyle={{ color: 'var(--crm-ink)' }} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="nb-card p-5 lg:col-span-2">
            <h3 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200 mb-4">Companies by Outreach Stage</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byOutreachStage} margin={{ top: 8, right: 16, left: -14, bottom: 26 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--crm-divider)" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: 'var(--crm-muted)' }}
                    axisLine={{ stroke: 'var(--crm-border)' }}
                    tickLine={false}
                    interval={0}
                    angle={-15}
                    textAnchor="end"
                  />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--crm-muted)' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} itemStyle={{ color: 'var(--crm-ink)' }} cursor={{ fill: 'var(--crm-subtle)' }} />
                  <Bar dataKey="count" name="Companies" fill="#818CF8" radius={[6, 6, 0, 0]} maxBarSize={44} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: OUTREACH ANALYTICS */}
      <section className="space-y-4">
        <StickyHeading color="pink">2. Outreach Performance</StickyHeading>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-9 gap-3">
          {[
            { label: 'Contacted Cos', val: outreachMetrics.contactedCompanies },
            { label: 'Emails Sent', val: outreachMetrics.emailsSent },
            { label: 'LinkedIn', val: outreachMetrics.linkedinContacts },
            { label: 'Replies', val: outreachMetrics.replies },
            { label: 'Positive', val: outreachMetrics.positive },
            { label: 'Meetings', val: outreachMetrics.meetings },
            { label: 'Converted', val: outreachMetrics.converted },
            { label: 'Response %', val: `${outreachMetrics.responseRate}%` },
            { label: 'Convert %', val: `${outreachMetrics.conversionRate}%` },
          ].map((m) => (
            <div key={m.label} className="nb-card p-3.5">
              <div className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC] truncate">{m.label}</div>
              <div className="text-xl font-bold tabular-nums text-zinc-950 dark:text-[#F5F2E9] mt-1.5">{m.val}</div>
            </div>
          ))}
        </div>

        <div className="nb-card p-5">
          <h3 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200 mb-4">Interactions by Channel</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={outreachMetrics.byChannel} margin={{ top: 6, right: 16, left: -14, bottom: 6 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--crm-divider)" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--crm-muted)' }} axisLine={{ stroke: 'var(--crm-border)' }} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--crm-muted)' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} itemStyle={{ color: 'var(--crm-ink)' }} cursor={{ fill: 'var(--crm-subtle)' }} />
                <Bar dataKey="count" name="Touchpoints" fill="#60A5FA" radius={[6, 6, 0, 0]} maxBarSize={48} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* SECTION 3: JOB ANALYTICS */}
      <section className="space-y-4">
        <StickyHeading color="green">3. Job &amp; Recruitment Analytics ({scopedJobs.length})</StickyHeading>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
          <div className="nb-card p-4">
            <div className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC]">Applications Submitted</div>
            <div className="text-2xl font-bold tabular-nums text-zinc-950 dark:text-[#F5F2E9] mt-1.5">{jobAnalytics.applied}</div>
          </div>
          <div className="nb-card p-4">
            <div className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC]">Interviews Reached</div>
            <div className="text-2xl font-bold tabular-nums text-[#1D4ED8] dark:text-blue-400 mt-1.5">{jobAnalytics.interviews}</div>
          </div>
          <div className="nb-card p-4">
            <div className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC]">Interview Conversion Rate</div>
            <div className="text-2xl font-bold tabular-nums text-zinc-950 dark:text-[#F5F2E9] mt-1.5">{jobAnalytics.interviewRate}%</div>
          </div>
          <div className="nb-card p-4 border-[#86EFAC] dark:border-emerald-500/40 bg-[#ECFDF3]/55 dark:bg-emerald-500/12">
            <div className="text-xs font-medium text-[#15803D] dark:text-emerald-400">Offers Received</div>
            <div className="text-2xl font-bold tabular-nums text-[#15803D] dark:text-emerald-400 mt-1.5">{jobAnalytics.offers}</div>
          </div>
        </div>

        <div className="grid lg:grid-cols-3 gap-5">
          <div className="nb-card p-5">
            <h3 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200 mb-4">Jobs Discovered per Month</h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={jobAnalytics.perMonth} margin={{ top: 6, right: 12, left: -16, bottom: 6 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--crm-divider)" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--crm-muted)' }} axisLine={{ stroke: 'var(--crm-border)' }} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--crm-muted)' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} itemStyle={{ color: 'var(--crm-ink)' }} cursor={{ fill: 'var(--crm-subtle)' }} />
                  <Bar dataKey="count" name="Jobs" fill="#FFE45C" radius={[6, 6, 0, 0]} maxBarSize={40} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="nb-card p-5">
            <h3 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200 mb-4">Remote vs Hybrid vs On-site</h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={jobAnalytics.byWorkMode}
                    dataKey="count"
                    nameKey="name"
                    innerRadius={40}
                    outerRadius={68}
                    paddingAngle={2}
                    stroke="var(--crm-surface)"
                    strokeWidth={2}
                  >
                    {jobAnalytics.byWorkMode.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={TOOLTIP_STYLE} itemStyle={{ color: 'var(--crm-ink)' }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="nb-card p-5">
            <h3 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200 mb-4">Job Opportunities by Region</h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={jobAnalytics.byJobRegion} margin={{ top: 6, right: 12, left: -16, bottom: 6 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--crm-divider)" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--crm-muted)' }} axisLine={{ stroke: 'var(--crm-border)' }} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--crm-muted)' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} itemStyle={{ color: 'var(--crm-ink)' }} cursor={{ fill: 'var(--crm-subtle)' }} />
                  <Bar dataKey="count" name="Jobs" fill="#22C55E" radius={[6, 6, 0, 0]} maxBarSize={40} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
