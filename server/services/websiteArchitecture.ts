import type { CodebaseSection, CodebaseStoryboard } from './codebaseExporter.ts';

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

export function getTierMetadata(tier: WebsiteTier): { label: string; summary: string; pageRange: string } {
  if (tier === 'one_page') {
    return {
      label: 'One-Page Scroll-Down Website',
      pageRange: '1 Scrolling Page · 6–7 Anchored Sections',
      summary:
        'Built for rapid-decision local trades, food & hospitality, and emergency callout businesses where visitors scroll cleanly from hero video to booking in seconds.',
    };
  }
  if (tier === 'two_to_five') {
    return {
      label: '2 to 5 Page Website',
      pageRange: '4–5 Dedicated Pages',
      summary:
        'Built for clinics, dental studios, solicitors, and local specialist practices requiring structured pages for services, credentials, fees, and intake.',
    };
  }
  return {
    label: '5 to 10 Page Website',
    pageRange: '6–9 Multi-Division Pages',
    summary:
      'Built for commercial contractors, multi-site engineering firms, industrial OEMs, and corporate advisories needing separate division, compliance, project proof, and portal pages.',
  };
}

export function recommendWebsiteTierForIndustry(industry: string): WebsiteTier {
  const lower = industry.toLowerCase();

  if (
    /(industrial|manufacturing|oem|enterprise|commercial|engineering|group|construction|logistics|energy|infrastructure|wealth|corporate|multi-site|architecture)/.test(
      lower
    )
  ) {
    return 'five_to_ten';
  }

  if (
    /(dental|dentist|clinic|healthcare|medical|physio|solicitor|legal|accountant|estate|property|salon|aesthetics|vet|veterinary|advisory|agency|studio|optician)/.test(
      lower
    )
  ) {
    return 'two_to_five';
  }

  return 'one_page';
}

export function resolveWebsiteTier(
  industry: string,
  requestedTier?: 'auto' | WebsiteTier
): WebsiteTier {
  if (requestedTier && requestedTier !== 'auto') {
    return requestedTier;
  }
  return recommendWebsiteTierForIndustry(industry);
}

