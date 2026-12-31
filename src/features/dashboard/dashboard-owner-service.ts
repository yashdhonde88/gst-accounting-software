import Decimal from 'decimal.js'

import {
  buildPayablesAgeing,
  buildReceivablesAgeing,
} from '#/features/accounting/ageing-service.ts'
import { buildAttentionQueue } from '#/features/dashboard/attention-queue.ts'
import {
  getDashboardSummary,
  listDashboardSummariesBetween,
} from '#/features/dashboard/dashboard-summary-service.ts'
import { buildGstr3bReport } from '#/features/gst/gstr3b-report-service.ts'
import { buildGstDocuments } from '#/features/gst/gst-report-documents.ts'
import { parseItemBatches } from '#/features/inventory/item-batches.ts'
import {
  isAtOrBelowReorderLevel,
  toStockQuantity,
} from '#/features/inventory/low-stock.ts'

import type {
  AgeingBucketLabel,
  AgeingRow,
} from '#/features/accounting/ageing-service.ts'
import type { LedgerAccountRepository } from '#/features/accounting/chart-of-accounts.ts'
import type { LedgerPostingRepository } from '#/features/accounting/posting-engine.ts'
import type { Capability } from '#/features/companies/membership-service.ts'
import type {
  AttentionItem,
  LowStockSignal,
  OverduePartySignal,
} from '#/features/dashboard/attention-queue.ts'
import type { DashboardSummaryRepository } from '#/features/dashboard/dashboard-summary-service.ts'
import type { ExpenseRepository } from '#/features/expenses/expense-service.ts'
import type {
  ItemRecord,
  ItemRepository,
} from '#/features/inventory/item-service.ts'
import type { StockBalanceRepository } from '#/features/inventory/stock-movement-service.ts'
import type { PartyOpeningBalanceRepository } from '#/features/parties/party-opening-balance-service.ts'
import type { PartyRepository } from '#/features/parties/party-service.ts'
import type { PurchaseBillRepository } from '#/features/purchases/purchase-bill-service.ts'
import type { CreditDebitNoteRepository } from '#/features/returns/credit-debit-note-service.ts'
import type { SalesInvoiceRepository } from '#/features/sales/sales-invoice-service.ts'

import { localCalendarDate } from '#/lib/calendar-date.ts'

export type DueTodayItem = {
  id: string
  partyName: string
  documentNumber: string
  amount: string
  kind: 'receivable' | 'payable'
}

export type PartyBalance = {
  partyId: string
  partyName: string
  outstandingAmount: string
  overdueAmount: string
}

export type SetupProgress = {
  hasParty: boolean
  hasItem: boolean
  hasSale: boolean
}

export type OwnerDashboardSnapshot = {
  asOfDate: string
  today: {
    salesTotal: string
    purchaseTotal: string
    moneyIn: string
    moneyOut: string
    expensesTotal: string
    netCashFlow: string
  }
  balances: {
    cashBankBalance: string
    receivableTotal: string
    /** Part of `receivableTotal` already past its due date. */
    receivableOverdue: string
    payableTotal: string
    /** Part of `payableTotal` overdue or falling due within the next 7 days. */
    payableDueThisWeek: string
  }
  /** Largest customer balances, biggest first. Empty without `view_reports`. */
  topReceivables: Array<PartyBalance>
  /** Largest supplier balances, biggest first. Empty without `view_reports`. */
  topPayables: Array<PartyBalance>
  /** Which first steps this company has done, read from real records. */
  setup: SetupProgress
  trend: Array<{
    date: string
    sales: string
    purchases: string
  }>
  todayExpenses: Array<{
    id: string
    narration: string
    amount: string
  }>
  dueToday: {
    receivables: Array<DueTodayItem>
    payables: Array<DueTodayItem>
  }
  /** Report-grade detail; omitted for callers without the `view_reports` capability. */
  ageing?: {
    receivables: Record<AgeingBucketLabel, string>
    payables: Record<AgeingBucketLabel, string>
  }
  overdue: {
    invoiceCount: number
    billCount: number
  }
  monthCompare: {
    currentLabel: string
    previousLabel: string
    current: {
      salesTotal: string
      purchaseTotal: string
      expensesTotal: string
    }
    previous: {
      salesTotal: string
      purchaseTotal: string
      expensesTotal: string
    }
    change: {
      salesPercent: string
      purchasePercent: string
      expensesPercent: string
    }
  }
  /** Report-grade detail; omitted for callers without the `view_reports` capability. */
  gstMtd?: {
    periodStart: string
    periodEnd: string
    outwardTaxableValue: string
    outputGst: string
    inputGst: string
    netGstPayable: string
  }
  collection: {
    total: string
    cashTotal: string
    bankTotal: string
    expensesTotal: string
  }
  inventory: {
    total: string
    rawMaterial: string
    finishedGoods: string
    packagingMaterial: string
  }
  profitLoss: {
    totalIncome: string
    totalExpense: string
    netProfit: string
  }
  /** Ranked "needs attention" rows, already filtered to what this caller may see. */
  attention: Array<AttentionItem>
}

