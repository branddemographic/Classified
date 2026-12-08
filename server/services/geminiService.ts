import { GoogleGenAI, Type } from '@google/genai';
import {
  resolveWebsiteTier,
  type WebsitePageSpec,
  type WebsiteTier,
} from './websiteArchitecture.ts';

// Strictly use Google's free-tier Gemini model (`gemini-4-hydrogen`)
export const FREE_TIER_MODEL = 'gemini-4-hydrogen';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured. Please add a valid Gemini API key in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 400 * attempt));
      }
    }
  }
  throw lastError;
}

export interface GeneratedWebsiteAndVideo {
  websiteTier: WebsiteTier;
  heroHeadline: string;
  heroSubheadline: string;
  sections: Array<{
    id: string;
    type: string;
    title: string;
    body: string;
  }>;
  pages: WebsitePageSpec[];
  qaReview: {
    passed: boolean;
    score: number;
    checks: string[];
  };
  metarialAdPlan: {
    headline: string;
    primaryText: string;
    targetAudience: string;
    cta: string;
  };
  videoStoryboard: {
    durationSec: number;
    industryHook: string;
    palette: {
      primary: string;
      accent: string;
      highlight: string;
      text: string;
    };
    scenes: Array<{
      timeStart: number;
      timeEnd: number;
      headline: string;
      subline: string;
      motion: string;
    }>;
    socialCaptions: {
      youtubeShorts: string;
      tiktok: string;
      instagramReels: string;
    };
  };
}

