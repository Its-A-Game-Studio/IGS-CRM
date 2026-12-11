export function cleanStr(value: unknown, maxLen: number): string {
  if (value === null || value === undefined) return '';
  const str = String(value).trim();
  return str.length > maxLen ? str.slice(0, maxLen) : str;
}

export function normalizeCompanyName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(pvt|private|ltd|limited|inc|llc|llp|studios?|corp|corporation|co)\b\.?/gi, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim() || name.toLowerCase().trim();
}

export function generateDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

export function isValidEmail(email: string): boolean {
  if (!email.trim()) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function safeExternalUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withProto = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^[a-z0-9.-]+\.[a-z]{2,}/i.test(trimmed)
      ? `https://${trimmed}`
      : '';
  if (!withProto) return null;
  try {
    const parsed = new URL(withProto);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function cleanTags(tags: unknown): string[] {
  if (!Array.isArray(tags)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of tags) {
    const t = cleanStr(item, 50);
    if (t && !seen.has(t.toLowerCase()) && out.length < 25) {
      seen.add(t.toLowerCase());
      out.push(t);
    }
  }
  return out;
}

export function cleanExtraFields(input: unknown): Record<string, string> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {};
  const entries = Object.entries(input as Record<string, unknown>);
  const out: Record<string, string> = {};
  for (const [k, v] of entries) {
    if (Object.keys(out).length >= 40) break;
    const key = cleanStr(k, 80);
    const val = cleanStr(v, 500);
    if (key && val) {
      out[key] = val;
    }
  }
  return out;
}

export function todayIsoDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseDateInput(value: unknown): string {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'number' && value > 20000 && value < 80000) {
    // Excel serial date
    const utcDays = Math.floor(value - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
  }
  const s = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime()) && parsed.getFullYear() > 1990 && parsed.getFullYear() < 2100) {
    return parsed.toISOString().slice(0, 10);
  }
  return s.slice(0, 40);
}

export function isOverdueDate(isoDate: string): boolean {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return false;
  return isoDate < todayIsoDate();
}

export function isTodayDate(isoDate: string): boolean {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return false;
  return isoDate === todayIsoDate();
}

export function isWithinNextDays(isoDate: string, days: number): boolean {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return false;
  const today = todayIsoDate();
  const future = new Date();
  future.setDate(future.getDate() + days);
  const futureIso = future.toISOString().slice(0, 10);
  return isoDate >= today && isoDate <= futureIso;
}

export function formatShortDate(isoOrTs: string | { toDate?: () => Date } | null | undefined): string {
  if (!isoOrTs) return '—';
  if (typeof isoOrTs === 'string') {
    if (!isoOrTs.trim()) return '—';
    const d = new Date(isoOrTs.length === 10 ? `${isoOrTs}T00:00:00` : isoOrTs);
    if (Number.isNaN(d.getTime())) return isoOrTs;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }
  if (typeof isoOrTs === 'object' && typeof isoOrTs.toDate === 'function') {
    const d = isoOrTs.toDate();
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }
  return '—';
}

export function formatDateTime(isoOrTs: string | { toDate?: () => Date } | null | undefined): string {
  if (!isoOrTs) return '—';
  const d =
    typeof isoOrTs === 'string'
      ? new Date(isoOrTs)
      : typeof isoOrTs === 'object' && typeof isoOrTs.toDate === 'function'
        ? isoOrTs.toDate()
        : null;
  if (!d || Number.isNaN(d.getTime())) return typeof isoOrTs === 'string' ? isoOrTs : '—';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function isIndiaRemoteEligible(status: string, eligibility?: string): boolean {
  const combined = `${status} ${eligibility ?? ''}`.toLowerCase();
  if (!combined.trim()) return false;
  if (combined.includes('no') && !combined.includes('not specified') && !combined.includes('unknown')) {
    return false;
  }
  return (
    combined.includes('yes') ||
    combined.includes('india') ||
    combined.includes('global') ||
    combined.includes('worldwide') ||
    combined.includes('anywhere') ||
    combined.includes('remote') ||
    combined.includes('eligible') ||
    combined.includes('confirmed')
  );
}
