import { and, desc, eq } from 'drizzle-orm'

import { getDb, openPooledDb } from '#/db/client.ts'
import * as schema from '#/db/schema.ts'
import { normalizeSubscriptionPlan } from '#/features/subscriptions/subscription-plan.ts'

import type { AppDatabase, PooledDatabase } from '#/db/client.ts'
import type { SubscriptionPlanId } from '#/features/subscriptions/subscription-plan.ts'

export type StoredUserRecord = {
  id: string
  name: string
  email: string
  emailVerified: boolean
  image: string | null
  subscriptionPlan: SubscriptionPlanId | null
  createdAt: Date
  updatedAt: Date
}

export type SeedUserRecord = Omit<StoredUserRecord, 'subscriptionPlan'> & {
  subscriptionPlan?: SubscriptionPlanId | null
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
        ...data.users.map((entry) => ({
          ...entry,
          subscriptionPlan: normalizeSubscriptionPlan(entry.subscriptionPlan),
        })),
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
    const created: StoredUserRecord = {
      id: input.id,
      name: input.name,
      email: input.email,
      emailVerified: input.emailVerified,
      image: null,
      subscriptionPlan: input.subscriptionPlan,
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
    target.subscriptionPlan = input.subscriptionPlan
    target.updatedAt = input.updatedAt
    return target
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

function mapStoredUserRow(row: {
  id: string
  name: string
  email: string
  emailVerified: boolean
  image: string | null
  subscriptionPlan: string | null
  createdAt: Date
  updatedAt: Date
}): StoredUserRecord {
  return {
    ...row,
    subscriptionPlan: normalizeSubscriptionPlan(row.subscriptionPlan),
  }
}

export class DrizzleSuperAdminStore implements SuperAdminStore {
  constructor(
    private readonly database: AppDatabase,
    private readonly openDatabase: () => PooledDatabase | null = openPooledDb,
  ) {}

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
    const [users, accounts, sessions, companies, memberships] = await Promise.all(
      [
        this.database
          .select({
            id: schema.user.id,
            name: schema.user.name,
            email: schema.user.email,
            emailVerified: schema.user.emailVerified,
            image: schema.user.image,
            subscriptionPlan: schema.user.subscriptionPlan,
            createdAt: schema.user.createdAt,
            updatedAt: schema.user.updatedAt,
          })
          .from(schema.user)
          .orderBy(desc(schema.user.createdAt)),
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
      ],
    )

    return {
      users: users.map(mapStoredUserRow),
      accounts,
      sessions,
      companies,
      memberships,
    }
  }

  async findUserById(userId: string) {
    const rows = await this.database
      .select({
        id: schema.user.id,
        name: schema.user.name,
        email: schema.user.email,
        emailVerified: schema.user.emailVerified,
        image: schema.user.image,
        subscriptionPlan: schema.user.subscriptionPlan,
        createdAt: schema.user.createdAt,
        updatedAt: schema.user.updatedAt,
      })
      .from(schema.user)
      .where(eq(schema.user.id, userId))
      .limit(1)
    const row = rows.at(0)
    return row ? mapStoredUserRow(row) : null
  }

  async findUserByEmail(email: string) {
    const rows = await this.database
      .select({
        id: schema.user.id,
        name: schema.user.name,
        email: schema.user.email,
        emailVerified: schema.user.emailVerified,
        image: schema.user.image,
        subscriptionPlan: schema.user.subscriptionPlan,
        createdAt: schema.user.createdAt,
        updatedAt: schema.user.updatedAt,
      })
      .from(schema.user)
      .where(eq(schema.user.email, email.trim().toLowerCase()))
      .limit(1)
    const row = rows.at(0)
    return row ? mapStoredUserRow(row) : null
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
          subscriptionPlan: input.subscriptionPlan,
          createdAt: input.now,
          updatedAt: input.now,
        })
        .returning({
          id: schema.user.id,
          name: schema.user.name,
          email: schema.user.email,
          emailVerified: schema.user.emailVerified,
          image: schema.user.image,
          subscriptionPlan: schema.user.subscriptionPlan,
          createdAt: schema.user.createdAt,
          updatedAt: schema.user.updatedAt,
        })

      await tx.insert(schema.account).values({
        id: input.accountRowId,
        accountId: input.id,
        providerId: 'credential',
        userId: input.id,
        password: input.passwordHash,
        createdAt: input.now,
        updatedAt: input.now,
      })

      return mapStoredUserRow(created)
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
    const rows = await this.database
      .update(schema.user)
      .set({
        name: input.name,
        email: input.email,
        emailVerified: input.emailVerified,
        subscriptionPlan: input.subscriptionPlan,
        updatedAt: input.updatedAt,
      })
      .where(eq(schema.user.id, input.userId))
      .returning({
        id: schema.user.id,
        name: schema.user.name,
        email: schema.user.email,
        emailVerified: schema.user.emailVerified,
        image: schema.user.image,
        subscriptionPlan: schema.user.subscriptionPlan,
        createdAt: schema.user.createdAt,
        updatedAt: schema.user.updatedAt,
      })

    const row = rows.at(0)
    return row ? mapStoredUserRow(row) : null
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
