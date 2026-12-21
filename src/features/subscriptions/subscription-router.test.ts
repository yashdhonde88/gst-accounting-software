import { describe, expect, it } from 'vitest'

import { createSubscriptionsRouter } from '#/features/subscriptions/subscription-router.ts'
import { InMemorySubscriptionStore } from '#/features/subscriptions/subscription-store.ts'
import { createTRPCRouter } from '#/integrations/trpc/init.ts'

describe('subscriptions tRPC router', () => {
  function setupCaller(userId: string | null, store: InMemorySubscriptionStore) {
    const router = createTRPCRouter({
      subscriptions: createSubscriptionsRouter(store),
    })

    return router.createCaller({
      session: userId
        ? {
            user: {
              id: userId,
              email: `${userId}@brhbooks.in`,
              name: userId,
            },
            session: { id: `sess-${userId}`, userId },
          }
        : null,
      request: new Request('https://brhbooks.test/api/trpc'),
    })
  }

  it('locks GST tools for signed-out visitors and unlocks Free plan upon signup/sign-in', async () => {
    const store = new InMemorySubscriptionStore()

    const anonCaller = setupCaller(null, store)
    await expect(anonCaller.subscriptions.toolAccess()).resolves.toEqual({
      signedIn: false,
      hasToolAccess: false,
      plan: null,
      planLabel: null,
    })

    const newlyRegisteredCaller = setupCaller('user-new-signup', store)
    await expect(
      newlyRegisteredCaller.subscriptions.toolAccess(),
    ).resolves.toEqual({
      signedIn: true,
      hasToolAccess: true,
      plan: 'free',
      planLabel: 'Free',
    })
  })

  it('keeps explicit paid tier label when assigned to the user', async () => {
    const store = new InMemorySubscriptionStore()
    store.setPlan('user-pro', 'professional')

    const subscribedCaller = setupCaller('user-pro', store)
    await expect(subscribedCaller.subscriptions.toolAccess()).resolves.toEqual({
      signedIn: true,
      hasToolAccess: true,
      plan: 'professional',
      planLabel: 'Professional',
    })
  })
})
