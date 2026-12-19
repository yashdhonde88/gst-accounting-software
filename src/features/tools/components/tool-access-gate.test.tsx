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

describe('GST tools subscription lock', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(cleanup)

  test('shows subscription lock overlay and /pricing CTA when opening an individual tool without a plan', async () => {
    mockToolAccessFn.mockResolvedValue({
      signedIn: false,
      hasToolAccess: false,
      plan: null,
      planLabel: null,
    })

    renderToolRoute('/tools/gst-calculator')

    expect(await screen.findByText('Tool access locked')).toBeTruthy()
    expect(
      screen.getByText('Take a subscription plan first'),
    ).toBeTruthy()

    const planCta = screen.getByRole('link', {
      name: /take a subscription plan/i,
    })
    expect(planCta.getAttribute('href')).toBe('/pricing')
    const signInLinks = screen.getAllByRole('link', { name: /^sign in$/i })
    expect(signInLinks.length).toBeGreaterThanOrEqual(2)
    expect(
      signInLinks.every((link) => link.getAttribute('href') === '/login'),
    ).toBe(true)
  })

  test('shows Locked badges on /tools cards until a subscription plan is active', async () => {
    mockToolAccessFn.mockResolvedValue({
      signedIn: true,
      hasToolAccess: false,
      plan: null,
      planLabel: null,
    })

    renderToolRoute('/tools')

    expect(
      await screen.findByText(
        'Individual GST tools require an active subscription plan to unlock.',
      ),
    ).toBeTruthy()
    expect(screen.getAllByText('Locked')).toHaveLength(7)
  })

  test('unlocks the individual tool cleanly when an active subscription plan is present', async () => {
    mockToolAccessFn.mockResolvedValue({
      signedIn: true,
      hasToolAccess: true,
      plan: 'standard',
      planLabel: 'Standard',
    })

    renderToolRoute('/tools/gst-calculator')

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /gst calculator/i,
      }),
    ).toBeTruthy()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(screen.queryByText('Tool access locked')).toBeNull()
    expect(screen.queryByText('Take a subscription plan first')).toBeNull()
  })
})
