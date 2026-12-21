import { describe, expect, it, vi } from 'vitest'

import { InMemorySuperAdminStore } from '#/features/super-admin/super-admin-store.ts'
import {
  createSuperAdminUser,
  deleteSuperAdminUser,
  getSuperAdminDashboard,
  resetSuperAdminUserPassword,
  revokeAllUserSessions,
  revokeSuperAdminSession,
  updateSuperAdminUser,
  updateSuperAdminUserSubscription,
} from '#/features/super-admin/super-admin-service.ts'

function createSeededStore(now = new Date('2026-12-18T12:00:00Z')) {
  const store = new InMemorySuperAdminStore()

  store.seed({
    users: [
      {
        id: 'user-admin',
        name: 'Owner Admin',
        email: 'admin@brhbooks.in',
        emailVerified: true,
        image: null,
        createdAt: new Date('2026-12-01T10:00:00Z'),
        updatedAt: new Date('2026-12-01T10:00:00Z'),
      },
      {
        id: 'user-1',
        name: 'Asha Traders',
        email: 'asha@example.com',
        emailVerified: true,
        image: null,
        createdAt: new Date('2026-12-10T10:00:00Z'),
        updatedAt: new Date('2026-12-10T10:00:00Z'),
      },
      {
        id: 'user-2',
        name: 'Rohan Staff',
        email: 'rohan@example.com',
        emailVerified: false,
        image: null,
        createdAt: new Date('2026-12-15T10:00:00Z'),
        updatedAt: new Date('2026-12-15T10:00:00Z'),
      },
    ],
    accounts: [
      {
        id: 'acc-admin',
        accountId: 'user-admin',
        providerId: 'credential',
        userId: 'user-admin',
        password: 'hashed:secret-password',
      },
      {
        id: 'acc-1',
        accountId: 'user-1',
        providerId: 'credential',
        userId: 'user-1',
        password: 'hashed:asha-password',
      },
      {
        id: 'acc-2',
        accountId: 'google-123',
        providerId: 'google',
        userId: 'user-2',
        password: null,
      },
    ],
    sessions: [
      {
        id: 'sess-admin',
        userId: 'user-admin',
        token: 'secret-token-admin',
        ipAddress: '127.0.0.1',
        userAgent: 'Chrome/130',
        createdAt: new Date('2026-12-18T11:30:00Z'),
        updatedAt: new Date('2026-12-18T11:30:00Z'),
        expiresAt: new Date(now.getTime() + 60 * 60 * 1000),
      },
      {
        id: 'sess-1-active',
        userId: 'user-1',
        token: 'secret-token-1',
        ipAddress: '103.21.10.5',
        userAgent: 'Mozilla/5.0 Chrome',
        createdAt: new Date('2026-12-18T11:00:00Z'),
        updatedAt: new Date('2026-12-18T11:45:00Z'),
        expiresAt: new Date(now.getTime() + 60 * 60 * 1000),
      },
      {
        id: 'sess-1-expired',
        userId: 'user-1',
        token: 'expired-token-1',
        ipAddress: '103.21.10.5',
        userAgent: 'Mozilla/5.0 Old',
        createdAt: new Date('2026-12-01T10:00:00Z'),
        updatedAt: new Date('2026-12-01T10:00:00Z'),
        expiresAt: new Date(now.getTime() - 60 * 1000),
      },
    ],
    companies: [
      {
        id: 'comp-1',
        tradeName: 'Asha Electronics',
        legalName: 'Asha Electronics Pvt Ltd',
      },
    ],
    memberships: [
      {
        companyId: 'comp-1',
        userId: 'user-1',
        role: 'owner',
      },
      {
        companyId: 'comp-1',
        userId: 'user-2',
        role: 'billing',
      },
    ],
  })

  return { store, now }
}