export type DashboardPeriod = 'daily' | 'monthly' | 'yearly' | 'custom'

export type OwnerDashboardOptions = {
  /**
   * When true, the caller receives financial figures (cash, sales, ageing, GST,
   * overdue counts). Defaults to false so a forgotten option cannot leak
   * report-grade data to `view`-only roles such as billing or inventory.
   */
  includeReports?: boolean
  /**
   * The caller's capabilities, used to filter the attention queue. Defaults to
   * none, so a caller that forgets to pass them gets an empty queue rather than
   * rows they may not be entitled to see.
   */
  capabilities?: ReadonlyArray<Capability>
  period?: DashboardPeriod
  customFrom?: string
  customTo?: string
}

export type OwnerDashboardDeps = {
  summaries: DashboardSummaryRepository
  invoices: SalesInvoiceRepository
  bills: PurchaseBillRepository
  parties: PartyRepository
  expenses: ExpenseRepository
  postings: LedgerPostingRepository
  ledgers: LedgerAccountRepository
  items: ItemRepository
  stockBalances: StockBalanceRepository
  notes: CreditDebitNoteRepository
  openingBalances?: PartyOpeningBalanceRepository
}

Decimal.set({ precision: 20, rounding: Decimal.ROUND_HALF_UP })

export { localCalendarDate }

export function addCalendarDays(date: string, delta: number) {
  const [year, month, day] = date.split('-').map(Number)
  const next = new Date(year, month - 1, day)
  next.setDate(next.getDate() + delta)
  return [
    next.getFullYear(),
    String(next.getMonth() + 1).padStart(2, '0'),
    String(next.getDate()).padStart(2, '0'),
  ].join('-')
}

export function monthStart(date: string) {
  const [year, month] = date.split('-')
  return `${year}-${month}-01`
}

export function previousMonthComparablePeriod(asOfDate: string) {
  const [year, month, day] = asOfDate.split('-').map(Number)
  const previousMonthAnchor = new Date(year, month - 2, 1)
  const previousYear = previousMonthAnchor.getFullYear()
  const previousMonth = previousMonthAnchor.getMonth() + 1
  const lastDayOfPreviousMonth = new Date(
    previousYear,
    previousMonth,
    0,
  ).getDate()
  const endDay = Math.min(day, lastDayOfPreviousMonth)

  return {
    start: `${previousYear}-${String(previousMonth).padStart(2, '0')}-01`,
    end: `${previousYear}-${String(previousMonth).padStart(2, '0')}-${String(endDay).padStart(2, '0')}`,
  }
}

function formatCompareLabel(start: string, end: string) {
  const startLabel = new Date(`${start}T12:00:00`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  })
  const endLabel = new Date(`${end}T12:00:00`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  })
  return `${startLabel} – ${endLabel}`
}

function sumSummariesInRange(
  rows: Array<{
    summaryDate: string
    salesTotal: string
    purchaseTotal: string
  }>,
  start: string,
  end: string,
) {
  let salesTotal = new Decimal(0)
  let purchaseTotal = new Decimal(0)

  for (const row of rows) {
    if (row.summaryDate < start || row.summaryDate > end) continue
    salesTotal = salesTotal.plus(row.salesTotal)
    purchaseTotal = purchaseTotal.plus(row.purchaseTotal)
  }

  return {
    salesTotal: salesTotal.toFixed(2),
    purchaseTotal: purchaseTotal.toFixed(2),
  }
}

function sumExpensesInRange(
  expenses: Array<{ expenseDate: string; amount: string }>,
  start: string,
  end: string,
) {
  return expenses
    .filter(
      (expense) => expense.expenseDate >= start && expense.expenseDate <= end,
    )
    .reduce((total, expense) => total.plus(expense.amount), new Decimal(0))
    .toFixed(2)
}

