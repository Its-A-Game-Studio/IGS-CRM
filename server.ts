import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import https from 'node:https';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { requireFirebaseAuth, type AuthedRequest } from './server/authMiddleware.ts';
import {
  discoverCompanies,
  discoverJobs,
  findContacts,
  findSimilarCompanies,
  generateOutreach,
  getAiEngineStatus,
  researchCompany,
  runCrmAssistant,
  runWithModelOverride,
  runWorkflowAutomation,
  testAiProvider,
  verifyRecordsData,
  type AiProviderId,
} from './server/aiEngine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_PROVIDERS = new Set<AiProviderId>(['auto', 'gemini', 'openai', 'anthropic', 'local', 'custom']);

function sanitizeProvider(val: unknown): AiProviderId {
  if (typeof val === 'string' && ALLOWED_PROVIDERS.has(val as AiProviderId)) {
    return val as AiProviderId;
  }
  return 'auto';
}

function sendError(res: express.Response, err: unknown): void {
  const message = err instanceof Error ? err.message : 'Unexpected server error during AI processing.';
  res.status(500).json({ error: message });
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  // ==================== AI API ROUTES (Protected by Firebase Auth) ====================

  app.use('/api/ai', (req, _res, next) => {
    const rawHeader = req.headers['x-ai-model-override'];
    const headerModel = typeof rawHeader === 'string' ? rawHeader.trim().slice(0, 100) : undefined;
    runWithModelOverride(headerModel || undefined, () => next());
  });

  app.get('/api/ai/status', requireFirebaseAuth, (_req: AuthedRequest, res) => {
    res.json({ status: getAiEngineStatus() });
  });

  app.post('/api/ai/test-provider', requireFirebaseAuth, async (req: AuthedRequest, res) => {
    try {
      const body = req.body || {};
      const provider = sanitizeProvider(body.provider);
      const modelOverride = typeof body.modelOverride === 'string' ? body.modelOverride.slice(0, 100) : undefined;
      const result = await testAiProvider(provider, modelOverride);
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post('/api/ai/discover-companies', requireFirebaseAuth, async (req: AuthedRequest, res) => {
    try {
      const body = req.body || {};
      const result = await discoverCompanies({
        industry: String(body.industry || '').slice(0, 200),
        location: String(body.location || '').slice(0, 200),
        services: String(body.services || '').slice(0, 300),
        keywords: String(body.keywords || '').slice(0, 300),
        count: Number(body.count) || 6,
        existingNames: Array.isArray(body.existingNames) ? body.existingNames.map(String).slice(0, 100) : [],
        provider: sanitizeProvider(body.provider),
      });
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post('/api/ai/similar-companies', requireFirebaseAuth, async (req: AuthedRequest, res) => {
    try {
      const body = req.body || {};
      const companyName = String(body.companyName || '').trim().slice(0, 200);
      if (!companyName) {
        res.status(400).json({ error: 'Company name is required.' });
        return;
      }
      const result = await findSimilarCompanies({
        companyName,
        existingContext: body.existingContext && typeof body.existingContext === 'object' ? body.existingContext : undefined,
        locationPreference: String(body.locationPreference || '').slice(0, 150),
        count: Number(body.count) || 6,
        existingNames: Array.isArray(body.existingNames) ? body.existingNames.map(String).slice(0, 100) : [],
        provider: sanitizeProvider(body.provider),
      });
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post('/api/ai/research-company', requireFirebaseAuth, async (req: AuthedRequest, res) => {
    try {
      const body = req.body || {};
      if (!body.company || typeof body.company !== 'object' || !body.company.name) {
        res.status(400).json({ error: 'Valid company record is required.' });
        return;
      }
      const result = await researchCompany({
        company: body.company,
        provider: sanitizeProvider(body.provider),
      });
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post('/api/ai/find-contacts', requireFirebaseAuth, async (req: AuthedRequest, res) => {
    try {
      const body = req.body || {};
      const companyName = String(body.companyName || '').trim().slice(0, 200);
      if (!companyName) {
        res.status(400).json({ error: 'Company name is required.' });
        return;
      }
      const result = await findContacts({
        companyName,
        officialWebsite: String(body.officialWebsite || '').slice(0, 400),
        country: String(body.country || '').slice(0, 120),
        targetRoles: Array.isArray(body.targetRoles) ? body.targetRoles.map(String).slice(0, 12) : undefined,
        provider: sanitizeProvider(body.provider),
      });
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post('/api/ai/verify-data', requireFirebaseAuth, async (req: AuthedRequest, res) => {
    try {
      const body = req.body || {};
      const result = await verifyRecordsData({
        companies: Array.isArray(body.companies) ? body.companies.slice(0, 15) : [],
        contacts: Array.isArray(body.contacts) ? body.contacts.slice(0, 20) : [],
        deepWebCheck: Boolean(body.deepWebCheck),
        provider: sanitizeProvider(body.provider),
      });
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post('/api/ai/generate-outreach', requireFirebaseAuth, async (req: AuthedRequest, res) => {
    try {
      const body = req.body || {};
      if (!body.company || !body.company.name) {
        res.status(400).json({ error: 'Company details are required.' });
        return;
      }
      const channel = ['Email', 'LinkedIn', 'Proposal', 'Follow-up'].includes(body.channel)
        ? body.channel
        : 'Email';
      const result = await generateOutreach({
        company: body.company,
        contact: body.contact || null,
        recentHistory: Array.isArray(body.recentHistory) ? body.recentHistory.slice(0, 8) : [],
        channel,
        tone: String(body.tone || '').slice(0, 160),
        goal: String(body.goal || '').slice(0, 300),
        studioName: String(body.studioName || '').slice(0, 150),
        senderName: String(body.senderName || '').slice(0, 150),
        provider: sanitizeProvider(body.provider),
      });
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post('/api/ai/discover-jobs', requireFirebaseAuth, async (req: AuthedRequest, res) => {
    try {
      const body = req.body || {};
      const result = await discoverJobs({
        keywords: String(body.keywords || 'Unity, Unreal Engine, Game Development, 3D, AR/VR, XR').slice(0, 300),
        skills: String(body.skills || '').slice(0, 300),
        location: String(body.location || '').slice(0, 200),
        indiaRemoteOnly: Boolean(body.indiaRemoteOnly),
        count: Number(body.count) || 8,
        existingJobs: Array.isArray(body.existingJobs) ? body.existingJobs.slice(0, 200) : [],
        provider: sanitizeProvider(body.provider),
      });
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post('/api/ai/run-automation', requireFirebaseAuth, async (req: AuthedRequest, res) => {
    try {
      const body = req.body || {};
      const workflowType = String(body.workflowType || 'daily_report').slice(0, 60);
      const result = await runWorkflowAutomation({
        workflowType,
        config: body.config && typeof body.config === 'object' ? body.config : {},
        requireApproval: body.requireApproval !== false,
        workspaceContext: body.workspaceContext || { companies: [], contacts: [], jobs: [], tasks: [], outreachCount: 0 },
        provider: sanitizeProvider(body.provider),
      });
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post('/api/ai/assistant', requireFirebaseAuth, async (req: AuthedRequest, res) => {
    try {
      const body = req.body || {};
      const message = String(body.message || '').trim().slice(0, 2000);
      if (!message) {
        res.status(400).json({ error: 'Message is required.' });
        return;
      }
      const result = await runCrmAssistant({
        message,
        history: Array.isArray(body.history) ? body.history.slice(-10) : [],
        workspaceSummary: body.workspaceSummary || {
          studioName: "IGS (It's a Game Studio)",
          userRole: 'Admin',
          counts: { companies: 0, contacts: 0, outreach: 0, jobs: 0, tasks: 0, pendingApprovals: 0 },
          companies: [],
          contacts: [],
          jobs: [],
          tasks: [],
        },
        useWebSearch: Boolean(body.useWebSearch),
        provider: sanitizeProvider(body.provider),
      });
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  // ==================== VITE DEV / PROD STATIC SERVING ====================

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const keyPath = path.resolve(__dirname, 'certs', 'key.pem');
  const certPath = path.resolve(__dirname, 'certs', 'cert.pem');
  if (fs.existsSync(keyPath) && fs.existsSync(certPath)) {
    https
      .createServer({ key: fs.readFileSync(keyPath), cert: fs.readFileSync(certPath) }, app)
      .listen(PORT, '0.0.0.0', () => {
        console.log(`IGS CRM server listening on https://localhost:${PORT}`);
      });
  } else {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`IGS CRM server listening on http://0.0.0.0:${PORT}`);
    });
  }
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
