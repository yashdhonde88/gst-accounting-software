import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowRightIcon, LockIcon } from 'lucide-react'

import type * as React from 'react'

import { Badge } from '#/components/ui/badge.tsx'
import { Button } from '#/components/ui/button.tsx'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#/components/ui/card.tsx'
import { saveAuthReturnPath } from '#/features/auth/auth-redirect.ts'
import { useTRPC } from '#/integrations/trpc/react.ts'
import { authClient } from '#/lib/auth-client.ts'

export function useToolAccess() {
  const trpc = useTRPC()
  const { data: session, isPending: isSessionPending } = authClient.useSession()
  const isSignedInClient = Boolean(session?.user)

  const query = useQuery({
    ...trpc.subscriptions.toolAccess.queryOptions(),
    enabled: isSignedInClient,
    retry: false,
  })

  const signedIn = isSignedInClient || Boolean(query.data?.signedIn)
  const hasToolAccess = signedIn || Boolean(query.data?.hasToolAccess)

  return {
    hasToolAccess,
    signedIn,
    plan: query.data?.plan ?? (signedIn ? 'free' : null),
    planLabel: query.data?.planLabel ?? (signedIn ? 'Free' : null),
    isPending: isSessionPending || (isSignedInClient && query.isPending),
  }
}

export function ToolAccessGate({
  toolName,
  hasToolAccess,
  isPending,
  children,
}: {
  toolName: string
  hasToolAccess: boolean
  signedIn?: boolean
  isPending: boolean
  children: React.ReactNode
}) {
  if (hasToolAccess) {
    return <>{children}</>
  }

  return (
    <div className="relative overflow-hidden rounded-[var(--radius-hero)] border border-border/70">
      <div
        aria-hidden="true"
        className="pointer-events-none min-h-96 select-none opacity-45 blur-sm"
        inert
      >
        {children}
      </div>

      <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/50 p-4 backdrop-blur-[2px]">
        <Card
          className="w-full max-w-md border-border/80 bg-card/95 text-center shadow-(--elevation-2) backdrop-blur-md"
          size="hero"
        >
          <CardHeader className="flex flex-col items-center gap-3">
            <div className="grid size-12 place-items-center rounded-full bg-primary/10 text-primary">
              <LockIcon className="size-6" />
            </div>
            <Badge variant="warning">
              <LockIcon data-icon="inline-start" />
              Free account required
            </Badge>
            <CardTitle className="font-heading text-xl font-semibold">
              Sign up to unlock {toolName}
            </CardTitle>
            <CardDescription className="text-sm">
              Create a free BRH Books account to unlock {toolName} and access
              all 7 GST tools immediately.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button asChild className="flex-1" size="lg">
                <Link onClick={() => saveAuthReturnPath()} to="/signup">
                  Sign up free
                  <ArrowRightIcon data-icon="inline-end" />
                </Link>
              </Button>
              <Button asChild className="flex-1" size="lg" variant="outline">
                <Link onClick={() => saveAuthReturnPath()} to="/login">
                  Sign in
                </Link>
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              {isPending ? (
                'Checking your account session...'
              ) : (
                <>
                  Looking for higher volume or team features?{' '}
                  <Link
                    className="font-medium text-foreground underline-offset-4 hover:underline"
                    to="/pricing"
                  >
                    Take a subscription plan
                  </Link>
                  .
                </>
              )}
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
