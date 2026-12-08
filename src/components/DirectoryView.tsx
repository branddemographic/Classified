import { useEffect, useState, type FormEvent } from 'react';
import {
  Search,
  MapPin,
  Phone,
  Clock,
  Eye,
  Plus,
  MessageSquare,
  CheckCircle2,
  X,
  Building2,
  Mail,
  PhoneOutgoing,
  Globe,
  AlertCircle,
  Download,
} from 'lucide-react';
import type {
  AuthUser,
  CompaniesHouseItem,
  CompaniesHouseSearchPayload,
  OutreachCampaign,
  ProspectListing,
  SystemEnvStatusPayload,
} from '../types/siteworks';

interface DirectoryViewProps {
  token: string | null;
  user: AuthUser | null;
  initialChQuery?: string;
  onRequestAuth: () => void;
  onStartBuilderForBusiness: (biz: ProspectListing) => void;
  onOpenApiDocs?: () => void;
}

function safeParseStringArray(raw: string | undefined | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

const CATEGORIES = [
  'All',
  'Trades & Engineering',
  'Restaurants & Bakeries',
  'Healthcare & Clinics',
  'Professional Services',
];

const CITIES = ['All', 'London', 'Manchester', 'Birmingham', 'Leeds', 'Edinburgh'];

const INDUSTRY_PRESETS = [
  'Plumbing & HVAC',
  'Electrical',
  'Roofing',
  'Dentistry',
  'Bakeries & Hospitality',
  'Solicitors',
  'Accountants',
  'Construction',
  'Cleaning',
  'Landscaping',
];

export function DirectoryView({
  token,
  initialChQuery,
  onRequestAuth,
  onStartBuilderForBusiness,
  onOpenApiDocs,
}: DirectoryViewProps) {
  // UK Companies House Industry Extraction & No-Website Dual Lists
  const [chKeyConfigured, setChKeyConfigured] = useState<boolean | null>(null);
  const [chQuery, setChQuery] = useState(initialChQuery || '');
  const [chLocation, setChLocation] = useState('');
  const [chMaxResults, setChMaxResults] = useState(150);
  const [chListView, setChListView] = useState<'both' | 'all' | 'no_website'>('both');
  const [chLoading, setChLoading] = useState(false);
  const [chError, setChError] = useState<string | null>(null);
  const [chAllCompanies, setChAllCompanies] = useState<CompaniesHouseItem[]>([]);
  const [chNoWebsiteCompanies, setChNoWebsiteCompanies] = useState<CompaniesHouseItem[]>([]);
  const [chMeta, setChMeta] = useState<{
    matchedIndustryLabel: string | null;
    matchedSicCodes: string[];
    locationFilter: string | null;
    totalResults: number;
    extractedCount: number;
    withoutWebsiteCount: number;
    filteredOutWithWebsiteCount: number;
    cacheStatus?: string;
    latencyMs?: number;
  } | null>(null);

  // Automated AI Outreach Agent state
  const [outreachTarget, setOutreachTarget] = useState<{
    companyNumber: string;
    companyName: string;
    industry: string;
    city: string;
    addressSnippet: string;
    hasWebsite: boolean;
    recipientEmail: string;
    recipientPhone: string;
  } | null>(null);
  const [outreachRunning, setOutreachRunning] = useState(false);
  const [outreachError, setOutreachError] = useState<string | null>(null);
  const [campaigns, setCampaigns] = useState<OutreachCampaign[]>([]);

  // Local UK Prospect Directory & FirstReceive Receptionist test
  const [listings, setListings] = useState<ProspectListing[]>([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [city, setCity] = useState('All');
  const [loading, setLoading] = useState(true);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [cacheStatus, setCacheStatus] = useState<string | null>(null);

  const [selectedBiz, setSelectedBiz] = useState<ProspectListing | null>(null);
  const [enquiryName, setEnquiryName] = useState('');
  const [enquiryContact, setEnquiryContact] = useState('');
  const [enquiryMessage, setEnquiryMessage] = useState('');
  const [enquirySending, setEnquirySending] = useState(false);
  const [aiReply, setAiReply] = useState<string | null>(null);
  const [enquiryError, setEnquiryError] = useState<string | null>(null);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newBiz, setNewBiz] = useState({
    name: '',
    industry: '',
    category: 'Trades & Engineering',
    city: 'London',
    postcode: '',
    address: '',
    phone: '',
    email: '',
    websiteUrl: '',
    description: '',
    servicesText: '',
    openingHours: 'Mon–Fri 08:00 – 18:00',
  });
  const [addStatus, setAddStatus] = useState<string | null>(null);
  const [addError, setAddError] = useState<string | null>(null);

  async function fetchListings() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      if (category !== 'All') params.set('category', category);
      if (city !== 'All') params.set('city', city);

      const res = await fetch(`/api/directory/listings?${params.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await res.json();
      setListings(data.listings || []);
      setLatencyMs(data.meta?.latencyMs ?? null);
      setCacheStatus(data.meta?.cacheStatus ?? null);
    } finally {
      setLoading(false);
    }
  }

  async function fetchCampaigns() {
    if (!token) return;
    try {
      const res = await fetch('/api/outreach/campaigns', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setCampaigns(data.campaigns || []);
      }
    } catch {
      // Ignore fetch failure
    }
  }

  useEffect(() => {
    void fetchListings();
  }, [category, city]);

  useEffect(() => {
    void fetchCampaigns();
  }, [token]);

  useEffect(() => {
    fetch('/api/system/env-status')
      .then((r) => r.json())
      .then((data: SystemEnvStatusPayload) => {
        const ch = data.keys?.find((k) => k.envVar === 'COMPANIES_HOUSE_API_KEY');
        if (ch) setChKeyConfigured(ch.configured);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (initialChQuery && initialChQuery.trim().length >= 2) {
      setChQuery(initialChQuery.trim());
      setChError(null);
    }
  }, [initialChQuery]);

  async function runCompaniesHouseIndustrySearch(overrideQuery?: string) {
    const targetQuery = (overrideQuery ?? chQuery).trim();
    if (targetQuery.length < 2) {
      setChError('Enter an industry, UK SIC code, or company name (at least 2 characters), or select an industry preset above.');
      return;
    }
    if (overrideQuery !== undefined) {
      setChQuery(overrideQuery);
    }
    setChLoading(true);
    setChError(null);
    try {
      const params = new URLSearchParams({
        q: targetQuery,
        maxResults: String(chMaxResults),
        onlyWithoutWebsite: 'false',
      });
      if (chLocation.trim()) {
        params.set('location', chLocation.trim());
      }
      const res = await fetch(`/api/companies-house/search?${params.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = (await res.json()) as CompaniesHouseSearchPayload & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Companies House search failed.');
      }
      const all = data.allCompanies ?? data.items ?? [];
      const noWeb = data.companiesWithoutWebsite ?? all.filter((i) => !i.hasWebsite);
      setChAllCompanies(all);
      setChNoWebsiteCompanies(noWeb);
      setChMeta({
        matchedIndustryLabel: data.matchedIndustryLabel ?? null,
        matchedSicCodes: data.matchedSicCodes ?? [],
        locationFilter: data.locationFilter ?? null,
        totalResults: data.totalResults ?? all.length,
        extractedCount: data.extractedCount ?? all.length,
        withoutWebsiteCount: data.withoutWebsiteCount ?? noWeb.length,
        filteredOutWithWebsiteCount: data.filteredOutWithWebsiteCount ?? all.length - noWeb.length,
        cacheStatus: data.meta?.cacheStatus,
        latencyMs: data.meta?.latencyMs,
      });
    } catch (err) {
      setChError(err instanceof Error ? err.message : 'Unable to query Companies House.');
    } finally {
      setChLoading(false);
    }
  }

  function handleCompaniesHouseSearch(e: FormEvent) {
    e.preventDefault();
    void runCompaniesHouseIndustrySearch();
  }

  function exportCompaniesCsv(rows: CompaniesHouseItem[], filename: string) {
    const header = ['Company Number', 'Company Name', 'Status', 'SIC Codes', 'Address', 'Visible Website', 'Reason'];
    const escapeCell = (v: string) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      header.join(','),
      ...rows.map((r) =>
        [
          r.companyNumber,
          r.companyName,
          r.companyStatus,
          (r.sicCodes || []).join('; '),
          r.addressSnippet,
          r.visibleWebsiteUrl || 'None',
          r.websiteCheckReason,
        ]
          .map(escapeCell)
          .join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function openOutreachModal(target: {
    companyNumber: string;
    companyName: string;
    industry: string;
    city: string;
    addressSnippet: string;
    hasWebsite: boolean;
    recipientEmail?: string;
    recipientPhone?: string;
  }) {
    if (!token) {
      onRequestAuth();
      return;
    }
    setOutreachError(null);
    setOutreachTarget({
      companyNumber: target.companyNumber,
      companyName: target.companyName,
      industry: target.industry,
      city: target.city,
      addressSnippet: target.addressSnippet,
      hasWebsite: target.hasWebsite,
      recipientEmail: target.recipientEmail || '',
      recipientPhone: target.recipientPhone || '',
    });
  }

  async function handleRunOutreach(e: FormEvent) {
    e.preventDefault();
    if (!outreachTarget || !token) return;
    setOutreachRunning(true);
    setOutreachError(null);
    try {
      const res = await fetch('/api/outreach/run', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(outreachTarget),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'AI outreach pipeline failed.');
      }
      setCampaigns((prev) => [data.campaign, ...prev]);
      setOutreachTarget(null);
    } catch (err) {
      setOutreachError(err instanceof Error ? err.message : 'Outreach error.');
    } finally {
      setOutreachRunning(false);
    }
  }

  function handleSearchSubmit(e: FormEvent) {
    e.preventDefault();
    void fetchListings();
  }

  async function handleOpenProspect(biz: ProspectListing) {
    setSelectedBiz(biz);
    setAiReply(null);
    setEnquiryError(null);
    try {
      const res = await fetch(`/api/directory/listings/${biz.id}/track-view`, { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setListings((prev) =>
          prev.map((item) =>
            item.id === biz.id ? { ...item, preview_views: data.preview_views } : item
          )
        );
      }
    } catch {
      // Ignore view-tracking failure
    }
  }

  async function handleSendEnquiry(e: FormEvent) {
    e.preventDefault();
    if (!selectedBiz) return;
    setEnquirySending(true);
    setEnquiryError(null);
    setAiReply(null);
    try {
      const res = await fetch(`/api/directory/listings/${selectedBiz.id}/enquiry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          visitorName: enquiryName,
          visitorContact: enquiryContact,
          message: enquiryMessage,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not send enquiry.');
      }
      setAiReply(data.aiReply);
      setEnquiryMessage('');
    } catch (err) {
      setEnquiryError(err instanceof Error ? err.message : 'Enquiry failed.');
    } finally {
      setEnquirySending(false);
    }
  }

  async function handleCreateListing(e: FormEvent) {
    e.preventDefault();
    if (!token) {
      onRequestAuth();
      return;
    }
    setAddError(null);
    setAddStatus(null);
    try {
      const services = newBiz.servicesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch('/api/directory/listings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: newBiz.name,
          industry: newBiz.industry,
          category: newBiz.category,
          city: newBiz.city,
          postcode: newBiz.postcode,
          address: newBiz.address,
          phone: newBiz.phone,
          email: newBiz.email,
          websiteUrl: newBiz.websiteUrl,
          description: newBiz.description,
          services: services.length > 0 ? services : [newBiz.industry],
          openingHours: newBiz.openingHours,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to add prospect.');
      }
      setAddStatus('Business prospect queued and added with FirstReceive Receptionist, Signupify, and IntoBill enabled.');
      setShowAddForm(false);
      setTimeout(() => void fetchListings(), 200);
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Failed to add prospect.');
    }
  }

  return (
    <section className="mx-auto max-w-6xl px-6 py-12">
      {/* UK Companies House Industry Extractor & No-Visible-Website Dual Lists */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-6 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">
              UK Companies House API · Industry Extractor &amp; No-Website Filter
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
              Extract Every Company in an Industry + Filter Without a Visible Website
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
              Enter any industry (e.g. Plumbing, Dentistry, Roofing, Solicitors) or UK SIC code to extract companies from Companies House into a full industry list alongside a filtered list of companies with no visible website.
            </p>
          </div>
          {chMeta && (
            <div className="font-mono text-xs tabular-nums text-slate-500">
              {chMeta.cacheStatus} · {chMeta.latencyMs}ms · {chMeta.extractedCount} extracted / {chMeta.totalResults.toLocaleString()} registry hits
            </div>
          )}
        </div>

        <form onSubmit={handleCompaniesHouseSearch} className="mt-5 grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-6">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={chQuery}
              onChange={(e) => setChQuery(e.target.value)}
              placeholder="Enter an industry, UK SIC code, or company name (e.g. Plumbing, Dentistry, 43220)..."
              className="w-full rounded-lg border border-slate-200 bg-[#FAFAFA] py-2.5 pr-4 pl-10 text-sm text-slate-900 focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <input
              type="text"
              value={chLocation}
              onChange={(e) => setChLocation(e.target.value)}
              placeholder="City/Region (optional)"
              className="w-full rounded-lg border border-slate-200 bg-[#FAFAFA] px-3 py-2.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <select
              value={chMaxResults}
              onChange={(e) => setChMaxResults(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-200 bg-[#FAFAFA] px-3 py-2.5 text-sm text-slate-700 focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            >
              <option value={100}>Up to 100</option>
              <option value={250}>Up to 250</option>
              <option value={500}>Up to 500</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={chLoading}
            className="rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-sm font-medium text-white whitespace-nowrap hover:bg-blue-800 disabled:opacity-50 md:col-span-2"
          >
            {chLoading ? 'Extracting...' : 'Extract Industry'}
          </button>
        </form>

        {/* Quick Industry Presets */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="pr-1 text-xs font-medium text-slate-500">Industries:</span>
          {INDUSTRY_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => void runCompaniesHouseIndustrySearch(preset)}
              className="rounded-md border border-slate-200 bg-[#FAFAFA] px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-[#1D4ED8] hover:text-[#1D4ED8]"
            >
              {preset}
            </button>
          ))}
        </div>

        {(chError || chKeyConfigured === false) && (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div className="flex-1">
              <p className="font-semibold">
                {chError ? 'Companies House Live Search Notice' : 'COMPANIES_HOUSE_API_KEY Setup Required'}
              </p>
              <p className="mt-0.5">
                {chError ||
                  'Add your live UK Companies House REST API key so Siteworks can query api.company-information.service.gov.uk server-side.'}
              </p>
              <p className="mt-1.5 text-[11px] text-amber-900">
                <strong>Where to get &amp; deploy:</strong> Register a Live REST API Key at{' '}
                <code className="font-mono">developer.company-information.service.gov.uk</code>, then set{' '}
                <code className="font-mono">COMPANIES_HOUSE_API_KEY</code> in{' '}
                <strong>AI Studio → Settings &gt; Secrets</strong>, <strong>Cloud Run Variables &amp; Secrets</strong>, or your server <code className="font-mono">.env</code> file.
              </p>
              {onOpenApiDocs && (
                <button
                  type="button"
                  onClick={onOpenApiDocs}
                  className="mt-2 font-semibold text-[#1D4ED8] hover:underline"
                >
                  Open Full API Key Deployment Guide →
                </button>
              )}
            </div>
          </div>
        )}

        {chMeta && (
          <div className="mt-6 space-y-5">
            {/* Industry Summary & Dual-List Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-[#FAFAFA] px-4 py-3">
              <div className="text-xs text-slate-700">
                <span className="font-semibold text-slate-900">
                  {chMeta.matchedIndustryLabel || `Query: "${chQuery}"`}
                </span>
                {chMeta.matchedSicCodes.length > 0 && (
                  <span className="ml-2 font-mono text-slate-500">
                    SIC {chMeta.matchedSicCodes.join(', ')}
                  </span>
                )}
                {chMeta.locationFilter && (
                  <span className="ml-2 font-mono text-slate-500">
                    · {chMeta.locationFilter}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
                  <button
                    type="button"
                    onClick={() => setChListView('both')}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                      chListView === 'both' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Both Lists
                  </button>
                  <button
                    type="button"
                    onClick={() => setChListView('all')}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap tabular-nums ${
                      chListView === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    All in Industry ({chAllCompanies.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setChListView('no_website')}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap tabular-nums ${
                      chListView === 'no_website' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    No Visible Website ({chNoWebsiteCompanies.length})
                  </button>
                </div>
              </div>
            </div>

            {/* Dual Lists Grid */}
            <div className={`grid gap-6 ${chListView === 'both' ? 'lg:grid-cols-2' : 'grid-cols-1'}`}>
              {/* List 1: Every Company Extracted in That Industry */}
              {(chListView === 'both' || chListView === 'all') && (
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        List 1 · All Companies in Industry ({chAllCompanies.length})
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Complete active registry extract ({chMeta.totalResults.toLocaleString()} total matches)
                      </p>
                    </div>
                    {chAllCompanies.length > 0 && (
                      <button
                        type="button"
                        onClick={() => exportCompaniesCsv(chAllCompanies, 'companies-house-industry-all.csv')}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Download className="h-3 w-3" />
                        <span>CSV</span>
                      </button>
                    )}
                  </div>

                  {chAllCompanies.length === 0 ? (
                    <p className="p-6 text-center text-xs text-slate-500">
                      No companies matched this query.
                    </p>
                  ) : (
                    <div className="max-h-[460px] overflow-y-auto divide-y divide-slate-100">
                      {chAllCompanies.map((item) => (
                        <div key={`all-${item.companyNumber}`} className="flex items-start justify-between gap-3 px-4 py-3 text-xs hover:bg-slate-50/60">
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900">{item.companyName}</p>
                            <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                              #{item.companyNumber} · {item.companyStatus}
                              {item.sicCodes.length > 0 ? ` · SIC ${item.sicCodes.join(',')}` : ''}
                            </p>
                            <p className="mt-0.5 truncate text-[11px] text-slate-500">{item.addressSnippet}</p>
                          </div>
                          <div className="shrink-0 text-right">
                            {item.hasWebsite && item.visibleWebsiteUrl ? (
                              <a
                                href={item.visibleWebsiteUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-mono text-[11px] font-medium text-[#1D4ED8] hover:underline"
                              >
                                {item.inferredDomain} ↗
                              </a>
                            ) : (
                              <span className="font-mono text-[11px] font-medium text-emerald-700">
                                No visible website
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* List 2: Companies Without a Visible Website */}
              {(chListView === 'both' || chListView === 'no_website') && (
                <div className="overflow-hidden rounded-xl border border-emerald-200 bg-white">
                  <div className="flex items-center justify-between border-b border-emerald-200 bg-emerald-50/60 px-4 py-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        List 2 · Without a Visible Website ({chNoWebsiteCompanies.length})
                      </h3>
                      <p className="text-[11px] text-emerald-800">
                        Filtered prospects ready for automated build, email &amp; AI voice pitch
                      </p>
                    </div>
                    {chNoWebsiteCompanies.length > 0 && (
                      <button
                        type="button"
                        onClick={() => exportCompaniesCsv(chNoWebsiteCompanies, 'companies-house-no-website.csv')}
                        className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-medium text-emerald-900 hover:bg-emerald-50"
                      >
                        <Download className="h-3 w-3" />
                        <span>CSV</span>
                      </button>
                    )}
                  </div>

                  {chNoWebsiteCompanies.length === 0 ? (
                    <p className="p-6 text-center text-xs text-slate-500">
                      Every extracted company had a visible active website.
                    </p>
                  ) : (
                    <div className="max-h-[460px] overflow-y-auto divide-y divide-slate-100">
                      {chNoWebsiteCompanies.map((item) => (
                        <div key={`noweb-${item.companyNumber}`} className="flex items-center justify-between gap-3 px-4 py-3 text-xs hover:bg-slate-50/60">
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900">{item.companyName}</p>
                            <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                              #{item.companyNumber} · {item.city} {item.postcode}
                            </p>
                            <p className="mt-0.5 font-mono text-[11px] text-emerald-700">
                              {item.websiteCheckReason}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              openOutreachModal({
                                companyNumber: item.companyNumber,
                                companyName: item.companyName,
                                industry: chMeta.matchedIndustryLabel || chQuery || 'UK Registered Business',
                                city: item.city,
                                addressSnippet: item.addressSnippet,
                                hasWebsite: false,
                              })
                            }
                            className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-[#0F172A] px-2.5 py-1.5 text-[11px] font-medium text-white whitespace-nowrap hover:bg-slate-800"
                          >
                            <PhoneOutgoing className="h-3 w-3" />
                            <span>Build + Pitch</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Saved AI Outreach Campaigns */}
        {campaigns.length > 0 && (
          <div className="mt-6 border-t border-slate-100 pt-6">
            <h3 className="text-sm font-semibold text-slate-900">
              AI Outreach Agent Activity ({campaigns.length})
            </h3>
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              {campaigns.slice(0, 6).map((c) => (
                <div key={c.id} className="rounded-xl border border-slate-200 bg-[#FAFAFA] p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{c.company_name}</p>
                      <p className="font-mono text-[11px] text-slate-500">
                        #{c.company_number} · Build {c.website_build_id}
                      </p>
                    </div>
                    <span className="font-mono text-[11px] text-emerald-700">
                      Email: {c.email_status} · Call: {c.call_status}
                    </span>
                  </div>
                  <div className="mt-3 space-y-2 text-xs text-slate-700">
                    <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                      <p className="flex items-center gap-1.5 font-semibold text-slate-900">
                        <Mail className="h-3.5 w-3.5 text-[#1D4ED8]" />
                        <span>{c.email_subject}</span>
                      </p>
                      <p className="mt-1 line-clamp-3 leading-relaxed text-slate-600">{c.email_body}</p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                      <p className="flex items-center gap-1.5 font-semibold text-slate-900">
                        <PhoneOutgoing className="h-3.5 w-3.5 text-emerald-600" />
                        <span>AI Voice Call Pitch</span>
                      </p>
                      <p className="mt-1 line-clamp-3 leading-relaxed text-slate-600">
                        {c.voice_call_script}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Prospect Directory & Automated Outreach Triggers */}
      <div className="mt-12 flex flex-col justify-between gap-6 border-b border-slate-200 pb-8 md:flex-row md:items-end">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            UK Local Business Directory &amp; No-Website Prospects
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-slate-600">
            Browse local businesses, filter out companies that already have websites, test the FirstReceive AI receptionist, or trigger automated site build + AI email &amp; voice outreach.
          </p>
        </div>
        <div className="flex items-center gap-4">
          {latencyMs !== null && (
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {cacheStatus} · {latencyMs}ms
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              if (!token) {
                onRequestAuth();
              } else {
                setShowAddForm((v) => !v);
              }
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-sm font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-blue-800"
          >
            <Plus className="h-4 w-4" />
            <span>Add Prospect Business</span>
          </button>
        </div>
      </div>

      {addStatus && (
        <div className="mt-6 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {addStatus}
        </div>
      )}

      {showAddForm && (
        <form
          onSubmit={handleCreateListing}
          className="mt-6 rounded-xl border border-slate-200 bg-white p-6"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <h3 className="text-base font-semibold text-slate-900">Register Business in Siteworks Pipeline</h3>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs text-slate-500 hover:text-slate-900"
            >
              Cancel
            </button>
          </div>
          {addError && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {addError}
            </div>
          )}
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <input
              type="text"
              required
              placeholder="Business Name"
              value={newBiz.name}
              onChange={(e) => setNewBiz({ ...newBiz, name: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
            />
            <input
              type="text"
              required
              placeholder="Industry (e.g. Commercial Plumbing)"
              value={newBiz.industry}
              onChange={(e) => setNewBiz({ ...newBiz, industry: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
            />
            <select
              value={newBiz.category}
              onChange={(e) => setNewBiz({ ...newBiz, category: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
            >
              {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              placeholder="City (e.g. Manchester)"
              value={newBiz.city}
              onChange={(e) => setNewBiz({ ...newBiz, city: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
            />
            <input
              type="text"
              required
              placeholder="Postcode"
              value={newBiz.postcode}
              onChange={(e) => setNewBiz({ ...newBiz, postcode: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
            />
            <input
              type="text"
              required
              placeholder="Street Address"
              value={newBiz.address}
              onChange={(e) => setNewBiz({ ...newBiz, address: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
            />
            <input
              type="text"
              required
              placeholder="Phone Number"
              value={newBiz.phone}
              onChange={(e) => setNewBiz({ ...newBiz, phone: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
            />
            <input
              type="email"
              required
              placeholder="Contact Email"
              value={newBiz.email}
              onChange={(e) => setNewBiz({ ...newBiz, email: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
            />
            <input
              type="text"
              required
              placeholder="Core Services (comma separated)"
              value={newBiz.servicesText}
              onChange={(e) => setNewBiz({ ...newBiz, servicesText: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
          <textarea
            required
            rows={3}
            placeholder="Describe prospect capabilities, web gap, and target services..."
            value={newBiz.description}
            onChange={(e) => setNewBiz({ ...newBiz, description: e.target.value })}
            className="mt-4 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
          />
          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              className="rounded-lg bg-[#0F172A] px-5 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              Add to Prospect Pipeline
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter Controls */}
      <form onSubmit={handleSearchSubmit} className="mt-6 flex flex-col gap-3 md:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search directory prospects by trade, industry, city, or postcode..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pr-4 pl-10 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
          />
        </div>
        <select
          value={city}
          onChange={(e) => setCity(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-700 focus:border-[#1D4ED8] focus:outline-none"
        >
          {CITIES.map((c) => (
            <option key={c} value={c}>
              {c === 'All' ? 'All UK Cities' : c}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="rounded-lg bg-[#0F172A] px-5 py-2.5 text-sm font-medium text-white whitespace-nowrap shrink-0 hover:bg-slate-800"
        >
          Filter Prospects
        </button>
      </form>

      {/* Interactive Category Tabs */}
      <div className="mt-4 flex flex-wrap gap-1.5 rounded-lg bg-slate-100 p-1">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              category === cat
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Prospect Cards */}
      {loading ? (
        <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white p-5" />
          ))}
        </div>
      ) : listings.length === 0 ? (
        <div className="mt-8 rounded-xl border border-slate-200 bg-white p-12 text-center">
          <p className="text-sm font-medium text-slate-900">No prospects matched your filters.</p>
        </div>
      ) : (
        <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {listings.map((biz) => {
            const services = safeParseStringArray(biz.services_json);
            const hasWebsite = Boolean(biz.website_url && biz.website_url.trim().length > 0);
            return (
              <article
                key={biz.id}
                className="flex flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-white transition-colors hover:border-slate-300"
              >
                <div>
                  {biz.image_url ? (
                    <div className="aspect-4/3 w-full overflow-hidden bg-slate-100">
                      <img
                        src={biz.image_url}
                        alt={biz.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  ) : (
                    <div className="flex aspect-4/3 w-full flex-col justify-between bg-slate-900 p-5 text-white">
                      <Building2 className="h-6 w-6 text-slate-400" />
                      <div>
                        <p className="text-xs text-slate-400">{biz.industry}</p>
                        <p className="mt-1 text-lg font-semibold leading-snug">{biz.name}</p>
                      </div>
                    </div>
                  )}

                  <div className="p-5">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className={hasWebsite ? 'text-slate-500' : 'font-semibold text-emerald-700'}>
                        {hasWebsite ? 'Site Active' : 'No Website Detected'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{biz.city}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Eye className="h-3 w-3" />
                        {biz.preview_views}
                      </span>
                    </div>

                    <h3 className="mt-2 text-lg font-semibold text-slate-900">{biz.name}</h3>

                    <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-600">
                      {biz.description}
                    </p>

                    <p className="mt-3 text-xs text-slate-500">
                      {services.slice(0, 3).join(' · ')}
                    </p>
                  </div>
                </div>

                <div className="space-y-2 border-t border-slate-100 px-5 py-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => void handleOpenProspect(biz)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      <span>FirstReceive Receptionist</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartBuilderForBusiness(biz)}
                      className="text-xs font-semibold text-[#1D4ED8] hover:underline"
                    >
                      Build Site + 4s Video →
                    </button>
                  </div>

                  {!hasWebsite && (
                    <button
                      type="button"
                      onClick={() =>
                        openOutreachModal({
                          companyNumber: biz.id.toUpperCase(),
                          companyName: biz.name,
                          industry: biz.industry,
                          city: biz.city,
                          addressSnippet: `${biz.address}, ${biz.postcode}`,
                          hasWebsite: false,
                          recipientEmail: biz.email,
                          recipientPhone: biz.phone,
                        })
                      }
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-2 text-xs font-medium text-white hover:bg-slate-800"
                    >
                      <PhoneOutgoing className="h-3.5 w-3.5" />
                      <span>Auto-Build Site + AI Email &amp; Call</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Automated AI Outreach Modal */}
      {outreachTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs font-semibold text-[#1D4ED8]">
                  Siteworks Autonomous AI Outreach Agent
                </p>
                <h3 className="mt-1 text-lg font-bold text-slate-900">
                  {outreachTarget.companyName}
                </h3>
                <p className="font-mono text-xs text-slate-500">
                  #{outreachTarget.companyNumber} · {outreachTarget.city}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOutreachTarget(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {outreachError && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {outreachError}
              </div>
            )}

            <form onSubmit={handleRunOutreach} className="mt-4 space-y-3.5">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                <p className="flex items-center gap-1.5 font-semibold text-slate-900">
                  <Globe className="h-3.5 w-3.5 text-[#1D4ED8]" />
                  <span>What the AI Outreach Agent executes automatically:</span>
                </p>
                <p className="mt-1">
                  1. Builds a bespoke website + 3–5s hero video with FirstReceive Receptionist, Signupify &amp; IntoBill. 2. Generates and dispatches the outreach email &amp; outbound AI voice call pitch.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Industry / Trade</label>
                <input
                  type="text"
                  required
                  value={outreachTarget.industry}
                  onChange={(e) =>
                    setOutreachTarget({ ...outreachTarget, industry: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Target Email (optional)</label>
                  <input
                    type="email"
                    placeholder="director@company.co.uk"
                    value={outreachTarget.recipientEmail}
                    onChange={(e) =>
                      setOutreachTarget({ ...outreachTarget, recipientEmail: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Target Phone (optional)</label>
                  <input
                    type="text"
                    placeholder="+44 161 496 0412"
                    value={outreachTarget.recipientPhone}
                    onChange={(e) =>
                      setOutreachTarget({ ...outreachTarget, recipientPhone: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={outreachRunning}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50"
              >
                <PhoneOutgoing className="h-4 w-4" />
                <span>
                  {outreachRunning
                    ? 'Building Site, 4s Video & Running AI Email/Call...'
                    : 'Build Site + Launch AI Email & Call'}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* FirstReceive Receptionist Test Drawer */}
      {selectedBiz && (
        <div className="fixed inset-0 z-50 flex items-center justify-end bg-slate-950/50 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-lg flex-col overflow-y-auto bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs text-slate-500">
                  {selectedBiz.category} · {selectedBiz.city} {selectedBiz.postcode}
                </p>
                <h3 className="mt-1 text-xl font-bold text-slate-900">{selectedBiz.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBiz(null)}
                aria-label="Close prospect details"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                <span>{selectedBiz.address}</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="h-3.5 w-3.5 text-slate-400" />
                <span className="font-mono">{selectedBiz.phone}</span>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                <span>{selectedBiz.opening_hours}</span>
              </div>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-slate-700">{selectedBiz.description}</p>

            <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
              <p className="font-semibold text-slate-900">Embedded Client Services</p>
              <p className="mt-1">
                firstreceive.com (Receptionist System Only) · signupify.io (Client Onboarding) · intobill.com (Invoicing)
              </p>
            </div>

            <form onSubmit={handleSendEnquiry} className="mt-6 space-y-3 border-t border-slate-100 pt-5">
              <h4 className="text-sm font-semibold text-slate-900">
                Test FirstReceive AI Receptionist for {selectedBiz.name}
              </h4>
              <input
                type="text"
                required
                placeholder="Visitor Name"
                value={enquiryName}
                onChange={(e) => setEnquiryName(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
              />
              <input
                type="text"
                required
                placeholder="Phone or Email for Callback"
                value={enquiryContact}
                onChange={(e) => setEnquiryContact(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
              />
              <textarea
                required
                rows={3}
                placeholder="Enquiry message..."
                value={enquiryMessage}
                onChange={(e) => setEnquiryMessage(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
              />
              <button
                type="submit"
                disabled={enquirySending}
                className="w-full rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50"
              >
                {enquirySending ? 'Connecting to FirstReceive Receptionist...' : 'Send Test Enquiry'}
              </button>
            </form>

            {enquiryError && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                {enquiryError}
              </div>
            )}

            {aiReply && (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span>FirstReceive Receptionist Response</span>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-emerald-950">{aiReply}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
