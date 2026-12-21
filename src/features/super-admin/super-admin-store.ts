import { and, desc, eq } from 'drizzle-orm'

import { getDb, openPooledDb } from '#/db/client.ts'
import * as schema from '#/db/schema.ts'
import {
  emptyUserSubscription,
  normalizeBillingCycle,
  normalizeSubscriptionPlan,
  normalizeSubscriptionStatus,
} from '#/features/subscriptions/subscription-plan.ts'
import {
  DrizzleSubscriptionStore,
  isMissingSubscriptionSchemaError,
  mapSubscriptionRow,
} from '#/features/subscriptions/subscription-store.ts'

import type { AppDatabase, PooledDatabase } from '#/db/client.ts'
import type {
  StoredUserSubscription,
  SubscriptionBillingCycle,
  SubscriptionPlanId,
  SubscriptionStatus,
} from '#/features/subscriptions/subscription-plan.ts'
import type { UpsertSubscriptionInput } from '#/features/subscriptions/subscription-store.ts'

export type StoredUserRecord = {
  id: string
  name: string
  email: string
  emailVerified: boolean
  image: string | null
  subscriptionPlan: SubscriptionPlanId | null
  subscription: StoredUserSubscription
  createdAt: Date
  updatedAt: Date
}

export type SeedUserRecord = Omit<
  StoredUserRecord,
  'subscriptionPlan' | 'subscription'
> & {
  subscriptionPlan?: SubscriptionPlanId | null
  subscription?: Partial<StoredUserSubscription>
}

export type StoredAccountSummary = {
  userId: string
  providerId: string
}

export type StoredSessionSummary = {
  id: string
  userId: string
  ipAddress: string | null
  userAgent: string | null
  createdAt: Date
  updatedAt: Date
  expiresAt: Date
}

export type StoredCompanySummary = {
  id: string
  tradeName: string
  legalName: string
}

export type StoredMembershipSummary = {
  companyId: string
  userId: string
  role: string
}

export type SuperAdminSnapshot = {
  users: Array<StoredUserRecord>
  accounts: Array<StoredAccountSummary>
  sessions: Array<StoredSessionSummary>
  companies: Array<StoredCompanySummary>
  memberships: Array<StoredMembershipSummary>
}

export interface SuperAdminStore {
  getSnapshot: () => Promise<SuperAdminSnapshot>
  findUserById: (userId: string) => Promise<StoredUserRecord | null>
  findUserByEmail: (email: string) => Promise<StoredUserRecord | null>
  createUserWithPassword: (input: {
    id: string
    accountRowId: string
    name: string
    email: string
    emailVerified: boolean
    subscriptionPlan: SubscriptionPlanId | null
    passwordHash: string
    now: Date
  }) => Promise<StoredUserRecord>
  updateUser: (input: {
    userId: string
    name: string
    email: string
    emailVerified: boolean
    subscriptionPlan: SubscriptionPlanId | null
    updatedAt: Date
  }) => Promise<StoredUserRecord | null>
  upsertUserSubscription: (
    userId: string,
    input: UpsertSubscriptionInput,
  ) => Promise<StoredUserSubscription | null>
  upsertCredentialPassword: (input: {
    userId: string
    accountRowId: string
    passwordHash: string
    now: Date
  }) => Promise<void>
  deleteSessionById: (sessionId: string) => Promise<boolean>
  deleteSessionsByUserId: (userId: string) => Promise<number>
  deleteUserAndMemberships: (userId: string) => Promise<boolean>
}

type InMemoryAccountRow = {
  id: string
  accountId: string
  providerId: string
  userId: string
  password: string | null
}

type InMemorySessionRow = StoredSessionSummary & {
  token: string
}

export class InMemorySuperAdminStore implements SuperAdminStore {
  private readonly users: Array<StoredUserRecord> = []
  private readonly accounts: Array<InMemoryAccountRow> = []
  private readonly sessions: Array<InMemorySessionRow> = []
  private readonly companies: Array<StoredCompanySummary> = []
  private readonly memberships: Array<StoredMembershipSummary> = []

