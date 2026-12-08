import {
  buildStructuredPagesForTier,
  getTierMetadata,
  resolveWebsiteTier,
  type WebsitePageSpec,
  type WebsiteTier,
} from './websiteArchitecture.ts';

export interface CodebaseSection {
  id: string;
  type: string;
  title: string;
  body: string;
}

export interface CodebaseStoryboard {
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
}

export interface TransferableCodebase {
  schemaVersion: string;
  managementOnlySale: boolean;
  generator: string;
  businessName: string;
  industry: string;
  city: string;
  websiteTier: WebsiteTier;
  tierLabel: string;
  pageCount: number;
  heroImageUrl: string | null;
  pages: WebsitePageSpec[];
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

function escapeHtml(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeImageUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^\/src\/assets\/[a-zA-Z0-9._\-\/]+$/.test(trimmed)) return trimmed;
  if (/^https?:\/\/[a-zA-Z0-9._\-\/]+/.test(trimmed)) return trimmed;
  return null;
}

export function buildTransferableCodebase(input: {
  businessName: string;
  industry: string;
  city: string;
  tone: string;
  heroHeadline: string;
  heroSubheadline: string;
  sections: CodebaseSection[];
  videoStoryboard: CodebaseStoryboard;
  websiteTier?: 'auto' | WebsiteTier;
  pages?: WebsitePageSpec[];
  heroImageUrl?: string | null;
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
}): TransferableCodebase {
  const tier = resolveWebsiteTier(input.industry, input.websiteTier);
  const tierMeta = getTierMetadata(tier);
  const safeImg = sanitizeImageUrl(input.heroImageUrl);

  const pages: WebsitePageSpec[] =
    input.pages && input.pages.length > 0
      ? input.pages
      : buildStructuredPagesForTier({
          businessName: input.businessName,
          industry: input.industry,
          city: input.city,
          tier,
          heroHeadline: input.heroHeadline,
          heroSubheadline: input.heroSubheadline,
          sections: input.sections,
        });

  const safeName = escapeHtml(input.businessName);
  const safeIndustry = escapeHtml(input.industry);
  const safeCity = escapeHtml(input.city);
  const safeHeroHeadline = escapeHtml(input.heroHeadline);
  const safeHeroSub = escapeHtml(input.heroSubheadline);

  const primary = input.videoStoryboard.palette?.primary || '#0F172A';
  const accent = input.videoStoryboard.palette?.accent || '#1D4ED8';
  const highlight = input.videoStoryboard.palette?.highlight || '#F59E0B';

  const isSingleScroll = tier === 'one_page';
  const pageCount = isSingleScroll ? 1 : pages.length;

  // Navigation items: anchors for 1-page scroll, clickable page routes for 2-5 or 5-10 pages
  const onePageAnchors = [
    { target: 'sec-services', label: 'Services' },
    { target: 'sec-process', label: 'Process' },
    { target: 'sec-pricing', label: 'Pricing' },
    { target: 'sec-reviews', label: 'Reviews' },
    { target: 'sec-automation', label: 'Book & Pay' },
  ];

  const primaryNavHtml = isSingleScroll
    ? onePageAnchors
        .map(
          (a) =>
            `<a href="#${a.target}" class="nav-link" data-scroll-target="${a.target}">${escapeHtml(a.label)}</a>`
        )
        .join('\n')
    : pages
        .slice(0, 5)
        .map(
          (p, idx) =>
            `<button type="button" class="nav-link${idx === 0 ? ' is-active' : ''}" data-page-link="${escapeHtml(p.slug)}">${escapeHtml(p.navLabel)}</button>`
        )
        .join('\n');

  const secondarySubnavHtml =
    !isSingleScroll && pages.length > 5
      ? `<div class="subnav-bar" aria-label="All website pages">
          <div class="subnav-inner">
            <span class="subnav-label">Pages (${pages.length}):</span>
            <div class="subnav-links">
              ${pages
                .map(
                  (p, idx) =>
                    `<button type="button" class="subnav-pill${idx === 0 ? ' is-active' : ''}" data-page-link="${escapeHtml(p.slug)}">0${idx + 1}. ${escapeHtml(p.navLabel)}</button>`
                )
                .join('')}
            </div>
          </div>
        </div>`
      : '';

  const automationStripHtml = `
    <section id="sec-automation" class="automation-strip">
      <div class="card">
        <span class="kicker">firstreceive.com · Receptionist System</span>
        <h3>24/7 AI Receptionist</h3>
        <p>Answers every visitor enquiry in ${safeCity}, qualifies urgency, and books callbacks immediately.</p>
        <form id="receptionist" class="inline-form">
          <input type="text" id="fr-name" placeholder="Your name" required />
          <input type="text" id="fr-contact" placeholder="Phone or email" required />
          <input type="text" id="fr-msg" placeholder="How can ${safeName} help?" required />
          <button type="submit" class="cta-btn">Send to FirstReceive Receptionist</button>
        </form>
        <p id="fr-status" class="status-note"></p>
      </div>

      <div class="card" id="billing">
        <span class="kicker">signupify.io &amp; intobill.com</span>
        <h3>Automated Onboarding &amp; Invoicing</h3>
        <p>Clients complete digital intake via Signupify and settle quotes instantly via IntoBill payment links.</p>
        <div class="stack-links">
          <button type="button" id="signupify-trigger" class="ghost-btn">Open Signupify Intake</button>
          <button type="button" id="intobill-trigger" class="ghost-btn">Trigger IntoBill Invoice</button>
        </div>
        <p id="stack-status" class="status-note"></p>
      </div>
    </section>
  `;

  const heroSectionHtml = `
    <section class="hero" id="sec-hero">
      <div class="hero-copy">
        <p class="eyebrow">${safeIndustry} · ${safeCity}</p>
        <h1>${safeHeroHeadline}</h1>
        <p class="sub">${safeHeroSub}</p>
        <div class="hero-actions">
          ${
            isSingleScroll
              ? `<a class="cta-btn" href="#sec-automation" data-scroll-target="sec-automation">Book via Signupify</a>
                 <a class="ghost-btn" href="#sec-services" data-scroll-target="sec-services">Explore Services</a>`
              : `<button type="button" class="cta-btn" data-page-link="${escapeHtml(pages[pages.length - 1]?.slug || 'book')}">Book Online</button>
                 <button type="button" class="ghost-btn" data-page-link="${escapeHtml(pages[1]?.slug || 'services')}">View All ${pages.length} Pages</button>`
          }
        </div>
      </div>
      <div class="hero-video-wrap">
        <canvas id="siteworks-hero-video" width="960" height="540" aria-label="${safeName} ${input.videoStoryboard.durationSec}s hero video"></canvas>
        <p class="video-caption">${input.videoStoryboard.durationSec}s Auto-Generated Hero Video · ${safeIndustry}</p>
      </div>
    </section>
    ${
      safeImg
        ? `<section class="photo-banner">
            <img src="${escapeHtml(safeImg)}" alt="${safeName} showcasing ${safeIndustry} in ${safeCity}" />
          </section>`
        : ''
    }
  `;

  let bodyPagesHtml = '';
  if (isSingleScroll) {
    const scrollPage = pages[0];
    const blocks = scrollPage.blocks || [];
    const anchorIds = ['sec-services', 'sec-process', 'sec-pricing', 'sec-reviews'];
    bodyPagesHtml = `
      ${heroSectionHtml}
      ${blocks
        .map(
          (blk, idx) => `
          <section id="${anchorIds[idx] || `sec-block-${idx}`}" class="scroll-band${idx % 2 === 1 ? ' is-tinted' : ''}">
            <div class="band-inner">
              <div>
                <span class="kicker">0${idx + 1}. ${escapeHtml(blk.metric || safeIndustry)}</span>
                <h2>${escapeHtml(blk.heading)}</h2>
                <p class="band-copy">${escapeHtml(blk.copy)}</p>
              </div>
              <div class="band-grid">
                ${input.sections
                  .map(
                    (s, sIdx) => `
                    <article class="card">
                      <span class="kicker">0${sIdx + 1}. ${escapeHtml(s.type)}</span>
                      <h3>${escapeHtml(s.title)}</h3>
                      <p>${escapeHtml(s.body)}</p>
                    </article>`
                  )
                  .join('')}
              </div>
            </div>
          </section>`
        )
        .join('\n')}
      ${automationStripHtml}
    `;
  } else {
    bodyPagesHtml = pages
      .map((pg, idx) => {
        const nextPage = pages[(idx + 1) % pages.length];
        const blocksHtml = pg.blocks
          .map(
            (b, bIdx) => `
            <article class="card">
              <span class="kicker">0${bIdx + 1}${b.metric ? ` · ${escapeHtml(b.metric)}` : ''}</span>
              <h3>${escapeHtml(b.heading)}</h3>
              <p>${escapeHtml(b.copy)}</p>
            </article>`
          )
          .join('\n');

        return `
        <div class="page-view${idx === 0 ? ' is-active' : ''}" data-page-view="${escapeHtml(pg.slug)}">
          ${
            idx === 0
              ? heroSectionHtml
              : `<section class="subpage-hero">
                  <div class="subpage-hero-inner">
                    <span class="kicker">Page 0${idx + 1} of 0${pages.length} · ${safeName}</span>
                    <h1>${escapeHtml(pg.headline)}</h1>
                    <p class="sub">${escapeHtml(pg.intro)}</p>
                  </div>
                </section>`
          }
          <section class="grid">
            ${blocksHtml}
          </section>
          ${idx === 0 || idx === pages.length - 1 ? automationStripHtml : ''}
          <section class="page-pager">
            <span class="pager-meta">${escapeHtml(pg.title)}</span>
            <button type="button" class="ghost-btn" data-page-link="${escapeHtml(nextPage.slug)}">
              Continue to ${escapeHtml(nextPage.navLabel)} →
            </button>
          </section>
        </div>`;
      })
      .join('\n');
  }

  const footerLinksHtml = isSingleScroll
    ? onePageAnchors
        .map((a) => `<a href="#${a.target}" data-scroll-target="${a.target}">${escapeHtml(a.label)}</a>`)
        .join('')
    : pages
        .map(
          (p) =>
            `<button type="button" class="footer-link-btn" data-page-link="${escapeHtml(p.slug)}">${escapeHtml(p.navLabel)}</button>`
        )
        .join('');

  const indexHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeName} — ${safeIndustry} in ${safeCity}</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <header class="topbar">
    <span class="brand">${safeName}</span>
    <nav class="nav" aria-label="Primary navigation">
      ${primaryNavHtml}
    </nav>
    ${
      isSingleScroll
        ? `<a class="cta-btn" href="#sec-automation" data-scroll-target="sec-automation">Ask Receptionist</a>`
        : `<button type="button" class="cta-btn" data-page-link="${escapeHtml(pages[pages.length - 1]?.slug || 'home')}">Enquire Now</button>`
    }
  </header>
  ${secondarySubnavHtml}

  <main>
    ${bodyPagesHtml}
  </main>

  <footer class="site-footer">
    <div class="footer-inner">
      <div>
        <strong>${safeName}</strong>
        <p>${safeIndustry} · ${safeCity} · ${escapeHtml(tierMeta.label)}</p>
      </div>
      <div class="footer-links">
        ${footerLinksHtml}
      </div>
    </div>
  </footer>

  <script>
    window.__SITEWORKS_SITE__ = ${JSON.stringify({
      businessName: input.businessName,
      industry: input.industry,
      city: input.city,
      websiteTier: tier,
      pageCount,
      pages: pages.map((p) => ({ slug: p.slug, title: p.title, navLabel: p.navLabel })),
      storyboard: input.videoStoryboard,
    })};
  </script>
  <script src="./app.js"></script>
