import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Download,
  ExternalLink,
  Layers,
  Maximize2,
  Minimize2,
  Monitor,
  Smartphone,
  Tablet,
} from 'lucide-react';
import type { WebsiteShowcaseItem, WebsiteTier } from '../types/siteworks';

interface FullWebsitesViewProps {
  token: string | null;
  selectedSiteId?: string | null;
  onLoadIntoStudio: (sample: {
    name: string;
    industry: string;
    city: string;
  }) => void;
}

type TierFilter = 'all' | WebsiteTier;
type ViewportMode = 'desktop' | 'tablet' | 'mobile';

const ONE_PAGE_SECTIONS = [
  { id: 'sec-hero', label: '01. Hero + Video' },
  { id: 'sec-services', label: '02. Services' },
  { id: 'sec-process', label: '03. Process' },
  { id: 'sec-pricing', label: '04. Pricing' },
  { id: 'sec-reviews', label: '05. Reviews' },
  { id: 'sec-automation', label: '06. Receptionist & Billing' },
];

function buildStandaloneDocument(item: WebsiteShowcaseItem): string {
  const { bundle } = item;
  const html = bundle.files['index.html'] || '';
  const css = bundle.files['styles.css'] || '';
  const js = bundle.files['app.js'] || '';
  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const withResolvedAssets = origin
    ? html.replace(/src="\/src\/assets\//g, `src="${origin}/src/assets/`)
    : html;

  return withResolvedAssets
    .replace('<link rel="stylesheet" href="./styles.css" />', `<style>${css}</style>`)
    .replace('<script src="./app.js"></script>', `<script>${js}</script>`);
}

export function FullWebsitesView({
  token,
  selectedSiteId,
  onLoadIntoStudio,
}: FullWebsitesViewProps) {
  const [websites, setWebsites] = useState<WebsiteShowcaseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tierFilter, setTierFilter] = useState<TierFilter>('all');
  const [activeId, setActiveId] = useState<string | null>(selectedSiteId || null);
  const [activeRoute, setActiveRoute] = useState<string>('overview');
  const [viewport, setViewport] = useState<ViewportMode>('desktop');
  const [isFullscreen, setIsFullscreen] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch('/api/builder/showcase', {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to load full websites.');
        return (data.websites || []) as WebsiteShowcaseItem[];
      })
      .then((list) => {
        if (cancelled) return;
        setWebsites(list);
        if (selectedSiteId && list.some((w) => w.id === selectedSiteId)) {
          setActiveId(selectedSiteId);
        } else if (list.length > 0 && (!activeId || !list.some((w) => w.id === activeId))) {
          setActiveId(list[0].id);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load websites.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token, selectedSiteId]);

  const filteredWebsites = useMemo(() => {
    if (tierFilter === 'all') return websites;
    return websites.filter((w) => w.websiteTier === tierFilter);
  }, [websites, tierFilter]);

  const activeSite = useMemo(() => {
    return (
      filteredWebsites.find((w) => w.id === activeId) ||
      filteredWebsites[0] ||
      websites[0] ||
      null
    );
  }, [filteredWebsites, websites, activeId]);

  useEffect(() => {
    if (!activeSite) return;
    const firstSlug = activeSite.bundle.pages?.[0]?.slug || 'overview';
    setActiveRoute(activeSite.websiteTier === 'one_page' ? '#sec-hero' : firstSlug);
  }, [activeSite?.id]);

  // Listen to interactive route/scroll updates emitted from inside the live iframe website
  useEffect(() => {
    const onMsg = (ev: MessageEvent) => {
      if (ev.data && ev.data.type === 'siteworks:route' && typeof ev.data.route === 'string') {
        setActiveRoute(ev.data.route);
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  const srcDoc = useMemo(() => {
    if (!activeSite) return '';
    return buildStandaloneDocument(activeSite);
  }, [activeSite]);

  function handleNavigatePage(slug: string) {
    setActiveRoute(slug);
    iframeRef.current?.contentWindow?.postMessage(
      { type: 'siteworks:navigate-page', slug },
      '*'
    );
  }

  function handleScrollSection(sectionId: string) {
    setActiveRoute(`#${sectionId}`);
    iframeRef.current?.contentWindow?.postMessage(
      { type: 'siteworks:scroll-section', sectionId },
      '*'
    );
  }

  function handleDownloadStandaloneHtml() {
    if (!activeSite) return;
    const fullHtml = buildStandaloneDocument(activeSite);
    const blob = new Blob([fullHtml], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeSite.business_name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${activeSite.websiteTier}.html`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const tierCards: Array<{ tier: WebsiteTier; title: string; scope: string; note: string }> = [
    {
      tier: 'one_page',
      title: '01. One-Page Scroll-Down',
      scope: '1 Page · 6–7 Anchored Sections',
      note: 'Trades, emergency callouts, bakeries, cafés, and fast-decision local services.',
    },
    {
      tier: 'two_to_five',
      title: '02. 2 to 5 Page Website',
      scope: '4–5 Navigable Pages',
      note: 'Dental studios, clinics, solicitors, accountants, salons, and property agencies.',
    },
    {
      tier: 'five_to_ten',
      title: '03. 5 to 10 Page Website',
      scope: '6–9 Multi-Division Pages',
      note: 'Commercial engineering, industrial OEMs, multi-site contractors, and corporate groups.',
    },
  ];

  const domainSlug = activeSite
    ? `${activeSite.business_name.toLowerCase().replace(/[^a-z0-9]+/g, '')}.co.uk`
    : 'siteworks.co.uk';

  return (
    <section className="mx-auto max-w-6xl px-6 py-12">
      {/* Page Header & Architecture Overview */}
      <div className="flex flex-col justify-between gap-6 border-b border-slate-200 pb-8 lg:flex-row lg:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">
            Full Website Delivery Showcase
          </p>
          <h1
            className="mt-2 font-bold tracking-tight text-slate-900"
            style={{ fontSize: 'clamp(1.85rem, 3vw, 2.75rem)', lineHeight: 1.1, textWrap: 'balance' }}
          >
            Complete 1-page scroll, 2–5 page &amp; 5–10 page websites tailored by industry.
          </h1>
          <p className="mt-2.5 max-w-2xl text-sm text-slate-600">
            Browse and interact with full live client websites delivered by Siteworks—complete with embedded 3–5s hero videos, FirstReceive AI receptionist, Signupify booking, and IntoBill payment triggers.
          </p>
        </div>

        {/* Tier Filter Bar */}
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 shrink-0">
          {(
            [
              { id: 'all', label: 'All Tiers' },
              { id: 'one_page', label: '1-Page Scroll' },
              { id: 'two_to_five', label: '2–5 Pages' },
              { id: 'five_to_ten', label: '5–10 Pages' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTierFilter(t.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                tierFilter === t.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Industry-to-Tier Architecture Strip */}
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {tierCards.map((tc) => {
          const isSelected = tierFilter === tc.tier;
          return (
            <button
              key={tc.tier}
              type="button"
              onClick={() => setTierFilter(isSelected ? 'all' : tc.tier)}
              className={`rounded-xl border p-4 text-left transition-colors ${
                isSelected
                  ? 'border-[#1D4ED8] bg-blue-50/40'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <p className="text-xs font-mono text-slate-500">{tc.scope}</p>
              <p className="mt-1 text-sm font-bold text-slate-900">{tc.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">{tc.note}</p>
            </button>
          );
        })}
      </div>

      {/* Delivered Website Selector */}
      {loading ? (
        <div className="mt-8 rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading full website deliverables...
        </div>
      ) : error ? (
        <div className="mt-8 rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
          {error}
        </div>
      ) : (
        <>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredWebsites.map((site) => {
              const selected = activeSite?.id === site.id;
              return (
                <button
                  key={site.id}
                  type="button"
                  onClick={() => setActiveId(site.id)}
                  className={`flex flex-col justify-between rounded-xl border p-5 text-left transition-colors ${
                    selected
                      ? 'border-[#1D4ED8] bg-white ring-1 ring-[#1D4ED8]'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div>
                    <p className="text-xs text-slate-500">
                      {site.industry} · {site.city} ·{' '}
                      {site.websiteTier === 'one_page'
                        ? '1-Page Scroll'
                        : `${site.pageCount} Pages`}
                      {site.isCustomBuild ? ' · Custom Build' : ''}
                    </p>
                    <h2 className="mt-1.5 text-base font-bold text-slate-900">
                      {site.business_name}
                    </h2>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                      {site.hero_headline}
                    </p>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs font-medium text-[#1D4ED8]">
                    <span>{site.tierLabel}</span>
                    <span>{selected ? 'Active below' : 'Open full site →'}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Interactive Full Website Delivery Browser */}
          {activeSite && (
            <div
              className={
                isFullscreen
                  ? 'fixed inset-0 z-50 flex flex-col bg-slate-950 p-4'
                  : 'mt-8 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs'
              }
            >
              {/* Browser Controls + Page / Section Switcher */}
              <div className="border-b border-slate-200 bg-[#FAFAFA] px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="hidden items-center gap-1.5 sm:flex">
                      <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                      <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                      <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                    </div>
                    <div className="truncate rounded-md border border-slate-200 bg-white px-3 py-1 font-mono text-xs text-slate-600">
                      https://{domainSlug}
                      {activeRoute.startsWith('#') ? activeRoute : `/${activeRoute}`}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {/* Viewport Toggle */}
                    <div className="flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white p-0.5">
                      <button
                        type="button"
                        onClick={() => setViewport('desktop')}
                        title="Desktop viewport"
                        className={`rounded-md p-1.5 ${
                          viewport === 'desktop' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Monitor className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewport('tablet')}
                        title="Tablet viewport"
                        className={`rounded-md p-1.5 ${
                          viewport === 'tablet' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Tablet className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewport('mobile')}
                        title="Mobile viewport"
                        className={`rounded-md p-1.5 ${
                          viewport === 'mobile' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Smartphone className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handleDownloadStandaloneHtml}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 whitespace-nowrap hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download HTML</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onLoadIntoStudio({
                          name: activeSite.business_name,
                          industry: activeSite.industry,
                          city: activeSite.city,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 whitespace-nowrap hover:bg-slate-50"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Open in Studio</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsFullscreen((f) => !f)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap hover:bg-slate-800"
                    >
                      {isFullscreen ? (
                        <>
                          <Minimize2 className="h-3.5 w-3.5" />
                          <span>Exit Fullscreen</span>
                        </>
                      ) : (
                        <>
                          <Maximize2 className="h-3.5 w-3.5" />
                          <span>Fullscreen</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Live Page / Scroll-Section Navigator */}
                <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-200/70 pt-2.5">
                  <span className="inline-flex items-center gap-1 pr-2 text-xs font-medium text-slate-500">
                    <Layers className="h-3.5 w-3.5" />
                    <span>
                      {activeSite.websiteTier === 'one_page'
                        ? 'Scroll Sections:'
                        : `Site Pages (${activeSite.pageCount}):`}
                    </span>
                  </span>

                  {activeSite.websiteTier === 'one_page'
                    ? ONE_PAGE_SECTIONS.map((sec) => {
                        const active = activeRoute === `#${sec.id}`;
                        return (
                          <button
                            key={sec.id}
                            type="button"
                            onClick={() => handleScrollSection(sec.id)}
                            className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                              active
                                ? 'bg-[#1D4ED8] text-white'
                                : 'bg-white text-slate-700 border border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            {sec.label}
                          </button>
                        );
                      })
                    : (activeSite.bundle.pages || []).map((pg, idx) => {
                        const active = activeRoute === pg.slug;
                        return (
                          <button
                            key={pg.slug}
                            type="button"
                            onClick={() => handleNavigatePage(pg.slug)}
                            className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                              active
                                ? 'bg-[#1D4ED8] text-white'
                                : 'bg-white text-slate-700 border border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            0{idx + 1}. {pg.navLabel}
                          </button>
                        );
                      })}
                </div>
              </div>

              {/* Isolated Interactive Full Website Frame */}
              <div
                className={`flex justify-center bg-slate-100 ${
                  isFullscreen ? 'flex-1 overflow-hidden p-3' : 'p-4'
                }`}
              >
                <iframe
                  ref={iframeRef}
                  key={`${activeSite.id}-${viewport}`}
                  srcDoc={srcDoc}
                  title={`${activeSite.business_name} Full Website Preview`}
                  sandbox="allow-scripts allow-forms"
                  className={`rounded-xl border border-slate-200 bg-white shadow-sm transition-all ${
                    isFullscreen ? 'h-full' : 'h-[760px]'
                  } ${
                    viewport === 'mobile'
                      ? 'w-[390px]'
                      : viewport === 'tablet'
                      ? 'w-[768px]'
                      : 'w-full'
                  }`}
                />
              </div>

              {/* Bottom Summary Strip */}
              {!isFullscreen && (
                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 bg-white px-5 py-3.5 text-xs text-slate-600">
                  <span>
                    {activeSite.tierSummary}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onLoadIntoStudio({
                        name: activeSite.business_name,
                        industry: activeSite.industry,
                        city: activeSite.city,
                      })
                    }
                    className="inline-flex items-center gap-1.5 font-semibold text-[#1D4ED8] whitespace-nowrap hover:underline"
                  >
                    <span>Generate bespoke {activeSite.websiteTier === 'one_page' ? '1-page scroll' : `${activeSite.pageCount}-page`} variant</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