export function percentChange(current: string, previous: string) {
  const previousValue = new Decimal(previous)
  const currentValue = new Decimal(current)

  if (previousValue.eq(0)) {
    return currentValue.gt(0) ? '100.0' : '0.0'
  }

  return currentValue
    .minus(previousValue)
    .div(previousValue)
    .times(100)
    .toFixed(1)
}

function dateRangeEndingOn(endDate: string, days: number) {
  const dates: Array<string> = []

  for (let index = days - 1; index >= 0; index -= 1) {
    dates.push(addCalendarDays(endDate, -index))
  }

  return {
    startDate: dates[0] ?? endDate,
    endDate,
    dates,
  }
}

async function cashAccountIds(
  ledgers: LedgerAccountRepository,
  companyId: string,
) {
  const accounts = await ledgers.listByCompanyId(companyId)
  return new Set(
    accounts
      .filter(
        (account) =>
          account.systemKey === 'cash' || account.systemKey === 'bank',
      )
      .map((account) => account.id),
  )
}

async function computeCashFlowForDate(
  deps: Pick<OwnerDashboardDeps, 'postings' | 'ledgers'>,
  companyId: string,
  date: string,
) {
  const [entries, accountIds] = await Promise.all([
    deps.postings.listByCompanyId(companyId),
    cashAccountIds(deps.ledgers, companyId),
  ])

  let moneyIn = new Decimal(0)
  let moneyOut = new Decimal(0)

  for (const entry of entries) {
    if (entry.entryDate !== date) continue

    for (const line of entry.lines) {
      if (!accountIds.has(line.ledgerAccountId)) continue
      moneyIn = moneyIn.plus(line.debit)
      moneyOut = moneyOut.plus(line.credit)
    }
  }

  return {
    moneyIn: moneyIn.toFixed(2),
    moneyOut: moneyOut.toFixed(2),
  }
}

async function computePeriodCollectionAndProfitLoss(
  deps: Pick<OwnerDashboardDeps, 'postings' | 'ledgers'>,
  companyId: string,
  startDate: string,
  endDate: string,
) {
  const [entries, accounts] = await Promise.all([
    deps.postings.listByCompanyId(companyId),
    deps.ledgers.listByCompanyId(companyId),
  ])
  const cashIds = new Set(
    accounts
      .filter((account) => account.systemKey === 'cash')
      .map((account) => account.id),
  )
  const bankIds = new Set(
    accounts
      .filter((account) => account.systemKey === 'bank')
      .map((account) => account.id),
  )
  const incomeIds = new Set(
    accounts
      .filter((account) => account.accountType === 'income')
      .map((account) => account.id),
  )
  const expenseIds = new Set(
    accounts
      .filter((account) => account.accountType === 'expense')
      .map((account) => account.id),
  )

  let cashTotal = new Decimal(0)
  let bankTotal = new Decimal(0)
  let expensesTotal = new Decimal(0)
  let totalIncome = new Decimal(0)
  let totalExpense = new Decimal(0)

  for (const entry of entries) {
    if (entry.entryDate < startDate || entry.entryDate > endDate) continue

    for (const line of entry.lines) {
      if (cashIds.has(line.ledgerAccountId)) {
        cashTotal = cashTotal.plus(line.debit)
        expensesTotal = expensesTotal.plus(line.credit)
      } else if (bankIds.has(line.ledgerAccountId)) {
        bankTotal = bankTotal.plus(line.debit)
        expensesTotal = expensesTotal.plus(line.credit)
      }
      if (incomeIds.has(line.ledgerAccountId)) {
        totalIncome = totalIncome.plus(line.credit).minus(line.debit)
      } else if (expenseIds.has(line.ledgerAccountId)) {
        totalExpense = totalExpense.plus(line.debit).minus(line.credit)
      }
    }
  }

  return {
    collection: {
      total: cashTotal.plus(bankTotal).toFixed(2),
      cashTotal: cashTotal.toFixed(2),
      bankTotal: bankTotal.toFixed(2),
      expensesTotal: expensesTotal.toFixed(2),
    },
    profitLoss: {
      totalIncome: totalIncome.toFixed(2),
      totalExpense: totalExpense.toFixed(2),
      netProfit: totalIncome.minus(totalExpense).toFixed(2),
    },
  }
}

