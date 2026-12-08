export interface OnboardingMetricsInput {
  companyName: string;
  industry: string;
  city: string;
  monthlyEnquiries: number;
  missedEnquiriesPct: number;
  avgJobValueGbp: number;
  invoicingDelayDays: number;
  signupDropOffPct: number;
  hasWebsite: boolean;
  goals: string[];
}

export interface ServiceAutomationPlan {
  provider: 'firstreceive.com' | 'signupify.io' | 'intobill.com';
  title: string;
  monthlyRecoveryGbp: number;
  summary: string;
  automatedActions: string[];
}

export interface RevenueRecoveryReport {
  missedEnquiriesPerMonth: number;
  lostMonthlyEnquiryRevenueGbp: number;
  firstReceiveRecoveryGbp: number;
  signupifyRecoveryGbp: number;
  intoBillCashflowBoostGbp: number;
  totalRecoverableMonthlyGbp: number;
  totalRecoverableAnnualGbp: number;
  services: ServiceAutomationPlan[];
}

export function calculateRevenueRecovery(input: OnboardingMetricsInput): RevenueRecoveryReport {
  const enquiries = Math.max(0, input.monthlyEnquiries);
  const missedRatio = Math.min(100, Math.max(0, input.missedEnquiriesPct)) / 100;
  const avgValue = Math.max(0, input.avgJobValueGbp);
  const dropOffRatio = Math.min(100, Math.max(0, input.signupDropOffPct)) / 100;

  const missedEnquiriesPerMonth = Math.round(enquiries * missedRatio);
  // Conservative 35% close rate on captured inbound enquiries
  const lostMonthlyEnquiryRevenueGbp = Math.round(missedEnquiriesPerMonth * avgValue * 0.35);

  // FirstReceive (firstreceive.com) answers 24/7 via AI receptionist + live video chat, recovering ~78% of missed enquiries
  const firstReceiveRecoveryGbp = Math.round(lostMonthlyEnquiryRevenueGbp * 0.78);

  // Signupify (signupify.io) reduces onboarding friction & signup drop-off by ~45% on answered enquiries
  const answeredEnquiries = Math.max(0, enquiries - missedEnquiriesPerMonth);
  const droppedSignups = answeredEnquiries * dropOffRatio;
  const signupifyRecoveryGbp = Math.round(droppedSignups * 0.45 * avgValue * 0.3);

  // IntoBill (intobill.com) compresses invoice settlement delay and prevents ~4% unpaid/stale invoice leakage
  const activeMonthlyRevenue = Math.round(answeredEnquiries * 0.35 * avgValue);
  const delayFactor = input.invoicingDelayDays > 14 ? 0.055 : 0.025;
  const intoBillCashflowBoostGbp = Math.round(activeMonthlyRevenue * delayFactor);

  const totalRecoverableMonthlyGbp =
    firstReceiveRecoveryGbp + signupifyRecoveryGbp + intoBillCashflowBoostGbp;
  const totalRecoverableAnnualGbp = totalRecoverableMonthlyGbp * 12;

  const services: ServiceAutomationPlan[] = [
    {
      provider: 'firstreceive.com',
      title: '24/7 AI Receptionist System',
      monthlyRecoveryGbp: firstReceiveRecoveryGbp,
      summary: `Answers ${missedEnquiriesPerMonth} currently unanswered monthly enquiries for ${input.companyName} using the FirstReceive receptionist system so no inbound call or web enquiry is missed.`,
      automatedActions: [
        'Instant sub-5-second receptionist greeting tailored to ' + input.industry,
        'Automatic lead qualification, callback capture, and enquiry routing',
        'After-hours receptionist coverage embedded directly in the generated website',
      ],
    },
    {
      provider: 'signupify.io',
      title: 'Frictionless Client Onboarding & Booking Funnels',
      monthlyRecoveryGbp: signupifyRecoveryGbp,
      summary: `Captures dropping prospects (${input.signupDropOffPct}% drop-off) into instant scope sign-off and calendar booking flows.`,
      automatedActions: [
        'One-step digital quote acceptance and client detail capture',
        'Automated KYC/project brief intake prior to service dispatch',
        'Direct conversion tracking synced with Siteworks pipeline analytics',
      ],
    },
    {
      provider: 'intobill.com',
      title: 'AI Invoicing & Accelerated Cashflow Collection',
      monthlyRecoveryGbp: intoBillCashflowBoostGbp,
      summary: `Compresses ${input.invoicingDelayDays}-day billing delays into same-day AI-generated invoices and instant payment links.`,
      automatedActions: [
        'Auto-drafted itemized invoices triggered on job completion',
        'Automated payment link reminders eliminating stale receivables',
        'Recurring retainer billing setup for repeat commercial clients',
      ],
    },
  ];

  return {
    missedEnquiriesPerMonth,
    lostMonthlyEnquiryRevenueGbp,
    firstReceiveRecoveryGbp,
    signupifyRecoveryGbp,
    intoBillCashflowBoostGbp,
    totalRecoverableMonthlyGbp,
    totalRecoverableAnnualGbp,
    services,
  };
}
