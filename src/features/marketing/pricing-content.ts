import { SITE } from '#/features/marketing/landing-content.ts'

export type BillingCycle = 'yearly' | 'monthly'

export interface PricingPlan {
  id: 'free' | 'standard' | 'professional' | 'premium' | 'elite' | 'ultimate'
  name: string
  tagline: string
  badge?: string
  popular?: boolean
  yearlyPriceInr: number
  monthlyPriceInr: number
  billedNoteYearly: string
  billedNoteMonthly: string
  usersIncluded: string
  branchesIncluded: string
  invoicesPerYear: string
  autoScansPerMonth: string
  highlights: ReadonlyArray<string>
  cta: {
    label: string
    to: '/signup' | '/contact'
  }
}

export interface PricingAddon {
  id: string
  name: string
  priceLabel: string
  billingNote: string
  description: string
  eligibility: string
}

export type ComparisonCell = boolean | string

export type ComparisonCategoryId =
  | 'all'
  | 'basics'
  | 'gst'
  | 'inventory'
  | 'accounting'
  | 'platform'

export interface ComparisonRow {
  label: string
  values: readonly [
    ComparisonCell,
    ComparisonCell,
    ComparisonCell,
    ComparisonCell,
    ComparisonCell,
    ComparisonCell,
  ]
}

export interface ComparisonCategory {
  id: Exclude<ComparisonCategoryId, 'all'>
  title: string
  rows: ReadonlyArray<ComparisonRow>
}

export interface PricingFaqItem {
  question: string
  answer: string
}

export const PRICING_PAGE = {
  title: 'Simple, transparent GST billing pricing',
  subtitle:
    'Start free for small teams or scale across branches, e-invoicing, inventory, and double-entry books. Prices exclude 18% GST.',
  seoTitle: `Pricing & Plans — GST Billing & Accounting Software | ${SITE.name}`,
  seoDescription:
    'Compare BRH Books monthly and annual INR plans from Free to Ultimate: GST invoicing, e-way bills, e-invoicing, multi-godown stock, and team roles.',
  annualBadge: 'Save up to 17%',
  taxNote: 'All paid plan prices are in INR per organisation and exclusive of 18% GST.',
} as const