export function buildStructuredPagesForTier(input: {
  businessName: string;
  industry: string;
  city: string;
  tier: WebsiteTier;
  heroHeadline: string;
  heroSubheadline: string;
  sections: CodebaseSection[];
}): WebsitePageSpec[] {
  const { businessName, industry, city, tier, heroHeadline, heroSubheadline, sections } = input;
  const s1 = sections[0];
  const s2 = sections[1];
  const s3 = sections[2];

  if (tier === 'one_page') {
    return [
      {
        id: 'scroll-overview',
        slug: 'overview',
        navLabel: 'Overview',
        title: `${businessName} — Scroll-Down Experience`,
        headline: heroHeadline,
        intro: heroSubheadline,
        blocks: [
          {
            heading: s1?.title || `Core ${industry} Services`,
            copy:
              s1?.body ||
              `Dedicated ${industry.toLowerCase()} specialists serving ${city} with verified turnaround times and upfront pricing.`,
            metric: 'Same-Day Response',
          },
          {
            heading: s2?.title || 'Transparent Local Process',
            copy:
              s2?.body ||
              `Tell us what you need in 30 seconds. FirstReceive AI receptionist confirms availability immediately and books your slot via Signupify.`,
            metric: '< 5s Answer Time',
          },
          {
            heading: s3?.title || 'Upfront Rates & Instant Payment',
            copy:
              s3?.body ||
              `Clear itemised quotes before work begins, followed by one-click IntoBill digital settlement on completion.`,
            metric: 'Zero Hidden Fees',
          },
          {
            heading: `Verified ${city} Reviews`,
            copy: `Rated 4.9/5 across local residential and commercial clients in ${city} for reliability, cleanliness, and communication.`,
            metric: '4.9 ★ Local Rating',
          },
        ],
      },
    ];
  }

  if (tier === 'two_to_five') {
    return [
      {
        id: 'page-home',
        slug: 'home',
        navLabel: 'Home',
        title: `${businessName} — Home`,
        headline: heroHeadline,
        intro: heroSubheadline,
        blocks: [
          {
            heading: s1?.title || `${industry} Practice in ${city}`,
            copy:
              s1?.body ||
              `Client-first ${industry.toLowerCase()} care and consultation across ${city}, engineered around clear outcomes and calm scheduling.`,
            metric: '4.9 ★ Client Score',
          },
          {
            heading: '24/7 FirstReceive Receptionist',
            copy: `Visitors and callers never hit voicemail. Every enquiry is triaged politely and routed straight to Signupify booking.`,
            metric: '100% Call Capture',
          },
          {
            heading: 'Transparent Fees & Retainers',
            copy: `Clear plan options and itemised IntoBill digital invoices so clients always know costs upfront.`,
            metric: 'Instant Digital Pay',
          },
        ],
      },
      {
        id: 'page-services',
        slug: 'services',
        navLabel: 'Services',
        title: `Services & Specialisms — ${businessName}`,
        headline: `Specialist ${industry} Services in ${city}`,
        intro: `Tailored programmes, clear deliverables, and rapid appointment availability across ${city}.`,
        blocks: [
          {
            heading: s1?.title || 'Core Assessment & Consultation',
            copy:
              s1?.body ||
              `Comprehensive initial diagnostic session with written roadmap, timeline, and transparent cost breakdown.`,
            metric: '45 Min Consultation',
          },
          {
            heading: s2?.title || 'Managed Delivery & Ongoing Care',
            copy:
              s2?.body ||
              `Structured execution led by accredited specialists with proactive progress milestones.`,
            metric: 'Accredited Team',
          },
          {
            heading: 'Priority Same-Week Appointments',
            copy: `Reserved rapid slots available via Signupify online intake for urgent cases across ${city}.`,
            metric: 'Same-Week Access',
          },
        ],
      },
      {
        id: 'page-team',
        slug: 'team',
        navLabel: 'About & Team',
        title: `Our Specialists — ${businessName}`,
        headline: `Experienced ${industry} Professionals`,
        intro: `Registered UK specialists combining technical depth with responsive client communication.`,
        blocks: [
          {
            heading: 'Senior Practice Leadership',
            copy: `Qualified directors overseeing every client engagement with full regulatory compliance and transparent accountability.`,
            metric: '15+ Yrs Experience',
          },
          {
            heading: `Anchored in ${city}`,
            copy: `Locally accessible team with modern consultation rooms, digital client onboarding, and verified client testimonials.`,
            metric: `${city} Practice`,
          },
          {
            heading: 'Quality Assurance Standards',
            copy: `Every engagement follows audited checklists and documented follow-up care.`,
            metric: 'ISO-Aligned Process',
          },
        ],
      },
      {
        id: 'page-booking',
        slug: 'book-and-pay',
        navLabel: 'Book & Pay',
        title: `Appointments & Fees — ${businessName}`,
        headline: `Book Online or Speak to Reception`,
        intro: `Use our 24/7 FirstReceive receptionist or instant Signupify intake to confirm your slot in under two minutes.`,
        blocks: [
          {
            heading: 'Initial Diagnostic / Consultation',
            copy: `Full review, written recommendations, and scope sign-off with immediate calendar lock.`,
            metric: 'Fixed Initial Fee',
          },
          {
            heading: 'Flexible Retainer & Care Plans',
            copy: `Monthly or milestone-based IntoBill invoices with instant card, Apple Pay, or bank transfer.`,
            metric: 'Auto Invoicing',
          },
          {
            heading: 'Emergency & Urgent Triage',
            copy: `Direct priority routing captured 24/7 via FirstReceive so urgent enquiries are never missed.`,
            metric: '24/7 Coverage',
          },
        ],
      },
    ];
  }

  // five_to_ten: 7 comprehensive enterprise/industrial/commercial pages
  return [
    {
      id: 'page-overview',
      slug: 'overview',
      navLabel: 'Overview',
      title: `${businessName} — Commercial Overview`,
      headline: heroHeadline,
      intro: heroSubheadline,
      blocks: [
        {
          heading: s1?.title || 'Commercial & Multi-Site Delivery',
          copy:
            s1?.body ||
            `End-to-end ${industry.toLowerCase()} engineering, installation, and lifecycle support across ${city} and UK commercial sites.`,
          metric: 'UK Nationwide',
        },
        {
          heading: 'SLA-Backed Rapid Response',
          copy: `24/7 FirstReceive emergency callout desk dispatching certified field teams within contractual response windows.`,
          metric: '4-Hour SLA',
        },
        {
          heading: 'Commercial Procurement Ready',
          copy: `Digital contractor onboarding via Signupify and PO-linked IntoBill milestone invoicing.`,
          metric: 'ISO & Safety Ready',
        },
      ],
    },
    {
      id: 'page-divisions',
      slug: 'divisions',
      navLabel: 'Divisions',
      title: `Operating Divisions — ${businessName}`,
      headline: `Specialist Divisions Across ${industry}`,
      intro: `Dedicated engineering, retrofit, and planned preventative maintenance teams operating from our ${city} hub.`,
      blocks: [
        {
          heading: 'Design & Specification Division',
          copy: `Site load modelling, CAD schematics, and compliance engineering before fabrication or rollout begins.`,
          metric: 'Full CAD & Specs',
        },
        {
          heading: 'Installation & Retrofit Teams',
          copy: `Phased commercial commissioning engineered to avoid operational downtime for occupied buildings.`,
          metric: 'Zero-Downtime Phasing',
        },
        {
          heading: '24/7 Maintenance & Emergency Desk',
          copy: `Planned annual servicing paired with telemetry-assisted fault dispatch.`,
          metric: '99.4% Uptime SLA',
        },
      ],
    },
    {
      id: 'page-capabilities',
      slug: 'capabilities',
      navLabel: 'Capabilities',
      title: `Technical Capabilities — ${businessName}`,
      headline: `Engineered Specifications & Equipment`,
      intro: s2?.body || `Industrial-grade capability backed by accredited engineers and audited safety systems.`,
      blocks: [
        {
          heading: 'High-Capacity Plant & Systems',
          copy: `Multi-zone commercial installations engineered for energy efficiency, regulatory compliance, and long asset life.`,
          metric: 'Up to 38% Savings',
        },
        {
          heading: 'Smart Building Telemetry',
          copy: `Automated fault alerts, remote diagnostics, and BMS integration across regional estates.`,
          metric: 'BMS Integrated',
        },
        {
          heading: 'Compliance Testing & Audits',
          copy: `Scheduled statutory inspection certificates delivered directly into client portals.`,
          metric: '100% Audit Trail',
        },
      ],
    },
    {
      id: 'page-case-studies',
      slug: 'case-studies',
      navLabel: 'Projects',
      title: `Case Studies — ${businessName}`,
      headline: `Delivered Projects Across ${city} & UK Estates`,
      intro: `Measurable energy, uptime, and compliance outcomes across commercial, healthcare, and logistics portfolios.`,
      blocks: [
        {
          heading: `${city} Regional Distribution Hub`,
          copy: `Completed full mechanical & controls retrofit over two weekend windows with zero warehouse downtime.`,
          metric: '£42,000 Annual Saved',
        },
        {
          heading: 'Multi-Site Clinical Estate Upgrade',
          copy: `Unified 14 clinic buildings under one 4-hour emergency SLA and automated statutory compliance schedule.`,
          metric: '14 Sites Unified',
        },
        {
          heading: 'Commercial Office Decarbonisation',
          copy: `Replaced legacy plant with modular high-efficiency systems and IntoBill milestone billing.`,
          metric: '-61% Carbon Output',
        },
      ],
    },
    {
      id: 'page-compliance',
      slug: 'compliance',
      navLabel: 'Compliance',
      title: `Accreditations & QA — ${businessName}`,
      headline: `Statutory Compliance & Safety Governance`,
      intro: `Full RAMS documentation, certified engineering credentials, and £10M public & employers liability cover.`,
      blocks: [
        {
          heading: 'Statutory Certification',
          copy: `Digital safety certificates issued immediately upon inspection completion.`,
          metric: 'Same-Day Certs',
        },
        {
          heading: 'RAMS & Site Induction Pack',
          copy: `Standardised risk assessments and method statements available through Signupify contractor onboarding.`,
          metric: 'HSE Compliant',
        },
        {
          heading: '£10M Commercial Liability',
          copy: `Comprehensive insurance schedules ready for tier-1 facilities procurement.`,
          metric: 'Tier-1 Approved',
        },
      ],
    },
    {
      id: 'page-leadership',
      slug: 'team',
      navLabel: 'Team',
      title: `Leadership & Field Engineers — ${businessName}`,
      headline: `Chartered Leadership & Field Specialists`,
      intro: `Directly employed, DBS-checked engineers and dedicated contract managers assigned to every commercial account.`,
      blocks: [
        {
          heading: 'Dedicated Account Directors',
          copy: `Single point of commercial escalation with quarterly performance reviews.`,
          metric: 'Named Director',
        },
        {
          heading: 'In-House Field Workforce',
          copy: `Uniformed, GPS-dispatched specialist vehicles stocked for first-time fix performance.`,
          metric: '89% First-Time Fix',
        },
      ],
    },
    {
      id: 'page-portal',
      slug: 'client-portal',
      navLabel: 'Portal & Billing',
      title: `Client Dispatch & Billing — ${businessName}`,
      headline: `24/7 Dispatch, Contractor Onboarding & Billing`,
      intro: s3?.body || `Raise urgent callouts via FirstReceive, complete procurement intake via Signupify, and settle milestone invoices via IntoBill.`,
      blocks: [
        {
          heading: 'Priority Callout Desk',
          copy: `Instant voice and web reception triaged 24/7/365 with live job reference numbers.`,
          metric: '24/7 Live Desk',
        },
        {
          heading: 'Purchase Order & IntoBill Pay',
          copy: `Automated B2B PDF invoices with bank-grade instant payment links and Xero/Sage sync.`,
          metric: 'PO & Instant Pay',
        },
      ],
    },
  ];
}

