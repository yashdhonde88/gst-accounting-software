import { TRPCError } from '@trpc/server'
import { hashPassword } from 'better-auth/crypto'
import { z } from 'zod'

import {
  SUBSCRIPTION_BILLING_CYCLES,
  SUBSCRIPTION_PLAN_IDS,
  SUBSCRIPTION_STATUSES,
} from '#/features/subscriptions/subscription-plan.ts'
import {
  isSuperAdminEmail,
  parseSuperAdminEmails,
} from '#/features/super-admin/super-admin-auth.ts'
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
import { protectedProcedure } from '#/integrations/trpc/init.ts'

import type { TRPCRouterRecord } from '@trpc/server'
import type { SuperAdminStore } from '#/features/super-admin/super-admin-store.ts'

type SuperAdminRouterDeps = {
  hashPassword?: (password: string) => Promise<string>
}

const superAdminProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (!isSuperAdminEmail(ctx.session.user.email)) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Super Admin access is restricted to configured admin emails.',
    })
  }
  return next()
})

export const createSuperAdminRouter = (
  store: SuperAdminStore,
  deps: SuperAdminRouterDeps = {},
) => {
  const hasher = {
    hashPassword: deps.hashPassword ?? hashPassword,
  }

  return {
    status: protectedProcedure.query(({ ctx }) => {
      const allowlist = parseSuperAdminEmails()
      return {
        isSuperAdmin: isSuperAdminEmail(ctx.session.user.email, allowlist),
        configured: allowlist.size > 0,
      }
    }),
    getDashboard: superAdminProcedure.query(() =>
      getSuperAdminDashboard(store),
    ),
    createUser: superAdminProcedure
      .input(
        z.object({
          name: z.string().trim().min(1, 'Name is required').max(120),
          email: z.string().trim().email('Enter a valid email address'),
          password: z
            .string()
            .min(8, 'Password must be at least 8 characters')
            .max(128),
          emailVerified: z.boolean().default(true),
          subscriptionPlan: z
            .enum(SUBSCRIPTION_PLAN_IDS)
            .nullable()
            .default(null),
        }),
      )
      .mutation(({ input }) => createSuperAdminUser(store, input, hasher)),
    updateUser: superAdminProcedure
      .input(
        z.object({
          userId: z.string().min(1),
          name: z.string().trim().min(1, 'Name is required').max(120),
          email: z.string().trim().email('Enter a valid email address'),
          emailVerified: z.boolean(),
          subscriptionPlan: z
            .enum(SUBSCRIPTION_PLAN_IDS)
            .nullable()
            .optional(),
        }),
      )
      .mutation(({ input }) => updateSuperAdminUser(store, input)),
    updateSubscription: superAdminProcedure
      .input(
        z.object({
          userId: z.string().min(1),
          plan: z.enum(SUBSCRIPTION_PLAN_IDS).nullable(),
          billingCycle: z.enum(SUBSCRIPTION_BILLING_CYCLES).nullable().optional(),
          status: z.enum(SUBSCRIPTION_STATUSES).nullable().optional(),
          amountInr: z.number().int().min(0).nullable().optional(),
          purchasedAt: z.coerce.date().nullable().optional(),
          expiresAt: z.coerce.date().nullable().optional(),
          paymentReference: z.string().trim().max(120).nullable().optional(),
          notes: z.string().trim().max(500).nullable().optional(),
        }),
      )
      .mutation(({ input }) => updateSuperAdminUserSubscription(store, input)),
    resetPassword: superAdminProcedure
      .input(
        z.object({
          userId: z.string().min(1),
          newPassword: z
            .string()
            .min(8, 'Password must be at least 8 characters')
            .max(128),
        }),
      )
      .mutation(({ input }) =>
        resetSuperAdminUserPassword(store, input, hasher),
      ),
    revokeSession: superAdminProcedure
      .input(z.object({ sessionId: z.string().min(1) }))
      .mutation(({ ctx, input }) =>
        revokeSuperAdminSession(store, {
          sessionId: input.sessionId,
          currentSessionId: ctx.session.session.id,
        }),
      ),
    revokeAllUserSessions: superAdminProcedure
      .input(z.object({ userId: z.string().min(1) }))
      .mutation(({ ctx, input }) =>
        revokeAllUserSessions(store, {
          userId: input.userId,
          actorUserId: ctx.userId,
        }),
      ),
    deleteUser: superAdminProcedure
      .input(z.object({ userId: z.string().min(1) }))
      .mutation(({ ctx, input }) =>
        deleteSuperAdminUser(store, {
          userId: input.userId,
          actorUserId: ctx.userId,
        }),
      ),
  } satisfies TRPCRouterRecord
}