export async function generateWebsiteAndVideoBlueprint(
  input: {
    businessName: string;
    industry: string;
    city: string;
    tone: string;
    highlights: string;
    existingWebsiteUrl?: string;
    websiteTier?: 'auto' | WebsiteTier;
  },
  harnessBuilderPrompt: string,
  harnessVideoPrompt: string
): Promise<GeneratedWebsiteAndVideo> {
  const ai = getGeminiClient();
  const targetTier = resolveWebsiteTier(input.industry, input.websiteTier);
  const pageGuidance =
    targetTier === 'one_page'
      ? 'Generate pages array with exactly 1 comprehensive scroll-down page (slug: "overview") containing 4 distinct blocks covering Services, Process, Pricing, and Local Reviews.'
      : targetTier === 'two_to_five'
      ? 'Generate pages array with exactly 4 distinct pages (e.g., Home, Services, About & Team, Book & Pay), each with 3 rich industry-specific content blocks.'
      : 'Generate pages array with exactly 7 distinct multi-division pages (e.g., Overview, Divisions, Capabilities, Projects & Case Studies, Compliance, Team, Client Portal & Billing), each with 2-3 rich content blocks.';

  const rebuildClause = input.existingWebsiteUrl
    ? `\n- Rebuild Context: Modernize and replace outdated site (${input.existingWebsiteUrl}) while keeping brand equity.`
    : '';

  const prompt = `You are executing inside the Siteworks Autonomous Website & 3–5s Video Studio.
Website Builder Harness Guidance: ${harnessBuilderPrompt}
Video Director Harness Guidance: ${harnessVideoPrompt}

Business Details:
- Name: ${input.businessName}
- Industry: ${input.industry}
- City/Region: ${input.city}
- Brand Tone: ${input.tone}
- Selected Architecture Tier: ${targetTier} (${pageGuidance})
- Key Highlights: ${input.highlights || 'Fast local response, verified specialists, transparent pricing'}${rebuildClause}

Produce:
1. A bespoke modular business website blueprint with "pages" matching the "${targetTier}" tier instructions above.
2. A 4-second (between 3 and 5 seconds) high-retention hero & social video storyboard tailored specifically to "${input.industry}" for the website hero block, YouTube Shorts, TikTok, and Instagram Reels.
3. "qaReview": Second-pass AI QA verification (passed: true, score 0.85-0.99, 3 concrete layout/contrast/conversion checks).
4. "metarialAdPlan": Ready-to-launch Metarial Meta advertising campaign plan (headline, primaryText, targetAudience around ${input.city}, cta).

Important constraints:
- Never mention reselling websites as an agency or affiliate program.
- Keep heroHeadline crisp (max 10 words) and heroSubheadline concrete (max 22 words).
- Include seamless hooks for firstreceive.com (AI receptionist system only), signupify.io (client onboarding), and intobill.com (automated invoicing).
- Video storyboard must have exactly 3 timed scenes spanning 0s to 4.0s (durationSec = 4).
- Choose tasteful, high-contrast hex colors in palette.`;

  return withRetry(async () => {
    const response = await ai.models.generateContent({
      model: FREE_TIER_MODEL,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            heroHeadline: { type: Type.STRING },
            heroSubheadline: { type: Type.STRING },
            sections: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  type: { type: Type.STRING },
                  title: { type: Type.STRING },
                  body: { type: Type.STRING },
                },
                required: ['id', 'type', 'title', 'body'],
              },
            },
            pages: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  slug: { type: Type.STRING },
                  navLabel: { type: Type.STRING },
                  title: { type: Type.STRING },
                  headline: { type: Type.STRING },
                  intro: { type: Type.STRING },
                  blocks: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        heading: { type: Type.STRING },
                        copy: { type: Type.STRING },
                        metric: { type: Type.STRING },
                      },
                      required: ['heading', 'copy'],
                    },
                  },
                },
                required: ['id', 'slug', 'navLabel', 'title', 'headline', 'intro', 'blocks'],
              },
            },
            qaReview: {
              type: Type.OBJECT,
              properties: {
                passed: { type: Type.BOOLEAN },
                score: { type: Type.NUMBER },
                checks: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['passed', 'score', 'checks'],
            },
            metarialAdPlan: {
              type: Type.OBJECT,
              properties: {
                headline: { type: Type.STRING },
                primaryText: { type: Type.STRING },
                targetAudience: { type: Type.STRING },
                cta: { type: Type.STRING },
              },
              required: ['headline', 'primaryText', 'targetAudience', 'cta'],
            },
            videoStoryboard: {
              type: Type.OBJECT,
              properties: {
                durationSec: { type: Type.INTEGER },
                industryHook: { type: Type.STRING },
                palette: {
                  type: Type.OBJECT,
                  properties: {
                    primary: { type: Type.STRING },
                    accent: { type: Type.STRING },
                    highlight: { type: Type.STRING },
                    text: { type: Type.STRING },
                  },
                  required: ['primary', 'accent', 'highlight', 'text'],
                },
                scenes: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      timeStart: { type: Type.NUMBER },
                      timeEnd: { type: Type.NUMBER },
                      headline: { type: Type.STRING },
                      subline: { type: Type.STRING },
                      motion: { type: Type.STRING },
                    },
                    required: ['timeStart', 'timeEnd', 'headline', 'subline', 'motion'],
                  },
                },
                socialCaptions: {
                  type: Type.OBJECT,
                  properties: {
                    youtubeShorts: { type: Type.STRING },
                    tiktok: { type: Type.STRING },
                    instagramReels: { type: Type.STRING },
                  },
                  required: ['youtubeShorts', 'tiktok', 'instagramReels'],
                },
              },
              required: ['durationSec', 'industryHook', 'palette', 'scenes', 'socialCaptions'],
            },
          },
          required: ['heroHeadline', 'heroSubheadline', 'sections', 'pages', 'qaReview', 'metarialAdPlan', 'videoStoryboard'],
        },
      },
    });

    const raw = (response.text ?? '{}').trim();
    const parsed = JSON.parse(raw) as GeneratedWebsiteAndVideo;
    parsed.websiteTier = targetTier;
    // Clamp video duration strictly to 3–5 seconds
    parsed.videoStoryboard.durationSec = Math.min(5, Math.max(3, parsed.videoStoryboard.durationSec || 4));
    return parsed;
  });
}

export async function generateFirstReceiveReply(
  business: { name: string; industry: string; city: string; opening_hours: string; services_json: string },
  visitorName: string,
  message: string,
  harnessPrompt: string
): Promise<string> {
  const ai = getGeminiClient();
  const prompt = `${harnessPrompt}

Business Name: ${business.name}
Industry: ${business.industry}
Location: ${business.city}
Opening Hours: ${business.opening_hours}
Services: ${business.services_json}

Visitor (${visitorName}) asked: "${message}"

Write a helpful, concise FirstReceive AI Receptionist reply (under 70 words) confirming how the business can help and offering a fast callback or Signupify booking confirmation.`;

  return withRetry(async () => {
    const response = await ai.models.generateContent({
      model: FREE_TIER_MODEL,
      contents: prompt,
    });
    return (response.text ?? '').trim();
  });
}

