export type UserRole = 'management_admin' | 'business_owner' | 'visitor';

export interface AuthUser {
  userId: string;
  tenantId: string;
  email: string;
  name: string;
  role: UserRole;
}

export interface ProspectListing {
  id: string;
  tenant_id: string;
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
}

export interface CompaniesHouseItem {
  companyNumber: string;
  companyName: string;
  companyStatus: string;
  companyType: string;
  dateOfCreation: string | null;
  addressSnippet: string;
  city: string;
  postcode: string;
  sicCodes: string[];
  sicDescriptions?: string[];
  inferredDomain: string;
  visibleWebsiteUrl?: string | null;
  hasWebsite: boolean;
  websiteCheckReason: string;
}

export interface CompaniesHouseSearchPayload {
  query: string;
  locationFilter: string | null;
  matchedIndustryLabel: string | null;
  matchedSicCodes: string[];
  totalResults: number;
  extractedCount: number;
  returnedCount: number;
  withoutWebsiteCount: number;
  filteredOutWithWebsiteCount: number;
  onlyWithoutWebsite: boolean;
  allCompanies: CompaniesHouseItem[];
  companiesWithoutWebsite: CompaniesHouseItem[];
  items: CompaniesHouseItem[];
  meta?: {
    cacheStatus?: string;
    latencyMs?: number;
  };
}

export interface OutreachCampaign {
  id: string;
  tenant_id: string;
  company_number: string;
  company_name: string;
  company_address: string;
  sic_codes_json: string;
  has_website: number;
  website_build_id: string | null;
  recipient_email: string | null;
  recipient_phone: string | null;
  email_subject: string;
  email_body: string;
  voice_call_script: string;
  email_status: string;
  call_status: string;
  created_at: string;
}

export interface VideoScene {
  timeStart: number;
  timeEnd: number;
  headline: string;
  subline: string;
  motion: string;
}

export interface VideoStoryboard {
  durationSec: number;
  industryHook: string;
  palette: {
    primary: string;
    accent: string;
    highlight: string;
    text: string;
  };
  scenes: VideoScene[];
  socialCaptions: {
    youtubeShorts: string;
    tiktok: string;
    instagramReels: string;
  };
}

export type WebsiteTier = 'one_page' | 'two_to_five' | 'five_to_ten';

export interface WebsitePageBlock {
  heading: string;
  copy: string;
  metric?: string;
}

export interface WebsitePageSpec {
  id: string;
  slug: string;
  navLabel: string;
  title: string;
  headline: string;
  intro: string;
  blocks: WebsitePageBlock[];
}

export interface TransferableCodebaseBundle {
  schemaVersion: string;
  managementOnlySale: boolean;
  generator: string;
  businessName: string;
  industry: string;
  city: string;
  websiteTier?: WebsiteTier;
  tierLabel?: string;
  pageCount?: number;
  heroImageUrl?: string | null;
  pages?: WebsitePageSpec[];
  integrations: {
    firstReceiveReceptionistOnly: string;
    signupifyOnboarding: string;
    intoBillInvoicing: string;
    metarialAds?: string;
  };
  qaReview?: {
    passed: boolean;
    score: number;
    checks: string[];
  };
  metarialAdPlan?: {
    headline: string;
    primaryText: string;
    targetAudience: string;
    cta: string;
  };
  files: {
    'index.html': string;
    'styles.css': string;
    'app.js': string;
    'manifest.json': string;
  };
}

export interface WebsiteBuild {
  id: string;
  tenant_id: string;
  business_id: string | null;
  requested_by_user_id: string;
  business_name: string;
  industry: string;
  city: string;
  tone: string;
  hero_headline: string;
  hero_subheadline: string;
  sections_json: string;
  video_storyboard_json: string;
  video_duration_sec: number;
  social_formats_json: string;
  transfer_bundle_json: string;
  sale_status: 'draft' | 'pending_management_review' | 'approved_for_sale' | 'sold_deployed';
  sale_price_gbp: number | null;
  approved_by_admin_id: string | null;
  created_at: string;
  updated_at?: string;
}

export interface WebsiteShowcaseItem {
  id: string;
  business_name: string;
  industry: string;
  city: string;
  websiteTier: WebsiteTier;
  tierLabel: string;
  tierSummary: string;
  pageCount: number;
  hero_headline: string;
  hero_subheadline: string;
  videoDurationSec: number;
  isCustomBuild?: boolean;
  bundle: TransferableCodebaseBundle;
}

export interface RevenueRecoveryReport {
  missedEnquiriesPerMonth: number;
  lostMonthlyEnquiryRevenueGbp: number;
  firstReceiveRecoveryGbp: number;
  signupifyRecoveryGbp: number;
  intoBillCashflowBoostGbp: number;
  totalRecoverableMonthlyGbp: number;
  totalRecoverableAnnualGbp: number;
  services: Array<{
    provider: 'firstreceive.com' | 'signupify.io' | 'intobill.com';
    title: string;
    monthlyRecoveryGbp: number;
    summary: string;
    automatedActions: string[];
  }>;
}

export interface HarnessExperience {
  id: string;
  agent_name: string;
  version: number;
  system_prompt: string;
  guardrails_json: string;
  probe_score: number;
  probe_notes: string;
  parent_version_id: string | null;
  is_active: number;
  created_at: string;
}

export interface HarnessRun {
  id: string;
  tenant_id: string;
  agent_name: string;
  experience_id: string;
  task_summary: string;
  phase: 'propose' | 'probe' | 'compose';
  candidate_score: number;
  baseline_score: number;
  adopted: number;
  diff_summary: string;
  latency_ms: number;
  created_at: string;
}

export interface AuditLogEntry {
  id: string;
  tenant_id: string;
  actor_id: string;
  actor_role: string;
  action: string;
  resource_type: string;
  resource_id: string;
  ip_address: string;
  status: string;
  latency_ms: number;
  metadata_json: string;
  created_at: string;
}

export interface SystemEnvStatusItem {
  envVar: string;
  label: string;
  requiredLevel: string;
  configured: boolean;
  usedBy: string[];
  howToObtain: string;
  whereToDeploy: string[];
}

export interface SystemEnvStatusPayload {
  deploymentRule: string;
  keys: SystemEnvStatusItem[];
}

