import { createFileRoute } from '@tanstack/react-router'

import { ManufacturingProductionPanel } from '#/features/manufacturing/components/manufacturing-production-panel.tsx'

export const Route = createFileRoute('/app/manufacturing/production')({
  component: ManufacturingProductionRoute,
})

function ManufacturingProductionRoute() {
  return <ManufacturingProductionPanel />
}
