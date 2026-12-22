import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'

import { PartiesPanel } from '#/features/parties/components/parties-panel.tsx'

const searchSchema = z.object({
  type: z
    .enum([
      'all',
      'customer',
      'supplier',
      'both',
      'expense',
      'bank',
      'income',
      'bank_loan',
    ])
    .optional()
    .catch(undefined),
})

export const Route = createFileRoute('/app/masters/parties')({
  validateSearch: searchSchema,
  component: PartiesRoute,
})

function PartiesRoute() {
  const { type } = Route.useSearch()
  const navigate = Route.useNavigate()

  return (
    <PartiesPanel
      initialFilter={type ?? 'all'}
      onFilterChange={(nextType) =>
        void navigate({
          search: nextType === 'all' ? {} : { type: nextType },
          replace: true,
        })
      }
    />
  )
}
