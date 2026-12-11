import dns from 'node:dns/promises';
import net from 'node:net';

export interface UrlCheckResult {
  originalUrl: string;
  normalizedUrl: string;
  ok: boolean;
  status: number | null;
  finalUrl: string;
  redirected: boolean;
  expiredHint: boolean;
  issue: string;
}

export interface EmailCheckResult {
  email: string;
  syntaxValid: boolean;
  domainHasMx: boolean;
  issue: string;
}

function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isBlockedIpv6(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized === '::1' || normalized === '::') return true;
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA fc00::/7
  if (normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) {
    return true; // link-local fe80::/10
  }
  if (normalized.startsWith('ff')) return true; // multicast
  if (normalized.startsWith('::ffff:')) {
    const mapped = normalized.slice(7);
    if (net.isIPv4(mapped)) return isBlockedIpv4(mapped);
  }
  return false;
}

function isBlockedIp(ip: string): boolean {
  if (net.isIPv4(ip)) return isBlockedIpv4(ip);
  if (net.isIPv6(ip)) return isBlockedIpv6(ip);
  return true;
}

export function normalizePublicUrl(raw: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  const withProto = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^[a-z0-9.-]+\.[a-z]{2,}/i.test(trimmed)
      ? `https://${trimmed}`
      : '';
  if (!withProto) return null;
  try {
    const parsed = new URL(withProto);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!parsed.hostname || parsed.hostname.length > 253) return null;
    const hostLower = parsed.hostname.toLowerCase();
    if (
      hostLower === 'localhost' ||
      hostLower.endsWith('.localhost') ||
      hostLower.endsWith('.local') ||
      hostLower.endsWith('.internal') ||
      hostLower === 'metadata.google.internal'
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

async function assertHostIsPublic(hostname: string): Promise<boolean> {
  if (net.isIP(hostname)) {
    return !isBlockedIp(hostname);
  }
  try {
    const records = await dns.lookup(hostname, { all: true });
    if (!records.length) return false;
    return records.every((rec) => !isBlockedIp(rec.address));
  } catch {
    return false;
  }
}

export async function verifyUrlLive(rawUrl: string): Promise<UrlCheckResult> {
  const normalized = normalizePublicUrl(rawUrl);
  if (!normalized) {
    return {
      originalUrl: rawUrl,
      normalizedUrl: '',
      ok: false,
      status: null,
      finalUrl: '',
      redirected: false,
      expiredHint: false,
      issue: 'Invalid or unsupported URL format',
    };
  }

  let currentUrl = normalized;
  const maxRedirects = 3;

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    let parsed: URL;
    try {
      parsed = new URL(currentUrl);
    } catch {
      return {
        originalUrl: rawUrl,
        normalizedUrl: normalized,
        ok: false,
        status: null,
        finalUrl: currentUrl,
        redirected: hop > 0,
        expiredHint: false,
        issue: 'Malformed redirect URL',
      };
    }

    const isPublic = await assertHostIsPublic(parsed.hostname);
    if (!isPublic) {
      return {
        originalUrl: rawUrl,
        normalizedUrl: normalized,
        ok: false,
        status: null,
        finalUrl: currentUrl,
        redirected: hop > 0,
        expiredHint: false,
        issue: 'Host could not be resolved to a public address',
      };
    }

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5500);
      let resp: Response;
      try {
        resp = await fetch(currentUrl, {
          method: 'HEAD',
          redirect: 'manual',
          signal: controller.signal,
          headers: { 'User-Agent': 'IGS-CRM-LinkVerifier/1.0' },
        });
        if (resp.status === 405 || resp.status === 403) {
          resp = await fetch(currentUrl, {
            method: 'GET',
            redirect: 'manual',
            signal: controller.signal,
            headers: { 'User-Agent': 'IGS-CRM-LinkVerifier/1.0', Range: 'bytes=0-4096' },
          });
        }
      } finally {
        clearTimeout(timer);
      }

      if (resp.status >= 300 && resp.status < 400) {
        const loc = resp.headers.get('location');
        if (loc && hop < maxRedirects) {
          const nextResolved = new URL(loc, currentUrl).toString();
          const safeNext = normalizePublicUrl(nextResolved);
          if (!safeNext) {
            return {
              originalUrl: rawUrl,
              normalizedUrl: normalized,
              ok: false,
              status: resp.status,
              finalUrl: currentUrl,
              redirected: true,
              expiredHint: false,
              issue: 'Redirect pointed to a restricted or invalid target',
            };
          }
          currentUrl = safeNext;
          continue;
        }
      }

      const ok = resp.status >= 200 && resp.status < 400;
      const expiredHint = resp.status === 404 || resp.status === 410;
      return {
        originalUrl: rawUrl,
        normalizedUrl: normalized,
        ok,
        status: resp.status,
        finalUrl: currentUrl,
        redirected: currentUrl !== normalized,
        expiredHint,
        issue: ok
          ? currentUrl !== normalized
            ? `Redirected to ${currentUrl}`
            : ''
          : `HTTP ${resp.status} error`,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error && err.name === 'AbortError' ? 'Timed out (5.5s)' : 'Unreachable / connection failed';
      return {
        originalUrl: rawUrl,
        normalizedUrl: normalized,
        ok: false,
        status: null,
        finalUrl: currentUrl,
        redirected: hop > 0,
        expiredHint: false,
        issue: msg,
      };
    }
  }

  return {
    originalUrl: rawUrl,
    normalizedUrl: normalized,
    ok: false,
    status: null,
    finalUrl: currentUrl,
    redirected: true,
    expiredHint: false,
    issue: 'Too many redirects',
  };
}

export async function verifyEmailDomainLive(rawEmail: string): Promise<EmailCheckResult> {
  const email = (rawEmail || '').trim().toLowerCase();
  if (!email) {
    return { email: '', syntaxValid: false, domainHasMx: false, issue: 'Missing email' };
  }
  const syntaxValid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
  if (!syntaxValid) {
    return { email, syntaxValid: false, domainHasMx: false, issue: 'Invalid email format' };
  }
  const domain = email.split('@')[1] || '';
  if (domain === 'example.com' || domain.endsWith('.example')) {
    return {
      email,
      syntaxValid: true,
      domainHasMx: false,
      issue: 'Placeholder/example domain (needs real public email)',
    };
  }
  try {
    const mx = await dns.resolveMx(domain);
    const hasMx = Array.isArray(mx) && mx.length > 0;
    return {
      email,
      syntaxValid: true,
      domainHasMx: hasMx,
      issue: hasMx ? '' : `Domain "${domain}" has no MX mail records`,
    };
  } catch {
    return {
      email,
      syntaxValid: true,
      domainHasMx: false,
      issue: `Domain "${domain}" failed DNS MX lookup`,
    };
  }
}
