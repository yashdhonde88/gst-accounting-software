import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  ActivityIcon,
  AlertTriangleIcon,
  ArrowLeftIcon,
  BadgeCheckIcon,
  CheckCircle2Icon,
  ClockIcon,
  CreditCardIcon,
  IndianRupeeIcon,
  KeyRoundIcon,
  LogOutIcon,
  PencilIcon,
  PowerOffIcon,
  RefreshCwIcon,
  ShieldCheckIcon,
  Trash2Icon,
  UserPlusIcon,
  UsersIcon,
} from 'lucide-react'
import { toast } from 'sonner'

import { Badge } from '#/components/ui/badge.tsx'
import { Button } from '#/components/ui/button.tsx'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '#/components/ui/card.tsx'
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '#/components/ui/empty.tsx'
import { SearchInput } from '#/components/ui/search-input.tsx'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#/components/ui/table.tsx'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '#/components/ui/tabs.tsx'
import {
  getFormErrorMessage,
  toastActionError,
} from '#/features/app-shell/form-error.ts'
import {
  CreateUserDialog,
  DeleteUserDialog,
  EditUserDialog,
  ManageSubscriptionDialog,
  ResetPasswordDialog,
} from '#/features/super-admin/components/super-admin-user-dialogs.tsx'
import {
  SUBSCRIPTION_CYCLE_LABELS,
  SUBSCRIPTION_PLAN_LABELS,
  SUBSCRIPTION_STATUS_LABELS,
} from '#/features/subscriptions/subscription-plan.ts'
import { useTRPC } from '#/integrations/trpc/react.ts'
import { authClient } from '#/lib/auth-client.ts'

import type { ManageSubscriptionTarget } from '#/features/super-admin/components/super-admin-user-dialogs.tsx'
import type { SubscriptionStatus } from '#/features/subscriptions/subscription-plan.ts'
import type {
  SuperAdminSessionView,
  SuperAdminSubscriptionView,
  SuperAdminUserView,
} from '#/features/super-admin/super-admin-service.ts'

type UserFilter = 'all' | 'online' | 'verified' | 'unverified'
type SubscriptionFilter = 'all' | 'active' | 'pending' | 'trial' | 'expired'

function formatInrAmount(amount: number | null | undefined) {
  if (amount === null || amount === undefined) return '—'
  if (amount === 0) return 'Free (₹0)'
  return `₹${new Intl.NumberFormat('en-IN').format(amount)}`
}

function subscriptionBadgeVariant(status: SubscriptionStatus | null) {
  if (status === 'active') return 'success' as const
  if (status === 'pending') return 'warning' as const
  if (status === 'trial') return 'info' as const
  if (status === 'expired') return 'destructive' as const
  return 'neutral' as const
}

