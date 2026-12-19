import {
  SUBSCRIPTION_PLAN_LABELS,
  hasToolAccessForPlan,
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

      const plan = await store.getUserPlan(ctx.session.user.id)
      return {
        signedIn: true,
        hasToolAccess: hasToolAccessForPlan(plan),
        plan,
        planLabel: plan ? SUBSCRIPTION_PLAN_LABELS[plan] : null,
      }
    }),
  })
}
