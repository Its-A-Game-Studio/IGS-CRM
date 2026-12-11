import { AsyncLocalStorage } from 'node:async_hooks';
import { GoogleGenAI } from '@google/genai';
import { normalizePublicUrl, verifyEmailDomainLive, verifyUrlLive } from './urlChecker.ts';

export type AiProviderId = 'auto' | 'gemini' | 'openai' | 'anthropic' | 'local' | 'custom';

const requestModelOverrideStore = new AsyncLocalStorage<string | undefined>();

export function runWithModelOverride<T>(modelOverride: string | undefined, fn: () => T): T {
  return requestModelOverrideStore.run(modelOverride, fn);
}

export interface ProviderStatusInfo {
  id: Exclude<AiProviderId, 'auto'>;
  label: string;
  configured: boolean;
  model: string;
  supportsWebSearch: boolean;
  envHint: string;
}

export interface EnrichmentProviderInfo {
  id: 'apollo' | 'hunter';
  label: string;
  configured: boolean;
  envHint: string;
}

export interface AiEngineStatus {
  defaultProvider: Exclude<AiProviderId, 'auto'>;
  providers: ProviderStatusInfo[];
  enrichers: EnrichmentProviderInfo[];
}

export interface AiRunMeta {
  provider: string;
  model: string;
  latencyMs: number;
  estimatedTokens: number;
  sourceUrls: string[];
  enrichersUsed: string[];
}

interface RawAiResult {
  text: string;
  provider: string;
  model: string;
  sourceUrls: string[];
  estimatedTokens: number;
}

function getGeminiClient(): GoogleGenAI | null {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getEnvConfig() {
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  const openaiKey = (process.env.OPENAI_API_KEY || '').trim();
  const anthropicKey = (process.env.ANTHROPIC_API_KEY || '').trim();
  const localBaseUrl = (process.env.LOCAL_AI_BASE_URL || '').trim().replace(/\/$/, '');
  const customBaseUrl = (process.env.CUSTOM_AI_BASE_URL || '').trim().replace(/\/$/, '');
  const apolloKey = (process.env.APOLLO_API_KEY || '').trim();
  const hunterKey = (process.env.HUNTER_API_KEY || '').trim();

  return {
    geminiConfigured: Boolean(geminiKey && geminiKey !== 'MY_GEMINI_API_KEY'),
    geminiModel: 'gemini-4-hydrogen',
    openaiConfigured: Boolean(openaiKey),
    openaiKey,
    openaiModel: (process.env.OPENAI_MODEL || 'gpt-4o-mini').trim(),
    anthropicConfigured: Boolean(anthropicKey),
    anthropicKey,
    anthropicModel: (process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-20250514').trim(),
    localConfigured: Boolean(localBaseUrl),
    localBaseUrl,
    localModel: (process.env.LOCAL_AI_MODEL || 'llama3.1').trim(),
    localApiKey: (process.env.LOCAL_AI_API_KEY || '').trim(),
    customConfigured: Boolean(customBaseUrl && (process.env.CUSTOM_AI_MODEL || '').trim()),
    customBaseUrl,
    customApiKey: (process.env.CUSTOM_AI_API_KEY || '').trim(),
    customModel: (process.env.CUSTOM_AI_MODEL || '').trim(),
    customName: (process.env.CUSTOM_AI_NAME || 'Custom OpenAI-Compatible API').trim(),
    apolloConfigured: Boolean(apolloKey),
    apolloKey,
    hunterConfigured: Boolean(hunterKey),
    hunterKey,
  };
}

export function getAiEngineStatus(): AiEngineStatus {
  const cfg = getEnvConfig();
  const providers: ProviderStatusInfo[] = [
    {
      id: 'gemini',
      label: 'Google Gemini (Built-in Web Search)',
      configured: cfg.geminiConfigured,
      model: cfg.geminiModel,
      supportsWebSearch: true,
      envHint: 'GEMINI_API_KEY (auto-configured in AI Studio)',
    },
    {
      id: 'openai',
      label: 'OpenAI / ChatGPT',
      configured: cfg.openaiConfigured,
      model: cfg.openaiModel,
      supportsWebSearch: true,
      envHint: 'OPENAI_API_KEY, OPENAI_MODEL',
    },
    {
      id: 'anthropic',
      label: 'Anthropic Claude',
      configured: cfg.anthropicConfigured,
      model: cfg.anthropicModel,
      supportsWebSearch: false,
      envHint: 'ANTHROPIC_API_KEY, ANTHROPIC_MODEL',
    },
    {
      id: 'local',
      label: 'Local AI (Ollama / LM Studio / vLLM)',
      configured: cfg.localConfigured,
      model: cfg.localModel,
      supportsWebSearch: false,
      envHint: 'LOCAL_AI_BASE_URL, LOCAL_AI_MODEL',
    },
    {
      id: 'custom',
      label: cfg.customName,
      configured: cfg.customConfigured,
      model: cfg.customModel || 'Not set',
      supportsWebSearch: false,
      envHint: 'CUSTOM_AI_BASE_URL, CUSTOM_AI_API_KEY, CUSTOM_AI_MODEL',
    },
  ];

  const defaultProvider: Exclude<AiProviderId, 'auto'> = cfg.openaiConfigured
    ? 'openai'
    : cfg.geminiConfigured
      ? 'gemini'
      : cfg.anthropicConfigured
        ? 'anthropic'
        : cfg.localConfigured
          ? 'local'
          : cfg.customConfigured
            ? 'custom'
            : 'gemini';

  return {
    defaultProvider,
    providers,
    enrichers: [
      {
        id: 'apollo',
        label: 'Apollo.io (Companies & Contacts)',
        configured: cfg.apolloConfigured,
        envHint: 'APOLLO_API_KEY',
      },
      {
        id: 'hunter',
        label: 'Hunter.io (Domain Email & Verifier)',
        configured: cfg.hunterConfigured,
        envHint: 'HUNTER_API_KEY',
      },
    ],
  };
}

function dedupeUrls(urls: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of urls) {
    const safe = normalizePublicUrl(raw);
    if (safe && !seen.has(safe)) {
      seen.add(safe);
      out.push(safe);
      if (out.length >= 15) break;
    }
  }
  return out;
}

function extractJsonBlock(text: string): unknown {
  const cleaned = text.trim();
  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : cleaned;
  try {
    return JSON.parse(candidate);
  } catch {
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
    }
    const firstBracket = candidate.indexOf('[');
    const lastBracket = candidate.lastIndexOf(']');
    if (firstBracket !== -1 && lastBracket > firstBracket) {
      return JSON.parse(candidate.slice(firstBracket, lastBracket + 1));
    }
    throw new Error('AI response could not be parsed as structured JSON.');
  }
}

async function callGeminiProvider(
  systemPrompt: string,
  userPrompt: string,
  useWebSearch: boolean,
): Promise<RawAiResult> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured on the server. Check Settings > Secrets.');
  }
  const model = 'gemini-4-hydrogen';
  const response = await ai.models.generateContent({
    model,
    contents: userPrompt,
    config: {
      systemInstruction: systemPrompt,
      ...(useWebSearch ? { tools: [{ googleSearch: {} }] } : {}),
    },
  });

  const text = (response.text || '').trim();
  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const urls: string[] = [];
  for (const chunk of chunks) {
    const webUri = (chunk as { web?: { uri?: string } })?.web?.uri;
    if (webUri) urls.push(webUri);
  }

  const totalTokens =
    response.usageMetadata?.totalTokenCount ||
    Math.ceil((systemPrompt.length + userPrompt.length + text.length) / 4);

  return {
    text,
    provider: useWebSearch ? 'Gemini + Google Search' : 'Gemini',
    model,
    sourceUrls: dedupeUrls(urls),
    estimatedTokens: totalTokens,
  };
}

function sanitizeModelOverride(val?: string): string | undefined {
  if (!val || typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (/^[a-zA-Z0-9._:/-]{1,100}$/.test(trimmed)) return trimmed;
  return undefined;
}

async function callOpenAiProvider(
  systemPrompt: string,
  userPrompt: string,
  useWebSearch: boolean,
  modelOverride?: string,
): Promise<RawAiResult> {
  const cfg = getEnvConfig();
  if (!cfg.openaiConfigured) {
    throw new Error('OPENAI_API_KEY is not configured in server secrets.');
  }
  const activeModel = sanitizeModelOverride(modelOverride) || cfg.openaiModel;

  if (useWebSearch) {
    // OpenAI Responses API with built-in web_search_preview tool
    const resp = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.openaiKey}`,
      },
      body: JSON.stringify({
        model: activeModel,
        instructions: systemPrompt,
        input: userPrompt,
        tools: [{ type: 'web_search_preview' }],
      }),
    });

    if (resp.ok) {
      const json = (await resp.json()) as {
        output_text?: string;
        output?: Array<{
          content?: Array<{
            text?: string;
            annotations?: Array<{ url?: string }>;
          }>;
        }>;
        usage?: { total_tokens?: number };
      };
      const urls: string[] = [];
      let text = json.output_text || '';
      for (const item of json.output || []) {
        for (const c of item.content || []) {
          if (!text && c.text) text += c.text;
          for (const ann of c.annotations || []) {
            if (ann.url) urls.push(ann.url);
          }
        }
      }
      return {
        text: text.trim(),
        provider: 'OpenAI + Web Search',
        model: activeModel,
        sourceUrls: dedupeUrls(urls),
        estimatedTokens:
          json.usage?.total_tokens || Math.ceil((systemPrompt.length + userPrompt.length + text.length) / 4),
      };
    }
  }

  // Standard OpenAI Chat Completions fallback
  const resp = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.openaiKey}`,
    },
    body: JSON.stringify({
      model: activeModel,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`OpenAI API error (${resp.status}): ${errText.slice(0, 200)}`);
  }

  const json = (await resp.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { total_tokens?: number };
  };
  const text = (json.choices?.[0]?.message?.content || '').trim();
  return {
    text,
    provider: 'OpenAI / ChatGPT',
    model: activeModel,
    sourceUrls: [],
    estimatedTokens:
      json.usage?.total_tokens || Math.ceil((systemPrompt.length + userPrompt.length + text.length) / 4),
  };
}