function computeItemStockValue(
  item: ItemRecord,
  balance: { quantity: string; value: string } | undefined,
): Decimal {
  const raw = item.alternateUnit.trim()
  if (raw.startsWith('[')) {
    const batches = parseItemBatches(item, balance?.quantity ?? '0')
    let batchValue = new Decimal(0)
    for (const batch of batches) {
      const qty = new Decimal(batch.stockQty || '0')
      const rate = new Decimal(batch.purchaseRate || item.purchaseRate || '0')
      if (qty.gt(0) && rate.gt(0)) {
        batchValue = batchValue.plus(qty.times(rate))
      }
    }
    if (batchValue.gt(0)) {
      return batchValue
    }
  }
  if (balance && new Decimal(balance.value || '0').gt(0)) {
    return new Decimal(balance.value)
  }
  const qty = new Decimal(balance?.quantity || '0')
  const rate = new Decimal(item.purchaseRate || '0')
  return qty.gt(0) && rate.gt(0) ? qty.times(rate) : new Decimal(0)
}

async function computeInventoryBreakdown(
  deps: Pick<OwnerDashboardDeps, 'items' | 'stockBalances'>,
  companyId: string,
) {
  const [items, balances] = await Promise.all([
    deps.items.listByCompanyId(companyId),
    deps.stockBalances.listBalancesByCompany(companyId),
  ])
  const balanceByItemId = new Map(
    balances.map((balance) => [balance.itemId, balance]),
  )

  let rawMaterial = new Decimal(0)
  let finishedGoods = new Decimal(0)
  let packagingMaterial = new Decimal(0)

  for (const item of items) {
    const value = computeItemStockValue(item, balanceByItemId.get(item.id))
    if (value.lte(0)) continue
    if (item.conversionFactor === 'Finished Goods') {
      finishedGoods = finishedGoods.plus(value)
    } else if (item.conversionFactor === 'Packaging Material') {
      packagingMaterial = packagingMaterial.plus(value)
    } else {
      rawMaterial = rawMaterial.plus(value)
    }
  }

  return {
    total: rawMaterial.plus(finishedGoods).plus(packagingMaterial).toFixed(2),
    rawMaterial: rawMaterial.toFixed(2),
    finishedGoods: finishedGoods.toFixed(2),
    packagingMaterial: packagingMaterial.toFixed(2),
  }
}

async function computeCashBankBalance(
  deps: Pick<OwnerDashboardDeps, 'postings' | 'ledgers'>,
  companyId: string,
) {
  const [entries, accountIds] = await Promise.all([
    deps.postings.listByCompanyId(companyId),
    cashAccountIds(deps.ledgers, companyId),
  ])

  let balance = new Decimal(0)

  for (const entry of entries) {
    for (const line of entry.lines) {
      if (!accountIds.has(line.ledgerAccountId)) continue
      balance = balance.plus(line.debit).minus(line.credit)
    }
  }

  return balance.toFixed(2)
}

function sumOutstanding(rows: Array<{ outstandingAmount: string }>) {
  return rows
    .reduce((total, row) => total.plus(row.outstandingAmount), new Decimal(0))
    .toFixed(2)
}

/**
 * Collapses ageing rows into one overdue position per party. Rows that are not
 * yet past due are dropped entirely, so a party whose documents are all within
 * terms produces no signal.
 */
export function rollUpOverdueParties(
  rows: ReadonlyArray<AgeingRow>,
): Array<OverduePartySignal> {
  const byParty = new Map<
    string,
    { signal: OverduePartySignal; outstanding: Decimal }
  >()

  for (const row of rows) {
    if (row.daysPastDue <= 0) continue

    const existing = byParty.get(row.partyId)
    if (!existing) {
      byParty.set(row.partyId, {
        signal: {
          partyId: row.partyId,
          partyName: row.partyName,
          documentCount: 1,
          outstandingAmount: new Decimal(row.outstandingAmount).toFixed(2),
          maxDaysPastDue: row.daysPastDue,
        },
        outstanding: new Decimal(row.outstandingAmount),
      })
      continue
    }

    existing.outstanding = existing.outstanding.plus(row.outstandingAmount)
    existing.signal.documentCount += 1
    existing.signal.outstandingAmount = existing.outstanding.toFixed(2)
    existing.signal.maxDaysPastDue = Math.max(
      existing.signal.maxDaysPastDue,
      row.daysPastDue,
    )
  }

  return [...byParty.values()].map((entry) => entry.signal)
}

const TOP_PARTY_LIMIT = 5

