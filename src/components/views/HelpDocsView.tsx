import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  Cpu,
  ExternalLink,
  Globe,
  HelpCircle,
  Laptop,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  Shield,
  Sliders,
  Sparkles,
  Terminal,
  Wrench,
} from 'lucide-react';
import type { AiEngineStatus, AiProviderId, NavTab } from '../../types/crm';
import { apiTestAiProvider } from '../../lib/aiClient';
import { StatusTag, StickyHeading } from '../ui/NotebookPrimitives';

type HelpSectionId = 'ai-dashboard' | 'local-ai' | 'cloud-apis' | 'crm-guide' | 'faq';

interface ProviderDocMeta {
  id: Exclude<AiProviderId, 'auto'>;
  group: 'cloud' | 'local';
  tagline: string;
  keyConsoleUrl: string;
  keyConsoleLabel: string;
  docsUrl: string;
  docsLabel: string;
  presets: string[];
  allowModelOverride: boolean;
  secretsTemplate: (modelName: string) => string;
  setupSteps: string[];
}

const PROVIDER_DOCS: Record<Exclude<AiProviderId, 'auto'>, ProviderDocMeta> = {
  gemini: {
    id: 'gemini',
    group: 'cloud',
    tagline: 'Built-in Google Gemini with native live Google Search grounding. Ready out of the box in AI Studio.',
    keyConsoleUrl: 'https://aistudio.google.com/apikey',
    keyConsoleLabel: 'Google AI Studio Keys',
    docsUrl: 'https://ai.google.dev/gemini-api/docs',
    docsLabel: 'Gemini API Docs',
    presets: ['gemini-4-hydrogen'],
    allowModelOverride: false,
    secretsTemplate: () => `# Built-in Google Gemini (auto-injected in AI Studio)\nGEMINI_API_KEY="YOUR_GEMINI_API_KEY"`,
    setupSteps: [
      'Already active automatically inside Google AI Studio.',
      'For self-hosting, generate a key at Google AI Studio and add GEMINI_API_KEY to .env.',
      'Powers live web grounding automatically even when you run Local AI or Claude.',
    ],
  },
  openai: {
    id: 'openai',
    group: 'cloud',
    tagline: 'OpenAI ChatGPT & GPT-4o models with native web_search_preview support for live discovery.',
    keyConsoleUrl: 'https://platform.openai.com/api-keys',
    keyConsoleLabel: 'OpenAI API Keys',
    docsUrl: 'https://platform.openai.com/docs/models',
    docsLabel: 'OpenAI Models Docs',
    presets: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'o3-mini'],
    allowModelOverride: true,
    secretsTemplate: (m) =>
      `# OpenAI / ChatGPT\nOPENAI_API_KEY="sk-YOUR_OPENAI_KEY"\nOPENAI_MODEL="${m || 'gpt-4o-mini'}"`,
    setupSteps: [
      'Create a secret key in OpenAI Platform -> API Keys.',
      'Open Settings -> Secrets (or .env) and add OPENAI_API_KEY and optional OPENAI_MODEL.',
      'Reload the app, click Test Connection below, then choose OpenAI / ChatGPT as your engine.',
    ],
  },
  anthropic: {
    id: 'anthropic',
    group: 'cloud',
    tagline: 'Anthropic Claude models for nuanced outreach writing, research synthesis, and executive briefings.',
    keyConsoleUrl: 'https://console.anthropic.com/settings/keys',
    keyConsoleLabel: 'Anthropic Console Keys',
    docsUrl: 'https://docs.anthropic.com/en/docs/about-claude/models/overview',
    docsLabel: 'Claude Models Docs',
    presets: ['claude-sonnet-4-20250514', 'claude-3-7-sonnet-latest', 'claude-3-5-haiku-latest'],
    allowModelOverride: true,
    secretsTemplate: (m) =>
      `# Anthropic Claude\nANTHROPIC_API_KEY="sk-ant-YOUR_ANTHROPIC_KEY"\nANTHROPIC_MODEL="${m || 'claude-sonnet-4-20250514'}"`,
    setupSteps: [
      'Create an API key in the Anthropic Console.',
      'Add ANTHROPIC_API_KEY and optional ANTHROPIC_MODEL to Settings -> Secrets (or .env).',
      'Hybrid Web Grounding automatically supplies verified live URLs to Claude during web research.',
    ],
  },
  local: {
    id: 'local',
    group: 'local',
    tagline: 'Run private open-weight models on your own GPU/CPU via Ollama, LM Studio, vLLM, or LocalAI.',
    keyConsoleUrl: 'https://ollama.com/download',
    keyConsoleLabel: 'Download Ollama',
    docsUrl: 'https://lmstudio.ai/docs',
    docsLabel: 'LM Studio Docs',
    presets: ['llama3.1', 'qwen2.5:14b', 'mistral', 'deepseek-r1:8b', 'gemma3:12b'],
    allowModelOverride: true,
    secretsTemplate: (m) =>
      `# Local AI (Ollama / LM Studio / vLLM)\n# Local self-hosted CRM: http://127.0.0.1:11434/v1 (Ollama) or http://127.0.0.1:1234/v1 (LM Studio)\n# Cloud AI Studio URL: https://<your-cloudflare-or-ngrok-tunnel>/v1\nLOCAL_AI_BASE_URL="http://127.0.0.1:11434/v1"\nLOCAL_AI_MODEL="${m || 'llama3.1'}"\nLOCAL_AI_API_KEY=""`,
    setupSteps: [
      'Start Ollama (`ollama serve`) or enable Local Server in LM Studio.',
      'Pull an instruction-following model such as `ollama pull llama3.1` or `qwen2.5:14b`.',
      'Set LOCAL_AI_BASE_URL and LOCAL_AI_MODEL in Secrets (use a Cloudflare/ngrok tunnel URL if accessing from the cloud app).',
    ],
  },
  custom: {
    id: 'custom',
    group: 'local',
    tagline: 'Connect any OpenAI-compatible gateway: OpenRouter, Groq, DeepSeek, Perplexity, Mistral, Together, or xAI.',
    keyConsoleUrl: 'https://openrouter.ai/keys',
    keyConsoleLabel: 'OpenRouter Keys',
    docsUrl: 'https://openrouter.ai/docs/quickstart',
    docsLabel: 'OpenAI-Compatible Docs',
    presets: [
      'deepseek/deepseek-chat',
      'llama-3.3-70b-versatile',
      'sonar-pro',
      'mistral-large-latest',
      'grok-2-latest',
    ],
    allowModelOverride: true,
    secretsTemplate: (m) =>
      `# Custom OpenAI-Compatible Provider (OpenRouter / Groq / DeepSeek / Perplexity / Mistral)\nCUSTOM_AI_NAME="OpenRouter"\nCUSTOM_AI_BASE_URL="https://openrouter.ai/api/v1"\nCUSTOM_AI_API_KEY="YOUR_PROVIDER_KEY"\nCUSTOM_AI_MODEL="${m || 'deepseek/deepseek-chat'}"`,
    setupSteps: [
      'Pick any OpenAI-compatible provider (OpenRouter, Groq, DeepSeek, Perplexity, Mistral, Together, xAI).',
      'Set CUSTOM_AI_BASE_URL, CUSTOM_AI_API_KEY, CUSTOM_AI_MODEL, and optional CUSTOM_AI_NAME in Secrets.',
      'Reload and run Test Connection to confirm your custom gateway responds.',
    ],
  },
};

