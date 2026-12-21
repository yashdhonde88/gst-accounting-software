import { z } from 'zod'

import {
  SUBSCRIPTION_BILLING_CYCLES,
  SUBSCRIPTION_PLAN_IDS,
  SUBSCRIPTION_PLAN_LABELS,
  computeSubscriptionExpiry,
  getDefaultPlanAmountInr,
  resolveSignedInUserPlan,
} from '#/features/subscriptions/subscription-plan.ts'
import {
  createTRPCRouter,
  protectedProcedure,
  publicProcedure,
} from '#/integrations/trpc/init.ts'

import type { SubscriptionStore } from '#/features/subscriptions/subscription-store.ts'

export function createSubscriptionsRouter(store: SubscriptionStore) {
  return createTRPCRouter({
    toolAccess: publicProcedure.query(async ({ ctx }) => {
      if (!ctx.session?.user) {
        return {
          signedIn: false,
          hasToolAccess: false,
          plan: null,
          planLabel: null,
        }
      }

      const storedPlan = await store.getUserPlan(ctx.session.user.id)
      const effectivePlan = resolveSignedInUserPlan(storedPlan)
      return {
        signedIn: true,
        hasToolAccess: true,
        plan: effectivePlan,
        planLabel: SUBSCRIPTION_PLAN_LABELS[effectivePlan],
      }
    }),
    mySubscription: publicProcedure.query(async ({ ctx }) => {
      if (!ctx.session?.user) {
        return null
      }
      const record = await store.getUserSubscription(ctx.session.user.id)
      const effectivePlan = resolveSignedInUserPlan(record?.plan)
      return {
        plan: effectivePlan,
        planLabel: SUBSCRIPTION_PLAN_LABELS[effectivePlan],
        hasExplicitPlan: Boolean(record?.plan),
        billingCycle: record?.billingCycle ?? null,
        status: record?.status ?? (record?.plan ? 'active' : null),
        amountInr: record?.amountInr ?? null,
        purchasedAt: record?.purchasedAt ?? null,
        expiresAt: record?.expiresAt ?? null,
        paymentReference: record?.paymentReference ?? null,
      }
    }),
    requestPlan: protectedProcedure
      .input(
        z.object({
          plan: z.enum(SUBSCRIPTION_PLAN_IDS),
          billingCycle: z.enum(SUBSCRIPTION_BILLING_CYCLES),
          paymentReference: z.string().trim().max(120).optional(),
          notes: z.string().trim().max(500).optional(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const now = new Date()
        const isFree = input.plan === 'free'
        return store.upsertUserSubscription(ctx.userId, {
          plan: input.plan,
          billingCycle: input.billingCycle,
          status: isFree ? 'active' : 'pending',
          amountInr: getDefaultPlanAmountInr(input.plan, input.billingCycle),
          purchasedAt: now,
          expiresAt: isFree
            ? null
            : computeSubscriptionExpiry(now, input.billingCycle),
          paymentReference: input.paymentReference?.trim() || null,
          notes: input.notes?.trim() || null,
          updatedAt: now,
        })
      }),
  })
}
