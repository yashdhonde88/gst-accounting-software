// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import {
  mockMySubscription,
  mockRequestPlan,
} from '#/features/marketing/components/marketing-trpc.mock.ts'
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

const mockUseSession = vi.fn<
  () => { data: { user: { id: string; email: string; name: string } } | null; isPending: boolean }
>(() => ({ data: null, isPending: false }))

vi.mock('#/integrations/trpc/react.ts', () => import('./marketing-trpc.mock.ts'))

vi.mock('#/lib/auth-client.ts', () => ({
  authClient: {
    getSession: vi.fn(async () => ({ data: null })),
    useSession: () => mockUseSession(),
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
  beforeEach(() => {
    vi.clearAllMocks()
    mockUseSession.mockReturnValue({ data: null, isPending: false })
    mockMySubscription.mockResolvedValue(null)
  })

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

  test('lets signed-in users submit a plan request with payment reference and notes', async () => {
    mockUseSession.mockReturnValue({
      data: {
        user: {
          id: 'user-1',
          email: 'riya@sharmatraders.in',
          name: 'Riya Sharma',
        },
      },
      isPending: false,
    })
    mockMySubscription.mockResolvedValue({
      plan: 'free',
      planLabel: 'Free',
      hasExplicitPlan: false,
      billingCycle: null,
      status: null,
      amountInr: null,
      purchasedAt: null,
      expiresAt: null,
      paymentReference: null,
    })

    renderPricing()

    expect(
      await screen.findByText('riya@sharmatraders.in'),
    ).toBeTruthy()
    expect(
      screen.getByRole('button', { name: 'Current plan' }),
    ).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: /Select Standard/i }))

    expect(
      await screen.findByRole('heading', { name: 'Request Standard plan' }),
    ).toBeTruthy()

    fireEvent.change(
      screen.getByLabelText(/Payment \/ UTR reference/i),
      { target: { value: 'UTR99887766' } },
    )
    fireEvent.change(
      screen.getByLabelText(/Billing notes/i),
      { target: { value: 'GSTIN 27ABCDE1234F1Z5' } },
    )
    fireEvent.click(
      screen.getByRole('button', { name: 'Submit plan request' }),
    )

    await waitFor(() => {
      expect(mockRequestPlan).toHaveBeenCalledWith({
        plan: 'standard',
        billingCycle: 'yearly',
        paymentReference: 'UTR99887766',
        notes: 'GSTIN 27ABCDE1234F1Z5',
      })
    })
  })
})
