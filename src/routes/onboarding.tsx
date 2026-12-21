import { createFileRoute, redirect } from '@tanstack/react-router'
import { z } from 'zod'

import { buildAuthRedirectSearch } from '#/features/auth/auth-redirect.ts'
import { CreateCompanyPanel } from '#/features/onboarding/components/create-company-panel.tsx'
import { authClient } from '#/lib/auth-client.ts'
import { noindexHead } from '#/lib/seo.ts'

const searchSchema = z.object({
  redirect: z.string().optional(),
})

export const Route = createFileRoute('/onboarding')({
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
  component: OnboardingRoute,
})

function OnboardingRoute() {
  return <CreateCompanyPanel />
}
