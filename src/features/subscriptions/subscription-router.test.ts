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

  it('records pending paid plan requests and immediate free plan switches from /pricing', async () => {
    const store = new InMemorySubscriptionStore()

    const anonCaller = setupCaller(null, store)
    await expect(anonCaller.subscriptions.mySubscription()).resolves.toBeNull()
    await expect(
      anonCaller.subscriptions.requestPlan({
        plan: 'standard',
        billingCycle: 'yearly',
      }),
    ).rejects.toThrow()

    const userCaller = setupCaller('user-buyer', store)
    await expect(userCaller.subscriptions.mySubscription()).resolves.toMatchObject({
      plan: 'free',
      planLabel: 'Free',
      hasExplicitPlan: false,
    })

    const requested = await userCaller.subscriptions.requestPlan({
      plan: 'standard',
      billingCycle: 'yearly',
      paymentReference: 'UTR-555',
      notes: 'Annual billing request',
    })
    expect(requested.plan).toBe('standard')
    expect(requested.status).toBe('pending')
    expect(requested.billingCycle).toBe('yearly')
    expect(requested.amountInr).toBe(8988)
    expect(requested.paymentReference).toBe('UTR-555')
    expect(requested.purchasedAt).toBeInstanceOf(Date)
    expect(requested.expiresAt).toBeInstanceOf(Date)

    await expect(userCaller.subscriptions.mySubscription()).resolves.toMatchObject({
      plan: 'standard',
      planLabel: 'Standard',
      hasExplicitPlan: true,
      status: 'pending',
      billingCycle: 'yearly',
      amountInr: 8988,
      paymentReference: 'UTR-555',
    })

    const freeSwitch = await userCaller.subscriptions.requestPlan({
      plan: 'free',
      billingCycle: 'monthly',
    })
    expect(freeSwitch.plan).toBe('free')
    expect(freeSwitch.status).toBe('active')
    expect(freeSwitch.amountInr).toBe(0)
    expect(freeSwitch.expiresAt).toBeNull()
  })
})
