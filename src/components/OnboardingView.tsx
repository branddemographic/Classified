import { useState, type FormEvent } from 'react';
import { ArrowRight, CheckCircle2, PhoneIncoming, FileCheck2, Receipt } from 'lucide-react';
import type { RevenueRecoveryReport } from '../types/siteworks';

interface OnboardingViewProps {
  token: string | null;
  onRequestAuth: () => void;
}

export function OnboardingView({ token, onRequestAuth }: OnboardingViewProps) {
  const [form, setForm] = useState({
    companyName: '',
    industry: 'Trades & Home Services',
    city: 'London',
    monthlyEnquiries: 85,
    missedEnquiriesPct: 32,
    avgJobValueGbp: 450,
    invoicingDelayDays: 21,
    signupDropOffPct: 24,
    hasWebsite: false,
  });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<RevenueRecoveryReport | null>(null);
  const [aiPlaybooks, setAiPlaybooks] = useState<string[]>([]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!token) {
      onRequestAuth();
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/onboarding/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...form,
          goals: [
            'Answer 100% of enquiries with FirstReceive Receptionist',
            'Eliminate booking drop-off with Signupify',
            'Automate invoices via IntoBill',
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Onboarding analysis failed.');
      }
      setReport(data.report);
      setAiPlaybooks(data.aiPlaybooks || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete onboarding.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="mx-auto max-w-6xl px-6 py-12">
      <div className="border-b border-slate-200 pb-8">
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Client Onboarding &amp; Automated Revenue Stack
        </h2>
        <p className="mt-2 max-w-2xl text-sm text-slate-600">
          Configure company enquiry and billing metrics so Siteworks wires FirstReceive (Receptionist System Only), Signupify, and IntoBill into every generated website codebase.
        </p>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5"
        >
          <h3 className="text-base font-semibold text-slate-900">Company Diagnostic Profile</h3>

          {error && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="mt-4 space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700">Company Name</label>
              <input
                type="text"
                required
                placeholder="e.g. Apex Boiler Care Ltd"
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">Industry</label>
                <input
                  type="text"
                  required
                  value={form.industry}
                  onChange={(e) => setForm({ ...form, industry: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Primary City</label>
                <input
                  type="text"
                  required
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">Monthly Enquiries</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.monthlyEnquiries}
                  onChange={(e) => setForm({ ...form, monthlyEnquiries: Number(e.target.value) })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Missed Enquiries (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  required
                  value={form.missedEnquiriesPct}
                  onChange={(e) => setForm({ ...form, missedEnquiriesPct: Number(e.target.value) })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">Avg Job Value (£)</label>
                <input
                  type="number"
                  min={10}
                  required
                  value={form.avgJobValueGbp}
                  onChange={(e) => setForm({ ...form, avgJobValueGbp: Number(e.target.value) })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Signup Drop-Off (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  required
                  value={form.signupDropOffPct}
                  onChange={(e) => setForm({ ...form, signupDropOffPct: Number(e.target.value) })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Average Invoice Payment Delay (days)
              </label>
              <input
                type="number"
                min={0}
                max={180}
                required
                value={form.invoicingDelayDays}
                onChange={(e) => setForm({ ...form, invoicingDelayDays: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>

            <label className="flex items-center gap-2 pt-1 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={form.hasWebsite}
                onChange={(e) => setForm({ ...form, hasWebsite: e.target.checked })}
                className="rounded border-slate-300 text-[#1D4ED8]"
              />
              <span>Company already has an active website</span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <span>
                {submitting
                  ? 'Activating Automation Stack...'
                  : token
                  ? 'Calculate & Activate Revenue Streams'
                  : 'Sign In to Activate'}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </form>

        <div className="space-y-6 lg:col-span-7">
          {!report ? (
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="text-base font-semibold text-slate-900">
                Automated Web-Builder Service Stack
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                Every generated website transfers with three automated systems configured:
              </p>

              <div className="mt-6 space-y-4">
                <div className="flex gap-4 border-t border-slate-100 pt-4">
                  <PhoneIncoming className="mt-0.5 h-5 w-5 shrink-0 text-[#1D4ED8]" />
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900">
                      01. FirstReceive (firstreceive.com — Receptionist System Only)
                    </h4>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      Embeds a 24/7 AI receptionist directly into the generated website to answer visitor enquiries, capture contact details, and eliminate missed leads.
                    </p>
                  </div>
                </div>

                <div className="flex gap-4 border-t border-slate-100 pt-4">
                  <FileCheck2 className="mt-0.5 h-5 w-5 shrink-0 text-[#1D4ED8]" />
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900">
                      02. Signupify (signupify.io)
                    </h4>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      Eliminates onboarding drop-off with instant digital scope capture, automated client signup forms, and immediate appointment confirmation.
                    </p>
                  </div>
                </div>

                <div className="flex gap-4 border-t border-slate-100 pt-4">
                  <Receipt className="mt-0.5 h-5 w-5 shrink-0 text-[#1D4ED8]" />
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900">
                      03. IntoBill (intobill.com)
                    </h4>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      AI-powered invoicing that issues itemized bills and instant payment links the moment work completes, cutting Days Sales Outstanding.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">Recoverable / Month</p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900">
                    £{report.totalRecoverableMonthlyGbp.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">Annualized Impact</p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#1D4ED8]">
                    £{report.totalRecoverableAnnualGbp.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">Missed Enquiries Saved</p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900">
                    {report.missedEnquiriesPerMonth} / mo
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                {report.services.map((svc) => (
                  <div key={svc.provider} className="rounded-xl border border-slate-200 bg-white p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono text-xs text-[#1D4ED8]">{svc.provider}</span>
                        <h4 className="text-base font-semibold text-slate-900">{svc.title}</h4>
                      </div>
                      <span className="font-mono text-sm font-semibold tabular-nums text-emerald-700">
                        +£{svc.monthlyRecoveryGbp.toLocaleString()} / mo
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-slate-600">{svc.summary}</p>
                    <ul className="mt-3 space-y-1.5">
                      {svc.automatedActions.map((act) => (
                        <li key={act} className="flex items-start gap-2 text-xs text-slate-700">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          <span>{act}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>

              {aiPlaybooks.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-slate-900 p-6 text-white">
                  <h4 className="text-sm font-semibold">Tailored Industry Playbooks</h4>
                  <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-200">
                    {aiPlaybooks.map((play, idx) => (
                      <li key={idx}>
                        0{idx + 1}. {play}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