/** Outstanding per party across all their open documents, biggest first. */
export function topPartyBalances(
  rows: ReadonlyArray<AgeingRow>,
): Array<PartyBalance> {
  const byParty = new Map<
    string,
    { partyName: string; outstanding: Decimal; overdue: Decimal }
  >()

  for (const row of rows) {
    const entry = byParty.get(row.partyId) ?? {
      partyName: row.partyName,
      outstanding: new Decimal(0),
      overdue: new Decimal(0),
    }
    entry.outstanding = entry.outstanding.plus(row.outstandingAmount)
    if (row.daysPastDue > 0) {
      entry.overdue = entry.overdue.plus(row.outstandingAmount)
    }
    byParty.set(row.partyId, entry)
  }

  return [...byParty.entries()]
    .filter(([, entry]) => entry.outstanding.gt(0))
    .sort(([, left], [, right]) =>
      right.outstanding.comparedTo(left.outstanding),
    )
    .slice(0, TOP_PARTY_LIMIT)
    .map(([partyId, entry]) => ({
      partyId,
      partyName: entry.partyName,
      outstandingAmount: entry.outstanding.toFixed(2),
      overdueAmount: entry.overdue.toFixed(2),
    }))
}

async function buildSetupProgress(
  deps: Pick<OwnerDashboardDeps, 'parties' | 'items' | 'invoices'>,
  companyId: string,
): Promise<SetupProgress> {
  const [parties, items, invoices] = await Promise.all([
    deps.parties.listByCompanyId(companyId),
    deps.items.listByCompanyId(companyId),
    deps.invoices.listByCompanyId(companyId),
  ])
  return {
    hasParty: parties.length > 0,
    hasItem: items.length > 0,
    hasSale: invoices.some((invoice) => invoice.status !== 'cancelled'),
  }
}

/**
 * Items at or below their reorder level, read from the stock-movement-derived
 * balance table. An item with no reorder level carries no threshold and so no
 * signal; emitting one would flood the queue with every item in the catalogue.
 */
export async function buildLowStockSignals(
  deps: Pick<OwnerDashboardDeps, 'items' | 'stockBalances'>,
  companyId: string,
): Promise<Array<LowStockSignal>> {
  const [items, balances] = await Promise.all([
    deps.items.listByCompanyId(companyId),
    deps.stockBalances.listBalancesByCompany(companyId),
  ])

  const quantityByItem = new Map<string, Decimal>()
  for (const balance of balances) {
    quantityByItem.set(
      balance.itemId,
      (quantityByItem.get(balance.itemId) ?? new Decimal(0)).plus(
        toStockQuantity(balance.quantity),
      ),
    )
  }

  return items.flatMap((item) => {
    const availableQuantity = quantityByItem.get(item.id) ?? new Decimal(0)
    const isLow = isAtOrBelowReorderLevel({
      quantity: availableQuantity.toString(),
      reorderLevel: item.reorderLevel,
      tracksInventory: item.tracksInventory,
    })
    if (!isLow) return []

    return [
      {
        itemId: item.id,
        itemName: item.name,
        availableQuantity: availableQuantity.toNumber(),
        reorderLevel: toStockQuantity(item.reorderLevel).toNumber(),
      },
    ]
  })
}

function emptyFinancialSnapshot(
  asOfDate: string,
  attention: Array<AttentionItem>,
  setup: SetupProgress,
): OwnerDashboardSnapshot {
  const trendRange = dateRangeEndingOn(asOfDate, 7)
  const currentMonthStart = monthStart(asOfDate)
  const previousPeriod = previousMonthComparablePeriod(asOfDate)
  const zeroTotals = {
    salesTotal: '0.00',
    purchaseTotal: '0.00',
    expensesTotal: '0.00',
  }

  return {
    asOfDate,
    today: {
      salesTotal: '0.00',
      purchaseTotal: '0.00',
      moneyIn: '0.00',
      moneyOut: '0.00',
      expensesTotal: '0.00',
      netCashFlow: '0.00',
    },
    balances: {
      cashBankBalance: '0.00',
      receivableTotal: '0.00',
      receivableOverdue: '0.00',
      payableTotal: '0.00',
      payableDueThisWeek: '0.00',
    },
    topReceivables: [],
    topPayables: [],
    setup,
    trend: trendRange.dates.map((date) => ({
      date,
      sales: '0.00',
      purchases: '0.00',
    })),
    todayExpenses: [],
    dueToday: { receivables: [], payables: [] },
    overdue: { invoiceCount: 0, billCount: 0 },
    monthCompare: {
      currentLabel: formatCompareLabel(currentMonthStart, asOfDate),
      previousLabel: formatCompareLabel(
        previousPeriod.start,
        previousPeriod.end,
      ),
      current: zeroTotals,
      previous: zeroTotals,
      change: {
        salesPercent: '0.00',
        purchasePercent: '0.00',
        expensesPercent: '0.00',
      },
    },
    collection: {
      total: '0.00',
      cashTotal: '0.00',
      bankTotal: '0.00',
      expensesTotal: '0.00',
    },
    inventory: {
      total: '0.00',
      rawMaterial: '0.00',
      finishedGoods: '0.00',
      packagingMaterial: '0.00',
    },
    profitLoss: {
      totalIncome: '0.00',
      totalExpense: '0.00',
      netProfit: '0.00',
    },
    attention,
  }
}

