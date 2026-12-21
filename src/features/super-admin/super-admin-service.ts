import {
  isSuperAdminEmail,
  parseSuperAdminEmails,
} from '#/features/super-admin/super-admin-auth.ts'
import {
  computeSubscriptionExpiry,
  getDefaultPlanAmountInr,
  normalizeBillingCycle,
  normalizeSubscriptionPlan,
  normalizeSubscriptionStatus,
} from '#/features/subscriptions/subscription-plan.ts'
import { DomainError } from '#/lib/domain-error.ts'

import type {
  StoredUserSubscription,
  SubscriptionBillingCycle,
  SubscriptionPlanId,
  SubscriptionStatus,
} from '#/features/subscriptions/subscription-plan.ts'
import type {
  StoredUserRecord,
  SuperAdminStore,
} from '#/features/super-admin/super-admin-store.ts'

export class UserNotFoundError extends DomainError {
  constructor(userId: string) {
    super(`User not found: ${userId}`)
    this.name = 'UserNotFoundError'
  }
}

export class SessionNotFoundError extends DomainError {
  constructor(sessionId: string) {
    super(`Session not found: ${sessionId}`)
    this.name = 'SessionNotFoundError'
  }
}

export class DuplicateUserEmailError extends DomainError {
  constructor(email: string) {
    super(`An account with email ${email} already exists`)
    this.name = 'DuplicateUserEmailError'
  }
}

export class SuperAdminActionError extends DomainError {
  constructor(message: string) {
    super(message)
    this.name = 'SuperAdminActionError'
  }
}

export type SuperAdminCompanyMembershipView = {
  companyId: string
  tradeName: string
  legalName: string
  role: string
}

export type SuperAdminUserView = StoredUserRecord & {
  hasPasswordAccount: boolean
  providers: Array<string>
  activeSessionCount: number
  lastSessionAt: Date | null
  isSuperAdmin: boolean
  companies: Array<SuperAdminCompanyMembershipView>
}

export type SuperAdminSessionView = {
  id: string
  userId: string
  userName: string
  userEmail: string
  ipAddress: string | null
  userAgent: string | null
  createdAt: Date
  updatedAt: Date
  expiresAt: Date
}

export type SuperAdminSubscriptionView = StoredUserSubscription & {
  userId: string
  userName: string
  userEmail: string
  isSuperAdmin: boolean
}

export type SuperAdminDashboardData = {
  stats: {
    totalUsers: number
    verifiedUsers: number
    activeSessions: number
    totalCompanies: number
    subscribedUsers: number
    paidPlans: number
    pendingPurchases: number
    recordedRevenueInr: number
  }
  users: Array<SuperAdminUserView>
  activeSessions: Array<SuperAdminSessionView>
  subscriptions: Array<SuperAdminSubscriptionView>
}

type PasswordHasher = {
  hashPassword: (password: string) => Promise<string>
}

function normalizeEmail(email: string) {
  return email.trim().toLowerCase()
}

