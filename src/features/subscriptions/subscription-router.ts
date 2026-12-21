import {
  SUBSCRIPTION_PLAN_LABELS,
  resolveSignedInUserPlan,
} from '#/features/subscriptions/subscription-plan.ts'
import { createTRPCRouter, publicProcedure } from '#/integrations/trpc/init.ts'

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
  })
}
