import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import path from 'node:path';
import { buildTransferableCodebase } from '../services/codebaseExporter.ts';

export type UserRole = 'management_admin' | 'business_owner' | 'visitor';

export interface BusinessRecord {
  id: string;
  tenant_id: string;
  owner_user_id: string | null;
  name: string;
  slug: string;
  industry: string;
  category: string;
  city: string;
  postcode: string;
  address: string;
  phone: string;
  email: string;
  website_url: string | null;
  description: string;
  services_json: string;
  opening_hours: string;
  rating: number;
  review_count: number;
  verified: number;
  image_url: string | null;
  firstreceive_enabled: number;
  signupify_enabled: number;
  intobill_enabled: number;
  preview_views: number;
  status: string;
  created_at: string;
  updated_at: string;
}

export function createDatabase(dbPath?: string): Database.Database {
  const target = dbPath ?? path.resolve(process.cwd(), 'siteworks.db');
  const db = new Database(target);

  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  db.pragma('foreign_keys = ON');
  db.pragma('cache_size = -16000');

  db.exec(`
    CREATE TABLE IF NOT EXISTS tenants (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      plan TEXT NOT NULL DEFAULT 'growth',
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('management_admin', 'business_owner', 'visitor')),
      password_hash TEXT,
      oauth_provider TEXT,
      oauth_sub TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS admin_credentials (
      id TEXT PRIMARY KEY,
      passcode_hash TEXT NOT NULL,
      claimed_by_email TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS businesses (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      owner_user_id TEXT,
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      industry TEXT NOT NULL,
      category TEXT NOT NULL,
      city TEXT NOT NULL,
      postcode TEXT NOT NULL,
      address TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT NOT NULL,
      website_url TEXT,
      description TEXT NOT NULL,
      services_json TEXT NOT NULL,
      opening_hours TEXT NOT NULL,
      rating REAL NOT NULL DEFAULT 4.8,
      review_count INTEGER NOT NULL DEFAULT 0,
      verified INTEGER NOT NULL DEFAULT 0,
      image_url TEXT,
      firstreceive_enabled INTEGER NOT NULL DEFAULT 1,
      signupify_enabled INTEGER NOT NULL DEFAULT 1,
      intobill_enabled INTEGER NOT NULL DEFAULT 1,
      preview_views INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'published',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS business_enquiries (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      business_id TEXT NOT NULL,
      visitor_name TEXT NOT NULL,
      visitor_contact TEXT NOT NULL,
      message TEXT NOT NULL,
      channel TEXT NOT NULL DEFAULT 'firstreceive_receptionist',
      ai_reply TEXT,
      estimated_value_gbp REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'actioned',
      created_at TEXT NOT NULL,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS onboarding_profiles (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      business_id TEXT,
      user_id TEXT NOT NULL,
      company_name TEXT NOT NULL,
      industry TEXT NOT NULL,
      city TEXT NOT NULL,
      monthly_enquiries INTEGER NOT NULL,
      missed_enquiries_pct REAL NOT NULL,
      avg_job_value_gbp REAL NOT NULL,
      invoicing_delay_days INTEGER NOT NULL,
      signup_drop_off_pct REAL NOT NULL,
      has_website INTEGER NOT NULL DEFAULT 0,
      goals_json TEXT NOT NULL,
      recovered_monthly_gbp REAL NOT NULL,
      recommendations_json TEXT NOT NULL,
      automation_status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS website_builds (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      business_id TEXT,
      requested_by_user_id TEXT NOT NULL,
      business_name TEXT NOT NULL,
      industry TEXT NOT NULL,
      city TEXT NOT NULL,
      tone TEXT NOT NULL,
      hero_headline TEXT NOT NULL,
      hero_subheadline TEXT NOT NULL,
      sections_json TEXT NOT NULL,
      video_storyboard_json TEXT NOT NULL,
      video_duration_sec INTEGER NOT NULL DEFAULT 4,
      social_formats_json TEXT NOT NULL,
      transfer_bundle_json TEXT NOT NULL,
      sale_status TEXT NOT NULL DEFAULT 'pending_management_review'
        CHECK (sale_status IN ('draft', 'pending_management_review', 'approved_for_sale', 'sold_deployed')),
      sale_price_gbp REAL,
      approved_by_admin_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS harness_experiences (
      id TEXT PRIMARY KEY,
      agent_name TEXT NOT NULL,
      version INTEGER NOT NULL,
      system_prompt TEXT NOT NULL,
      guardrails_json TEXT NOT NULL,
      tool_config_json TEXT NOT NULL,
      probe_score REAL NOT NULL,
      probe_notes TEXT NOT NULL,
      parent_version_id TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS harness_runs (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      agent_name TEXT NOT NULL,
      experience_id TEXT NOT NULL,
      task_summary TEXT NOT NULL,
      phase TEXT NOT NULL CHECK (phase IN ('propose', 'probe', 'compose')),
      candidate_score REAL NOT NULL,
      baseline_score REAL NOT NULL,
      adopted INTEGER NOT NULL DEFAULT 0,
      diff_summary TEXT NOT NULL,
      latency_ms INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      resource_type TEXT NOT NULL,
      resource_id TEXT NOT NULL,
      ip_address TEXT NOT NULL,
      status TEXT NOT NULL,
      latency_ms REAL NOT NULL DEFAULT 0,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS outreach_campaigns (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      company_number TEXT NOT NULL,
      company_name TEXT NOT NULL,
      company_address TEXT NOT NULL,
      sic_codes_json TEXT NOT NULL DEFAULT '[]',
      has_website INTEGER NOT NULL DEFAULT 0,
      website_build_id TEXT,
      recipient_email TEXT,
      recipient_phone TEXT,
      email_subject TEXT NOT NULL,
      email_body TEXT NOT NULL,
      voice_call_script TEXT NOT NULL,
      email_status TEXT NOT NULL,
      call_status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_businesses_tenant_cat_city ON businesses(tenant_id, category, city);
    CREATE INDEX IF NOT EXISTS idx_businesses_status_verified ON businesses(status, verified, rating DESC);
    CREATE INDEX IF NOT EXISTS idx_enquiries_tenant_biz ON business_enquiries(tenant_id, business_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_onboarding_tenant_user ON onboarding_profiles(tenant_id, user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_builds_tenant_status ON website_builds(tenant_id, sale_status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_harness_agent_active ON harness_experiences(agent_name, is_active, version DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_tenant_created ON audit_logs(tenant_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_outreach_tenant_created ON outreach_campaigns(tenant_id, created_at DESC);
  `);

  seedInitialData(db);
  return db;
}

