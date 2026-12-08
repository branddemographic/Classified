import crypto from 'node:crypto';
import express from 'express';
import type Database from 'better-sqlite3';
import { z } from 'zod';
import { AuthService } from '../auth/authService.ts';
import { TenantCache } from '../cache/cacheLayer.ts';
import { buildOpenApiSpec } from '../docs/openapi.ts';
import { Harness2Engine } from '../harness2/harnessEngine.ts';
import {
  attachRequestTiming,
  enforceTenantAccess,
  optionalAuth,
  recordAuditLog,
  requireAuth,
  requireRole,
} from '../middleware/security.ts';
import { AsyncWriteQueue } from '../queue/writeQueue.ts';
import { buildTransferableCodebase } from '../services/codebaseExporter.ts';
import {
  CompaniesHouseConfigError,
  searchCompaniesHouse,
} from '../services/companiesHouseService.ts';
import {
  generateFirstReceiveReply,
  generateOnboardingAIPlan,
  generateWebsiteAndVideoBlueprint,
} from '../services/geminiService.ts';
import { runCompanyOutreachPipeline } from '../services/outreachAgentService.ts';
import { calculateRevenueRecovery } from '../services/revenueCalculator.ts';
import {
  CURATED_FULL_WEBSITE_SEEDS,
  getTierMetadata,
  recommendWebsiteTierForIndustry,
  type WebsiteTier,
} from '../services/websiteArchitecture.ts';

export interface AppDependencies {
  db: Database.Database;
  cache: TenantCache;
  writeQueue: AsyncWriteQueue;
  authService: AuthService;
  harnessEngine: Harness2Engine;
}

