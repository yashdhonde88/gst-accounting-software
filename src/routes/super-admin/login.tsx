import { createFileRoute } from '@tanstack/react-router'

import { SuperAdminLoginForm } from '#/features/super-admin/components/super-admin-login-form.tsx'
import { noindexHead } from '#/lib/seo.ts'

export const Route = createFileRoute('/super-admin/login')({
  head: noindexHead,
  component: SuperAdminLoginRoute,
})

function SuperAdminLoginRoute() {
  return <SuperAdminLoginForm />
}
