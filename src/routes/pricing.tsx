import { createFileRoute } from '@tanstack/react-router'

import { PricingPage } from '#/features/marketing/components/pricing-page.tsx'
import { SITE, buildSocialImageMeta } from '#/features/marketing/landing-content.ts'
import {
  PRICING_PAGE,
  buildPricingOfferCatalogJsonLd,
} from '#/features/marketing/pricing-content.ts'

export const Route = createFileRoute('/pricing')({
  head: () => ({
    meta: [
      { title: PRICING_PAGE.seoTitle },
      { name: 'description', content: PRICING_PAGE.seoDescription },
      { property: 'og:type', content: 'website' },
      { property: 'og:url', content: `${SITE.url}/pricing` },
      { property: 'og:title', content: PRICING_PAGE.seoTitle },
      { property: 'og:description', content: PRICING_PAGE.seoDescription },
      { property: 'og:site_name', content: SITE.name },
      ...buildSocialImageMeta(),
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:title', content: PRICING_PAGE.seoTitle },
      { name: 'twitter:description', content: PRICING_PAGE.seoDescription },
    ],
    links: [{ rel: 'canonical', href: `${SITE.url}/pricing` }],
    scripts: [
      {
        type: 'application/ld+json',
        children: JSON.stringify(buildPricingOfferCatalogJsonLd()),
      },
    ],
  }),
  component: PricingRoute,
})

function PricingRoute() {
  return <PricingPage />
}