async function callAnthropicProvider(
  systemPrompt: string,
  userPrompt: string,
  modelOverride?: string,
): Promise<RawAiResult> {
  const cfg = getEnvConfig();
  if (!cfg.anthropicConfigured) {
    throw new Error('ANTHROPIC_API_KEY is not configured in server secrets.');
  }
  const activeModel = sanitizeModelOverride(modelOverride) || cfg.anthropicModel;

  const resp = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': cfg.anthropicKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: activeModel,
      max_tokens: 4096,
      system: systemPrompt,
      messages: [{ role: 'user', content: userPrompt }],
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`Anthropic API error (${resp.status}): ${errText.slice(0, 200)}`);
  }

  const json = (await resp.json()) as {
    content?: Array<{ type?: string; text?: string }>;
    usage?: { input_tokens?: number; output_tokens?: number };
  };
  const text = (json.content || [])
    .filter((c) => c.type === 'text' && c.text)
    .map((c) => c.text)
    .join('\n')
    .trim();

  return {
    text,
    provider: 'Anthropic Claude',
    model: activeModel,
    sourceUrls: [],
    estimatedTokens:
      (json.usage?.input_tokens || 0) + (json.usage?.output_tokens || 0) ||
      Math.ceil((systemPrompt.length + userPrompt.length + text.length) / 4),
  };
}

async function callOpenAiCompatibleProvider(
  label: string,
  baseUrl: string,
  model: string,
  apiKey: string,
  systemPrompt: string,
  userPrompt: string,
): Promise<RawAiResult> {
  const endpoint = baseUrl.endsWith('/chat/completions') ? baseUrl : `${baseUrl}/chat/completions`;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try {
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      throw new Error(`${label} error (${resp.status}): ${errText.slice(0, 200)}`);
    }

    const json = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { total_tokens?: number };
    };
    const text = (json.choices?.[0]?.message?.content || '').trim();
    return {
      text,
      provider: label,
      model,
      sourceUrls: [],
      estimatedTokens:
        json.usage?.total_tokens || Math.ceil((systemPrompt.length + userPrompt.length + text.length) / 4),
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Universal AI runner:
 * Routes to OpenAI, Gemini, Anthropic Claude, Local AI (Ollama/LM Studio/vLLM), or Custom OpenAI-compatible API.
 * When a non-web-search provider (e.g. Local AI or Claude) is selected for a live web research task,
 * automatically gathers live grounded web search context via Gemini Search Grounding first (if available)
 * so Local/Custom AI still works with real, up-to-date internet evidence and never fabricates data.
 */
async function runUniversalAi(options: {
  systemPrompt: string;
  userPrompt: string;
  preferredProvider?: AiProviderId;
  useWebSearch?: boolean;
  webSearchQuery?: string;
  modelOverride?: string;
}): Promise<RawAiResult> {
  const cfg = getEnvConfig();
  const requested = options.preferredProvider || 'auto';
  const useWebSearch = Boolean(options.useWebSearch);
  const safeOverride = sanitizeModelOverride(options.modelOverride || requestModelOverrideStore.getStore());

  let chosen: Exclude<AiProviderId, 'auto'>;
  if (requested === 'auto') {
    if (useWebSearch) {
      chosen = cfg.openaiConfigured ? 'openai' : cfg.geminiConfigured ? 'gemini' : cfg.localConfigured ? 'local' : cfg.customConfigured ? 'custom' : 'anthropic';
    } else {
      chosen = cfg.openaiConfigured ? 'openai' : cfg.geminiConfigured ? 'gemini' : cfg.anthropicConfigured ? 'anthropic' : cfg.localConfigured ? 'local' : 'custom';
    }
  } else {
    chosen = requested;
  }

  // Direct web-grounded providers
  if (chosen === 'gemini') {
    return callGeminiProvider(options.systemPrompt, options.userPrompt, useWebSearch);
  }
  if (chosen === 'openai') {
    return callOpenAiProvider(options.systemPrompt, options.userPrompt, useWebSearch, safeOverride);
  }

  // Hybrid web grounding for Local AI / Claude / Custom OpenAI-compatible providers
  let augmentedPrompt = options.userPrompt;
  let groundedUrls: string[] = [];

  if (useWebSearch && cfg.geminiConfigured && options.webSearchQuery) {
    try {
      const searchPass = await callGeminiProvider(
        'You are a factual web search researcher. Gather verified real-world facts, official websites, public emails, LinkedIn URLs, and job links from live search results. Never fabricate anything.',
        `Search the web and collect factual details with URLs for: ${options.webSearchQuery}`,
        true,
      );
      groundedUrls = searchPass.sourceUrls;
      augmentedPrompt = `${options.userPrompt}\n\n=== LIVE WEB SEARCH EVIDENCE (use ONLY these facts & URLs; never invent data) ===\n${searchPass.text}\nVerified Source URLs: ${groundedUrls.join(', ')}`;
    } catch {
      // Proceed without hybrid pre-search if unavailable
    }
  }

  let res: RawAiResult;
  if (chosen === 'anthropic') {
    res = await callAnthropicProvider(options.systemPrompt, augmentedPrompt, safeOverride);
  } else if (chosen === 'local') {
    if (!cfg.localConfigured) {
      throw new Error('Local AI is not configured. Set LOCAL_AI_BASE_URL (e.g. http://127.0.0.1:11434/v1 for Ollama or http://127.0.0.1:1234/v1 for LM Studio) and LOCAL_AI_MODEL in server secrets.');
    }
    res = await callOpenAiCompatibleProvider(
      'Local AI',
      cfg.localBaseUrl,
      safeOverride || cfg.localModel,
      cfg.localApiKey,
      options.systemPrompt,
      augmentedPrompt,
    );
  } else {
    if (!cfg.customConfigured) {
      throw new Error('Custom AI API is not configured. Set CUSTOM_AI_BASE_URL, CUSTOM_AI_API_KEY, and CUSTOM_AI_MODEL in server secrets.');
    }
    res = await callOpenAiCompatibleProvider(
      cfg.customName,
      cfg.customBaseUrl,
      safeOverride || cfg.customModel,
      cfg.customApiKey,
      options.systemPrompt,
      augmentedPrompt,
    );
  }

  return {
    ...res,
    sourceUrls: dedupeUrls([...res.sourceUrls, ...groundedUrls]),
    provider: groundedUrls.length > 0 ? `${res.provider} + Web Search` : res.provider,
  };
}

export async function testAiProvider(
  provider: AiProviderId,
  modelOverride?: string,
): Promise<{
  ok: boolean;
  provider: string;
  model: string;
  latencyMs: number;
  reply: string;
}> {
  const start = Date.now();
  const res = await runUniversalAi({
    systemPrompt: 'You are a concise connectivity health-check responder.',
    userPrompt: 'Reply in one short sentence confirming this AI model is connected to IGS CRM.',
    preferredProvider: provider,
    useWebSearch: false,
    modelOverride,
  });
  return {
    ok: true,
    provider: res.provider,
    model: res.model,
    latencyMs: Date.now() - start,
    reply: res.text.slice(0, 240) || 'Connection verified.',
  };
}

// ==================== APOLLO.IO & HUNTER.IO ENRICHMENT ====================

function extractDomain(urlOrDomain: string): string {
  const safe = normalizePublicUrl(urlOrDomain);
  if (!safe) return '';
  try {
    return new URL(safe).hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return '';
  }
}

interface ApolloOrgData {
  name?: string;
  website_url?: string;
  linkedin_url?: string;
  phone?: string;
  city?: string;
  country?: string;
  short_description?: string;
  industry?: string;
  keywords?: string[];
}

interface ApolloPersonData {
  name?: string;
  title?: string;
  email?: string;
  linkedin_url?: string;
  department?: string;
}

async function queryApolloCompany(domain: string): Promise<ApolloOrgData | null> {
  const cfg = getEnvConfig();
  if (!cfg.apolloConfigured || !domain) return null;
  try {
    const resp = await fetch(`https://api.apollo.io/api/v1/organizations/enrich?domain=${encodeURIComponent(domain)}`, {
      headers: {
        'Content-Type': 'application/json',
        'X-Api-Key': cfg.apolloKey,
      },
    });
    if (!resp.ok) return null;
    const json = (await resp.json()) as { organization?: ApolloOrgData };
    return json.organization || null;
  } catch {
    return null;
  }
}

async function queryApolloContacts(domain: string, companyName: string): Promise<ApolloPersonData[]> {
  const cfg = getEnvConfig();
  if (!cfg.apolloConfigured || (!domain && !companyName)) return [];
  try {
    const resp = await fetch('https://api.apollo.io/api/v1/mixed_people/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Api-Key': cfg.apolloKey,
      },
      body: JSON.stringify({
        q_organization_domains: domain || undefined,
        q_organization_name: domain ? undefined : companyName,
        person_titles: ['Founder', 'Co-Founder', 'CEO', 'HR Manager', 'Recruiter', 'Talent Acquisition', 'Business Development', 'Producer', 'Studio Director'],
        per_page: 8,
      }),
    });
    if (!resp.ok) return [];
    const json = (await resp.json()) as { people?: ApolloPersonData[] };
    return json.people || [];
  } catch {
    return [];
  }
}

