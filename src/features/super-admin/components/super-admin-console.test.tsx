// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import * as React from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { emptyUserSubscription } from '#/features/subscriptions/subscription-plan.ts'
import { SuperAdminConsole } from '#/features/super-admin/components/super-admin-console.tsx'

import type { SuperAdminDashboardData } from '#/features/super-admin/super-admin-service.ts'

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

const mockNavigate = vi.fn()
const mockSignOut = vi.fn()
const mockUseSession = vi.fn()
const mockStatusFn = vi.fn()
const mockGetDashboardFn = vi.fn()
const mockCreateUserFn = vi.fn()
const mockUpdateUserFn = vi.fn()
const mockUpdateSubscriptionFn = vi.fn()
const mockResetPasswordFn = vi.fn()
const mockRevokeSessionFn = vi.fn()
const mockRevokeAllSessionsFn = vi.fn()
const mockDeleteUserFn = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    ...props
  }: {
    children: React.ReactNode
    to: string
  }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
  useNavigate: () => mockNavigate,
}))

vi.mock('#/lib/auth-client.ts', () => ({
  authClient: {
    useSession: () => mockUseSession(),
    signOut: () => mockSignOut(),
  },
}))

vi.mock('#/integrations/trpc/react.ts', () => ({
  useTRPC: () => ({
    superAdmin: {
      status: {
        queryOptions: () => ({
          queryKey: ['superAdmin', 'status'],
          queryFn: () => mockStatusFn(),
        }),
        queryKey: () => ['superAdmin', 'status'],
      },
      getDashboard: {
        queryOptions: () => ({
          queryKey: ['superAdmin', 'getDashboard'],
          queryFn: () => mockGetDashboardFn(),
        }),
        queryKey: () => ['superAdmin', 'getDashboard'],
      },
      createUser: {
        mutationOptions: () => ({
          mutationFn: (input: unknown) => mockCreateUserFn(input),
        }),
      },
      updateUser: {
        mutationOptions: () => ({
          mutationFn: (input: unknown) => mockUpdateUserFn(input),
        }),
      },
      updateSubscription: {
        mutationOptions: () => ({
          mutationFn: (input: unknown) => mockUpdateSubscriptionFn(input),
        }),
      },
      resetPassword: {
        mutationOptions: () => ({
          mutationFn: (input: unknown) => mockResetPasswordFn(input),
        }),
      },
      revokeSession: {
        mutationOptions: () => ({
          mutationFn: (input: unknown) => mockRevokeSessionFn(input),
        }),
      },
      revokeAllUserSessions: {
        mutationOptions: () => ({
          mutationFn: (input: unknown) => mockRevokeAllSessionsFn(input),
        }),
      },
      deleteUser: {
        mutationOptions: () => ({
          mutationFn: (input: unknown) => mockDeleteUserFn(input),
        }),
      },
    },
  }),
}))

function createSampleDashboard(): SuperAdminDashboardData {
  return {
    stats: {
      totalUsers: 2,
      verifiedUsers: 1,
      activeSessions: 2,
      totalCompanies: 1,
      subscribedUsers: 0,
      paidPlans: 0,
      pendingPurchases: 0,
      recordedRevenueInr: 0,
    },
    users: [
      {
        id: 'user-admin',
        name: 'Platform Owner',
        email: 'admin@brhbooks.in',
        emailVerified: true,
        image: null,
        subscriptionPlan: null,
        subscription: emptyUserSubscription(),
        createdAt: new Date('2026-01-01T10:00:00Z'),
        updatedAt: new Date('2026-01-02T10:00:00Z'),
        hasPasswordAccount: true,
        providers: ['credential'],
        activeSessionCount: 1,
        lastSessionAt: new Date('2026-05-01T11:30:00Z'),
        isSuperAdmin: true,
        companies: [],
      },
      {
        id: 'user-trader',
        name: 'Riya Sharma',
        email: 'riya@sharmatraders.in',
        emailVerified: false,
        image: null,
        subscriptionPlan: null,
        subscription: emptyUserSubscription(),
        createdAt: new Date('2026-02-01T10:00:00Z'),
        updatedAt: new Date('2026-02-02T10:00:00Z'),
        hasPasswordAccount: true,
        providers: ['credential', 'google'],
        activeSessionCount: 1,
        lastSessionAt: new Date('2026-05-01T11:45:00Z'),
        isSuperAdmin: false,
        companies: [
          {
            companyId: 'comp-1',
            tradeName: 'Sharma Traders',
            legalName: 'Sharma Traders LLP',
            role: 'owner',
          },
        ],
      },
    ],
    subscriptions: [],
    activeSessions: [
      {
        id: 'sess-trader',
        userId: 'user-trader',
        userName: 'Riya Sharma',
        userEmail: 'riya@sharmatraders.in',
        ipAddress: '203.0.113.42',
        userAgent: 'Mozilla/5.0 Chrome/126.0',
        createdAt: new Date('2026-05-01T09:00:00Z'),
        updatedAt: new Date('2026-05-01T11:45:00Z'),
        expiresAt: new Date('2026-05-10T09:00:00Z'),
      },
      {
        id: 'sess-admin',
        userId: 'user-admin',
        userName: 'Platform Owner',
        userEmail: 'admin@brhbooks.in',
        ipAddress: '127.0.0.1',
        userAgent: 'Mozilla/5.0 Firefox/126.0',
        createdAt: new Date('2026-05-01T08:00:00Z'),
        updatedAt: new Date('2026-05-01T11:30:00Z'),
        expiresAt: new Date('2026-05-10T08:00:00Z'),
      },
    ],
  }
}