  seed(data: {
    users?: Array<SeedUserRecord>
    accounts?: Array<InMemoryAccountRow>
    sessions?: Array<InMemorySessionRow>
    companies?: Array<StoredCompanySummary>
    memberships?: Array<StoredMembershipSummary>
  }) {
    if (data.users) {
      this.users.push(
        ...data.users.map((entry) => {
          const plan = normalizeSubscriptionPlan(
            entry.subscription?.plan ?? entry.subscriptionPlan,
          )
          const sub: StoredUserSubscription = {
            ...emptyUserSubscription(),
            ...entry.subscription,
            plan,
            billingCycle: normalizeBillingCycle(entry.subscription?.billingCycle),
            status:
              normalizeSubscriptionStatus(entry.subscription?.status) ??
              (plan ? 'active' : null),
          }
          return {
            id: entry.id,
            name: entry.name,
            email: entry.email,
            emailVerified: entry.emailVerified,
            image: entry.image,
            createdAt: entry.createdAt,
            updatedAt: entry.updatedAt,
            subscriptionPlan: plan,
            subscription: sub,
          }
        }),
      )
    }
    if (data.accounts) this.accounts.push(...data.accounts)
    if (data.sessions) this.sessions.push(...data.sessions)
    if (data.companies) this.companies.push(...data.companies)
    if (data.memberships) this.memberships.push(...data.memberships)
  }

  async getSnapshot(): Promise<SuperAdminSnapshot> {
    return {
      users: [...this.users].sort(
        (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
      ),
      accounts: this.accounts.map(({ userId, providerId }) => ({
        userId,
        providerId,
      })),
      sessions: [...this.sessions]
        .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
        .map(({ token: _token, ...summary }) => summary),
      companies: [...this.companies],
      memberships: [...this.memberships],
    }
  }

  async findUserById(userId: string) {
    return this.users.find((entry) => entry.id === userId) ?? null
  }

  async findUserByEmail(email: string) {
    const normalized = email.trim().toLowerCase()
    return (
      this.users.find(
        (entry) => entry.email.trim().toLowerCase() === normalized,
      ) ?? null
    )
  }

  async createUserWithPassword(input: {
    id: string
    accountRowId: string
    name: string
    email: string
    emailVerified: boolean
    subscriptionPlan: SubscriptionPlanId | null
    passwordHash: string
    now: Date
  }) {
    const sub: StoredUserSubscription = input.subscriptionPlan
      ? {
          ...emptyUserSubscription(),
          plan: input.subscriptionPlan,
          status: 'active',
          purchasedAt: input.now,
          updatedAt: input.now,
        }
      : emptyUserSubscription()
    const created: StoredUserRecord = {
      id: input.id,
      name: input.name,
      email: input.email,
      emailVerified: input.emailVerified,
      image: null,
      subscriptionPlan: input.subscriptionPlan,
      subscription: sub,
      createdAt: input.now,
      updatedAt: input.now,
    }
    this.users.push(created)
    this.accounts.push({
      id: input.accountRowId,
      accountId: input.id,
      providerId: 'credential',
      userId: input.id,
      password: input.passwordHash,
    })
    return created
  }

  async updateUser(input: {
    userId: string
    name: string
    email: string
    emailVerified: boolean
    subscriptionPlan: SubscriptionPlanId | null
    updatedAt: Date
  }) {
    const target = this.users.find((entry) => entry.id === input.userId)
    if (!target) return null
    target.name = input.name
    target.email = input.email
    target.emailVerified = input.emailVerified
    if (input.subscriptionPlan === null) {
      target.subscription = emptyUserSubscription()
    } else if (target.subscriptionPlan !== input.subscriptionPlan) {
      target.subscription = {
        ...target.subscription,
        plan: input.subscriptionPlan,
        status: target.subscription.status ?? 'active',
        purchasedAt: target.subscription.purchasedAt ?? input.updatedAt,
        updatedAt: input.updatedAt,
      }
    }
    target.subscriptionPlan = input.subscriptionPlan
    target.updatedAt = input.updatedAt
    return target
  }

  async upsertUserSubscription(
    userId: string,
    input: UpsertSubscriptionInput,
  ): Promise<StoredUserSubscription | null> {
    const target = this.users.find((entry) => entry.id === userId)
    if (!target) return null
    const saved = mapSubscriptionRow(input)
    target.subscription = saved
    target.subscriptionPlan = saved.plan
    target.updatedAt = input.updatedAt
    return saved
  }

  async upsertCredentialPassword(input: {
    userId: string
    accountRowId: string
    passwordHash: string
    now: Date
  }) {
    const existing = this.accounts.find(
      (entry) =>
        entry.userId === input.userId && entry.providerId === 'credential',
    )
    if (existing) {
      existing.password = input.passwordHash
      return
    }
    this.accounts.push({
      id: input.accountRowId,
      accountId: input.userId,
      providerId: 'credential',
      userId: input.userId,
      password: input.passwordHash,
    })
  }

  async deleteSessionById(sessionId: string) {
    const index = this.sessions.findIndex((entry) => entry.id === sessionId)
    if (index < 0) return false
    this.sessions.splice(index, 1)
    return true
  }

  async deleteSessionsByUserId(userId: string) {
    let removed = 0
    for (let i = this.sessions.length - 1; i >= 0; i -= 1) {
      if (this.sessions[i].userId === userId) {
        this.sessions.splice(i, 1)
        removed += 1
      }
    }
    return removed
  }

  async deleteUserAndMemberships(userId: string) {
    const index = this.users.findIndex((entry) => entry.id === userId)
    if (index < 0) return false
    this.users.splice(index, 1)
    for (let i = this.accounts.length - 1; i >= 0; i -= 1) {
      if (this.accounts[i].userId === userId) this.accounts.splice(i, 1)
    }
    for (let i = this.sessions.length - 1; i >= 0; i -= 1) {
      if (this.sessions[i].userId === userId) this.sessions.splice(i, 1)
    }
    for (let i = this.memberships.length - 1; i >= 0; i -= 1) {
      if (this.memberships[i].userId === userId) this.memberships.splice(i, 1)
    }
    return true
  }
}

type BaseStoredUserRow = {
  id: string
  name: string
  email: string
  emailVerified: boolean
  image: string | null
  createdAt: Date
  updatedAt: Date
}

function mapStoredUserRow(
  row: BaseStoredUserRow,
  subscription: StoredUserSubscription | null,
): StoredUserRecord {
  const normalized = subscription ?? emptyUserSubscription()
  return {
    ...row,
    subscriptionPlan: normalized.plan,
    subscription: normalized,
  }
}

const BASE_USER_COLUMNS = {
  id: schema.user.id,
  name: schema.user.name,
  email: schema.user.email,
  emailVerified: schema.user.emailVerified,
  image: schema.user.image,
  createdAt: schema.user.createdAt,
  updatedAt: schema.user.updatedAt,
}

export class DrizzleSuperAdminStore implements SuperAdminStore {
  constructor(
    private readonly database: AppDatabase,
    private readonly openDatabase: () => PooledDatabase | null = openPooledDb,
  ) {}