interface HunterContactData {
  value?: string;
  first_name?: string;
  last_name?: string;
  position?: string;
  department?: string;
  linkedin?: string;
  confidence?: number;
}

async function queryHunterDomain(domain: string): Promise<HunterContactData[]> {
  const cfg = getEnvConfig();
  if (!cfg.hunterConfigured || !domain) return [];
  try {
    const resp = await fetch(
      `https://api.hunter.io/v2/domain-search?domain=${encodeURIComponent(domain)}&limit=10&api_key=${encodeURIComponent(cfg.hunterKey)}`,
    );
    if (!resp.ok) return [];
    const json = (await resp.json()) as { data?: { emails?: HunterContactData[] } };
    return json.data?.emails || [];
  } catch {
    return [];
  }
}

async function queryHunterVerifyEmail(email: string): Promise<{ status: string; score: number } | null> {
  const cfg = getEnvConfig();
  if (!cfg.hunterConfigured || !email) return null;
  try {
    const resp = await fetch(
      `https://api.hunter.io/v2/email-verifier?email=${encodeURIComponent(email)}&api_key=${encodeURIComponent(cfg.hunterKey)}`,
    );
    if (!resp.ok) return null;
    const json = (await resp.json()) as { data?: { status?: string; score?: number } };
    if (!json.data?.status) return null;
    return { status: json.data.status, score: json.data.score ?? 0 };
  } catch {
    return null;
  }
}

const ANTI_FABRICATION_RULE = `STRICT RESEARCH INTEGRITY RULES:
1. NEVER fabricate, guess, or hallucinate any company name, website URL, email address, phone number, person name, LinkedIn URL, or job listing.
2. Only include real, verifiable entities grounded in live web search results or provided enrichment records.
3. If an email, phone, LinkedIn profile, or other field is not publicly verified, return an empty string "" for that field.
4. Always include real, clickable https:// source URLs where the information was found.
5. Return ONLY valid JSON matching the exact requested schema — no extra prose outside the JSON.`;

// ==================== 1. AI COMPANY DISCOVERY ====================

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

export async function discoverCompanies(input: {
  industry: string;
  location: string;
  services: string;
  keywords: string;
  count?: number;
  existingNames?: string[];
  provider?: AiProviderId;
}): Promise<{ companies: DiscoveredCompany[]; meta: AiRunMeta }> {
  const started = Date.now();
  const limitCount = Math.min(Math.max(Number(input.count) || 6, 1), 12);
  const existingNote = (input.existingNames || []).slice(0, 60).join(', ');
  const searchSummary = `${input.industry} ${input.services} ${input.keywords} companies in ${input.location}`.trim();

  const prompt = `Search the live web for ${limitCount} real, active potential client companies or experiential tech / game development / XR agencies for IGS (It's a Game Studio).
Criteria:
- Industry: ${input.industry || 'Game Development, Experiential Technology, AR/VR/XR'}
- Location / Region: ${input.location || 'Global / India / Europe / North America / UAE'}
- Services: ${input.services || 'Interactive installations, Unity/Unreal co-development, AR/VR apps'}
- Keywords: ${input.keywords || 'Unity, Unreal Engine, AR/VR, Game Studio'}
${existingNote ? `- Try to avoid duplicating these companies already in CRM: ${existingNote}` : ''}

Return a JSON object with shape:
{
  "companies": [
    {
      "name": "Official Company Name",
      "region": "South Asia | Europe | North America | Middle East | APAC | Global",
      "country": "Country",
      "cityBase": "City",
      "businessCategory": "Game Development Studio | Experiential Tech Agency | AR/VR Studio | etc.",
      "servicesMarket": "Concise description of real services and market",
      "technologySkills": "Comma-separated confirmed technologies (e.g. Unity, Unreal Engine, WebXR)",
      "officialWebsite": "https://...",
      "contactEnquiryPage": "https://... or empty string",
      "publicGeneralEmail": "public email only if verified on web, else empty string",
      "publicCareersHrEmail": "public careers/HR email only if verified, else empty string",
      "publicPhone": "public phone only if verified, else empty string",
      "publicFounderLeader": "Founder or leader name only if verified, else empty string",
      "publicRole": "Their title if verified, else empty string",
      "linkedinCompanySearch": "https://www.linkedin.com/company/... if verified else empty string",
      "remoteFromIndiaStatus": "Remote eligibility or partnership openness",
      "hiringEvidenceRole": "Any observed hiring or co-dev signal",
      "suggestedOutreachRoute": "Best realistic outreach channel",
      "igsPriority": "High | Medium | Low",
      "sourceVerificationUrl": "Primary https:// URL where company was verified",
      "sourceUrls": ["https://..."],
      "notes": "Why this company is a relevant prospect for IGS",
      "confidence": "High | Medium | Low"
    }
  ]
}`;

  const raw = await runUniversalAi({
    systemPrompt: `You are an elite B2B prospecting researcher for IGS (It's a Game Studio), a game development and experiential technology studio.\n${ANTI_FABRICATION_RULE}`,
    userPrompt: prompt,
    preferredProvider: input.provider,
    useWebSearch: true,
    webSearchQuery: searchSummary,
  });

  const parsed = extractJsonBlock(raw.text) as { companies?: DiscoveredCompany[] };
  const list = Array.isArray(parsed?.companies) ? parsed.companies : [];
  const allSources = dedupeUrls([
    ...raw.sourceUrls,
    ...list.flatMap((c) => [c.sourceVerificationUrl || '', c.officialWebsite || '', ...(c.sourceUrls || [])]),
  ]);

  const sanitized = list
    .filter((c) => c && typeof c.name === 'string' && c.name.trim().length > 0)
    .map((c) => ({
      ...c,
      name: c.name.trim(),
      officialWebsite: normalizePublicUrl(c.officialWebsite || '') || '',
      contactEnquiryPage: normalizePublicUrl(c.contactEnquiryPage || '') || '',
      linkedinCompanySearch: normalizePublicUrl(c.linkedinCompanySearch || '') || '',
      sourceVerificationUrl:
        normalizePublicUrl(c.sourceVerificationUrl || '') ||
        normalizePublicUrl(c.officialWebsite || '') ||
        raw.sourceUrls[0] ||
        '',
      sourceUrls: dedupeUrls([c.sourceVerificationUrl || '', c.officialWebsite || '', ...(c.sourceUrls || []), ...raw.sourceUrls.slice(0, 2)]),
      igsPriority: (c.igsPriority === 'High' || c.igsPriority === 'Low' ? c.igsPriority : 'Medium') as 'High' | 'Medium' | 'Low',
      confidence: (c.confidence === 'High' || c.confidence === 'Low' ? c.confidence : 'Medium') as 'High' | 'Medium' | 'Low',
    }));

  return {
    companies: sanitized,
    meta: {
      provider: raw.provider,
      model: raw.model,
      latencyMs: Date.now() - started,
      estimatedTokens: raw.estimatedTokens,
      sourceUrls: allSources,
      enrichersUsed: [],
    },
  };
}

// ==================== 2. AI SIMILAR COMPANY FINDER ====================

export interface SimilarCompanyResult extends DiscoveredCompany {
  relevanceScore: number;
  similarityReason: string;
  sharedTechnologies: string[];
}