export const PRICING_PLANS: ReadonlyArray<PricingPlan> = [
  {
    id: 'free',
    name: 'Free',
    tagline:
      'For solo founders and micro-businesses under ₹25 lakh annual turnover.',
    badge: '₹0 forever',
    yearlyPriceInr: 0,
    monthlyPriceInr: 0,
    billedNoteYearly: 'Free forever · No credit card required',
    billedNoteMonthly: 'Free forever · No credit card required',
    usersIncluded: '1 User + 1 Accountant',
    branchesIncluded: '1 Business location',
    invoicesPerYear: '1,000 invoices / year',
    autoScansPerMonth: '50 auto-scans / month',
    highlights: [
      'CGST, SGST & IGST tax invoices and Bill of Supply',
      'Built-in E-Way Bill details & GSTR-1 / GSTR-3B summaries',
      'Expenses, cash book & bank reconciliation',
      '50+ financial & GST reports out of the box',
    ],
    cta: { label: 'Start free', to: '/signup' },
  },
  {
    id: 'standard',
    name: 'Standard',
    tagline:
      'For growing billing counters needing e-invoicing and automated reminders.',
    yearlyPriceInr: 749,
    monthlyPriceInr: 899,
    billedNoteYearly: '₹8,988 billed annually',
    billedNoteMonthly: 'Billed monthly',
    usersIncluded: '3 Users',
    branchesIncluded: '1 Business location',
    invoicesPerYear: '5,000 invoices / year',
    autoScansPerMonth: '200 auto-scans / month',
    highlights: [
      'Everything in Free, plus:',
      'Automated e-Invoicing (IRN & QR code) workflow',
      'WhatsApp & email payment reminders with UPI QR',
      'Recurring invoices, custom fields & accounting period locks',
    ],
    cta: { label: 'Start free trial', to: '/signup' },
  },
  {
    id: 'professional',
    name: 'Professional',
    tagline:
      'For established teams managing purchase orders, approvals, and multi-GSTIN branches.',
    badge: 'Most popular',
    popular: true,
    yearlyPriceInr: 1499,
    monthlyPriceInr: 1799,
    billedNoteYearly: '₹17,988 billed annually',
    billedNoteMonthly: 'Billed monthly',
    usersIncluded: '5 Users',
    branchesIncluded: '2 Branches / GSTINs',
    invoicesPerYear: '10,000 invoices / year',
    autoScansPerMonth: '200 auto-scans / month',
    highlights: [
      'Everything in Standard, plus:',
      'Multi-branch billing and stock transfers across locations',
      'Purchase orders, GRN & sales/purchase approval rules',
      'Price lists, multi-currency billing & custom user roles',
    ],
    cta: { label: 'Start free trial', to: '/signup' },
  },
  {
    id: 'premium',
    name: 'Premium',
    tagline:
      'For finance-led SMEs needing budgets, fixed assets, and custom automation.',
    yearlyPriceInr: 2999,
    monthlyPriceInr: 3599,
    billedNoteYearly: '₹35,988 billed annually',
    billedNoteMonthly: 'Billed monthly',
    usersIncluded: '10 Users',
    branchesIncluded: '3 Branches / GSTINs',
    invoicesPerYear: '25,000 invoices / year',
    autoScansPerMonth: '500 auto-scans / month',
    highlights: [
      'Everything in Professional, plus:',
      'Budgets, variance tracking & cash flow forecasting',
      'Fixed asset register & scheduled depreciation entries',
      'Vendor self-service portal, webhooks & custom modules',
    ],
    cta: { label: 'Start free trial', to: '/signup' },
  },
  {
    id: 'elite',
    name: 'Elite',
    tagline:
      'For distribution and wholesale businesses running multi-godown inventory.',
    yearlyPriceInr: 4999,
    monthlyPriceInr: 5999,
    billedNoteYearly: '₹59,988 billed annually',
    billedNoteMonthly: 'Billed monthly',
    usersIncluded: '15 Users',
    branchesIncluded: '8 Branches / GSTINs',
    invoicesPerYear: '1,00,000 invoices / year',
    autoScansPerMonth: '1,000 auto-scans / month',
    highlights: [
      'Everything in Premium, plus:',
      'Multi-godown inventory with bin & warehouse transfers',
      'Batch, expiry & serial number tracking for stock items',
      'Composite bundles, barcode labels & marketplace order sync',
    ],
    cta: { label: 'Start free trial', to: '/signup' },
  },
  {
    id: 'ultimate',
    name: 'Ultimate',
    tagline:
      'For high-volume enterprises requiring BI analytics and dedicated onboarding.',
    yearlyPriceInr: 7999,
    monthlyPriceInr: 9599,
    billedNoteYearly: '₹95,988 billed annually',
    billedNoteMonthly: 'Billed monthly',
    usersIncluded: '25 Users',
    branchesIncluded: '8 Branches / GSTINs',
    invoicesPerYear: '1,00,000 invoices / year',
    autoScansPerMonth: '1,000 auto-scans / month',
    highlights: [
      'Everything in Elite, plus:',
      'Advanced BI dashboards & scheduled executive reports',
      'Dedicated Tally / BUSY migration & onboarding specialist',
      'Priority SLA support and custom audit governance rules',
    ],
    cta: { label: 'Talk to sales', to: '/contact' },
  },
]

