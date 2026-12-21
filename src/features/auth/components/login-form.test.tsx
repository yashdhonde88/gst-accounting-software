// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import * as React from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import {
  clearAuthReturnPath,
  saveAuthReturnPath,
} from '#/features/auth/auth-redirect.ts'
import { LoginForm } from '#/features/auth/components/login-form.tsx'

const mockNavigate = vi.fn()
const mockLocationSearch = vi.fn<() => Record<string, unknown>>(() => ({}))
const mockSignInEmail = vi.fn()
const mockCompaniesList = vi.fn()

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
  useRouterState: ({
    select,
  }: {
    select: (state: { location: { search: Record<string, unknown> } }) => unknown
  }) => select({ location: { search: mockLocationSearch() } }),
}))

vi.mock('#/lib/auth-client.ts', () => ({
  authClient: {
    signIn: {
      email: (input: unknown) => mockSignInEmail(input),
      social: vi.fn(async () => ({ error: null })),
    },
  },
}))

vi.mock('#/integrations/tanstack-query/root-provider.tsx', () => ({
  trpcClient: {
    companies: {
      list: {
        query: () => mockCompaniesList(),
      },
    },
  },
}))

function renderLogin() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <LoginForm />
    </QueryClientProvider>,
  )
}

describe('LoginForm post-login UX', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    clearAuthReturnPath()
    mockLocationSearch.mockReturnValue({})
    mockSignInEmail.mockResolvedValue({ data: { user: { id: 'u-1' } }, error: null })
    mockCompaniesList.mockResolvedValue([{ id: 'comp-1' }])
  })

  afterEach(cleanup)

  test('routes accounts without a company directly to /onboarding after sign-in', async () => {
    mockCompaniesList.mockResolvedValue([])

    renderLogin()

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'newowner@brhbooks.in' },
    })
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'password123' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith(
        expect.objectContaining({
          to: '/onboarding',
          replace: true,
        }),
      )
    })
  })

  test('returns signed-in users directly to the requested deep link or saved tool path', async () => {
    mockLocationSearch.mockReturnValue({ redirect: '/accept-invite?token=inv42' })

    renderLogin()

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'invited@brhbooks.in' },
    })
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'password123' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith({
        to: '/accept-invite',
        search: { token: 'inv42' },
        hash: undefined,
        replace: true,
      })
    })

    cleanup()
    mockNavigate.mockClear()
    mockLocationSearch.mockReturnValue({})
    saveAuthReturnPath('/tools/gst-calculator')

    renderLogin()

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'tooluser@brhbooks.in' },
    })
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'password123' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith({
        to: '/tools/gst-calculator',
        search: undefined,
        hash: undefined,
        replace: true,
      })
    })
  })
})
