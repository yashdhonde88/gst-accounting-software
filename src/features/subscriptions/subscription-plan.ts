export const SUBSCRIPTION_PLAN_IDS = [
  'free',
  'standard',
  'professional',
  'premium',
  'elite',
  'ultimate',
] as const

export type SubscriptionPlanId = (typeof SUBSCRIPTION_PLAN_IDS)[number]

export const SUBSCRIPTION_PLAN_LABELS: Record<SubscriptionPlanId, string> = {
  free: 'Free',
  standard: 'Standard',
  professional: 'Professional',
  premium: 'Premium',
  elite: 'Elite',
  ultimate: 'Ultimate',
}

export const SUBSCRIPTION_BILLING_CYCLES = ['yearly', 'monthly'] as const
export type SubscriptionBillingCycle =
  (typeof SUBSCRIPTION_BILLING_CYCLES)[number]

export const SUBSCRIPTION_CYCLE_LABELS: Record<
  SubscriptionBillingCycle,
  string
> = {
  yearly: 'Yearly',
  monthly: 'Monthly',
}

export const SUBSCRIPTION_STATUSES = [
  'active',
  'pending',
  'trial',
  'expired',
  'cancelled',
] as const
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number]

export const SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  active: 'Active',
  pending: 'Pending',
  trial: 'Trial',
  expired: 'Expired',
  cancelled: 'Cancelled',
}

export const PLAN_MONTHLY_RATE_INR: Record<
  SubscriptionPlanId,
  { yearly: number; monthly: number }
> = {
  free: { yearly: 0, monthly: 0 },
  standard: { yearly: 749, monthly: 899 },
  professional: { yearly: 1499, monthly: 1799 },
  premium: { yearly: 2999, monthly: 3599 },
  elite: { yearly: 4999, monthly: 5999 },
  ultimate: { yearly: 7999, monthly: 9599 },
}

export type StoredUserSubscription = {
  plan: SubscriptionPlanId | null
  billingCycle: SubscriptionBillingCycle | null
  status: SubscriptionStatus | null
  amountInr: number | null
  purchasedAt: Date | null
  expiresAt: Date | null
  paymentReference: string | null
  notes: string | null
  updatedAt: Date | null
}

export function emptyUserSubscription(): StoredUserSubscription {
  return {
    plan: null,
    billingCycle: null,
    status: null,
    amountInr: null,
    purchasedAt: null,
    expiresAt: null,
    paymentReference: null,
    notes: null,
    updatedAt: null,
  }
}

const VALID_PLAN_SET = new Set<string>(SUBSCRIPTION_PLAN_IDS)
const VALID_CYCLE_SET = new Set<string>(SUBSCRIPTION_BILLING_CYCLES)
const VALID_STATUS_SET = new Set<string>(SUBSCRIPTION_STATUSES)

/** Normalizes a stored plan slug; returns null when unassigned or unrecognized. */
export function normalizeSubscriptionPlan(
  value: string | null | undefined,
): SubscriptionPlanId | null {
  const normalized = value?.trim().toLowerCase()
  if (!normalized || !VALID_PLAN_SET.has(normalized)) {
    return null
  }
  return normalized as SubscriptionPlanId
}

export function normalizeBillingCycle(
  value: string | null | undefined,
): SubscriptionBillingCycle | null {
  const normalized = value?.trim().toLowerCase()
  if (!normalized || !VALID_CYCLE_SET.has(normalized)) {
    return null
  }
  return normalized as SubscriptionBillingCycle
}

export function normalizeSubscriptionStatus(
  value: string | null | undefined,
): SubscriptionStatus | null {
  const normalized = value?.trim().toLowerCase()
  if (!normalized || !VALID_STATUS_SET.has(normalized)) {
    return null
  }
  return normalized as SubscriptionStatus
}

/** Default billed invoice amount (pre-GST) for a plan and billing cycle. */
export function getDefaultPlanAmountInr(
  plan: SubscriptionPlanId,
  cycle: SubscriptionBillingCycle,
): number {
  if (plan === 'free') return 0
  const rates = PLAN_MONTHLY_RATE_INR[plan]
  return cycle === 'yearly' ? rates.yearly * 12 : rates.monthly
}

/** Computes renewal/expiry date from a purchase timestamp (+1 year or +1 month). */
export function computeSubscriptionExpiry(
  purchasedAt: Date,
  cycle: SubscriptionBillingCycle | null,
): Date | null {
  if (!cycle) return null
  const next = new Date(purchasedAt.getTime())
  if (cycle === 'yearly') {
    next.setUTCFullYear(next.getUTCFullYear() + 1)
  } else {
    next.setUTCMonth(next.getUTCMonth() + 1)
  }
  return next
}

/** Registered users default to the Free plan when no paid tier is assigned. */
export function resolveSignedInUserPlan(
  storedPlan: string | null | undefined,
): SubscriptionPlanId {
  return normalizeSubscriptionPlan(storedPlan) ?? 'free'
}

/** Tool access unlocks for any signed-in registered user or explicit plan. */
export function hasToolAccessForPlan(
  plan: string | null | undefined,
): boolean {
  return normalizeSubscriptionPlan(plan) !== null
}
