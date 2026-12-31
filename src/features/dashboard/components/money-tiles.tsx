import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import { Card, CardContent } from '#/components/ui/card.tsx'
import { CountUpNumber } from '#/components/ui/count-up.tsx'
import { Skeleton } from '#/components/ui/skeleton.tsx'
import { moneyTone } from '#/features/dashboard/money-tone.ts'
import { formatShortDate } from '#/lib/calendar-date.ts'
import { formatInr } from '#/lib/format-inr.ts'
import { cn } from '#/lib/utils.ts'

import type {
  DashboardPeriod,
  OwnerDashboardSnapshot,
} from '#/features/dashboard/dashboard-owner-service.ts'

type Tile = {
  key: string
  label: string
  value: string
  toneClassName: string
  footer: ReactNode
  to: string
  search?: { tab: 'ageing' | 'pl' }
}

const footerClassName = 'truncate text-xs text-muted-foreground'

function TileCard({ tile }: { tile: Tile }) {
  return (
    <Link
      className="group/tile rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
      search={tile.search}
      to={tile.to}
    >
      <Card className="h-full transition-shadow duration-(--duration-fast) group-hover/tile:shadow-(--elevation-2)">
        <CardContent className="flex min-w-0 flex-col gap-1.5">
          <span className="truncate text-xs font-medium text-muted-foreground">
            {tile.label}
          </span>
          <span
            className={cn(
              'truncate text-lg font-semibold tabular-nums sm:text-xl lg:text-2xl 2xl:text-3xl',
              moneyTone(tile.value, tile.toneClassName),
            )}
          >
            <CountUpNumber format={formatInr} value={Number(tile.value)} />
          </span>
          {tile.footer}
        </CardContent>
      </Card>
    </Link>
  )
}

/**
 * The four numbers an owner checks first: what they sold, what they are owed,
 * what they owe and what they hold. Each opens the screen behind it.
 */
export function MoneyTiles({
  snapshot,
  period = 'monthly',
  selectedDate,
  customFrom,
  customTo,
}: {
  snapshot: OwnerDashboardSnapshot | undefined
  period?: DashboardPeriod
  selectedDate?: string
  customFrom?: string
  customTo?: string
}) {
  if (!snapshot) {
    return (
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, index) => (
          <Card key={index}>
            <CardContent className="flex flex-col gap-2">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-6 w-28" />
              <Skeleton className="h-3 w-24" />
            </CardContent>
          </Card>
        ))}
      </div>
    )
  }

  const { balances, collection, inventory, profitLoss } = snapshot
  const dueSoon = Number(balances.payableDueThisWeek)
  const activeDate = selectedDate || snapshot.asOfDate
  const periodLabel =
    period === 'daily'
      ? formatShortDate(activeDate)
      : period === 'yearly'
        ? activeDate.slice(0, 4)
        : period === 'custom' && customFrom && customTo
          ? `${formatShortDate(customFrom)} – ${formatShortDate(customTo)}`
          : 'This month'

  const tiles: Array<Tile> = [
    {
      key: 'inventory',
      label: 'Total inventory value',
      value: inventory.total,
      toneClassName: 'text-foreground',
      to: '/app/inventory',
      footer: (
        <div className="mt-1 grid grid-cols-3 gap-2 border-t border-border/60 pt-2 text-xs">
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-muted-foreground">Raw</span>
            <span className="truncate font-medium tabular-nums text-foreground">
              {formatInr(inventory.rawMaterial)}
            </span>
          </div>
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-muted-foreground">Finish</span>
            <span className="truncate font-medium tabular-nums text-foreground">
              {formatInr(inventory.finishedGoods)}
            </span>
          </div>
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-muted-foreground">Packaging</span>
            <span className="truncate font-medium tabular-nums text-foreground">
              {formatInr(inventory.packagingMaterial)}
            </span>
          </div>
        </div>
      ),
    },
    {
      key: 'collection',
      label: `Total collection (${periodLabel})`,
      value: collection.total,
      toneClassName: 'text-money-in',
      to: '/app/accounts',
      footer: (
        <div className="mt-1 grid grid-cols-2 gap-2 border-t border-border/60 pt-2 text-xs">
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-muted-foreground">Cash</span>
            <span className="truncate font-medium tabular-nums text-foreground">
              {formatInr(collection.cashTotal)}
            </span>
          </div>
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-muted-foreground">Banks</span>
            <span className="truncate font-medium tabular-nums text-foreground">
              {formatInr(collection.bankTotal)}
            </span>
          </div>
        </div>
      ),
    },
    {
      key: 'payable',
      label: 'To pay',
      value: balances.payableTotal,
      toneClassName: 'text-money-out',
      to: '/app/reports',
      search: { tab: 'ageing' },
      footer:
        dueSoon > 0 ? (
          <span className="truncate text-xs font-medium text-warning">
            {formatInr(dueSoon)} due within 7 days
          </span>
        ) : (
          <span className={footerClassName}>Nothing due this week</span>
        ),
    },
    {
      key: 'banks',
      label: `Banks (${periodLabel})`,
      value: balances.cashBankBalance,
      toneClassName: 'text-foreground',
      to: '/app/accounts',
      footer: (
        <div className="mt-1 grid grid-cols-2 gap-2 border-t border-border/60 pt-2 text-xs">
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-muted-foreground">Income</span>
            <span className="truncate font-medium tabular-nums text-money-in">
              {formatInr(collection.total)}
            </span>
          </div>
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-muted-foreground">Expenses</span>
            <span className="truncate font-medium tabular-nums text-money-out">
              {formatInr(collection.expensesTotal)}
            </span>
          </div>
        </div>
      ),
    },
    {
      key: 'profit-loss',
      label: `Profit & loss (${periodLabel})`,
      value: profitLoss.netProfit,
      toneClassName:
        Number(profitLoss.netProfit) < 0 ? 'text-money-out' : 'text-money-in',
      to: '/app/reports',
      search: { tab: 'pl' },
      footer: (
        <div className="mt-1 grid grid-cols-2 gap-2 border-t border-border/60 pt-2 text-xs">
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-muted-foreground">Income</span>
            <span className="truncate font-medium tabular-nums text-money-in">
              {formatInr(profitLoss.totalIncome)}
            </span>
          </div>
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-muted-foreground">Expense</span>
            <span className="truncate font-medium tabular-nums text-money-out">
              {formatInr(profitLoss.totalExpense)}
            </span>
          </div>
        </div>
      ),
    },
  ]

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
      {tiles.map((tile) => (
        <TileCard key={tile.key} tile={tile} />
      ))}
    </div>
  )
}
