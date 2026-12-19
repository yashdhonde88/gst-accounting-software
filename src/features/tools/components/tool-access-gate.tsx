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
import { useTRPC } from '#/integrations/trpc/react.ts'

export function useToolAccess() {
  const trpc = useTRPC()
  const query = useQuery({
    ...trpc.subscriptions.toolAccess.queryOptions(),
    retry: false,
  })

  return {
    hasToolAccess: Boolean(query.data?.hasToolAccess),
    signedIn: Boolean(query.data?.signedIn),
    plan: query.data?.plan ?? null,
    planLabel: query.data?.planLabel ?? null,
    isPending: query.isPending,
  }
}

export function ToolAccessGate({
  toolName,
  hasToolAccess,
  signedIn,
  isPending,
  children,
}: {
  toolName: string
  hasToolAccess: boolean
  signedIn: boolean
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
              Tool access locked
            </Badge>
            <CardTitle className="font-heading text-xl font-semibold">
              Take a subscription plan first
            </CardTitle>
            <CardDescription className="text-sm">
              Unlock {toolName} and all 7 GST tools by activating a BRH Books
              subscription plan.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <p className="text-xs text-muted-foreground">
              {isPending
                ? 'Checking your subscription plan...'
                : signedIn
                  ? 'Your current account does not have an active subscription plan.'
                  : 'Already have an active subscription? Sign in to unlock this tool.'}
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button asChild className="flex-1" size="lg">
                <Link to="/pricing">
                  Take a subscription plan
                  <ArrowRightIcon data-icon="inline-end" />
                </Link>
              </Button>
              {!signedIn ? (
                <Button asChild className="flex-1" size="lg" variant="outline">
                  <Link to="/login">Sign in</Link>
                </Button>
              ) : (
                <Button asChild className="flex-1" size="lg" variant="outline">
                  <Link to="/contact">Contact support</Link>
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