  private async readSubscriptionsMap(): Promise<
    Map<string, StoredUserSubscription>
  > {
    try {
      const rows = await this.database
        .select({
          userId: schema.userSubscriptions.userId,
          plan: schema.userSubscriptions.plan,
          billingCycle: schema.userSubscriptions.billingCycle,
          status: schema.userSubscriptions.status,
          amountInr: schema.userSubscriptions.amountInr,
          purchasedAt: schema.userSubscriptions.purchasedAt,
          expiresAt: schema.userSubscriptions.expiresAt,
          paymentReference: schema.userSubscriptions.paymentReference,
          notes: schema.userSubscriptions.notes,
          updatedAt: schema.userSubscriptions.updatedAt,
        })
        .from(schema.userSubscriptions)
      return new Map(rows.map((row) => [row.userId, mapSubscriptionRow(row)]))
    } catch (error) {
      if (!isMissingSubscriptionSchemaError(error)) {
        throw error
      }
      try {
        const fallbackRows = await this.database
          .select({
            userId: schema.userSubscriptions.userId,
            plan: schema.userSubscriptions.plan,
            updatedAt: schema.userSubscriptions.updatedAt,
          })
          .from(schema.userSubscriptions)
        return new Map(
          fallbackRows.map((row) => [
            row.userId,
            mapSubscriptionRow({
              plan: row.plan,
              status: row.plan ? 'active' : null,
              updatedAt: row.updatedAt,
            }),
          ]),
        )
      } catch (fallbackError) {
        if (isMissingSubscriptionSchemaError(fallbackError)) {
          return new Map()
        }
        throw fallbackError
      }
    }
  }

