import { createFileRoute } from '@tanstack/react-router'

import { EmployeesPanel } from '#/features/parties/components/employees-panel.tsx'

export const Route = createFileRoute('/app/masters/employees')({
  component: EmployeesRoute,
})

function EmployeesRoute() {
  return <EmployeesPanel />
}