export interface CuratedShowcaseSeed {
  id: string;
  businessName: string;
  industry: string;
  city: string;
  tone: string;
  websiteTier: WebsiteTier;
  heroImageUrl: string | null;
  heroHeadline: string;
  heroSubheadline: string;
  sections: CodebaseSection[];
  videoStoryboard: CodebaseStoryboard;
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
}

export const CURATED_FULL_WEBSITE_SEEDS: CuratedShowcaseSeed[] = [
  {
    id: 'showcase_hearth_1page',
    businessName: 'Hearth & Grain Bakehouse',
    industry: 'Hospitality & Artisan Food',
    city: 'London',
    tone: 'Warm & Editorial',
    websiteTier: 'one_page',
    heroImageUrl: '/src/assets/images/directory_artisan_bakery_1796673671938.jpg',
    heroHeadline: 'Wood-Fired Sourdough & Wholesale Pastry Across East London',
    heroSubheadline:
      'Baked fresh at 4am daily in Shoreditch. Scroll for daily bake times, wholesale accounts, and instant FirstReceive order enquiries.',
    sections: [
      {
        id: 'bake-menu',
        type: 'services',
        title: 'Daily Sourdough, Viennoiserie & Wholesale Supply',
        body: 'Country loaves, laminated croissants, and bespoke hospitality wholesale crates delivered by 7:00am across E1–E8.',
      },
      {
        id: 'bake-process',
        type: 'process',
        title: '36-Hour Fermentation & Next-Morning Dispatch',
        body: 'Organic UK stoneground flour fermented slowly and dispatched warm with automated standing-order adjustments.',
      },
      {
        id: 'bake-stack',
        type: 'automation',
        title: 'Zero Missed Wholesale Orders',
        body: 'FirstReceive AI receptionist captures urgent catering enquiries while bakers are on the ovens, backed by Signupify trade onboarding and IntoBill weekly invoicing.',
      },
    ],
    videoStoryboard: {
      durationSec: 4,
      industryHook: 'Warm Out of the Shoreditch Oven at 6am',
      palette: { primary: '#1C1917', accent: '#B45309', highlight: '#F59E0B', text: '#FAFAF9' },
      scenes: [
        { timeStart: 0, timeEnd: 1.4, headline: 'Fresh at 6:00am', subline: '36-Hour Heritage Sourdough', motion: 'zoom-pan' },
        { timeStart: 1.4, timeEnd: 2.8, headline: 'Wholesale & Café Supply', subline: 'East London 7am Delivery', motion: 'slide-up' },
        { timeStart: 2.8, timeEnd: 4.0, headline: 'Reserve Trade Crate', subline: 'Hearth & Grain Bakehouse', motion: 'focus-lock' },
      ],
      socialCaptions: {
        youtubeShorts: 'Fresh Shoreditch sourdough out of the hearth at 6am. Trade & café supply open across East London.',
        tiktok: '36-hour fermentation straight to your café counter by 7am #EastLondonBakery #SourdoughUK',
        instagramReels: 'Morning loaves, laminated pastry, and seamless trade ordering in Shoreditch.',
      },
    },
    qaReview: {
      passed: true,
      score: 0.96,
      checks: [
        'One-page scroll anchor links verified across desktop and mobile viewports',
        'High-contrast warm neutral palette meets 4.5:1 WCAG AA legibility',
        'FirstReceive wholesale form + IntoBill weekly billing wired cleanly',
      ],
    },
    metarialAdPlan: {
      headline: 'East London Café & Hospitality Wholesale Sourdough',
      primaryText: '7am van delivery across Shoreditch, Hackney & the City. Book a free tasting box today.',
      targetAudience: 'Coffee shop & restaurant owners within 8 miles of E2 7DP',
      cta: 'Request Tasting Box',
    },
  },
  {
    id: 'showcase_aura_4page',
    businessName: 'Aura Dental & Facial Studio',
    industry: 'Private Dentistry & Healthcare',
    city: 'Birmingham',
    tone: 'Modern Clinical Care',
    websiteTier: 'two_to_five',
    heroImageUrl: '/src/assets/images/directory_dental_clinic_1796673672913.jpg',
    heroHeadline: 'Calm Private Dentistry & Digital Smile Design in Birmingham',
    heroSubheadline:
      'Same-day emergency triage, Invisalign clear aligners, and transparent 0% payment plans across four focused patient pages.',
    sections: [
      {
        id: 'dental-care',
        type: 'services',
        title: 'Preventive Family Dentistry & Smile Architecture',
        body: '3D intraoral scanning, Invisalign orthodontics, porcelain veneers, and minimally invasive hygiene therapy.',
      },
      {
        id: 'dental-triage',
        type: 'process',
        title: 'Same-Day Emergency Appointments',
        body: 'Every patient call or web message is triaged inside 5 seconds by FirstReceive receptionist and matched with open chair slots.',
      },
      {
        id: 'dental-intake',
        type: 'automation',
        title: 'Paperless Patient Onboarding & Transparent Plans',
        body: 'Medical history intake completes digitally via Signupify before arrival, with IntoBill instalment links ready at reception.',
      },
    ],
    videoStoryboard: {
      durationSec: 4,
      industryHook: 'Same-Day Birmingham Dental Care Without Waiting',
      palette: { primary: '#0F172A', accent: '#0F766E', highlight: '#2DD4BF', text: '#F8FAFC' },
      scenes: [
        { timeStart: 0, timeEnd: 1.4, headline: 'Digital Smile Design', subline: 'Colmore Row, Birmingham', motion: 'zoom-pan' },
        { timeStart: 1.4, timeEnd: 2.8, headline: 'Same-Day Triage', subline: '24/7 FirstReceive Booking', motion: 'slide-up' },
        { timeStart: 2.8, timeEnd: 4.0, headline: 'Book Your Consult', subline: 'Aura Dental Studio', motion: 'focus-lock' },
      ],
      socialCaptions: {
        youtubeShorts: '3D digital smile previews and same-day dental triage on Colmore Row, Birmingham.',
        tiktok: 'No clipboards, no waiting rooms — digital check-in & transparent dental plans in Birmingham.',
        instagramReels: 'Confident care at Aura Dental & Facial Studio. Book your consultation online.',
      },
    },
    qaReview: {
      passed: true,
      score: 0.97,
      checks: [
        '4-page clinical navigation verified (Home, Services, About & Team, Book & Pay)',
        'Calm high-trust teal & slate palette checked for patient readability',
        'Signupify medical intake & IntoBill plan triggers validated',
      ],
    },
    metarialAdPlan: {
      headline: 'Invisalign & Smile Consultation · Colmore Row',
      primaryText: 'See your 3D smile simulation on your first visit. Evening and Saturday slots open in Birmingham.',
      targetAudience: 'Adults 24–55 within 12 miles of Birmingham B3',
      cta: 'Book Assessment',
    },
  },
  {
    id: 'showcase_meridian_7page',
    businessName: 'Meridian Climate & HVAC',
    industry: 'HVAC & Mechanical Engineering',
    city: 'Manchester',
    tone: 'Direct & Technical',
    websiteTier: 'five_to_ten',
    heroImageUrl: '/src/assets/images/directory_precision_hvac_1796673673143.jpg',
    heroHeadline: 'Commercial Heat Pump, HVAC & F-Gas Engineering Across the UK',
    heroSubheadline:
      'A full 7-page industrial portal covering commercial divisions, case studies, compliance certificates, leadership, and 24/7 callout dispatch.',
    sections: [
      {
        id: 'hvac-divisions',
        type: 'services',
        title: 'Commercial Heat Pumps, Chillers & Plant Retrofits',
        body: 'Full turnkey mechanical engineering for multi-site estates, healthcare buildings, and distribution warehouses.',
      },
      {
        id: 'hvac-compliance',
        type: 'process',
        title: 'F-Gas Statutory Compliance & BMS Telemetry',
        body: 'Scheduled quarterly inspections with digital compliance packs and 4-hour emergency SLA across Greater Manchester.',
      },
      {
        id: 'hvac-portal',
        type: 'automation',
        title: '24/7 Dispatch Desk & PO Milestone Billing',
        body: 'FirstReceive answers every out-of-hours plant failure call, Signupify onboards commercial contractors, and IntoBill issues PO-referenced invoices.',
      },
    ],
    videoStoryboard: {
      durationSec: 4,
      industryHook: '24/7 Commercial HVAC & Heat Pump Dispatch',
      palette: { primary: '#0F172A', accent: '#1D4ED8', highlight: '#F59E0B', text: '#F8FAFC' },
      scenes: [
        { timeStart: 0, timeEnd: 1.4, headline: 'Plant Offline?', subline: '4-Hour Commercial SLA', motion: 'zoom-pan' },
        { timeStart: 1.4, timeEnd: 2.8, headline: 'F-Gas & Heat Pumps', subline: 'Multi-Site Engineering', motion: 'slide-up' },
        { timeStart: 2.8, timeEnd: 4.0, headline: 'Dispatch Engineer', subline: 'Meridian Climate & HVAC', motion: 'focus-lock' },
      ],
      socialCaptions: {
        youtubeShorts: '24/7 commercial HVAC and heat pump engineering across Greater Manchester with 4-hour SLA.',
        tiktok: 'Inside a zero-downtime warehouse heat-pump retrofit by Meridian Climate engineers.',
        instagramReels: 'Protecting uptime and energy efficiency across UK commercial estates.',
      },
    },
    qaReview: {
      passed: true,
      score: 0.95,
      checks: [
        'All 7 enterprise navigation routes verified (Overview, Divisions, Capabilities, Projects, Compliance, Team, Portal)',
        'Industrial navy & amber contrast calibrated for technical procurement teams',
        'PO billing + FirstReceive 24/7 fault callout form interactive',
      ],
    },
    metarialAdPlan: {
      headline: 'Cut Commercial Heating Costs by Up to 38%',
      primaryText: 'F-Gas compliant heat pump retrofits & 24/7 emergency plant support across the North West.',
      targetAudience: 'Facilities managers & operations directors within 35 miles of Manchester',
      cta: 'Book Site Survey',
    },
  },
];
