import { afterEach, describe, expect, it, vi } from 'vitest'

import { createSuperAdminRouter } from '#/features/super-admin/super-admin-router.ts'
import { InMemorySuperAdminStore } from '#/features/super-admin/super-admin-store.ts'
import { createTRPCRouter } from '#/integrations/trpc/init.ts'

describe('super-admin tRPC router', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  function setupCaller(session: {
    user: { id: string; email: string; name: string }
    session: { id: string; userId: string }
  } | null) {
    const store = new InMemorySuperAdminStore()
    store.seed({
      users: [
        {
          id: 'u-admin',
          name: 'Admin',
          email: 'admin@brhbooks.in',
          emailVerified: true,
          image: null,
          createdAt: new Date('2026-12-01T00:00:00Z'),
          updatedAt: new Date('2026-12-01T00:00:00Z'),
        },
        {
          id: 'u-user',
          name: 'User',
          email: 'user@brhbooks.in',
          emailVerified: false,
          image: null,
          createdAt: new Date('2026-12-02T00:00:00Z'),
          updatedAt: new Date('2026-12-02T00:00:00Z'),
        },
      ],
    })

    const router = createTRPCRouter({
      superAdmin: createSuperAdminRouter(store, {
        hashPassword: async (p) => `scrypt:${p}`,
      }),
    })

    return router.createCaller({
      session,
      request: new Request('https://brhbooks.test/api/trpc'),
    })
  }

  it('rejects unauthenticated callers and non-super-admin users', async () => {
    vi.stubEnv('SUPER_ADMIN_EMAILS', 'admin@brhbooks.in')

    const anonCaller = setupCaller(null)
    await expect(anonCaller.superAdmin.status()).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    })
    await expect(anonCaller.superAdmin.getDashboard()).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    })

    const regularCaller = setupCaller({
      user: { id: 'u-user', email: 'user@brhbooks.in', name: 'User' },
      session: { id: 's-user', userId: 'u-user' },
    })
    await expect(regularCaller.superAdmin.status()).resolves.toEqual({
      isSuperAdmin: false,
      configured: true,
    })
    await expect(regularCaller.superAdmin.getDashboard()).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
  })

  it('allows allowlisted super admin users to manage accounts', async () => {
    vi.stubEnv('SUPER_ADMIN_EMAILS', 'admin@brhbooks.in')

    const adminCaller = setupCaller({
      user: { id: 'u-admin', email: 'admin@brhbooks.in', name: 'Admin' },
      session: { id: 's-admin', userId: 'u-admin' },
    })

    await expect(adminCaller.superAdmin.status()).resolves.toEqual({
      isSuperAdmin: true,
      configured: true,
    })

    const dashboard = await adminCaller.superAdmin.getDashboard()
    expect(dashboard.users).toHaveLength(2)

    await adminCaller.superAdmin.updateUser({
      userId: 'u-user',
      name: 'User Renamed',
      email: 'user@brhbooks.in',
      emailVerified: true,
      subscriptionPlan: 'standard',
    })
    const updated = (await adminCaller.superAdmin.getDashboard()).users.find(
      (u) => u.id === 'u-user',
    )
    expect(updated?.name).toBe('User Renamed')
    expect(updated?.emailVerified).toBe(true)
    expect(updated?.subscriptionPlan).toBe('standard')

    await adminCaller.superAdmin.updateSubscription({
      userId: 'u-user',
      plan: 'premium',
      billingCycle: 'yearly',
      status: 'active',
      amountInr: 35988,
      paymentReference: 'UTR-888',
      notes: 'NEFT confirmed',
    })

    const subDashboard = await adminCaller.superAdmin.getDashboard()
    expect(subDashboard.stats.paidPlans).toBe(1)
    expect(subDashboard.stats.recordedRevenueInr).toBe(35988)
    expect(subDashboard.subscriptions[0]).toMatchObject({
      userId: 'u-user',
      plan: 'premium',
      billingCycle: 'yearly',
      status: 'active',
      amountInr: 35988,
      paymentReference: 'UTR-888',
      notes: 'NEFT confirmed',
    })
  })

  it('forbids non-super-admin users from calling updateSubscription', async () => {
    vi.stubEnv('SUPER_ADMIN_EMAILS', 'admin@brhbooks.in')

    const userCaller = setupCaller({
      user: { id: 'u-user', email: 'user@brhbooks.in', name: 'User' },
      session: { id: 's-user', userId: 'u-user' },
    })

    await expect(
      userCaller.superAdmin.updateSubscription({
        userId: 'u-user',
        plan: 'standard',
      }),
    ).rejects.toThrow()
  })
})
