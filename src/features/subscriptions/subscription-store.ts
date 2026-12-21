import { eq } from 'drizzle-orm'

import { getDb } from '#/db/client.ts'
import * as schema from '#/db/schema.ts'
import {
  emptyUserSubscription,
  normalizeBillingCycle,
  normalizeSubscriptionPlan,
  normalizeSubscriptionStatus,
} from '#/features/subscriptions/subscription-plan.ts'

import type { AppDatabase } from '#/db/client.ts'
import type {
  StoredUserSubscription,
  SubscriptionBillingCycle,
  SubscriptionPlanId,
  SubscriptionStatus,
} from '#/features/subscriptions/subscription-plan.ts'

export type UpsertSubscriptionInput = {
  plan: SubscriptionPlanId | null
  billingCycle: SubscriptionBillingCycle | null
  status: SubscriptionStatus | null
  amountInr: number | null
  purchasedAt: Date | null
  expiresAt: Date | null
  paymentReference: string | null
  notes: string | null
  updatedAt: Date
}

export interface SubscriptionStore {
  getUserPlan: (userId: string) => Promise<SubscriptionPlanId | null>
  getUserSubscription: (userId: string) => Promise<StoredUserSubscription | null>
  upsertUserSubscription: (
    userId: string,
    input: UpsertSubscriptionInput,
  ) => Promise<StoredUserSubscription>
}

export function mapSubscriptionRow(row: {
  plan: string | null
  billingCycle?: string | null
  status?: string | null
  amountInr?: number | null
  purchasedAt?: Date | null
  expiresAt?: Date | null
  paymentReference?: string | null
  notes?: string | null
  updatedAt?: Date | null
}): StoredUserSubscription {
  return {
    plan: normalizeSubscriptionPlan(row.plan),
    billingCycle: normalizeBillingCycle(row.billingCycle),
    status: normalizeSubscriptionStatus(row.status),
    amountInr: typeof row.amountInr === 'number' ? row.amountInr : null,
    purchasedAt: row.purchasedAt ?? null,
    expiresAt: row.expiresAt ?? null,
    paymentReference: row.paymentReference?.trim() || null,
    notes: row.notes?.trim() || null,
    updatedAt: row.updatedAt ?? null,
  }
}

export class InMemorySubscriptionStore implements SubscriptionStore {
  private readonly subscriptions = new Map<string, StoredUserSubscription>()

  setPlan(userId: string, plan: SubscriptionPlanId | null) {
    if (!plan) {
      this.subscriptions.delete(userId)
      return
    }
    const existing = this.subscriptions.get(userId) ?? emptyUserSubscription()
    this.subscriptions.set(userId, {
      ...existing,
      plan,
      status: existing.status ?? 'active',
      updatedAt: existing.updatedAt ?? new Date(),
    })
  }

  setSubscription(userId: string, sub: StoredUserSubscription) {
    this.subscriptions.set(userId, sub)
  }

  async getUserPlan(userId: string): Promise<SubscriptionPlanId | null> {
    return this.subscriptions.get(userId)?.plan ?? null
  }

  async getUserSubscription(
    userId: string,
  ): Promise<StoredUserSubscription | null> {
    return this.subscriptions.get(userId) ?? null
  }

  async upsertUserSubscription(
    userId: string,
    input: UpsertSubscriptionInput,
  ): Promise<StoredUserSubscription> {
    const saved = mapSubscriptionRow(input)
    this.subscriptions.set(userId, saved)
    return saved
  }
}

export function isMissingSubscriptionSchemaError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const code = 'code' in error ? String(error.code) : ''
  const message = 'message' in error ? String(error.message) : ''
  return (
    code === '42P01' ||
    code === '42703' ||
    /(user_subscriptions|subscription_plan|billing_cycle|amount_inr|purchased_at|expires_at|payment_reference).*does not exist/i.test(
      message,
    )
  )
}

export class DrizzleSubscriptionStore implements SubscriptionStore {
  constructor(private readonly database: AppDatabase) {}

  async getUserPlan(userId: string): Promise<SubscriptionPlanId | null> {
    try {
      const rows = await this.database
        .select({ plan: schema.userSubscriptions.plan })
        .from(schema.userSubscriptions)
        .where(eq(schema.userSubscriptions.userId, userId))
        .limit(1)
      return normalizeSubscriptionPlan(rows.at(0)?.plan)
    } catch (error) {
      if (isMissingSubscriptionSchemaError(error)) {
        return null
      }
      throw error
    }
  }

  async getUserSubscription(
    userId: string,
  ): Promise<StoredUserSubscription | null> {
    try {
      const rows = await this.database
        .select({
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
        .where(eq(schema.userSubscriptions.userId, userId))
        .limit(1)
      const row = rows.at(0)
      return row ? mapSubscriptionRow(row) : null
    } catch (error) {
      if (isMissingSubscriptionSchemaError(error)) {
        const fallbackPlan = await this.getUserPlan(userId)
        return fallbackPlan
          ? {
              ...emptyUserSubscription(),
              plan: fallbackPlan,
              status: 'active',
            }
          : null
      }
      throw error
    }
  }

  async upsertUserSubscription(
    userId: string,
    input: UpsertSubscriptionInput,
  ): Promise<StoredUserSubscription> {
    const values = {
      plan: input.plan,
      billingCycle: input.billingCycle,
      status: input.status,
      amountInr: input.amountInr,
      purchasedAt: input.purchasedAt,
      expiresAt: input.expiresAt,
      paymentReference: input.paymentReference,
      notes: input.notes,
      updatedAt: input.updatedAt,
    }
    try {
      await this.database
        .insert(schema.userSubscriptions)
        .values({ userId, ...values })
        .onConflictDoUpdate({
          target: schema.userSubscriptions.userId,
          set: values,
        })
      return mapSubscriptionRow(values)
    } catch (error) {
      if (isMissingSubscriptionSchemaError(error)) {
        throw new Error(
          'Subscription billing columns are missing in the database. Run `bun run db:migrate` (or apply drizzle/0026_subscription_billing_details.sql).',
        )
      }
      throw error
    }
  }
}

function getSubscriptionDb() {
  const database = getDb()
  if (!database) {
    throw new Error(
      'DATABASE_URL is not configured. Check your environment settings.',
    )
  }
  return new DrizzleSubscriptionStore(database)
}

export const subscriptionStore: SubscriptionStore = {
  getUserPlan: (userId) => getSubscriptionDb().getUserPlan(userId),
  getUserSubscription: (userId) =>
    getSubscriptionDb().getUserSubscription(userId),
  upsertUserSubscription: (userId, input) =>
    getSubscriptionDb().upsertUserSubscription(userId, input),
}
