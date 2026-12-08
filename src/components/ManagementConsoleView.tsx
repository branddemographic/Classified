import { useEffect, useState, type FormEvent } from 'react';
import { ShieldAlert, RefreshCw, CheckCircle2, Lock } from 'lucide-react';
import type {
  AuditLogEntry,
  AuthUser,
  HarnessExperience,
  HarnessRun,
  WebsiteBuild,
} from '../types/siteworks';

interface ManagementConsoleViewProps {
  token: string | null;
  user: AuthUser | null;
  onAuthenticated: (token: string, user: AuthUser) => void;
  onOpenApiDocs?: () => void;
}

export function ManagementConsoleView({
  token,
  user,
  onAuthenticated,
  onOpenApiDocs,
}: ManagementConsoleViewProps) {
  const [setupStatus, setSetupStatus] = useState<{
    envConfigured: boolean;
    claimed: boolean;
    claimedByEmail: string | null;
  } | null>(null);

  const [adminEmail, setAdminEmail] = useState('management@siteworks.local');
  const [adminName, setAdminName] = useState('Internal Management Director');
  const [adminPasscode, setAdminPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [tab, setTab] = useState<'sales' | 'harness2' | 'audit'>('sales');
  const [builds, setBuilds] = useState<WebsiteBuild[]>([]);
  const [experiences, setExperiences] = useState<HarnessExperience[]>([]);
  const [runs, setRuns] = useState<HarnessRun[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [cacheStats, setCacheStats] = useState<{ hitRatePct: number; avgReadLatencyMs: number } | null>(null);
  const [salePrices, setSalePrices] = useState<Record<string, string>>({});
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [optimizingAgent, setOptimizingAgent] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/auth/management-status')
      .then((r) => r.json())
      .then((data) => setSetupStatus(data))
      .catch(() => {});
  }, []);

  async function loadManagementData(authToken: string) {
    const headers = { Authorization: `Bearer ${authToken}` };
    const [bRes, hRes, aRes] = await Promise.all([
      fetch('/api/builder/builds', { headers }),
      fetch('/api/harness2/state', { headers }),
      fetch('/api/audit/logs', { headers }),
    ]);

    if (bRes.ok) {
      const bData = await bRes.json();
      setBuilds(bData.builds || []);
    }
    if (hRes.ok) {
      const hData = await hRes.json();
      setExperiences(hData.experiences || []);
      setRuns(hData.recentRuns || []);
    }
    if (aRes.ok) {
      const aData = await aRes.json();
      setAuditLogs(aData.logs || []);
      setCacheStats(aData.cache || null);
    }
  }

  useEffect(() => {
    if (token && user?.role === 'management_admin') {
      void loadManagementData(token);
    }
  }, [token, user]);

  async function handleAdminAuth(e: FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const needsClaim = setupStatus && !setupStatus.envConfigured && !setupStatus.claimed;
      const endpoint = needsClaim ? '/api/auth/management-claim' : '/api/auth/management-login';
      const body = needsClaim
        ? { email: adminEmail, name: adminName, passcode: adminPasscode }
        : { email: adminEmail, passcode: adminPasscode };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Management authentication failed.');
      }
      onAuthenticated(data.token, data.user);
      setAdminPasscode('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to authenticate.');
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSellWebsite(buildId: string, status: 'approved_for_sale' | 'sold_deployed') {
    if (!token) return;
    const price = Number(salePrices[buildId] || 1450);
    setActionMsg(null);
    const res = await fetch(`/api/builder/${buildId}/sell`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ saleStatus: status, salePriceGbp: price }),
    });
    const data = await res.json();
    if (res.ok) {
      setActionMsg(`Updated ${data.build.business_name} to ${status.replace(/_/g, ' ')} (£${price}).`);
      void loadManagementData(token);
    } else {
      setActionMsg(data.error || 'Failed to update sale status.');
    }
  }

  async function handleOptimizeHarness(agentName: string) {
    if (!token) return;
    setOptimizingAgent(agentName);
    setActionMsg(null);
    try {
      const res = await fetch('/api/harness2/optimize', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ agentName, useLiveModel: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Harness2 cycle failed.');
      }
      setActionMsg(
        data.adopted
          ? `Harness2 composed v${data.composed.version} for ${agentName} (score ${data.composed.probe_score}).`
          : `Harness2 probed ${agentName}; baseline retained.`
      );
      void loadManagementData(token);
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'Optimization error.');
    } finally {
      setOptimizingAgent(null);
    }
  }

  // Gate view strictly to management_admin
  if (!token || user?.role !== 'management_admin') {
    const needsClaim = setupStatus && !setupStatus.envConfigured && !setupStatus.claimed;
    return (
      <section className="mx-auto max-w-xl px-6 py-16">
        <div className="rounded-xl border border-slate-200 bg-white p-8">
          <div className="flex items-center gap-2.5 text-slate-900">
            <Lock className="h-5 w-5 text-[#1D4ED8]" />
            <h2 className="text-xl font-bold">
              {needsClaim ? 'First-Run Management Admin Claim' : 'Internal Management Sign-In'}
            </h2>
          </div>
          <p className="mt-2 text-sm text-slate-600">
            {needsClaim
              ? 'No server passcode is set yet. Claim the internal management administrator account to unlock commercial website sales, Harness² optimization, and platform audit logs.'
              : 'Website commercial sales, pricing, and Harness² agent controls are restricted strictly to internal management.'}
          </p>

          {user && user.role !== 'management_admin' && (
            <div className="mt-4 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>
                Signed in as {user.email} ({user.role}). External accounts cannot sell websites as an agency.
              </span>
            </div>
          )}

          {authError && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {authError}
            </div>
          )}

          <form onSubmit={handleAdminAuth} className="mt-5 space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700">Management Email</label>
              <input
                type="email"
                required
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>
            {needsClaim && (
              <div>
                <label className="block text-xs font-medium text-slate-700">Administrator Name</label>
                <input
                  type="text"
                  required
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-700">
                {needsClaim ? 'Create Management Passcode (min 8 chars)' : 'Management Passcode'}
              </label>
              <input
                type="password"
                required
                minLength={needsClaim ? 8 : 1}
                value={adminPasscode}
                onChange={(e) => setAdminPasscode(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={authLoading}
              className="w-full rounded-lg bg-[#0F172A] px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {authLoading
                ? 'Verifying...'
                : needsClaim
                ? 'Claim Management Admin Access'
                : 'Sign In to Management Console'}
            </button>
          </form>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-6xl px-6 py-12">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-end">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Internal Management Console &amp; Harness² Engine
          </h2>
          <p className="mt-1.5 text-sm text-slate-600">
            Exclusive internal controls for commercial website sales, recursive AI optimization, and multi-tenant audit logs.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {cacheStats && (
            <div className="font-mono text-xs tabular-nums text-slate-600">
              Cache Hit Rate: {cacheStats.hitRatePct}% · Avg Read: {cacheStats.avgReadLatencyMs}ms
            </div>
          )}
          {onOpenApiDocs && (
            <button
              type="button"
              onClick={onOpenApiDocs}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#1D4ED8] whitespace-nowrap hover:bg-slate-50"
            >
              API Keys &amp; Deployment Guide
            </button>
          )}
        </div>
      </div>

      {/* Segmented Tabs */}
      <div className="mt-6 inline-flex rounded-lg bg-slate-100 p-1">
        {[
          { id: 'sales', label: 'Website Sales Pipeline' },
          { id: 'harness2', label: 'Harness² Recursive Agents' },
          { id: 'audit', label: 'Audit Logs & Telemetry' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as 'sales' | 'harness2' | 'audit')}
            className={`rounded-md px-4 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
              tab === item.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {actionMsg && (
        <div className="mt-5 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs text-blue-900">
          <CheckCircle2 className="h-4 w-4 text-[#1D4ED8]" />
          <span>{actionMsg}</span>
        </div>
      )}

      {tab === 'sales' && (
        <div className="mt-6 overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Business &amp; Industry</th>
                <th className="px-4 py-3">Tenant</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Price (£)</th>
                <th className="px-4 py-3 text-right">Management Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {builds.map((b) => (
                <tr key={b.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3.5">
                    <p className="font-semibold text-slate-900">{b.business_name}</p>
                    <p className="text-xs text-slate-500">
                      {b.industry} · {b.city}
                    </p>
                  </td>
                  <td className="px-4 py-3.5 font-mono text-xs text-slate-600">{b.tenant_id}</td>
                  <td className="px-4 py-3.5 font-mono text-xs text-slate-700">
                    {b.sale_status.replace(/_/g, ' ')}
                  </td>
                  <td className="px-4 py-3.5">
                    <input
                      type="number"
                      min={100}
                      value={salePrices[b.id] ?? String(b.sale_price_gbp ?? 1450)}
                      onChange={(e) => setSalePrices({ ...salePrices, [b.id]: e.target.value })}
                      className="w-24 rounded-md border border-slate-200 px-2 py-1 font-mono text-xs tabular-nums"
                    />
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <div className="inline-flex gap-2">
                      <button
                        type="button"
                        onClick={() => void handleSellWebsite(b.id, 'approved_for_sale')}
                        className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSellWebsite(b.id, 'sold_deployed')}
                        className="rounded-md bg-[#1D4ED8] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800"
                      >
                        Sell &amp; Deploy
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'harness2' && (
        <div className="mt-6 space-y-6">
          <div className="grid gap-4 md:grid-cols-2">
            {experiences
              .filter((e) => e.is_active === 1)
              .map((exp) => (
                <div key={exp.id} className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-xs text-[#1D4ED8]">
                        {exp.agent_name} · v{exp.version}
                      </p>
                      <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-slate-900">
                        Probe Score: {exp.probe_score.toFixed(2)}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={optimizingAgent === exp.agent_name}
                      onClick={() => void handleOptimizeHarness(exp.agent_name)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${
                          optimizingAgent === exp.agent_name ? 'animate-spin' : ''
                        }`}
                      />
                      <span>
                        {optimizingAgent === exp.agent_name ? 'Probing...' : 'Run Propose-Probe-Compose'}
                      </span>
                    </button>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-slate-600">{exp.system_prompt}</p>
                </div>
              ))}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-semibold text-slate-900">Recent Harness² Telemetry Runs</h3>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 pr-4">Agent</th>
                    <th className="py-2 pr-4">Phase</th>
                    <th className="py-2 pr-4">Score</th>
                    <th className="py-2 pr-4">Summary</th>
                    <th className="py-2 text-right">Latency</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {runs.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 pr-4 font-mono text-slate-900">{r.agent_name}</td>
                      <td className="py-2.5 pr-4 font-mono text-slate-600">{r.phase}</td>
                      <td className="py-2.5 pr-4 font-mono tabular-nums text-slate-900">
                        {r.baseline_score.toFixed(2)} → {r.candidate_score.toFixed(2)}
                      </td>
                      <td className="py-2.5 pr-4 text-slate-600">{r.diff_summary}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-slate-500">
                        {r.latency_ms}ms
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="mt-6 overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Actor &amp; Role</th>
                <th className="px-4 py-3">Tenant</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Latency</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2.5 font-mono text-slate-500 whitespace-nowrap">
                    {new Date(log.created_at).toLocaleTimeString()}
                  </td>
                  <td className="px-4 py-2.5 font-mono font-medium text-slate-900">{log.action}</td>
                  <td className="px-4 py-2.5 text-slate-700">
                    {log.actor_id} · <span className="font-mono">{log.actor_role}</span>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-600">{log.tenant_id}</td>
                  <td className="px-4 py-2.5 font-mono text-slate-700">{log.status}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-500">
                    {log.latency_ms}ms
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