export const PRICING_ADDONS: ReadonlyArray<PricingAddon> = [
  {
    id: 'extra-users',
    name: 'Additional Users',
    priceLabel: '₹150 / user / month',
    billingNote: 'Billed annually (₹180/mo monthly)',
    description:
      'Add billing operators, godown managers, or read-only auditors without upgrading tiers.',
    eligibility: 'Available on Standard and above',
  },
  {
    id: 'extra-branches',
    name: 'Additional Branches / GSTINs',
    priceLabel: '₹500 / branch / month',
    billingNote: 'Billed annually',
    description:
      'Track separate branch P&L, invoice number series, and inter-branch stock transfers.',
    eligibility: 'Available on Professional and above',
  },
  {
    id: 'extra-scans',
    name: 'Extra Document Auto-Scans (OCR)',
    priceLabel: '₹399 / 100 scans / month',
    billingNote: 'Billed annually',
    description:
      'Extract line items, HSN codes, and GST splits from supplier purchase bills into reviewable drafts.',
    eligibility: 'Available on Standard and above',
  },
  {
    id: 'payroll-addon',
    name: 'Payroll Employees',
    priceLabel: '₹80 / employee / month',
    billingNote: 'Billed annually after included quota',
    description:
      'Automated monthly salary registers, TDS, PF, and ESI postings directly into your ledger.',
    eligibility: 'Available on Premium and above',
  },
  {
    id: 'tally-migration',
    name: 'Assisted Tally & BUSY Migration',
    priceLabel: 'Custom',
    billingNote: 'One-time onboarding package',
    description:
      'Guided import of ledgers, parties, opening balances, and item masters with CA review.',
    eligibility: 'Available on all paid plans',
  },
]

export const COMPARISON_FILTER_TABS: ReadonlyArray<{
  id: ComparisonCategoryId
  label: string
}> = [
  { id: 'all', label: 'All features' },
  { id: 'basics', label: 'Limits & support' },
  { id: 'gst', label: 'GST & e-invoicing' },
  { id: 'inventory', label: 'Sales & inventory' },
  { id: 'accounting', label: 'Accounting & controls' },
  { id: 'platform', label: 'Platform & AI' },
]

export const PRICING_COMPARISON_CATEGORIES: ReadonlyArray<ComparisonCategory> = [
  {
    id: 'basics',
    title: 'Plan limits & support',
    rows: [
      {
        label: 'Users included',
        values: ['1 + 1 CA', '3', '5', '10', '15', '25'],
      },
      {
        label: 'Branches / GSTIN locations',
        values: ['1', '1', '2', '3', '8', '8'],
      },
      {
        label: 'Invoices & bills per year',
        values: ['1,000', '5,000', '10,000', '25,000', '1,00,000', '1,00,000'],
      },
      {
        label: 'Document auto-scans / month',
        values: ['50', '200', '200', '500', '1,000', '1,000'],
      },
      {
        label: 'Support channels',
        values: [
          'Email',
          'Email & chat',
          'Email, chat & voice',
          'Priority support',
          'Priority support',
          'Dedicated SLA',
        ],
      },
    ],
  },
  {
    id: 'gst',
    title: 'GST compliance & e-invoicing',
    rows: [
      {
        label: 'CGST, SGST & IGST tax invoices',
        values: [true, true, true, true, true, true],
      },
      {
        label: 'Bill of Supply (non-GST / composition)',
        values: [true, true, true, true, true, true],
      },
      {
        label: 'GSTR-1 & GSTR-3B summaries',
        values: [true, true, true, true, true, true],
      },
      {
        label: 'GSTR-2B purchase reconciliation',
        values: [true, true, true, true, true, true],
      },
      {
        label: 'E-Way Bill generation',
        values: [true, true, true, true, true, true],
      },
      {
        label: 'Automated e-Invoicing (IRN & QR)',
        values: [false, true, true, true, true, true],
      },
    ],
  },
  {
    id: 'inventory',
    title: 'Sales, purchases & inventory',
    rows: [
      {
        label: 'Recurring invoices & bills',
        values: [false, true, true, true, true, true],
      },
      {
        label: 'WhatsApp / UPI payment reminders',
        values: [false, true, true, true, true, true],
      },
      {
        label: 'Purchase orders & GRN workflow',
        values: [false, false, true, true, true, true],
      },
      {
        label: 'Price lists & multi-currency',
        values: [false, false, true, true, true, true],
      },
      {
        label: 'Multi-godown stock transfers',
        values: [false, false, '2 branches', '3 branches', true, true],
      },
      {
        label: 'Batch, expiry & serial tracking',
        values: [false, false, false, false, true, true],
      },
    ],
  },
  {
    id: 'accounting',
    title: 'Double-entry books & controls',
    rows: [
      {
        label: 'Double-entry ledger & trial balance',
        values: [true, true, true, true, true, true],
      },
      {
        label: 'Bank reconciliation & cash book',
        values: [true, true, true, true, true, true],
      },
      {
        label: 'Accounting period lock',
        values: [false, true, true, true, true, true],
      },
      {
        label: 'Transaction approval workflows',
        values: [false, false, true, true, true, true],
      },
      {
        label: 'Budgets & fixed asset register',
        values: [false, false, false, true, true, true],
      },
      {
        label: 'Custom BI dashboards & analytics',
        values: [false, false, false, false, false, true],
      },
    ],
  },
  {
    id: 'platform',
    title: 'Platform, team & AI',
    rows: [
      {
        label: 'Multi-company under one login',
        values: [true, true, true, true, true, true],
      },
      {
        label: 'Ask AI in English & Hindi',
        values: [true, true, true, true, true, true],
      },
      {
        label: 'Custom team roles & permissions',
        values: ['Preset roles', 'Preset roles', true, true, true, true],
      },
      {
        label: 'Tally XML & Excel import',
        values: [true, true, true, true, true, true],
      },
      {
        label: 'Full company data export & backups',
        values: [true, true, true, true, true, true],
      },
    ],
  },
]

