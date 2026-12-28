import Decimal from 'decimal.js'

import type { ItemRecord } from '#/features/inventory/item-service.ts'

export type ItemBatchRecord = {
  batchNo: string
  manufactureDate: string
  expiryDate: string
  purchaseRate?: string
  mrp: string
  saleRate: string
  textDiscountPercent: string
  retailDiscountPercent: string
  stockQty: string
}

function cleanPercent(value: string | undefined): string {
  const num = Number(value ?? 0)
  return Number.isFinite(num) && num > 0 ? String(value).trim() : '0'
}

function formatQty(value: Decimal): string {
  const num = value.toDecimalPlaces(3)
  return num.isInteger() ? num.toFixed(0) : num.toString()
}

export function parseItemBatches(
  item: Pick<
    ItemRecord,
    | 'alternateUnit'
    | 'manufactureDate'
    | 'expiryDate'
    | 'purchaseRate'
    | 'mrp'
    | 'saleRate'
    | 'discountPercent'
    | 'saleRateDiscount'
  >,
  fallbackStockQty = '0',
): Array<ItemBatchRecord> {
  const raw = item.alternateUnit.trim()
  if (raw.startsWith('[')) {
    try {
      const parsed = JSON.parse(raw) as unknown
      if (Array.isArray(parsed)) {
        const rows = parsed
          .filter(
            (entry): entry is Record<string, unknown> =>
              typeof entry === 'object' && entry !== null,
          )
          .map((entry) => ({
            batchNo: String(entry.batchNo ?? '').trim() || 'Default',
            manufactureDate: String(entry.manufactureDate ?? '').trim(),
            expiryDate: String(entry.expiryDate ?? '').trim(),
            purchaseRate:
              String(entry.purchaseRate ?? item.purchaseRate).trim() || '0.00',
            mrp: String(entry.mrp ?? item.mrp).trim() || '0.00',
            saleRate: String(entry.saleRate ?? item.saleRate).trim() || '0.00',
            textDiscountPercent: cleanPercent(
              typeof entry.textDiscountPercent === 'string'
                ? entry.textDiscountPercent
                : String(entry.textDiscountPercent ?? '0'),
            ),
            retailDiscountPercent: cleanPercent(
              typeof entry.retailDiscountPercent === 'string'
                ? entry.retailDiscountPercent
                : String(entry.retailDiscountPercent ?? '0'),
            ),
            stockQty: String(entry.stockQty ?? '0').trim() || '0',
          }))
        if (rows.length > 0) return rows
      }
    } catch {
      // Fall back to legacy single-batch fields if alternateUnit is not valid JSON.
    }
  }

  return [
    {
      batchNo: raw || 'Default',
      manufactureDate: item.manufactureDate ?? '',
      expiryDate: item.expiryDate ?? '',
      purchaseRate: item.purchaseRate || '0.00',
      mrp: item.mrp || '0.00',
      saleRate: item.saleRate || '0.00',
      textDiscountPercent: cleanPercent(item.discountPercent),
      retailDiscountPercent: cleanPercent(item.saleRateDiscount),
      stockQty: fallbackStockQty,
    },
  ]
}

export function serializeItemBatches(batches: Array<ItemBatchRecord>): string {
  return JSON.stringify(batches)
}

function parseExpirySortKey(expiryDate: string): number {
  const trimmed = expiryDate.trim()
  if (!trimmed) return Number.POSITIVE_INFINITY
  const parsed = Date.parse(trimmed)
  return Number.isFinite(parsed) ? parsed : Number.POSITIVE_INFINITY
}

/** Sorts batches by earliest expiry date first; batches without an expiry date come last. */
export function sortBatchesByExpiry(
  batches: ReadonlyArray<ItemBatchRecord>,
): Array<ItemBatchRecord> {
  return [...batches].sort(
    (a, b) =>
      parseExpirySortKey(a.expiryDate) - parseExpirySortKey(b.expiryDate),
  )
}

export function upsertPurchaseBatch(
  existing: Array<ItemBatchRecord>,
  incoming: ItemBatchRecord,
): Array<ItemBatchRecord> {
  const normalizedBatchNo = incoming.batchNo.trim() || 'Default'
  const cleanedExisting =
    normalizedBatchNo.toLowerCase() !== 'default'
      ? existing.filter(
          (entry) =>
            !(
              entry.batchNo.toLowerCase() === 'default' &&
              Number(entry.stockQty || 0) === 0
            ),
        )
      : existing
  const index = cleanedExisting.findIndex(
    (entry) => entry.batchNo.toLowerCase() === normalizedBatchNo.toLowerCase(),
  )
  const addedQty = new Decimal(incoming.stockQty || '0')
  if (index === -1) {
    return [
      ...cleanedExisting,
      {
        ...incoming,
        batchNo: normalizedBatchNo,
        stockQty: formatQty(Decimal.max(0, addedQty)),
      },
    ]
  }
  return cleanedExisting.map((entry, idx) => {
    if (idx !== index) return entry
    const currentQty = new Decimal(entry.stockQty || '0')
    return {
      ...entry,
      batchNo: normalizedBatchNo,
      manufactureDate: incoming.manufactureDate || entry.manufactureDate,
      expiryDate: incoming.expiryDate || entry.expiryDate,
      purchaseRate:
        Number(incoming.purchaseRate ?? 0) > 0
          ? incoming.purchaseRate
          : entry.purchaseRate,
      mrp: Number(incoming.mrp) > 0 ? incoming.mrp : entry.mrp,
      saleRate: Number(incoming.saleRate) > 0 ? incoming.saleRate : entry.saleRate,
      textDiscountPercent: incoming.textDiscountPercent,
      retailDiscountPercent: incoming.retailDiscountPercent,
      stockQty: formatQty(Decimal.max(0, currentQty.plus(addedQty))),
    }
  })
}

export function deductSaleBatch(
  existing: Array<ItemBatchRecord>,
  batchNo: string,
  soldQty: string,
): Array<ItemBatchRecord> {
  const normalizedBatchNo = batchNo.trim() || 'Default'
  const sold = new Decimal(soldQty || '0')
  return existing.map((entry) => {
    if (entry.batchNo.toLowerCase() !== normalizedBatchNo.toLowerCase()) {
      return entry
    }
    const current = new Decimal(entry.stockQty || '0')
    return {
      ...entry,
      stockQty: formatQty(Decimal.max(0, current.minus(sold))),
    }
  })
}
