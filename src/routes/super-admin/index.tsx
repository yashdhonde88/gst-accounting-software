import { createFileRoute, redirect } from '@tanstack/react-router'

import { SuperAdminConsole } from '#/features/super-admin/components/super-admin-console.tsx'
import { authClient } from '#/lib/auth-client.ts'
import { noindexHead } from '#/lib/seo.ts'

export const Route = createFileRoute('/super-admin/')({
  head: noindexHead,
  beforeLoad: async () => {
    if (typeof window === 'undefined') return
    const session = await authClient.getSession()
    if (!session.data) {
      throw redirect({ to: '/super-admin/login' })
    }
  },
  component: SuperAdminRoute,
})

function SuperAdminRoute() {
  return <SuperAdminConsole />
}