function resolveSnapshotPeriod(
  asOfDate: string,
  period: DashboardPeriod,
  customFrom?: string,
  customTo?: string,
): {
  currentStart: string
  currentEnd: string
  previousStart: string
  previousEnd: string
} {
  if (period === 'daily') {
    const prevDay = addCalendarDays(asOfDate, -1)
    return {
      currentStart: asOfDate,
      currentEnd: asOfDate,
      previousStart: prevDay,
      previousEnd: prevDay,
    }
  }

  if (period === 'yearly') {
    const year = Number(asOfDate.slice(0, 4)) || new Date().getFullYear()
    const prevYear = year - 1
    return {
      currentStart: `${year}-01-01`,
      currentEnd: `${year}-12-31`,
      previousStart: `${prevYear}-01-01`,
      previousEnd: `${prevYear}-12-31`,
    }
  }

  if (period === 'custom') {
    const rawFrom = customFrom?.trim() || asOfDate
    const rawTo = customTo?.trim() || asOfDate
    const currentStart = rawFrom <= rawTo ? rawFrom : rawTo
    const currentEnd = rawFrom <= rawTo ? rawTo : rawFrom
    const startMs = Date.parse(`${currentStart}T12:00:00Z`)
    const endMs = Date.parse(`${currentEnd}T12:00:00Z`)
    const spanDays =
      Number.isFinite(startMs) && Number.isFinite(endMs)
        ? Math.max(0, Math.round((endMs - startMs) / 86_400_000))
        : 0
    const previousEnd = addCalendarDays(currentStart, -1)
    const previousStart = addCalendarDays(previousEnd, -spanDays)
    return {
      currentStart,
      currentEnd,
      previousStart,
      previousEnd,
    }
  }

  const prev = previousMonthComparablePeriod(asOfDate)
  return {
    currentStart: monthStart(asOfDate),
    currentEnd: asOfDate,
    previousStart: prev.start,
    previousEnd: prev.end,
  }
}

