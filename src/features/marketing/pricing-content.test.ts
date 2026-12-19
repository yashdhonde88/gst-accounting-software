import { readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, test } from 'vitest'

import {
  PRICING_ADDONS,
  PRICING_COMPARISON_CATEGORIES,
  PRICING_FAQ,
  PRICING_PLANS,
  buildPricingOfferCatalogJsonLd,
  formatInrPrice,
  getPlanDisplayPrice,
} from '#/features/marketing/pricing-content.ts'

describe('pricing content', () => {
  test('defines 6 Zoho-inspired INR plans with valid yearly discounts', () => {
    expect(PRICING_PLANS.map((plan) => plan.id)).toEqual([
      'free',
      'standard',
      'professional',
      'premium',
      'elite',
      'ultimate',
    ])

    for (const plan of PRICING_PLANS) {
      expect(getPlanDisplayPrice(plan, 'yearly')).toBeLessThanOrEqual(
        getPlanDisplayPrice(plan, 'monthly'),
      )
      expect(formatInrPrice(plan.yearlyPriceInr).length).toBeGreaterThan(0)
    }
  })

  test('every comparison row matches the 6 plan columns', () => {
    expect(PRICING_COMPARISON_CATEGORIES.length).toBeGreaterThanOrEqual(4)
    for (const category of PRICING_COMPARISON_CATEGORIES) {
      expect(category.rows.length).toBeGreaterThan(0)
      for (const row of category.rows) {
        expect(row.values).toHaveLength(PRICING_PLANS.length)
      }
    }
  })

  test('includes add-ons, FAQs, and JSON-LD INR offer catalog', () => {
    expect(PRICING_ADDONS.length).toBeGreaterThanOrEqual(4)
    expect(PRICING_FAQ.items.length).toBeGreaterThanOrEqual(5)

    const jsonLd = buildPricingOfferCatalogJsonLd()
    expect(jsonLd['@type']).toBe('SoftwareApplication')
    expect(jsonLd.offers).toHaveLength(PRICING_PLANS.length)
    for (const offer of jsonLd.offers) {
      expect(offer.priceCurrency).toBe('INR')
    }
  })

  test('pricing sources never import app shell or trpc client', () => {
    const forbidden = [
      'AppShell',
      'WorkspaceProvider',
      'WorkspaceLoadingGate',
      'trpcClient',
      'integrations/tanstack-query/root-provider',
    ]
    const root = path.resolve(import.meta.dirname)
    for (const file of ['pricing-content.ts', 'components/pricing-page.tsx']) {
      const source = readFileSync(path.join(root, file), 'utf8')
      for (const token of forbidden) {
        expect(source, `${file} must not mention ${token}`).not.toContain(token)
      }
    }
  })
})