  private async readUserSubscription(
    userId: string,
  ): Promise<StoredUserSubscription> {
    const existing = await new DrizzleSubscriptionStore(
      this.database,
    ).getUserSubscription(userId)
    return existing ?? emptyUserSubscription()
  }

  private async saveUserPlan(
    db: AppDatabase,
    userId: string,
    plan: SubscriptionPlanId | null,
    now: Date,
  ) {
    try {
      if (plan === null) {
        await db
          .delete(schema.userSubscriptions)
          .where(eq(schema.userSubscriptions.userId, userId))
        return
      }
      await db
        .insert(schema.userSubscriptions)
        .values({ userId, plan, updatedAt: now })
        .onConflictDoUpdate({
          target: schema.userSubscriptions.userId,
          set: { plan, updatedAt: now },
        })
    } catch (error) {
      if (isMissingSubscriptionSchemaError(error)) {
        if (plan === null) {
          return
        }
        throw new Error(
          'Subscription table is missing. Run `bun run db:migrate` (or apply drizzle/0026_subscription_billing_details.sql) before assigning plans.',
        )
      }
      throw error
    }
  }

  private async withTransaction<T>(
    work: (tx: AppDatabase) => Promise<T>,
  ): Promise<T> {
    const pooled = this.openDatabase()
    if (!pooled) {
      return work(this.database)
    }
    try {
      return await pooled.database.transaction((tx) => work(tx))
    } finally {
      await pooled.close()
    }
  }

  async getSnapshot(): Promise<SuperAdminSnapshot> {
    const [
      users,
      subscriptionsMap,
      accounts,
      sessions,
      companies,
      memberships,
    ] = await Promise.all([
      this.database
        .select(BASE_USER_COLUMNS)
        .from(schema.user)
        .orderBy(desc(schema.user.createdAt)),
      this.readSubscriptionsMap(),
      this.database
        .select({
          userId: schema.account.userId,
          providerId: schema.account.providerId,
        })
        .from(schema.account),
      this.database
        .select({
          id: schema.session.id,
          userId: schema.session.userId,
          ipAddress: schema.session.ipAddress,
          userAgent: schema.session.userAgent,
          createdAt: schema.session.createdAt,
          updatedAt: schema.session.updatedAt,
          expiresAt: schema.session.expiresAt,
        })
        .from(schema.session)
        .orderBy(desc(schema.session.updatedAt)),
      this.database
        .select({
          id: schema.companies.id,
          tradeName: schema.companies.tradeName,
          legalName: schema.companies.legalName,
        })
        .from(schema.companies),
      this.database
        .select({
          companyId: schema.companyMemberships.companyId,
          userId: schema.companyMemberships.userId,
          role: schema.companyMemberships.role,
        })
        .from(schema.companyMemberships),
    ])

    return {
      users: users.map((entry) =>
        mapStoredUserRow(entry, subscriptionsMap.get(entry.id) ?? null),
      ),
      accounts,
      sessions,
      companies,
      memberships,
    }
  }

  async findUserById(userId: string) {
    const rows = await this.database
      .select(BASE_USER_COLUMNS)
      .from(schema.user)
      .where(eq(schema.user.id, userId))
      .limit(1)
    const row = rows.at(0)
    if (!row) return null
    const sub = await this.readUserSubscription(row.id)
    return mapStoredUserRow(row, sub)
  }

  async findUserByEmail(email: string) {
    const rows = await this.database
      .select(BASE_USER_COLUMNS)
      .from(schema.user)
      .where(eq(schema.user.email, email.trim().toLowerCase()))
      .limit(1)
    const row = rows.at(0)
    if (!row) return null
    const sub = await this.readUserSubscription(row.id)
    return mapStoredUserRow(row, sub)
  }

