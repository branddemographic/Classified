import crypto from 'node:crypto';
import type Database from 'better-sqlite3';
import type { AuthClaims } from '../auth/authService.ts';
import type { TenantCache } from '../cache/cacheLayer.ts';
import type { Harness2Engine } from '../harness2/harnessEngine.ts';
import { recordAuditLog } from '../middleware/security.ts';
import { buildTransferableCodebase } from './codebaseExporter.ts';
import { validateSafeOutboundUrl } from './companiesHouseService.ts';
import {
  generateOutreachEmailAndVoiceCall,
  generateWebsiteAndVideoBlueprint,
} from './geminiService.ts';

export interface OutreachTargetInput {
  companyNumber: string;
  companyName: string;
  industry: string;
  city: string;
  addressSnippet: string;
  sicCodes?: string[];
  hasWebsite?: boolean;
  recipientEmail?: string;
  recipientPhone?: string;
}

export interface OutreachCampaignRecord {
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

async function dispatchWebhook(
  envVarName: 'OUTREACH_EMAIL_WEBHOOK_URL' | 'OUTREACH_VOICE_WEBHOOK_URL',
  payload: Record<string, unknown>
): Promise<'dispatched' | 'ready_for_dispatch' | 'webhook_failed'> {
  const rawUrl = process.env[envVarName]?.trim();
  if (!rawUrl) {
    return 'ready_for_dispatch';
  }

  let safeUrl: URL;
  try {
    safeUrl = validateSafeOutboundUrl(rawUrl);
  } catch {
    return 'webhook_failed';
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(safeUrl.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timer);
    return res.ok ? 'dispatched' : 'webhook_failed';
  } catch {
    return 'webhook_failed';
  }
}

export async function runCompanyOutreachPipeline(
  deps: {
    db: Database.Database;
    cache: TenantCache;
    harnessEngine: Harness2Engine;
  },
  auth: AuthClaims,
  target: OutreachTargetInput,
  ipAddress: string
): Promise<{
  campaign: OutreachCampaignRecord;
  websiteBuild: unknown;
}> {
  if (target.hasWebsite) {
    throw new Error(
      `Outreach skipped: "${target.companyName}" already has an active website. Only UK companies without a website qualify for automated outreach.`
    );
  }

  const builderExp = deps.harnessEngine.getActiveExperience('website_builder');
  const videoExp = deps.harnessEngine.getActiveExperience('video_director');
  const outreachExp = deps.harnessEngine.getActiveExperience('outreach_agent');

  // 1. Automatically build the target company's bespoke website + 3-5s hero video
  const generated = await generateWebsiteAndVideoBlueprint(
    {
      businessName: target.companyName,
      industry: target.industry,
      city: target.city,
      tone: 'Direct & High-Converting',
      highlights: `Registered UK company (${target.companyNumber}) at ${target.addressSnippet}. Built automatically by Siteworks with FirstReceive Receptionist, Signupify onboarding, and IntoBill invoicing.`,
    },
    builderExp.system_prompt,
    videoExp.system_prompt
  );

  const buildId = `bld_${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  const socialFormats = ['16:9 Website Hero', '9:16 TikTok / Reels / YouTube Shorts', '1:1 Instagram Feed'];

  const transferBundle = buildTransferableCodebase({
    businessName: target.companyName,
    industry: target.industry,
    city: target.city,
    tone: 'Direct & High-Converting',
    heroHeadline: generated.heroHeadline,
    heroSubheadline: generated.heroSubheadline,
    sections: generated.sections,
    videoStoryboard: generated.videoStoryboard,
    websiteTier: generated.websiteTier,
    pages: generated.pages,
    qaReview: generated.qaReview,
    metarialAdPlan: generated.metarialAdPlan,
  });

  deps.db
    .prepare(
      `
      INSERT INTO website_builds (
        id, tenant_id, business_id, requested_by_user_id, business_name, industry, city, tone,
        hero_headline, hero_subheadline, sections_json, video_storyboard_json, video_duration_sec,
        social_formats_json, transfer_bundle_json, sale_status, sale_price_gbp, approved_by_admin_id,
        created_at, updated_at
      ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_management_review', NULL, NULL, ?, ?)
    `
    )
    .run(
      buildId,
      auth.tenantId,
      auth.userId,
      target.companyName,
      target.industry,
      target.city,
      'Direct & High-Converting',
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

  // 2. Generate AI email + AI voice call script referencing the auto-built website & 3-5s video
  const pitch = await generateOutreachEmailAndVoiceCall(
    {
      companyName: target.companyName,
      companyNumber: target.companyNumber,
      industry: target.industry,
      city: target.city,
      heroHeadline: generated.heroHeadline,
      videoDurationSec: generated.videoStoryboard.durationSec,
    },
    outreachExp.system_prompt
  );

  // 3. Dispatch automated Email & AI Voice Call via configured webhooks (if present & SSRF-validated)
  const emailStatus = target.recipientEmail
    ? await dispatchWebhook('OUTREACH_EMAIL_WEBHOOK_URL', {
        to: target.recipientEmail,
        companyName: target.companyName,
        companyNumber: target.companyNumber,
        subject: pitch.emailSubject,
        body: pitch.emailBody,
        websiteBuildId: buildId,
      })
    : 'ready_for_dispatch';

  const callStatus = target.recipientPhone
    ? await dispatchWebhook('OUTREACH_VOICE_WEBHOOK_URL', {
        to: target.recipientPhone,
        companyName: target.companyName,
        companyNumber: target.companyNumber,
        script: pitch.voiceCallScript,
        websiteBuildId: buildId,
      })
    : 'ready_for_dispatch';

  const campaignId = `out_${crypto.randomUUID().slice(0, 10)}`;
  deps.db
    .prepare(
      `
      INSERT INTO outreach_campaigns (
        id, tenant_id, company_number, company_name, company_address, sic_codes_json,
        has_website, website_build_id, recipient_email, recipient_phone,
        email_subject, email_body, voice_call_script, email_status, call_status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `
    )
    .run(
      campaignId,
      auth.tenantId,
      target.companyNumber,
      target.companyName,
      target.addressSnippet,
      JSON.stringify(target.sicCodes ?? []),
      buildId,
      target.recipientEmail ?? null,
      target.recipientPhone ?? null,
      pitch.emailSubject,
      pitch.emailBody,
      pitch.voiceCallScript,
      emailStatus,
      callStatus,
      now
    );

  deps.cache.invalidateTenant(auth.tenantId);
  deps.cache.invalidateTenant('tenant_siteworks_hq');

  recordAuditLog(deps.db, {
    tenantId: auth.tenantId,
    actorId: auth.userId,
    actorRole: auth.role,
    action: 'OUTREACH_CAMPAIGN_EXECUTED',
    resourceType: 'outreach_campaign',
    resourceId: campaignId,
    ipAddress,
    status: 'success',
    metadata: {
      companyNumber: target.companyNumber,
      websiteBuildId: buildId,
      emailStatus,
      callStatus,
    },
  });

  const campaign = deps.db
    .prepare('SELECT * FROM outreach_campaigns WHERE id = ?')
    .get(campaignId) as OutreachCampaignRecord;
  const websiteBuild = deps.db
    .prepare('SELECT * FROM website_builds WHERE id = ?')
    .get(buildId);

  return { campaign, websiteBuild };
}
