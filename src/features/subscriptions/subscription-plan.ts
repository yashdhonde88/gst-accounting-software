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

const VALID_PLAN_SET = new Set<string>(SUBSCRIPTION_PLAN_IDS)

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

/** Tool access unlocks only when a user holds an active subscription plan. */
export function hasToolAccessForPlan(
  plan: string | null | undefined,
): boolean {
  return normalizeSubscriptionPlan(plan) !== null
}
