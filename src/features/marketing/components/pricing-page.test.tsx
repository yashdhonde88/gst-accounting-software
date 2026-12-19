// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { PricingPage } from '#/features/marketing/components/pricing-page.tsx'
import {
  PRICING_ADDONS,
  PRICING_PAGE,
  PRICING_PLANS,
} from '#/features/marketing/pricing-content.ts'

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

vi.mock('#/integrations/trpc/react.ts', () => import('./marketing-trpc.mock.ts'))

vi.mock('#/lib/auth-client.ts', () => ({
  authClient: {
    getSession: vi.fn(async () => ({ data: null })),
  },
}))

function renderPricing() {
  const rootRoute = createRootRoute()
  const routes = [
    createRoute({
      getParentRoute: () => rootRoute,
      path: '/pricing',
      component: PricingPage,
    }),
    ...['/', '/signup', '/login', '/contact', '/tools', '/changelog', '/privacy', '/data-deletion', '/app/dashboard', '/help'].map(
      (path) =>
        createRoute({
          getParentRoute: () => rootRoute,
          path,
          component: () => null,
        }),
    ),
  ]

  const router = createRouter({
    routeTree: rootRoute.addChildren(routes),
    history: createMemoryHistory({ initialEntries: ['/pricing'] }),
  })

  return render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
}

describe('PricingPage', () => {
  afterEach(cleanup)

  test('renders all 6 INR plans, add-ons, and toggles between yearly and monthly pricing', async () => {
    renderPricing()

    expect(
      await screen.findByRole('heading', { level: 1, name: PRICING_PAGE.title }),
    ).toBeTruthy()

    for (const plan of PRICING_PLANS) {
      expect(
        screen.getAllByText(plan.name).length,
      ).toBeGreaterThan(0)
    }

    expect(screen.getByText('₹749')).toBeTruthy()
    expect(screen.getByText('₹1,499')).toBeTruthy()
    expect(screen.getByText('₹7,999')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: /^Monthly$/i }))

    expect(screen.getByText('₹899')).toBeTruthy()
    expect(screen.getByText('₹1,799')).toBeTruthy()
    expect(screen.getByText('₹9,599')).toBeTruthy()

    for (const addon of PRICING_ADDONS) {
      expect(screen.getByText(addon.name)).toBeTruthy()
    }
  })

  test('filters comparison matrix categories and routes CTAs to signup and contact', async () => {
    renderPricing()

    expect(
      await screen.findByText('Budgets & fixed asset register'),
    ).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'GST & e-invoicing' }))

    expect(
      screen.getByText('Automated e-Invoicing (IRN & QR)'),
    ).toBeTruthy()
    expect(
      screen.queryByText('Budgets & fixed asset register'),
    ).toBeNull()

    const signupCtas = screen.getAllByRole('link', { name: /start free/i })
    expect(signupCtas.some((el) => el.getAttribute('href') === '/signup')).toBe(
      true,
    )

    const salesCta = screen.getByRole('link', { name: /talk to sales/i })
    expect(salesCta.getAttribute('href')).toBe('/contact')
  })
})
