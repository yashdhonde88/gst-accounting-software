// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import {
  GstCalculatorPage,
  ToolsHubPage,
} from '#/features/tools/components/tool-pages.tsx'

const mockToolAccessFn = vi.fn()
const mockUseSession = vi.fn()

vi.mock('#/integrations/trpc/react.ts', () => ({
  useTRPC: () => ({
    marketing: {
      subscribe: {
        mutationOptions: () => ({ mutationFn: vi.fn(async () => ({ ok: true })) }),
      },
    },
    subscriptions: {
      toolAccess: {
        queryOptions: () => ({
          queryKey: ['subscriptions', 'toolAccess'],
          queryFn: () => mockToolAccessFn(),
        }),
      },
    },
  }),
}))

vi.mock('#/lib/auth-client.ts', () => ({
  authClient: {
    getSession: vi.fn(async () => ({ data: null })),
    useSession: () => mockUseSession(),
  },
}))

function renderToolRoute(initialPath: '/tools' | '/tools/gst-calculator') {
  const rootRoute = createRootRoute()
  const routes = [
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/tools',
      component: ToolsHubPage,
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/tools/gst-calculator',
      component: GstCalculatorPage,
    }),
    ...[
      '/',
      '/pricing',
      '/login',
      '/signup',
      '/contact',
      '/changelog',
      '/privacy',
      '/data-deletion',
      '/help',
      '/app/dashboard',
      '/tools/gst-invoice-generator',
      '/tools/hsn-code-finder',
      '/tools/gstin-validator',
      '/tools/gst-due-dates',
      '/tools/e-invoice-e-way-bill-checker',
      '/tools/payment-reminder',
      '/tools/gst-calculator/$rate',
      '/tools/hsn-code-finder/$chapter',
    ].map((path) =>
      createRoute({
        getParentRoute: () => rootRoute,
        path,
        component: () => null,
      }),
    ),
  ]

  const router = createRouter({
    routeTree: rootRoute.addChildren(routes),
    history: createMemoryHistory({ initialEntries: [initialPath] }),
  })

  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
}

describe('GST tools registration lock', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockUseSession.mockReturnValue({ data: null, isPending: false })
  })

  afterEach(cleanup)

  test('shows lock overlay with /signup, /login, and /pricing links for signed-out visitors', async () => {
    mockToolAccessFn.mockResolvedValue({
      signedIn: false,
      hasToolAccess: false,
      plan: null,
      planLabel: null,
    })

    renderToolRoute('/tools/gst-calculator')

    expect(await screen.findByText('Free account required')).toBeTruthy()
    expect(
      screen.getByText('Sign up to unlock GST calculator'),
    ).toBeTruthy()

    const signupLink = screen.getByRole('link', { name: /sign up free/i })
    expect(signupLink.getAttribute('href')).toBe('/signup')

    const signInLinks = screen.getAllByRole('link', { name: /^sign in$/i })
    expect(signInLinks.length).toBeGreaterThanOrEqual(2)
    expect(
      signInLinks.every((link) => link.getAttribute('href') === '/login'),
    ).toBe(true)

    const planLink = screen.getByRole('link', {
      name: /take a subscription plan/i,
    })
    expect(planLink.getAttribute('href')).toBe('/pricing')
  })

  test('shows Locked badges on /tools cards until the user signs up or signs in', async () => {
    mockToolAccessFn.mockResolvedValue({
      signedIn: false,
      hasToolAccess: false,
      plan: null,
      planLabel: null,
    })

    renderToolRoute('/tools')

    expect(
      await screen.findByText(
        'Sign up free or sign in to unlock all 7 GST tools.',
      ),
    ).toBeTruthy()
    expect(screen.getAllByText('Locked')).toHaveLength(7)
  })

  test('unlocks all free tools immediately after user registration and sign-in', async () => {
    mockUseSession.mockReturnValue({
      data: {
        user: {
          id: 'u-registered',
          email: 'newuser@brhbooks.in',
          name: 'New User',
        },
        session: { id: 's-1', userId: 'u-registered' },
      },
      isPending: false,
    })
    mockToolAccessFn.mockResolvedValue({
      signedIn: true,
      hasToolAccess: true,
      plan: 'free',
      planLabel: 'Free',
    })

    renderToolRoute('/tools')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Free GST tools' }),
    ).toBeTruthy()
    expect(screen.queryByText('Locked')).toBeNull()

    cleanup()
    renderToolRoute('/tools/gst-calculator')

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /gst calculator/i,
      }),
    ).toBeTruthy()
    expect(screen.queryByText('Free account required')).toBeNull()
    expect(
      screen.queryByText('Sign up to unlock GST calculator'),
    ).toBeNull()
  })
})
