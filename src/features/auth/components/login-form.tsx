import * as React from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useRouterState } from '@tanstack/react-router'
import { toast } from 'sonner'

import { Button } from '#/components/ui/button.tsx'
import { Input } from '#/components/ui/input.tsx'
import {
  clearAppAccess,
  setAppAccessGranted,
} from '#/features/app-shell/app-access.ts'
import {
  buildAuthRedirectSearch,
  consumeAuthReturnPath,
  notifyAuthStateChanged,
  parseInternalPath,
  peekAuthReturnPath,
  readRedirectFromSearch,
  sanitizeRedirectPath,
} from '#/features/auth/auth-redirect.ts'
import {
  AuthDivider,
  AuthFieldGroup,
  AuthFooterText,
  AuthForm,
  AuthPage,
} from '#/features/auth/components/auth-form-layout.tsx'
import { GoogleSignInButton } from '#/features/auth/components/google-sign-in-button.tsx'
import { SHOW_GOOGLE_AUTH } from '#/features/auth/google-auth.ts'
import { formatSignInErrorMessage } from '#/features/auth/sign-in-error.ts'
import { trpcClient } from '#/integrations/tanstack-query/root-provider.tsx'
import { authClient } from '#/lib/auth-client.ts'

export function LoginForm() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const search = useRouterState({
    select: (state) => state.location.search,
  })
  const searchRedirect = readRedirectFromSearch(search)
  const destination = React.useMemo(
    () =>
      sanitizeRedirectPath(
        searchRedirect ?? peekAuthReturnPath(),
        '/app/dashboard',
      ),
    [searchRedirect],
  )
  const signupSearch = React.useMemo(
    () => buildAuthRedirectSearch(searchRedirect),
    [searchRedirect],
  )
  const [email, setEmail] = React.useState('')
  const [password, setPassword] = React.useState('')
  const [error, setError] = React.useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = React.useState(false)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setIsSubmitting(true)

    const result = await authClient.signIn.email({
      email: email.trim(),
      password,
    })

    if (result.error) {
      setIsSubmitting(false)
      setError(formatSignInErrorMessage(result.error))
      return
    }

    const returnPath = consumeAuthReturnPath()
    const target = sanitizeRedirectPath(
      searchRedirect ?? returnPath,
      '/app/dashboard',
    )

    notifyAuthStateChanged(true)
    clearAppAccess(queryClient)
    await queryClient.invalidateQueries()

    if (target === '/app/dashboard' || target.startsWith('/app/')) {
      try {
        const companies = await trpcClient.companies.list.query()
        if (companies.length === 0) {
          setIsSubmitting(false)
          toast.success('Signed in')
          void navigate({
            to: '/onboarding',
            search: buildAuthRedirectSearch(
              target === '/app/dashboard' ? undefined : target,
            ),
            replace: true,
          })
          return
        }
        setAppAccessGranted(queryClient)
      } catch {
        // Let the /app route guard or WorkspaceLoadingGate handle retry cleanly.
      }
    }

    setIsSubmitting(false)
    toast.success('Signed in')
    const parsedTarget = parseInternalPath(target)
    void navigate({
      to: parsedTarget.to,
      search: parsedTarget.search as never,
      hash: parsedTarget.hash,
      replace: true,
    })
  }

  return (
    <AuthPage
      description="Access your BRH Books workspace and company ledgers."
      title="Sign in"
    >
      <AuthForm onSubmit={(event) => void handleSubmit(event)}>
        <AuthFieldGroup htmlFor="login-email" label="Email">
          <Input
            autoComplete="email"
            autoFocus
            id="login-email"
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@business.com"
            required
            type="email"
            value={email}
          />
        </AuthFieldGroup>
        <AuthFieldGroup
          hint={
            <Link
              className="inline-flex min-h-6 items-center py-1 text-xs text-muted-foreground underline-offset-4 hover:underline"
              to="/forgot-password"
            >
              Forgot password?
            </Link>
          }
          htmlFor="login-password"
          label="Password"
        >
          <Input
            autoComplete="current-password"
            id="login-password"
            onChange={(event) => setPassword(event.target.value)}
            required
            type="password"
            value={password}
          />
        </AuthFieldGroup>
        {error ? (
          <p className="text-xs text-destructive" role="alert">
            {error}
          </p>
        ) : null}
        <Button className="w-full" disabled={isSubmitting} type="submit">
          {isSubmitting ? 'Signing in...' : 'Sign in'}
        </Button>
        {SHOW_GOOGLE_AUTH ? (
          <>
            <AuthDivider />
            <GoogleSignInButton
              callbackURL={destination}
              label="Continue with Google"
            />
          </>
        ) : null}
        <AuthFooterText>
          Need an account?{' '}
          <Link
            className="font-medium text-foreground underline-offset-4 hover:underline"
            search={signupSearch}
            to="/signup"
          >
            Create one
          </Link>
        </AuthFooterText>
        <AuthFooterText>
          <Link
            className="font-medium text-foreground underline-offset-4 hover:underline"
            to="/privacy"
          >
            Privacy
          </Link>
          {' · '}
          <Link
            className="font-medium text-foreground underline-offset-4 hover:underline"
            to="/data-deletion"
          >
            Data deletion
          </Link>
        </AuthFooterText>
      </AuthForm>
    </AuthPage>
  )
}