export async function getSuperAdminDashboard(
  store: SuperAdminStore,
  options: {
    now?: Date
    superAdminEmails?: Set<string>
  } = {},
): Promise<SuperAdminDashboardData> {
  const now = options.now ?? new Date()
  const allowlist = options.superAdminEmails ?? parseSuperAdminEmails()
  const snapshot = await store.getSnapshot()

  const userById = new Map(snapshot.users.map((u) => [u.id, u]))
  const companyById = new Map(snapshot.companies.map((c) => [c.id, c]))

  const providersByUser = new Map<string, Set<string>>()
  for (const account of snapshot.accounts) {
    const existing = providersByUser.get(account.userId) ?? new Set<string>()
    existing.add(account.providerId)
    providersByUser.set(account.userId, existing)
  }

  const activeSessionCounts = new Map<string, number>()
  const lastSessionByUser = new Map<string, Date>()
  const activeSessions: Array<SuperAdminSessionView> = []

  for (const sess of snapshot.sessions) {
    const prevLast = lastSessionByUser.get(sess.userId)
    if (!prevLast || sess.updatedAt.getTime() > prevLast.getTime()) {
      lastSessionByUser.set(sess.userId, sess.updatedAt)
    }

    if (sess.expiresAt.getTime() > now.getTime()) {
      activeSessionCounts.set(
        sess.userId,
        (activeSessionCounts.get(sess.userId) ?? 0) + 1,
      )
      const owner = userById.get(sess.userId)
      if (owner) {
        activeSessions.push({
          ...sess,
          userName: owner.name,
          userEmail: owner.email,
        })
      }
    }
  }

  const companiesByUser = new Map<
    string,
    Array<SuperAdminCompanyMembershipView>
  >()
  for (const membership of snapshot.memberships) {
    const company = companyById.get(membership.companyId)
    if (!company) continue
    const list = companiesByUser.get(membership.userId) ?? []
    list.push({
      companyId: company.id,
      tradeName: company.tradeName,
      legalName: company.legalName,
      role: membership.role,
    })
    companiesByUser.set(membership.userId, list)
  }

  const users: Array<SuperAdminUserView> = snapshot.users.map((entry) => {
    const providers = [...(providersByUser.get(entry.id) ?? [])]
    return {
      ...entry,
      hasPasswordAccount: providers.includes('credential'),
      providers,
      activeSessionCount: activeSessionCounts.get(entry.id) ?? 0,
      lastSessionAt: lastSessionByUser.get(entry.id) ?? null,
      isSuperAdmin: isSuperAdminEmail(entry.email, allowlist),
      companies: companiesByUser.get(entry.id) ?? [],
    }
  })

  const subscriptions: Array<SuperAdminSubscriptionView> = users
    .filter(
      (entry) =>
        entry.subscription.plan !== null ||
        entry.subscription.purchasedAt !== null,
    )
    .map((entry) => ({
      ...entry.subscription,
      userId: entry.id,
      userName: entry.name,
      userEmail: entry.email,
      isSuperAdmin: entry.isSuperAdmin,
    }))
    .sort((a, b) => {
      const timeA = (a.purchasedAt ?? a.updatedAt ?? new Date(0)).getTime()
      const timeB = (b.purchasedAt ?? b.updatedAt ?? new Date(0)).getTime()
      return timeB - timeA
    })

  const paidSubscriptions = subscriptions.filter(
    (entry) =>
      entry.plan !== null &&
      entry.plan !== 'free' &&
      entry.status !== 'cancelled' &&
      entry.status !== 'expired',
  )
  const activePaidSubscriptions = paidSubscriptions.filter(
    (entry) => (entry.status ?? 'active') === 'active',
  )

  return {
    stats: {
      totalUsers: users.length,
      verifiedUsers: users.filter((u) => u.emailVerified).length,
      activeSessions: activeSessions.length,
      totalCompanies: snapshot.companies.length,
      subscribedUsers: users.filter((u) => u.subscriptionPlan !== null).length,
      paidPlans: paidSubscriptions.length,
      pendingPurchases: subscriptions.filter(
        (entry) => entry.status === 'pending',
      ).length,
      recordedRevenueInr: activePaidSubscriptions.reduce(
        (sum, entry) => sum + (entry.amountInr ?? 0),
        0,
      ),
    },
    users,
    activeSessions,
    subscriptions,
  }
}

export async function createSuperAdminUser(
  store: SuperAdminStore,
  input: {
    name: string
    email: string
    password: string
    emailVerified: boolean
    subscriptionPlan?: SubscriptionPlanId | null
  },
  deps: PasswordHasher,
) {
  const name = input.name.trim()
  const email = normalizeEmail(input.email)
  if (!name) {
    throw new SuperAdminActionError('Name is required.')
  }

  const existing = await store.findUserByEmail(email)
  if (existing) {
    throw new DuplicateUserEmailError(email)
  }

  const passwordHash = await deps.hashPassword(input.password)
  return store.createUserWithPassword({
    id: crypto.randomUUID(),
    accountRowId: crypto.randomUUID(),
    name,
    email,
    emailVerified: input.emailVerified,
    subscriptionPlan: normalizeSubscriptionPlan(input.subscriptionPlan),
    passwordHash,
    now: new Date(),
  })
}

export async function updateSuperAdminUser(
  store: SuperAdminStore,
  input: {
    userId: string
    name: string
    email: string
    emailVerified: boolean
    subscriptionPlan?: SubscriptionPlanId | null
  },
) {
  const name = input.name.trim()
  const email = normalizeEmail(input.email)
  if (!name) {
    throw new SuperAdminActionError('Name is required.')
  }

  const target = await store.findUserById(input.userId)
  if (!target) {
    throw new UserNotFoundError(input.userId)
  }

  const conflicting = await store.findUserByEmail(email)
  if (conflicting && conflicting.id !== input.userId) {
    throw new DuplicateUserEmailError(email)
  }

  const nextPlan =
    input.subscriptionPlan !== undefined
      ? normalizeSubscriptionPlan(input.subscriptionPlan)
      : target.subscriptionPlan

  const updated = await store.updateUser({
    userId: input.userId,
    name,
    email,
    emailVerified: input.emailVerified,
    subscriptionPlan: nextPlan,
    updatedAt: new Date(),
  })
  if (!updated) {
    throw new UserNotFoundError(input.userId)
  }
  return updated
}

