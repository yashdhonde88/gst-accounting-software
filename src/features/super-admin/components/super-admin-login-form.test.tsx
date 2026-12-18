// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import * as React from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { SuperAdminLoginForm } from '#/features/super-admin/components/super-admin-login-form.tsx'

const mockNavigate = vi.fn()
const mockUseSession = vi.fn()
const mockSignInEmail = vi.fn()
const mockSignOut = vi.fn()
const mockStatusFn = vi.fn()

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
    signIn: {
      email: (input: unknown) => mockSignInEmail(input),
    },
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
    },
  }),
}))

function renderLogin() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <SuperAdminLoginForm />
    </QueryClientProvider>,
  )
}

describe('SuperAdminLoginForm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockUseSession.mockReturnValue({ data: null, isPending: false })
    mockSignInEmail.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null })
    mockSignOut.mockResolvedValue(undefined)
    mockStatusFn.mockResolvedValue({ isSuperAdmin: true, configured: true })
  })

  afterEach(cleanup)

  test('signs in with email and redirects super admin to /super-admin', async () => {
    renderLogin()

    fireEvent.change(screen.getByLabelText('Super Admin email'), {
      target: { value: 'admin@brhbooks.in' },
    })
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'SuperSecret123' },
    })
    fireEvent.click(
      screen.getByRole('button', { name: /sign in to super admin/i }),
    )

    await waitFor(() => {
      expect(mockSignInEmail).toHaveBeenCalledWith({
        email: 'admin@brhbooks.in',
        password: 'SuperSecret123',
      })
    })

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith({ to: '/super-admin' })
    })
  })

  test('warns non-super-admin signed-in users and lets them switch accounts', async () => {
    mockUseSession.mockReturnValue({
      data: {
        user: {
          id: 'u2',
          email: 'staff@brhbooks.in',
          name: 'Staff User',
        },
        session: { id: 's2', userId: 'u2' },
      },
      isPending: false,
    })
    mockStatusFn.mockResolvedValue({ isSuperAdmin: false, configured: false })

    renderLogin()

    expect(
      await screen.findByText('Super Admin access required'),
    ).toBeTruthy()
    expect(screen.getByText('staff@brhbooks.in')).toBeTruthy()
    expect(screen.getByText('SUPER_ADMIN_EMAILS')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: /switch account/i }))
    await waitFor(() => {
      expect(mockSignOut).toHaveBeenCalled()
    })
  })
})