</body>
</html>`;

  const stylesCss = `:root {
  --primary: ${primary};
  --accent: ${accent};
  --highlight: ${highlight};
  --bg: #fafafa;
  --surface: #ffffff;
  --border: #e2e8f0;
  --text: #0f172a;
  --muted: #475569;
}
* { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--text); line-height: 1.5; }
.topbar { position: sticky; top: 0; z-index: 30; display: flex; align-items: center; justify-content: space-between; gap: 1.5rem; padding: 0.9rem 2rem; background: rgba(255,255,255,0.96); backdrop-filter: blur(8px); border-bottom: 1px solid var(--border); }
.brand { font-weight: 700; font-size: 1.05rem; white-space: nowrap; }
.nav { display: flex; flex-wrap: wrap; gap: 1.25rem; font-size: 0.875rem; align-items: center; }
.nav-link { background: transparent; border: 0; padding: 0.25rem 0; font: inherit; color: var(--muted); text-decoration: none; cursor: pointer; white-space: nowrap; border-bottom: 2px solid transparent; transition: color 0.15s, border-color 0.15s; }
.nav-link:hover, .nav-link.is-active { color: var(--text); border-bottom-color: var(--accent); font-weight: 600; }
.subnav-bar { background: #f1f5f9; border-bottom: 1px solid var(--border); padding: 0.55rem 2rem; }
.subnav-inner { max-width: 1120px; margin: 0 auto; display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap; }
.subnav-label { font-size: 0.75rem; font-weight: 600; color: var(--muted); }
.subnav-links { display: flex; flex-wrap: wrap; gap: 0.4rem; }
.subnav-pill { border: 1px solid var(--border); background: var(--surface); color: var(--muted); border-radius: 0.45rem; padding: 0.3rem 0.65rem; font-size: 0.75rem; cursor: pointer; }
.subnav-pill.is-active { background: var(--primary); color: #fff; border-color: var(--primary); }
.hero { max-width: 1120px; margin: 0 auto; padding: 3rem 2rem; display: grid; gap: 2rem; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); align-items: center; }
.eyebrow { color: var(--accent); font-size: 0.8rem; font-weight: 600; margin: 0 0 0.75rem; }
h1 { font-size: clamp(1.95rem, 3.3vw, 2.85rem); line-height: 1.1; margin: 0; }
h2 { font-size: clamp(1.5rem, 2.4vw, 2rem); line-height: 1.15; margin: 0.4rem 0 0.75rem; }
.sub { color: var(--muted); line-height: 1.6; margin: 1rem 0 1.5rem; }
.hero-actions, .stack-links { display: flex; flex-wrap: wrap; gap: 0.75rem; }
.cta-btn { background: var(--accent); color: #fff; padding: 0.65rem 1.15rem; border-radius: 0.5rem; text-decoration: none; border: 0; font-weight: 600; font-size: 0.875rem; cursor: pointer; white-space: nowrap; }
.ghost-btn { background: var(--surface); color: var(--text); border: 1px solid var(--border); padding: 0.65rem 1.15rem; border-radius: 0.5rem; text-decoration: none; font-weight: 600; font-size: 0.875rem; cursor: pointer; white-space: nowrap; }
.hero-video-wrap canvas { width: 100%; border-radius: 0.75rem; display: block; background: #020617; }
.video-caption { font-size: 0.75rem; color: var(--muted); margin-top: 0.5rem; }
.photo-banner { max-width: 1120px; margin: 0 auto 1.5rem; padding: 0 2rem; }
.photo-banner img { width: 100%; max-height: 280px; object-fit: cover; border-radius: 0.85rem; border: 1px solid var(--border); display: block; }
.scroll-band { padding: 3rem 2rem; border-top: 1px solid var(--border); background: var(--bg); }
.scroll-band.is-tinted { background: #ffffff; }
.band-inner { max-width: 1120px; margin: 0 auto; display: grid; gap: 1.75rem; }
.band-copy { color: var(--muted); max-width: 65ch; margin: 0; }
.band-grid, .grid, .automation-strip { max-width: 1120px; margin: 0 auto; padding: 1.5rem 2rem; display: grid; gap: 1.25rem; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); }
.band-inner .band-grid { padding: 0; }
.subpage-hero { background: #ffffff; border-bottom: 1px solid var(--border); padding: 3rem 2rem; }
.subpage-hero-inner { max-width: 1120px; margin: 0 auto; }
.card { background: var(--surface); border: 1px solid var(--border); border-radius: 0.75rem; padding: 1.5rem; }
.card h3 { margin: 0.4rem 0 0.5rem; font-size: 1.05rem; }
.card p { margin: 0; color: var(--muted); font-size: 0.9rem; }
.kicker { font-size: 0.75rem; font-weight: 600; color: var(--accent); display: inline-block; }
.inline-form { display: grid; gap: 0.65rem; margin-top: 1rem; }
.inline-form input { padding: 0.6rem 0.75rem; border: 1px solid var(--border); border-radius: 0.5rem; font-size: 0.875rem; }
.status-note { font-size: 0.8rem; color: #047857; margin-top: 0.75rem; font-weight: 500; }
.page-view { display: none; }
.page-view.is-active { display: block; }
.page-pager { max-width: 1120px; margin: 1rem auto 2rem; padding: 1.25rem 2rem; display: flex; align-items: center; justify-content: space-between; gap: 1rem; border-top: 1px solid var(--border); }
.pager-meta { font-size: 0.8rem; color: var(--muted); }
.site-footer { border-top: 1px solid var(--border); background: var(--surface); margin-top: 2rem; }
.footer-inner { max-width: 1120px; margin: 0 auto; padding: 2rem; display: flex; flex-wrap: wrap; justify-content: space-between; gap: 1.5rem; font-size: 0.8rem; color: var(--muted); }
.footer-inner strong { color: var(--text); font-size: 0.9rem; }
.footer-links { display: flex; flex-wrap: wrap; gap: 1rem; align-items: center; }
.footer-links a, .footer-link-btn { color: var(--muted); text-decoration: none; background: transparent; border: 0; font: inherit; cursor: pointer; padding: 0; }
.footer-links a:hover, .footer-link-btn:hover { color: var(--text); text-decoration: underline; }
`;

  const appJs = `(function () {
  var cfg = window.__SITEWORKS_SITE__;
  var canvas = document.getElementById('siteworks-hero-video');
  if (canvas && cfg && cfg.storyboard) {
    var ctx = canvas.getContext('2d');
    var sb = cfg.storyboard;
    var dur = Math.min(5, Math.max(3, sb.durationSec || 4));
    var start = performance.now();
    function draw(now) {
      var t = ((now - start) / 1000) % dur;
      var scene = sb.scenes.find(function (s) { return t >= s.timeStart && t <= s.timeEnd; }) || sb.scenes[0];
      ctx.fillStyle = (sb.palette && sb.palette.primary) || '#0F172A';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = (sb.palette && sb.palette.highlight) || '#F59E0B';
      ctx.font = '600 20px sans-serif';
      ctx.fillText((cfg.businessName + ' · ' + cfg.industry).toUpperCase(), 56, 76);
      ctx.fillStyle = (sb.palette && sb.palette.text) || '#F8FAFC';
      ctx.font = '700 48px sans-serif';
      ctx.fillText(scene.headline, 56, 260);
      ctx.fillStyle = 'rgba(248,250,252,0.8)';
      ctx.font = '500 24px sans-serif';
      ctx.fillText(scene.subline, 56, 315);
      ctx.fillStyle = (sb.palette && sb.palette.highlight) || '#F59E0B';
      ctx.fillRect(56, 480, (canvas.width - 112) * (t / dur), 5);
      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }

  function notifyParentRoute(route) {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'siteworks:route', route: route }, '*');
      }
    } catch (e) {}
  }

  function navigateToPage(slug) {
    var views = document.querySelectorAll('[data-page-view]');
    if (!views.length) return;
    views.forEach(function (v) {
      v.classList.toggle('is-active', v.getAttribute('data-page-view') === slug);
    });
    document.querySelectorAll('[data-page-link]').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-page-link') === slug);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
    notifyParentRoute(slug);
  }

  document.querySelectorAll('[data-page-link]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var targetSlug = btn.getAttribute('data-page-link');
      if (targetSlug) navigateToPage(targetSlug);
    });
  });

  document.querySelectorAll('[data-scroll-target]').forEach(function (link) {
    link.addEventListener('click', function (e) {
      var id = link.getAttribute('data-scroll-target');
      var el = id && document.getElementById(id);
      if (el) {
        e.preventDefault();
        el.scrollIntoView({ behavior: 'smooth' });
        notifyParentRoute('#' + id);
      }
    });
  });

  window.addEventListener('message', function (ev) {
    if (!ev || !ev.data) return;
    if (ev.data.type === 'siteworks:navigate-page' && ev.data.slug) {
      navigateToPage(ev.data.slug);
    }
    if (ev.data.type === 'siteworks:scroll-section' && ev.data.sectionId) {
      var el = document.getElementById(ev.data.sectionId);
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }
  });

  var form = document.getElementById('receptionist');
  if (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var note = document.getElementById('fr-status');
      if (note) note.textContent = 'FirstReceive Receptionist queued your enquiry for ' + cfg.businessName + '.';
    });
  }

  var sBtn = document.getElementById('signupify-trigger');
  var iBtn = document.getElementById('intobill-trigger');
  var stackNote = document.getElementById('stack-status');
  if (sBtn) sBtn.addEventListener('click', function () {
    if (stackNote) stackNote.textContent = 'Signupify onboarding workflow initialized for ' + cfg.businessName + '.';
  });
  if (iBtn) iBtn.addEventListener('click', function () {
    if (stackNote) stackNote.textContent = 'IntoBill automated invoice link ready for ' + cfg.businessName + '.';
  });
})();`;

  const manifestJson = JSON.stringify(
    {
      schemaVersion: 'siteworks-codebase/1.1',
      managementOnlySale: true,
      businessName: input.businessName,
      industry: input.industry,
      city: input.city,
      websiteTier: tier,
      pageCount,
      pages: pages.map((p) => ({ slug: p.slug, title: p.title, navLabel: p.navLabel })),
      videoDurationSec: input.videoStoryboard.durationSec,
      integrations: {
        firstReceive: { url: 'https://firstreceive.com', scope: 'receptionist_only' },
        signupify: { url: 'https://signupify.io', scope: 'client_onboarding' },
        intoBill: { url: 'https://intobill.com', scope: 'automated_invoicing' },
        metarialAds: { url: 'https://web.metarial.xyz', scope: 'meta_advertising' },
      },
      videoStoryboard: input.videoStoryboard,
    },
    null,
    2
  );

  return {
    schemaVersion: 'siteworks-codebase/1.1',
    managementOnlySale: true,
    generator: 'Siteworks Automated Builder + Harness2',
    businessName: input.businessName,
    industry: input.industry,
    city: input.city,
    websiteTier: tier,
    tierLabel: tierMeta.label,
    pageCount,
    heroImageUrl: safeImg,
    pages,
    integrations: {
      firstReceiveReceptionistOnly: 'https://firstreceive.com',
      signupifyOnboarding: 'https://signupify.io',
      intoBillInvoicing: 'https://intobill.com',
      metarialAds: 'https://web.metarial.xyz',
    },
    qaReview: input.qaReview,
    metarialAdPlan: input.metarialAdPlan,
    files: {
      'index.html': indexHtml,
      'styles.css': stylesCss,
      'app.js': appJs,
      'manifest.json': manifestJson,
    },
  };
}