function formatDateOnly(value: Date | string | null | undefined) {
  if (!value) return '—'
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

function formatDateTime(value: Date | string | null | undefined) {
  if (!value) return 'Never'
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function summarizeUserAgent(userAgent: string | null) {
  if (!userAgent) return 'Unknown device'
  if (/Edg\//i.test(userAgent)) return 'Microsoft Edge'
  if (/Chrome\//i.test(userAgent) && !/Chromium/i.test(userAgent)) {
    return 'Google Chrome'
  }
  if (/Firefox\//i.test(userAgent)) return 'Mozilla Firefox'
  if (/Safari\//i.test(userAgent) && !/Chrome\//i.test(userAgent)) {
    return 'Apple Safari'
  }
  if (/Expo|ReactNative|okhttp|CFNetwork/i.test(userAgent)) {
    return 'Mobile App'
  }
  return userAgent.slice(0, 42)
}

function providerLabel(providerId: string) {
  if (providerId === 'credential') return 'Email'
  if (providerId === 'google') return 'Google'
  return providerId
}

function SummaryMetricCard({
  title,
  value,
  icon: Icon,
  hint,
}: {
  title: string
  value: number | string
  icon: React.ComponentType<{ className?: string }>
  hint: string
}) {
  return (
    <Card size="hero">
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-1">
        <CardTitle className="text-xs font-medium text-muted-foreground">
          {title}
        </CardTitle>
        <Icon className="size-4 text-primary" />
      </CardHeader>
      <CardContent className="flex flex-col gap-1">
        <div className="text-2xl font-semibold tracking-tight tabular-nums">
          {value}
        </div>
        <p className="text-[11px] text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  )
}

function UsersTable({
  users,
  currentUserId,
  revokingUserId,
  onEdit,
  onManagePlan,
  onResetPassword,
  onRevokeAllSessions,
  onDelete,
}: {
  users: Array<SuperAdminUserView>
  currentUserId: string
  revokingUserId: string | null
  onEdit: (user: SuperAdminUserView) => void
  onManagePlan: (user: SuperAdminUserView) => void
  onResetPassword: (user: SuperAdminUserView) => void
  onRevokeAllSessions: (user: SuperAdminUserView) => void
  onDelete: (user: SuperAdminUserView) => void
}) {
  if (users.length === 0) {
    return (
      <Empty className="border border-border bg-card py-12">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <UsersIcon />
          </EmptyMedia>
          <EmptyTitle>No matching users</EmptyTitle>
          <EmptyDescription>
            Adjust the search term or status filter to see user accounts.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  return (
    <div
      className="overflow-hidden rounded-lg border border-border bg-card"
      data-ui="data"
    >
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>User</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Companies &amp; roles</TableHead>
            <TableHead>Last active</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {users.map((entry) => {
            const isSelf = entry.id === currentUserId
            const deleteDisabled = isSelf || entry.isSuperAdmin
            const forceLogoutDisabled =
              entry.activeSessionCount === 0 ||
              isSelf ||
              revokingUserId === entry.id

            return (
              <TableRow key={entry.id}>
                <TableCell className="max-w-xs whitespace-normal">
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium text-foreground">
                        {entry.name}
                      </span>
                      {entry.isSuperAdmin ? (
                        <Badge variant="default">Super Admin</Badge>
                      ) : null}
                      {isSelf ? <Badge variant="outline">You</Badge> : null}
                    </div>
                    <span className="truncate text-[11px] text-muted-foreground">
                      {entry.email}
                    </span>
                    {entry.providers.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-1">
                        {entry.providers.map((provider) => (
                          <Badge key={provider} variant="neutral">
                            {providerLabel(provider)}
                          </Badge>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </TableCell>
                <TableCell className="whitespace-normal">
                  <div className="flex flex-col items-start gap-1">
                    <Badge
                      variant={entry.emailVerified ? 'success' : 'warning'}
                    >
                      {entry.emailVerified ? 'Verified' : 'Unverified'}
                    </Badge>
                    {entry.activeSessionCount > 0 ? (
                      <Badge variant="info">
                        Online ({entry.activeSessionCount})
                      </Badge>
                    ) : (
                      <Badge variant="neutral">Offline</Badge>
                    )}
                    {entry.subscription.plan ? (
                      <div className="flex flex-col items-start gap-1">
                        <div className="flex flex-wrap items-center gap-1">
                          <Badge variant="default">
                            {SUBSCRIPTION_PLAN_LABELS[entry.subscription.plan]}
                            {entry.subscription.billingCycle
                              ? ` · ${SUBSCRIPTION_CYCLE_LABELS[entry.subscription.billingCycle]}`
                              : ''}
                          </Badge>
                          <Badge
                            variant={subscriptionBadgeVariant(
                              entry.subscription.status,
                            )}
                          >
                            {entry.subscription.status
                              ? SUBSCRIPTION_STATUS_LABELS[
                                  entry.subscription.status
                                ]
                              : 'Active'}
                          </Badge>
                        </div>
                        {entry.subscription.purchasedAt ? (
                          <span className="text-[11px] text-muted-foreground">
                            Purchased{' '}
                            {formatDateOnly(entry.subscription.purchasedAt)}
                          </span>
                        ) : null}
                      </div>
                    ) : (
                      <Badge variant="outline">Free (Default)</Badge>
                    )}
                  </div>
                </TableCell>
                <TableCell className="max-w-xs whitespace-normal">
                  {entry.companies.length === 0 ? (
                    <span className="text-[11px] text-muted-foreground">
                      No companies
                    </span>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      {entry.companies.map((membership) => (
                        <Badge
                          key={`${entry.id}-${membership.companyId}`}
                          variant="outline"
                        >
                          {membership.tradeName} · {membership.role}
                        </Badge>
                      ))}
                    </div>
                  )}
                </TableCell>
                <TableCell>
                  <div className="flex flex-col gap-0.5 text-[11px]">
                    <span className="text-foreground">
                      {formatDateTime(entry.lastSessionAt)}
                    </span>
                    <span className="text-muted-foreground">
                      Joined {formatDateTime(entry.createdAt)}
                    </span>
                  </div>
                </TableCell>
                <TableCell className="text-right">
                  <div className="inline-flex flex-wrap items-center justify-end gap-1">
                    <Button
                      aria-label={`Edit ${entry.email}`}
                      onClick={() => onEdit(entry)}
                      size="xs"
                      title="Edit user"
                      type="button"
                      variant="outline"
                    >
                      <PencilIcon data-icon="inline-start" />
                      Edit
                    </Button>
                    <Button
                      aria-label={`Manage plan for ${entry.email}`}
                      onClick={() => onManagePlan(entry)}
                      size="xs"
                      title="Manage subscription & purchase details"
                      type="button"
                      variant="outline"
                    >
                      <CreditCardIcon data-icon="inline-start" />
                      Plan
                    </Button>
                    <Button
                      aria-label={`Reset password for ${entry.email}`}
                      onClick={() => onResetPassword(entry)}
                      size="xs"
                      title="Reset password"
                      type="button"
                      variant="outline"
                    >
                      <KeyRoundIcon data-icon="inline-start" />
                      Password
                    </Button>
                    <Button
                      aria-label={`Force logout ${entry.email}`}
                      disabled={forceLogoutDisabled}
                      onClick={() => onRevokeAllSessions(entry)}
                      size="xs"
                      title={
                        isSelf
                          ? 'Use Sign out for your own session'
                          : entry.activeSessionCount === 0
                            ? 'No active logins'
                            : 'Force logout all active sessions'
                      }
                      type="button"
                      variant="outline"
                    >
                      <PowerOffIcon data-icon="inline-start" />
                      Logout
                    </Button>
                    <Button
                      aria-label={`Delete ${entry.email}`}
                      disabled={deleteDisabled}
                      onClick={() => onDelete(entry)}
                      size="xs"
                      title={
                        isSelf
                          ? 'Cannot delete your own signed-in account'
                          : entry.isSuperAdmin
                            ? 'Remove from SUPER_ADMIN_EMAILS before deleting'
                            : 'Delete user account'
                      }
                      type="button"
                      variant="destructive"
                    >
                      <Trash2Icon data-icon="inline-start" />
                      Delete
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}

function SubscriptionsTable({
  subscriptions,
  activatingUserId,
  onActivate,
  onManage,
}: {
  subscriptions: Array<SuperAdminSubscriptionView>
  activatingUserId: string | null
  onActivate: (sub: SuperAdminSubscriptionView) => void
  onManage: (sub: SuperAdminSubscriptionView) => void
}) {
  if (subscriptions.length === 0) {
    return (
      <Empty className="border border-border bg-card py-12">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <CreditCardIcon />
          </EmptyMedia>
          <EmptyTitle>No plan purchases recorded yet</EmptyTitle>
          <EmptyDescription>
            When a user selects a plan from Pricing or you assign one, purchase
            dates, amounts, and payment references appear here.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  return (
    <div
      className="overflow-hidden rounded-lg border border-border bg-card"
      data-ui="data"
    >
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>User</TableHead>
            <TableHead>Plan &amp; cycle</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Amount</TableHead>
            <TableHead>Purchased &amp; renewal</TableHead>
            <TableHead>Payment ref / notes</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {subscriptions.map((entry) => (
            <TableRow key={entry.userId}>
              <TableCell className="max-w-xs whitespace-normal">
                <div className="flex flex-col gap-0.5">
                  <span className="font-medium text-foreground">
                    {entry.userName}
                  </span>
                  <span className="truncate text-[11px] text-muted-foreground">
                    {entry.userEmail}
                  </span>
                </div>
              </TableCell>
              <TableCell>
                <div className="flex flex-col items-start gap-1">
                  <Badge variant="default">
                    {entry.plan
                      ? SUBSCRIPTION_PLAN_LABELS[entry.plan]
                      : 'Default Free'}
                  </Badge>
                  <span className="text-[11px] text-muted-foreground">
                    {entry.billingCycle
                      ? SUBSCRIPTION_CYCLE_LABELS[entry.billingCycle]
                      : '—'}
                  </span>
                </div>
              </TableCell>
              <TableCell>
                <Badge variant={subscriptionBadgeVariant(entry.status)}>
                  {entry.status
                    ? SUBSCRIPTION_STATUS_LABELS[entry.status]
                    : 'Active'}
                </Badge>
              </TableCell>
              <TableCell className="font-medium tabular-nums">
                {formatInrAmount(entry.amountInr)}
              </TableCell>
              <TableCell>
                <div className="flex flex-col gap-0.5 text-[11px]">
                  <span className="text-foreground">
                    Purchased: {formatDateTime(entry.purchasedAt)}
                  </span>
                  <span className="text-muted-foreground">
                    Renews:{' '}
                    {entry.expiresAt
                      ? formatDateOnly(entry.expiresAt)
                      : 'No expiry'}
                  </span>
                </div>
              </TableCell>
              <TableCell className="max-w-xs whitespace-normal">
                <div className="flex flex-col gap-0.5 text-[11px]">
                  {entry.paymentReference ? (
                    <span className="font-mono text-foreground">
                      {entry.paymentReference}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">No reference</span>
                  )}
                  {entry.notes ? (
                    <span
                      className="truncate text-muted-foreground"
                      title={entry.notes}
                    >
                      {entry.notes}
                    </span>
                  ) : null}
                </div>
              </TableCell>
              <TableCell className="text-right">
                <div className="inline-flex flex-wrap items-center justify-end gap-1">
                  {entry.status === 'pending' ? (
                    <Button
                      aria-label={`Activate plan for ${entry.userEmail}`}
                      disabled={activatingUserId === entry.userId}
                      onClick={() => onActivate(entry)}
                      size="xs"
                      type="button"
                    >
                      <CheckCircle2Icon data-icon="inline-start" />
                      Activate
                    </Button>
                  ) : null}
                  <Button
                    aria-label={`Edit subscription for ${entry.userEmail}`}
                    onClick={() => onManage(entry)}
                    size="xs"
                    type="button"
                    variant="outline"
                  >
                    <PencilIcon data-icon="inline-start" />
                    Manage
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

function ActiveSessionsTable({
  sessions,
  currentSessionId,
  revokingSessionId,
  onRevokeSession,
}: {
  sessions: Array<SuperAdminSessionView>
  currentSessionId: string
  revokingSessionId: string | null
  onRevokeSession: (session: SuperAdminSessionView) => void
}) {
  if (sessions.length === 0) {
    return (
      <Empty className="border border-border bg-card py-12">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ActivityIcon />
          </EmptyMedia>
          <EmptyTitle>No active user sessions</EmptyTitle>
          <EmptyDescription>
            Active non-expired logins appear here in real time.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  return (
    <div
      className="overflow-hidden rounded-lg border border-border bg-card"
      data-ui="data"
    >
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>User</TableHead>
            <TableHead>Device / Browser</TableHead>
            <TableHead>IP address</TableHead>
            <TableHead>Last active</TableHead>
            <TableHead>Expires</TableHead>
            <TableHead className="text-right">Action</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sessions.map((entry) => {
            const isCurrent = entry.id === currentSessionId
            return (
              <TableRow key={entry.id}>
                <TableCell>
                  <div className="flex flex-col gap-0.5">
                    <div className="flex items-center gap-1.5">
                      <span className="font-medium text-foreground">
                        {entry.userName}
                      </span>
                      {isCurrent ? (
                        <Badge variant="success">Current</Badge>
                      ) : null}
                    </div>
                    <span className="text-[11px] text-muted-foreground">
                      {entry.userEmail}
                    </span>
                  </div>
                </TableCell>
                <TableCell title={entry.userAgent ?? undefined}>
                  <span className="text-foreground">
                    {summarizeUserAgent(entry.userAgent)}
                  </span>
                </TableCell>
                <TableCell className="font-mono text-[11px]">
                  {entry.ipAddress ?? '—'}
                </TableCell>
                <TableCell>{formatDateTime(entry.updatedAt)}</TableCell>
                <TableCell>{formatDateTime(entry.expiresAt)}</TableCell>
                <TableCell className="text-right">
                  <Button
                    aria-label={`Force logout session for ${entry.userEmail}`}
                    disabled={isCurrent || revokingSessionId === entry.id}
                    onClick={() => onRevokeSession(entry)}
                    size="xs"
                    type="button"
                    variant="destructive"
                  >
                    <LogOutIcon data-icon="inline-start" />
                    {isCurrent ? 'Current session' : 'Force logout'}
                  </Button>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}

export function SuperAdminConsole() {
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

  const isSuperAdmin = Boolean(isSignedIn && statusQuery.data?.isSuperAdmin)

  const dashboardQuery = useQuery({
    ...trpc.superAdmin.getDashboard.queryOptions(),
    enabled: isSuperAdmin,
    retry: false,
  })

  const [tab, setTab] = React.useState('users')
  const [search, setSearch] = React.useState('')
  const [userFilter, setUserFilter] = React.useState<UserFilter>('all')
  const [subscriptionFilter, setSubscriptionFilter] =
    React.useState<SubscriptionFilter>('all')
  const [createOpen, setCreateOpen] = React.useState(false)
  const [editingUser, setEditingUser] =
    React.useState<SuperAdminUserView | null>(null)
  const [managingSubscription, setManagingSubscription] =
    React.useState<ManageSubscriptionTarget | null>(null)
  const [resettingUser, setResettingUser] =
    React.useState<SuperAdminUserView | null>(null)
  const [deletingUser, setDeletingUser] =
    React.useState<SuperAdminUserView | null>(null)
  const [revokingSessionId, setRevokingSessionId] = React.useState<
    string | null
  >(null)
  const [revokingUserId, setRevokingUserId] = React.useState<string | null>(
    null,
  )
  const [activatingUserId, setActivatingUserId] = React.useState<string | null>(
    null,
  )

  const invalidateDashboard = React.useCallback(() => {
    void queryClient.invalidateQueries({
      queryKey: trpc.superAdmin.getDashboard.queryKey(),
    })
  }, [queryClient, trpc.superAdmin.getDashboard])

  const revokeSessionMutation = useMutation({
    ...trpc.superAdmin.revokeSession.mutationOptions(),
    onSuccess: () => {
      toast.success('Session revoked.')
      invalidateDashboard()
    },
    onError: (error) => {
      toastActionError(error, 'Unable to revoke session.')
    },
    onSettled: () => {
      setRevokingSessionId(null)
    },
  })

  const revokeAllMutation = useMutation({
    ...trpc.superAdmin.revokeAllUserSessions.mutationOptions(),
    onSuccess: (result) => {
      toast.success(
        `Signed out ${result.revokedCount} active session(s).`,
      )
      invalidateDashboard()
    },
    onError: (error) => {
      toastActionError(error, 'Unable to sign out user sessions.')
    },
    onSettled: () => {
      setRevokingUserId(null)
    },
  })

  const activateSubscriptionMutation = useMutation({
    ...trpc.superAdmin.updateSubscription.mutationOptions(),
    onSuccess: (saved) => {
      toast.success(
        `Activated ${saved.plan ? SUBSCRIPTION_PLAN_LABELS[saved.plan] : 'plan'}.`,
      )
      invalidateDashboard()
    },
    onError: (error) => {
      toastActionError(error, 'Unable to activate subscription.')
    },
    onSettled: () => {
      setActivatingUserId(null)
    },
  })

  async function handleSignOut() {
    await authClient.signOut()
    queryClient.clear()
    void navigate({ to: '/super-admin/login' })
  }

  const queryLower = search.trim().toLowerCase()

  const filteredUsers = React.useMemo(() => {
    const list = dashboardQuery.data?.users ?? []
    return list.filter((entry) => {
      if (userFilter === 'online' && entry.activeSessionCount === 0) {
        return false
      }
      if (userFilter === 'verified' && !entry.emailVerified) {
        return false
      }
      if (userFilter === 'unverified' && entry.emailVerified) {
        return false
      }
      if (!queryLower) return true
      const companyMatch = entry.companies.some(
        (c) =>
          c.tradeName.toLowerCase().includes(queryLower) ||
          c.legalName.toLowerCase().includes(queryLower) ||
          c.role.toLowerCase().includes(queryLower),
      )
      return (
        entry.name.toLowerCase().includes(queryLower) ||
        entry.email.toLowerCase().includes(queryLower) ||
        companyMatch
      )
    })
  }, [dashboardQuery.data?.users, queryLower, userFilter])

  const filteredSubscriptions = React.useMemo(() => {
    const list = dashboardQuery.data?.subscriptions ?? []
    return list.filter((entry) => {
      if (subscriptionFilter !== 'all' && entry.status !== subscriptionFilter) {
        return false
      }
      if (!queryLower) return true
      const planLabel = entry.plan
        ? SUBSCRIPTION_PLAN_LABELS[entry.plan].toLowerCase()
        : ''
      return (
        entry.userName.toLowerCase().includes(queryLower) ||
        entry.userEmail.toLowerCase().includes(queryLower) ||
        planLabel.includes(queryLower) ||
        (entry.paymentReference ?? '').toLowerCase().includes(queryLower) ||
        (entry.notes ?? '').toLowerCase().includes(queryLower)
      )
    })
  }, [dashboardQuery.data?.subscriptions, queryLower, subscriptionFilter])

  const filteredSessions = React.useMemo(() => {
    const list = dashboardQuery.data?.activeSessions ?? []
    if (!queryLower) return list
    return list.filter(
      (entry) =>
        entry.userName.toLowerCase().includes(queryLower) ||
        entry.userEmail.toLowerCase().includes(queryLower) ||
        (entry.ipAddress ?? '').toLowerCase().includes(queryLower) ||
        (entry.userAgent ?? '').toLowerCase().includes(queryLower),
    )
  }, [dashboardQuery.data?.activeSessions, queryLower])

  if (isSessionPending || (isSignedIn && statusQuery.isPending)) {
    return (
      <div className="mx-auto flex min-h-screen max-w-6xl items-center justify-center p-6">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Loading Super Admin console...</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Verifying your administrator session.
          </CardContent>
        </Card>
      </div>
    )
  }

  if (!isSignedIn) {
    return (
      <div className="mx-auto flex min-h-screen max-w-6xl items-center justify-center p-6">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Super Admin authentication required</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <p className="text-xs text-muted-foreground">
              Sign in with a configured Super Admin account to view users and
              active sessions.
            </p>
            <Button asChild>
              <Link to="/super-admin/login">
                <ShieldCheckIcon data-icon="inline-start" />
                Go to Super Admin login
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (statusQuery.data && !statusQuery.data.isSuperAdmin) {
    return (
      <div className="mx-auto flex min-h-screen max-w-6xl items-center justify-center p-6">
        <Card className="w-full max-w-lg">
          <CardHeader>
            <div className="flex items-center gap-2 text-destructive">
              <AlertTriangleIcon className="size-4" />
              <CardTitle>Super Admin access required</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 text-xs">
            <p className="text-muted-foreground">
              Signed in as{' '}
              <span className="font-medium text-foreground">
                {session?.user.email}
              </span>
              .{' '}
              {!statusQuery.data.configured
                ? 'Set the SUPER_ADMIN_EMAILS environment variable to enable Super Admin access.'
                : 'This account is not listed in SUPER_ADMIN_EMAILS.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void handleSignOut()} type="button">
                <LogOutIcon data-icon="inline-start" />
                Switch account
              </Button>
              <Button asChild variant="outline">
                <Link to="/app">
                  <ArrowLeftIcon data-icon="inline-start" />
                  Back to app
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  const stats = dashboardQuery.data?.stats

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <ShieldCheckIcon className="size-5 text-primary" />
              <h1 className="font-heading text-lg font-semibold tracking-tight">
                BRH Books — Super Admin
              </h1>
              <Badge variant="success">Super Admin</Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Signed in as{' '}
              <span className="font-medium text-foreground">
                {session?.user.email}
              </span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild size="sm" variant="outline">
              <Link to="/app">
                <ArrowLeftIcon data-icon="inline-start" />
                Back to app
              </Link>
            </Button>
            <Button
              disabled={dashboardQuery.isFetching}
              onClick={() => void dashboardQuery.refetch()}
              size="sm"
              type="button"
              variant="outline"
            >
              <RefreshCwIcon data-icon="inline-start" />
              Refresh
            </Button>
            <Button
              onClick={() => setCreateOpen(true)}
              size="sm"
              type="button"
            >
              <UserPlusIcon data-icon="inline-start" />
              Create user
            </Button>
            <Button
              onClick={() => void handleSignOut()}
              size="sm"
              type="button"
              variant="outline"
            >
              <LogOutIcon data-icon="inline-start" />
              Sign out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6">
        {dashboardQuery.isError ? (
          <Card>
            <CardHeader>
              <CardTitle>Could not load Super Admin dashboard</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-xs">
              <p className="text-destructive">
                {getFormErrorMessage(
                  dashboardQuery.error,
                  'Failed to load users and sessions.',
                )}
              </p>
              <div>
                <Button
                  onClick={() => void dashboardQuery.refetch()}
                  size="sm"
                  type="button"
                >
                  Retry
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <>
            <section className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
              <SummaryMetricCard
                hint={`${stats?.verifiedUsers ?? 0} verified accounts`}
                icon={UsersIcon}
                title="Total users"
                value={stats?.totalUsers ?? 0}
              />
              <SummaryMetricCard
                hint="Non-expired user sessions"
                icon={ActivityIcon}
                title="Active logins"
                value={stats?.activeSessions ?? 0}
              />
              <SummaryMetricCard
                hint={`${stats?.subscribedUsers ?? 0} explicit plan(s)`}
                icon={BadgeCheckIcon}
                title="Paid plans"
                value={stats?.paidPlans ?? 0}
              />
              <SummaryMetricCard
                hint="Awaiting activation review"
                icon={ClockIcon}
                title="Pending requests"
                value={stats?.pendingPurchases ?? 0}
              />
              <SummaryMetricCard
                hint={`Across ${stats?.totalCompanies ?? 0} companies`}
                icon={IndianRupeeIcon}
                title="Recorded revenue"
                value={formatInrAmount(stats?.recordedRevenueInr ?? 0)}
              />
            </section>

            <Tabs
              className="flex flex-col gap-4"
              onValueChange={setTab}
              value={tab}
            >
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <TabsList>
                  <TabsTrigger value="users">
                    All users ({dashboardQuery.data?.users.length ?? 0})
                  </TabsTrigger>
                  <TabsTrigger value="subscriptions">
                    Subscriptions (
                    {dashboardQuery.data?.subscriptions.length ?? 0})
                    {(stats?.pendingPurchases ?? 0) > 0 ? (
                      <Badge variant="warning">{stats?.pendingPurchases}</Badge>
                    ) : null}
                  </TabsTrigger>
                  <TabsTrigger value="sessions">
                    Logged-in users (
                    {dashboardQuery.data?.activeSessions.length ?? 0})
                  </TabsTrigger>
                </TabsList>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  {tab === 'users' ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: 'all', label: 'All' },
                          { id: 'online', label: 'Online now' },
                          { id: 'verified', label: 'Verified' },
                          { id: 'unverified', label: 'Unverified' },
                        ] as const
                      ).map((chip) => (
                        <Button
                          key={chip.id}
                          onClick={() => setUserFilter(chip.id)}
                          size="xs"
                          type="button"
                          variant={
                            userFilter === chip.id ? 'default' : 'outline'
                          }
                        >
                          {chip.label}
                        </Button>
                      ))}
                    </div>
                  ) : null}
                  {tab === 'subscriptions' ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: 'all', label: 'All' },
                          { id: 'active', label: 'Active' },
                          { id: 'pending', label: 'Pending' },
                          { id: 'trial', label: 'Trial' },
                          { id: 'expired', label: 'Expired' },
                        ] as const
                      ).map((chip) => (
                        <Button
                          key={chip.id}
                          onClick={() => setSubscriptionFilter(chip.id)}
                          size="xs"
                          type="button"
                          variant={
                            subscriptionFilter === chip.id
                              ? 'default'
                              : 'outline'
                          }
                        >
                          {chip.label}
                        </Button>
                      ))}
                    </div>
                  ) : null}
                  <div className="w-full sm:w-72">
                    <SearchInput
                      aria-label="Search users or sessions"
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Search name, email, company, ref..."
                      type="search"
                      value={search}
                    />
                  </div>
                </div>
              </div>

              <TabsContent value="users">
                {dashboardQuery.isPending ? (
                  <Card>
                    <CardContent className="py-10 text-center text-xs text-muted-foreground">
                      Loading user accounts...
                    </CardContent>
                  </Card>
                ) : (
                  <UsersTable
                    currentUserId={session?.user.id ?? ''}
                    onDelete={setDeletingUser}
                    onEdit={setEditingUser}
                    onManagePlan={(target) =>
                      setManagingSubscription({
                        userId: target.id,
                        userName: target.name,
                        userEmail: target.email,
                        subscription: target.subscription,
                      })
                    }
                    onResetPassword={setResettingUser}
                    onRevokeAllSessions={(target) => {
                      setRevokingUserId(target.id)
                      revokeAllMutation.mutate({ userId: target.id })
                    }}
                    revokingUserId={revokingUserId}
                    users={filteredUsers}
                  />
                )}
              </TabsContent>

              <TabsContent value="subscriptions">
                {dashboardQuery.isPending ? (
                  <Card>
                    <CardContent className="py-10 text-center text-xs text-muted-foreground">
                      Loading plan purchases...
                    </CardContent>
                  </Card>
                ) : (
                  <SubscriptionsTable
                    activatingUserId={activatingUserId}
                    onActivate={(sub) => {
                      setActivatingUserId(sub.userId)
                      activateSubscriptionMutation.mutate({
                        userId: sub.userId,
                        plan: sub.plan,
                        billingCycle: sub.billingCycle,
                        status: 'active',
                        amountInr: sub.amountInr,
                        purchasedAt: sub.purchasedAt,
                        expiresAt: sub.expiresAt,
                        paymentReference: sub.paymentReference,
                        notes: sub.notes,
                      })
                    }}
                    onManage={(sub) =>
                      setManagingSubscription({
                        userId: sub.userId,
                        userName: sub.userName,
                        userEmail: sub.userEmail,
                        subscription: sub,
                      })
                    }
                    subscriptions={filteredSubscriptions}
                  />
                )}
              </TabsContent>

              <TabsContent value="sessions">
                {dashboardQuery.isPending ? (
                  <Card>
                    <CardContent className="py-10 text-center text-xs text-muted-foreground">
                      Loading active sessions...
                    </CardContent>
                  </Card>
                ) : (
                  <ActiveSessionsTable
                    currentSessionId={session?.session.id ?? ''}
                    onRevokeSession={(targetSession) => {
                      setRevokingSessionId(targetSession.id)
                      revokeSessionMutation.mutate({
                        sessionId: targetSession.id,
                      })
                    }}
                    revokingSessionId={revokingSessionId}
                    sessions={filteredSessions}
                  />
                )}
              </TabsContent>
            </Tabs>
          </>
        )}
      </main>

      <CreateUserDialog
        onCreated={invalidateDashboard}
        onOpenChange={setCreateOpen}
        open={createOpen}
      />
      <EditUserDialog
        onOpenChange={(open) => {
          if (!open) setEditingUser(null)
        }}
        onUpdated={invalidateDashboard}
        user={editingUser}
      />
      <ManageSubscriptionDialog
        onOpenChange={(open) => {
          if (!open) setManagingSubscription(null)
        }}
        onSaved={invalidateDashboard}
        target={managingSubscription}
      />
      <ResetPasswordDialog
        onOpenChange={(open) => {
          if (!open) setResettingUser(null)
        }}
        onReset={invalidateDashboard}
        user={resettingUser}
      />
      <DeleteUserDialog
        onDeleted={invalidateDashboard}
        onOpenChange={(open) => {
          if (!open) setDeletingUser(null)
        }}
        user={deletingUser}
      />
    </div>
  )
}