function renderConsole() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <SuperAdminConsole />
    </QueryClientProvider>,
  )
}

describe('SuperAdminConsole', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockUseSession.mockReturnValue({
      data: {
        user: {
          id: 'user-admin',
          email: 'admin@brhbooks.in',
          name: 'Platform Owner',
        },
        session: {
          id: 'sess-admin',
          userId: 'user-admin',
        },
      },
      isPending: false,
    })
    mockStatusFn.mockResolvedValue({ isSuperAdmin: true, configured: true })
    mockGetDashboardFn.mockResolvedValue(createSampleDashboard())
    mockCreateUserFn.mockResolvedValue({ email: 'newuser@brhbooks.in' })
    mockUpdateUserFn.mockResolvedValue({ email: 'riya-new@sharmatraders.in' })
    mockResetPasswordFn.mockResolvedValue(undefined)
    mockRevokeSessionFn.mockResolvedValue(undefined)
    mockRevokeAllSessionsFn.mockResolvedValue({ revokedCount: 1 })
    mockDeleteUserFn.mockResolvedValue(undefined)
    mockSignOut.mockResolvedValue(undefined)
  })

  afterEach(cleanup)

  test('renders user accounts, company memberships, search filtering, and access denial state', async () => {
    renderConsole()

    expect(
      await screen.findByText('BRH Books — Super Admin'),
    ).toBeTruthy()
    expect(await screen.findByText('Riya Sharma')).toBeTruthy()
    expect(screen.getByText('Sharma Traders · owner')).toBeTruthy()

    const searchInput = screen.getByLabelText('Search users or sessions')
    fireEvent.change(searchInput, { target: { value: 'sharma' } })

    expect(screen.getByText('Riya Sharma')).toBeTruthy()
    expect(screen.queryByText('Platform Owner')).toBeNull()
  })

  test('supports creating and editing a user', async () => {
    renderConsole()

    expect(await screen.findByText('Riya Sharma')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: /create user/i }))
    fireEvent.change(screen.getByLabelText('Full name'), {
      target: { value: 'Kabir Verma' },
    })
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'kabir@brhbooks.in' },
    })
    fireEvent.change(screen.getByLabelText('Temporary password'), {
      target: { value: 'StrongPass123' },
    })
    fireEvent.click(
      screen.getByRole('button', { name: /^create user$/i }),
    )

    await waitFor(() => {
      expect(mockCreateUserFn).toHaveBeenCalledWith({
        name: 'Kabir Verma',
        email: 'kabir@brhbooks.in',
        password: 'StrongPass123',
        emailVerified: true,
        subscriptionPlan: null,
      })
    })

    fireEvent.click(
      screen.getByRole('button', { name: 'Edit riya@sharmatraders.in' }),
    )
    fireEvent.change(screen.getByLabelText('Full name'), {
      target: { value: 'Riya Updated' },
    })
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'riya-new@sharmatraders.in' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => {
      expect(mockUpdateUserFn).toHaveBeenCalledWith({
        userId: 'user-trader',
        name: 'Riya Updated',
        email: 'riya-new@sharmatraders.in',
        emailVerified: false,
        subscriptionPlan: null,
      })
    })
  })

  test('supports resetting password, revoking sessions, and deleting a user', async () => {
    renderConsole()

    expect(await screen.findByText('Riya Sharma')).toBeTruthy()

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Reset password for riya@sharmatraders.in',
      }),
    )
    fireEvent.change(screen.getByLabelText('New password'), {
      target: { value: 'NewSecure99' },
    })
    fireEvent.change(screen.getByLabelText('Confirm password'), {
      target: { value: 'NewSecure99' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Update password' }))

    await waitFor(() => {
      expect(mockResetPasswordFn).toHaveBeenCalledWith({
        userId: 'user-trader',
        newPassword: 'NewSecure99',
      })
    })

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Force logout riya@sharmatraders.in',
      }),
    )
    await waitFor(() => {
      expect(mockRevokeAllSessionsFn).toHaveBeenCalledWith({
        userId: 'user-trader',
      })
    })

    fireEvent.click(
      screen.getByRole('button', { name: 'Delete riya@sharmatraders.in' }),
    )
    fireEvent.click(
      await screen.findByRole('button', { name: /^delete user$/i }),
    )
    await waitFor(() => {
      expect(mockDeleteUserFn).toHaveBeenCalledWith({ userId: 'user-trader' })
    })
  })

  test('lists active logged-in sessions and allows revoking another user session', async () => {
    renderConsole()

    const sessionsTab = await screen.findByRole('tab', {
      name: /logged-in users/i,
    })
    fireEvent.mouseDown(sessionsTab, { button: 0 })
    fireEvent.click(sessionsTab)

    expect(await screen.findByText('203.0.113.42')).toBeTruthy()
    expect(screen.getByText('Google Chrome')).toBeTruthy()

    const currentBtn = screen.getByRole('button', {
      name: 'Force logout session for admin@brhbooks.in',
    })
    expect((currentBtn as HTMLButtonElement).disabled).toBe(true)

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Force logout session for riya@sharmatraders.in',
      }),
    )
    await waitFor(() => {
      expect(mockRevokeSessionFn).toHaveBeenCalledWith({
        sessionId: 'sess-trader',
      })
    })
  })

  test('shows access required message when user is not in SUPER_ADMIN_EMAILS', async () => {
    mockStatusFn.mockResolvedValue({ isSuperAdmin: false, configured: true })
    mockUseSession.mockReturnValue({
      data: {
        user: {
          id: 'user-trader',
          email: 'riya@sharmatraders.in',
          name: 'Riya Sharma',
        },
        session: {
          id: 'sess-trader',
          userId: 'user-trader',
        },
      },
      isPending: false,
    })

    renderConsole()

    expect(await screen.findByText('Super Admin access required')).toBeTruthy()
    expect(screen.getByText('riya@sharmatraders.in')).toBeTruthy()
  })

  test('displays plan purchase records in Subscriptions tab and activates pending requests', async () => {
    const sample = createSampleDashboard()
    const traderSubscription = {
      plan: 'professional' as const,
      billingCycle: 'yearly' as const,
      status: 'pending' as const,
      amountInr: 17988,
      purchasedAt: new Date('2026-06-01T10:00:00Z'),
      expiresAt: new Date('2027-06-01T10:00:00Z'),
      paymentReference: 'UTR445566',
      notes: 'Requested via pricing page',
      updatedAt: new Date('2026-06-01T10:00:00Z'),
    }

    mockStatusFn.mockResolvedValue({ isSuperAdmin: true, configured: true })
    mockUpdateSubscriptionFn.mockResolvedValue({ ok: true })
    mockGetDashboardFn.mockResolvedValue({
      ...sample,
      stats: {
        ...sample.stats,
        subscribedUsers: 1,
        paidPlans: 1,
        pendingPurchases: 1,
        recordedRevenueInr: 0,
      },
      users: sample.users.map((user) =>
        user.id === 'user-trader'
          ? {
              ...user,
              subscriptionPlan: 'professional',
              subscription: traderSubscription,
            }
          : user,
      ),
      subscriptions: [
        {
          userId: 'user-trader',
          userName: 'Riya Sharma',
          userEmail: 'riya@sharmatraders.in',
          isSuperAdmin: false,
          ...traderSubscription,
        },
      ],
    })

    renderConsole()

    expect(await screen.findByText('Paid plans')).toBeTruthy()
    expect(screen.getByText('Pending requests')).toBeTruthy()

    fireEvent.mouseDown(
      screen.getByRole('tab', { name: /Subscriptions/i }),
      { button: 0 },
    )

    expect(await screen.findByText('UTR445566')).toBeTruthy()
    expect(screen.getByText('Requested via pricing page')).toBeTruthy()

    fireEvent.click(
      screen.getByRole('button', {
        name: /Activate/i,
      }),
    )

    await waitFor(() => {
      expect(mockUpdateSubscriptionFn).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-trader',
          plan: 'professional',
          status: 'active',
        }),
      )
    })
  })
})
