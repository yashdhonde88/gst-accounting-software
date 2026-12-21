// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import * as React from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import {
  clearAuthReturnPath,
  saveAuthReturnPath,
} from '#/features/auth/auth-redirect.ts'
import { SignupForm } from '#/features/auth/components/signup-form.tsx'

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

const mockNavigate = vi.fn()
const mockLocationSearch = vi.fn<() => Record<string, unknown>>(() => ({}))
const mockSignUpEmail = vi.fn()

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
    signUp: {
      email: (input: unknown) => mockSignUpEmail(input),
    },
    signIn: {
      social: vi.fn(async () => ({ error: null })),
    },
  },
}))

vi.mock('#/integrations/trpc/react.ts', () => ({
  useTRPC: () => ({
    preferences: {
      setProductUpdates: {
        mutationOptions: () => ({
          mutationFn: vi.fn(async () => ({ ok: true })),
        }),
      },
    },
  }),
}))

function renderSignup() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <SignupForm />
    </QueryClientProvider>,
  )
}

describe('SignupForm post-signup UX', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    clearAuthReturnPath()
    mockLocationSearch.mockReturnValue({})
    mockSignUpEmail.mockResolvedValue({ data: { user: { id: 'u-new' } }, error: null })
  })

  afterEach(cleanup)

  test('trims name and email and returns to unlocked GST tools when signup started there', async () => {
    saveAuthReturnPath('/tools/gst-calculator')
    renderSignup()

    fireEvent.change(screen.getByLabelText('Full name'), {
      target: { value: '  Riya Sharma  ' },
    })
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: '  riya@sharmatraders.in  ' },
    })
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'password123' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))

    await waitFor(() => {
      expect(mockSignUpEmail).toHaveBeenCalledWith({
        name: 'Riya Sharma',
        email: 'riya@sharmatraders.in',
        password: 'password123',
      })
      expect(mockNavigate).toHaveBeenCalledWith({
        to: '/tools/gst-calculator',
        search: undefined,
        hash: undefined,
        replace: true,
      })
    })
  })

  test('forwards workspace deep links through onboarding for new app accounts', async () => {
    mockLocationSearch.mockReturnValue({ redirect: '/app/reports' })
    renderSignup()

    fireEvent.change(screen.getByLabelText('Full name'), {
      target: { value: 'Riya Sharma' },
    })
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'riya@sharmatraders.in' },
    })
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'password123' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith({
        to: '/onboarding',
        search: { redirect: '/app/reports' },
        replace: true,
      })
    })
  })
})
