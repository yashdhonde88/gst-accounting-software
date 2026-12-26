import { createFileRoute } from '@tanstack/react-router'

import { ManufacturingProcessPanel } from '#/features/manufacturing/components/manufacturing-process-panel.tsx'

export const Route = createFileRoute('/app/manufacturing/process')({
  component: ManufacturingProcessRoute,
})

function ManufacturingProcessRoute() {
  return <ManufacturingProcessPanel />
}