export async function findSimilarCompanies(input: {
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
  const started = Date.now();
  const limitCount = Math.min(Math.max(Number(input.count) || 6, 1), 10);
  const contextStr = input.existingContext
    ? Object.entries(input.existingContext)
        .filter(([, v]) => v)
        .map(([k, v]) => `${k}: ${v}`)
        .join('\n')
    : '';

  const prompt = `Analyze the company "${input.companyName}" using live web search and find ${limitCount} REAL, similar companies offering comparable services, technologies, or business models.
${contextStr ? `Known CRM context for "${input.companyName}":\n${contextStr}` : ''}
${input.locationPreference ? `Location preference: ${input.locationPreference}` : ''}
${input.existingNames?.length ? `Existing CRM companies (flag/avoid duplicating if possible): ${input.existingNames.slice(0, 60).join(', ')}` : ''}

Rank the similar companies from highest to lowest relevanceScore (0-100).
Return ONLY valid JSON:
{
  "seedAnalysis": {
    "companyName": "${input.companyName}",
    "industry": "Analyzed industry & niche",
    "services": "Core services offered",
    "technologies": "Primary tech stack & engines",
    "businessModel": "Business model (e.g. B2B Agency, Co-Dev Studio, Product Studio, Enterprise XR)"
  },
  "similarCompanies": [
    {
      "name": "Real Company Name",
      "relevanceScore": 92,
      "similarityReason": "Specific reason why it matches the seed company's services, tech, and business model",
      "sharedTechnologies": ["Unity", "AR/VR"],
      "region": "Region",
      "country": "Country",
      "cityBase": "City",
      "businessCategory": "Category",
      "servicesMarket": "Verified services",
      "technologySkills": "Verified tech stack",
      "officialWebsite": "https://...",
      "contactEnquiryPage": "",
      "publicGeneralEmail": "",
      "publicCareersHrEmail": "",
      "publicPhone": "",
      "publicFounderLeader": "",
      "publicRole": "",
      "linkedinCompanySearch": "",
      "remoteFromIndiaStatus": "",
      "hiringEvidenceRole": "",
      "suggestedOutreachRoute": "",
      "igsPriority": "High | Medium | Low",
      "sourceVerificationUrl": "https://...",
      "sourceUrls": ["https://..."],
      "notes": "",
      "confidence": "High | Medium | Low"
    }
  ]
}`;

  const raw = await runUniversalAi({
    systemPrompt: `You are an expert market intelligence analyst for IGS (It's a Game Studio).\n${ANTI_FABRICATION_RULE}`,
    userPrompt: prompt,
    preferredProvider: input.provider,
    useWebSearch: true,
    webSearchQuery: `companies similar to ${input.companyName} competitors alternatives ${input.locationPreference || ''}`,
  });

  const parsed = extractJsonBlock(raw.text) as {
    seedAnalysis?: {
      companyName: string;
      industry: string;
      services: string;
      technologies: string;
      businessModel: string;
    };
    similarCompanies?: SimilarCompanyResult[];
  };

  const similar = (Array.isArray(parsed?.similarCompanies) ? parsed.similarCompanies : [])
    .filter((c) => c && c.name)
    .map((c) => ({
      ...c,
      relevanceScore: Math.min(100, Math.max(1, Number(c.relevanceScore) || 70)),
      sharedTechnologies: Array.isArray(c.sharedTechnologies) ? c.sharedTechnologies.slice(0, 10) : [],
      officialWebsite: normalizePublicUrl(c.officialWebsite || '') || '',
      contactEnquiryPage: normalizePublicUrl(c.contactEnquiryPage || '') || '',
      linkedinCompanySearch: normalizePublicUrl(c.linkedinCompanySearch || '') || '',
      sourceVerificationUrl:
        normalizePublicUrl(c.sourceVerificationUrl || '') ||
        normalizePublicUrl(c.officialWebsite || '') ||
        raw.sourceUrls[0] ||
        '',
      sourceUrls: dedupeUrls([c.sourceVerificationUrl || '', c.officialWebsite || '', ...(c.sourceUrls || []), ...raw.sourceUrls.slice(0, 2)]),
      igsPriority: (c.igsPriority === 'High' || c.igsPriority === 'Low' ? c.igsPriority : 'Medium') as 'High' | 'Medium' | 'Low',
      confidence: (c.confidence === 'High' || c.confidence === 'Low' ? c.confidence : 'Medium') as 'High' | 'Medium' | 'Low',
    }))
    .sort((a, b) => b.relevanceScore - a.relevanceScore);

  return {
    seedAnalysis: parsed?.seedAnalysis || {
      companyName: input.companyName,
      industry: 'Analyzed via web research',
      services: '',
      technologies: '',
      businessModel: '',
    },
    similarCompanies: similar,
    meta: {
      provider: raw.provider,
      model: raw.model,
      latencyMs: Date.now() - started,
      estimatedTokens: raw.estimatedTokens,
      sourceUrls: dedupeUrls([...raw.sourceUrls, ...similar.flatMap((c) => c.sourceUrls)]),
      enrichersUsed: [],
    },
  };
}

// ==================== 3. AI COMPANY RESEARCH ====================

export async function researchCompany(input: {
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
  const started = Date.now();
  const c = input.company;
  const domain = extractDomain(c.officialWebsite || '');
  const enrichersUsed: string[] = [];

  const [apolloOrg, hunterEmails] = await Promise.all([
    queryApolloCompany(domain),
    queryHunterDomain(domain),
  ]);
  if (apolloOrg) enrichersUsed.push('Apollo.io');
  if (hunterEmails.length > 0) enrichersUsed.push('Hunter.io');

  const enrichmentContext = [
    apolloOrg ? `Apollo.io Organization Data: ${JSON.stringify(apolloOrg)}` : '',
    hunterEmails.length > 0 ? `Hunter.io Domain Emails: ${JSON.stringify(hunterEmails.slice(0, 6))}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const prompt = `Research the existing CRM company below using live web search${enrichmentContext ? ' and the provided enrichment API data' : ''}.
Identify verified missing or more accurate public information. Leave fields as empty string "" if you cannot verify them from real sources!

Current CRM Record:
- Name: ${c.name || ''}
- Country/City/Region: ${[c.cityBase, c.country, c.region].filter(Boolean).join(', ')}
- Category: ${c.businessCategory || ''}
- Services: ${c.servicesMarket || ''}
- Tech: ${c.technologySkills || ''}
- Website: ${c.officialWebsite || ''}
- Contact Page: ${c.contactEnquiryPage || ''}
- LinkedIn: ${c.linkedinCompanySearch || ''}
- Public General Email: ${c.publicGeneralEmail || ''}
- Public Careers/HR Email: ${c.publicCareersHrEmail || ''}
- Public Phone: ${c.publicPhone || ''}
- Founder / Leader: ${c.publicFounderLeader || ''}
- Hiring Evidence: ${c.hiringEvidenceRole || ''}
${enrichmentContext ? `\n${enrichmentContext}` : ''}

Return ONLY valid JSON:
{
  "summary": "2-3 sentence factual research briefing on the company, its work, and potential fit for IGS",
  "confidence": "High | Medium | Low",
  "sourceUrls": ["https://..."],
  "fields": {
    "region": "",
    "country": "",
    "cityBase": "",
    "businessCategory": "",
    "servicesMarket": "",
    "technologySkills": "",
    "officialWebsite": "",
    "contactEnquiryPage": "",
    "publicGeneralEmail": "",
    "publicCareersHrEmail": "",
    "publicPhone": "",
    "publicFounderLeader": "",
    "publicRole": "",
    "linkedinCompanySearch": "",
    "remoteFromIndiaStatus": "",
    "hiringEvidenceRole": "",
    "suggestedOutreachRoute": "",
    "sourceVerificationUrl": "",
    "contactDataQuality": "Verified | Good | Partial | Needs Verification",
    "notes": ""
  }
}`;

  const raw = await runUniversalAi({
    systemPrompt: `You are a meticulous B2B company researcher for IGS CRM. Never overwrite verified user data with guesses; only provide verified public facts.\n${ANTI_FABRICATION_RULE}`,
    userPrompt: prompt,
    preferredProvider: input.provider,
    useWebSearch: true,
    webSearchQuery: `${c.name} ${c.country || ''} official website LinkedIn services contact email careers`,
  });

  const parsed = extractJsonBlock(raw.text) as {
    summary?: string;
    confidence?: 'High' | 'Medium' | 'Low';
    sourceUrls?: string[];
    fields?: Record<string, string>;
  };

  const fields: Record<string, string> = {};
  const allowedKeys = new Set([
    'region', 'country', 'cityBase', 'businessCategory', 'servicesMarket',
    'technologySkills', 'officialWebsite', 'contactEnquiryPage', 'publicGeneralEmail',
    'publicCareersHrEmail', 'publicPhone', 'publicFounderLeader', 'publicRole',
    'linkedinCompanySearch', 'remoteFromIndiaStatus', 'hiringEvidenceRole',
    'suggestedOutreachRoute', 'sourceVerificationUrl', 'contactDataQuality', 'notes',
  ]);

  for (const [k, v] of Object.entries(parsed?.fields || {})) {
    if (!allowedKeys.has(k) || typeof v !== 'string') continue;
    const trimmed = v.trim();
    if (!trimmed) continue;
    if (k === 'officialWebsite' || k === 'contactEnquiryPage' || k === 'linkedinCompanySearch' || k === 'sourceVerificationUrl') {
      const safe = normalizePublicUrl(trimmed);
      if (safe) fields[k] = safe;
    } else {
      fields[k] = trimmed;
    }
  }

  const allSources = dedupeUrls([
    ...(parsed?.sourceUrls || []),
    fields.sourceVerificationUrl || '',
    fields.officialWebsite || '',
    ...raw.sourceUrls,
  ]);
  if (!fields.sourceVerificationUrl && allSources[0]) {
    fields.sourceVerificationUrl = allSources[0];
  }

  const today = new Date().toISOString().slice(0, 10);

  return {
    summary: parsed?.summary || 'Research completed.',
    populatedFields: fields,
    sourceUrls: allSources,
    confidence: parsed?.confidence === 'High' || parsed?.confidence === 'Low' ? parsed.confidence : 'Medium',
    lastVerifiedDate: today,
    meta: {
      provider: raw.provider,
      model: raw.model,
      latencyMs: Date.now() - started,
      estimatedTokens: raw.estimatedTokens,
      sourceUrls: allSources,
      enrichersUsed,
    },
  };
}

// ==================== 4. AI CONTACT FINDER ====================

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

export async function findContacts(input: {
  companyName: string;
  officialWebsite?: string;
  country?: string;
  targetRoles?: string[];
  provider?: AiProviderId;
}): Promise<{ contacts: DiscoveredContact[]; meta: AiRunMeta }> {
  const started = Date.now();
  const domain = extractDomain(input.officialWebsite || '');
  const enrichersUsed: string[] = [];

  const [apolloPeople, hunterEmails] = await Promise.all([
    queryApolloContacts(domain, input.companyName),
    queryHunterDomain(domain),
  ]);
  if (apolloPeople.length > 0) enrichersUsed.push('Apollo.io');
  if (hunterEmails.length > 0) enrichersUsed.push('Hunter.io');

  const rolesText = (input.targetRoles && input.targetRoles.length > 0
    ? input.targetRoles
    : ['Founder', 'CEO', 'HR Manager', 'Recruiter', 'Business Development Manager']
  ).join(', ');

  const enrichmentContext = [
    apolloPeople.length > 0 ? `Apollo.io People Found: ${JSON.stringify(apolloPeople)}` : '',
    hunterEmails.length > 0 ? `Hunter.io Public Domain Emails: ${JSON.stringify(hunterEmails)}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const prompt = `Find real, publicly listed leadership, HR, recruiting, and business development contacts at "${input.companyName}" (${input.officialWebsite || 'website unknown'}, ${input.country || 'global'}).
Target roles: ${rolesText}
${enrichmentContext ? `\nVerified API Enrichment Data:\n${enrichmentContext}` : ''}

CRITICAL:
- NEVER invent or guess personal email addresses (do not fabricate john.doe@company.com unless publicly listed or returned by Apollo/Hunter!).
- Only return real people found in public sources, company team/about pages, press releases, LinkedIn search results, Apollo, or Hunter.
- If email is not publicly verified, leave "email" as "".

Return ONLY valid JSON:
{
  "contacts": [
    {
      "fullName": "Real Full Name",
      "designation": "Exact Title",
      "department": "Leadership | HR & Talent | Business Development | Production",
      "contactType": "Founder | CEO | HR / Recruiter | Hiring Manager | Business Development | Project Manager | General Enquiry | Other",
      "email": "verified public email or empty string",
      "phone": "verified public phone or empty string",
      "linkedinProfile": "https://www.linkedin.com/in/... or empty string",
      "contactSource": "Company About Page | LinkedIn | Apollo.io | Hunter.io | Press Release",
      "sourceUrls": ["https://..."],
      "confidence": "High | Medium | Low",
      "notes": "Brief context about their role or verification note"
    }
  ]
}`;

  const raw = await runUniversalAi({
    systemPrompt: `You are a compliance-first B2B contact researcher for IGS CRM. Never fabricate contact names or emails.\n${ANTI_FABRICATION_RULE}`,
    userPrompt: prompt,
    preferredProvider: input.provider,
    useWebSearch: true,
    webSearchQuery: `"${input.companyName}" founder CEO HR recruiter business development LinkedIn team`,
  });

  const parsed = extractJsonBlock(raw.text) as { contacts?: DiscoveredContact[] };
  const list = (Array.isArray(parsed?.contacts) ? parsed.contacts : [])
    .filter((c) => c && typeof c.fullName === 'string' && c.fullName.trim().length > 1)
    .map((c) => ({
      ...c,
      fullName: c.fullName.trim(),
      email: (c.email || '').trim(),
      linkedinProfile: normalizePublicUrl(c.linkedinProfile || '') || '',
      sourceUrls: dedupeUrls([...(c.sourceUrls || []), ...raw.sourceUrls.slice(0, 3)]),
      confidence: (c.confidence === 'High' || c.confidence === 'Low' ? c.confidence : 'Medium') as 'High' | 'Medium' | 'Low',
    }));

  return {
    contacts: list,
    meta: {
      provider: raw.provider,
      model: raw.model,
      latencyMs: Date.now() - started,
      estimatedTokens: raw.estimatedTokens,
      sourceUrls: dedupeUrls([...raw.sourceUrls, ...list.flatMap((c) => c.sourceUrls)]),
      enrichersUsed,
    },
  };
}

// ==================== 5. AI DATA UPDATER ====================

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

export async function verifyRecordsData(input: {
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
  const started = Date.now();
  const issues: DataAuditIssue[] = [];
  const enrichersUsed: string[] = [];
  const targetCompanies = (input.companies || []).slice(0, 12);
  const targetContacts = (input.contacts || []).slice(0, 15);
  const today = new Date().toISOString().slice(0, 10);

  // 1. Live SSRF-safe HTTP & DNS MX verification
  await Promise.all(
    targetCompanies.map(async (c) => {
      if (c.officialWebsite) {
        const res = await verifyUrlLive(c.officialWebsite);
        if (!res.ok) {
          issues.push({
            entityType: 'company',
            entityId: c.id,
            entityName: c.name,
            severity: 'High',
            issueType: 'broken_link',
            field: 'officialWebsite',
            currentValue: c.officialWebsite,
            suggestedValue: '',
            reason: `Website check failed: ${res.issue}`,
            sourceUrls: [],
          });
        } else if (res.redirected && res.finalUrl && res.finalUrl !== c.officialWebsite) {
          issues.push({
            entityType: 'company',
            entityId: c.id,
            entityName: c.name,
            severity: 'Low',
            issueType: 'redirected_url',
            field: 'officialWebsite',
            currentValue: c.officialWebsite,
            suggestedValue: res.finalUrl,
            reason: `Website redirects permanently to ${res.finalUrl}`,
            sourceUrls: [res.finalUrl],
          });
        }
      }
      if (c.contactEnquiryPage) {
        const res = await verifyUrlLive(c.contactEnquiryPage);
        if (!res.ok) {
          issues.push({
            entityType: 'company',
            entityId: c.id,
            entityName: c.name,
            severity: 'Medium',
            issueType: 'broken_link',
            field: 'contactEnquiryPage',
            currentValue: c.contactEnquiryPage,
            suggestedValue: '',
            reason: `Contact/Enquiry page check failed: ${res.issue}`,
            sourceUrls: [],
          });
        }
      }
      for (const emailField of ['publicGeneralEmail', 'publicCareersHrEmail'] as const) {
        const em = c[emailField];
        if (!em) continue;
        const mx = await verifyEmailDomainLive(em);
        const hunter = await queryHunterVerifyEmail(em);
        if (hunter) enrichersUsed.push('Hunter.io');
        if (!mx.syntaxValid || !mx.domainHasMx || (hunter && hunter.status === 'invalid')) {
          issues.push({
            entityType: 'company',
            entityId: c.id,
            entityName: c.name,
            severity: 'High',
            issueType: 'invalid_email',
            field: emailField,
            currentValue: em,
            suggestedValue: '',
            reason: hunter?.status === 'invalid' ? `Hunter.io marked email invalid (score ${hunter.score})` : mx.issue,
            sourceUrls: [],
          });
        }
      }
    }),
  );

  await Promise.all(
    targetContacts.map(async (cnt) => {
      if (cnt.email) {
        const mx = await verifyEmailDomainLive(cnt.email);
        const hunter = await queryHunterVerifyEmail(cnt.email);
        if (hunter) enrichersUsed.push('Hunter.io');
        if (!mx.syntaxValid || !mx.domainHasMx || (hunter && hunter.status === 'invalid')) {
          issues.push({
            entityType: 'contact',
            entityId: cnt.id,
            entityName: cnt.fullName,
            severity: 'High',
            issueType: 'invalid_email',
            field: 'email',
            currentValue: cnt.email,
            suggestedValue: '',
            reason: hunter?.status === 'invalid' ? `Hunter.io marked email invalid (score ${hunter.score})` : mx.issue,
            sourceUrls: [],
          });
        }
      }
    }),
  );

  // 2. Optional AI live web freshness & broken-link replacement search
  let providerUsed = 'Live HTTP + DNS MX Verifier';
  let modelUsed = 'built-in-verifier';
  let tokens = 0;
  let allSources: string[] = [];

  if (input.deepWebCheck && targetCompanies.length > 0) {
    const sample = targetCompanies.slice(0, 5).map((c) => ({
      id: c.id,
      name: c.name,
      country: c.country,
      officialWebsite: c.officialWebsite,
      publicGeneralEmail: c.publicGeneralEmail,
      servicesMarket: c.servicesMarket,
      linkedinCompanySearch: c.linkedinCompanySearch,
    }));

    const brokenSummary = issues
      .filter((i) => i.entityType === 'company')
      .map((i) => `${i.entityName} (${i.field}: ${i.currentValue} -> ${i.reason})`)
      .join('\n');

    const prompt = `Audit these CRM companies against live web search results. Identify changed websites, rebrands, updated public contact emails, or verified replacement URLs for any broken links below.
Companies:
${JSON.stringify(sample, null, 2)}

Known live link/email failures:
${brokenSummary || 'None'}

Return ONLY valid JSON:
{
  "updates": [
    {
      "entityId": "company id from input",
      "entityName": "Company Name",
      "severity": "High | Medium | Low",
      "issueType": "outdated_info | broken_link | missing_info",
      "field": "officialWebsite | contactEnquiryPage | publicGeneralEmail | publicCareersHrEmail | servicesMarket | linkedinCompanySearch | cityBase | country",
      "currentValue": "old value",
      "suggestedValue": "verified new value",
      "reason": "Brief factual explanation of verified change",
      "sourceUrls": ["https://..."]
    }
  ]
}`;

    try {
      const raw = await runUniversalAi({
        systemPrompt: `You are a CRM data hygiene specialist. Only propose updates backed by real live web sources.\n${ANTI_FABRICATION_RULE}`,
        userPrompt: prompt,
        preferredProvider: input.provider,
        useWebSearch: true,
        webSearchQuery: sample.map((s) => `${s.name} official website`).join(' OR '),
      });
      providerUsed = `${raw.provider} + Live Verifier`;
      modelUsed = raw.model;
      tokens = raw.estimatedTokens;
      allSources = raw.sourceUrls;

      const parsed = extractJsonBlock(raw.text) as { updates?: Array<Omit<DataAuditIssue, 'entityType'>> };
      for (const u of parsed?.updates || []) {
        if (!u?.entityId || !u?.field || !u?.suggestedValue) continue;
        // If there's already a broken_link/invalid_email issue for same entity+field, attach the verified suggestedValue
        const existingIdx = issues.findIndex(
          (i) => i.entityType === 'company' && i.entityId === u.entityId && i.field === u.field,
        );
        if (existingIdx >= 0 && !issues[existingIdx].suggestedValue) {
          issues[existingIdx].suggestedValue = u.suggestedValue;
          issues[existingIdx].sourceUrls = dedupeUrls([...(u.sourceUrls || []), ...raw.sourceUrls.slice(0, 2)]);
          issues[existingIdx].reason = `${issues[existingIdx].reason}. Verified replacement: ${u.reason}`;
        } else {
          issues.push({
            entityType: 'company',
            entityId: u.entityId,
            entityName: u.entityName || '',
            severity: u.severity === 'High' || u.severity === 'Low' ? u.severity : 'Medium',
            issueType: u.issueType || 'outdated_info',
            field: u.field,
            currentValue: u.currentValue || '',
            suggestedValue: u.suggestedValue,
            reason: u.reason || 'Verified update from live web research',
            sourceUrls: dedupeUrls([...(u.sourceUrls || []), ...raw.sourceUrls.slice(0, 2)]),
          });
        }
      }
    } catch {
      // Keep live HTTP & DNS findings even if AI web check fails
    }
  }

  return {
    issues,
    checkedCompanies: targetCompanies.length,
    checkedContacts: targetContacts.length,
    lastVerifiedDate: today,
    meta: {
      provider: providerUsed,
      model: modelUsed,
      latencyMs: Date.now() - started,
      estimatedTokens: tokens,
      sourceUrls: dedupeUrls(allSources),
      enrichersUsed: Array.from(new Set(enrichersUsed)),
    },
  };
}

// ==================== 6. AI OUTREACH ASSISTANT ====================

export async function generateOutreach(input: {
  company: Record<string, string>;
  contact?: Record<string, string> | null;
  recentHistory?: Array<{ dateTime: string; interactionType: string; subject: string; messageSummary: string; outcome: string }>;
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
  const started = Date.now();
  const c = input.company;
  const cnt = input.contact;
  const historyText = (input.recentHistory || [])
    .slice(0, 6)
    .map((h) => `- [${h.dateTime}] ${h.interactionType}: ${h.subject || '(no subject)'} — ${h.messageSummary} (Outcome: ${h.outcome})`)
    .join('\n');

  const prompt = `Draft a highly personalized, concise, human-sounding ${input.channel} for ${input.studioName || "IGS (It's a Game Studio)"} sent by ${input.senderName || 'IGS Business Development'}.

Target Company:
- Name: ${c.name}
- Category: ${c.businessCategory || ''}
- Location: ${[c.cityBase, c.country].filter(Boolean).join(', ')}
- Services & Market: ${c.servicesMarket || ''}
- Tech Stack: ${c.technologySkills || ''}
- Hiring/Project Signals: ${c.hiringEvidenceRole || ''}
- Internal Notes: ${c.notes || ''}

Recipient Contact:
- Name: ${cnt?.fullName || c.publicFounderLeader || 'Team'}
- Designation: ${cnt?.designation || c.publicRole || ''}

Previous Communication History:
${historyText || 'No prior outreach logged yet (first touchpoint).'}

Requested Format: ${input.channel}
Tone: ${input.tone || 'Warm, executive, peer-to-peer, non-spammy'}
Goal: ${input.goal || 'Explore Unity/Unreal/XR co-development or interactive installation partnership'}

Return ONLY valid JSON:
{
  "subject": "Crisp subject line (or LinkedIn intro hook)",
  "message": "Complete ready-to-send message body with clean line breaks",
  "suggestedFollowUpAction": "Concrete next step for CRM",
  "suggestedFollowUpDays": 4,
  "talkingPoints": ["Key personalization point 1", "Key personalization point 2", "Key personalization point 3"]
}`;

  const raw = await runUniversalAi({
    systemPrompt: `You are a senior B2B partnerships writer for IGS (It's a Game Studio). Write authentic, specific, zero-fluff business outreach referencing real company facts and prior conversation history. Return ONLY valid JSON.`,
    userPrompt: prompt,
    preferredProvider: input.provider,
    useWebSearch: false,
  });

  const parsed = extractJsonBlock(raw.text) as {
    subject?: string;
    message?: string;
    suggestedFollowUpAction?: string;
    suggestedFollowUpDays?: number;
    talkingPoints?: string[];
  };

  return {
    subject: parsed?.subject || `Partnership note for ${c.name}`,
    message: parsed?.message || raw.text,
    suggestedFollowUpAction: parsed?.suggestedFollowUpAction || 'Follow up if no reply in 4 days',
    suggestedFollowUpDays: Math.min(30, Math.max(1, Number(parsed?.suggestedFollowUpDays) || 4)),
    talkingPoints: Array.isArray(parsed?.talkingPoints) ? parsed.talkingPoints.slice(0, 5) : [],
    meta: {
      provider: raw.provider,
      model: raw.model,
      latencyMs: Date.now() - started,
      estimatedTokens: raw.estimatedTokens,
      sourceUrls: [],
      enrichersUsed: [],
    },
  };
}

// ==================== 7. AI JOB DISCOVERY ====================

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

export async function discoverJobs(input: {
  keywords: string;
  skills?: string;
  location?: string;
  indiaRemoteOnly?: boolean;
  count?: number;
  existingJobs?: Array<{ companyName: string; jobTitle: string; jobListingUrl: string }>;
  provider?: AiProviderId;
}): Promise<{ jobs: DiscoveredJob[]; meta: AiRunMeta }> {
  const started = Date.now();
  const limitCount = Math.min(Math.max(Number(input.count) || 8, 1), 12);
  const kw = input.keywords || 'Unity, Unreal Engine, Game Development, 3D, AR/VR, XR';
  const searchQuery = `${kw} ${input.skills || ''} ${input.indiaRemoteOnly ? 'remote India worldwide' : input.location || 'remote'} jobs hiring`;

  const prompt = `Search the live internet for ${limitCount} REAL, CURRENTLY OPEN job opportunities matching:
- Keywords / Domain: ${kw}
- Skills: ${input.skills || 'Unity, C#, Unreal Engine, C++, 3D, AR/VR, XR'}
- Location / Region: ${input.location || 'Global Remote / India'}
- Remote from India priority: ${input.indiaRemoteOnly ? 'YES — focus on India-based or Worldwide Remote roles eligible from India' : 'Include both global remote and relevant regional roles'}

Return ONLY valid JSON:
{
  "jobs": [
    {
      "jobTitle": "Exact Job Title",
      "companyName": "Real Hiring Company Name",
      "region": "South Asia | Europe | North America | Middle East | Global",
      "country": "Country",
      "cityBase": "City or Remote",
      "workMode": "Remote | Hybrid | On-site",
      "jobType": "Full-time | Contract | Freelance",
      "employmentType": "Permanent | Contract",
      "requiredSkills": "Comma-separated skills",
      "experienceRequired": "e.g. 3+ years",
      "salaryRange": "Listed salary range or empty string",
      "remoteFromIndiaStatus": "Yes — Worldwide Remote | India-based | Unclear",
      "indiaEligibility": "Confirmed Eligible | India-based | Needs Verification | Restricted",
      "officialWebsite": "https://...",
      "jobListingUrl": "https://... direct job posting or careers page URL",
      "sourceVerificationUrl": "https://... source URL",
      "publicCareersHrEmail": "verified careers email or empty string",
      "hiringEvidenceRole": "Brief summary of listing evidence",
      "igsPriority": "High | Medium | Low",
      "notes": "Key role details",
      "sourceUrls": ["https://..."]
    }
  ]
}`;

  const raw = await runUniversalAi({
    systemPrompt: `You are a specialist technical job scout for Unity, Unreal Engine, Game Development, 3D, AR/VR, and XR roles.\n${ANTI_FABRICATION_RULE}`,
    userPrompt: prompt,
    preferredProvider: input.provider,
    useWebSearch: true,
    webSearchQuery: searchQuery,
  });

  const parsed = extractJsonBlock(raw.text) as { jobs?: Array<Partial<DiscoveredJob>> };
  const rawJobs = Array.isArray(parsed?.jobs) ? parsed.jobs : [];
  const existing = input.existingJobs || [];

  // Run duplicate detection + live SSRF-safe URL expiry verification in parallel
  const checkedJobs = await Promise.all(
    rawJobs
      .filter((j) => j && j.companyName && (j.jobTitle || j.hiringEvidenceRole))
      .map(async (j) => {
        const companyLower = (j.companyName || '').trim().toLowerCase();
        const titleLower = (j.jobTitle || '').trim().toLowerCase();
        const listingUrl = normalizePublicUrl(j.jobListingUrl || '') || '';
        const sourceUrl = normalizePublicUrl(j.sourceVerificationUrl || '') || listingUrl || raw.sourceUrls[0] || '';

        const dupMatch = existing.find((e) => {
          const sameUrl = listingUrl && e.jobListingUrl && e.jobListingUrl.trim().toLowerCase() === listingUrl.toLowerCase();
          const samePair =
            e.companyName.trim().toLowerCase() === companyLower &&
            e.jobTitle.trim().toLowerCase() === titleLower;
          return Boolean(sameUrl || samePair);
        });

        let expiryStatus: 'Active' | 'Expired' | 'Unverified' = 'Unverified';
        let linkCheckNote = 'No direct listing URL provided';
        if (listingUrl) {
          const live = await verifyUrlLive(listingUrl);
          if (live.ok) {
            expiryStatus = 'Active';
            linkCheckNote = `Verified live (HTTP ${live.status})`;
          } else if (live.expiredHint) {
            expiryStatus = 'Expired';
            linkCheckNote = `Listing appears expired (${live.issue})`;
          } else {
            expiryStatus = 'Unverified';
            linkCheckNote = live.issue || 'Could not confirm directly';
          }
        }

        return {
          jobTitle: (j.jobTitle || j.hiringEvidenceRole || 'Game/XR Role').trim(),
          companyName: (j.companyName || '').trim(),
          region: j.region || '',
          country: j.country || '',
          cityBase: j.cityBase || '',
          workMode: j.workMode || 'Remote',
          jobType: j.jobType || 'Full-time',
          employmentType: j.employmentType || 'Permanent',
          requiredSkills: j.requiredSkills || '',
          experienceRequired: j.experienceRequired || '',
          salaryRange: j.salaryRange || '',
          remoteFromIndiaStatus: j.remoteFromIndiaStatus || '',
          indiaEligibility: j.indiaEligibility || 'Needs Verification',
          officialWebsite: normalizePublicUrl(j.officialWebsite || '') || '',
          jobListingUrl: listingUrl,
          sourceVerificationUrl: sourceUrl,
          publicCareersHrEmail: (j.publicCareersHrEmail || '').trim(),
          hiringEvidenceRole: j.hiringEvidenceRole || j.jobTitle || '',
          igsPriority: (j.igsPriority === 'High' || j.igsPriority === 'Low' ? j.igsPriority : 'Medium') as 'High' | 'Medium' | 'Low',
          notes: j.notes || '',
          sourceUrls: dedupeUrls([listingUrl, sourceUrl, ...(j.sourceUrls || []), ...raw.sourceUrls.slice(0, 2)]),
          isDuplicate: Boolean(dupMatch),
          duplicateReason: dupMatch ? `Matches existing CRM role "${dupMatch.jobTitle}" at ${dupMatch.companyName}` : '',
          expiryStatus,
          linkCheckNote,
        };
      }),
  );

  return {
    jobs: checkedJobs,
    meta: {
      provider: raw.provider,
      model: raw.model,
      latencyMs: Date.now() - started,
      estimatedTokens: raw.estimatedTokens,
      sourceUrls: dedupeUrls([...raw.sourceUrls, ...checkedJobs.flatMap((j) => j.sourceUrls)]),
      enrichersUsed: [],
    },
  };
}

// ==================== 8. AI WORKFLOW AUTOMATION RUNNER ====================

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

export async function runWorkflowAutomation(input: {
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
  const started = Date.now();
  const wf = input.workflowType;
  const ctx = input.workspaceContext;
  const today = new Date().toISOString().slice(0, 10);

  if (wf === 'company_research') {
    const candidates = ctx.companies
      .filter((c) => !c.servicesMarket || !c.officialWebsite || !c.publicGeneralEmail || c.contactDataQuality === 'Needs Verification')
      .slice(0, 2);
    const targets = candidates.length > 0 ? candidates : ctx.companies.slice(0, 1);

    if (targets.length === 0) {
      return {
        summary: 'No companies in CRM to research yet.',
        proposedApprovals: [],
        autoTasks: [],
        meta: { provider: 'Workflow Engine', model: 'none', latencyMs: Date.now() - started, estimatedTokens: 0, sourceUrls: [], enrichersUsed: [] },
      };
    }

    const approvals: AutomationExecutionResult['proposedApprovals'] = [];
    let lastMeta: AiRunMeta = { provider: 'AI Engine', model: '', latencyMs: 0, estimatedTokens: 0, sourceUrls: [], enrichersUsed: [] };
    for (const cmp of targets) {
      const res = await researchCompany({ company: cmp, provider: input.provider });
      lastMeta = res.meta;
      const diffNew: Record<string, string> = {};
      const diffOld: Record<string, string> = {};
      for (const [k, v] of Object.entries(res.populatedFields)) {
        if (v && v !== (cmp[k] || '')) {
          diffNew[k] = v;
          diffOld[k] = cmp[k] || '';
        }
      }
      if (Object.keys(diffNew).length > 0) {
        diffNew.lastVerifiedDate = res.lastVerifiedDate;
        approvals.push({
          entityType: 'company',
          actionType: 'update_company',
          targetEntityId: cmp.id,
          targetEntityName: cmp.name,
          summary: res.summary,
          proposedChanges: diffNew,
          previousValues: diffOld,
          sourceUrls: res.sourceUrls,
          confidence: res.confidence,
        });
      }
    }

    return {
      summary: `Researched ${targets.length} compan${targets.length === 1 ? 'y' : 'ies'} and generated ${approvals.length} verified update proposal(s).`,
      proposedApprovals: approvals,
      autoTasks: [],
      meta: { ...lastMeta, latencyMs: Date.now() - started },
    };
  }

  if (wf === 'data_verification') {
    const audit = await verifyRecordsData({
      companies: ctx.companies.slice(0, 8),
      contacts: ctx.contacts.slice(0, 10),
      deepWebCheck: true,
      provider: input.provider,
    });
    const approvals = audit.issues
      .filter((i) => i.suggestedValue)
      .slice(0, 8)
      .map((i) => ({
        entityType: i.entityType,
        actionType: i.entityType === 'company' ? 'update_company' : 'update_contact',
        targetEntityId: i.entityId,
        targetEntityName: i.entityName,
        summary: i.reason,
        proposedChanges: { [i.field]: i.suggestedValue, lastVerifiedDate: today },
        previousValues: { [i.field]: i.currentValue },
        sourceUrls: i.sourceUrls,
        confidence: (i.severity === 'High' ? 'High' : 'Medium') as 'High' | 'Medium' | 'Low',
      }));

    return {
      summary: `Audited ${audit.checkedCompanies} companies & ${audit.checkedContacts} contacts. Found ${audit.issues.length} issue(s) and queued ${approvals.length} verified fix(es).`,
      proposedApprovals: approvals,
      autoTasks: [],
      meta: audit.meta,
    };
  }

  if (wf === 'job_discovery') {
    const res = await discoverJobs({
      keywords: input.config.keywords || 'Unity, Unreal Engine, AR/VR, Game Development',
      location: input.config.location || 'Remote / India',
      indiaRemoteOnly: input.config.indiaRemoteOnly === 'true',
      count: Number(input.config.maxItems) || 5,
      existingJobs: ctx.jobs.map((j) => ({
        companyName: j.companyName || '',
        jobTitle: j.jobTitle || '',
        jobListingUrl: j.jobListingUrl || '',
      })),
      provider: input.provider,
    });

    const freshJobs = res.jobs.filter((j) => !j.isDuplicate && j.expiryStatus !== 'Expired');
    const approvals = freshJobs.slice(0, 5).map((j) => ({
      entityType: 'job' as const,
      actionType: 'create_job',
      targetEntityId: '',
      targetEntityName: `${j.jobTitle} @ ${j.companyName}`,
      summary: `${j.workMode} · ${j.indiaEligibility} · ${j.requiredSkills}`.slice(0, 480),
      proposedChanges: {
        companyName: j.companyName,
        jobTitle: j.jobTitle,
        region: j.region,
        country: j.country,
        cityBase: j.cityBase,
        workMode: j.workMode,
        requiredSkills: j.requiredSkills,
        salaryRange: j.salaryRange,
        remoteFromIndiaStatus: j.remoteFromIndiaStatus,
        indiaEligibility: j.indiaEligibility,
        jobListingUrl: j.jobListingUrl,
        sourceVerificationUrl: j.sourceVerificationUrl,
        officialWebsite: j.officialWebsite,
        publicCareersHrEmail: j.publicCareersHrEmail,
        igsPriority: j.igsPriority,
        expiryStatus: j.expiryStatus,
        lastVerifiedDate: today,
        notes: j.notes,
      },
      previousValues: {},
      sourceUrls: j.sourceUrls,
      confidence: (j.expiryStatus === 'Active' ? 'High' : 'Medium') as 'High' | 'Medium' | 'Low',
    }));

    return {
      summary: `Discovered ${res.jobs.length} role(s) (${freshJobs.length} fresh non-duplicate) and prepared ${approvals.length} job addition(s).`,
      proposedApprovals: approvals,
      autoTasks: [],
      meta: res.meta,
    };
  }

  if (wf === 'followup_reminders' || wf === 'task_creation') {
    const staleCompanies = ctx.companies.filter(
      (c) =>
        (c.nextFollowUpDate && c.nextFollowUpDate <= today) ||
        (c.igsPriority === 'High' && (c.outreachStatus === 'Not Contacted' || c.outreachStatus === 'Email Sent')),
    ).slice(0, 6);

    const prompt = `Review these CRM companies and open tasks, and generate up to 4 high-impact, concrete follow-up tasks for today (${today}).
Companies needing attention:
${JSON.stringify(staleCompanies.map((c) => ({ id: c.id, name: c.name, stage: c.pipelineStage, outreach: c.outreachStatus, nextAction: c.nextAction, nextFollowUpDate: c.nextFollowUpDate, priority: c.igsPriority })), null, 2)}

Existing open tasks (avoid duplicating):
${JSON.stringify(ctx.tasks.slice(0, 15).map((t) => ({ title: t.title, companyName: t.companyName, status: t.status })), null, 2)}

Return ONLY valid JSON:
{
  "summary": "Brief summary of follow-ups identified",
  "tasks": [
    {
      "title": "Actionable task title",
      "companyId": "matching company id or empty",
      "companyName": "matching company name",
      "priority": "High | Medium | Low",
      "dueDate": "${today}",
      "description": "Specific next step context"
    }
  ]
}`;

    const raw = await runUniversalAi({
      systemPrompt: 'You are a CRM operations coordinator for IGS. Generate concise, practical follow-up tasks without duplicating existing tasks. Return ONLY valid JSON.',
      userPrompt: prompt,
      preferredProvider: input.provider,
      useWebSearch: false,
    });

    const parsed = extractJsonBlock(raw.text) as {
      summary?: string;
      tasks?: AutomationExecutionResult['autoTasks'];
    };

    const tasks = Array.isArray(parsed?.tasks) ? parsed.tasks.slice(0, 5) : [];
    const approvals = input.requireApproval
      ? tasks.map((t) => ({
          entityType: 'task' as const,
          actionType: 'create_task',
          targetEntityId: t.companyId || '',
          targetEntityName: t.title,
          summary: `Auto follow-up for ${t.companyName || 'Workspace'} due ${t.dueDate}`,
          proposedChanges: {
            title: t.title,
            companyId: t.companyId || '',
            companyName: t.companyName || '',
            priority: t.priority || 'Medium',
            dueDate: t.dueDate || today,
            description: t.description || '',
          },
          previousValues: {},
          sourceUrls: [],
          confidence: 'High' as const,
        }))
      : [];

    return {
      summary: parsed?.summary || `Generated ${tasks.length} smart follow-up reminder task(s).`,
      proposedApprovals: approvals,
      autoTasks: input.requireApproval ? [] : tasks,
      meta: {
        provider: raw.provider,
        model: raw.model,
        latencyMs: Date.now() - started,
        estimatedTokens: raw.estimatedTokens,
        sourceUrls: [],
        enrichersUsed: [],
      },
    };
  }

  // Default: daily_report
  const stageCounts: Record<string, number> = {};
  for (const c of ctx.companies) {
    const st = c.pipelineStage || 'New Lead';
    stageCounts[st] = (stageCounts[st] || 0) + 1;
  }
  const overdueTasks = ctx.tasks.filter((t) => t.status !== 'Completed' && t.dueDate && t.dueDate < today);
  const prompt = `Generate a crisp Daily Executive Business Operations Report for IGS (It's a Game Studio) for ${today}.
Live CRM Metrics:
- Total Companies: ${ctx.companies.length}
- Pipeline Breakdown: ${JSON.stringify(stageCounts)}
- Total Contacts: ${ctx.contacts.length}
- Total Outreach Interactions: ${ctx.outreachCount}
- Active Job Opportunities: ${ctx.jobs.length}
- Open Tasks: ${ctx.tasks.filter((t) => t.status !== 'Completed').length} (${overdueTasks.length} overdue)
- Top High-Priority Companies: ${ctx.companies.filter((c) => c.igsPriority === 'High').slice(0, 6).map((c) => `${c.name} (${c.pipelineStage}, ${c.outreachStatus})`).join('; ')}

Return ONLY valid JSON:
{
  "summary": "2-sentence headline briefing",
  "reportMarkdown": "Structured plain-text/bullet daily report covering Pipeline Health, Priority Follow-ups, Job Radar, and Recommended Actions Today"
}`;

  const raw = await runUniversalAi({
    systemPrompt: 'You are the Business Development Chief of Staff for IGS CRM. Return concise, data-backed operational briefings. Return ONLY valid JSON.',
    userPrompt: prompt,
    preferredProvider: input.provider,
    useWebSearch: false,
  });

  const parsed = extractJsonBlock(raw.text) as { summary?: string; reportMarkdown?: string };

  return {
    summary: parsed?.summary || 'Daily IGS business operations report generated.',
    reportMarkdown: parsed?.reportMarkdown || raw.text,
    proposedApprovals: [],
    autoTasks: [],
    meta: {
      provider: raw.provider,
      model: raw.model,
      latencyMs: Date.now() - started,
      estimatedTokens: raw.estimatedTokens,
      sourceUrls: [],
      enrichersUsed: [],
    },
  };
}

// ==================== 9. AI CRM ASSISTANT ====================

export interface AssistantActionProposal {
  actionType: 'create_task' | 'update_company' | 'create_company' | 'create_contact' | 'create_job' | 'navigate';
  label: string;
  targetEntityId?: string;
  targetEntityName: string;
  payload: Record<string, string>;
  requiresApproval: boolean;
  sourceUrls?: string[];
}

export async function runCrmAssistant(input: {
  message: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  workspaceSummary: {
    studioName: string;
    userRole: string;
    counts: { companies: number; contacts: number; outreach: number; jobs: number; tasks: number; pendingApprovals: number };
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
  const started = Date.now();
  const ws = input.workspaceSummary;
  const shouldSearchWeb =
    Boolean(input.useWebSearch) ||
    /\b(find|discover|search|web|internet|similar|research|jobs|vacancies|hiring|contacts at|website|linkedin)\b/i.test(input.message);

  const historyStr = (input.history || [])
    .slice(-8)
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
    .join('\n');

  const prompt = `User command / question: "${input.message}"

Signed-in User Role: ${ws.userRole} (Admins and Managers can execute CRM actions; Viewers are read-only).
Current Workspace (${ws.studioName}) Live Snapshot:
- Counts: ${JSON.stringify(ws.counts)}
- Companies (up to 40): ${JSON.stringify(ws.companies.slice(0, 40))}
- Contacts (up to 30): ${JSON.stringify(ws.contacts.slice(0, 30))}
- Job Opportunities (up to 25): ${JSON.stringify(ws.jobs.slice(0, 25))}
- Open Tasks (up to 25): ${JSON.stringify(ws.tasks.slice(0, 25))}

Recent conversation:
${historyStr || '(New session)'}

Instructions:
1. Answer directly using the live CRM data above AND live web search results (if researching new companies, contacts, or jobs).
2. Never fabricate emails, websites, or people. Cite real https:// URLs when using web search.
3. If the user asks to perform CRM actions (create a task, add a discovered company/contact/job, update a company's stage/priority/notes, or navigate to a module), populate "proposedActions" with clean, structured executable actions so the user can approve/execute them in one click!
   - Valid actionType values: "create_task", "update_company", "create_company", "create_contact", "create_job", "navigate"
   - For "navigate", payload.tab can be: "overview" | "companies" | "contacts" | "outreach" | "jobs" | "tasks" | "analytics" | "ai-hub" | "import-export" | "settings"
   - Set "requiresApproval": true for company/contact/job updates or additions, false for navigation.

Return ONLY valid JSON:
{
  "reply": "Clear, structured response addressing the user's request",
  "sourceUrls": ["https://..."],
  "proposedActions": [
    {
      "actionType": "create_task",
      "label": "Short button label e.g. Create follow-up task for Kinetic Spatial",
      "targetEntityId": "existing id if updating, else empty string",
      "targetEntityName": "Company or item name",
      "payload": { "title": "...", "companyName": "...", "dueDate": "YYYY-MM-DD", "priority": "High" },
      "requiresApproval": false,
      "sourceUrls": []
    }
  ]
}`;

  const raw = await runUniversalAi({
    systemPrompt: `You are the integrated AI CRM Assistant inside IGS CRM (It's a Game Studio). You connect to the CRM database and shared web research engine to search companies, research contacts, find jobs, generate executive reports, draft outreach, and propose authorized CRM actions.\n${ANTI_FABRICATION_RULE}`,
    userPrompt: prompt,
    preferredProvider: input.provider,
    useWebSearch: shouldSearchWeb,
    webSearchQuery: shouldSearchWeb ? input.message : undefined,
  });

  let parsed: {
    reply?: string;
    sourceUrls?: string[];
    proposedActions?: AssistantActionProposal[];
  };
  try {
    parsed = extractJsonBlock(raw.text) as typeof parsed;
  } catch {
    parsed = { reply: raw.text, sourceUrls: [], proposedActions: [] };
  }

  const allSources = dedupeUrls([...(parsed?.sourceUrls || []), ...raw.sourceUrls]);
  const actions = Array.isArray(parsed?.proposedActions)
    ? parsed.proposedActions
        .filter((a) => a && a.actionType && a.label && a.payload)
        .slice(0, 6)
    : [];

  return {
    reply: parsed?.reply || raw.text || 'Done.',
    proposedActions: actions,
    sourceUrls: allSources,
    meta: {
      provider: raw.provider,
      model: raw.model,
      latencyMs: Date.now() - started,
      estimatedTokens: raw.estimatedTokens,
      sourceUrls: allSources,
      enrichersUsed: [],
    },
  };
}
