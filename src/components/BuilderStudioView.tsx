import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Video,
  Download,
  Code2,
  Play,
  Pause,
  Lock,
  Copy,
  Check,
  Sparkles,
  Globe,
} from 'lucide-react';
import type {
  AuthUser,
  TransferableCodebaseBundle,
  VideoStoryboard,
  WebsiteBuild,
  WebsiteTier,
} from '../types/siteworks';
import {
  drawStoryboardFrame,
  exportStoryboardWebm,
  getCanvasDimensions,
  type VideoFormat,
} from '../utils/videoSynthesizer';

interface BuilderStudioViewProps {
  token: string | null;
  user: AuthUser | null;
  prefillBusiness?: {
    name: string;
    industry: string;
    city: string;
    existingWebsiteUrl?: string;
  } | null;
  onRequestAuth: () => void;
  onOpenFullWebsite?: (buildId: string) => void;
  onOpenApiDocs?: () => void;
}

function safeJsonParse<T>(raw: string | undefined | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function BuilderStudioView({
  token,
  user,
  prefillBusiness,
  onRequestAuth,
  onOpenFullWebsite,
  onOpenApiDocs,
}: BuilderStudioViewProps) {
  const [businessName, setBusinessName] = useState(prefillBusiness?.name || 'Meridian Climate & HVAC');
  const [industry, setIndustry] = useState(prefillBusiness?.industry || 'HVAC & Mechanical Engineering');
  const [city, setCity] = useState(prefillBusiness?.city || 'Manchester');
  const [tone, setTone] = useState('Direct & High-Converting');
  const [websiteTier, setWebsiteTier] = useState<'auto' | WebsiteTier>('auto');
  const [existingWebsiteUrl, setExistingWebsiteUrl] = useState(prefillBusiness?.existingWebsiteUrl || '');
  const [highlights, setHighlights] = useState('24/7 emergency callout, certified engineers, instant digital quotes');

  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeBuild, setActiveBuild] = useState<WebsiteBuild | null>(null);
  const [builds, setBuilds] = useState<WebsiteBuild[]>([]);

  const [studioTab, setStudioTab] = useState<'video' | 'website' | 'codebase'>('video');
  const [codeFile, setCodeFile] = useState<'index.html' | 'styles.css' | 'app.js' | 'manifest.json'>('index.html');
  const [videoFormat, setVideoFormat] = useState<VideoFormat>('16:9');
  const [isPlaying, setIsPlaying] = useState(true);
  const [exportingVideo, setExportingVideo] = useState(false);
  const [copiedPlatform, setCopiedPlatform] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (prefillBusiness) {
      setBusinessName(prefillBusiness.name);
      setIndustry(prefillBusiness.industry);
      setCity(prefillBusiness.city);
      setExistingWebsiteUrl(prefillBusiness.existingWebsiteUrl || '');
    }
  }, [prefillBusiness]);

  useEffect(() => {
    if (!token) return;
    fetch('/api/builder/builds', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : { builds: [] }))
      .then((data) => {
        const list = (data.builds || []) as WebsiteBuild[];
        setBuilds(list);
        if (!activeBuild && list.length > 0) {
          setActiveBuild(list[0]);
        }
      })
      .catch(() => {});
  }, [token]);

  // Real-time 3-5s hero & social video preview canvas loop
  useEffect(() => {
    if (!activeBuild || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const storyboard = safeJsonParse<VideoStoryboard | null>(activeBuild.video_storyboard_json, null);
    if (!storyboard) return;
    const dims = getCanvasDimensions(videoFormat);
    canvas.width = dims.width;
    canvas.height = dims.height;

    let animId = 0;
    const start = performance.now();

    const renderFrame = (now: number) => {
      const elapsedSec = isPlaying ? (now - start) / 1000 : 0.8;
      drawStoryboardFrame(
        ctx,
        dims.width,
        dims.height,
        elapsedSec,
        activeBuild.business_name,
        activeBuild.industry,
        storyboard
      );
      if (isPlaying) {
        animId = requestAnimationFrame(renderFrame);
      }
    };

    animId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(animId);
  }, [activeBuild, videoFormat, isPlaying, studioTab]);

  async function handleGenerate(e: FormEvent) {
    e.preventDefault();
    if (!token) {
      onRequestAuth();
      return;
    }
    setGenerating(true);
    setError(null);
    try {
      const res = await fetch('/api/builder/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          businessName,
          industry,
          city,
          tone,
          websiteTier,
          highlights,
          existingWebsiteUrl: existingWebsiteUrl.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to build website and video.');
      }
      setActiveBuild(data.build);
      setBuilds((prev) => [data.build, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Generation error.');
    } finally {
      setGenerating(false);
    }
  }

  async function handleDownloadVideo() {
    if (!activeBuild) return;
    const storyboard = safeJsonParse<VideoStoryboard | null>(activeBuild.video_storyboard_json, null);
    if (!storyboard) {
      setError('Unable to parse video storyboard for export.');
      return;
    }
    setExportingVideo(true);
    try {
      const blob = await exportStoryboardWebm(
        videoFormat,
        activeBuild.business_name,
        activeBuild.industry,
        storyboard
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${activeBuild.business_name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${videoFormat.replace(':', 'x')}-${storyboard.durationSec}s.webm`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to export WebM video.');
    } finally {
      setExportingVideo(false);
    }
  }

  async function handleDownloadTransferCodebase() {
    if (!activeBuild || !token) return;
    try {
      const res = await fetch(`/api/builder/${activeBuild.id}/transfer-script`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to export codebase bundle.');
      }
      const blob = new Blob([JSON.stringify(data.bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = data.fileName || 'siteworks-transfer-codebase.json';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to download codebase bundle.');
    }
  }

  function copyText(key: string, text: string) {
    void navigator.clipboard.writeText(text);
    setCopiedPlatform(key);
    setTimeout(() => setCopiedPlatform(null), 1500);
  }

  const parsedStoryboard = safeJsonParse<VideoStoryboard | null>(activeBuild?.video_storyboard_json, null);
  const parsedSections = safeJsonParse<Array<{ id: string; type: string; title: string; body: string }>>(
    activeBuild?.sections_json,
    []
  );
  const parsedBundle = safeJsonParse<TransferableCodebaseBundle | null>(activeBuild?.transfer_bundle_json, null);

  return (
    <section className="mx-auto max-w-6xl px-6 py-12">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-8 md:flex-row md:items-end">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Automated Website &amp; 3–5s Hero Video Studio
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-slate-600">
            Every generated website automatically builds a 3–5 second hero video, embeds FirstReceive Receptionist, Signupify, and IntoBill, and exports a complete transferable codebase.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Lock className="h-3.5 w-3.5 text-slate-500" />
          <span>Commercial sales restricted to internal management</span>
        </div>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        {/* Left: Generator Form */}
        <div className="lg:col-span-5">
          <form
            onSubmit={handleGenerate}
            className="rounded-xl border border-slate-200 bg-white p-6"
          >
            <h3 className="text-base font-semibold text-slate-900">01. Target Business &amp; Industry</h3>
            <p className="mt-1 text-xs text-slate-500">
              Generates a bespoke website, a 3–5s video tailored to your industry, and a transferable codebase.
            </p>

            {error && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                <p>{error}</p>
                {onOpenApiDocs && /KEY|Secrets/i.test(error) && (
                  <button
                    type="button"
                    onClick={onOpenApiDocs}
                    className="mt-1.5 font-semibold text-[#1D4ED8] hover:underline"
                  >
                    Where &amp; how to deploy GEMINI_API_KEY →
                  </button>
                )}
              </div>
            )}

            <div className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700">Business Name</label>
                <input
                  type="text"
                  required
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Specific Industry (tailors 3–5s hero &amp; social video)
                </label>
                <input
                  type="text"
                  required
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  placeholder="e.g. Emergency Plumbing, Cosmetic Dentistry, Artisan Bakery"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">City / Region</label>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Brand Tone</label>
                  <select
                    value={tone}
                    onChange={(e) => setTone(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                  >
                    <option>Direct &amp; High-Converting</option>
                    <option>Editorial &amp; Refined</option>
                    <option>Trusted Local Trade</option>
                    <option>Modern Clinical Care</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Website Architecture (depends on industry)
                </label>
                <select
                  value={websiteTier}
                  onChange={(e) => setWebsiteTier(e.target.value as 'auto' | WebsiteTier)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                >
                  <option value="auto">Auto-match by Industry (1-page, 2–5 or 5–10 pages)</option>
                  <option value="one_page">One-Page Scroll-Down Website (6–7 Sections)</option>
                  <option value="two_to_five">2 to 5 Page Website (Clinics, Legal, Local Firms)</option>
                  <option value="five_to_ten">5 to 10 Page Website (Industrial &amp; Commercial Groups)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Existing Website URL (optional — for Rebuild Mode)
                </label>
                <input
                  type="text"
                  value={existingWebsiteUrl}
                  onChange={(e) => setExistingWebsiteUrl(e.target.value)}
                  placeholder="Leave blank if company has no website"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Key Service Highlights</label>
                <textarea
                  rows={2}
                  value={highlights}
                  onChange={(e) => setHighlights(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={generating}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {generating
                    ? 'Building Website + 4s Video...'
                    : token
                    ? 'Build Website & 3–5s Video'
                    : 'Sign In to Build'}
                </span>
              </button>
            </div>
          </form>

          {builds.length > 0 && (
            <div className="mt-6 rounded-xl border border-slate-200 bg-white p-5">
              <h4 className="text-xs font-semibold text-slate-900">Generated Website Builds</h4>
              <div className="mt-3 space-y-2">
                {builds.slice(0, 6).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setActiveBuild(b)}
                    className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                      activeBuild?.id === b.id
                        ? 'border-[#1D4ED8] bg-blue-50/50 text-slate-900'
                        : 'border-slate-100 hover:border-slate-200'
                    }`}
                  >
                    <span className="truncate font-medium">{b.business_name}</span>
                    <span className="ml-2 whitespace-nowrap font-mono text-[11px] text-slate-500">
                      {b.sale_status.replace(/_/g, ' ')}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Video Studio + Live Website Preview + Transferable Codebase */}
        <div className="space-y-6 lg:col-span-7">
          {!activeBuild || !parsedStoryboard ? (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <img
                src="/src/assets/images/builder_preview_showcase_1796673673286.jpg"
                alt="Automated website and short-form social video studio workspace"
                referrerPolicy="no-referrer"
                className="aspect-16/9 w-full object-cover"
              />
              <div className="p-6">
                <h3 className="text-lg font-semibold text-slate-900">
                  Autonomous Website &amp; 3–5s Hero Video Output
                </h3>
                <p className="mt-1.5 text-sm text-slate-600">
                  Submit a target business on the left to generate a bespoke website preview, an embedded 3–5 second hero &amp; social video (.webm), and a complete transferable HTML/CSS/JS codebase.
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              {/* Studio Output View Switcher */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <p className="text-xs text-slate-500">
                    {activeBuild.industry} · {activeBuild.city} · {parsedStoryboard.durationSec}s Hero Video
                  </p>
                  <h3 className="mt-0.5 text-lg font-bold text-slate-900">{activeBuild.business_name}</h3>
                </div>

                <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setStudioTab('video')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                      studioTab === 'video' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    <Video className="h-3.5 w-3.5" />
                    <span>3–5s Video</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStudioTab('website')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                      studioTab === 'website' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    <Globe className="h-3.5 w-3.5" />
                    <span>Site Preview</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStudioTab('codebase')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                      studioTab === 'codebase' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    <Code2 className="h-3.5 w-3.5" />
                    <span>Codebase</span>
                  </button>
                </div>
              </div>

              {studioTab === 'video' && (
                <div className="mt-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs font-medium text-slate-600">
                      Auto-generated on build for Website Hero &amp; Social Media
                    </p>
                    <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                      {(['16:9', '9:16', '1:1'] as VideoFormat[]).map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => setVideoFormat(fmt)}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                            videoFormat === fmt
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {fmt === '16:9'
                            ? '16:9 Hero'
                            : fmt === '9:16'
                            ? '9:16 TikTok/Reels/Shorts'
                            : '1:1 Feed'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="mt-4 flex justify-center rounded-lg bg-slate-950 p-4">
                    <canvas
                      ref={canvasRef}
                      className={`rounded-md border border-slate-800 ${
                        videoFormat === '9:16'
                          ? 'max-h-[420px] w-auto'
                          : videoFormat === '1:1'
                          ? 'max-h-[360px] w-auto'
                          : 'w-full max-w-2xl'
                      }`}
                    />
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsPlaying((p) => !p)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                        <span>{isPlaying ? 'Pause Loop' : 'Play Loop'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadVideo}
                        disabled={exportingVideo}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>
                          {exportingVideo ? 'Rendering WebM...' : `Export ${videoFormat} Video (.webm)`}
                        </span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handleDownloadTransferCodebase}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Code2 className="h-3.5 w-3.5" />
                      <span>Download Complete Codebase</span>
                    </button>
                  </div>

                  <div className="mt-5 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3">
                    {[
                      { key: 'youtubeShorts', label: 'YouTube Shorts', text: parsedStoryboard.socialCaptions.youtubeShorts },
                      { key: 'tiktok', label: 'TikTok', text: parsedStoryboard.socialCaptions.tiktok },
                      { key: 'instagramReels', label: 'Instagram Reels', text: parsedStoryboard.socialCaptions.instagramReels },
                    ].map((item) => (
                      <div key={item.key} className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-900">{item.label}</span>
                          <button
                            type="button"
                            onClick={() => copyText(item.key, item.text)}
                            className="text-slate-400 hover:text-slate-700"
                            title="Copy caption"
                          >
                            {copiedPlatform === item.key ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{item.text}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {studioTab === 'website' && (
                <div className="mt-5 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50 p-5">
                    <div className="max-w-lg">
                      <p className="text-xs font-medium text-[#1D4ED8]">
                        {parsedBundle?.tierLabel || 'Generated Website Hero Block'}
                        {parsedBundle?.pageCount ? ` · ${parsedBundle.pageCount === 1 ? '1 Scroll Page' : `${parsedBundle.pageCount} Pages`}` : ''}
                      </p>
                      <h4 className="mt-1 text-xl font-bold text-slate-900">
                        {activeBuild.hero_headline}
                      </h4>
                      <p className="mt-2 text-sm text-slate-600">{activeBuild.hero_subheadline}</p>
                    </div>
                    {onOpenFullWebsite && (
                      <button
                        type="button"
                        onClick={() => onOpenFullWebsite(activeBuild.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 py-2 text-xs font-medium text-white whitespace-nowrap hover:bg-slate-800"
                      >
                        <Globe className="h-3.5 w-3.5" />
                        <span>Open Full Website</span>
                      </button>
                    )}
                  </div>

                  <div className="grid gap-4 sm:grid-cols-3">
                    {parsedSections.map((sec, i) => (
                      <div key={sec.id || i} className="rounded-lg border border-slate-200 p-4">
                        <p className="text-xs font-medium text-slate-500">0{i + 1}. {sec.type}</p>
                        <h5 className="mt-1 text-sm font-semibold text-slate-900">{sec.title}</h5>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{sec.body}</p>
                      </div>
                    ))}
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-white p-4 text-xs text-slate-600">
                    <p className="font-semibold text-slate-900">Embedded Automation Modules</p>
                    <p className="mt-1">
                      firstreceive.com (Receptionist System Only) · signupify.io (Client Onboarding) · intobill.com (Automated Invoicing)
                    </p>
                  </div>

                  {parsedBundle?.qaReview && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-950">
                      <p className="font-semibold">
                        Second-Pass AI QA Review · Score {(parsedBundle.qaReview.score * 100).toFixed(0)}%
                      </p>
                      <ul className="mt-1.5 space-y-1">
                        {parsedBundle.qaReview.checks.map((chk) => (
                          <li key={chk}>✓ {chk}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {parsedBundle?.metarialAdPlan && (
                    <div className="rounded-lg border border-slate-200 bg-slate-950 p-4 text-xs text-slate-200">
                      <p className="font-semibold text-amber-300">
                        Metarial Meta Ads Handoff Plan (web.metarial.xyz)
                      </p>
                      <p className="mt-1.5 font-semibold text-white">
                        {parsedBundle.metarialAdPlan.headline}
                      </p>
                      <p className="mt-1 text-slate-300">{parsedBundle.metarialAdPlan.primaryText}</p>
                      <p className="mt-2 font-mono text-[11px] text-sky-300">
                        Audience: {parsedBundle.metarialAdPlan.targetAudience} · CTA: {parsedBundle.metarialAdPlan.cta}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {studioTab === 'codebase' && parsedBundle?.files && (
                <div className="mt-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                      {(['index.html', 'styles.css', 'app.js', 'manifest.json'] as const).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setCodeFile(f)}
                          className={`rounded-md px-2.5 py-1 font-mono text-xs ${
                            codeFile === f ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                          }`}
                        >
                          {f}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => copyText('codefile', parsedBundle.files[codeFile])}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        {copiedPlatform === 'codefile' ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>Copy {codeFile}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadTransferCodebase}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Download Bundle</span>
                      </button>
                    </div>
                  </div>

                  <pre className="max-h-96 overflow-auto rounded-lg bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-200">
                    {parsedBundle.files[codeFile]}
                  </pre>
                </div>
              )}

              <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
                {user?.role === 'management_admin' ? (
                  <span>
                    Internal Management Active: Open the <strong>Management</strong> tab to price, approve, and mark this site Sold/Deployed.
                  </span>
                ) : (
                  <span>
                    Internal Sales Only: External users cannot resell websites as an agency or affiliate. Generated sites queue for internal management approval.
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
