import { createFileRoute } from '@tanstack/react-router'

import { EmployeeAttendancePanel } from '#/features/parties/components/employee-attendance-panel.tsx'

export const Route = createFileRoute('/app/attendance')({
  component: EmployeeAttendanceRoute,
})

function EmployeeAttendanceRoute() {
  return <EmployeeAttendancePanel />
}
