import { describe, expect, it } from 'vitest'

import { DrizzleSubscriptionStore } from '#/features/subscriptions/subscription-store.ts'

import type { AppDatabase } from '#/db/client.ts'

describe('DrizzleSubscriptionStore resilience', () => {
  it('returns null (locked) when user_subscriptions table does not exist yet', async () => {
    const fakeDb = {
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => {
              const err = new Error(
                'relation "user_subscriptions" does not exist',
              ) as Error & { code?: string }
              err.code = '42P01'
              throw err
            },
          }),
        }),
      }),
    } as unknown as AppDatabase

    const store = new DrizzleSubscriptionStore(fakeDb)
    await expect(store.getUserPlan('user-1')).resolves.toBeNull()
  })
})