const CUSTOM_GATEWAYS = [
  {
    name: 'OpenRouter (100+ Models)',
    baseUrl: 'https://openrouter.ai/api/v1',
    sampleModel: 'deepseek/deepseek-chat',
    keyUrl: 'https://openrouter.ai/keys',
    docsUrl: 'https://openrouter.ai/models',
    notes: 'Single API key to switch between Claude, GPT-4o, Llama, DeepSeek, Qwen, and Gemini.',
  },
  {
    name: 'Groq (Ultra-Fast Inference)',
    baseUrl: 'https://api.groq.com/openai/v1',
    sampleModel: 'llama-3.3-70b-versatile',
    keyUrl: 'https://console.groq.com/keys',
    docsUrl: 'https://console.groq.com/docs/models',
    notes: 'Sub-second responses for outreach drafting, summaries, and chat.',
  },
  {
    name: 'DeepSeek API',
    baseUrl: 'https://api.deepseek.com/v1',
    sampleModel: 'deepseek-chat',
    keyUrl: 'https://platform.deepseek.com/api_keys',
    docsUrl: 'https://api-docs.deepseek.com/',
    notes: 'Cost-effective reasoning and structured JSON extraction.',
  },
  {
    name: 'Perplexity Sonar (Live Search)',
    baseUrl: 'https://api.perplexity.ai',
    sampleModel: 'sonar-pro',
    keyUrl: 'https://www.perplexity.ai/settings/api',
    docsUrl: 'https://docs.perplexity.ai/',
    notes: 'Built-in web-cited search answers for studio & job research.',
  },
  {
    name: 'Mistral AI',
    baseUrl: 'https://api.mistral.ai/v1',
    sampleModel: 'mistral-large-latest',
    keyUrl: 'https://console.mistral.ai/api-keys/',
    docsUrl: 'https://docs.mistral.ai/',
    notes: 'European-hosted models with strong multilingual outreach quality.',
  },
  {
    name: 'Together AI',
    baseUrl: 'https://api.together.xyz/v1',
    sampleModel: 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
    keyUrl: 'https://api.together.xyz/settings/api-keys',
    docsUrl: 'https://docs.together.ai/',
    notes: 'Fast hosted open-source models (Llama, Qwen, DeepSeek).',
  },
];

const CRM_HANDBOOK_ITEMS: Array<{
  title: string;
  tab: NavTab;
  badge: string;
  summary: string;
  highlights: string[];
}> = [
  {
    title: 'Overview & Pipeline Analytics',
    tab: 'overview',
    badge: 'Executive Pulse',
    summary: 'Monitor your live business development funnel, overdue follow-ups, job applications, and team activity from one screen.',
    highlights: [
      'On a fresh workspace, use the Import Wizard to load your IGS workbook and populate companies, contacts, jobs, and tasks.',
      'Analytics tab visualizes pipeline distribution, outreach channel effectiveness, and remote job conversion rates.',
      'Press Cmd+K / Ctrl+K anywhere to jump instantly to any company, contact, job, task, or saved filter view.',
    ],
  },
  {
    title: 'Companies Directory & Profile Workspace',
    tab: 'companies',
    badge: 'Core CRM',
    summary: 'Central database for game studios, experiential tech agencies, publishers, and enterprise XR clients.',
    highlights: [
      'Switch between Detailed Table, Compact List, and Cards views; customize and reorder visible columns.',
      'Use Bulk Select to update pipeline stage, outreach status, priority, or tags across multiple studios at once.',
      'Open any Company Profile to access contextual AI buttons (Research & Contacts, Similar Studios, Verify Links, Draft Outreach) and inspect AI verification trails.',
    ],
  },
  {
    title: 'AI Operations Hub & Ask AI Assistant',
    tab: 'ai-hub',
    badge: '9 AI Modules',
    summary: 'Run live web discovery, lookalike studio ranking, missing-field research, contact discovery, link/email audits, outreach drafting, job discovery, and workflow automations.',
    highlights: [
      'Zero-fabrication rule: AI tools only save publicly verified websites, emails, LinkedIn URLs, and cited source links.',
      'Every discovery or audit action lets you either Apply Directly or Queue for Approval (for Admin/Manager review).',
      'Click "Ask AI" in the top bar from any page to ask natural-language questions or execute authorized CRM actions.',
    ],
  },
  {
    title: 'Outreach Pipeline & Interaction History',
    tab: 'outreach',
    badge: 'BD Execution',
    summary: 'Track every Email, LinkedIn touchpoint, Call, Meeting, and Proposal chronologically without overwriting earlier notes.',
    highlights: [
      'Logging an interaction automatically updates Last Contacted, Next Follow-up Date, and Outreach Stage on the company.',
      'Launch "AI Outreach Draft" to personalize emails or LinkedIn notes using prior CRM communication history.',
      'Customize your 16 default outreach stages anytime under Settings.',
    ],
  },
  {
    title: 'Remote-from-India Job Opportunities',
    tab: 'jobs',
    badge: 'Hiring Tracker',
    summary: 'Separates hiring leads from client prospects, tracking Unity, Unreal, 3D, and AR/VR roles with clear verification flags.',
    highlights: [
      'Distinguish Confirmed Active Vacancies from Unverified Hiring Leads with one click.',
      'AI Job Discovery tests every listing URL live to flag Expired posts and duplicate CRM records before you add them.',
      'Filter specifically for Remote-from-India eligibility, work mode, and interview stages.',
    ],
  },
  {
    title: 'Excel Import / Export & Batch Undo',
    tab: 'import-export',
    badge: 'Data Mobility',
    summary: 'Import multi-sheet Excel workbooks (.xlsx / .csv) with smart column mapping, duplicate handling, and one-click batch rollback.',
    highlights: [
      'Preserves extra custom spreadsheet columns inside each company record so no research data is lost.',
      'Imports your workbook "Read Me" sheet directly into Settings as permanent data-quality guidelines.',
      'Export filtered Companies, Contacts, Outreach Logs, or Jobs back to Excel at any time.',
    ],
  },
  {
    title: 'Shared Workspace Roles & Approvals',
    tab: 'settings',
    badge: 'Team RBAC',
    summary: 'Collaborate securely with Admin, Manager, and Viewer roles over the exact same shared Firestore workspace.',
    highlights: [
      'Admins manage workspace members, roles, settings, and all CRM/AI operations.',
      'Managers can edit CRM records, run all AI modules, configure automations, and approve/reject queued AI updates.',
      'Viewers can browse, search, and read reports without modifying workspace data.',
    ],
  },
];