export async function updateSuperAdminUserSubscription(
  store: SuperAdminStore,
  input: {
    userId: string
    plan: SubscriptionPlanId | null
    billingCycle?: SubscriptionBillingCycle | null
    status?: SubscriptionStatus | null
    amountInr?: number | null
    purchasedAt?: Date | null
    expiresAt?: Date | null
    paymentReference?: string | null
    notes?: string | null
  },
) {
  const target = await store.findUserById(input.userId)
  if (!target) {
    throw new UserNotFoundError(input.userId)
  }

  const now = new Date()
  const plan = normalizeSubscriptionPlan(input.plan)
  if (!plan) {
    const cleared = await store.upsertUserSubscription(input.userId, {
      plan: null,
      billingCycle: null,
      status: null,
      amountInr: null,
      purchasedAt: null,
      expiresAt: null,
      paymentReference: null,
      notes: null,
      updatedAt: now,
    })
    if (!cleared) {
      throw new UserNotFoundError(input.userId)
    }
    return cleared
  }

  const cycle =
    normalizeBillingCycle(input.billingCycle) ??
    target.subscription.billingCycle ??
    'yearly'
  const status = normalizeSubscriptionStatus(input.status) ?? 'active'
  const purchasedAt =
    input.purchasedAt !== undefined
      ? input.purchasedAt
      : (target.subscription.purchasedAt ?? now)
  const expiresAt =
    input.expiresAt !== undefined
      ? input.expiresAt
      : plan === 'free'
        ? null
        : purchasedAt
          ? computeSubscriptionExpiry(purchasedAt, cycle)
          : null
  const amountInr =
    input.amountInr !== undefined
      ? input.amountInr
      : getDefaultPlanAmountInr(plan, cycle)

  if (amountInr !== null && amountInr < 0) {
    throw new SuperAdminActionError('Subscription amount cannot be negative.')
  }

  const saved = await store.upsertUserSubscription(input.userId, {
    plan,
    billingCycle: cycle,
    status,
    amountInr,
    purchasedAt,
    expiresAt,
    paymentReference: input.paymentReference?.trim() || null,
    notes: input.notes?.trim() || null,
    updatedAt: now,
  })
  if (!saved) {
    throw new UserNotFoundError(input.userId)
  }
  return saved
}

export async function resetSuperAdminUserPassword(
  store: SuperAdminStore,
  input: {
    userId: string
    newPassword: string
  },
  deps: PasswordHasher,
) {
  const target = await store.findUserById(input.userId)
  if (!target) {
    throw new UserNotFoundError(input.userId)
  }

  const passwordHash = await deps.hashPassword(input.newPassword)
  await store.upsertCredentialPassword({
    userId: input.userId,
    accountRowId: crypto.randomUUID(),
    passwordHash,
    now: new Date(),
  })
}

export async function revokeSuperAdminSession(
  store: SuperAdminStore,
  input: {
    sessionId: string
    currentSessionId: string
  },
) {
  if (input.sessionId === input.currentSessionId) {
    throw new SuperAdminActionError(
      'Cannot revoke your current session from here. Use Sign out instead.',
    )
  }
  const removed = await store.deleteSessionById(input.sessionId)
  if (!removed) {
    throw new SessionNotFoundError(input.sessionId)
  }
}

export async function revokeAllUserSessions(
  store: SuperAdminStore,
  input: {
    userId: string
    actorUserId: string
  },
) {
  if (input.userId === input.actorUserId) {
    throw new SuperAdminActionError(
      'Cannot force-logout your own active super admin account.',
    )
  }
  const target = await store.findUserById(input.userId)
  if (!target) {
    throw new UserNotFoundError(input.userId)
  }
  const count = await store.deleteSessionsByUserId(input.userId)
  return { revokedCount: count }
}

export async function deleteSuperAdminUser(
  store: SuperAdminStore,
  input: {
    userId: string
    actorUserId: string
    superAdminEmails?: Set<string>
  },
) {
  if (input.userId === input.actorUserId) {
    throw new SuperAdminActionError(
      'You cannot delete your own signed-in super admin account.',
    )
  }

  const target = await store.findUserById(input.userId)
  if (!target) {
    throw new UserNotFoundError(input.userId)
  }

  const allowlist = input.superAdminEmails ?? parseSuperAdminEmails()
  if (isSuperAdminEmail(target.email, allowlist)) {
    throw new SuperAdminActionError(
      'Cannot delete a configured super admin account. Remove it from SUPER_ADMIN_EMAILS first.',
    )
  }

  const deleted = await store.deleteUserAndMemberships(input.userId)
  if (!deleted) {
    throw new UserNotFoundError(input.userId)
  }
}
