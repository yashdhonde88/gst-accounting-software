import { createFileRoute } from '@tanstack/react-router'

import { DairyFormulasPanel } from '#/features/demo/components/dairy-formulas-panel.tsx'

export const Route = createFileRoute('/app/demo')({
  component: DemoRoute,
})

function DemoRoute() {
  return <DairyFormulasPanel />
}