const FAQ_ITEMS = [
  {
    q: 'Why is there no API key input box inside the web page?',
    a: 'Keeping API keys strictly in server environment variables (AI Studio Settings → Secrets or a server-side .env file) guarantees your keys are never exposed in browser network logs, localStorage, or frontend bundles. Every AI call is proxied securely through authenticated /api/ai/* server routes.',
  },
  {
    q: 'Why can’t the cloud AI Studio URL reach http://127.0.0.1:11434 on my computer?',
    a: '127.0.0.1 (localhost) always refers to the machine running the server. When the app runs in Google Cloud / AI Studio, that cloud container cannot see your laptop’s local port unless you expose it through a secure tunnel like Cloudflare Tunnel (cloudflared) or ngrok—or run the CRM locally on your own machine with npm run dev.',
  },
  {
    q: 'Can Local AI (Ollama / LM Studio) or Claude still search the live internet?',
    a: 'Yes! IGS CRM uses Hybrid Web Grounding: when you run live web research (Company Discovery, Similar Companies, Company Research, Contact Finder, Job Discovery) with a Local AI or Claude model selected, the backend automatically gathers verified live search facts and URLs via Gemini Google Search first (when configured), then hands that evidence to your chosen Local AI or Claude model to synthesize.',
  },
  {
    q: 'How do Model ID Overrides on the AI Config Dashboard work?',
    a: 'You can pick preset models (like gpt-4o, llama3.1, qwen2.5:14b, or deepseek/deepseek-chat) right from the dashboard and click "Test Connection" to verify them immediately. Your chosen default engine and model IDs are remembered for your browser session while your secret API keys stay safe on the server.',
  },
  {
    q: 'How do Apollo.io and Hunter.io integrate with AI Contact Finder and Data Updater?',
    a: 'When APOLLO_API_KEY or HUNTER_API_KEY is added to server Secrets, AI Contact Finder automatically enriches company domains with verified public decision-makers and emails, and AI Data Updater cross-checks email deliverability alongside live DNS MX and HTTP link verification.',
  },
];

