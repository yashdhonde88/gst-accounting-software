import { z } from 'zod'

import {
  listRoleCapabilities,
  roleHasCapability,
} from '#/features/companies/membership-service.ts'
import { getOwnerDashboardSnapshot } from '#/features/dashboard/dashboard-owner-service.ts'
import { getDashboardSummary } from '#/features/dashboard/dashboard-summary-service.ts'
import { capabilityProcedure } from '#/integrations/trpc/company-procedures.ts'

import type { TRPCRouterRecord } from '@trpc/server'
import type { OwnerDashboardDeps } from '#/features/dashboard/dashboard-owner-service.ts'
import type { DashboardSummaryRepository } from '#/features/dashboard/dashboard-summary-service.ts'

const getSummaryInputSchema = z.object({
  companyId: z.string().uuid(),
  summaryDate: z.string().min(1),
})

const getOwnerSnapshotInputSchema = z.object({
  companyId: z.string().uuid(),
  asOfDate: z.string().optional(),
  companyStateCode: z.string().length(2),
  period: z.enum(['daily', 'monthly', 'yearly', 'custom']).optional(),
  customFrom: z.string().optional(),
  customTo: z.string().optional(),
})

export const createDashboardRouter = (
  repository: DashboardSummaryRepository,
  ownerDeps?: OwnerDashboardDeps,
) =>
  ({
    getSummary: capabilityProcedure('view')
      .input(getSummaryInputSchema)
      .query(({ input }) => {
        return getDashboardSummary(
          repository,
          input.companyId,
          input.summaryDate,
        )
      }),
    getOwnerSnapshot: capabilityProcedure('view')
      .input(getOwnerSnapshotInputSchema)
      .query(({ ctx, input }) => {
        if (!ownerDeps) {
          throw new Error('Owner dashboard dependencies are not configured')
        }

        const asOfDate =
          input.asOfDate ?? new Date().toISOString().slice(0, 10)

        return getOwnerDashboardSnapshot(
          ownerDeps,
          input.companyId,
          asOfDate,
          input.companyStateCode,
          {
            includeReports: roleHasCapability(
              ctx.membership.role,
              'view_reports',
            ),
            capabilities: listRoleCapabilities(ctx.membership.role),
            period: input.period,
            customFrom: input.customFrom,
            customTo: input.customTo,
          },
        )
      }),
  }) satisfies TRPCRouterRecord
