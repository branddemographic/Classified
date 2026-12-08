import { useState, type FormEvent } from 'react';
import { ArrowRight, Building2, Star } from 'lucide-react';
import { ApiDocsView } from './components/ApiDocsView';
import { AuthModal } from './components/AuthModal';
import { BuilderStudioView } from './components/BuilderStudioView';
import { DirectoryView } from './components/DirectoryView';
import { FullWebsitesView } from './components/FullWebsitesView';
import { ManagementConsoleView } from './components/ManagementConsoleView';
import { OnboardingView } from './components/OnboardingView';
import { SiteworksLogo } from './components/SiteworksLogo';
import { SiteworksModelGraphic } from './components/SiteworksModelGraphic';
import type { AuthUser, ProspectListing } from './types/siteworks';

type ActiveView = 'builder' | 'websites' | 'prospects' | 'onboarding' | 'management' | 'docs';

const PIPELINE_CARDS = [
  {
    name: 'Hearth & Grain Bakehouse',
    rating: '4.9',
    badge: 'No website',
    domain: 'hearthandgrain.co.uk',
    city: 'London',
  },
  {
    name: 'Meridian Climate & HVAC',
    rating: '4.8',
    badge: 'No website',
    domain: 'meridianclimate.co.uk',
    city: 'Manchester',
  },
  {
    name: 'Northgate Commercial Solicitors',
    rating: '4.7',
    badge: 'Booking page only',
    domain: 'northgatelegal.co.uk',
    city: 'Leeds',
  },
  {
    name: 'Clyde & Forth EV Electrical',
    rating: '4.9',
    badge: 'No website',
    domain: 'clydeforthev.co.uk',
    city: 'Edinburgh',
  },
];

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('builder');
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [quickBusiness, setQuickBusiness] = useState('');
  const [quickIndustry, setQuickIndustry] = useState('');
  const [chAreaQuery, setChAreaQuery] = useState<string | undefined>(undefined);
  const [selectedFullSiteId, setSelectedFullSiteId] = useState<string | null>(null);
  const [builderPrefill, setBuilderPrefill] = useState<{
    name: string;
    industry: string;
    city: string;
    existingWebsiteUrl?: string;
  } | null>(null);

  function handleAuthenticated(nextToken: string, nextUser: AuthUser) {
    setToken(nextToken);
    setUser(nextUser);
  }

  function handleSignOut() {
    setToken(null);
    setUser(null);
  }

  function handleQuickStudioLaunch(e: FormEvent) {
    e.preventDefault();
    setBuilderPrefill({
      name: quickBusiness.trim() || 'Meridian Climate & HVAC',
      industry: quickIndustry.trim() || 'HVAC & Mechanical Engineering',
      city: 'Manchester',
    });
    setActiveView('builder');
    document.getElementById('studio-workspace')?.scrollIntoView({ behavior: 'smooth' });
  }

  function handleStartBuilderForBusiness(biz: ProspectListing) {
    setBuilderPrefill({
      name: biz.name,
      industry: biz.industry,
      city: biz.city,
    });
    setActiveView('builder');
    setTimeout(() => {
      document.getElementById('studio-workspace')?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  }

  function handleOpenCompaniesHouseArea(areaQuery?: string) {
    setChAreaQuery(areaQuery);
    setActiveView('prospects');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleLoadSampleIntoStudio(sample: {
    name: string;
    industry: string;
    city: string;
    existingWebsiteUrl?: string;
  }) {
    setBuilderPrefill(sample);
    setActiveView('builder');
    setTimeout(() => {
      document.getElementById('studio-workspace')?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  }

  function handleOpenFullWebsite(buildId?: string) {
    setSelectedFullSiteId(buildId || null);
    setActiveView('websites');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleOpenApiDocs() {
    setActiveView('docs');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const navItems: Array<{ id: ActiveView; label: string }> = [
    { id: 'builder', label: 'Site & Video' },
    { id: 'websites', label: 'Full Websites' },
    { id: 'prospects', label: 'Companies House' },
    { id: 'onboarding', label: 'Onboarding' },
    { id: 'management', label: 'Management' },
  ];

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#0F172A]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
          {/* Zone 1: Siteworks Icon + Wordmark */}
          <button
            type="button"
            onClick={() => setActiveView('builder')}
            className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            <SiteworksLogo size={28} />
            <span>Siteworks</span>
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`whitespace-nowrap shrink-0 transition-colors ${
                  activeView === item.id
                    ? 'text-slate-900 underline decoration-[#1D4ED8] decoration-2 underline-offset-8'
                    : 'hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-3 shrink-0">
            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-800 whitespace-nowrap shrink-0 hover:bg-slate-50"
              >
                Sign Out ({user.name.split(' ')[0]})
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-medium text-white whitespace-nowrap shrink-0 hover:bg-slate-800"
              >
                Sign In
              </button>
            )}
          </div>
        </div>

        {/* Mobile Nav Strip */}
        <div className="flex overflow-x-auto border-t border-slate-100 px-6 py-2 md:hidden">
          <div className="flex items-center gap-5 text-xs font-medium text-slate-600">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`whitespace-nowrap shrink-0 py-1 ${
                  activeView === item.id ? 'font-semibold text-[#1D4ED8]' : ''
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Siteworks Front Page UX/UI (modeled on web.metarial.xyz/siteworks) */}
      {activeView === 'builder' && (
        <>
          <section className="border-b border-slate-200 bg-white">
            <div className="mx-auto max-w-6xl px-6 py-12 lg:py-16">
              <div className="grid items-center gap-10 lg:grid-cols-12">
                {/* Left Hero Column */}
                <div className="flex flex-col justify-between lg:col-span-6">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">
                      Siteworks - Autonomous Web Builder
                    </p>
                    <h1
                      className="mt-3 font-bold tracking-tight text-slate-900"
                      style={{ fontSize: 'clamp(2.2rem, 3.8vw, 3.35rem)', lineHeight: 1.08, textWrap: 'balance' }}
                    >
                      Classified listing, Bespoke websites and Marketing strategies for every Industry.
                    </h1>

                    <div className="mt-6 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          document.getElementById('studio-workspace')?.scrollIntoView({ behavior: 'smooth' })
                        }
                        className="inline-flex items-center gap-2 rounded-lg bg-[#0F172A] px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-800"
                      >
                        <span>Build Site &amp; 3–5s Video</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenCompaniesHouseArea()}
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-900 hover:bg-slate-50"
                      >
                        <Building2 className="h-4 w-4 text-[#1D4ED8]" />
                        <span>Search Companies House</span>
                      </button>
                    </div>
                  </div>

                  {/* Quick Target Business Launcher */}
                  <form
                    onSubmit={handleQuickStudioLaunch}
                    className="mt-8 rounded-xl border border-slate-200 bg-[#FAFAFA] p-4"
                  >
                    <p className="text-xs font-semibold text-slate-900">
                      Prefill Autonomous Website &amp; 3–5s Video Build
                    </p>
                    <div className="mt-2.5 flex flex-col gap-2.5 sm:flex-row">
                      <input
                        type="text"
                        value={quickBusiness}
                        onChange={(e) => setQuickBusiness(e.target.value)}
                        placeholder="Target business name"
                        className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                      />
                      <input
                        type="text"
                        value={quickIndustry}
                        onChange={(e) => setQuickIndustry(e.target.value)}
                        placeholder="Industry (e.g. Roofing)"
                        className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white whitespace-nowrap shrink-0 hover:bg-blue-800"
                      >
                        <span>Load</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  </form>
                </div>

                {/* Right Hero Column: Live Siteworks Pipeline Browser Mockup (web.metarial.xyz/siteworks UX) */}
                <div className="lg:col-span-6">
                  <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    {/* Browser Chrome */}
                    <div className="flex items-center justify-between border-b border-slate-200 bg-[#FAFAFA] px-4 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                        <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                        <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                      </div>
                      <span className="font-mono text-[11px] text-slate-500">
                        siteworks / pipeline · Find → Gather → Build → Pitch
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-[#009767]">
                        Harness²
                      </span>
                    </div>

                    {/* Visual Hero Banner */}
                    <div className="relative h-44 overflow-hidden border-b border-slate-200 bg-slate-950">
                      <img
                        src="/src/assets/images/hero_siteworks_studio_1796673671550.jpg"
                        alt="Siteworks autonomous production studio displaying client website layouts and short-form video timelines"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover opacity-80"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent p-5 flex flex-col justify-end text-white">
                        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-amber-300">
                          <span>01 Find</span>
                          <span>→</span>
                          <span>02 Gather</span>
                          <span>→</span>
                          <span>03 Build + 4s Video</span>
                          <span>→</span>
                          <span>04 AI Pitch</span>
                        </div>
                        <p className="mt-1 text-sm font-semibold">
                          UK Companies House no-website filter + instant preview builder
                        </p>
                      </div>
                    </div>

                    {/* Prospect Queue Rows */}
                    <div className="divide-y divide-slate-100 p-2">
                      {PIPELINE_CARDS.map((card) => (
                        <button
                          key={card.name}
                          type="button"
                          onClick={() =>
                            handleLoadSampleIntoStudio({
                              name: card.name,
                              industry: 'UK Local Business',
                              city: card.city,
                            })
                          }
                          className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-slate-50"
                        >
                          <div>
                            <p className="text-xs font-semibold text-slate-900">{card.name}</p>
                            <p className="font-mono text-[11px] text-slate-500">
                              {card.domain} · {card.city}
                            </p>
                          </div>
                          <div className="flex items-center gap-3 text-xs">
                            <span className="inline-flex items-center gap-1 font-mono text-slate-600">
                              <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                              {card.rating}
                            </span>
                            <span className="font-mono text-[11px] font-medium text-[#009767]">
                              {card.badge}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <SiteworksModelGraphic
            onOpenCompaniesHouse={handleOpenCompaniesHouseArea}
            onOpenFullWebsites={() => handleOpenFullWebsite()}
            onLoadSampleIntoStudio={handleLoadSampleIntoStudio}
          />
        </>
      )}

      {/* Active Workspace Viewport */}
      <main id="studio-workspace">
        {activeView === 'builder' && (
          <BuilderStudioView
            token={token}
            user={user}
            prefillBusiness={builderPrefill}
            onRequestAuth={() => setAuthModalOpen(true)}
            onOpenFullWebsite={(buildId) => handleOpenFullWebsite(buildId)}
            onOpenApiDocs={handleOpenApiDocs}
          />
        )}
        {activeView === 'websites' && (
          <FullWebsitesView
            token={token}
            selectedSiteId={selectedFullSiteId}
            onLoadIntoStudio={handleLoadSampleIntoStudio}
          />
        )}
        {activeView === 'prospects' && (
          <DirectoryView
            token={token}
            user={user}
            initialChQuery={chAreaQuery}
            onRequestAuth={() => setAuthModalOpen(true)}
            onStartBuilderForBusiness={handleStartBuilderForBusiness}
            onOpenApiDocs={handleOpenApiDocs}
          />
        )}
        {activeView === 'onboarding' && (
          <OnboardingView
            token={token}
            onRequestAuth={() => setAuthModalOpen(true)}
          />
        )}
        {activeView === 'management' && (
          <ManagementConsoleView
            token={token}
            user={user}
            onAuthenticated={handleAuthenticated}
            onOpenApiDocs={handleOpenApiDocs}
          />
        )}
        {activeView === 'docs' && <ApiDocsView token={token} />}
      </main>

      <footer className="mt-16 border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col justify-between gap-4 px-6 py-8 text-xs text-slate-500 sm:flex-row sm:items-center">
          <div className="inline-flex items-center gap-2.5">
            <SiteworksLogo size={20} />
            <p>© {new Date().getFullYear()} Siteworks. Autonomous Website, 3–5s Video &amp; UK Outreach System.</p>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <button type="button" onClick={() => setActiveView('builder')} className="hover:text-slate-900">
              Site &amp; Video Studio
            </button>
            <button type="button" onClick={() => handleOpenFullWebsite()} className="hover:text-slate-900">
              Full Websites
            </button>
            <button type="button" onClick={() => setActiveView('prospects')} className="hover:text-slate-900">
              Companies House Outreach
            </button>
            <button type="button" onClick={() => setActiveView('onboarding')} className="hover:text-slate-900">
              FirstReceive · Signupify · IntoBill
            </button>
            <button type="button" onClick={handleOpenApiDocs} className="font-medium text-[#1D4ED8] hover:underline">
              API Keys &amp; OpenAPI Docs
            </button>
          </div>
        </div>
      </footer>

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
      />
    </div>
  );
}
