import * as React from 'react'
import { Link } from '@tanstack/react-router'
import {
  ArrowDownIcon,
  ArrowRightIcon,
  Building2Icon,
  CheckIcon,
  FileTextIcon,
  MinusIcon,
  PlusCircleIcon,
  ScanTextIcon,
  UsersIcon,
} from 'lucide-react'

import { Badge } from '#/components/ui/badge.tsx'
import { Button } from '#/components/ui/button.tsx'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '#/components/ui/card.tsx'
import { Switch } from '#/components/ui/switch.tsx'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#/components/ui/table.tsx'
import { LandingCta } from '#/features/marketing/components/landing-cta.tsx'
import { LandingFaq } from '#/features/marketing/components/landing-faq.tsx'
import { LandingFooter } from '#/features/marketing/components/landing-footer.tsx'
import { LandingHeader } from '#/features/marketing/components/landing-header.tsx'
import {
  COMPARISON_FILTER_TABS,
  PRICING_ADDONS,
  PRICING_COMPARISON_CATEGORIES,
  PRICING_FAQ,
  PRICING_PAGE,
  PRICING_PLANS,
  formatInrPrice,
  getPlanDisplayPrice,
} from '#/features/marketing/pricing-content.ts'
import type {
  BillingCycle,
  ComparisonCategoryId,
  ComparisonCell,
  PricingPlan,
} from '#/features/marketing/pricing-content.ts'
import { cn } from '#/lib/utils.ts'

function ComparisonValue({ value }: { value: ComparisonCell }) {
  if (value === true) {
    return (
      <span
        aria-label="Included"
        className="inline-flex size-7 items-center justify-center rounded-full bg-money-in/15 text-money-in"
      >
        <CheckIcon className="size-4" strokeWidth={2.5} />
      </span>
    )
  }

  if (value === false) {
    return (
      <span
        aria-label="Not included"
        className="inline-flex size-7 items-center justify-center rounded-full bg-muted text-muted-foreground"
      >
        <MinusIcon className="size-3.5" strokeWidth={2.5} />
      </span>
    )
  }

  return (
    <span className="text-xs font-medium text-foreground sm:text-sm">
      {value}
    </span>
  )
}

function PlanCard({
  plan,
  cycle,
}: {
  plan: PricingPlan
  cycle: BillingCycle
}) {
  const price = getPlanDisplayPrice(plan, cycle)
  const billingNote =
    cycle === 'yearly' ? plan.billedNoteYearly : plan.billedNoteMonthly

  return (
    <Card
      className={cn(
        'relative flex h-full flex-col justify-between transition-shadow',
        plan.popular && 'ring-2 ring-primary',
      )}
      size="hero"
    >
      <div className="flex flex-col gap-5">
        <CardHeader className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-lg font-semibold">{plan.name}</CardTitle>
            {plan.badge ? (
              <Badge variant={plan.popular ? 'default' : 'money-in'}>
                {plan.badge}
              </Badge>
            ) : null}
          </div>
          <CardDescription className="min-h-10 text-sm">
            {plan.tagline}
          </CardDescription>
        </CardHeader>

        <CardContent className="flex flex-col gap-5">
          <div className="flex flex-col gap-1 border-b border-border/70 pb-4">
            <div className="flex items-baseline gap-1.5">
              <span className="font-heading text-4xl font-semibold tracking-tight tabular-nums">
                ₹{formatInrPrice(price)}
              </span>
              <span className="text-xs text-muted-foreground">/ month</span>
            </div>
            <p className="text-xs text-muted-foreground">{billingNote}</p>
          </div>

          <Button
            asChild
            className="w-full"
            size="lg"
            variant={plan.popular ? 'default' : 'outline'}
          >
            <Link to={plan.cta.to}>
              {plan.cta.label}
              <ArrowRightIcon data-icon="inline-end" />
            </Link>
          </Button>

          <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted/40 p-3 text-xs">
            <div className="flex items-center gap-1.5 text-foreground">
              <UsersIcon className="size-3.5 shrink-0 text-primary" />
              <span className="truncate">{plan.usersIncluded}</span>
            </div>
            <div className="flex items-center gap-1.5 text-foreground">
              <Building2Icon className="size-3.5 shrink-0 text-primary" />
              <span className="truncate">{plan.branchesIncluded}</span>
            </div>
            <div className="flex items-center gap-1.5 text-foreground">
              <FileTextIcon className="size-3.5 shrink-0 text-primary" />
              <span className="truncate">{plan.invoicesPerYear}</span>
            </div>
            <div className="flex items-center gap-1.5 text-foreground">
              <ScanTextIcon className="size-3.5 shrink-0 text-primary" />
              <span className="truncate">{plan.autoScansPerMonth}</span>
            </div>
          </div>

          <ul className="flex flex-col gap-2 text-sm text-foreground">
            {plan.highlights.map((feature, index) => {
              const isLead = index === 0 && feature.startsWith('Everything in')
              return (
                <li
                  className={cn(
                    'flex items-start gap-2',
                    isLead && 'font-medium text-muted-foreground',
                  )}
                  key={feature}
                >
                  {!isLead ? (
                    <CheckIcon
                      className="mt-0.5 size-4 shrink-0 text-money-in"
                      strokeWidth={2.5}
                    />
                  ) : null}
                  <span>{feature}</span>
                </li>
              )
            })}
          </ul>
        </CardContent>
      </div>

      <CardFooter className="border-t border-border/60 pt-3">
        <a
          className="inline-flex items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline"
          href="#compare-plans"
        >
          See full feature breakdown
          <ArrowDownIcon className="size-3" />
        </a>
      </CardFooter>
    </Card>
  )
}

