import * as React from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  LogOutIcon,
  ShieldCheckIcon,
} from 'lucide-react'

import { Badge } from '#/components/ui/badge.tsx'
import { Button } from '#/components/ui/button.tsx'
import { Input } from '#/components/ui/input.tsx'
import { WORKSPACE_COMPANY_KEY } from '#/features/app-shell/workspace.ts'
import { notifyAuthStateChanged } from '#/features/auth/auth-redirect.ts'
import {
  AuthFieldGroup,
  AuthFooterText,
  AuthForm,
  AuthPage,
} from '#/features/auth/components/auth-form-layout.tsx'
import { formatSignInErrorMessage } from '#/features/auth/sign-in-error.ts'
import { useTRPC } from '#/integrations/trpc/react.ts'
import { authClient } from '#/lib/auth-client.ts'

export function SuperAdminLoginForm() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const trpc = useTRPC()
  const { data: session, isPending: isSessionPending } = authClient.useSession()
  const isSignedIn = Boolean(session?.user)

  const statusQuery = useQuery({
    ...trpc.superAdmin.status.queryOptions(),
    enabled: isSignedIn,
    retry: false,
  })

  const [email, setEmail] = React.useState('')
  const [password, setPassword] = React.useState('')
  const [error, setError] = React.useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const [isSwitchingAccount, setIsSwitchingAccount] = React.useState(false)

  React.useEffect(() => {
    if (isSignedIn && statusQuery.data?.isSuperAdmin) {
      void navigate({ to: '/super-admin' })
    }
  }, [isSignedIn, statusQuery.data?.isSuperAdmin, navigate])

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

    await queryClient.invalidateQueries()
    try {
      const status = await queryClient.fetchQuery(
        trpc.superAdmin.status.queryOptions(),
      )
      setIsSubmitting(false)
      if (status.isSuperAdmin) {
        notifyAuthStateChanged(true)
        void navigate({ to: '/super-admin' })
      }
    } catch {
      setIsSubmitting(false)
      setError('Signed in, but could not verify Super Admin access.')
    }
  }

  async function handleSwitchAccount() {
    setIsSwitchingAccount(true)
    setError(null)
    await authClient.signOut()
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(WORKSPACE_COMPANY_KEY)
    }
    queryClient.clear()
    notifyAuthStateChanged(false)
    setPassword('')
    setIsSwitchingAccount(false)
  }

  if (isSessionPending || (isSignedIn && statusQuery.isPending)) {
    return (
      <AuthPage
        description="Verifying your Super Admin session..."
        title="Super Admin sign in"
      >
        <div className="flex items-center justify-center rounded-lg border border-border bg-muted/30 p-6 text-xs text-muted-foreground">
          Checking session permissions...
        </div>
      </AuthPage>
    )
  }

  if (isSignedIn && statusQuery.data?.isSuperAdmin) {
    return (
      <AuthPage
        description="Super Admin credentials verified."
        title="Super Admin access"
      >
        <div className="flex flex-col gap-4 rounded-lg border border-border bg-muted/30 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium">
              <ShieldCheckIcon className="size-4 text-primary" />
              <span className="truncate">{session?.user.email}</span>
            </div>
            <Badge variant="success">Super Admin</Badge>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button asChild className="flex-1">
              <Link to="/super-admin">
                Open Super Admin console
                <ArrowRightIcon data-icon="inline-end" />
              </Link>
            </Button>
            <Button
              disabled={isSwitchingAccount}
              onClick={() => void handleSwitchAccount()}
              type="button"
              variant="outline"
            >
              <LogOutIcon data-icon="inline-start" />
              Sign out
            </Button>
          </div>
        </div>
      </AuthPage>
    )
  }

  if (isSignedIn && statusQuery.data && !statusQuery.data.isSuperAdmin) {
    return (
      <AuthPage
        description="Super Admin access is restricted to configured administrator emails."
        title="Super Admin access required"
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-xs">
            <div className="flex items-center gap-2 font-medium text-destructive">
              <AlertTriangleIcon className="size-4 shrink-0" />
              <span>Access denied for signed-in account</span>
            </div>
            <p className="text-muted-foreground">
              Signed in as{' '}
              <span className="font-medium text-foreground">
                {session?.user.email}
              </span>
              .
            </p>
            {!statusQuery.data.configured ? (
              <p className="text-muted-foreground">
                Add this email to the{' '}
                <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px] text-foreground">
                  SUPER_ADMIN_EMAILS
                </code>{' '}
                environment variable and restart or redeploy the app.
              </p>
            ) : (
              <p className="text-muted-foreground">
                This email is not included in{' '}
                <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px] text-foreground">
                  SUPER_ADMIN_EMAILS
                </code>
                .
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              className="flex-1"
              disabled={isSwitchingAccount}
              onClick={() => void handleSwitchAccount()}
              type="button"
            >
              <LogOutIcon data-icon="inline-start" />
              {isSwitchingAccount ? 'Signing out...' : 'Switch account'}
            </Button>
            <Button asChild className="flex-1" variant="outline">
              <Link to="/app">Back to workspace</Link>
            </Button>
          </div>
        </div>
      </AuthPage>
    )
  }

  return (
    <AuthPage
      description="Sign in with a Super Admin email listed in SUPER_ADMIN_EMAILS."
      title="Super Admin sign in"
    >
      <AuthForm onSubmit={(event) => void handleSubmit(event)}>
        <AuthFieldGroup htmlFor="super-admin-email" label="Super Admin email">
          <Input
            autoComplete="email"
            autoFocus
            id="super-admin-email"
            onChange={(event) => setEmail(event.target.value)}
            placeholder="admin@brhbooks.in"
            required
            type="email"
            value={email}
          />
        </AuthFieldGroup>
        <AuthFieldGroup htmlFor="super-admin-password" label="Password">
          <Input
            autoComplete="current-password"
            id="super-admin-password"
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
          <ShieldCheckIcon data-icon="inline-start" />
          {isSubmitting ? 'Signing in...' : 'Sign in to Super Admin'}
        </Button>
        <AuthFooterText>
          Looking for regular billing access?{' '}
          <Link
            className="font-medium text-foreground underline-offset-4 hover:underline"
            to="/login"
          >
            Standard sign in
          </Link>
        </AuthFooterText>
      </AuthForm>
    </AuthPage>
  )
}
