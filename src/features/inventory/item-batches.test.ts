import { describe, expect, test } from 'vitest'

import {
  deductSaleBatch,
  parseItemBatches,
  serializeItemBatches,
  upsertPurchaseBatch,
} from '#/features/inventory/item-batches.ts'

describe('item batches', () => {
  test('parses legacy single-batch item fields with fallback stock', () => {
    const batches = parseItemBatches(
      {
        alternateUnit: 'B-101',
        manufactureDate: '2026-01-01',
        expiryDate: '2027-01-01',
        purchaseRate: '90.00',
        mrp: '120.00',
        saleRate: '100.00',
        discountPercent: '5',
        saleRateDiscount: '10.00',
      },
      '25',
    )

    expect(batches).toEqual([
      {
        batchNo: 'B-101',
        manufactureDate: '2026-01-01',
        expiryDate: '2027-01-01',
        purchaseRate: '90.00',
        mrp: '120.00',
        saleRate: '100.00',
        textDiscountPercent: '5',
        retailDiscountPercent: '10.00',
        stockQty: '25',
      },
    ])
  })

  test('appends new batch, increments existing batch on purchase, and deducts on sale', () => {
    const initial = [
      {
        batchNo: 'B-101',
        manufactureDate: '2026-01-01',
        expiryDate: '2027-01-01',
        mrp: '120.00',
        saleRate: '100.00',
        textDiscountPercent: '5',
        retailDiscountPercent: '10',
        stockQty: '10',
      },
    ]

    const afterNewBatch = upsertPurchaseBatch(initial, {
      batchNo: 'B-102',
      manufactureDate: '2026-02-01',
      expiryDate: '2027-02-01',
      mrp: '150.00',
      saleRate: '130.00',
      textDiscountPercent: '8',
      retailDiscountPercent: '12',
      stockQty: '20',
    })

    expect(afterNewBatch).toHaveLength(2)
    expect(afterNewBatch[1]?.batchNo).toBe('B-102')
    expect(afterNewBatch[1]?.stockQty).toBe('20')

    const afterSale = deductSaleBatch(afterNewBatch, 'B-102', '7')
    expect(afterSale[1]?.stockQty).toBe('13')

    const roundTripped = parseItemBatches({
      alternateUnit: serializeItemBatches(afterSale),
      manufactureDate: '',
      expiryDate: '',
      purchaseRate: '0.00',
      mrp: '0.00',
      saleRate: '0.00',
      discountPercent: '0',
      saleRateDiscount: '0.00',
    })
    expect(roundTripped).toEqual(
      afterSale.map((entry) => ({
        ...entry,
        purchaseRate: entry.purchaseRate ?? '0.00',
      })),
    )
  })
})
