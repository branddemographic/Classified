import { useState, type FormEvent } from 'react';
import {
  Search,
  Database,
  Globe,
  Send,
  Check,
  ArrowRight,
  PhoneIncoming,
  Video,
  FileCheck2,
  Receipt,
  Megaphone,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';

interface SiteworksModelGraphicProps {
  onOpenCompaniesHouse: (areaQuery?: string) => void;
  onOpenFullWebsites?: () => void;
  onLoadSampleIntoStudio: (sample: {
    name: string;
    industry: string;
    city: string;
    existingWebsiteUrl?: string;
  }) => void;
}

const SAMPLES = [
  {
    domain: 'hearthandgrain.co.uk',
    category: 'Bakery · London',
    name: 'Hearth & Grain Bakehouse',
    summary: 'Warm editorial brand for a sourdough bakery & wholesale pastry kitchen.',
    industry: 'Hospitality & Artisan Food',
    city: 'London',
    accent: 'from-slate-900 to-blue-950',
    checks: [
      '4-second hero video tailored for hospitality',
      'FirstReceive AI receptionist for wholesale orders',
      'Instant Signupify catering intake & IntoBill invoicing',
    ],
  },
  {
    domain: 'meridianclimate.co.uk',
    category: 'HVAC Engineering · Manchester',
    name: 'Meridian Climate & HVAC',
    summary: 'High-contrast dispatch site for 24/7 commercial heating & heat-pump specialists.',
    industry: 'HVAC & Mechanical Engineering',
    city: 'Manchester',
    accent: 'from-slate-950 to-slate-800',
    checks: [
      'Oversized urgency headline + 4s dispatch video',
      '24/7 emergency call triage via FirstReceive',
      'F-Gas inspection booking & automated billing',
    ],
  },
  {
    domain: 'northgatelegal.co.uk',
    category: 'Solicitors · Leeds',
    name: 'Northgate Commercial Solicitors',
    summary: 'Refined corporate advisory site with digital client intake and retainers.',
    industry: 'Legal & Corporate Advisory',
    city: 'Leeds',
    accent: 'from-blue-950 to-slate-900',
    checks: [
      'Clean commercial practice overview & 4s intro loop',
      'Automated KYC & consultation booking via Signupify',
      'Retainer & milestone invoicing via IntoBill',
    ],
  },
];

const BUILT_IN_STACK = [
  {
    id: 'receptionist',
    label: 'AI receptionist',
    icon: PhoneIncoming,
    title: 'FirstReceive AI Receptionist (Receptionist System Only)',
    body: 'Every missed call and website enquiry answered in the business’s name within 5 seconds, with caller details routed directly to the owner.',
    preview: {
      caller: 'Hi, do you cover emergency commercial boiler callouts today?',
      reply: 'Thanks for calling Meridian Climate. I’m the FirstReceive AI receptionist — engineers are on standby in Manchester. May I take your name and postcode?',
      handoff: 'SMS to owner: New urgent callout lead from Sam (M1 5GD) queued for Signupify dispatch.',
    },
  },
  {
    id: 'video',
    label: '3–5s hero video',
    icon: Video,
    title: 'Auto-Rendered 3–5s Hero & Social Video',
    body: 'Every generated site automatically builds a 3–5s industry-specific video exported in 16:9 Website Hero, 9:16 TikTok/Reels/Shorts, and 1:1 Feed.',
    preview: {
      caller: 'Scene 1 (0–1.4s): Hook in first second · Scene 2 (1.4–2.8s): Verified proof',
      reply: 'Scene 3 (2.8–4.0s): Instant booking call-to-action locked for mobile & desktop.',
      handoff: 'Ready to download as .webm with YouTube Shorts, TikTok, and Instagram Reels captions.',
    },
  },
  {
    id: 'bookings',
    label: 'Bookings',
    icon: FileCheck2,
    title: 'Signupify Client Onboarding & Bookings',
    body: 'New leads move straight from the website or AI receptionist into digital scope sign-off, KYC intake, and instant calendar booking.',
    preview: {
      caller: 'Step 1: Select service & postcode · Step 2: Confirm time slot',
      reply: 'Step 3: Digital scope & deposit link triggered without manual back-and-forth.',
      handoff: 'Reduces signup drop-off by turning enquiries into confirmed jobs automatically.',
    },
  },
  {
    id: 'billing',
    label: 'Automated invoicing',
    icon: Receipt,
    title: 'IntoBill Same-Day AI Invoicing',
    body: 'Compresses billing delays into same-day itemized invoices and instant payment links triggered as soon as work completes.',
    preview: {
      caller: 'Job completed → Itemized invoice #INV-2041 drafted automatically',
      reply: 'Payment link sent via email & SMS with polite scheduled reminders.',
      handoff: 'Eliminates manual spreadsheet chasing and stale receivables.',
    },
  },
  {
    id: 'metarial',
    label: 'Metarial ads',
    icon: Megaphone,
    title: 'Direct Handoff to Metarial Meta Advertising',
    body: 'Every client site won by internal management passes straight to Metarial (web.metarial.xyz) with a Meta ad campaign written directly from their new site.',
    preview: {
      caller: 'Campaign Headline: Local Specialists Ready Today · Target: 15-mile radius',
      reply: 'Ad creative pairs the auto-generated 4s 9:16 video with the new Siteworks landing page.',
      handoff: 'Passes straight into Metarial when internal management marks the build Sold/Deployed.',
    },
  },
] as const;

export function SiteworksModelGraphic({
  onOpenCompaniesHouse,
  onOpenFullWebsites,
  onLoadSampleIntoStudio,
}: SiteworksModelGraphicProps) {
  const [activeFeature, setActiveFeature] = useState<(typeof BUILT_IN_STACK)[number]['id']>('receptionist');
  const [areaQuery, setAreaQuery] = useState('');
  const [rebuildUrl, setRebuildUrl] = useState('');

  const currentFeature =
    BUILT_IN_STACK.find((f) => f.id === activeFeature) ?? BUILT_IN_STACK[0];

  function handleAreaSubmit(e: FormEvent) {
    e.preventDefault();
    onOpenCompaniesHouse(areaQuery.trim() || 'Manchester');
  }

  function handleRebuildSubmit(e: FormEvent) {
    e.preventDefault();
    const cleaned = rebuildUrl.trim().replace(/^https?:\/\//i, '').split('/')[0] || 'legacy-site.co.uk';
    const guessedName = cleaned
      .replace(/\.(co\.uk|com|org|net|uk)$/i, '')
      .replace(/[-_]+/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());
    onLoadSampleIntoStudio({
      name: guessedName || 'Rebuilt Client Site',
      industry: 'Local Services',
      city: 'London',
      existingWebsiteUrl: rebuildUrl.trim(),
    });
  }

  const loopSteps = [
    {
      num: '01',
      title: 'Find',
      icon: Search,
      body: 'Query UK Companies House & local listings to filter out companies that already have a website and surface the highest-intent web-less buyers.',
    },
    {
      num: '02',
      title: 'Gather',
      icon: Database,
      body: 'Pull company numbers, registered locations, SIC services, hours, and local proof automatically—eliminating manual agency research.',
    },
    {
      num: '03',
      title: 'Build',
      icon: Globe,
      body: 'Generate a bespoke website + 3–5s hero/social video (verified by a second AI QA check) wired with FirstReceive, Signupify, and IntoBill.',
    },
    {
      num: '04',
      title: 'Pitch',
      icon: Send,
      body: 'Send the finished site via automated AI email & voice call ("Do you want to keep yours?"), then hand won clients to Metarial ads.',
    },
  ];

  return (
    <div className="bg-[#FAFAFA]">
      {/* Partner Strip (modeled on web.metarial.xyz/siteworks) */}
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4 text-xs">
          <span className="font-medium text-slate-400">Integrated Stack &amp; Partners</span>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-xs font-medium text-slate-700">
            <span>firstreceive.com</span>
            <span>signupify.io</span>
            <span>intobill.com</span>
            <span>metarial.xyz</span>
            <span>Companies House API</span>
            <span>Harness²</span>
          </div>
        </div>
      </div>

      {/* Four Steps. On Repeat. */}
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-6 py-16">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">
                Four steps. On repeat.
              </p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
                Choose the region or trade. Siteworks runs the pipeline.
              </h2>
            </div>
            <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-600">
              <ShieldCheck className="h-4 w-4 text-[#009767]" />
              <span>Internal Management-Only Sales (Zero External Agency Reselling)</span>
            </div>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {loopSteps.map((step) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.num}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-[#FAFAFA] p-6 transition-colors hover:border-slate-300"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-2xl font-bold tracking-tight text-slate-300">
                        {step.num}
                      </span>
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white">
                        <Icon className="h-4 w-4" />
                      </div>
                    </div>
                    <h3 className="mt-5 text-xl font-bold text-slate-900">{step.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">{step.body}</p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-5 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-950 px-5 py-3.5 text-xs text-slate-300">
            <span className="inline-flex items-center gap-2 font-mono">
              <RefreshCw className="h-3.5 w-3.5 text-[#00A5EF]" />
              <span>Then on to the next UK company without a website — verified by second-pass AI QA &amp; Harness².</span>
            </span>
            <button
              type="button"
              onClick={() => onOpenCompaniesHouse()}
              className="font-semibold text-white whitespace-nowrap hover:underline"
            >
              Launch Companies House →
            </button>
          </div>
        </div>
      </section>

      {/* What It Produces (Sample Websites) */}
      <section className="border-b border-slate-200 bg-[#FAFAFA]">
        <div className="mx-auto max-w-6xl px-6 py-16">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">
                What it produces
              </p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
                Websites businesses can&apos;t say no to.
              </h2>
              <p className="mt-2 max-w-2xl text-sm text-slate-600">
                Delivers full 1-page scroll-down sites, 2–5 page websites, and 5–10 page portals depending on the industry, with an auto-rendered 3–5s hero video.
              </p>
            </div>
            {onOpenFullWebsites && (
              <button
                type="button"
                onClick={onOpenFullWebsites}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 whitespace-nowrap shrink-0 hover:bg-slate-50"
              >
                <span>Open Full Websites Gallery</span>
                <ArrowRight className="h-3.5 w-3.5 text-[#1D4ED8]" />
              </button>
            )}
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {SAMPLES.map((s) => (
              <div
                key={s.domain}
                className="flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white"
              >
                <div>
                  <div className={`bg-gradient-to-br ${s.accent} p-5 text-white`}>
                    <div className="flex items-center justify-between font-mono text-[11px] text-slate-300">
                      <span>{s.domain}</span>
                      <span>Sample</span>
                    </div>
                    <p className="mt-5 text-xs text-amber-300">{s.category}</p>
                    <h3 className="mt-1 text-xl font-bold">{s.name}</h3>
                  </div>

                  <div className="p-5">
                    <p className="text-sm text-slate-600">{s.summary}</p>
                    <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-xs text-slate-700">
                      {s.checks.map((c) => (
                        <li key={c} className="flex items-start gap-2">
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#009767]" />
                          <span>{c}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="border-t border-slate-100 px-5 py-3.5">
                  <button
                    type="button"
                    onClick={() =>
                      onLoadSampleIntoStudio({
                        name: s.name,
                        industry: s.industry,
                        city: s.city,
                      })
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] hover:underline"
                  >
                    <span>Load sample into Studio</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Not Just the Site — Interactive Marketing & Conversion Stack */}
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-6 py-16">
          <div className="grid gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">
                Not just the site
              </p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
                Website, video &amp; marketing tools built into every build.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                Every Siteworks build delivers the website, a 3–5s hero &amp; social video, and automated revenue tools ready for internal management deployment.
              </p>

              <div className="mt-6 flex flex-wrap gap-2">
                {BUILT_IN_STACK.map((item) => {
                  const Icon = item.icon;
                  const active = item.id === activeFeature;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveFeature(item.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                        active
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-[#FAFAFA] text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="rounded-2xl border border-slate-200 bg-[#FAFAFA] p-6 sm:p-8">
                <h3 className="text-lg font-bold text-slate-900">{currentFeature.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{currentFeature.body}</p>

                <div className="mt-6 space-y-3 rounded-xl border border-slate-200 bg-white p-5 text-xs">
                  <div className="rounded-lg bg-slate-50 p-3 text-slate-700">
                    {currentFeature.preview.caller}
                  </div>
                  <div className="rounded-lg bg-blue-50 p-3 font-medium text-slate-900">
                    {currentFeature.preview.reply}
                  </div>
                  <div className="font-mono text-[11px] text-[#009767]">
                    {currentFeature.preview.handoff}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Why It Works + Metarial Advertising Handoff + Area Search & Rebuild Strip */}
          <div className="mt-12 grid gap-6 lg:grid-cols-12">
            <div className="rounded-2xl border border-slate-200 bg-slate-950 p-6 text-white lg:col-span-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#00A5EF]">
                Win the website. Scale with Metarial.
              </p>
              <h3 className="mt-2 text-xl font-bold">
                A cold pitch businesses actually open.
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                Instead of asking for a discovery call first, Siteworks shows the UK owner a finished site + 4s hero video with their name on it—checked by a second AI reviewer—and passes won clients to Metarial for Meta advertising.
              </p>
              <a
                href="https://web.metarial.xyz"
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400 hover:underline"
              >
                <span>Open Metarial Ads (web.metarial.xyz)</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </a>
            </div>

            <div className="grid gap-6 sm:grid-cols-2 lg:col-span-7">
              <form
                onSubmit={handleAreaSubmit}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-[#FAFAFA] p-6"
              >
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    See what it builds where you are.
                  </h3>
                  <p className="mt-1 text-xs text-slate-600">
                    Search UK Companies House for businesses in your area with no website and launch automated outreach.
                  </p>
                </div>
                <div className="mt-4 flex gap-2">
                  <input
                    type="text"
                    value={areaQuery}
                    onChange={(e) => setAreaQuery(e.target.value)}
                    placeholder="Area or trade (e.g. Manchester HVAC)"
                    className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs focus:border-[#1D4ED8] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[#1D4ED8] px-3.5 py-2 text-xs font-medium text-white whitespace-nowrap hover:bg-blue-800"
                  >
                    Find →
                  </button>
                </div>
              </form>

              <form
                onSubmit={handleRebuildSubmit}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-[#FAFAFA] p-6"
              >
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Existing website, rebuilt.
                  </h3>
                  <p className="mt-1 text-xs text-slate-600">
                    Enter an outdated domain to modernize its layout, 3–5s hero video, and conversion stack in the Studio.
                  </p>
                </div>
                <div className="mt-4 flex gap-2">
                  <input
                    type="text"
                    value={rebuildUrl}
                    onChange={(e) => setRebuildUrl(e.target.value)}
                    placeholder="e.g. oldplumbing.co.uk"
                    className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs focus:border-[#1D4ED8] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[#0F172A] px-3.5 py-2 text-xs font-medium text-white whitespace-nowrap hover:bg-slate-800"
                  >
                    Rebuild →
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