export function createApiRouter(deps: AppDependencies) {
  const { db, cache, writeQueue, authService, harnessEngine } = deps;
  const router = express.Router();

  router.use(attachRequestTiming);

  // Health & performance metrics
  router.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'siteworks-api',
      cache: cache.getStats(),
      writeQueue: writeQueue.getMetrics(),
      timestamp: new Date().toISOString(),
    });
  });

  // Safe Environment & API Key Deployment Status (Boolean readiness only — never exposes secret values)
  router.get('/system/env-status', (_req, res) => {
    const isConfigured = (val: string | undefined, placeholder?: string) => {
      const trimmed = val?.trim();
      if (!trimmed) return false;
      if (placeholder && trimmed === placeholder) return false;
      return true;
    };

    const keys = [
      {
        envVar: 'COMPANIES_HOUSE_API_KEY',
        label: 'UK Companies House REST API Key',
        requiredLevel: 'required_for_search',
        configured: isConfigured(process.env.COMPANIES_HOUSE_API_KEY, 'MY_COMPANIES_HOUSE_API_KEY'),
        usedBy: [
          'GET /api/companies-house/search',
          'POST /api/outreach/run',
        ],
        howToObtain:
          'Sign in to developer.company-information.service.gov.uk -> Your Applications -> Register / Create Application -> Select "Live" -> Copy the REST API Key (used server-side as HTTP Basic username).',
        whereToDeploy: [
          'AI Studio: Settings > Secrets -> Add key COMPANIES_HOUSE_API_KEY',
          'Cloud Run: Edit & Deploy New Revision -> Variables & Secrets -> COMPANIES_HOUSE_API_KEY',
          'Local Dev: Add COMPANIES_HOUSE_API_KEY=... inside .env and restart server',
        ],
      },
      {
        envVar: 'GEMINI_API_KEY',
        label: 'Google Gemini API Key',
        requiredLevel: 'required_for_ai',
        configured: isConfigured(process.env.GEMINI_API_KEY, 'MY_GEMINI_API_KEY'),
        usedBy: [
          'POST /api/builder/generate',
          'POST /api/onboarding/analyze',
          'POST /api/outreach/run',
          'POST /api/directory/listings/:id/enquiry',
          'POST /api/harness2/optimize',
        ],
        howToObtain:
          'Generate an API key in Google AI Studio (aistudio.google.com/apikey). Siteworks calls Gemini strictly server-side via @google/genai.',
        whereToDeploy: [
          'AI Studio: Settings > Secrets -> GEMINI_API_KEY (auto-injected at runtime)',
          'Cloud Run: Variables & Secrets -> GEMINI_API_KEY',
          'Local Dev: Add GEMINI_API_KEY=... inside .env and restart server',
        ],
      },
      {
        envVar: 'GOOGLE_CLIENT_ID',
        label: 'Google Sign-In OAuth 2.0 Client ID',
        requiredLevel: 'required_for_google_signin',
        configured:
          isConfigured(process.env.GOOGLE_CLIENT_ID, 'MY_GOOGLE_CLIENT_ID') ||
          isConfigured(process.env.OAUTH_CLIENT_ID, 'MY_OAUTH_CLIENT_ID'),
        usedBy: [
          'GET /api/auth/google-config',
          'POST /api/auth/google',
        ],
        howToObtain:
          'Google Cloud Console -> APIs & Services -> Credentials -> Create OAuth 2.0 Client ID (Web application) -> Add your app origin (APP_URL / http://localhost:3000) under Authorized JavaScript origins.',
        whereToDeploy: [
          'AI Studio: Settings > Secrets -> GOOGLE_CLIENT_ID',
          'Cloud Run: Variables & Secrets -> GOOGLE_CLIENT_ID',
          'Local Dev: Add GOOGLE_CLIENT_ID=... inside .env',
        ],
      },
      {
        envVar: 'SESSION_SECRET',
        label: 'JWT Session Signing Secret',
        requiredLevel: 'recommended',
        configured: Boolean(process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16),
        usedBy: ['Bearer JWT signing & verification across all authenticated routes'],
        howToObtain:
          'Generate a random 32+ character secret string (e.g. `openssl rand -hex 32`) so signed sessions survive server restarts.',
        whereToDeploy: [
          'AI Studio: Settings > Secrets -> SESSION_SECRET',
          'Cloud Run: Variables & Secrets -> SESSION_SECRET',
          'Local Dev: Add SESSION_SECRET=... inside .env',
        ],
      },
      {
        envVar: 'MANAGEMENT_ADMIN_PASSCODE',
        label: 'Internal Management Console Passcode',
        requiredLevel: 'optional',
        configured: isConfigured(process.env.MANAGEMENT_ADMIN_PASSCODE),
        usedBy: ['POST /api/auth/management-login'],
        howToObtain:
          'Optional server-side passphrase. If left unset, claim your Management Admin account directly on first visit inside the Management tab.',
        whereToDeploy: [
          'AI Studio: Settings > Secrets -> MANAGEMENT_ADMIN_PASSCODE',
          'Cloud Run: Variables & Secrets -> MANAGEMENT_ADMIN_PASSCODE',
          'Local Dev: Add MANAGEMENT_ADMIN_PASSCODE=... inside .env',
        ],
      },
      {
        envVar: 'OUTREACH_EMAIL_WEBHOOK_URL',
        label: 'Automated Outreach Email Webhook URL',
        requiredLevel: 'optional',
        configured: isConfigured(process.env.OUTREACH_EMAIL_WEBHOOK_URL),
        usedBy: ['POST /api/outreach/run (live email dispatch)'],
        howToObtain:
          'Public HTTPS webhook endpoint (e.g. Postmark, SendGrid, Resend, or Make/Zapier trigger). Private/loopback IPs are blocked for SSRF protection.',
        whereToDeploy: [
          'AI Studio: Settings > Secrets -> OUTREACH_EMAIL_WEBHOOK_URL',
          'Cloud Run: Variables & Secrets -> OUTREACH_EMAIL_WEBHOOK_URL',
          'Local Dev: Add OUTREACH_EMAIL_WEBHOOK_URL=https://... inside .env',
        ],
      },
      {
        envVar: 'OUTREACH_VOICE_WEBHOOK_URL',
        label: 'Automated AI Voice Call Webhook URL',
        requiredLevel: 'optional',
        configured: isConfigured(process.env.OUTREACH_VOICE_WEBHOOK_URL),
        usedBy: ['POST /api/outreach/run (live outbound AI voice pitch dispatch)'],
        howToObtain:
          'Public HTTPS webhook endpoint (e.g. Twilio, Vapi, Bland, or Retell outbound agent webhook). Private/loopback IPs are blocked.',
        whereToDeploy: [
          'AI Studio: Settings > Secrets -> OUTREACH_VOICE_WEBHOOK_URL',
          'Cloud Run: Variables & Secrets -> OUTREACH_VOICE_WEBHOOK_URL',
          'Local Dev: Add OUTREACH_VOICE_WEBHOOK_URL=https://... inside .env',
        ],
      },
      {
        envVar: 'APP_URL',
        label: 'Hosted Application URL',
        requiredLevel: 'runtime',
        configured: isConfigured(process.env.APP_URL, 'MY_APP_URL'),
        usedBy: ['Google Sign-In origin checks & OpenAPI server callbacks'],
        howToObtain:
          'Automatically injected in AI Studio & Cloud Run. Set locally in .env if running behind a custom domain or reverse proxy.',
        whereToDeploy: [
          'AI Studio / Cloud Run: Auto-injected at runtime',
          'Local Dev: Defaults to http://localhost:3000',
        ],
      },
    ];

    res.json({
      deploymentRule:
        'All API keys must be stored exclusively as server-side environment variables (AI Studio Settings > Secrets, Cloud Run Variables & Secrets, or local .env). Never embed API keys in frontend code.',
      keys,
    });
  });

  // OpenAPI 3.1 JSON Spec
  router.get('/docs/openapi.json', (req, res) => {
    const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'http';
    const host = req.headers['x-forwarded-host'] || req.get('host') || 'localhost:3000';
    res.json(buildOpenApiSpec(`${protocol}://${host}`));
  });

  // ---------------------------------------------------------------------------
  // Authentication & OAuth 2.0 PKCE Endpoints
  // ---------------------------------------------------------------------------
  router.get('/auth/management-status', (_req, res) => {
    res.json(authService.getManagementSetupStatus());
  });

  router.post('/auth/management-claim', (req, res) => {
    const schema = z.object({
      email: z.string().email(),
      name: z.string().min(2).max(80),
      passcode: z.string().min(8).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input.' });
      return;
    }

    try {
      const result = authService.claimFirstRunManagementAdmin(
        parsed.data.email,
        parsed.data.name,
        parsed.data.passcode
      );
      recordAuditLog(db, {
        tenantId: 'tenant_siteworks_hq',
        actorId: result.user.userId,
        actorRole: 'management_admin',
        action: 'MANAGEMENT_ADMIN_CLAIMED',
        resourceType: 'auth',
        resourceId: result.user.email,
        ipAddress: req.ip || 'unknown',
        status: 'success',
        latencyMs: req.requestStartMs ? performance.now() - req.requestStartMs : 0,
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(409).json({ error: err instanceof Error ? err.message : 'Unable to claim admin.' });
    }
  });

  router.post('/auth/management-login', (req, res) => {
    const schema = z.object({
      email: z.string().email(),
      passcode: z.string().min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid email and passcode required.' });
      return;
    }

    try {
      const result = authService.loginManagementAdmin(parsed.data.email, parsed.data.passcode);
      recordAuditLog(db, {
        tenantId: 'tenant_siteworks_hq',
        actorId: result.user.userId,
        actorRole: 'management_admin',
        action: 'MANAGEMENT_LOGIN',
        resourceType: 'auth',
        resourceId: result.user.email,
        ipAddress: req.ip || 'unknown',
        status: 'success',
        latencyMs: req.requestStartMs ? performance.now() - req.requestStartMs : 0,
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Login failed.';
      res.status(msg === 'ADMIN_NOT_CLAIMED' ? 412 : 401).json({ error: msg });
    }
  });

  router.post('/auth/register', (req, res) => {
    const schema = z.object({
      email: z.string().email(),
      name: z.string().min(2).max(80),
      companyName: z.string().min(2).max(120),
      password: z.string().min(8).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid registration data.' });
      return;
    }

    try {
      const result = authService.registerBusinessOwner(parsed.data);
      recordAuditLog(db, {
        tenantId: result.tenantId,
        actorId: result.user.userId,
        actorRole: 'business_owner',
        action: 'BUSINESS_OWNER_REGISTERED',
        resourceType: 'tenant',
        resourceId: result.tenantId,
        ipAddress: req.ip || 'unknown',
        status: 'success',
        latencyMs: req.requestStartMs ? performance.now() - req.requestStartMs : 0,
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(409).json({ error: err instanceof Error ? err.message : 'Registration failed.' });
    }
  });

  router.post('/auth/login', (req, res) => {
    const schema = z.object({
      email: z.string().email(),
      password: z.string().min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid email and password required.' });
      return;
    }

    try {
      const result = authService.loginBusinessOwner(parsed.data.email, parsed.data.password);
      recordAuditLog(db, {
        tenantId: result.user.tenantId,
        actorId: result.user.userId,
        actorRole: result.user.role,
        action: 'USER_LOGIN',
        resourceType: 'auth',
        resourceId: result.user.userId,
        ipAddress: req.ip || 'unknown',
        status: 'success',
        latencyMs: req.requestStartMs ? performance.now() - req.requestStartMs : 0,
      });
      res.json(result);
    } catch (err) {
      res.status(401).json({ error: err instanceof Error ? err.message : 'Invalid credentials.' });
    }
  });

  router.post('/oauth/authorize', (req, res) => {
    const schema = z.object({
      clientId: z.string().min(2),
      redirectUri: z.string().min(4),
      email: z.string().email(),
      name: z.string().min(2).max(80),
      companyName: z.string().max(120).optional(),
      codeChallenge: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid OAuth authorize request.' });
      return;
    }

    try {
      const code = authService.createOAuthAuthorizationCode(parsed.data);
      res.json({ code, state: req.body.state || null });
    } catch (err) {
      res.status(403).json({ error: err instanceof Error ? err.message : 'OAuth authorization failed.' });
    }
  });

  router.post('/oauth/token', (req, res) => {
    const schema = z.object({
      code: z.string().min(6),
      clientId: z.string().min(2),
      codeVerifier: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid token exchange payload.' });
      return;
    }

    try {
      const tokenPayload = authService.exchangeOAuthCode(parsed.data);
      recordAuditLog(db, {
        tenantId: tokenPayload.user.tenantId,
        actorId: tokenPayload.user.userId,
        actorRole: tokenPayload.user.role,
        action: 'OAUTH_TOKEN_ISSUED',
        resourceType: 'auth',
        resourceId: tokenPayload.user.userId,
        ipAddress: req.ip || 'unknown',
        status: 'success',
      });
      res.json(tokenPayload);
    } catch (err) {
      res.status(401).json({ error: err instanceof Error ? err.message : 'Token exchange failed.' });
    }
  });

  router.get('/auth/google-config', (_req, res) => {
    const clientId = authService.getGoogleClientId();
    res.json({
      configured: Boolean(clientId),
      clientId,
    });
  });

  router.post('/auth/google', async (req, res) => {
    const schema = z.object({
      credential: z.string().min(20).max(8192),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid Google ID token credential is required.' });
      return;
    }

    try {
      const result = await authService.signInWithGoogleCredential(parsed.data.credential);
      recordAuditLog(db, {
        tenantId: result.user.tenantId,
        actorId: result.user.userId,
        actorRole: result.user.role,
        action: 'GOOGLE_SIGNIN_SUCCESS',
        resourceType: 'auth',
        resourceId: result.user.userId,
        ipAddress: req.ip || 'unknown',
        status: 'success',
        latencyMs: req.requestStartMs ? performance.now() - req.requestStartMs : 0,
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      if (msg === 'GOOGLE_CLIENT_ID_NOT_CONFIGURED') {
        res.status(503).json({
          error: 'Google Sign-In requires GOOGLE_CLIENT_ID to be configured in Settings > Secrets.',
          code: 'GOOGLE_CLIENT_ID_NOT_CONFIGURED',
        });
        return;
      }
      res.status(401).json({ error: msg });
    }
  });

  router.get('/auth/me', requireAuth, (req, res) => {
    res.json({ user: req.auth });
  });

  // ---------------------------------------------------------------------------
  // Siteworks Prospect Pipeline & Companies House Search — Sub-100ms cached reads
  // ---------------------------------------------------------------------------
  router.get('/directory/listings', optionalAuth, async (req, res) => {
    const q = String(req.query.q ?? '').trim().toLowerCase();
    const category = String(req.query.category ?? '').trim();
    const city = String(req.query.city ?? '').trim();
    const tenantScope = req.query.mine === 'true' && req.auth ? req.auth.tenantId : 'public';

    const cacheKey = `dir:list:${tenantScope}:${q}:${category}:${city}`;
    const { data, cacheStatus, latencyMs } = await cache.getOrLoad(tenantScope, cacheKey, () => {
      let sql = `
        SELECT id, tenant_id, name, slug, industry, category, city, postcode, address,
               phone, email, website_url, description, services_json, opening_hours,
               rating, review_count, verified, image_url, firstreceive_enabled,
               signupify_enabled, intobill_enabled, preview_views, status, created_at
        FROM businesses
        WHERE status = 'published'
      `;
      const params: unknown[] = [];

      if (tenantScope !== 'public') {
        sql += ' AND tenant_id = ?';
        params.push(tenantScope);
      }
      if (category && category !== 'All') {
        sql += ' AND category = ?';
        params.push(category);
      }
      if (city && city !== 'All') {
        sql += ' AND LOWER(city) = LOWER(?)';
        params.push(city);
      }
      if (q) {
        sql +=
          ' AND (LOWER(name) LIKE ? OR LOWER(industry) LIKE ? OR LOWER(description) LIKE ? OR LOWER(city) LIKE ? OR LOWER(services_json) LIKE ?)';
        const like = `%${q}%`;
        params.push(like, like, like, like, like);
      }
      sql += ' ORDER BY (CASE WHEN website_url IS NULL THEN 0 ELSE 1 END) ASC, preview_views DESC, rating DESC';
      return db.prepare(sql).all(...params);
    });

    res.setHeader('X-Cache', cacheStatus);
    res.setHeader('X-Response-Time-Ms', String(latencyMs));
    res.json({ listings: data, meta: { cacheStatus, latencyMs, count: data.length } });
  });

  router.post('/directory/listings/:id/track-view', (req, res) => {
    const info = db
      .prepare('UPDATE businesses SET preview_views = preview_views + 1 WHERE id = ?')
      .run(req.params.id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Prospect not found.' });
      return;
    }
    cache.invalidateTenant('public');
    const updated = db
      .prepare('SELECT id, preview_views FROM businesses WHERE id = ?')
      .get(req.params.id);
    res.json(updated);
  });

  router.post('/directory/listings', requireAuth, (req, res) => {
    const schema = z.object({
      name: z.string().min(2).max(120),
      industry: z.string().min(2).max(100),
      category: z.string().min(2).max(80),
      city: z.string().min(2).max(80),
      postcode: z.string().min(2).max(20),
      address: z.string().min(4).max(200),
      phone: z.string().min(6).max(30),
      email: z.string().email(),
      websiteUrl: z.string().url().optional().or(z.literal('')),
      description: z.string().min(10).max(1000),
      services: z.array(z.string().min(2).max(60)).min(1).max(8),
      openingHours: z.string().min(3).max(80),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid prospect entry.' });
      return;
    }

    const auth = req.auth!;
    const listingId = `biz_${crypto.randomUUID().slice(0, 10)}`;
    const slug = `${parsed.data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}-${crypto.randomBytes(2).toString('hex')}`;
    const now = new Date().toISOString();

    const job = writeQueue.enqueue(auth.tenantId, 'CREATE_PROSPECT_ENTRY', () => {
      db.prepare(`
        INSERT INTO businesses (
          id, tenant_id, owner_user_id, name, slug, industry, category, city, postcode,
          address, phone, email, website_url, description, services_json, opening_hours,
          rating, review_count, verified, image_url, firstreceive_enabled, signupify_enabled,
          intobill_enabled, preview_views, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 5.0, 1, 1, NULL, 1, 1, 1, 0, 'published', ?, ?)
      `).run(
        listingId,
        auth.tenantId,
        auth.userId,
        parsed.data.name,
        slug,
        parsed.data.industry,
        parsed.data.category,
        parsed.data.city,
        parsed.data.postcode,
        parsed.data.address,
        parsed.data.phone,
        parsed.data.email,
        parsed.data.websiteUrl || null,
        parsed.data.description,
        JSON.stringify(parsed.data.services),
        parsed.data.openingHours,
        now,
        now
      );

      cache.invalidateTenant('public');
      cache.invalidateTenant(auth.tenantId);

      recordAuditLog(db, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        actorRole: auth.role,
        action: 'PROSPECT_CREATED',
        resourceType: 'business',
        resourceId: listingId,
        ipAddress: req.ip || 'unknown',
        status: 'success',
      });

      return { listingId, slug };
    });

    res.status(202).json({
      message: 'Prospect queued for asynchronous pipeline registration.',
      listingId,
      job,
    });
  });

  // FirstReceive AI Receptionist System Only
  router.post('/directory/listings/:id/enquiry', async (req, res) => {
    const schema = z.object({
      visitorName: z.string().min(2).max(80),
      visitorContact: z.string().min(4).max(120),
      message: z.string().min(5).max(800),
      estimatedValueGbp: z.number().min(0).max(500000).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid enquiry details.' });
      return;
    }

    const biz = db
      .prepare('SELECT * FROM businesses WHERE id = ?')
      .get(req.params.id) as
      | {
          id: string;
          tenant_id: string;
          name: string;
          industry: string;
          city: string;
          opening_hours: string;
          services_json: string;
        }
      | undefined;

    if (!biz) {
      res.status(404).json({ error: 'Business prospect not found.' });
      return;
    }

    try {
      const activeExp = harnessEngine.getActiveExperience('firstreceive_receptionist');
      const aiReply = await generateFirstReceiveReply(
        biz,
        parsed.data.visitorName,
        parsed.data.message,
        activeExp.system_prompt
      );

      const enquiryId = `enq_${crypto.randomUUID().slice(0, 10)}`;
      const now = new Date().toISOString();
      const estVal = parsed.data.estimatedValueGbp ?? 320;

      writeQueue.enqueue(biz.tenant_id, 'RECORD_FIRSTRECEIVE_RECEPTIONIST', () => {
        db.prepare(`
          INSERT INTO business_enquiries (
            id, tenant_id, business_id, visitor_name, visitor_contact, message,
            channel, ai_reply, estimated_value_gbp, status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'firstreceive_receptionist', ?, ?, 'actioned', ?)
        `).run(
          enquiryId,
          biz.tenant_id,
          biz.id,
          parsed.data.visitorName,
          parsed.data.visitorContact,
          parsed.data.message,
          aiReply,
          estVal,
          now
        );

        recordAuditLog(db, {
          tenantId: biz.tenant_id,
          actorId: parsed.data.visitorContact,
          actorRole: 'visitor',
          action: 'FIRSTRECEIVE_RECEPTIONIST_ACTIONED',
          resourceType: 'enquiry',
          resourceId: enquiryId,
          ipAddress: req.ip || 'unknown',
          status: 'success',
          metadata: { businessId: biz.id, estimatedValueGbp: estVal },
        });
      });

      res.status(201).json({
        enquiryId,
        businessName: biz.name,
        aiReply,
        capturedBy: 'firstreceive.com (receptionist)',
        nextStep: 'signupify.io instant onboarding slot reserved',
      });
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error
            ? err.message
            : 'FirstReceive Receptionist failed to generate a response.',
      });
    }
  });

  // ---------------------------------------------------------------------------
  // UK Companies House API Search (Filter No-Website Companies) & AI Outreach Agent
  // ---------------------------------------------------------------------------
  router.get('/companies-house/search', optionalAuth, async (req, res) => {
    const q = String(req.query.q ?? '').trim();
    if (q.length < 2) {
      res.status(400).json({ error: 'Provide an industry, SIC code, or company query (at least 2 characters).' });
      return;
    }

    const location = String(req.query.location ?? '').trim() || undefined;
    const onlyWithoutWebsite = String(req.query.onlyWithoutWebsite ?? 'false') === 'true';
    const maxResults = Math.min(
      500,
      Math.max(20, Number(req.query.maxResults || req.query.itemsPerPage) || 150)
    );
    const cacheKey = `ch:search:${q.toLowerCase()}:${(location || 'uk').toLowerCase()}:${onlyWithoutWebsite}:${maxResults}`;

    try {
      const { data, cacheStatus, latencyMs } = await cache.getOrLoad(
        'public',
        cacheKey,
        () =>
          searchCompaniesHouse(db, {
            query: q,
            location,
            maxResults,
            onlyWithoutWebsite,
          }),
        60_000
      );

      res.setHeader('X-Cache', cacheStatus);
      res.setHeader('X-Response-Time-Ms', String(latencyMs));
      res.json({ ...data, meta: { cacheStatus, latencyMs } });
    } catch (err) {
      if (err instanceof CompaniesHouseConfigError) {
        res.status(503).json({ error: err.message, code: 'COMPANIES_HOUSE_NOT_CONFIGURED' });
        return;
      }
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Companies House search failed.',
      });
    }
  });

  router.get('/outreach/campaigns', requireAuth, async (req, res) => {
    const auth = req.auth!;
    const cacheKey = `outreach:${auth.role === 'management_admin' ? 'all' : auth.tenantId}`;
    const { data, cacheStatus, latencyMs } = await cache.getOrLoad(auth.tenantId, cacheKey, () => {
      if (auth.role === 'management_admin') {
        return db.prepare('SELECT * FROM outreach_campaigns ORDER BY created_at DESC LIMIT 50').all();
      }
      return db
        .prepare('SELECT * FROM outreach_campaigns WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 50')
        .all(auth.tenantId);
    });

    res.setHeader('X-Cache', cacheStatus);
    res.setHeader('X-Response-Time-Ms', String(latencyMs));
    res.json({ campaigns: data, meta: { cacheStatus, latencyMs } });
  });

  router.post('/outreach/run', requireAuth, async (req, res) => {
    const schema = z.object({
      companyNumber: z.string().min(2).max(24),
      companyName: z.string().min(2).max(160),
      industry: z.string().min(2).max(120).default('UK Local Services'),
      city: z.string().min(2).max(80).default('London'),
      addressSnippet: z.string().min(2).max(240).default('United Kingdom'),
      sicCodes: z.array(z.string()).optional(),
      hasWebsite: z.boolean().default(false),
      recipientEmail: z.string().email().optional().or(z.literal('')),
      recipientPhone: z.string().min(6).max(32).optional().or(z.literal('')),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid outreach payload.' });
      return;
    }

    try {
      const result = await runCompanyOutreachPipeline(
        { db, cache, harnessEngine },
        req.auth!,
        {
          ...parsed.data,
          recipientEmail: parsed.data.recipientEmail || undefined,
          recipientPhone: parsed.data.recipientPhone || undefined,
        },
        req.ip || 'unknown'
      );
      res.status(201).json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Automated outreach failed.';
      res.status(msg.includes('already has an active website') ? 409 : 502).json({ error: msg });
    }
  });

  // ---------------------------------------------------------------------------
  // Business Onboarding & Revenue Recovery (FirstReceive Receptionist + Signupify + IntoBill)
  // ---------------------------------------------------------------------------
  router.get('/onboarding/profiles', requireAuth, async (req, res) => {
    const auth = req.auth!;
    const cacheKey = `onboarding:${auth.role === 'management_admin' ? 'all' : auth.tenantId}`;
    const { data, cacheStatus, latencyMs } = await cache.getOrLoad(auth.tenantId, cacheKey, () => {
      if (auth.role === 'management_admin') {
        return db.prepare('SELECT * FROM onboarding_profiles ORDER BY created_at DESC LIMIT 50').all();
      }
      return db
        .prepare('SELECT * FROM onboarding_profiles WHERE tenant_id = ? ORDER BY created_at DESC')
        .all(auth.tenantId);
    });

    res.setHeader('X-Cache', cacheStatus);
    res.setHeader('X-Response-Time-Ms', String(latencyMs));
    res.json({ profiles: data, meta: { cacheStatus, latencyMs } });
  });

  router.post('/onboarding/analyze', requireAuth, async (req, res) => {
    const schema = z.object({
      companyName: z.string().min(2).max(120),
      industry: z.string().min(2).max(100),
      city: z.string().min(2).max(80),
      monthlyEnquiries: z.number().int().min(1).max(100000),
      missedEnquiriesPct: z.number().min(0).max(100),
      avgJobValueGbp: z.number().min(10).max(500000),
      invoicingDelayDays: z.number().int().min(0).max(180),
      signupDropOffPct: z.number().min(0).max(100),
      hasWebsite: z.boolean(),
      goals: z.array(z.string()).default(['Recover missed enquiries', 'Automate billing']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid onboarding input.' });
      return;
    }

    const auth = req.auth!;
    const report = calculateRevenueRecovery(parsed.data);

    let aiPlaybooks: string[] = [];
    try {
      const exp = harnessEngine.getActiveExperience('revenue_onboarding');
      aiPlaybooks = await generateOnboardingAIPlan(
        parsed.data.companyName,
        parsed.data.industry,
        report.totalRecoverableMonthlyGbp,
        exp.system_prompt
      );
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error
            ? err.message
            : 'Unable to generate AI onboarding playbook via Gemini.',
      });
      return;
    }

    const profileId = `onb_${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date().toISOString();

    const job = writeQueue.enqueue(auth.tenantId, 'SAVE_ONBOARDING_PROFILE', () => {
      db.prepare(`
        INSERT INTO onboarding_profiles (
          id, tenant_id, business_id, user_id, company_name, industry, city,
          monthly_enquiries, missed_enquiries_pct, avg_job_value_gbp, invoicing_delay_days,
          signup_drop_off_pct, has_website, goals_json, recovered_monthly_gbp,
          recommendations_json, automation_status, created_at
        ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)
      `).run(
        profileId,
        auth.tenantId,
        auth.userId,
        parsed.data.companyName,
        parsed.data.industry,
        parsed.data.city,
        parsed.data.monthlyEnquiries,
        parsed.data.missedEnquiriesPct,
        parsed.data.avgJobValueGbp,
        parsed.data.invoicingDelayDays,
        parsed.data.signupDropOffPct,
        parsed.data.hasWebsite ? 1 : 0,
        JSON.stringify(parsed.data.goals),
        report.totalRecoverableMonthlyGbp,
        JSON.stringify({ report, aiPlaybooks }),
        now
      );

      cache.invalidateTenant(auth.tenantId);
      recordAuditLog(db, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        actorRole: auth.role,
        action: 'ONBOARDING_AUTOMATIONS_ACTIVATED',
        resourceType: 'onboarding_profile',
        resourceId: profileId,
        ipAddress: req.ip || 'unknown',
        status: 'success',
        metadata: { recoveredMonthlyGbp: report.totalRecoverableMonthlyGbp },
      });

      return { profileId };
    });

    res.status(202).json({
      profileId,
      report,
      aiPlaybooks,
      job,
    });
  });

  // Full Website Delivery Showcase (1-page scroll, 2-5 pages, 5-10 pages by industry)
  router.get('/builder/showcase', optionalAuth, async (req, res) => {
    const auth = req.auth;
    const scope = auth ? (auth.role === 'management_admin' ? 'all' : auth.tenantId) : 'public';
    const { data, cacheStatus, latencyMs } = await cache.getOrLoad(scope, `showcase:${scope}`, () => {
      const curated = CURATED_FULL_WEBSITE_SEEDS.map((seed) => {
        const tierMeta = getTierMetadata(seed.websiteTier);
        const bundle = buildTransferableCodebase({
          businessName: seed.businessName,
          industry: seed.industry,
          city: seed.city,
          tone: seed.tone,
          heroHeadline: seed.heroHeadline,
          heroSubheadline: seed.heroSubheadline,
          sections: seed.sections,
          videoStoryboard: seed.videoStoryboard,
          websiteTier: seed.websiteTier,
          heroImageUrl: seed.heroImageUrl,
          qaReview: seed.qaReview,
          metarialAdPlan: seed.metarialAdPlan,
        });
        return {
          id: seed.id,
          business_name: seed.businessName,
          industry: seed.industry,
          city: seed.city,
          websiteTier: seed.websiteTier,
          tierLabel: tierMeta.label,
          tierSummary: tierMeta.summary,
          pageCount: bundle.pageCount,
          hero_headline: seed.heroHeadline,
          hero_subheadline: seed.heroSubheadline,
          videoDurationSec: seed.videoStoryboard.durationSec,
          isCustomBuild: false,
          bundle,
        };
      });

      const customBuilds = auth
        ? (
            (auth.role === 'management_admin'
              ? db.prepare('SELECT * FROM website_builds ORDER BY created_at DESC LIMIT 25').all()
              : db
                  .prepare('SELECT * FROM website_builds WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 25')
                  .all(auth.tenantId)) as Array<{
              id: string;
              business_name: string;
              industry: string;
              city: string;
              hero_headline: string;
              hero_subheadline: string;
              video_duration_sec: number;
              transfer_bundle_json: string;
            }>
          ).flatMap((b) => {
            try {
              const parsedBundle = JSON.parse(b.transfer_bundle_json) as ReturnType<typeof buildTransferableCodebase>;
              const tier: WebsiteTier =
                parsedBundle.websiteTier || recommendWebsiteTierForIndustry(b.industry);
              const tierMeta = getTierMetadata(tier);
              return [
                {
                  id: b.id,
                  business_name: b.business_name,
                  industry: b.industry,
                  city: b.city,
                  websiteTier: tier,
                  tierLabel: tierMeta.label,
                  tierSummary: tierMeta.summary,
                  pageCount: parsedBundle.pageCount || (tier === 'one_page' ? 1 : parsedBundle.pages?.length || 4),
                  hero_headline: b.hero_headline,
                  hero_subheadline: b.hero_subheadline,
                  videoDurationSec: b.video_duration_sec,
                  isCustomBuild: true,
                  bundle: parsedBundle,
                },
              ];
            } catch {
              return [];
            }
          })
        : [];

      return [...customBuilds, ...curated];
    });

    res.setHeader('X-Cache', cacheStatus);
    res.setHeader('X-Response-Time-Ms', String(latencyMs));
    res.json({ websites: data, meta: { cacheStatus, latencyMs } });
  });

  // ---------------------------------------------------------------------------
  // Automated Website Builder & 3-5s Video Studio (Management-Only Sales)
  // ---------------------------------------------------------------------------
  router.get('/builder/builds', requireAuth, async (req, res) => {
    const auth = req.auth!;
    const cacheKey = `builds:${auth.role === 'management_admin' ? 'all' : auth.tenantId}`;
    const { data, cacheStatus, latencyMs } = await cache.getOrLoad(auth.tenantId, cacheKey, () => {
      if (auth.role === 'management_admin') {
        return db.prepare('SELECT * FROM website_builds ORDER BY created_at DESC LIMIT 50').all();
      }
      return db
        .prepare('SELECT * FROM website_builds WHERE tenant_id = ? ORDER BY created_at DESC')
        .all(auth.tenantId);
    });

    res.setHeader('X-Cache', cacheStatus);
    res.setHeader('X-Response-Time-Ms', String(latencyMs));
    res.json({ builds: data, meta: { cacheStatus, latencyMs } });
  });

  router.post('/builder/generate', requireAuth, async (req, res) => {
    const schema = z.object({
      businessName: z.string().min(2).max(120),
      industry: z.string().min(2).max(100),
      city: z.string().min(2).max(80),
      tone: z.string().min(2).max(60).default('Modern & High-Converting'),
      highlights: z.string().max(400).default(''),
      existingWebsiteUrl: z.string().max(240).optional(),
      websiteTier: z.enum(['auto', 'one_page', 'two_to_five', 'five_to_ten']).default('auto'),
      businessId: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid website builder input.' });
      return;
    }

    const auth = req.auth!;
    try {
      const builderExp = harnessEngine.getActiveExperience('website_builder');
      const videoExp = harnessEngine.getActiveExperience('video_director');

      const generated = await generateWebsiteAndVideoBlueprint(
        parsed.data,
        builderExp.system_prompt,
        videoExp.system_prompt
      );

      const buildId = `bld_${crypto.randomUUID().slice(0, 10)}`;
      const now = new Date().toISOString();
      const socialFormats = ['16:9 Website Hero', '9:16 TikTok / Reels / YouTube Shorts', '1:1 Instagram Feed'];

      const transferBundle = buildTransferableCodebase({
        businessName: parsed.data.businessName,
        industry: parsed.data.industry,
        city: parsed.data.city,
        tone: parsed.data.tone,
        heroHeadline: generated.heroHeadline,
        heroSubheadline: generated.heroSubheadline,
        sections: generated.sections,
        videoStoryboard: generated.videoStoryboard,
        websiteTier: generated.websiteTier,
        pages: generated.pages,
        qaReview: generated.qaReview,
        metarialAdPlan: generated.metarialAdPlan,
      });

      db.prepare(`
        INSERT INTO website_builds (
          id, tenant_id, business_id, requested_by_user_id, business_name, industry, city, tone,
          hero_headline, hero_subheadline, sections_json, video_storyboard_json, video_duration_sec,
          social_formats_json, transfer_bundle_json, sale_status, sale_price_gbp, approved_by_admin_id,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_management_review', NULL, NULL, ?, ?)
      `).run(
        buildId,
        auth.tenantId,
        parsed.data.businessId || null,
        auth.userId,
        parsed.data.businessName,
        parsed.data.industry,
        parsed.data.city,
        parsed.data.tone,
        generated.heroHeadline,
        generated.heroSubheadline,
        JSON.stringify(generated.sections),
        JSON.stringify(generated.videoStoryboard),
        generated.videoStoryboard.durationSec,
        JSON.stringify(socialFormats),
        JSON.stringify(transferBundle),
        now,
        now
      );

      cache.invalidateTenant(auth.tenantId);
      cache.invalidateTenant('tenant_siteworks_hq');

      recordAuditLog(db, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        actorRole: auth.role,
        action: 'WEBSITE_AND_VIDEO_GENERATED',
        resourceType: 'website_build',
        resourceId: buildId,
        ipAddress: req.ip || 'unknown',
        status: 'success',
        latencyMs: req.requestStartMs ? performance.now() - req.requestStartMs : 0,
        metadata: { industry: parsed.data.industry, durationSec: generated.videoStoryboard.durationSec },
      });

      const savedBuild = db.prepare('SELECT * FROM website_builds WHERE id = ?').get(buildId);
      res.status(201).json({ build: savedBuild });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Website & Video generation failed.',
      });
    }
  });

  // Strictly Management-Only commercial sale & deployment endpoint (ZERO external/agency access)
  router.post(
    '/builder/:id/sell',
    requireAuth,
    requireRole(db, 'management_admin'),
    (req, res) => {
      const schema = z.object({
        saleStatus: z.enum(['approved_for_sale', 'sold_deployed']),
        salePriceGbp: z.number().min(100).max(250000),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid sale update.' });
        return;
      }

      const build = db
        .prepare('SELECT id, tenant_id, business_name FROM website_builds WHERE id = ?')
        .get(req.params.id) as { id: string; tenant_id: string; business_name: string } | undefined;

      if (!build) {
        res.status(404).json({ error: 'Website build not found.' });
        return;
      }

      const now = new Date().toISOString();
      db.prepare(`
        UPDATE website_builds
        SET sale_status = ?, sale_price_gbp = ?, approved_by_admin_id = ?, updated_at = ?
        WHERE id = ?
      `).run(parsed.data.saleStatus, parsed.data.salePriceGbp, req.auth!.userId, now, build.id);

      cache.invalidateTenant(build.tenant_id);
      cache.invalidateTenant('tenant_siteworks_hq');

      recordAuditLog(db, {
        tenantId: build.tenant_id,
        actorId: req.auth!.userId,
        actorRole: 'management_admin',
        action: 'MANAGEMENT_WEBSITE_SALE_UPDATED',
        resourceType: 'website_build',
        resourceId: build.id,
        ipAddress: req.ip || 'unknown',
        status: 'success',
        metadata: {
          saleStatus: parsed.data.saleStatus,
          salePriceGbp: parsed.data.salePriceGbp,
        },
      });

      const updated = db.prepare('SELECT * FROM website_builds WHERE id = ?').get(build.id);
      res.json({ build: updated });
    }
  );

  // Download complete transferable web-builder HTML/CSS/JS codebase bundle
  router.get('/builder/:id/transfer-script', requireAuth, (req, res) => {
    const build = db
      .prepare('SELECT * FROM website_builds WHERE id = ?')
      .get(req.params.id) as
      | { id: string; tenant_id: string; business_name: string; transfer_bundle_json: string }
      | undefined;

    if (!build) {
      res.status(404).json({ error: 'Website build not found.' });
      return;
    }
    if (!enforceTenantAccess(req.auth!, build.tenant_id)) {
      res.status(403).json({ error: 'Tenant isolation check failed.' });
      return;
    }

    res.json({
      buildId: build.id,
      fileName: `${build.business_name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-siteworks-codebase.json`,
      bundle: JSON.parse(build.transfer_bundle_json),
    });
  });

  // ---------------------------------------------------------------------------
  // Google Research Harness2 Engine Routes (Management Oversight)
  // ---------------------------------------------------------------------------
  router.get('/harness2/state', requireAuth, (_req, res) => {
    res.json({
      experiences: harnessEngine.listExperienceLibrary(),
      recentRuns: harnessEngine.listRecentRuns(20),
    });
  });

  router.post(
    '/harness2/optimize',
    requireAuth,
    requireRole(db, 'management_admin'),
    async (req, res) => {
      const schema = z.object({
        agentName: z.enum([
          'website_builder',
          'video_director',
          'revenue_onboarding',
          'firstreceive_receptionist',
          'outreach_agent',
        ]),
        useLiveModel: z.boolean().default(true),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid Harness2 agent name.' });
        return;
      }

      try {
        const result = await harnessEngine.runRecursiveCycle({
          tenantId: req.auth!.tenantId,
          agentName: parsed.data.agentName,
          useLiveModel: parsed.data.useLiveModel,
        });

        recordAuditLog(db, {
          tenantId: req.auth!.tenantId,
          actorId: req.auth!.userId,
          actorRole: 'management_admin',
          action: 'HARNESS2_RECURSIVE_CYCLE',
          resourceType: 'harness_agent',
          resourceId: parsed.data.agentName,
          ipAddress: req.ip || 'unknown',
          status: 'success',
          metadata: { adopted: result.adopted, composedId: result.composed?.id ?? null },
        });

        res.json(result);
      } catch (err) {
        res.status(502).json({
          error: err instanceof Error ? err.message : 'Harness2 optimization failed.',
        });
      }
    }
  );

  // ---------------------------------------------------------------------------
  // Audit Logs & Async Job Polling
  // ---------------------------------------------------------------------------
  router.get('/audit/logs', requireAuth, async (req, res) => {
    const auth = req.auth!;
    const cacheKey = `audit:${auth.role === 'management_admin' ? 'all' : auth.tenantId}`;
    const { data, cacheStatus, latencyMs } = await cache.getOrLoad(
      auth.tenantId,
      cacheKey,
      () => {
        if (auth.role === 'management_admin') {
          return db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100').all();
        }
        return db
          .prepare('SELECT * FROM audit_logs WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 50')
          .all(auth.tenantId);
      },
      5_000
    );

    res.setHeader('X-Cache', cacheStatus);
    res.setHeader('X-Response-Time-Ms', String(latencyMs));
    res.json({ logs: data, cache: cache.getStats(), writeQueue: writeQueue.getMetrics() });
  });

  router.get('/jobs/:jobId', requireAuth, (req, res) => {
    const job = writeQueue.getJob(req.auth!.tenantId, String(req.params.jobId));
    if (!job) {
      res.status(404).json({ error: 'Job not found for your tenant.' });
      return;
    }
    res.json({ job });
  });

  return router;
}