export const PRICING_FAQ = {
  id: 'pricing-faq',
  title: 'Pricing & billing FAQ',
  items: [
    {
      question: 'Is the Free plan really free forever?',
      answer:
        'Yes. The Free plan costs ₹0 with no credit card required and supports up to 1,000 invoices per year for 1 user and 1 accountant — designed for sole proprietors and micro-businesses under ₹25 lakh annual turnover.',
    },
    {
      question: 'Do the listed plan prices include 18% GST?',
      answer:
        'No. All monthly and annual prices shown on this page are in Indian Rupees (INR) and exclude applicable 18% GST, which is itemised on your tax invoice with GSTIN input credit support.',
    },
    {
      question: 'Can I switch between monthly and yearly billing anytime?',
      answer:
        'Yes. You can switch billing frequency or upgrade to a higher tier as your invoice volume, team size, or branch count grows. Annual billing saves up to 17% compared to paying month-to-month.',
    },
    {
      question: 'How are branches and GSTIN locations counted?',
      answer:
        'Each registered branch or warehouse location with its own invoice sequence and stock ledger counts as one branch. Professional includes 2 branches, Premium includes 3, and Elite/Ultimate include 8, with extra branches available as add-ons.',
    },
    {
      question: 'What happens if I need more users or OCR auto-scans?',
      answer:
        'You do not have to jump a full plan tier just for one extra teammate or busy month of purchase bills. Paid plans support modular add-ons for extra users, branches, payroll employees, and document scan packs.',
    },
    {
      question: 'Can I still self-host BRH Books or migrate from Tally?',
      answer:
        'Yes. You can import parties, items, and opening balances from Tally XML or Excel files on every plan, or contact our team if you need assisted enterprise onboarding or custom deployment.',
    },
  ] satisfies ReadonlyArray<PricingFaqItem>,
} as const

export function formatInrPrice(amountInr: number): string {
  return new Intl.NumberFormat('en-IN').format(amountInr)
}

export function getPlanDisplayPrice(plan: PricingPlan, cycle: BillingCycle) {
  return cycle === 'yearly' ? plan.yearlyPriceInr : plan.monthlyPriceInr
}

export function buildPricingOfferCatalogJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: SITE.name,
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    url: `${SITE.url}/pricing`,
    description: PRICING_PAGE.seoDescription,
    offers: PRICING_PLANS.map((plan) => ({
      '@type': 'Offer',
      name: `${plan.name} Plan`,
      price: String(plan.yearlyPriceInr),
      priceCurrency: 'INR',
      availability: 'https://schema.org/InStock',
    })),
  }
}
