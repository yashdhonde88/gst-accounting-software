import { vi } from 'vitest'

/** Test stand-in for `#/integrations/trpc/react.ts` on marketing pages. */
const procedure = {
  mutationOptions: () => ({ mutationFn: vi.fn(async () => ({ ok: true })) }),
}

export const mockRequestPlan = vi.fn(async (input: unknown) => ({
  plan: (input as { plan: string }).plan,
  billingCycle: (input as { billingCycle: string }).billingCycle,
  status:
    (input as { plan: string }).plan === 'free' ? 'active' : 'pending',
  amountInr: 8988,
  purchasedAt: new Date('2026-06-01T10:00:00Z'),
  expiresAt: new Date('2027-06-01T10:00:00Z'),
  paymentReference:
    (input as { paymentReference?: string }).paymentReference ?? null,
  notes: (input as { notes?: string }).notes ?? null,
  updatedAt: new Date('2026-06-01T10:00:00Z'),
}))

export const mockMySubscription = vi.fn<
  () => Promise<Record<string, unknown> | null>
>(async () => null)

export const useTRPC = () => ({
  marketing: {
    subscribe: procedure,
    sendFeedback: procedure,
    sendContact: procedure,
  },
  subscriptions: {
    toolAccess: {
      queryOptions: () => ({
        queryKey: ['subscriptions', 'toolAccess'],
        queryFn: async () => ({
          signedIn: false,
          hasToolAccess: false,
          plan: null,
          planLabel: null,
        }),
      }),
    },
    mySubscription: {
      queryOptions: () => ({
        queryKey: ['subscriptions', 'mySubscription'],
        queryFn: () => mockMySubscription(),
      }),
    },
    requestPlan: {
      mutationOptions: () => ({
        mutationFn: (input: unknown) => mockRequestPlan(input),
      }),
    },
  },
})