describe('super-admin service', () => {
  it('builds dashboard summary, active sessions, and company memberships without leaking secrets', async () => {
    const { store, now } = createSeededStore()
    const allowlist = new Set(['admin@brhbooks.in'])

    const dashboard = await getSuperAdminDashboard(store, {
      now,
      superAdminEmails: allowlist,
    })

    expect(dashboard.stats).toEqual({
      totalUsers: 3,
      verifiedUsers: 2,
      activeSessions: 2,
      totalCompanies: 1,
      subscribedUsers: 0,
      paidPlans: 0,
      pendingPurchases: 0,
      recordedRevenueInr: 0,
    })

    const asha = dashboard.users.find((u) => u.id === 'user-1')
    expect(asha).toMatchObject({
      name: 'Asha Traders',
      email: 'asha@example.com',
      activeSessionCount: 1,
      hasPasswordAccount: true,
      providers: ['credential'],
      isSuperAdmin: false,
      companies: [
        {
          companyId: 'comp-1',
          tradeName: 'Asha Electronics',
          role: 'owner',
        },
      ],
    })
    expect(JSON.stringify(dashboard)).not.toContain('secret-token')
    expect(JSON.stringify(dashboard)).not.toContain('asha-password')

    expect(dashboard.activeSessions.map((s) => s.id)).toEqual([
      'sess-1-active',
      'sess-admin',
    ])
  })

  it('creates a new user with hashed password and rejects duplicate email', async () => {
    const { store } = createSeededStore()
    const hash = vi.fn(async (password: string) => `scrypt:${password}`)

    const created = await createSuperAdminUser(
      store,
      {
        name: '  New Accountant  ',
        email: '  CA@Example.com ',
        password: 'password123',
        emailVerified: true,
      },
      { hashPassword: hash },
    )

    expect(created.email).toBe('ca@example.com')
    expect(created.name).toBe('New Accountant')
    expect(created.emailVerified).toBe(true)
    expect(hash).toHaveBeenCalledWith('password123')

    await expect(
      createSuperAdminUser(
        store,
        {
          name: 'Dup',
          email: 'ca@example.com',
          password: 'password123',
          emailVerified: false,
        },
        { hashPassword: hash },
      ),
    ).rejects.toThrow(/already exists/i)
  })

  it('updates user profile and verification state and rejects email collisions', async () => {
    const { store } = createSeededStore()

    const updated = await updateSuperAdminUser(store, {
      userId: 'user-2',
      name: 'Rohan Updated',
      email: 'rohan.new@example.com',
      emailVerified: true,
      subscriptionPlan: 'professional',
    })

    expect(updated).toMatchObject({
      id: 'user-2',
      name: 'Rohan Updated',
      email: 'rohan.new@example.com',
      emailVerified: true,
      subscriptionPlan: 'professional',
    })

    await expect(
      updateSuperAdminUser(store, {
        userId: 'user-2',
        name: 'Rohan',
        email: 'asha@example.com',
        emailVerified: true,
      }),
    ).rejects.toThrow(/already exists/i)

    await expect(
      updateSuperAdminUser(store, {
        userId: 'missing-user',
        name: 'Nobody',
        email: 'nobody@example.com',
        emailVerified: false,
      }),
    ).rejects.toThrow(/not found/i)
  })

  it('resets password for credential users and adds credential account for OAuth-only users', async () => {
    const { store } = createSeededStore()
    const hash = vi.fn(async (password: string) => `scrypt:${password}`)

    await resetSuperAdminUserPassword(
      store,
      { userId: 'user-1', newPassword: 'newpassword123' },
      { hashPassword: hash },
    )
    await resetSuperAdminUserPassword(
      store,
      { userId: 'user-2', newPassword: 'oauthuserpass1' },
      { hashPassword: hash },
    )

    const dashboard = await getSuperAdminDashboard(store, {
      now: new Date('2026-12-18T12:00:00Z'),
      superAdminEmails: new Set(['admin@brhbooks.in']),
    })
    const user2 = dashboard.users.find((u) => u.id === 'user-2')
    expect(user2?.hasPasswordAccount).toBe(true)
    expect(user2?.providers).toContain('credential')
  })

  it('revokes individual or user-wide sessions while guarding current session', async () => {
    const { store, now } = createSeededStore()

    await expect(
      revokeSuperAdminSession(store, {
        sessionId: 'sess-admin',
        currentSessionId: 'sess-admin',
      }),
    ).rejects.toThrow(/current session/i)

    await revokeSuperAdminSession(store, {
      sessionId: 'sess-1-active',
      currentSessionId: 'sess-admin',
    })

    const afterSingle = await getSuperAdminDashboard(store, {
      now,
      superAdminEmails: new Set(['admin@brhbooks.in']),
    })
    expect(afterSingle.activeSessions.map((s) => s.id)).toEqual(['sess-admin'])

    await expect(
      revokeAllUserSessions(store, {
        userId: 'user-admin',
        actorUserId: 'user-admin',
      }),
    ).rejects.toThrow(/own active/i)
  })

  it('deletes user, memberships, and sessions while blocking self-delete and super-admin delete', async () => {
    const { store, now } = createSeededStore()
    const allowlist = new Set(['admin@brhbooks.in', 'rohan@example.com'])

    await expect(
      deleteSuperAdminUser(store, {
        userId: 'user-admin',
        actorUserId: 'user-admin',
        superAdminEmails: allowlist,
      }),
    ).rejects.toThrow(/own/i)

    await expect(
      deleteSuperAdminUser(store, {
        userId: 'user-2',
        actorUserId: 'user-admin',
        superAdminEmails: allowlist,
      }),
    ).rejects.toThrow(/super admin/i)

    await deleteSuperAdminUser(store, {
      userId: 'user-1',
      actorUserId: 'user-admin',
      superAdminEmails: allowlist,
    })

    const dashboard = await getSuperAdminDashboard(store, {
      now,
      superAdminEmails: allowlist,
    })
    expect(dashboard.users.map((u) => u.id)).toEqual(['user-2', 'user-admin'])
    expect(dashboard.activeSessions.map((s) => s.id)).toEqual(['sess-admin'])
  })

  it('tracks subscription purchase details and updates paid, pending, and revenue stats', async () => {
    const { store, now } = createSeededStore()
    const purchasedAt = new Date('2026-06-01T10:00:00Z')
    const expiresAt = new Date('2027-06-01T10:00:00Z')

    await updateSuperAdminUserSubscription(store, {
      userId: 'user-1',
      plan: 'professional',
      billingCycle: 'yearly',
      status: 'pending',
      amountInr: 17988,
      purchasedAt,
      expiresAt,
      paymentReference: 'UTR100200',
      notes: 'Annual billing requested',
    })

    const pendingDashboard = await getSuperAdminDashboard(store, {
      now,
      superAdminEmails: new Set(['admin@brhbooks.in']),
    })
    expect(pendingDashboard.stats.paidPlans).toBe(1)
    expect(pendingDashboard.stats.pendingPurchases).toBe(1)
    expect(pendingDashboard.stats.recordedRevenueInr).toBe(0)
    expect(pendingDashboard.subscriptions[0]).toMatchObject({
      userId: 'user-1',
      plan: 'professional',
      status: 'pending',
      paymentReference: 'UTR100200',
      notes: 'Annual billing requested',
    })

    await updateSuperAdminUserSubscription(store, {
      userId: 'user-1',
      plan: 'professional',
      billingCycle: 'yearly',
      status: 'active',
      amountInr: 17988,
      purchasedAt,
      expiresAt,
      paymentReference: 'UTR100200',
      notes: 'Payment verified',
    })

    const activeDashboard = await getSuperAdminDashboard(store, {
      now,
      superAdminEmails: new Set(['admin@brhbooks.in']),
    })
    expect(activeDashboard.stats.paidPlans).toBe(1)
    expect(activeDashboard.stats.pendingPurchases).toBe(0)
    expect(activeDashboard.stats.recordedRevenueInr).toBe(17988)
    expect(activeDashboard.subscriptions[0]?.status).toBe('active')
  })
})