  async createUserWithPassword(input: {
    id: string
    accountRowId: string
    name: string
    email: string
    emailVerified: boolean
    subscriptionPlan: SubscriptionPlanId | null
    passwordHash: string
    now: Date
  }) {
    return this.withTransaction(async (tx) => {
      const [created] = await tx
        .insert(schema.user)
        .values({
          id: input.id,
          name: input.name,
          email: input.email,
          emailVerified: input.emailVerified,
          createdAt: input.now,
          updatedAt: input.now,
        })
        .returning(BASE_USER_COLUMNS)

      await tx.insert(schema.account).values({
        id: input.accountRowId,
        accountId: input.id,
        providerId: 'credential',
        userId: input.id,
        password: input.passwordHash,
        createdAt: input.now,
        updatedAt: input.now,
      })

      if (input.subscriptionPlan !== null) {
        await this.saveUserPlan(tx, input.id, input.subscriptionPlan, input.now)
      }

      const sub: StoredUserSubscription = input.subscriptionPlan
        ? {
            ...emptyUserSubscription(),
            plan: input.subscriptionPlan,
            status: 'active',
            purchasedAt: input.now,
            updatedAt: input.now,
          }
        : emptyUserSubscription()

      return mapStoredUserRow(created, sub)
    })
  }

  async updateUser(input: {
    userId: string
    name: string
    email: string
    emailVerified: boolean
    subscriptionPlan: SubscriptionPlanId | null
    updatedAt: Date
  }) {
    return this.withTransaction(async (tx) => {
      const rows = await tx
        .update(schema.user)
        .set({
          name: input.name,
          email: input.email,
          emailVerified: input.emailVerified,
          updatedAt: input.updatedAt,
        })
        .where(eq(schema.user.id, input.userId))
        .returning(BASE_USER_COLUMNS)

      const row = rows.at(0)
      if (!row) return null

      await this.saveUserPlan(
        tx,
        input.userId,
        input.subscriptionPlan,
        input.updatedAt,
      )
      const sub = await new DrizzleSubscriptionStore(tx).getUserSubscription(
        input.userId,
      )
      return mapStoredUserRow(row, sub)
    })
  }

  async upsertUserSubscription(
    userId: string,
    input: UpsertSubscriptionInput,
  ): Promise<StoredUserSubscription | null> {
    const existing = await this.findUserById(userId)
    if (!existing) return null
    if (input.plan === null && !input.purchasedAt) {
      await this.saveUserPlan(this.database, userId, null, input.updatedAt)
      return emptyUserSubscription()
    }
    return new DrizzleSubscriptionStore(this.database).upsertUserSubscription(
      userId,
      input,
    )
  }

  async upsertCredentialPassword(input: {
    userId: string
    accountRowId: string
    passwordHash: string
    now: Date
  }) {
    await this.withTransaction(async (tx) => {
      const existing = await tx
        .select({ id: schema.account.id })
        .from(schema.account)
        .where(
          and(
            eq(schema.account.userId, input.userId),
            eq(schema.account.providerId, 'credential'),
          ),
        )
        .limit(1)

      if (existing.length > 0) {
        await tx
          .update(schema.account)
          .set({ password: input.passwordHash, updatedAt: input.now })
          .where(eq(schema.account.id, existing[0].id))
        return
      }

      await tx.insert(schema.account).values({
        id: input.accountRowId,
        accountId: input.userId,
        providerId: 'credential',
        userId: input.userId,
        password: input.passwordHash,
        createdAt: input.now,
        updatedAt: input.now,
      })
    })
  }

  async deleteSessionById(sessionId: string) {
    const deleted = await this.database
      .delete(schema.session)
      .where(eq(schema.session.id, sessionId))
      .returning({ id: schema.session.id })
    return deleted.length > 0
  }

  async deleteSessionsByUserId(userId: string) {
    const deleted = await this.database
      .delete(schema.session)
      .where(eq(schema.session.userId, userId))
      .returning({ id: schema.session.id })
    return deleted.length
  }

  async deleteUserAndMemberships(userId: string) {
    return this.withTransaction(async (tx) => {
      await tx
        .delete(schema.companyMemberships)
        .where(eq(schema.companyMemberships.userId, userId))

      const deleted = await tx
        .delete(schema.user)
        .where(eq(schema.user.id, userId))
        .returning({ id: schema.user.id })

      return deleted.length > 0
    })
  }
}

export function createSuperAdminStore(): SuperAdminStore {
  const database = getDb()
  if (!database) {
    return new InMemorySuperAdminStore()
  }
  return new DrizzleSuperAdminStore(database)
}

export const superAdminStore = createSuperAdminStore()
