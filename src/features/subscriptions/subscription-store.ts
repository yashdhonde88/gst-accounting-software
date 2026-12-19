import { eq } from 'drizzle-orm'

import { getDb } from '#/db/client.ts'
import * as schema from '#/db/schema.ts'
import { normalizeSubscriptionPlan } from '#/features/subscriptions/subscription-plan.ts'

import type { AppDatabase } from '#/db/client.ts'
import type { SubscriptionPlanId } from '#/features/subscriptions/subscription-plan.ts'

export interface SubscriptionStore {
  getUserPlan: (userId: string) => Promise<SubscriptionPlanId | null>
}

export class InMemorySubscriptionStore implements SubscriptionStore {
  private readonly plans = new Map<string, SubscriptionPlanId | null>()

  setPlan(userId: string, plan: SubscriptionPlanId | null) {
    this.plans.set(userId, plan)
  }

  async getUserPlan(userId: string): Promise<SubscriptionPlanId | null> {
    return this.plans.get(userId) ?? null
  }
}

export function isMissingSubscriptionSchemaError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const code = 'code' in error ? String(error.code) : ''
  const message = 'message' in error ? String(error.message) : ''
  return (
    code === '42P01' ||
    code === '42703' ||
    /(user_subscriptions|subscription_plan).*does not exist/i.test(message)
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
      // Fail closed if the DB migration has not been applied yet.
      if (isMissingSubscriptionSchemaError(error)) {
        return null
      }
      throw error
    }
  }
}

export const subscriptionStore: SubscriptionStore = {
  getUserPlan: async (userId) => {
    const database = getDb()
    if (!database) {
      throw new Error(
        'DATABASE_URL is not configured. Check your environment settings.',
      )
    }
    return new DrizzleSubscriptionStore(database).getUserPlan(userId)
  },
}
