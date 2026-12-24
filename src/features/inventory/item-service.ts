import Decimal from 'decimal.js'

import {
  generateInStoreEan13,
  normalizeBarcode,
} from '#/features/inventory/barcode.ts'
import { DomainError } from '#/lib/domain-error.ts'

const CALENDAR_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

export type CreateItemInput = {
  companyId: string
  name: string
  alias?: string
  /** EAN-13 (a 12-digit UPC-A is stored as EAN-13). Blank for none. */
  barcode?: string
  itemGroup?: string
  hsnCode: string
  gstRate: string
  baseUnit: string
  alternateUnit?: string
  conversionFactor?: string
  mrp?: string
  reorderLevel?: string
  manufactureDate?: string
  expiryDate?: string
  discountPercent?: string
  saleRateDiscount?: string
  purchaseRate: string
  saleRate: string
  tracksInventory: boolean
}

export type UpdateItemInput = CreateItemInput & {
  itemId: string
}

export type ItemRecord = CreateItemInput & {
  id: string
  alias: string
  itemGroup: string
  alternateUnit: string
  conversionFactor: string
  mrp: string
  reorderLevel: string
  createdAt: Date
}

export interface ItemRepository {
  create: (item: ItemRecord) => Promise<ItemRecord>
  update: (item: ItemRecord) => Promise<ItemRecord>
  delete: (companyId: string, itemId: string) => Promise<void>
  findById: (id: string) => Promise<ItemRecord | null>
  listByCompanyId: (companyId: string) => Promise<Array<ItemRecord>>
}

export class ItemNotFoundError extends DomainError {
  constructor(id: string) {
    super(`Item not found: ${id}`)
    this.name = 'ItemNotFoundError'
  }
}

export class InvalidItemError extends DomainError {
  constructor(message: string) {
    super(message)
    this.name = 'InvalidItemError'
  }
}

function normalizeName(name: string) {
  return name.trim().replace(/\s+/g, ' ')
}

/** Item names are unique per company (`items_company_name_idx`). */
async function assertNameAvailable(
  repository: ItemRepository,
  companyId: string,
  name: string,
  itemId?: string,
) {
  const items = await repository.listByCompanyId(companyId)
  if (items.some((item) => item.name === name && item.id !== itemId)) {
    throw new InvalidItemError('An item with this name already exists.')
  }
}

async function resolveBarcode(
  repository: ItemRepository,
  companyId: string,
  raw: string | undefined,
  itemId?: string,
) {
  const barcode = normalizeBarcode(raw)
  if (barcode === null) {
    throw new InvalidItemError(
      'Barcode must be a 13-digit EAN or 12-digit UPC with a valid check digit',
    )
  }
  if (!barcode) return ''

  const items = await repository.listByCompanyId(companyId)
  const owner = items.find(
    (item) => item.barcode === barcode && item.id !== itemId,
  )
  if (owner) {
    throw new InvalidItemError(
      `Barcode ${barcode} is already used by ${owner.name}`,
    )
  }
  return barcode
}

function normalizeItemDatesAndDiscounts(input: {
  manufactureDate?: string
  expiryDate?: string
  discountPercent?: string
  saleRateDiscount?: string
}) {
  const manufactureDate = input.manufactureDate?.trim() ?? ''
  const expiryDate = input.expiryDate?.trim() ?? ''

  if (manufactureDate && !CALENDAR_DATE_PATTERN.test(manufactureDate)) {
    throw new InvalidItemError('Manufacture date must be in YYYY-MM-DD format')
  }
  if (expiryDate && !CALENDAR_DATE_PATTERN.test(expiryDate)) {
    throw new InvalidItemError('Expiry date must be in YYYY-MM-DD format')
  }
  if (manufactureDate && expiryDate && expiryDate < manufactureDate) {
    throw new InvalidItemError(
      'Expiry date cannot be earlier than manufacture date',
    )
  }

  const rawPercent = input.discountPercent?.trim() ?? ''
  let discountPercent = '0'
  if (rawPercent) {
    let parsed: Decimal
    try {
      parsed = new Decimal(rawPercent)
    } catch {
      throw new InvalidItemError(
        'Percentage discount must be a valid number between 0 and 100',
      )
    }
    if (!parsed.isFinite() || parsed.lt(0) || parsed.gt(100)) {
      throw new InvalidItemError(
        'Percentage discount must be between 0 and 100',
      )
    }
    discountPercent = parsed.toDecimalPlaces(2).toString()
  }

  const rawSaleDiscount = input.saleRateDiscount?.trim() ?? ''
  let saleRateDiscount = '0.00'
  if (rawSaleDiscount) {
    let parsed: Decimal
    try {
      parsed = new Decimal(rawSaleDiscount)
    } catch {
      throw new InvalidItemError(
        'Sale rate discount must be a valid non-negative amount',
      )
    }
    if (!parsed.isFinite() || parsed.lt(0)) {
      throw new InvalidItemError('Sale rate discount cannot be negative')
    }
    saleRateDiscount = parsed.toDecimalPlaces(2).toFixed(2)
  }

  return {
    manufactureDate,
    expiryDate,
    discountPercent,
    saleRateDiscount,
  }
}