export async function getOwnerDashboardSnapshot(
  deps: OwnerDashboardDeps,
  companyId: string,
  asOfDate: string,
  companyStateCode: string,
  options: OwnerDashboardOptions = {},
): Promise<OwnerDashboardSnapshot> {
  const includeReports = options.includeReports ?? false
  const capabilities = options.capabilities ?? []
  const period = options.period ?? 'monthly'

  // Operational callers (billing / inventory) keep the attention queue — low
  // stock and similar — but never receive company financials.
  if (!includeReports) {
    const [lowStock, setup] = await Promise.all([
      buildLowStockSignals(deps, companyId),
      buildSetupProgress(deps, companyId),
    ])
    return emptyFinancialSnapshot(
      asOfDate,
      buildAttentionQueue({
        asOf: asOfDate,
        capabilities,
        lowStock,
      }),
      setup,
    )
  }

  const periodWindow = resolveSnapshotPeriod(
    asOfDate,
    period,
    options.customFrom,
    options.customTo,
  )
  const trendRange =
    period === 'custom'
      ? (() => {
          const dates: Array<string> = []
          let cursor = periodWindow.currentStart
          while (cursor <= periodWindow.currentEnd && dates.length < 31) {
            dates.push(cursor)
            cursor = addCalendarDays(cursor, 1)
          }
          return {
            startDate: dates[0] ?? periodWindow.currentStart,
            endDate: dates[dates.length - 1] ?? periodWindow.currentEnd,
            dates,
          }
        })()
      : dateRangeEndingOn(asOfDate, 7)

  const summaryFetchStart =
    periodWindow.previousStart < periodWindow.currentStart
      ? periodWindow.previousStart
      : periodWindow.currentStart
  const summaryFetchEnd =
    periodWindow.currentEnd > periodWindow.previousEnd
      ? periodWindow.currentEnd
      : periodWindow.previousEnd

  const [
    todaySummary,
    trendRows,
    monthSummaryRows,
    invoices,
    bills,
    parties,
    expenseRows,
    cashFlow,
    periodMetrics,
    inventoryBreakdown,
    cashBankBalance,
    receivablesAgeing,
    payablesAgeing,
    gstDocuments,
    lowStock,
    items,
  ] = await Promise.all([
    getDashboardSummary(deps.summaries, companyId, asOfDate),
    listDashboardSummariesBetween(
      deps.summaries,
      companyId,
      trendRange.startDate,
      trendRange.endDate,
    ),
    listDashboardSummariesBetween(
      deps.summaries,
      companyId,
      summaryFetchStart,
      summaryFetchEnd,
    ),
    deps.invoices.listByCompanyId(companyId),
    deps.bills.listByCompanyId(companyId),
    deps.parties.listByCompanyId(companyId),
    deps.expenses.listByCompanyId(companyId),
    computeCashFlowForDate(deps, companyId, asOfDate),
    computePeriodCollectionAndProfitLoss(
      deps,
      companyId,
      periodWindow.currentStart,
      periodWindow.currentEnd,
    ),
    computeInventoryBreakdown(deps, companyId),
    computeCashBankBalance(deps, companyId),
    buildReceivablesAgeing(
      {
        invoices: deps.invoices,
        parties: deps.parties,
        openingBalances: deps.openingBalances,
      },
      companyId,
      new Date(`${asOfDate}T12:00:00`),
    ),
    buildPayablesAgeing(
      {
        bills: deps.bills,
        parties: deps.parties,
        openingBalances: deps.openingBalances,
      },
      companyId,
      new Date(`${asOfDate}T12:00:00`),
    ),
    buildGstDocuments({
      companyId,
      companyStateCode,
      invoices: deps.invoices,
      bills: deps.bills,
      parties: deps.parties,
      notes: deps.notes,
      expenses: deps.expenses,
    }),
    buildLowStockSignals(deps, companyId),
    deps.items.listByCompanyId(companyId),
  ])

  const phoneByParty = new Map(
    parties.map((party) => [party.id, party.contactPhone?.trim() ?? '']),
  )
  const withPhone = (signals: Array<OverduePartySignal>) =>
    signals.map((signal) => {
      const phone = phoneByParty.get(signal.partyId)
      return phone ? { ...signal, contactPhone: phone } : signal
    })
  const payableDueBy = addCalendarDays(asOfDate, 6)

  const partyNameById = new Map(parties.map((party) => [party.id, party.name]))
  const trendByDate = new Map(trendRows.map((row) => [row.summaryDate, row]))
  const todayExpenses = expenseRows
    .filter((expense) => expense.expenseDate === asOfDate)
    .map((expense) => ({
      id: expense.id,
      narration: expense.narration,
      amount: expense.amount,
    }))
  const expensesTotal = todayExpenses
    .reduce((total, expense) => total.plus(expense.amount), new Decimal(0))
    .toFixed(2)

  const openInvoices = invoices.filter(
    (invoice) =>
      invoice.status !== 'cancelled' &&
      new Decimal(invoice.outstandingAmount).gt(0),
  )
  const openBills = bills.filter((bill) =>
    new Decimal(bill.outstandingAmount).gt(0),
  )

  const dueTodayReceivables = openInvoices
    .filter((invoice) => invoice.dueDate === asOfDate)
    .map((invoice) => ({
      id: invoice.id,
      partyName: partyNameById.get(invoice.customerId) ?? 'Customer',
      documentNumber: invoice.invoiceNumber,
      amount: invoice.outstandingAmount,
      kind: 'receivable' as const,
    }))
  const dueTodayPayables = openBills
    .filter((bill) => bill.dueDate === asOfDate)
    .map((bill) => ({
      id: bill.id,
      partyName: partyNameById.get(bill.supplierId) ?? 'Supplier',
      documentNumber: bill.supplierBillNumber,
      amount: bill.outstandingAmount,
      kind: 'payable' as const,
    }))

  const netCashFlow = new Decimal(cashFlow.moneyIn)
    .minus(cashFlow.moneyOut)
    .toFixed(2)

  const currentMonthTotals = sumSummariesInRange(
    monthSummaryRows,
    periodWindow.currentStart,
    periodWindow.currentEnd,
  )
  const previousMonthTotals = sumSummariesInRange(
    monthSummaryRows,
    periodWindow.previousStart,
    periodWindow.previousEnd,
  )
  const currentMonthExpenses = sumExpensesInRange(
    expenseRows,
    periodWindow.currentStart,
    periodWindow.currentEnd,
  )
  const previousMonthExpenses = sumExpensesInRange(
    expenseRows,
    periodWindow.previousStart,
    periodWindow.previousEnd,
  )
  const currentLabel = formatCompareLabel(
    periodWindow.currentStart,
    periodWindow.currentEnd,
  )
  const gstMtd = buildGstr3bReport({
    companyId,
    periodStart: periodWindow.currentStart,
    periodEnd: periodWindow.currentEnd,
    documents: gstDocuments,
  })

  /**
   * `filingDueDate` is deliberately omitted: the company carries no
   * filing-frequency field yet, so there is no honest way to derive one, and
   * the ranking module keeps GST at its floor without it.
   */
  const attention = buildAttentionQueue({
    asOf: asOfDate,
    capabilities,
    lowStock,
    overdueReceivables: withPhone(rollUpOverdueParties(receivablesAgeing.rows)),
    overduePayables: withPhone(rollUpOverdueParties(payablesAgeing.rows)),
    gst: {
      netPayableAmount: gstMtd.cashPayable,
      periodLabel: currentLabel,
    },
  })

  return {
    asOfDate,
    today: {
      salesTotal: todaySummary.salesTotal,
      purchaseTotal: todaySummary.purchaseTotal,
      moneyIn: cashFlow.moneyIn,
      moneyOut: cashFlow.moneyOut,
      expensesTotal,
      netCashFlow,
    },
    balances: {
      cashBankBalance,
      receivableTotal: sumOutstanding(openInvoices),
      receivableOverdue: sumOutstanding(
        receivablesAgeing.rows.filter((row) => row.daysPastDue > 0),
      ),
      payableTotal: sumOutstanding(openBills),
      payableDueThisWeek: sumOutstanding(
        openBills.filter((bill) => bill.dueDate <= payableDueBy),
      ),
    },
    topReceivables: topPartyBalances(receivablesAgeing.rows),
    topPayables: topPartyBalances(payablesAgeing.rows),
    setup: {
      hasParty: parties.length > 0,
      hasItem: items.length > 0,
      hasSale: invoices.some((invoice) => invoice.status !== 'cancelled'),
    },
    trend: trendRange.dates.map((date) => {
      const row = trendByDate.get(date)
      return {
        date,
        sales: row?.salesTotal ?? '0.00',
        purchases: row?.purchaseTotal ?? '0.00',
      }
    }),
    todayExpenses,
    dueToday: {
      receivables: dueTodayReceivables,
      payables: dueTodayPayables,
    },
    ageing: {
      receivables: receivablesAgeing.bucketTotals,
      payables: payablesAgeing.bucketTotals,
    },
    overdue: {
      invoiceCount: receivablesAgeing.rows.filter((row) => row.daysPastDue > 0)
        .length,
      billCount: payablesAgeing.rows.filter((row) => row.daysPastDue > 0)
        .length,
    },
    monthCompare: {
      currentLabel,
      previousLabel: formatCompareLabel(
        periodWindow.previousStart,
        periodWindow.previousEnd,
      ),
      current: {
        salesTotal: currentMonthTotals.salesTotal,
        purchaseTotal: currentMonthTotals.purchaseTotal,
        expensesTotal: currentMonthExpenses,
      },
      previous: {
        salesTotal: previousMonthTotals.salesTotal,
        purchaseTotal: previousMonthTotals.purchaseTotal,
        expensesTotal: previousMonthExpenses,
      },
      change: {
        salesPercent: percentChange(
          currentMonthTotals.salesTotal,
          previousMonthTotals.salesTotal,
        ),
        purchasePercent: percentChange(
          currentMonthTotals.purchaseTotal,
          previousMonthTotals.purchaseTotal,
        ),
        expensesPercent: percentChange(
          currentMonthExpenses,
          previousMonthExpenses,
        ),
      },
    },
    gstMtd: {
      periodStart: gstMtd.periodStart,
      periodEnd: gstMtd.periodEnd,
      outwardTaxableValue: gstMtd.outwardTaxableValue,
      outputGst: gstMtd.outputGst,
      inputGst: gstMtd.inputGst,
      netGstPayable: gstMtd.netGstPayable,
    },
    collection: periodMetrics.collection,
    inventory: inventoryBreakdown,
    profitLoss: periodMetrics.profitLoss,
    attention,
  }
}
