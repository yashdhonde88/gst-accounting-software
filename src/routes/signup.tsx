import { createFileRoute, redirect } from '@tanstack/react-router'
import { z } from 'zod'

import {
  parseInternalPath,
  sanitizeRedirectPath,
} from '#/features/auth/auth-redirect.ts'
import { SignupForm } from '#/features/auth/components/signup-form.tsx'
import { authClient } from '#/lib/auth-client.ts'
import { noindexHead } from '#/lib/seo.ts'

const searchSchema = z.object({
  redirect: z.string().optional(),
  next: z.string().optional(),
})

export const Route = createFileRoute('/signup')({
  head: noindexHead,
  validateSearch: searchSchema,
  beforeLoad: async ({ search }) => {
    if (typeof window === 'undefined') return
    const session = await authClient.getSession()
    if (session.data) {
      const target = sanitizeRedirectPath(
        search.redirect ?? search.next,
        '/app/dashboard',
      )
      const parsed = parseInternalPath(target)
      throw redirect({
        to: parsed.to,
        search: parsed.search as never,
        hash: parsed.hash,
      })
    }
  },
  component: SignupRoute,
})

function SignupRoute() {
  return <SignupForm />
}
