import { useEffect, useState } from 'react';
import {
  Terminal,
  Play,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  Server,
} from 'lucide-react';
import type { SystemEnvStatusPayload } from '../types/siteworks';

interface ApiDocsViewProps {
  token: string | null;
}

const ENV_TEMPLATE_SNIPPET = `GEMINI_API_KEY="your-gemini-api-key"
COMPANIES_HOUSE_API_KEY="your-companies-house-rest-api-key"
GOOGLE_CLIENT_ID="your-client-id.apps.googleusercontent.com"
SESSION_SECRET="replace-with-32-plus-char-random-hex-secret"
MANAGEMENT_ADMIN_PASSCODE=""
OUTREACH_EMAIL_WEBHOOK_URL=""
OUTREACH_VOICE_WEBHOOK_URL=""
APP_URL="http://localhost:3000"`;

export function ApiDocsView({ token }: ApiDocsViewProps) {
  const [spec, setSpec] = useState<Record<string, unknown> | null>(null);
  const [envStatus, setEnvStatus] = useState<SystemEnvStatusPayload | null>(null);
  const [selectedEndpoint, setSelectedEndpoint] = useState('/api/system/env-status');
  const [testOutput, setTestOutput] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [copiedEnv, setCopiedEnv] = useState(false);

  useEffect(() => {
    fetch('/api/docs/openapi.json')
      .then((r) => r.json())
      .then((data) => setSpec(data))
      .catch(() => {});

    fetch('/api/system/env-status')
      .then((r) => r.json())
      .then((data: SystemEnvStatusPayload) => setEnvStatus(data))
      .catch(() => {});
  }, []);

  async function runLiveTest() {
    setTesting(true);
    try {
      const res = await fetch(selectedEndpoint, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const json = await res.json();
      const cache = res.headers.get('X-Cache') || 'N/A';
      const ms = res.headers.get('X-Response-Time-Ms') || 'N/A';
      setTestOutput(
        `HTTP ${res.status} · X-Cache: ${cache} · X-Response-Time-Ms: ${ms}ms\n\n` +
          JSON.stringify(json, null, 2).slice(0, 1800)
      );
    } catch (err) {
      setTestOutput(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setTesting(false);
    }
  }

  function handleCopyTemplate() {
    void navigator.clipboard.writeText(ENV_TEMPLATE_SNIPPET);
    setCopiedEnv(true);
    setTimeout(() => setCopiedEnv(false), 1600);
  }

  const paths = (spec?.paths ?? {}) as Record<string, Record<string, { summary?: string; tags?: string[] }>>;

  return (
    <section className="mx-auto max-w-6xl px-6 py-12">
      <div className="border-b border-slate-200 pb-8">
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          API Keys Deployment Guide &amp; OpenAPI 3.1 Reference
        </h2>
        <p className="mt-2 max-w-3xl text-sm text-slate-600">
          Every external integration key runs exclusively inside the Node.js/Express server runtime (`process.env`). Never place secrets inside browser code or client inputs—deploy them in AI Studio Secrets, Cloud Run environment variables, or local `.env`.
        </p>
      </div>

      {/* Where & How Every API Key Needs to Be Deployed */}
      <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-5 md:flex-row md:items-center">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">
              <KeyRound className="h-4 w-4" />
              <span>Live Server Environment Readiness</span>
            </div>
            <h3 className="mt-1 text-xl font-bold text-slate-900">
              Where &amp; How to Deploy Each API Key
            </h3>
          </div>
          <button
            type="button"
            onClick={handleCopyTemplate}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-[#FAFAFA] px-3.5 py-2 text-xs font-medium text-slate-800 whitespace-nowrap hover:bg-slate-100"
          >
            {copiedEnv ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                <span>Copied .env Template</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy .env Template</span>
              </>
            )}
          </button>
        </div>

        {/* 3 Deployment Environments */}
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-[#FAFAFA] p-4">
            <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
              <Server className="h-3.5 w-3.5 text-[#1D4ED8]" />
              <span>1. AI Studio Preview / Hosted</span>
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Open <strong>Settings → Secrets</strong> in AI Studio, add each key name (exact uppercase, e.g. <code className="font-mono text-slate-900">COMPANIES_HOUSE_API_KEY</code>) and value, then restart the app server.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-[#FAFAFA] p-4">
            <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
              <Server className="h-3.5 w-3.5 text-[#1D4ED8]" />
              <span>2. Google Cloud Run Deployment</span>
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              In Cloud Run Console → <strong>Edit &amp; Deploy New Revision → Variables &amp; Secrets</strong>, mount each secret or environment variable onto the container before deploying.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-[#FAFAFA] p-4">
            <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
              <Server className="h-3.5 w-3.5 text-[#1D4ED8]" />
              <span>3. Local Node.js Development</span>
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Copy <code className="font-mono text-slate-900">.env.example</code> to <code className="font-mono text-slate-900">.env</code> in the project root (<code className="font-mono text-slate-900">dotenv/config</code> loads it automatically in <code className="font-mono text-slate-900">server.ts</code>), fill in values, and run <code className="font-mono text-slate-900">npm run dev</code>.
            </p>
          </div>
        </div>

        {/* Live Key Matrix */}
        {envStatus && (
          <div className="mt-6 divide-y divide-slate-100 rounded-xl border border-slate-200">
            {envStatus.keys.map((item) => (
              <div key={item.envVar} className="grid gap-4 p-4 lg:grid-cols-12 lg:items-start">
                <div className="lg:col-span-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="font-mono text-xs font-bold text-slate-900">{item.envVar}</code>
                    {item.configured ? (
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Configured</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-amber-700">
                        <AlertCircle className="h-3.5 w-3.5" />
                        <span>Not Set</span>
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs font-medium text-slate-700">{item.label}</p>
                  <p className="mt-1 font-mono text-[11px] text-slate-500">
                    Used by: {item.usedBy.join(', ')}
                  </p>
                </div>

                <div className="text-xs leading-relaxed text-slate-600 lg:col-span-4">
                  <p className="font-semibold text-slate-900">How to Obtain</p>
                  <p className="mt-0.5">{item.howToObtain}</p>
                </div>

                <div className="text-xs leading-relaxed text-slate-600 lg:col-span-4">
                  <p className="font-semibold text-slate-900">Where to Deploy</p>
                  <ul className="mt-0.5 space-y-0.5">
                    {item.whereToDeploy.map((loc) => (
                      <li key={loc} className="font-mono text-[11px] text-slate-700">
                        • {loc}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* RBAC Matrix */}
      <div className="mt-8 overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-700">
            <tr>
              <th className="px-4 py-3">Capability</th>
              <th className="px-4 py-3">Visitor</th>
              <th className="px-4 py-3">Business Owner</th>
              <th className="px-4 py-3">Management Admin</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-600">
            <tr>
              <td className="px-4 py-3 font-medium text-slate-900">View Prospects &amp; Test FirstReceive Receptionist</td>
              <td className="px-4 py-3">Allowed</td>
              <td className="px-4 py-3">Allowed</td>
              <td className="px-4 py-3">Allowed</td>
            </tr>
            <tr>
              <td className="px-4 py-3 font-medium text-slate-900">Add Prospect &amp; Activate Onboarding Stack</td>
              <td className="px-4 py-3">Sign-in required</td>
              <td className="px-4 py-3">Tenant-isolated</td>
              <td className="px-4 py-3">Cross-tenant</td>
            </tr>
            <tr>
              <td className="px-4 py-3 font-medium text-slate-900">Generate Website + 3–5s Video &amp; Export Codebase</td>
              <td className="px-4 py-3">Sign-in required</td>
              <td className="px-4 py-3">Preview &amp; Export</td>
              <td className="px-4 py-3">Full Access</td>
            </tr>
            <tr>
              <td className="px-4 py-3 font-medium text-slate-900">Companies House No-Website Filter &amp; AI Outreach</td>
              <td className="px-4 py-3">Search Filtered List</td>
              <td className="px-4 py-3">Run AI Email &amp; Call</td>
              <td className="px-4 py-3">Full Access</td>
            </tr>
            <tr>
              <td className="px-4 py-3 font-medium text-slate-900">Approve &amp; Sell Websites Commercially</td>
              <td className="px-4 py-3 text-red-700">403 Forbidden</td>
              <td className="px-4 py-3 text-red-700">403 Forbidden (No Agency)</td>
              <td className="px-4 py-3 font-semibold text-emerald-700">Allowed (Exclusive)</td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Live Explorer */}
      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-6">
          <h3 className="text-sm font-semibold text-slate-900">Available Endpoints</h3>
          {Object.entries(paths).map(([path, methods]) =>
            Object.entries(methods).map(([method, detail]) => (
              <div
                key={`${method}-${path}`}
                className="rounded-lg border border-slate-200 bg-white p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-xs font-bold uppercase text-[#1D4ED8]">
                      {method}
                    </span>
                    <code className="font-mono text-xs text-slate-900">{path}</code>
                  </div>
                  {method.toLowerCase() === 'get' && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedEndpoint(path);
                        setTestOutput(null);
                      }}
                      className="text-xs font-medium text-[#1D4ED8] hover:underline"
                    >
                      Select
                    </button>
                  )}
                </div>
                <p className="mt-1.5 text-xs text-slate-600">{detail.summary}</p>
              </div>
            ))
          )}
        </div>

        <div className="lg:col-span-6">
          <div className="sticky top-6 rounded-xl border border-slate-200 bg-slate-950 p-5 text-slate-100">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2 text-xs font-medium">
                <Terminal className="h-4 w-4 text-amber-400" />
                <span>Live Endpoint Tester</span>
              </div>
              <button
                type="button"
                onClick={runLiveTest}
                disabled={testing}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#1D4ED8] px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <Play className="h-3 w-3" />
                <span>{testing ? 'Running...' : 'Execute GET'}</span>
              </button>
            </div>
            <p className="mt-3 font-mono text-xs text-slate-400">GET {selectedEndpoint}</p>
            <pre className="mt-3 max-h-96 overflow-auto rounded-lg bg-slate-900 p-4 font-mono text-xs leading-relaxed text-emerald-300">
              {testOutput || '// Click "Execute GET" to inspect real response headers & payload.'}
            </pre>
          </div>
        </div>
      </div>
    </section>
  );
}
