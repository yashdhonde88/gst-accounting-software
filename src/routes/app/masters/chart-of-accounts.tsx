import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'

import { ChartOfAccountsPanel } from '#/features/accounting/components/chart-of-accounts-panel.tsx'

const searchSchema = z.object({
  type: z
    .enum(['all', 'asset', 'liability', 'equity', 'income', 'expense'])
    .optional()
    .catch(undefined),
  group: z.enum(['bank', 'main_loan', 'expense']).optional().catch(undefined),
})

export const Route = createFileRoute('/app/masters/chart-of-accounts')({
  validateSearch: searchSchema,
  component: ChartOfAccountsRoute,
})

function ChartOfAccountsRoute() {
  const { type, group } = Route.useSearch()
  return <ChartOfAccountsPanel group={group} initialType={type} />
}
