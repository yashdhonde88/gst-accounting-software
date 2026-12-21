import { createFileRoute, redirect } from '@tanstack/react-router'
import { z } from 'zod'

import { buildAuthRedirectSearch } from '#/features/auth/auth-redirect.ts'
import { AcceptInvitePanel } from '#/features/team/components/accept-invite-panel.tsx'
import { authClient } from '#/lib/auth-client.ts'
import { noindexHead } from '#/lib/seo.ts'

const searchSchema = z.object({
  token: z.string().optional(),
})

export const Route = createFileRoute('/accept-invite')({
  head: noindexHead,
  validateSearch: searchSchema,
  beforeLoad: async ({ location }) => {
    if (typeof window === 'undefined') return
    const session = await authClient.getSession()
    if (!session.data) {
      throw redirect({
        to: '/login',
        search: buildAuthRedirectSearch(`${location.pathname}${location.searchStr}`),
      })
    }
  },
  component: AcceptInviteRoute,
})

function AcceptInviteRoute() {
  return <AcceptInvitePanel />
}
