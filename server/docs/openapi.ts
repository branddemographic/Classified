export function buildOpenApiSpec(baseUrl = 'http://localhost:3000') {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Siteworks Autonomous Website, Video & UK Outreach API',
      version: '1.0.0',
      description:
        'Multi-tenant API for the Siteworks autonomous website builder with auto-generated 3–5s hero & social videos, UK Companies House no-website filtering & automated AI email/voice outreach, FirstReceive receptionist-only integration, Signupify client onboarding, IntoBill invoicing, transferable HTML/CSS/JS codebase export, management-only commercial sales, and Google Research Harness2 recursive agent improvement.',
    },
    servers: [{ url: baseUrl, description: 'Active Runtime Server' }],
    components: {
      securitySchemes: {
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'HMAC-SHA256 Bearer token obtained via /api/auth/* or /api/oauth/token.',
        },
      },
    },
    paths: {
      '/api/health': {
        get: {
          summary: 'Health, cache hit rate, and async write queue metrics',
          tags: ['System'],
          responses: { '200': { description: 'Healthy system telemetry' } },
        },
      },
      '/api/system/env-status': {
        get: {
          summary: 'Inspect boolean readiness status and deployment instructions for every server-side API key and environment variable (zero secret exposure)',
          tags: ['System'],
          responses: { '200': { description: 'API key configuration status and deployment locations' } },
        },
      },
      '/api/oauth/authorize': {
        post: {
          summary: 'Issue OAuth 2.0 PKCE authorization code for workspace users',
          tags: ['OAuth 2.0 & Auth'],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['clientId', 'redirectUri', 'email', 'name'],
                  properties: {
                    clientId: { type: 'string', example: 'siteworks-web-portal' },
                    redirectUri: { type: 'string', example: 'https://portal.siteworks.local/callback' },
                    email: { type: 'string', format: 'email' },
                    name: { type: 'string' },
                    companyName: { type: 'string' },
                    codeChallenge: { type: 'string' },
                  },
                },
              },
            },
          },
          responses: { '200': { description: 'Authorization code returned' } },
        },
      },
      '/api/oauth/token': {
        post: {
          summary: 'Exchange OAuth authorization code + PKCE verifier for Bearer token',
          tags: ['OAuth 2.0 & Auth'],
          responses: { '200': { description: 'OAuth Bearer access_token and claims' } },
        },
      },
      '/api/auth/google-config': {
        get: {
          summary: 'Check whether Google Sign-In (GOOGLE_CLIENT_ID) is configured',
          tags: ['OAuth 2.0 & Auth'],
          responses: { '200': { description: 'Google Sign-In client configuration state' } },
        },
      },
      '/api/auth/google': {
        post: {
          summary: 'Verify a Google Identity Services ID token and issue a tenant-scoped Bearer session',
          tags: ['OAuth 2.0 & Auth'],
          responses: {
            '200': { description: 'Verified Google user claims and Bearer token' },
            '503': { description: 'GOOGLE_CLIENT_ID not configured in Settings > Secrets' },
          },
        },
      },
      '/api/directory/listings': {
        get: {
          summary: 'Search prospect businesses and preview tracking metrics (sub-100ms cached read)',
          tags: ['Prospect Pipeline'],
          parameters: [
            { name: 'q', in: 'query', schema: { type: 'string' } },
            { name: 'category', in: 'query', schema: { type: 'string' } },
            { name: 'city', in: 'query', schema: { type: 'string' } },
          ],
          responses: {
            '200': {
              description: 'List of local business prospects with X-Cache and X-Response-Time-Ms headers',
            },
          },
        },
        post: {
          summary: 'Add a target business prospect via async write queue',
          tags: ['Prospect Pipeline'],
          security: [{ BearerAuth: [] }],
          responses: { '202': { description: 'Prospect queued for async persistence' } },
        },
      },
      '/api/directory/listings/{id}/track-view': {
        post: {
          summary: 'Track prospect preview link opens',
          tags: ['Prospect Pipeline'],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Preview view count incremented' } },
        },
      },
      '/api/directory/listings/{id}/enquiry': {
        post: {
          summary: 'Trigger FirstReceive AI Receptionist system response for a business',
          tags: ['FirstReceive Receptionist'],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '201': { description: 'Enquiry logged and FirstReceive receptionist reply generated' } },
        },
      },
      '/api/companies-house/search': {
        get: {
          summary: 'Search UK Companies House by industry, SIC code, or keyword and extract both all industry companies and companies without a visible website',
          tags: ['Companies House & Outreach'],
          parameters: [
            { name: 'q', in: 'query', required: true, schema: { type: 'string' } },
            { name: 'location', in: 'query', schema: { type: 'string' } },
            { name: 'maxResults', in: 'query', schema: { type: 'integer', default: 150 } },
            { name: 'onlyWithoutWebsite', in: 'query', schema: { type: 'boolean', default: false } },
          ],
          responses: {
            '200': { description: 'Returns allCompanies in the matched industry alongside companiesWithoutWebsite with X-Cache headers' },
            '503': { description: 'COMPANIES_HOUSE_API_KEY not configured' },
          },
        },
      },
      '/api/outreach/run': {
        post: {
          summary: 'Auto-build website + 3–5s video for a no-website UK company and run AI email & voice call outreach',
          tags: ['Companies House & Outreach'],
          security: [{ BearerAuth: [] }],
          responses: { '201': { description: 'Website built and AI outreach email & call pitch generated/dispatched' } },
        },
      },
      '/api/outreach/campaigns': {
        get: {
          summary: 'List tenant-isolated AI outreach campaigns (cached sub-100ms read)',
          tags: ['Companies House & Outreach'],
          security: [{ BearerAuth: [] }],
          responses: { '200': { description: 'Saved AI outreach campaigns' } },
        },
      },
      '/api/onboarding/analyze': {
        post: {
          summary: 'Submit business onboarding diagnostics & activate FirstReceive Receptionist / Signupify / IntoBill',
          tags: ['Onboarding & Automation'],
          security: [{ BearerAuth: [] }],
          responses: { '202': { description: 'Revenue recovery plan calculated and queued' } },
        },
      },
      '/api/builder/showcase': {
        get: {
          summary: 'Retrieve full interactive delivered websites across 1-page scroll-down, 2-5 page, and 5-10 page architectures by industry',
          tags: ['Web & Video Studio'],
          responses: { '200': { description: 'Curated and custom full website bundles across all 3 structural tiers' } },
        },
      },
      '/api/builder/generate': {
        post: {
          summary: 'Generate bespoke website (1-page scroll, 2-5 page, or 5-10 page by industry), auto-generated 3–5s hero/social video, and transferable HTML/CSS/JS codebase',
          tags: ['Web & Video Studio'],
          security: [{ BearerAuth: [] }],
          responses: { '201': { description: 'Website blueprint, 3-5s video storyboard, and complete transferable codebase' } },
        },
      },
      '/api/builder/{id}/transfer-script': {
        get: {
          summary: 'Download complete transferable web-builder HTML/CSS/JS + JSON codebase bundle',
          tags: ['Web & Video Studio'],
          security: [{ BearerAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Multi-file transferable codebase returned' } },
        },
      },
      '/api/builder/{id}/sell': {
        post: {
          summary: 'Approve & sell/deploy website commercially (Strictly restricted to management_admin; no agency model)',
          tags: ['Management Only'],
          security: [{ BearerAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: {
            '200': { description: 'Website approved/sold by internal management' },
            '403': { description: 'Forbidden for external/business_owner accounts (no agency reselling)' },
          },
        },
      },
      '/api/harness2/optimize': {
        post: {
          summary: 'Trigger Google Research Harness2 Propose -> Probe -> Compose cycle',
          tags: ['Harness2 Engine', 'Management Only'],
          security: [{ BearerAuth: [] }],
          responses: { '200': { description: 'Recursive refinement telemetry and composed experience' } },
        },
      },
      '/api/audit/logs': {
        get: {
          summary: 'Query tenant-isolated or management-wide immutable audit trail',
          tags: ['Audit & Security'],
          security: [{ BearerAuth: [] }],
          responses: { '200': { description: 'Audit log entries' } },
        },
      },
    },
  };
}