function seedInitialData(db: Database.Database): void {
  const existingTenants = db.prepare('SELECT COUNT(*) as count FROM tenants').get() as { count: number };
  if (existingTenants.count > 0) return;

  const now = new Date().toISOString();

  const insertTenant = db.prepare(
    'INSERT INTO tenants (id, slug, name, plan, status, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  );
  insertTenant.run('tenant_siteworks_hq', 'siteworks-hq', 'Siteworks Internal Management HQ', 'enterprise', 'active', now);
  insertTenant.run('tenant_prospects_uk', 'uk-prospects', 'UK Local Business Prospects', 'pipeline', 'active', now);

  const insertBiz = db.prepare(`
    INSERT INTO businesses (
      id, tenant_id, owner_user_id, name, slug, industry, category, city, postcode,
      address, phone, email, website_url, description, services_json, opening_hours,
      rating, review_count, verified, image_url, firstreceive_enabled, signupify_enabled,
      intobill_enabled, preview_views, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const prospects = [
    {
      id: 'biz_meridian_climate',
      tenant_id: 'tenant_prospects_uk',
      name: 'Meridian Climate & HVAC',
      slug: 'meridian-climate-hvac-manchester',
      industry: 'HVAC & Mechanical Engineering',
      category: 'Trades & Engineering',
      city: 'Manchester',
      postcode: 'M1 5GD',
      address: '48 Whitworth Street West, Manchester',
      phone: '+44 161 496 0412',
      email: 'dispatch@meridianclimate.co.uk',
      website_url: null,
      description: '24/7 commercial heat-pump installation, F-Gas compliance servicing, and smart HVAC diagnostics for offices and clinics. Currently lacks a modern web presence.',
      services: ['Emergency Callout (24/7)', 'Commercial Heat Pump Retrofits', 'Annual F-Gas Certification', 'Smart Zone Controls'],
      hours: '24 Hours · 7 Days',
      rating: 4.8,
      reviewCount: 112,
      verified: 1,
      imageUrl: '/src/assets/images/directory_precision_hvac_1796673673143.jpg',
      previewViews: 14,
    },
    {
      id: 'biz_hearth_grain',
      tenant_id: 'tenant_prospects_uk',
      name: 'Hearth & Grain Bakehouse',
      slug: 'hearth-grain-bakehouse-london',
      industry: 'Hospitality & Artisan Food',
      category: 'Restaurants & Bakeries',
      city: 'London',
      postcode: 'E2 7DP',
      address: '142 Columbia Road, Shoreditch, London',
      phone: '+44 20 7946 0821',
      email: 'orders@hearthandgrain.co.uk',
      website_url: null,
      description: 'Independent sourdough bakery and wholesale pastry supplier serving Shoreditch retail customers and hospitality venues across East London.',
      services: ['Wholesale Sourdough Supply', 'Corporate Breakfast Catering', 'Custom Celebration Cakes', 'Specialty Espresso Bar'],
      hours: 'Mon–Sun 07:00 – 17:30',
      rating: 4.9,
      reviewCount: 184,
      verified: 1,
      imageUrl: '/src/assets/images/directory_artisan_bakery_1796673671938.jpg',
      previewViews: 9,
    },
    {
      id: 'biz_aura_dental',
      tenant_id: 'tenant_prospects_uk',
      name: 'Aura Dental & Facial Studio',
      slug: 'aura-dental-facial-studio-birmingham',
      industry: 'Private Dentistry & Healthcare',
      category: 'Healthcare & Clinics',
      city: 'Birmingham',
      postcode: 'B3 2AA',
      address: '19 Colmore Row, Birmingham',
      phone: '+44 121 496 0934',
      email: 'care@auradentalstudio.co.uk',
      website_url: 'https://auradentalstudio.example.co.uk',
      description: 'Preventive family dentistry, Invisalign orthodontics, and digital smile design with same-day emergency triage and transparent payment plans.',
      services: ['Digital Smile Design', 'Invisalign Clear Aligners', 'Same-Day Emergency Triage', 'Hygiene & Implants'],
      hours: 'Mon–Sat 08:30 – 19:00',
      rating: 4.9,
      reviewCount: 246,
      verified: 1,
      imageUrl: '/src/assets/images/directory_dental_clinic_1796673672913.jpg',
      previewViews: 22,
    },
    {
      id: 'biz_northgate_legal',
      tenant_id: 'tenant_prospects_uk',
      name: 'Northgate Commercial Solicitors',
      slug: 'northgate-commercial-solicitors-leeds',
      industry: 'Legal & Corporate Advisory',
      category: 'Professional Services',
      city: 'Leeds',
      postcode: 'LS1 4AP',
      address: '8 Wellington Place, Leeds',
      phone: '+44 113 496 0205',
      email: 'enquiries@northgatelegal.co.uk',
      website_url: null,
      description: 'Commercial property leases, SME contract drafting, and employment advisory for regional businesses across West Yorkshire.',
      services: ['Commercial Lease Review', 'Shareholder Agreements', 'Employment Retainers', 'Dispute Resolution'],
      hours: 'Mon–Fri 08:30 – 18:00',
      rating: 4.7,
      reviewCount: 79,
      verified: 1,
      imageUrl: null,
      previewViews: 5,
    },
    {
      id: 'biz_clyde_electrical',
      tenant_id: 'tenant_prospects_uk',
      name: 'Clyde & Forth EV Electrical',
      slug: 'clyde-forth-ev-electrical-edinburgh',
      industry: 'Electrical & EV Infrastructure',
      category: 'Trades & Engineering',
      city: 'Edinburgh',
      postcode: 'EH2 4DR',
      address: '74 George Street, Edinburgh',
      phone: '+44 131 496 0558',
      email: 'quotes@clydeforthev.co.uk',
      website_url: null,
      description: 'OZEV-approved commercial EV charger fleets, EICR landlord safety certificates, and industrial three-phase distribution upgrades.',
      services: ['Commercial EV Fleets', 'EICR Safety Certificates', 'Three-Phase Upgrades', 'Solar Battery Storage'],
      hours: 'Mon–Fri 07:30 – 18:30',
      rating: 4.9,
      reviewCount: 138,
      verified: 1,
      imageUrl: null,
      previewViews: 11,
    },
  ];

  for (const p of prospects) {
    insertBiz.run(
      p.id,
      p.tenant_id,
      null,
      p.name,
      p.slug,
      p.industry,
      p.category,
      p.city,
      p.postcode,
      p.address,
      p.phone,
      p.email,
      p.website_url,
      p.description,
      JSON.stringify(p.services),
      p.hours,
      p.rating,
      p.reviewCount,
      p.verified,
      p.imageUrl,
      1,
      1,
      1,
      p.previewViews,
      'published',
      now,
      now
    );
  }

  // Seed Harness² initial experience library (google-research/harness2)
  const insertExp = db.prepare(`
    INSERT INTO harness_experiences (
      id, agent_name, version, system_prompt, guardrails_json, tool_config_json,
      probe_score, probe_notes, parent_version_id, is_active, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const agents = [
    {
      id: 'exp_web_builder_v1',
      agent_name: 'website_builder',
      version: 1,
      system_prompt:
        'Generate bespoke, designer-grade client websites inside Siteworks with concise above-the-fold clarity, an auto-generated 3-5s hero video, FirstReceive AI receptionist widget (receptionist system only), Signupify client onboarding, and IntoBill automated invoicing.',
      guardrails: ['No external agency/affiliate selling', 'Enforce WCAG AA contrast copy', 'Output complete transferable HTML/CSS/JS codebase'],
      tools: { outputSchema: 'siteworks_site_v1', maxSections: 4 },
      score: 0.87,
      notes: 'Baseline Harness2 website builder prompt calibrated on Siteworks bespoke builds.',
    },
    {
      id: 'exp_video_director_v1',
      agent_name: 'video_director',
      version: 1,
      system_prompt:
        'Automatically direct a 3 to 5 second high-retention hero & social video storyboard on every website build, engineered for 16:9 website hero headers and 9:16 YouTube Shorts, TikTok, and Instagram Reels.',
      guardrails: ['Strict 3-5 second duration', 'Hook within first 1.0s', 'Legible safe-zone captions'],
      tools: { formats: ['16:9', '9:16', '1:1'], fps: 30 },
      score: 0.89,
      notes: 'Baseline Harness2 3-5s hero & social video director.',
    },
    {
      id: 'exp_revenue_onboarding_v1',
      agent_name: 'revenue_onboarding',
      version: 1,
      system_prompt:
        'Diagnose missed-enquiry leakage, client signup drop-off, and invoice delays; prescribe concrete automations across firstreceive.com (receptionist system only), signupify.io, and intobill.com.',
      guardrails: ['Ground projections in user inputs', 'FirstReceive scope limited to receptionist system', 'No fabricated benchmarks'],
      tools: { integrations: ['firstreceive.com', 'signupify.io', 'intobill.com'] },
      score: 0.91,
      notes: 'Baseline Harness2 revenue recovery analyst.',
    },
    {
      id: 'exp_firstreceive_v1',
      agent_name: 'firstreceive_receptionist',
      version: 1,
      system_prompt:
        'Act strictly as the FirstReceive AI receptionist system for the target business: answer visitor enquiries, capture caller contact details, qualify urgency, and hand off to Signupify booking.',
      guardrails: ['Receptionist scope only', 'Confirm contact detail politely', 'Keep reply under 75 words'],
      tools: { captureFields: ['name', 'contact', 'serviceNeeded'] },
      score: 0.9,
      notes: 'Baseline Harness2 FirstReceive receptionist persona.',
    },
    {
      id: 'exp_outreach_agent_v1',
      agent_name: 'outreach_agent',
      version: 1,
      system_prompt:
        'Act as the Siteworks Autonomous UK Companies House Outreach Agent: craft concise, transparent B2B emails and natural voice call scripts pitching an already-built bespoke website, 3-5s hero video, and marketing stack (FirstReceive Receptionist, Signupify, IntoBill) to UK companies without a website.',
      guardrails: ['Only target businesses verified without an active website', 'Mention exact company name and built site preview', 'Clear opt-out and truthful disclosure'],
      tools: { channels: ['email', 'voice_call'] },
      score: 0.88,
      notes: 'Baseline Harness2 UK Companies House automated email & call agent.',
    },
  ];

  for (const a of agents) {
    insertExp.run(
      a.id,
      a.agent_name,
      a.version,
      a.system_prompt,
      JSON.stringify(a.guardrails),
      JSON.stringify(a.tools),
      a.score,
      a.notes,
      null,
      1,
      now
    );
  }

  const sampleStoryboard = {
    durationSec: 4,
    industryHook: '24/7 Emergency HVAC Dispatch Across Manchester',
    palette: { primary: '#0F172A', accent: '#1D4ED8', highlight: '#F59E0B', text: '#F8FAFC' },
    scenes: [
      { timeStart: 0, timeEnd: 1.4, headline: 'Heating Down?', subline: '60-Min Manchester Dispatch', motion: 'zoom-pan' },
      { timeStart: 1.4, timeEnd: 2.8, headline: 'F-Gas Certified Engineers', subline: 'FirstReceive 24/7 Receptionist', motion: 'slide-up' },
      { timeStart: 2.8, timeEnd: 4.0, headline: 'Book Instant Survey', subline: 'Meridian Climate & HVAC', motion: 'focus-lock' },
    ],
    socialCaptions: {
      youtubeShorts: 'Need rapid commercial HVAC repair in Manchester? Tap to book a 60-minute callout. #ManchesterHVAC #CommercialHeating',
      tiktok: 'POV: Your commercial boiler drops at 7am — our 24/7 engineers are already en route. #TradesUK #ManchesterBusiness',
      instagramReels: 'Zero downtime climate control for Manchester offices and clinics. Instant quote link in bio.',
    },
  };

  const sampleSections = [
    { id: 'hero', type: 'hero', title: 'Rapid Commercial HVAC & Heat Pump Engineering', body: 'Certified Manchester engineers on standby 24/7 with FirstReceive AI receptionist triage and instant digital quoting.' },
    { id: 'services', type: 'services', title: 'Core Mechanical Services', body: 'Emergency Callouts · Commercial Heat Pumps · F-Gas Compliance · Smart Building Controls' },
    { id: 'automation', type: 'automation', title: 'Receptionist, Onboarding & Billing Stack', body: 'Powered by FirstReceive (Receptionist), Signupify instant booking, and IntoBill automated invoicing.' },
  ];

  const sampleCodebase = buildTransferableCodebase({
    businessName: 'Meridian Climate & HVAC',
    industry: 'HVAC & Mechanical Engineering',
    city: 'Manchester',
    tone: 'Direct & Technical',
    websiteTier: 'five_to_ten',
    heroImageUrl: '/src/assets/images/directory_precision_hvac_1796673673143.jpg',
    heroHeadline: '24/7 Commercial HVAC & Heat Pump Dispatch in Manchester',
    heroSubheadline: 'Every enquiry answered in under 5 seconds by FirstReceive receptionist, booked via Signupify, and billed via IntoBill.',
    sections: sampleSections,
    videoStoryboard: sampleStoryboard,
  });

  db.prepare(`
    INSERT INTO website_builds (
      id, tenant_id, business_id, requested_by_user_id, business_name, industry, city, tone,
      hero_headline, hero_subheadline, sections_json, video_storyboard_json, video_duration_sec,
      social_formats_json, transfer_bundle_json, sale_status, sale_price_gbp, approved_by_admin_id,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'build_meridian_demo',
    'tenant_prospects_uk',
    'biz_meridian_climate',
    'seed_system',
    'Meridian Climate & HVAC',
    'HVAC & Mechanical Engineering',
    'Manchester',
    'Direct & Technical',
    '24/7 Commercial HVAC & Heat Pump Dispatch in Manchester',
    'Every enquiry answered in under 5 seconds by FirstReceive receptionist, booked via Signupify, and billed via IntoBill.',
    JSON.stringify(sampleSections),
    JSON.stringify(sampleStoryboard),
    4,
    JSON.stringify(['16:9 Hero', '9:16 TikTok/Reels/Shorts', '1:1 Feed']),
    JSON.stringify(sampleCodebase),
    'pending_management_review',
    1450,
    null,
    now,
    now
  );

  db.prepare(`
    INSERT INTO audit_logs (
      id, tenant_id, actor_id, actor_role, action, resource_type, resource_id,
      ip_address, status, latency_ms, metadata_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    `aud_${crypto.randomUUID().slice(0, 8)}`,
    'tenant_siteworks_hq',
    'system_bootstrap',
    'management_admin',
    'SYSTEM_INITIALIZED',
    'platform',
    'siteworks_core',
    '127.0.0.1',
    'success',
    2.1,
    JSON.stringify({ note: 'Siteworks multi-tenant pipeline and Harness2 experience library initialized' }),
    now
  );
}