export function PricingPage() {
  const [billingCycle, setBillingCycle] =
    React.useState<BillingCycle>('yearly')
  const [categoryFilter, setCategoryFilter] =
    React.useState<ComparisonCategoryId>('all')

  const visibleCategories = React.useMemo(() => {
    if (categoryFilter === 'all') {
      return PRICING_COMPARISON_CATEGORIES
    }
    return PRICING_COMPARISON_CATEGORIES.filter(
      (category) => category.id === categoryFilter,
    )
  }, [categoryFilter])

  return (
    <div className="min-h-screen bg-background text-foreground">
      <LandingHeader />

      <main data-ui="chrome">
        <section className="relative overflow-hidden border-b border-border/60">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,oklch(0.94_0.02_95),transparent_60%),linear-gradient(180deg,var(--shell-canvas),var(--background)_75%)]"
          />
          <div className="relative mx-auto flex max-w-6xl flex-col items-center gap-6 px-4 pt-12 pb-12 text-center md:pt-16 md:pb-16">
            <Badge variant="outline">India Edition · INR Pricing</Badge>
            <h1 className="max-w-3xl font-heading text-3xl font-semibold tracking-tight text-balance md:text-5xl">
              {PRICING_PAGE.title}
            </h1>
            <p className="max-w-2xl text-base text-pretty text-muted-foreground md:text-lg">
              {PRICING_PAGE.subtitle}
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3 rounded-full border border-border bg-card px-4 py-2 shadow-(--elevation-1)">
              <button
                aria-pressed={billingCycle === 'monthly'}
                className={cn(
                  'rounded-full px-3 py-1 text-xs font-medium transition-colors',
                  billingCycle === 'monthly'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
                onClick={() => setBillingCycle('monthly')}
                type="button"
              >
                Monthly
              </button>
              <Switch
                aria-label="Toggle annual billing"
                checked={billingCycle === 'yearly'}
                onCheckedChange={(checked) =>
                  setBillingCycle(checked ? 'yearly' : 'monthly')
                }
              />
              <button
                aria-pressed={billingCycle === 'yearly'}
                className={cn(
                  'flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium transition-colors',
                  billingCycle === 'yearly'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
                onClick={() => setBillingCycle('yearly')}
                type="button"
              >
                <span>Yearly</span>
                <Badge variant="money-in">{PRICING_PAGE.annualBadge}</Badge>
              </button>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-12 md:py-16">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {PRICING_PLANS.map((plan) => (
              <PlanCard cycle={billingCycle} key={plan.id} plan={plan} />
            ))}
          </div>

          <div className="mt-8 flex flex-col items-center justify-between gap-4 rounded-lg border border-border/70 bg-muted/30 px-4 py-3 text-xs text-muted-foreground sm:flex-row">
            <span>{PRICING_PAGE.taxNote}</span>
            <div className="flex flex-wrap items-center gap-4">
              <a
                className="font-medium text-foreground underline-offset-4 hover:underline"
                href="#add-ons"
              >
                Explore modular add-ons
              </a>
              <a
                className="font-medium text-foreground underline-offset-4 hover:underline"
                href="#compare-plans"
              >
                Compare all features
              </a>
            </div>
          </div>
        </section>

        <section
          className="scroll-mt-20 border-y border-border/70 bg-muted/30"
          id="add-ons"
        >
          <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-14 md:py-20">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <div className="flex max-w-2xl flex-col gap-2">
                <span className="text-xs font-medium tracking-wide text-primary uppercase">
                  Flexible Add-ons
                </span>
                <h2 className="font-heading text-2xl font-semibold tracking-tight md:text-3xl">
                  Scale users, branches, and scans when you need them
                </h2>
                <p className="text-sm text-muted-foreground md:text-base">
                  Keep your current plan and add capacity only for what your
                  team uses.
                </p>
              </div>
              <Button asChild variant="outline">
                <Link to="/contact">
                  Ask about custom add-ons
                  <ArrowRightIcon data-icon="inline-end" />
                </Link>
              </Button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {PRICING_ADDONS.map((addon) => (
                <Card key={addon.id} size="sm">
                  <CardHeader className="flex flex-col gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                        <PlusCircleIcon className="size-4 shrink-0 text-primary" />
                        <span>{addon.name}</span>
                      </CardTitle>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <span className="font-heading text-lg font-semibold text-foreground tabular-nums">
                        {addon.priceLabel}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        {addon.billingNote}
                      </span>
                    </div>
                  </CardHeader>
                  <CardContent className="flex flex-1 flex-col justify-between gap-3">
                    <p className="text-xs text-muted-foreground">
                      {addon.description}
                    </p>
                    <div>
                      <Badge variant="outline">{addon.eligibility}</Badge>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>

        <section
          className="scroll-mt-20 mx-auto max-w-6xl px-4 py-14 md:py-20"
          id="compare-plans"
        >
          <div className="flex flex-col gap-6">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <div className="flex max-w-2xl flex-col gap-2">
                <h2 className="font-heading text-2xl font-semibold tracking-tight md:text-3xl">
                  Compare plans side by side
                </h2>
                <p className="text-sm text-muted-foreground md:text-base">
                  Every plan includes double-entry accounting, multi-company
                  workspaces, and Indian GST tax splits.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {COMPARISON_FILTER_TABS.map((tab) => (
                  <Button
                    key={tab.id}
                    onClick={() => setCategoryFilter(tab.id)}
                    size="sm"
                    type="button"
                    variant={categoryFilter === tab.id ? 'default' : 'outline'}
                  >
                    {tab.label}
                  </Button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto rounded-[var(--radius-hero)] border border-border/60 bg-card shadow-(--elevation-2)">
              <Table className="min-w-[60rem]">
                <TableHeader>
                  <TableRow className="border-border/50 hover:bg-transparent">
                    <TableHead className="sticky left-0 z-10 min-w-56 bg-card px-4 py-4 text-left text-xs font-semibold text-muted-foreground uppercase">
                      Feature
                    </TableHead>
                    {PRICING_PLANS.map((plan) => (
                      <TableHead
                        className={cn(
                          'min-w-28 px-3 py-4 text-center',
                          plan.popular && 'bg-primary/5',
                        )}
                        key={plan.id}
                      >
                        <div className="flex flex-col items-center gap-0.5">
                          <span className="font-heading text-sm font-semibold text-foreground">
                            {plan.name}
                          </span>
                          <span className="text-[11px] font-normal text-muted-foreground tabular-nums">
                            ₹{formatInrPrice(getPlanDisplayPrice(plan, billingCycle))}
                            /mo
                          </span>
                        </div>
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleCategories.map((category) => (
                    <React.Fragment key={category.id}>
                      <TableRow className="bg-muted/40 hover:bg-muted/40">
                        <TableCell
                          className="px-4 py-2.5 text-xs font-semibold tracking-wide text-foreground uppercase"
                          colSpan={PRICING_PLANS.length + 1}
                        >
                          {category.title}
                        </TableCell>
                      </TableRow>
                      {category.rows.map((row) => (
                        <TableRow
                          className="border-border/40 hover:bg-muted/20"
                          key={`${category.id}-${row.label}`}
                        >
                          <TableCell className="sticky left-0 z-10 bg-card px-4 py-3 text-xs font-medium text-foreground sm:text-sm">
                            {row.label}
                          </TableCell>
                          {row.values.map((value, colIndex) => {
                            const plan = PRICING_PLANS[colIndex]
                            return (
                              <TableCell
                                className={cn(
                                  'px-3 py-3 text-center align-middle',
                                  plan.popular && 'bg-primary/5',
                                )}
                                key={`${row.label}-${plan.id}`}
                              >
                                <ComparisonValue value={value} />
                              </TableCell>
                            )
                          })}
                        </TableRow>
                      ))}
                    </React.Fragment>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        </section>

        <LandingFaq
          id={PRICING_FAQ.id}
          items={PRICING_FAQ.items}
          title={PRICING_FAQ.title}
        />
        <LandingCta />
      </main>

      <LandingFooter />
    </div>
  )
}