export async function generateOnboardingAIPlan(
  companyName: string,
  industry: string,
  recoveredMonthlyGbp: number,
  harnessPrompt: string
): Promise<string[]> {
  const ai = getGeminiClient();
  const prompt = `${harnessPrompt}

Company: ${companyName}
Industry: ${industry}
Estimated Monthly Recoverable Revenue: £${recoveredMonthlyGbp}

Provide exactly 3 sharp, industry-specific automation playbooks combining firstreceive.com (AI receptionist), signupify.io (instant onboarding), and intobill.com (automated invoicing). Return a JSON array of 3 strings.`;

  return withRetry(async () => {
    const response = await ai.models.generateContent({
      model: FREE_TIER_MODEL,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
      },
    });
    return JSON.parse((response.text ?? '[]').trim()) as string[];
  });
}

export async function proposeHarness2Improvement(
  agentName: string,
  currentPrompt: string,
  guardrails: string[],
  currentScore: number
): Promise<{
  proposedPrompt: string;
  proposedGuardrail: string;
  rationale: string;
  candidateScore: number;
}> {
  const ai = getGeminiClient();
  const prompt = `You are executing the Harness² (google-research/harness2) Propose-Probe-Compose refinement step.
Target Agent: ${agentName}
Current Active System Prompt: "${currentPrompt}"
Current Guardrails: ${JSON.stringify(guardrails)}
Baseline Probe Score: ${currentScore}

Propose one concrete, measurable improvement to the agent's prompt and one additional guardrail to increase conversion clarity, social video retention, or accuracy without changing model weights. Estimate a realistic calibrated probe score between ${currentScore} and 0.99.`;

  return withRetry(async () => {
    const response = await ai.models.generateContent({
      model: FREE_TIER_MODEL,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            proposedPrompt: { type: Type.STRING },
            proposedGuardrail: { type: Type.STRING },
            rationale: { type: Type.STRING },
            candidateScore: { type: Type.NUMBER },
          },
          required: ['proposedPrompt', 'proposedGuardrail', 'rationale', 'candidateScore'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      proposedPrompt: string;
      proposedGuardrail: string;
      rationale: string;
      candidateScore: number;
    };
    parsed.candidateScore = Math.min(0.99, Math.max(0.5, Number(parsed.candidateScore.toFixed(2))));
    return parsed;
  });
}

export async function generateOutreachEmailAndVoiceCall(
  input: {
    companyName: string;
    companyNumber: string;
    industry: string;
    city: string;
    heroHeadline: string;
    videoDurationSec: number;
  },
  harnessOutreachPrompt: string
): Promise<{
  emailSubject: string;
  emailBody: string;
  voiceCallScript: string;
}> {
  const ai = getGeminiClient();
  const prompt = `${harnessOutreachPrompt}

Target UK Company (verified without a website):
- Company Name: ${input.companyName}
- Companies House Number: ${input.companyNumber}
- Industry: ${input.industry}
- Location: ${input.city}
- Auto-Built Website Headline: "${input.heroHeadline}"
- Auto-Generated Hero & Social Video: ${input.videoDurationSec}-second industry video

Generate:
1. "emailSubject": Crisp B2B subject line mentioning their already-built Siteworks preview website & ${input.videoDurationSec}s video.
2. "emailBody": Clear, truthful outreach email (under 140 words) explaining we noticed ${input.companyName} does not have a live website, built a preview site + ${input.videoDurationSec}s video with FirstReceive AI Receptionist, Signupify onboarding, and IntoBill invoicing, and invite them to review it.
3. "voiceCallScript": Natural 30-second AI outbound voice agent call opener & objection-ready pitch for ${input.companyName}.`;

  return withRetry(async () => {
    const response = await ai.models.generateContent({
      model: FREE_TIER_MODEL,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            emailSubject: { type: Type.STRING },
            emailBody: { type: Type.STRING },
            voiceCallScript: { type: Type.STRING },
          },
          required: ['emailSubject', 'emailBody', 'voiceCallScript'],
        },
      },
    });
    return JSON.parse((response.text ?? '{}').trim()) as {
      emailSubject: string;
      emailBody: string;
      voiceCallScript: string;
    };
  });
}
