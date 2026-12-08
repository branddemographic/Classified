import { describe, expect, it } from 'vitest';
import { AuthService } from '../server/auth/authService.ts';
import { TenantCache } from '../server/cache/cacheLayer.ts';
import { createDatabase } from '../server/db/database.ts';
import { Harness2Engine } from '../server/harness2/harnessEngine.ts';
import { AsyncWriteQueue } from '../server/queue/writeQueue.ts';
import { createApiRouter } from '../server/routes/api.ts';
import { buildTransferableCodebase } from '../server/services/codebaseExporter.ts';
import {
  checkCompanyWebsitePresence,
  resolveIndustryFromQuery,
  searchCompaniesHouse,
  validateSafeOutboundUrl,
} from '../server/services/companiesHouseService.ts';
import { calculateRevenueRecovery } from '../server/services/revenueCalculator.ts';
import {
  recommendWebsiteTierForIndustry,
  resolveWebsiteTier,
} from '../server/services/websiteArchitecture.ts';
import express from 'express';
import crypto from 'node:crypto';
import http from 'node:http';

async function startTestServer() {
  const db = createDatabase(':memory:');
  const cache = new TenantCache(100, 10_000);
  const writeQueue = new AsyncWriteQueue(4, 100);
  const authService = new AuthService(db);
  const harnessEngine = new Harness2Engine(db);

  const app = express();
  app.use(express.json());
  app.use('/api', createApiRouter({ db, cache, writeQueue, authService, harnessEngine }));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    db,
    cache,
    writeQueue,
    authService,
    harnessEngine,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

describe('Siteworks Autonomous Website, Video & UK Outreach Suite', () => {
  it('enforces sub-100ms cached reads and tracks HIT/MISS correctly', async () => {
    const cache = new TenantCache(50, 10_000);
    const r1 = await cache.getOrLoad('tenant_a', 'prospects', () => ['biz1', 'biz2']);
    expect(r1.cacheStatus).toBe('MISS');
    expect(r1.latencyMs).toBeLessThan(100);

    const r2 = await cache.getOrLoad('tenant_a', 'prospects', () => ['should_not_run']);
    expect(r2.cacheStatus).toBe('HIT');
    expect(r2.data).toEqual(['biz1', 'biz2']);
    expect(r2.latencyMs).toBeLessThan(10);

    const r3 = await cache.getOrLoad('tenant_b', 'prospects', () => ['biz_b']);
    expect(r3.cacheStatus).toBe('MISS');
    expect(r3.data).toEqual(['biz_b']);
  });

  it('processes concurrent async write jobs without blocking', async () => {
    const queue = new AsyncWriteQueue(3, 50);
    const results: number[] = [];
    for (let i = 0; i < 6; i++) {
      queue.enqueue('tenant_1', 'TEST_WRITE', async () => {
        await new Promise((r) => setTimeout(r, 15));
        results.push(i);
        return i;
      });
    }
    await queue.flush();
    expect(results).toHaveLength(6);
    expect(queue.getMetrics().completed).toBe(6);
  });

  it('builds complete transferable HTML/CSS/JS codebase with Siteworks 3-5s hero video and receptionist-only FirstReceive', () => {
    const bundle = buildTransferableCodebase({
      businessName: 'Apex Roofing Co',
      industry: 'Commercial Roofing',
      city: 'Leeds',
      tone: 'Direct',
      heroHeadline: 'Rapid Roof Repairs Across Leeds',
      heroSubheadline: '24/7 FirstReceive receptionist, Signupify booking, and IntoBill invoicing.',
      sections: [{ id: 's1', type: 'services', title: 'Flat Roofing', body: 'Commercial EPDM & GRP systems.' }],
      videoStoryboard: {
        durationSec: 4,
        industryHook: 'Leak Stopped Today',
        palette: { primary: '#0F172A', accent: '#1D4ED8', highlight: '#F59E0B', text: '#F8FAFC' },
        scenes: [{ timeStart: 0, timeEnd: 4, headline: 'Leeds Roofing', subline: '24/7 Dispatch', motion: 'zoom-pan' }],
        socialCaptions: { youtubeShorts: 'YT', tiktok: 'TT', instagramReels: 'IG' },
      },
      qaReview: {
        passed: true,
        score: 96,
        checks: ['Mobile viewport check', 'FirstReceive widget verified', '3-5s hero loop active'],
      },
      metarialAdPlan: {
        headline: 'Commercial Roof Repairs in Leeds',
        primaryText: '24/7 rapid dispatch with automated FirstReceive booking.',
        targetAudience: 'Leeds Facility Managers 25-65',
        cta: 'Book Inspection',
      },
    });

    expect(bundle.managementOnlySale).toBe(true);
    expect(bundle.generator).toContain('Siteworks');
    expect(bundle.integrations.metarialAds).toBe('https://web.metarial.xyz');
    expect(bundle.qaReview?.passed).toBe(true);
    expect(bundle.qaReview?.score).toBe(96);
    expect(bundle.metarialAdPlan?.cta).toBe('Book Inspection');
    expect(bundle.files['index.html']).toContain('siteworks-hero-video');
    expect(bundle.files['index.html']).toContain('FirstReceive Receptionist');
    expect(bundle.files['index.html']).toContain('Signupify');
    expect(bundle.files['index.html']).toContain('IntoBill');
    expect(bundle.files['app.js']).toContain('__SITEWORKS_SITE__');
  });

  it('validates Google Sign-In claims, provisions tenant-isolated business owners, and blocks admin takeover', () => {
    const db = createDatabase(':memory:');
    const authService = new AuthService(db);
    const prevGoogleId = process.env.GOOGLE_CLIENT_ID;
    const prevOAuthId = process.env.OAUTH_CLIENT_ID;

    try {
      delete process.env.GOOGLE_CLIENT_ID;
      delete process.env.OAUTH_CLIENT_ID;
      expect(authService.getGoogleClientId()).toBeNull();

      process.env.GOOGLE_CLIENT_ID = 'siteworks-test-client.apps.googleusercontent.com';
      expect(authService.getGoogleClientId()).toBe('siteworks-test-client.apps.googleusercontent.com');

      const futureExp = Math.floor(Date.now() / 1000) + 3600;
      const provisioned = authService.verifyAndProvisionGoogleUser({
        aud: 'siteworks-test-client.apps.googleusercontent.com',
        iss: 'https://accounts.google.com',
        sub: 'google-sub-12345',
        email: 'founder@northstarplumbing.co.uk',
        email_verified: true,
        name: 'Alex Founder',
        exp: futureExp,
      });

      expect(provisioned.user.role).toBe('business_owner');
      expect(provisioned.user.email).toBe('founder@northstarplumbing.co.uk');
      expect(provisioned.user.tenantId).toMatch(/^tenant_/);
      expect(provisioned.token.split('.')).toHaveLength(3);

      // Re-authenticating reuses same tenant
      const secondSignIn = authService.verifyAndProvisionGoogleUser({
        aud: 'siteworks-test-client.apps.googleusercontent.com',
        iss: 'accounts.google.com',
        sub: 'google-sub-12345',
        email: 'founder@northstarplumbing.co.uk',
        email_verified: 'true',
        name: 'Alex Founder',
        exp: futureExp,
      });
      expect(secondSignIn.user.tenantId).toBe(provisioned.user.tenantId);

      // Rejects wrong audience
      expect(() =>
        authService.verifyAndProvisionGoogleUser({
          aud: 'wrong-client-id',
          iss: 'https://accounts.google.com',
          sub: 'sub-2',
          email: 'other@example.com',
          email_verified: true,
          exp: futureExp,
        })
      ).toThrow(/audience/);

      // Rejects unverified email
      expect(() =>
        authService.verifyAndProvisionGoogleUser({
          aud: 'siteworks-test-client.apps.googleusercontent.com',
          iss: 'https://accounts.google.com',
          sub: 'sub-3',
          email: 'unverified@example.com',
          email_verified: false,
          exp: futureExp,
        })
      ).toThrow(/not verified/);

      // Rejects expired token
      expect(() =>
        authService.verifyAndProvisionGoogleUser({
          aud: 'siteworks-test-client.apps.googleusercontent.com',
          iss: 'https://accounts.google.com',
          sub: 'sub-4',
          email: 'expired@example.com',
          email_verified: true,
          exp: Math.floor(Date.now() / 1000) - 60,
        })
      ).toThrow(/expired/);

      // Blocks management_admin account takeover via Google login
      authService.claimFirstRunManagementAdmin('admin@siteworks.local', 'Siteworks Admin', 'StrongPass!99');
      expect(() =>
        authService.verifyAndProvisionGoogleUser({
          aud: 'siteworks-test-client.apps.googleusercontent.com',
          iss: 'https://accounts.google.com',
          sub: 'sub-admin-attempt',
          email: 'admin@siteworks.local',
          email_verified: true,
          exp: futureExp,
        })
      ).toThrow(/Management admin accounts/);
    } finally {
      if (prevGoogleId === undefined) delete process.env.GOOGLE_CLIENT_ID;
      else process.env.GOOGLE_CLIENT_ID = prevGoogleId;
      if (prevOAuthId === undefined) delete process.env.OAUTH_CLIENT_ID;
      else process.env.OAUTH_CLIENT_ID = prevOAuthId;
    }
  });

  it('filters companies with existing websites and blocks SSRF outbound webhook URLs', async () => {
    const db = createDatabase(':memory:');
    const existingSiteCheck = await checkCompanyWebsitePresence(db, 'Aura Dental & Facial Studio', {
      skipNetworkProbe: true,
    });
    expect(existingSiteCheck.hasWebsite).toBe(true);

    const noSiteCheck = await checkCompanyWebsitePresence(db, 'Meridian Climate & HVAC', {
      skipNetworkProbe: true,
    });
    expect(noSiteCheck.hasWebsite).toBe(false);

    expect(() => validateSafeOutboundUrl('http://127.0.0.1:8080/hook')).toThrow();
    expect(() => validateSafeOutboundUrl('http://169.254.169.254/latest/meta-data')).toThrow();
    expect(() => validateSafeOutboundUrl('https://hooks.siteworks-client.example/outreach')).not.toThrow();
  });

  it('calculates FirstReceive Receptionist, Signupify, and IntoBill recovery accurately', () => {
    const report = calculateRevenueRecovery({
      companyName: 'Test Plumbing Co',
      industry: 'Plumbing',
      city: 'London',
      monthlyEnquiries: 100,
      missedEnquiriesPct: 30,
      avgJobValueGbp: 400,
      invoicingDelayDays: 21,
      signupDropOffPct: 20,
      hasWebsite: false,
      goals: [],
    });

    expect(report.missedEnquiriesPerMonth).toBe(30);
    expect(report.firstReceiveRecoveryGbp).toBeGreaterThan(0);
    expect(report.signupifyRecoveryGbp).toBeGreaterThan(0);
    expect(report.intoBillCashflowBoostGbp).toBeGreaterThan(0);
    expect(report.services.map((s) => s.provider)).toEqual([
      'firstreceive.com',
      'signupify.io',
      'intobill.com',
    ]);
  });

  it('runs Google Research Harness2 Propose-Probe-Compose loop on website_builder and outreach_agent', async () => {
    const db = createDatabase(':memory:');
    const engine = new Harness2Engine(db);
    const before = engine.getActiveExperience('outreach_agent');
    expect(before.version).toBe(1);

    const cycle = await engine.runRecursiveCycle({
      tenantId: 'tenant_siteworks_hq',
      agentName: 'outreach_agent',
      useLiveModel: false,
    });
    expect(cycle.adopted).toBe(true);
    expect(cycle.composed?.version).toBe(2);

    const after = engine.getActiveExperience('outreach_agent');
    expect(after.version).toBe(2);
    expect(after.probe_score).toBeGreaterThan(before.probe_score);
  });

  it('enforces RBAC, OAuth PKCE, Google Sign-In config guards, Companies House guard, and Management-only site sales', async () => {
    const srv = await startTestServer();
    const prevGoogleId = process.env.GOOGLE_CLIENT_ID;
    const prevOAuthId = process.env.OAUTH_CLIENT_ID;
    try {
      delete process.env.GOOGLE_CLIENT_ID;
      delete process.env.OAUTH_CLIENT_ID;

      const googleCfgRes = await fetch(`${srv.baseUrl}/api/auth/google-config`);
      expect(googleCfgRes.status).toBe(200);
      const googleCfg = (await googleCfgRes.json()) as { configured: boolean; clientId: string | null };
      expect(googleCfg.configured).toBe(false);
      expect(googleCfg.clientId).toBeNull();

      const googleBadPayloadRes = await fetch(`${srv.baseUrl}/api/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential: 'short' }),
      });
      expect(googleBadPayloadRes.status).toBe(400);

      const googleUnconfiguredRes = await fetch(`${srv.baseUrl}/api/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential: 'header.payload_long_enough_for_schema.signature_value' }),
      });
      expect(googleUnconfiguredRes.status).toBe(503);
      const googleUnconfiguredJson = (await googleUnconfiguredRes.json()) as { code: string };
      expect(googleUnconfiguredJson.code).toBe('GOOGLE_CLIENT_ID_NOT_CONFIGURED');

      const verifier = 'siteworks_test_verifier_string_1234567890';
      const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');

      const authRes = await fetch(`${srv.baseUrl}/api/oauth/authorize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: 'siteworks-web-portal',
          redirectUri: 'http://localhost:3000/callback',
          email: 'owner@testplumbing.co.uk',
          name: 'Sam Owner',
          companyName: 'Test Plumbing Ltd',
          codeChallenge: challenge,
        }),
      });
      expect(authRes.status).toBe(200);
      const { code } = (await authRes.json()) as { code: string };

      const tokRes = await fetch(`${srv.baseUrl}/api/oauth/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, clientId: 'siteworks-web-portal', codeVerifier: verifier }),
      });
      expect(tokRes.status).toBe(200);
      const tokData = (await tokRes.json()) as { access_token: string; user: { role: string } };
      expect(tokData.user.role).toBe('business_owner');

      const forbiddenRes = await fetch(`${srv.baseUrl}/api/builder/build_meridian_demo/sell`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokData.access_token}`,
        },
        body: JSON.stringify({ saleStatus: 'sold_deployed', salePriceGbp: 1999 }),
      });
      expect(forbiddenRes.status).toBe(403);

      const claimRes = await fetch(`${srv.baseUrl}/api/auth/management-claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'director@siteworks.local',
          name: 'Director',
          passcode: 'StrongMgmtPass!99',
        }),
      });
      expect(claimRes.status).toBe(201);
      const claimData = (await claimRes.json()) as { token: string; user: { role: string } };
      expect(claimData.user.role).toBe('management_admin');

      const sellRes = await fetch(`${srv.baseUrl}/api/builder/build_meridian_demo/sell`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${claimData.token}`,
        },
        body: JSON.stringify({ saleStatus: 'sold_deployed', salePriceGbp: 2250 }),
      });
      expect(sellRes.status).toBe(200);
      const sellData = (await sellRes.json()) as { build: { sale_status: string; sale_price_gbp: number } };
      expect(sellData.build.sale_status).toBe('sold_deployed');
      expect(sellData.build.sale_price_gbp).toBe(2250);

      // Outreach rejects companies that already have a website
      const skipRes = await fetch(`${srv.baseUrl}/api/outreach/run`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${claimData.token}`,
        },
        body: JSON.stringify({
          companyNumber: '09998888',
          companyName: 'Existing Site Ltd',
          hasWebsite: true,
        }),
      });
      expect(skipRes.status).toBe(409);

      const dirRes = await fetch(`${srv.baseUrl}/api/directory/listings`);
      expect(dirRes.status).toBe(200);
      expect(Number(dirRes.headers.get('X-Response-Time-Ms'))).toBeLessThan(100);

      const showcaseRes = await fetch(`${srv.baseUrl}/api/builder/showcase`);
      expect(showcaseRes.status).toBe(200);
      const showcaseJson = (await showcaseRes.json()) as {
        websites: Array<{ websiteTier: string; pageCount: number; bundle: { files: Record<string, string> } }>;
      };
      const tiers = showcaseJson.websites.map((w) => w.websiteTier);
      expect(tiers).toContain('one_page');
      expect(tiers).toContain('two_to_five');
      expect(tiers).toContain('five_to_ten');
      expect(showcaseJson.websites.some((w) => w.pageCount >= 5)).toBe(true);

      const docsRes = await fetch(`${srv.baseUrl}/api/docs/openapi.json`);
      expect(docsRes.status).toBe(200);
      const docsJson = (await docsRes.json()) as { info: { title: string }; paths: Record<string, unknown> };
      expect(docsJson.info.title).toContain('Siteworks');
      expect(docsJson.paths['/api/companies-house/search']).toBeDefined();
      expect(docsJson.paths['/api/outreach/run']).toBeDefined();
      expect(docsJson.paths['/api/auth/google-config']).toBeDefined();
      expect(docsJson.paths['/api/auth/google']).toBeDefined();
      expect(docsJson.paths['/api/builder/showcase']).toBeDefined();
    } finally {
      if (prevGoogleId === undefined) delete process.env.GOOGLE_CLIENT_ID;
      else process.env.GOOGLE_CLIENT_ID = prevGoogleId;
      if (prevOAuthId === undefined) delete process.env.OAUTH_CLIENT_ID;
      else process.env.OAUTH_CLIENT_ID = prevOAuthId;
      await srv.close();
    }
  });

  it('delivers 1-page scroll, 2-5 page, and 5-10 page full websites depending on industry', () => {
    expect(recommendWebsiteTierForIndustry('Artisan Bakery & Hospitality')).toBe('one_page');
    expect(recommendWebsiteTierForIndustry('Private Dentistry & Healthcare')).toBe('two_to_five');
    expect(recommendWebsiteTierForIndustry('Commercial HVAC Engineering')).toBe('five_to_ten');
    expect(resolveWebsiteTier('Artisan Bakery', 'five_to_ten')).toBe('five_to_ten');

    const baseStoryboard = {
      durationSec: 4,
      industryHook: 'Local Proof Hook',
      palette: { primary: '#0F172A', accent: '#1D4ED8', highlight: '#F59E0B', text: '#F8FAFC' },
      scenes: [{ timeStart: 0, timeEnd: 4, headline: 'Built for Growth', subline: 'UK Specialist', motion: 'zoom-pan' }],
      socialCaptions: { youtubeShorts: 'YT', tiktok: 'TT', instagramReels: 'IG' },
    };

    const onePage = buildTransferableCodebase({
      businessName: 'Hearth Bakehouse',
      industry: 'Hospitality & Artisan Food',
      city: 'London',
      tone: 'Warm',
      heroHeadline: 'Wood-Fired Sourdough',
      heroSubheadline: 'Fresh morning bakes.',
      sections: [{ id: 's1', type: 'services', title: 'Sourdough', body: 'Baked daily.' }],
      videoStoryboard: baseStoryboard,
    });
    expect(onePage.websiteTier).toBe('one_page');
    expect(onePage.pageCount).toBe(1);
    expect(onePage.files['index.html']).toContain('data-scroll-target');

    const midTier = buildTransferableCodebase({
      businessName: 'Aura Dental Clinic',
      industry: 'Private Dentistry',
      city: 'Birmingham',
      tone: 'Clinical',
      heroHeadline: 'Calm Dental Studio',
      heroSubheadline: 'Same-day triage.',
      sections: [{ id: 's1', type: 'services', title: 'Implants', body: '3D scan.' }],
      videoStoryboard: baseStoryboard,
    });
    expect(midTier.websiteTier).toBe('two_to_five');
    expect(midTier.pageCount).toBeGreaterThanOrEqual(2);
    expect(midTier.pageCount).toBeLessThanOrEqual(5);
    expect(midTier.files['index.html']).toContain('data-page-view=');

    const enterpriseTier = buildTransferableCodebase({
      businessName: 'Meridian Industrial Group',
      industry: 'Commercial Engineering',
      city: 'Manchester',
      tone: 'Technical',
      heroHeadline: 'Commercial Plant Systems',
      heroSubheadline: 'UK coverage.',
      sections: [{ id: 's1', type: 'services', title: 'Heat Pumps', body: 'Multi-site.' }],
      videoStoryboard: baseStoryboard,
    });
    expect(enterpriseTier.websiteTier).toBe('five_to_ten');
    expect(enterpriseTier.pageCount).toBeGreaterThanOrEqual(5);
    expect(enterpriseTier.pageCount).toBeLessThanOrEqual(10);
    expect(enterpriseTier.files['index.html']).toContain('subnav-bar');
  });

  it('extracts every company in an industry via Companies House SIC search and separates companies without a visible website', async () => {
    const dentalMatch = resolveIndustryFromQuery('Dentistry Birmingham');
    expect(dentalMatch?.sicCodes).toContain('86230');
    expect(dentalMatch?.extractedLocation).toBe('Birmingham');

    const sicMatch = resolveIndustryFromQuery('43220');
    expect(sicMatch?.sicCodes).toEqual(['43220']);

    const db = createDatabase(':memory:');
    const prevKey = process.env.COMPANIES_HOUSE_API_KEY;
    const prevFetch = globalThis.fetch;

    try {
      process.env.COMPANIES_HOUSE_API_KEY = 'ch-test-key';
      globalThis.fetch = (async (input: RequestInfo | URL) => {
        const urlStr = String(input);
        if (urlStr.includes('/advanced-search/companies')) {
          expect(urlStr).toContain('sic_codes=86230');
          return new Response(
            JSON.stringify({
              hits: 3,
              items: [
                {
                  company_number: '11110001',
                  company_name: 'Aura Dental & Facial Studio',
                  company_status: 'active',
                  company_type: 'ltd',
                  date_of_creation: '2018-04-10',
                  sic_codes: ['86230'],
                  registered_office_address: {
                    address_line_1: '19 Colmore Row',
                    locality: 'Birmingham',
                    postal_code: 'B3 2AA',
                  },
                },
                {
                  company_number: '11110002',
                  company_name: 'Colmore Orthodontics Ltd',
                  company_status: 'active',
                  company_type: 'ltd',
                  date_of_creation: '2021-07-15',
                  sic_codes: ['86230'],
                  registered_office_address: {
                    address_line_1: '42 Newhall Street',
                    locality: 'Birmingham',
                    postal_code: 'B3 3EX',
                  },
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }

        // Supplement standard search call
        return new Response(
          JSON.stringify({
            total_results: 1,
            items: [
              {
                company_number: '11110003',
                title: 'Edgbaston Implant Centre Ltd',
                company_status: 'active',
                company_type: 'ltd',
                address_snippet: '8 Hagley Road, Birmingham, B16 8AU',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }) as typeof fetch;

      const res = await searchCompaniesHouse(db, {
        query: 'Dentistry Birmingham',
        skipNetworkProbe: true,
      });

      expect(res.matchedSicCodes).toContain('86230');
      expect(res.locationFilter).toBe('Birmingham');
      expect(res.allCompanies).toHaveLength(3);
      expect(res.companiesWithoutWebsite).toHaveLength(2);
      expect(res.companiesWithoutWebsite.map((c) => c.companyName)).toEqual([
        'Colmore Orthodontics Ltd',
        'Edgbaston Implant Centre Ltd',
      ]);
      expect(res.allCompanies.find((c) => c.companyNumber === '11110001')?.hasWebsite).toBe(true);
    } finally {
      globalThis.fetch = prevFetch;
      if (prevKey === undefined) delete process.env.COMPANIES_HOUSE_API_KEY;
      else process.env.COMPANIES_HOUSE_API_KEY = prevKey;
    }
  });

  it('reports boolean-only API key readiness on /api/system/env-status and falls back cleanly when Companies House advanced-search returns 404', async () => {
    const srv = await startTestServer();
    const prevChKey = process.env.COMPANIES_HOUSE_API_KEY;
    const prevGeminiKey = process.env.GEMINI_API_KEY;
    const prevFetch = globalThis.fetch;

    try {
      process.env.COMPANIES_HOUSE_API_KEY = 'secret-ch-value-must-never-leak';
      process.env.GEMINI_API_KEY = 'secret-gemini-value-must-never-leak';

      const statusRes = await fetch(`${srv.baseUrl}/api/system/env-status`);
      expect(statusRes.status).toBe(200);
      const statusText = await statusRes.text();
      expect(statusText).not.toContain('secret-ch-value-must-never-leak');
      expect(statusText).not.toContain('secret-gemini-value-must-never-leak');

      const statusJson = JSON.parse(statusText) as {
        keys: Array<{ envVar: string; configured: boolean; whereToDeploy: string[] }>;
      };
      const chEntry = statusJson.keys.find((k) => k.envVar === 'COMPANIES_HOUSE_API_KEY');
      const gemEntry = statusJson.keys.find((k) => k.envVar === 'GEMINI_API_KEY');
      expect(chEntry?.configured).toBe(true);
      expect(chEntry?.whereToDeploy.length).toBeGreaterThanOrEqual(2);
      expect(gemEntry?.configured).toBe(true);

      // Verify Companies House search recovers cleanly when /advanced-search/companies returns 404
      globalThis.fetch = (async (input: RequestInfo | URL) => {
        const urlStr = String(input);
        if (urlStr.includes('/advanced-search/companies')) {
          return new Response(JSON.stringify({ error: 'Not Found' }), { status: 404 });
        }
        return new Response(
          JSON.stringify({
            total_results: 1,
            items: [
              {
                company_number: '22220001',
                title: 'Fallback Plumbing Services Ltd',
                company_status: 'active',
                company_type: 'ltd',
                address_snippet: '10 High Street, Leeds, LS1 4AA',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }) as typeof fetch;

      const chRes = await searchCompaniesHouse(srv.db, {
        query: 'Plumbing Leeds',
        skipNetworkProbe: true,
      });
      expect(chRes.allCompanies).toHaveLength(1);
      expect(chRes.allCompanies[0].companyName).toBe('Fallback Plumbing Services Ltd');
    } finally {
      globalThis.fetch = prevFetch;
      if (prevChKey === undefined) delete process.env.COMPANIES_HOUSE_API_KEY;
      else process.env.COMPANIES_HOUSE_API_KEY = prevChKey;
      if (prevGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = prevGeminiKey;
      await srv.close();
    }
  });
});