/** Computes net sale rate after percentage discount followed by flat sale rate discount. */
export function computeDiscountedSaleRate(
  saleRate: string,
  discountPercent?: string,
  saleRateDiscount?: string,
): string {
  let base: Decimal
  try {
    base = new Decimal(saleRate.trim() || '0')
  } catch {
    return '0.00'
  }
  if (!base.isFinite() || base.lte(0)) return '0.00'

  let percent = new Decimal(0)
  try {
    const next = new Decimal(discountPercent?.trim() || '0')
    if (next.isFinite() && next.gt(0)) percent = Decimal.min(next, 100)
  } catch {
    percent = new Decimal(0)
  }

  let flat = new Decimal(0)
  try {
    const next = new Decimal(saleRateDiscount?.trim() || '0')
    if (next.isFinite() && next.gt(0)) flat = next
  } catch {
    flat = new Decimal(0)
  }

  const afterPercent = base.times(new Decimal(1).minus(percent.div(100)))
  const net = Decimal.max(afterPercent.minus(flat), 0)
  return net.toDecimalPlaces(2).toFixed(2)
}

export async function createItem(
  repository: ItemRepository,
  input: CreateItemInput,
): Promise<ItemRecord> {
  const name = normalizeName(input.name)

  if (!name) {
    throw new InvalidItemError('Item name is required')
  }

  if (!input.hsnCode.trim()) {
    throw new InvalidItemError('HSN/SAC code is required')
  }

  await assertNameAvailable(repository, input.companyId, name)

  const barcode = await resolveBarcode(
    repository,
    input.companyId,
    input.barcode,
  )
  const extra = normalizeItemDatesAndDiscounts(input)

  return repository.create({
    ...input,
    name,
    alias: input.alias?.trim() ?? '',
    barcode,
    itemGroup: input.itemGroup?.trim() ?? '',
    hsnCode: input.hsnCode.trim(),
    gstRate: input.gstRate,
    alternateUnit: input.alternateUnit?.trim() ?? '',
    conversionFactor: input.conversionFactor?.trim() || '1',
    mrp: input.mrp?.trim() || '0.00',
    reorderLevel: input.reorderLevel?.trim() || '0',
    ...extra,
    purchaseRate: input.purchaseRate,
    saleRate: input.saleRate,
    id: crypto.randomUUID(),
    createdAt: new Date(),
  })
}

export async function updateItem(
  repository: ItemRepository,
  input: UpdateItemInput,
): Promise<ItemRecord> {
  const existing = await repository.findById(input.itemId)

  if (!existing || existing.companyId !== input.companyId) {
    throw new ItemNotFoundError(input.itemId)
  }

  const name = normalizeName(input.name)

  if (!name) {
    throw new InvalidItemError('Item name is required')
  }

  if (!input.hsnCode.trim()) {
    throw new InvalidItemError('HSN/SAC code is required')
  }

  await assertNameAvailable(repository, input.companyId, name, existing.id)

  const barcode =
    input.barcode === undefined
      ? (existing.barcode ?? '')
      : await resolveBarcode(
          repository,
          input.companyId,
          input.barcode,
          existing.id,
        )
  const extra = normalizeItemDatesAndDiscounts({
    manufactureDate:
      input.manufactureDate === undefined
        ? existing.manufactureDate
        : input.manufactureDate,
    expiryDate:
      input.expiryDate === undefined ? existing.expiryDate : input.expiryDate,
    discountPercent:
      input.discountPercent === undefined
        ? existing.discountPercent
        : input.discountPercent,
    saleRateDiscount:
      input.saleRateDiscount === undefined
        ? existing.saleRateDiscount
        : input.saleRateDiscount,
  })

  return repository.update({
    ...existing,
    name,
    alias: input.alias?.trim() ?? '',
    barcode,
    itemGroup: input.itemGroup?.trim() ?? '',
    hsnCode: input.hsnCode.trim(),
    gstRate: input.gstRate,
    baseUnit: input.baseUnit,
    alternateUnit: input.alternateUnit?.trim() ?? '',
    conversionFactor: input.conversionFactor?.trim() || '1',
    mrp: input.mrp?.trim() || '0.00',
    reorderLevel: input.reorderLevel?.trim() || '0',
    ...extra,
    purchaseRate: input.purchaseRate,
    saleRate: input.saleRate,
    tracksInventory: input.tracksInventory,
  })
}

export async function listItemsByCompany(
  repository: ItemRepository,
  companyId: string,
): Promise<Array<ItemRecord>> {
  return repository.listByCompanyId(companyId)
}

export async function deleteItem(
  repository: ItemRepository,
  input: { companyId: string; itemId: string },
): Promise<ItemRecord> {
  const existing = await repository.findById(input.itemId)
  if (!existing || existing.companyId !== input.companyId) {
    throw new ItemNotFoundError(input.itemId)
  }
  await repository.delete(input.companyId, input.itemId)
  return existing
}

/**
 * Gives each listed item without a barcode an in-store EAN-13 so its label can
 * be printed and scanned at billing. Returns the listed items.
 */
export async function assignMissingBarcodes(
  repository: ItemRepository,
  input: { companyId: string; itemIds: Array<string> },
): Promise<Array<ItemRecord>> {
  const companyItems = await repository.listByCompanyId(input.companyId)
  const byId = new Map(companyItems.map((item) => [item.id, item]))
  const taken = new Set(
    companyItems.map((item) => item.barcode ?? '').filter(Boolean),
  )

  const result: Array<ItemRecord> = []
  for (const itemId of input.itemIds) {
    const item = byId.get(itemId)
    if (!item) throw new ItemNotFoundError(itemId)
    if (item.barcode) {
      result.push(item)
      continue
    }
    const barcode = generateInStoreEan13(taken)
    taken.add(barcode)
    result.push(await repository.update({ ...item, barcode }))
  }
  return result
}