export function HelpDocsView({
  aiStatus,
  activeProvider,
  onChangeProvider,
  modelOverrides,
  onUpdateModelOverride,
  onResetModelOverrides,
  onRefreshAiStatus,
  onNavigate,
}: {
  aiStatus: AiEngineStatus | null;
  activeProvider: AiProviderId;
  onChangeProvider: (p: AiProviderId) => void;
  modelOverrides: Partial<Record<Exclude<AiProviderId, 'auto'>, string>>;
  onUpdateModelOverride: (providerId: Exclude<AiProviderId, 'auto'>, model: string) => void;
  onResetModelOverrides: () => void;
  onRefreshAiStatus: () => Promise<void>;
  onNavigate: (tab: NavTab) => void;
}) {
  const [section, setSection] = useState<HelpSectionId>('ai-dashboard');
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Local editable drafts for model ID inputs
  const [draftModels, setDraftModels] = useState<Record<string, string>>({});

  // Live provider test states
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<
    Record<string, { ok: boolean; message: string; latencyMs?: number; model?: string }>
  >({});

  // Interactive .env snippet builder checkboxes
  const [builderSelection, setBuilderSelection] = useState<Record<string, boolean>>({
    gemini: true,
    openai: true,
    localOllama: true,
    localLmStudio: false,
    anthropic: false,
    custom: false,
    enrichers: false,
  });

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 2000);
    } catch {
      // clipboard blocked
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefreshAiStatus();
    } finally {
      setRefreshing(false);
    }
  };

  const handleTestProvider = async (providerId: Exclude<AiProviderId, 'auto'>) => {
    setTestingId(providerId);
    try {
      const override = draftModels[providerId] ?? modelOverrides[providerId];
      const res = await apiTestAiProvider({
        provider: providerId,
        modelOverride: override?.trim() || undefined,
      });
      setTestResults((prev) => ({
        ...prev,
        [providerId]: {
          ok: true,
          message: res.reply,
          latencyMs: res.latencyMs,
          model: res.model,
        },
      }));
    } catch (err: unknown) {
      setTestResults((prev) => ({
        ...prev,
        [providerId]: {
          ok: false,
          message: err instanceof Error ? err.message : 'Connection test failed.',
        },
      }));
    } finally {
      setTestingId(null);
    }
  };

  const providers = aiStatus?.providers || [];
  const configuredProvidersCount = providers.filter((p) => p.configured).length;
  const configuredEnrichersCount = (aiStatus?.enrichers || []).filter((e) => e.configured).length;

  const generatedEnvBlock = useMemo(() => {
    const blocks: string[] = [
      '# IGS CRM Server AI & Enricher Configuration',
      '# Paste into Google AI Studio -> Settings -> Secrets, or into local .env',
      '',
    ];
    if (builderSelection.gemini) {
      blocks.push('# 1. Google Gemini (Built-in Web Grounding)');
      blocks.push('GEMINI_API_KEY="YOUR_GEMINI_API_KEY"');
      blocks.push('');
    }
    if (builderSelection.openai) {
      blocks.push('# 2. OpenAI / ChatGPT');
      blocks.push('OPENAI_API_KEY="sk-YOUR_OPENAI_KEY"');
      blocks.push(`OPENAI_MODEL="${modelOverrides.openai || 'gpt-4o-mini'}"`);
      blocks.push('');
    }
    if (builderSelection.anthropic) {
      blocks.push('# 3. Anthropic Claude');
      blocks.push('ANTHROPIC_API_KEY="sk-ant-YOUR_ANTHROPIC_KEY"');
      blocks.push(`ANTHROPIC_MODEL="${modelOverrides.anthropic || 'claude-sonnet-4-20250514'}"`);
      blocks.push('');
    }
    if (builderSelection.localOllama) {
      blocks.push('# 4. Local AI — Ollama (use Cloudflare/ngrok https URL if hosted in cloud)');
      blocks.push('LOCAL_AI_BASE_URL="http://127.0.0.1:11434/v1"');
      blocks.push(`LOCAL_AI_MODEL="${modelOverrides.local || 'llama3.1'}"`);
      blocks.push('LOCAL_AI_API_KEY=""');
      blocks.push('');
    }
    if (builderSelection.localLmStudio) {
      blocks.push('# 4b. Local AI — LM Studio (use Cloudflare/ngrok https URL if hosted in cloud)');
      blocks.push('LOCAL_AI_BASE_URL="http://127.0.0.1:1234/v1"');
      blocks.push(`LOCAL_AI_MODEL="${modelOverrides.local || 'local-model'}"`);
      blocks.push('LOCAL_AI_API_KEY="lm-studio"');
      blocks.push('');
    }
    if (builderSelection.custom) {
      blocks.push('# 5. Custom OpenAI-Compatible API (OpenRouter / Groq / DeepSeek / Perplexity)');
      blocks.push('CUSTOM_AI_NAME="OpenRouter"');
      blocks.push('CUSTOM_AI_BASE_URL="https://openrouter.ai/api/v1"');
      blocks.push('CUSTOM_AI_API_KEY="YOUR_CUSTOM_API_KEY"');
      blocks.push(`CUSTOM_AI_MODEL="${modelOverrides.custom || 'deepseek/deepseek-chat'}"`);
      blocks.push('');
    }
    if (builderSelection.enrichers) {
      blocks.push('# 6. Optional B2B Enrichers');
      blocks.push('APOLLO_API_KEY="YOUR_APOLLO_KEY"');
      blocks.push('HUNTER_API_KEY="YOUR_HUNTER_KEY"');
      blocks.push('');
    }
    return blocks.join('\n').trim();
  }, [builderSelection, modelOverrides]);

  const q = search.trim().toLowerCase();
  const filteredHandbook = useMemo(() => {
    if (!q) return CRM_HANDBOOK_ITEMS;
    return CRM_HANDBOOK_ITEMS.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.highlights.some((h) => h.toLowerCase().includes(q)),
    );
  }, [q]);

  const filteredFaqs = useMemo(() => {
    if (!q) return FAQ_ITEMS;
    return FAQ_ITEMS.filter(
      (f) => f.q.toLowerCase().includes(q) || f.a.toLowerCase().includes(q),
    );
  }, [q]);

  const renderProviderCard = (pId: Exclude<AiProviderId, 'auto'>) => {
    const serverInfo = providers.find((p) => p.id === pId);
    const meta = PROVIDER_DOCS[pId];
    const configured = Boolean(serverInfo?.configured);
    const serverModel = serverInfo?.model || meta.presets[0] || '';
    const savedOverride = modelOverrides[pId] || '';
    const currentInput = draftModels[pId] !== undefined ? draftModels[pId] : savedOverride || serverModel;
    const isDefaultSelected = activeProvider === pId;
    const testResult = testResults[pId];

    return (
      <div
        key={pId}
        className={`nb-card p-5 flex flex-col justify-between gap-4 transition-all ${
          isDefaultSelected ? 'ring-2 ring-[#FFE45C] border-zinc-900/40' : ''
        }`}
      >
        <div className="space-y-3.5">
          {/* Card Header */}
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-zinc-950 dark:text-[#F5F2E9]">
                  {serverInfo?.label || pId.toUpperCase()}
                </h3>
                <StatusTag tone={configured ? 'success' : 'neutral'}>
                  {configured ? 'Active on Server' : 'Add in Secrets'}
                </StatusTag>
                {isDefaultSelected && <StatusTag tone="accent">Selected Default</StatusTag>}
              </div>
              <p className="text-xs text-zinc-600 dark:text-[#B8B5AC] leading-relaxed">{meta.tagline}</p>
            </div>
          </div>

          {/* Capabilities & Server Env Metadata */}
          <div className="grid sm:grid-cols-2 gap-2.5 text-xs bg-[#FAFAF6] dark:bg-[#2A2B2F] border border-zinc-200/90 dark:border-[#3A3B40] rounded-lg p-3">
            <div>
              <span className="text-[11px] text-zinc-500 dark:text-[#B8B5AC] block">Web Grounding Mode</span>
              <span className="font-medium text-zinc-900 dark:text-[#F5F2E9]">
                {serverInfo?.supportsWebSearch ? 'Native Live Web Search' : 'Hybrid Gemini Web Grounding'}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-zinc-500 dark:text-[#B8B5AC] block">Required Server Secret(s)</span>
              <span className="font-mono-tabular text-[11px] text-zinc-800 dark:text-zinc-200 break-all">
                {serverInfo?.envHint || 'See template below'}
              </span>
            </div>
          </div>

          {/* Model ID Configuration (Non-secret) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                {meta.allowModelOverride ? 'Configure Model ID' : 'Active Model'}
              </span>
              {savedOverride && meta.allowModelOverride && (
                <span className="text-[11px] font-mono-tabular text-[#1D4ED8] dark:text-blue-400">
                  Override active: {savedOverride}
                </span>
              )}
            </div>

            {meta.allowModelOverride ? (
              <>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={currentInput}
                    onChange={(e) =>
                      setDraftModels((prev) => ({ ...prev, [pId]: e.target.value }))
                    }
                    placeholder={meta.presets[0]}
                    className="nb-input flex-1 px-3 py-1.5 text-xs font-mono-tabular"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const val = currentInput.trim();
                      onUpdateModelOverride(pId, val);
                      setDraftModels((prev) => {
                        const copy = { ...prev };
                        delete copy[pId];
                        return copy;
                      });
                    }}
                    className="nb-btn px-3 py-1.5 bg-white dark:bg-[#202124] text-xs font-semibold text-zinc-900 dark:text-[#F5F2E9] cursor-pointer"
                  >
                    Apply Model
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {meta.presets.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setDraftModels((prev) => ({ ...prev, [pId]: preset }));
                        onUpdateModelOverride(pId, preset);
                      }}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-mono-tabular border transition-colors cursor-pointer ${
                        (savedOverride || serverModel) === preset
                          ? 'bg-[#FEF3B3] dark:bg-[#FFE45C]/20 border-[#E5C940] dark:border-[#FFE45C]/40 text-zinc-950 dark:text-[#F5F2E9] font-semibold'
                          : 'bg-white dark:bg-[#202124] border-zinc-200 dark:border-[#3A3B40] text-zinc-600 dark:text-[#B8B5AC] hover:bg-zinc-50 dark:hover:bg-[#2A2B2F]'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div className="px-3 py-2 rounded-lg bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] text-xs font-mono-tabular text-zinc-800 dark:text-zinc-200">
                {serverModel}
              </div>
            )}
          </div>

          {/* Setup Checklist */}
          <ol className="list-decimal pl-4 space-y-1 text-xs text-zinc-600 dark:text-[#B8B5AC]">
            {meta.setupSteps.map((st, idx) => (
              <li key={idx}>{st}</li>
            ))}
          </ol>

          {/* Live Connection Test Result */}
          {testResult && (
            <div
              className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
                testResult.ok
                  ? 'bg-[#ECFDF3] dark:bg-emerald-500/15 border-[#BBF7D0] dark:border-emerald-500/30 text-[#15803D] dark:text-emerald-400'
                  : 'bg-[#FEF2F2] dark:bg-red-500/15 border-[#FECACA] dark:border-red-500/35 text-[#B91C1C] dark:text-red-400'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0 space-y-0.5">
                <div className="font-semibold">
                  {testResult.ok
                    ? `Connected (${testResult.model} · ${((testResult.latencyMs || 0) / 1000).toFixed(2)}s)`
                    : 'Not Connected'}
                </div>
                <div className="break-words opacity-90">{testResult.message}</div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Controls & Official Links */}
        <div className="pt-3 border-t border-zinc-100 dark:border-[#3A3B40]/80 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onChangeProvider(pId)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                isDefaultSelected
                  ? 'bg-zinc-900 text-white'
                  : 'nb-btn bg-white dark:bg-[#202124] text-zinc-800 dark:text-zinc-200'
              }`}
            >
              {isDefaultSelected ? 'Active Workspace Engine' : 'Set as Default Engine'}
            </button>

            <button
              type="button"
              disabled={testingId === pId}
              onClick={() => handleTestProvider(pId)}
              className="nb-btn-primary px-3 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {testingId === pId ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              <span>{testingId === pId ? 'Testing...' : 'Test Connection'}</span>
            </button>

            <button
              type="button"
              onClick={() => copyText(`env_${pId}`, meta.secretsTemplate(currentInput))}
              className="nb-btn px-2.5 py-1.5 bg-white dark:bg-[#202124] text-xs text-zinc-700 dark:text-zinc-300 inline-flex items-center gap-1 cursor-pointer"
            >
              {copiedKey === `env_${pId}` ? (
                <Check className="w-3.5 h-3.5 text-[#15803D] dark:text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedKey === `env_${pId}` ? 'Copied Env' : 'Copy Secrets'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px]">
            <a
              href={meta.keyConsoleUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-[#1D4ED8] dark:text-blue-400 hover:underline underline-offset-2"
            >
              <span>{meta.keyConsoleLabel}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <span className="text-zinc-300">·</span>
            <a
              href={meta.docsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-zinc-600 dark:text-[#B8B5AC] hover:text-zinc-950 dark:hover:text-zinc-50 hover:underline underline-offset-2"
            >
              <span>{meta.docsLabel}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-zinc-200 dark:border-[#3A3B40]">
        <div>
          <p className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC] mb-1">
            Documentation Center &amp; Live Multi-Provider AI Configuration Dashboard
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-[#F5F2E9]">
            Help &amp; AI Model Setup
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search docs & FAQ..."
              className="nb-input pl-8 pr-3 py-2 text-xs w-52 sm:w-60"
            />
          </div>
          <button
            type="button"
            disabled={refreshing}
            onClick={handleRefresh}
            className="nb-btn px-3 py-2 bg-white dark:bg-[#202124] text-xs text-zinc-800 dark:text-zinc-200 font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Refresh Live Status</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('ai-hub')}
            className="nb-btn-primary px-3.5 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Open AI Hub</span>
          </button>
        </div>
      </div>

      {/* Section Navigation Bar */}
      <div className="flex flex-wrap gap-1.5 bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] rounded-xl p-1.5 shadow-2xs">
        {(
          [
            { id: 'ai-dashboard', label: 'AI Config Dashboard', icon: Sliders },
            { id: 'local-ai', label: 'Local AI Setup (Ollama / LM Studio)', icon: Laptop },
            { id: 'cloud-apis', label: 'Cloud & Custom APIs', icon: Cloud },
            { id: 'crm-guide', label: 'IGS CRM Handbook', icon: BookOpen },
            { id: 'faq', label: 'FAQ & Troubleshooting', icon: HelpCircle },
          ] as const
        ).map((tab) => {
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`px-3 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#FEF3B3] dark:bg-[#FFE45C]/20 border border-[#18181B] dark:border-[#FFE45C]/80 text-zinc-950 dark:text-[#F5F2E9] font-semibold shadow-[0_1px_0_#18181B]'
                  : 'text-zinc-600 dark:text-[#B8B5AC] hover:text-zinc-950 dark:hover:text-zinc-50 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/80 border border-transparent'
              }`}
            >
              <tab.icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ==================== SECTION 1: LIVE AI CONFIG DASHBOARD ==================== */}
      {section === 'ai-dashboard' && (
        <div className="space-y-6">
          {/* Live Status KPI Bar */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="nb-card p-4 space-y-1">
              <div className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC]">Active AI Engines</div>
              <div className="text-2xl font-bold tabular-nums text-zinc-950 dark:text-[#F5F2E9]">
                {configuredProvidersCount} <span className="text-sm font-normal text-zinc-400">/ 5</span>
              </div>
              <div className="text-[11px] text-[#15803D] dark:text-emerald-400 font-medium">Server secrets verified</div>
            </div>

            <div className="nb-card p-4 space-y-1">
              <div className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC]">Selected Workspace Engine</div>
              <div className="text-lg font-bold text-zinc-950 dark:text-[#F5F2E9] capitalize truncate">{activeProvider}</div>
              <div className="text-[11px] text-zinc-500 dark:text-[#B8B5AC]">Used by AI Hub &amp; Assistant</div>
            </div>

            <div className="nb-card p-4 space-y-1">
              <div className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC]">B2B Contact Enrichers</div>
              <div className="text-2xl font-bold tabular-nums text-[#1D4ED8] dark:text-blue-400">
                {configuredEnrichersCount} <span className="text-sm font-normal text-zinc-400">/ 2</span>
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-[#B8B5AC]">Apollo.io &amp; Hunter.io</div>
            </div>

            <div className="nb-card p-4 space-y-1">
              <div className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC]">Secret Storage Security</div>
              <div className="text-sm font-bold text-[#15803D] dark:text-emerald-400 flex items-center gap-1.5 pt-1">
                <Shield className="w-4 h-4" />
                <span>Server-Side Only</span>
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-[#B8B5AC]">Keys never sent to browser</div>
            </div>
          </div>

          {/* Global Default Engine Bar */}
          <div className="nb-card p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StickyHeading color="yellow">Active Routing Mode &amp; Security Policy</StickyHeading>
              {Object.keys(modelOverrides).length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onResetModelOverrides();
                    setDraftModels({});
                  }}
                  className="text-xs font-medium text-zinc-600 dark:text-[#B8B5AC] hover:text-zinc-950 dark:hover:text-zinc-50 inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Model Overrides</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'auto', label: 'Auto (Smart Route)' },
                  { id: 'gemini', label: 'Google Gemini' },
                  { id: 'openai', label: 'OpenAI / ChatGPT' },
                  { id: 'anthropic', label: 'Anthropic Claude' },
                  { id: 'local', label: 'Local AI (Ollama / LM Studio)' },
                  { id: 'custom', label: 'Custom OpenAI-Compatible API' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeProvider(opt.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs border transition-colors cursor-pointer ${
                    activeProvider === opt.id
                      ? 'bg-[#FEF3B3] dark:bg-[#FFE45C]/20 border-[#18181B] dark:border-[#FFE45C]/80 text-zinc-950 dark:text-[#F5F2E9] font-semibold shadow-[0_1px_0_#18181B]'
                      : 'bg-white dark:bg-[#202124] border-zinc-200 dark:border-[#3A3B40] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-[#2A2B2F]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="p-3.5 rounded-lg bg-[#EFF6FF] dark:bg-blue-500/15 border border-[#BFDBFE] dark:border-blue-500/30 text-xs text-zinc-800 dark:text-zinc-200 leading-relaxed flex items-start gap-2.5">
              <Shield className="w-4 h-4 text-[#1D4ED8] dark:text-blue-400 shrink-0 mt-0.5" />
              <div>
                <strong>Where do API keys go?</strong> Add secret keys in{' '}
                <strong>Google AI Studio → Settings → Secrets</strong> (or your local <code className="font-mono-tabular">.env</code> file if self-hosting). Never paste private API keys into browser forms. Use the cards below to select default engines, pick model IDs, copy exact secret names, and run live connection tests.
              </div>
            </div>
          </div>

          {/* Group 1: Normal / Cloud AI Providers */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Cloud className="w-4 h-4 text-[#1D4ED8] dark:text-blue-400" />
              <h2 className="text-base font-bold text-zinc-950 dark:text-[#F5F2E9]">Normal / Cloud AI Models</h2>
            </div>
            <div className="grid lg:grid-cols-3 gap-4">
              {renderProviderCard('gemini')}
              {renderProviderCard('openai')}
              {renderProviderCard('anthropic')}
            </div>
          </div>

          {/* Group 2: Local AI & Custom OpenAI-Compatible Gateways */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Laptop className="w-4 h-4 text-[#15803D] dark:text-emerald-400" />
              <h2 className="text-base font-bold text-zinc-950 dark:text-[#F5F2E9]">Local AI &amp; Custom OpenAI-Compatible APIs</h2>
            </div>
            <div className="grid lg:grid-cols-2 gap-4">
              {renderProviderCard('local')}
              {renderProviderCard('custom')}
            </div>
          </div>

          {/* Group 3: B2B Enrichers (Apollo & Hunter) */}
          <div className="nb-card p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#1D4ED8] dark:text-blue-400" />
                <StickyHeading color="blue">Optional B2B Contact &amp; Email Enrichers</StickyHeading>
              </div>
              <span className="text-xs text-zinc-500 dark:text-[#B8B5AC]">Supercharges AI Contact Finder &amp; AI Data Updater</span>
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              {[
                {
                  id: 'apollo' as const,
                  name: 'Apollo.io',
                  env: 'APOLLO_API_KEY',
                  desc: 'Discovers verified public executive, HR, recruiter, and business development contacts by company domain.',
                  keyUrl: 'https://app.apollo.io/#/settings/integrations/api',
                  docsUrl: 'https://apolloio.github.io/apollo-api-docs/',
                },
                {
                  id: 'hunter' as const,
                  name: 'Hunter.io',
                  env: 'HUNTER_API_KEY',
                  desc: 'Finds public domain emails and verifies email deliverability during AI Data Updater audits.',
                  keyUrl: 'https://hunter.io/api_keys',
                  docsUrl: 'https://hunter.io/api-documentation',
                },
              ].map((en) => {
                const statusItem = aiStatus?.enrichers.find((e) => e.id === en.id);
                return (
                  <div key={en.id} className="p-4 rounded-xl border border-zinc-200 dark:border-[#3A3B40] bg-[#FAFAF6]/70 dark:bg-[#2A2B2F]/70 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-zinc-950 dark:text-[#F5F2E9]">{en.name}</span>
                      <StatusTag tone={statusItem?.configured ? 'success' : 'neutral'}>
                        {statusItem?.configured ? 'Connected' : 'Optional'}
                      </StatusTag>
                    </div>
                    <p className="text-xs text-zinc-600 dark:text-[#B8B5AC]">{en.desc}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                      <code className="font-mono-tabular text-[11px] bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] px-2 py-0.5 rounded">
                        {en.env}
                      </code>
                      <div className="flex items-center gap-3 text-[11px]">
                        <a
                          href={en.keyUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#1D4ED8] dark:text-blue-400 font-medium hover:underline inline-flex items-center gap-1"
                        >
                          <span>Get API Key</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        <a
                          href={en.docsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-zinc-600 dark:text-[#B8B5AC] hover:text-zinc-950 dark:hover:text-zinc-50 hover:underline inline-flex items-center gap-1"
                        >
                          <span>Docs</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Interactive .env / Secrets Template Generator */}
          <div className="nb-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Terminal className="w-4 h-4 text-zinc-800 dark:text-zinc-200" />
                <StickyHeading color="green">Secrets &amp; .env Snippet Generator</StickyHeading>
              </div>
              <button
                type="button"
                onClick={() => copyText('env_builder', generatedEnvBlock)}
                className="nb-btn-primary px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedKey === 'env_builder' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedKey === 'env_builder' ? 'Copied to Clipboard' : 'Copy Full Snippet'}</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'gemini', label: 'Google Gemini' },
                  { id: 'openai', label: 'OpenAI / ChatGPT' },
                  { id: 'anthropic', label: 'Anthropic Claude' },
                  { id: 'localOllama', label: 'Local AI (Ollama)' },
                  { id: 'localLmStudio', label: 'Local AI (LM Studio)' },
                  { id: 'custom', label: 'Custom API (OpenRouter/Groq)' },
                  { id: 'enrichers', label: 'Apollo + Hunter' },
                ] as const
              ).map((item) => (
                <label
                  key={item.id}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-[#3A3B40] bg-[#FAFAF6] dark:bg-[#2A2B2F] text-xs cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(builderSelection[item.id])}
                    onChange={(e) =>
                      setBuilderSelection((prev) => ({ ...prev, [item.id]: e.target.checked }))
                    }
                    className="rounded border-zinc-300 dark:border-[#55545A] accent-zinc-900"
                  />
                  <span className="font-medium text-zinc-800 dark:text-zinc-200">{item.label}</span>
                </label>
              ))}
            </div>

            <pre className="bg-zinc-950 text-zinc-100 rounded-xl p-4 text-xs font-mono-tabular overflow-x-auto leading-relaxed">
              {generatedEnvBlock}
            </pre>
          </div>
        </div>
      )}

      {/* ==================== SECTION 2: LOCAL AI SETUP GUIDE ==================== */}
      {section === 'local-ai' && (
        <div className="space-y-5">
          <div className="nb-card p-6 space-y-4">
            <StickyHeading color="green">Option A: Ollama Setup (Recommended for Local AI)</StickyHeading>
            <p className="text-xs text-zinc-600 dark:text-[#B8B5AC] leading-relaxed">
              Ollama runs open-weight models like Llama 3.1, Qwen 2.5, Mistral, Gemma 3, and DeepSeek R1 on macOS, Windows, and Linux with an OpenAI-compatible <code className="font-mono-tabular">/v1</code> endpoint.
            </p>

            <div className="grid md:grid-cols-3 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-[#FAFAF6] dark:bg-[#2A2B2F] border border-zinc-200 dark:border-[#3A3B40] space-y-2">
                <div className="font-bold text-zinc-950 dark:text-[#F5F2E9]">1. Install &amp; Pull a Model</div>
                <p className="text-zinc-600 dark:text-[#B8B5AC]">Install Ollama and download a strong JSON-capable model:</p>
                <pre className="bg-zinc-950 text-zinc-100 p-2.5 rounded-lg font-mono-tabular text-[11px] overflow-x-auto">
{`ollama pull llama3.1
# or for higher accuracy:
ollama pull qwen2.5:14b`}
                </pre>
                <a
                  href="https://ollama.com/download"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#1D4ED8] dark:text-blue-400 font-medium hover:underline"
                >
                  <span>Download Ollama</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <div className="p-4 rounded-xl bg-[#FAFAF6] dark:bg-[#2A2B2F] border border-zinc-200 dark:border-[#3A3B40] space-y-2">
                <div className="font-bold text-zinc-950 dark:text-[#F5F2E9]">2. Start the Local Server</div>
                <p className="text-zinc-600 dark:text-[#B8B5AC]">Ollama exposes an OpenAI-compatible API automatically on port 11434:</p>
                <pre className="bg-zinc-950 text-zinc-100 p-2.5 rounded-lg font-mono-tabular text-[11px] overflow-x-auto">
{`ollama serve
# Endpoint URL:
http://127.0.0.1:11434/v1`}
                </pre>
                <a
                  href="https://ollama.com/library"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#1D4ED8] dark:text-blue-400 font-medium hover:underline"
                >
                  <span>Browse Ollama Model Library</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <div className="p-4 rounded-xl bg-[#FAFAF6] dark:bg-[#2A2B2F] border border-zinc-200 dark:border-[#3A3B40] space-y-2">
                <div className="font-bold text-zinc-950 dark:text-[#F5F2E9]">3. Connect to IGS CRM</div>
                <p className="text-zinc-600 dark:text-[#B8B5AC]">Add these Secrets (use a tunnel URL if running the CRM in the cloud):</p>
                <pre className="bg-zinc-950 text-zinc-100 p-2.5 rounded-lg font-mono-tabular text-[11px] overflow-x-auto">
{`LOCAL_AI_BASE_URL="http://127.0.0.1:11434/v1"
LOCAL_AI_MODEL="llama3.1"`}
                </pre>
                <button
                  type="button"
                  onClick={() =>
                    copyText(
                      'ollama_cmd',
                      'LOCAL_AI_BASE_URL="http://127.0.0.1:11434/v1"\nLOCAL_AI_MODEL="llama3.1"',
                    )
                  }
                  className="inline-flex items-center gap-1 text-zinc-800 dark:text-zinc-200 font-semibold hover:underline cursor-pointer"
                >
                  {copiedKey === 'ollama_cmd' ? <Check className="w-3 h-3 text-[#15803D] dark:text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedKey === 'ollama_cmd' ? 'Copied!' : 'Copy Ollama Vars'}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="nb-card p-6 space-y-4">
            <StickyHeading color="blue">Option B: LM Studio &amp; vLLM Setup</StickyHeading>
            <div className="grid md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-[#FAFAF6] dark:bg-[#2A2B2F] border border-zinc-200 dark:border-[#3A3B40] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-zinc-950 dark:text-[#F5F2E9]">LM Studio (GUI Desktop App)</span>
                  <a
                    href="https://lmstudio.ai/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#1D4ED8] dark:text-blue-400 font-medium hover:underline inline-flex items-center gap-1"
                  >
                    <span>lmstudio.ai</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <ol className="list-decimal pl-4 space-y-1 text-zinc-600 dark:text-[#B8B5AC]">
                  <li>Download &amp; load any GGUF model (e.g. Llama 3.1 8B Instruct or Qwen 2.5 14B).</li>
                  <li>Open the <strong>Developer / Local Server</strong> tab in LM Studio and click <strong>Start Server</strong>.</li>
                  <li>Set <code className="font-mono-tabular">LOCAL_AI_BASE_URL=&quot;http://127.0.0.1:1234/v1&quot;</code> and <code className="font-mono-tabular">LOCAL_AI_MODEL</code> to the loaded model identifier.</li>
                </ol>
              </div>

              <div className="p-4 rounded-xl bg-[#FAFAF6] dark:bg-[#2A2B2F] border border-zinc-200 dark:border-[#3A3B40] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-zinc-950 dark:text-[#F5F2E9]">vLLM / LocalAI (GPU Servers)</span>
                  <a
                    href="https://docs.vllm.ai/en/latest/serving/openai_compatible_server.html"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#1D4ED8] dark:text-blue-400 font-medium hover:underline inline-flex items-center gap-1"
                  >
                    <span>vLLM Server Docs</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <p className="text-zinc-600 dark:text-[#B8B5AC]">
                  Start your OpenAI-compatible inference server on your GPU box and point <code className="font-mono-tabular">LOCAL_AI_BASE_URL</code> to <code className="font-mono-tabular">http://your-host:8000/v1</code> (with optional <code className="font-mono-tabular">LOCAL_AI_API_KEY</code>).
                </p>
              </div>
            </div>
          </div>

          {/* Crucial Cloud Tunnel Walkthrough */}
          <div className="nb-card p-6 space-y-4 border-[#E5C940] dark:border-[#FFE45C]/40 bg-[#FFFDF2] dark:bg-[#FFE45C]/10">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Server className="w-4 h-4 text-amber-700 dark:text-amber-300" />
                <StickyHeading color="yellow">Connecting Local AI to the Cloud AI Studio URL</StickyHeading>
              </div>
              <StatusTag tone="accent">Important for Cloud Hosting</StatusTag>
            </div>
            <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
              When you open IGS CRM on its hosted cloud URL, the cloud backend cannot directly dial <code className="font-mono-tabular">127.0.0.1</code> on your laptop. To use your local Ollama or LM Studio from the cloud CRM, expose your local port through a quick HTTPS tunnel:
            </p>
            <div className="grid md:grid-cols-2 gap-4 text-xs">
              <div className="bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-zinc-950 dark:text-[#F5F2E9]">Cloudflare Quick Tunnel (Free)</span>
                  <a
                    href="https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#1D4ED8] dark:text-blue-400 font-medium hover:underline inline-flex items-center gap-1"
                  >
                    <span>Cloudflare Docs</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <pre className="bg-zinc-950 text-zinc-100 p-3 rounded-lg font-mono-tabular text-[11px] overflow-x-auto">
{`# For Ollama (port 11434):
cloudflared tunnel --url http://localhost:11434

# Then set in AI Studio -> Settings -> Secrets:
LOCAL_AI_BASE_URL="https://<generated-id>.trycloudflare.com/v1"`}
                </pre>
              </div>

              <div className="bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-zinc-950 dark:text-[#F5F2E9]">ngrok Tunnel</span>
                  <a
                    href="https://ngrok.com/docs/getting-started/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#1D4ED8] dark:text-blue-400 font-medium hover:underline inline-flex items-center gap-1"
                  >
                    <span>ngrok Docs</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <pre className="bg-zinc-950 text-zinc-100 p-3 rounded-lg font-mono-tabular text-[11px] overflow-x-auto">
{`# For LM Studio (port 1234) or Ollama (11434):
ngrok http 11434 --host-header="localhost:11434"

# Then set in AI Studio -> Settings -> Secrets:
LOCAL_AI_BASE_URL="https://<your-subdomain>.ngrok-free.app/v1"`}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== SECTION 3: CLOUD & CUSTOM APIs ==================== */}
      {section === 'cloud-apis' && (
        <div className="space-y-5">
          <div className="nb-card p-6 space-y-4">
            <StickyHeading color="blue">Popular OpenAI-Compatible Gateways (Use with CUSTOM_AI_*)</StickyHeading>
            <p className="text-xs text-zinc-600 dark:text-[#B8B5AC] leading-relaxed">
              Any provider exposing an OpenAI-compatible <code className="font-mono-tabular">/chat/completions</code> API plugs straight into IGS CRM via <code className="font-mono-tabular">CUSTOM_AI_BASE_URL</code>, <code className="font-mono-tabular">CUSTOM_AI_API_KEY</code>, and <code className="font-mono-tabular">CUSTOM_AI_MODEL</code>.
            </p>

            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {CUSTOM_GATEWAYS.map((gw) => {
                const snippet = `CUSTOM_AI_NAME="${gw.name.split(' ')[0]}"\nCUSTOM_AI_BASE_URL="${gw.baseUrl}"\nCUSTOM_AI_API_KEY="YOUR_KEY_HERE"\nCUSTOM_AI_MODEL="${gw.sampleModel}"`;
                return (
                  <div key={gw.name} className="p-4 rounded-xl border border-zinc-200 dark:border-[#3A3B40] bg-[#FAFAF6]/70 dark:bg-[#2A2B2F]/70 flex flex-col justify-between gap-3 text-xs">
                    <div className="space-y-2">
                      <div className="font-bold text-sm text-zinc-950 dark:text-[#F5F2E9]">{gw.name}</div>
                      <p className="text-zinc-600 dark:text-[#B8B5AC] leading-relaxed">{gw.notes}</p>
                      <div className="space-y-1 font-mono-tabular text-[11px] bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] rounded-lg p-2.5">
                        <div className="text-zinc-500 dark:text-[#B8B5AC] truncate">URL: {gw.baseUrl}</div>
                        <div className="text-zinc-900 dark:text-[#F5F2E9] font-semibold truncate">Model: {gw.sampleModel}</div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-200/70 dark:border-[#3A3B40]/70">
                      <div className="flex items-center gap-2.5 text-[11px]">
                        <a
                          href={gw.keyUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#1D4ED8] dark:text-blue-400 font-medium hover:underline inline-flex items-center gap-1"
                        >
                          <span>Get Key</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        <a
                          href={gw.docsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-zinc-600 dark:text-[#B8B5AC] hover:text-zinc-950 dark:hover:text-zinc-50 hover:underline inline-flex items-center gap-1"
                        >
                          <span>Docs</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyText(`gw_${gw.name}`, snippet)}
                        className="nb-btn px-2.5 py-1 bg-white dark:bg-[#202124] text-[11px] font-semibold text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedKey === `gw_${gw.name}` ? <Check className="w-3 h-3 text-[#15803D] dark:text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedKey === `gw_${gw.name}` ? 'Copied' : 'Copy Env'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="nb-card p-6 space-y-3">
            <StickyHeading color="yellow">Quick Reference: Official Provider Portals</StickyHeading>
            <div className="overflow-x-auto border border-zinc-200 dark:border-[#3A3B40] rounded-xl">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#FAFAF6] dark:bg-[#2A2B2F] border-b border-zinc-200 dark:border-[#3A3B40] text-zinc-500 dark:text-[#B8B5AC]">
                    <th className="py-2.5 px-4 font-medium">Provider</th>
                    <th className="py-2.5 px-4 font-medium">Secret Variables</th>
                    <th className="py-2.5 px-4 font-medium">Live Web Search</th>
                    <th className="py-2.5 px-4 font-medium">Official Links</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-[#34353A]">
                  {[
                    {
                      name: 'Google Gemini',
                      vars: 'GEMINI_API_KEY',
                      web: 'Native Google Search',
                      url: 'https://aistudio.google.com/apikey',
                      docs: 'https://ai.google.dev/gemini-api/docs',
                    },
                    {
                      name: 'OpenAI / ChatGPT',
                      vars: 'OPENAI_API_KEY, OPENAI_MODEL',
                      web: 'Native web_search_preview',
                      url: 'https://platform.openai.com/api-keys',
                      docs: 'https://platform.openai.com/docs',
                    },
                    {
                      name: 'Anthropic Claude',
                      vars: 'ANTHROPIC_API_KEY, ANTHROPIC_MODEL',
                      web: 'Hybrid Gemini Grounding',
                      url: 'https://console.anthropic.com/settings/keys',
                      docs: 'https://docs.anthropic.com/',
                    },
                    {
                      name: 'Local AI (Ollama / LM Studio)',
                      vars: 'LOCAL_AI_BASE_URL, LOCAL_AI_MODEL',
                      web: 'Hybrid Gemini Grounding',
                      url: 'https://ollama.com/download',
                      docs: 'https://lmstudio.ai/docs',
                    },
                    {
                      name: 'Apollo.io & Hunter.io',
                      vars: 'APOLLO_API_KEY, HUNTER_API_KEY',
                      web: 'Direct B2B API Enrichment',
                      url: 'https://app.apollo.io',
                      docs: 'https://hunter.io/api-documentation',
                    },
                  ].map((row) => (
                    <tr key={row.name} className="hover:bg-[#FAFAF6]/70 dark:hover:bg-[#2A2B2F]/80">
                      <td className="py-2.5 px-4 font-semibold text-zinc-900 dark:text-[#F5F2E9]">{row.name}</td>
                      <td className="py-2.5 px-4 font-mono-tabular text-zinc-700 dark:text-zinc-300">{row.vars}</td>
                      <td className="py-2.5 px-4 text-zinc-600 dark:text-[#B8B5AC]">{row.web}</td>
                      <td className="py-2.5 px-4 whitespace-nowrap space-x-3">
                        <a
                          href={row.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#1D4ED8] dark:text-blue-400 font-medium hover:underline inline-flex items-center gap-1"
                        >
                          <span>Console</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        <a
                          href={row.docs}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-zinc-600 dark:text-[#B8B5AC] hover:text-zinc-950 dark:hover:text-zinc-50 hover:underline inline-flex items-center gap-1"
                        >
                          <span>Docs</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== SECTION 4: COMPLETE IGS CRM HANDBOOK ==================== */}
      {section === 'crm-guide' && (
        <div className="space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            {filteredHandbook.map((item) => (
              <div key={item.title} className="nb-card p-5 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-zinc-950 dark:text-[#F5F2E9]">{item.title}</h3>
                    <StatusTag tone="info">{item.badge}</StatusTag>
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-[#B8B5AC] leading-relaxed">{item.summary}</p>
                  <ul className="list-disc pl-4 space-y-1.5 text-xs text-zinc-700 dark:text-zinc-300">
                    {item.highlights.map((h, i) => (
                      <li key={i}>{h}</li>
                    ))}
                  </ul>
                </div>
                <div className="pt-2 border-t border-zinc-100 dark:border-[#3A3B40]/80 flex justify-end">
                  <button
                    type="button"
                    onClick={() => onNavigate(item.tab)}
                    className="nb-btn px-3 py-1.5 bg-white dark:bg-[#202124] text-xs font-semibold text-zinc-900 dark:text-[#F5F2E9] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Open Module</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ==================== SECTION 5: FAQ & TROUBLESHOOTING ==================== */}
      {section === 'faq' && (
        <div className="space-y-4">
          <div className="nb-card p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Wrench className="w-4 h-4 text-zinc-700 dark:text-zinc-300" />
              <StickyHeading color="pink">Frequently Asked Questions &amp; Troubleshooting</StickyHeading>
            </div>
            <div className="divide-y divide-zinc-100 dark:divide-[#34353A]">
              {filteredFaqs.map((item, idx) => (
                <div key={idx} className="py-4 first:pt-1 last:pb-1 space-y-1.5">
                  <div className="text-sm font-bold text-zinc-950 dark:text-[#F5F2E9]">{item.q}</div>
                  <p className="text-xs text-zinc-600 dark:text-[#B8B5AC] leading-relaxed">{item.a}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="nb-card p-5 flex flex-wrap items-center justify-between gap-3 bg-[#FAFAF6] dark:bg-[#2A2B2F]">
            <div className="flex items-center gap-2.5 text-xs text-zinc-700 dark:text-zinc-300">
              <Cpu className="w-4 h-4 text-zinc-900 dark:text-[#F5F2E9]" />
              <span>Need to verify a newly added secret or switch your default AI engine?</span>
            </div>
            <button
              type="button"
              onClick={() => setSection('ai-dashboard')}
              className="nb-btn-primary px-3.5 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Go to AI Config Dashboard</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
