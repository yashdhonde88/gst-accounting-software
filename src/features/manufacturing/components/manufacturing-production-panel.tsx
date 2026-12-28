import * as React from 'react'
import { useMutation, useQuery, useQueryClient, skipToken } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { PackageCheckIcon, PlusIcon, XIcon } from 'lucide-react'
import { toast } from 'sonner'

import { Badge } from '#/components/ui/badge.tsx'
import { Button } from '#/components/ui/button.tsx'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#/components/ui/card.tsx'
import { DatePicker } from '#/components/ui/date-picker.tsx'
import { Input } from '#/components/ui/input.tsx'
import { Label } from '#/components/ui/label.tsx'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#/components/ui/select.tsx'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#/components/ui/table.tsx'
import { unitOptions } from '#/features/app-shell/data/india-masters.ts'
import { WorkspacePage } from '#/features/app-shell/components/workspace-page.tsx'
import { toastActionError } from '#/features/app-shell/form-error.ts'
import { useWorkspace } from '#/features/app-shell/workspace-context.tsx'
import {
  deductSaleBatch,
  parseItemBatches,
  serializeItemBatches,
  sortBatchesByExpiry,
  upsertPurchaseBatch,
} from '#/features/inventory/item-batches.ts'
import {
  useItemsList,
  usePartiesList,
} from '#/features/masters/use-master-data.ts'
import { parseProcessData } from '#/features/manufacturing/components/manufacturing-process-panel.tsx'
import { useTRPC } from '#/integrations/trpc/react.ts'
import { formatInr } from '#/lib/format-inr.ts'
import { failForm } from '#/lib/form-validation.ts'
import type { ItemBatchRecord } from '#/features/inventory/item-batches.ts'
import type { ItemRecord } from '#/features/inventory/item-service.ts'
import type { PartyRecord } from '#/features/parties/party-service.ts'

type ProductionConsumedBatch = {
  kind: 'raw' | 'packaging'
  itemId: string
  itemName: string
  batchNo: string
  qty: string
  unit: string
  rate: string
  cost: string
  remainingStock: string
}

type ProductionEntryData = {
  productionDate: string
  processId: string
  processName: string
  finishedItemId: string
  finishedItemName: string
  batchNo: string
  producedQty: string
  producedUnit: string
  manufactureDate: string
  expiryDate: string
  mrp: string
  textDiscountPercent: string
  retailDiscountPercent: string
  labourEmployeeId: string
  labourEmployeeName: string
  consumedBatches: Array<ProductionConsumedBatch>
  materialCost: string
  labourCharge: string
  totalCost: string
  notes: string
}

function formatQty(value: number): string {
  const rounded = Math.round(value * 1000) / 1000
  return Number.isInteger(rounded) ? rounded.toFixed(0) : String(rounded)
}

function formatMovementQty(value: number): string | null {
  if (!Number.isFinite(value) || value <= 0) return null
  const rounded = Math.round(value * 1000) / 1000
  if (rounded <= 0) return null
  return Number.isInteger(rounded) ? rounded.toFixed(0) : String(rounded)
}

function parseConsumedBatches(raw: unknown): Array<ProductionConsumedBatch> {
  if (!Array.isArray(raw)) return []
  return raw.map((entry) => {
    const row = entry as Record<string, unknown>
    return {
      kind: row.kind === 'packaging' ? 'packaging' : 'raw',
      itemId: String(row.itemId ?? ''),
      itemName: String(row.itemName ?? ''),
      batchNo: String(row.batchNo ?? ''),
      qty: String(row.qty ?? '0'),
      unit: String(row.unit ?? ''),
      rate: String(row.rate ?? '0.00'),
      cost: String(row.cost ?? '0.00'),
      remainingStock: String(row.remainingStock ?? ''),
    }
  })
}

function parseProductionData(party: PartyRecord): ProductionEntryData {
  try {
    const parsed = JSON.parse(party.billingAddress ?? '') as Record<
      string,
      unknown
    >
    return {
      productionDate: String(parsed.productionDate ?? party.pincode ?? ''),
      processId: String(parsed.processId ?? ''),
      processName: String(parsed.processName ?? party.name),
      finishedItemId: String(parsed.finishedItemId ?? ''),
      finishedItemName: String(parsed.finishedItemName ?? ''),
      batchNo: String(parsed.batchNo ?? ''),
      producedQty: String(parsed.producedQty ?? '1'),
      producedUnit: String(parsed.producedUnit ?? ''),
      manufactureDate: String(parsed.manufactureDate ?? ''),
      expiryDate: String(parsed.expiryDate ?? ''),
      mrp: String(parsed.mrp ?? ''),
      textDiscountPercent: String(parsed.textDiscountPercent ?? ''),
      retailDiscountPercent: String(parsed.retailDiscountPercent ?? ''),
      labourEmployeeId: String(parsed.labourEmployeeId ?? ''),
      labourEmployeeName: String(parsed.labourEmployeeName ?? ''),
      consumedBatches: parseConsumedBatches(parsed.consumedBatches),
      materialCost: String(parsed.materialCost ?? '0.00'),
      labourCharge: String(parsed.labourCharge ?? '0.00'),
      totalCost: String(parsed.totalCost ?? party.creditLimit ?? '0.00'),
      notes: String(parsed.notes ?? ''),
    }
  } catch {
    return {
      productionDate: party.pincode || '',
      processId: '',
      processName: party.name,
      finishedItemId: '',
      finishedItemName: '',
      batchNo: '',
      producedQty: '1',
      producedUnit: '',
      manufactureDate: '',
      expiryDate: '',
      mrp: '',
      textDiscountPercent: '',
      retailDiscountPercent: '',
      labourEmployeeId: '',
      labourEmployeeName: '',
      consumedBatches: [],
      materialCost: '0.00',
      labourCharge: '0.00',
      totalCost: party.creditLimit ?? '0.00',
      notes: '',
    }
  }
}

export function ManufacturingProductionPanel() {
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const { companyId, isReady, error: workspaceError } = useWorkspace()

  const itemsQuery = useItemsList()
  const partiesQuery = usePartiesList()
  const stockBalancesQuery = useQuery(
    trpc.inventory.listStockBalances.queryOptions(
      companyId && isReady ? { companyId } : skipToken,
    ),
  )
  const createParty = useMutation(trpc.parties.create.mutationOptions())
  const createItemMutation = useMutation(
    trpc.inventory.createItem.mutationOptions(),
  )
  const updateItem = useMutation(trpc.inventory.updateItem.mutationOptions())
  const recordStockMovement = useMutation(
    trpc.inventory.recordStockMovement.mutationOptions(),
  )

  const items = itemsQuery.data
  const processes = React.useMemo(
    () =>
      partiesQuery.data.filter((party) => party.partyType === 'mfg_process'),
    [partiesQuery.data],
  )
  const productions = partiesQuery.data.filter(
    (party) => party.partyType === 'mfg_production',
  )
  const employees = partiesQuery.data.filter(
    (party) => party.partyType === 'employee',
  )
  const stockQtyByItemId = React.useMemo(
    () =>
      new Map(
        (stockBalancesQuery.data ?? []).map((entry) => [
          entry.itemId,
          entry.quantity,
        ]),
      ),
    [stockBalancesQuery.data],
  )
  const finishedGoodOptions = React.useMemo(() => {
    const fgItems = items
      .filter((item) => item.conversionFactor === 'Finished Goods')
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      )
    const existingNames = new Set(
      items.map((item) => item.name.trim().toLowerCase()),
    )
    const options: Array<{
      value: string
      label: string
      unit: string
      mrp: string
      item?: ItemRecord
      processId?: string
    }> = fgItems.map((item) => ({
      value: item.id,
      label: item.name,
      unit: item.baseUnit,
      mrp: item.mrp,
      item,
    }))
    for (const proc of processes) {
      const parsed = parseProcessData(proc)
      const label = parsed.processName.trim()
      if (!label || existingNames.has(label.toLowerCase())) continue
      existingNames.add(label.toLowerCase())
      options.push({
        value: `__proc__:${proc.id}`,
        label,
        unit: parsed.finishedUnit || 'Meter',
        mrp: '0.00',
        processId: proc.id,
      })
    }
    return options
  }, [items, processes])

  const [productionDate, setProductionDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10),
  )
  const [processId, setProcessId] = React.useState('')
  const [finishedItemId, setFinishedItemId] = React.useState('')
  const [producedQty, setProducedQty] = React.useState('1')
  const [producedUnit, setProducedUnit] = React.useState('Meter')
  const [labourEmployeeId, setLabourEmployeeId] = React.useState('')
  const [batchNo, setBatchNo] = React.useState('')
  const [manufactureDate, setManufactureDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10),
  )
  const [expiryDate, setExpiryDate] = React.useState('')
  const [mrp, setMrp] = React.useState('')
  const [textDiscountPercent, setTextDiscountPercent] = React.useState('')
  const [retailDiscountPercent, setRetailDiscountPercent] = React.useState('')
  const [batchByRowKey, setBatchByRowKey] = React.useState<
    Record<string, string>
  >({})
  const [notes, setNotes] = React.useState('')
  const [formError, setFormError] = React.useState<string | null>(null)
  const [isRecording, setIsRecording] = React.useState(false)

  const selectedProcessParty = processes.find((p) => p.id === processId)
  const selectedProcess = selectedProcessParty
    ? parseProcessData(selectedProcessParty)
    : null

  const baseQty = Number(selectedProcess?.finishedQty || 1)
  const targetQty = Number(producedQty || 0)
  const scale =
    Number.isFinite(baseQty) && baseQty > 0 && Number.isFinite(targetQty)
      ? targetQty / baseQty
      : 1

  const formulaInputRows = React.useMemo(() => {
    if (!selectedProcess) return []
    const rows: Array<{
      rowKey: string
      kind: 'raw' | 'packaging'
      itemId: string
      itemName: string
      formulaQty: string
      unit: string
      formulaRate: string
    }> = []
    for (const [idx, raw] of selectedProcess.rawItems.entries()) {
      rows.push({
        rowKey: `raw:${raw.key || idx}`,
        kind: 'raw',
        itemId: raw.itemId,
        itemName: raw.itemName,
        formulaQty: raw.qty,
        unit: raw.unit,
        formulaRate: raw.rate,
      })
    }
    for (const [idx, pkg] of selectedProcess.packagingItems.entries()) {
      rows.push({
        rowKey: `pkg:${pkg.key || idx}`,
        kind: 'packaging',
        itemId: pkg.itemId,
        itemName: pkg.itemName,
        formulaQty: pkg.qty,
        unit: pkg.unit,
        formulaRate: pkg.rate,
      })
    }
    return rows
  }, [selectedProcess])

  const computedFormulaRows = React.useMemo(() => {
    const usedByBatchKey = new Map<string, number>()

    return formulaInputRows.map((entry) => {
      const matchedItem = items.find((item) => item.id === entry.itemId)
      const parsedBatches = matchedItem
        ? parseItemBatches(
            matchedItem,
            stockQtyByItemId.get(matchedItem.id) ?? '0',
          )
        : []
      const namedBatches = parsedBatches.filter(
        (batch) => batch.batchNo.toLowerCase() !== 'default',
      )
      const availableBatches = sortBatchesByExpiry(
        namedBatches.length > 0 ? namedBatches : parsedBatches,
      )
      const hasSelectableBatches = availableBatches.some(
        (batch) =>
          Number(batch.stockQty || 0) > 0 ||
          batch.batchNo.toLowerCase() !== 'default',
      )

      const selectedBatchNo = batchByRowKey[entry.rowKey] ?? ''
      const selectedBatch = availableBatches.find(
        (batch) => batch.batchNo === selectedBatchNo,
      )

      const requiredQty = Math.max(0, Number(entry.formulaQty || 0) * scale)
      const unitRate =
        selectedBatch && Number(selectedBatch.purchaseRate || 0) > 0
          ? Number(selectedBatch.purchaseRate)
          : matchedItem && Number(matchedItem.purchaseRate || 0) > 0
            ? Number(matchedItem.purchaseRate)
            : Number(entry.formulaRate || 0)
      const rowCost = requiredQty * unitRate

      let availableStock: number | null = null
      let remainingAfter: number | null = null
      if (selectedBatch) {
        const batchKey = `${entry.itemId}::${selectedBatch.batchNo.toLowerCase()}`
        const priorUsed = usedByBatchKey.get(batchKey) ?? 0
        const rawAvailable = Number(selectedBatch.stockQty || 0)
        availableStock = rawAvailable - priorUsed
        remainingAfter = availableStock - requiredQty
        usedByBatchKey.set(batchKey, priorUsed + requiredQty)
      }

      return {
        ...entry,
        item: matchedItem,
        itemName: matchedItem?.name ?? entry.itemName,
        unit: matchedItem?.baseUnit || entry.unit || '',
        availableBatches,
        hasSelectableBatches,
        selectedBatchNo,
        selectedBatch,
        requiredQty,
        unitRate,
        rowCost,
        availableStock,
        remainingAfter,
      }
    })
  }, [batchByRowKey, formulaInputRows, items, scale, stockQtyByItemId])

  const scaledMaterial = selectedProcess
    ? computedFormulaRows.length > 0
      ? computedFormulaRows.reduce((sum, row) => sum + row.rowCost, 0)
      : Number(selectedProcess.materialCost || 0) * scale
    : 0
  const scaledLabour = selectedProcess
    ? Number(selectedProcess.labourCharge || 0) * scale
    : 0
  const scaledTotal = scaledMaterial + scaledLabour
  const costPerUnit = targetQty > 0 ? scaledTotal / targetQty : 0

  const selectedFinishedOption = finishedGoodOptions.find(
    (option) => option.value === finishedItemId,
  )
  const selectedFinishedItem = selectedFinishedOption?.item
  const resolvedFinishedItemName =
    selectedFinishedOption?.label ||
    selectedProcess?.finishedItemName ||
    'Finished good'

  function handleSelectProcess(nextProcessId: string) {
    if (nextProcessId === '__clear__') {
      setProcessId('')
      setBatchByRowKey({})
      setFinishedItemId('')
      setProducedUnit('Meter')
      return
    }
    setProcessId(nextProcessId)
    setBatchByRowKey({})
    const picked = processes.find((p) => p.id === nextProcessId)
    if (picked) {
      const parsed = parseProcessData(picked)
      if (parsed.finishedQty) {
        setProducedQty(parsed.finishedQty)
      }
      if (parsed.finishedUnit) {
        setProducedUnit(parsed.finishedUnit)
      }
      const matchedFinished =
        finishedGoodOptions.find(
          (entry) =>
            entry.value === parsed.finishedItemId ||
            entry.value === `__proc__:${picked.id}`,
        ) ??
        finishedGoodOptions.find(
          (entry) =>
            entry.label.trim().toLowerCase() ===
            parsed.processName.trim().toLowerCase(),
        )
      if (matchedFinished) {
        setFinishedItemId(matchedFinished.value)
      }
    }
  }

  async function saveUpdatedItemBatches(
    item: ItemRecord,
    nextBatches: Array<ItemBatchRecord>,
  ) {
    if (!companyId) return
    await updateItem.mutateAsync({
      companyId,
      itemId: item.id,
      name: item.name,
      alias: item.alias,
      barcode: item.barcode ?? '',
      itemGroup: item.itemGroup,
      hsnCode: item.hsnCode,
      gstRate: item.gstRate,
      baseUnit: item.baseUnit,
      alternateUnit: serializeItemBatches(nextBatches),
      conversionFactor: item.conversionFactor,
      mrp: item.mrp,
      reorderLevel: item.reorderLevel,
      manufactureDate: item.manufactureDate ?? '',
      expiryDate: item.expiryDate ?? '',
      discountPercent: item.discountPercent ?? '0',
      saleRateDiscount: item.saleRateDiscount ?? '0.00',
      purchaseRate: item.purchaseRate,
      saleRate: item.saleRate,
      tracksInventory: item.tracksInventory,
    })
  }

  async function handleRecord(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!companyId) {
      return failForm(
        setFormError,
        isReady
          ? (workspaceError ??
              'No active company. Open Companies and create one.')
          : 'Workspace is still loading. Try again in a moment.',
      )
    }
    if (!selectedProcess) {
      return failForm(setFormError, 'Select a manufacturing process.')
    }
    if (!Number.isFinite(targetQty) || targetQty <= 0) {
      return failForm(setFormError, 'Produced qty must be greater than 0.')
    }
    if (!selectedFinishedOption) {
      return failForm(setFormError, 'Select a finished good item.')
    }
    if (!batchNo.trim()) {
      return failForm(setFormError, 'Finished batch no is required.')
    }

    for (const row of computedFormulaRows) {
      if (row.requiredQty <= 0) continue
      if (row.hasSelectableBatches && !row.selectedBatchNo) {
        return failForm(
          setFormError,
          `Select batch no for ${row.itemName}.`,
        )
      }
      if (
        row.selectedBatch &&
        row.remainingAfter !== null &&
        row.remainingAfter < 0
      ) {
        return failForm(
          setFormError,
          `Not enough stock in batch ${row.selectedBatch.batchNo} for ${row.itemName}: only ${row.selectedBatch.stockQty} ${row.unit} available.`,
        )
      }
    }

    const selectedEmployee = employees.find(
      (emp) => emp.id === labourEmployeeId,
    )
    const consumedBatches: Array<ProductionConsumedBatch> =
      computedFormulaRows.map((row) => ({
        kind: row.kind,
        itemId: row.itemId,
        itemName: row.itemName,
        batchNo: row.selectedBatchNo,
        qty: formatQty(row.requiredQty),
        unit: row.unit,
        rate: row.unitRate.toFixed(2),
        cost: row.rowCost.toFixed(2),
        remainingStock:
          row.remainingAfter !== null ? formatQty(row.remainingAfter) : '',
      }))

    const entry: ProductionEntryData = {
      productionDate,
      processId,
      processName: selectedProcess.processName,
      finishedItemId: selectedFinishedItem?.id ?? '',
      finishedItemName: resolvedFinishedItemName,
      batchNo: batchNo.trim(),
      producedQty: formatQty(targetQty),
      producedUnit,
      manufactureDate: manufactureDate.trim() || productionDate,
      expiryDate: expiryDate.trim(),
      mrp: mrp.trim(),
      textDiscountPercent: textDiscountPercent.trim(),
      retailDiscountPercent: retailDiscountPercent.trim(),
      labourEmployeeId: selectedEmployee?.id ?? '',
      labourEmployeeName: selectedEmployee?.name ?? '',
      consumedBatches,
      materialCost: scaledMaterial.toFixed(2),
      labourCharge: scaledLabour.toFixed(2),
      totalCost: scaledTotal.toFixed(2),
      notes: notes.trim(),
    }

    setFormError(null)
    setIsRecording(true)
    try {
      let targetFinishedItem = selectedFinishedItem
      if (!targetFinishedItem) {
        const firstRaw = items.find(
          (item) => item.id === computedFormulaRows[0]?.itemId,
        )
        targetFinishedItem = await createItemMutation.mutateAsync({
          companyId,
          name: selectedFinishedOption.label,
          alias: '',
          barcode: '',
          itemGroup: 'Finished Goods',
          hsnCode: firstRaw?.hsnCode || '0000',
          gstRate: firstRaw?.gstRate || '5.00',
          baseUnit: producedUnit || selectedFinishedOption.unit || 'Meter',
          alternateUnit: '',
          conversionFactor: 'Finished Goods',
          mrp: entry.mrp || '0.00',
          reorderLevel: '0',
          manufactureDate: '',
          expiryDate: '',
          discountPercent: '0',
          saleRateDiscount: '0.00',
          purchaseRate: costPerUnit.toFixed(2),
          saleRate: '0.00',
          tracksInventory: true,
        })
        entry.finishedItemId = targetFinishedItem.id
        entry.finishedItemName = targetFinishedItem.name
      }

      const productionRecord = await createParty.mutateAsync({
        companyId,
        name: `${entry.processName} (${entry.productionDate} · ${crypto.randomUUID().slice(0, 6)})`,
        partyType: 'mfg_production',
        gstin: null,
        stateCode: '27',
        creditLimit: entry.totalCost,
        paymentTermsDays: 0,
        pan: '',
        addressLine1: entry.processName,
        addressLine2: entry.finishedItemName,
        city: entry.batchNo,
        pincode: entry.productionDate,
        contactPhone: '',
        contactEmail: '',
        billingAddress: JSON.stringify(entry),
        shippingAddress: '',
        receivableAccountId: null,
        payableAccountId: null,
      })

      const batchesByItemId = new Map<string, Array<ItemBatchRecord>>()
      const touchedItems = new Map<string, ItemRecord>()
      const outboundQtyByItemId = new Map<string, number>()

      const ensureBatches = (item: ItemRecord) => {
        const existing = batchesByItemId.get(item.id)
        if (existing) return existing
        const parsed = parseItemBatches(
          item,
          stockQtyByItemId.get(item.id) ?? '0',
        )
        batchesByItemId.set(item.id, parsed)
        touchedItems.set(item.id, item)
        return parsed
      }

      for (const row of computedFormulaRows) {
        if (!row.item || !row.selectedBatch || row.requiredQty <= 0) continue
        const current = ensureBatches(row.item)
        const updated = deductSaleBatch(
          current,
          row.selectedBatch.batchNo,
          formatQty(row.requiredQty),
        )
        batchesByItemId.set(row.item.id, updated)
        outboundQtyByItemId.set(
          row.item.id,
          (outboundQtyByItemId.get(row.item.id) ?? 0) + row.requiredQty,
        )
      }

      const finishedCurrentBatches = ensureBatches(targetFinishedItem)
      const finishedUpdatedBatches = upsertPurchaseBatch(
        finishedCurrentBatches,
        {
          batchNo: entry.batchNo || 'Default',
          manufactureDate: entry.manufactureDate || entry.productionDate,
          expiryDate: entry.expiryDate,
          purchaseRate: costPerUnit.toFixed(2),
          mrp: entry.mrp || targetFinishedItem.mrp || '0.00',
          saleRate: targetFinishedItem.saleRate || '0.00',
          textDiscountPercent:
            entry.textDiscountPercent ||
            targetFinishedItem.discountPercent ||
            '0',
          retailDiscountPercent:
            entry.retailDiscountPercent ||
            targetFinishedItem.saleRateDiscount ||
            '0',
          stockQty: entry.producedQty,
        },
      )
      batchesByItemId.set(targetFinishedItem.id, finishedUpdatedBatches)

      for (const [id, nextBatches] of batchesByItemId.entries()) {
        const item = touchedItems.get(id)
        if (item) {
          await saveUpdatedItemBatches(item, nextBatches)
        }
      }

      for (const [id, deductedQty] of outboundQtyByItemId.entries()) {
        const item = touchedItems.get(id)
        const qtyStr = formatMovementQty(deductedQty)
        const currentBalance = Number(stockQtyByItemId.get(id) ?? 0)
        if (item && qtyStr && currentBalance >= Number(qtyStr)) {
          await recordStockMovement.mutateAsync({
            companyId,
            itemId: item.id,
            movementType: 'sale_out',
            quantity: qtyStr,
            unit: item.baseUnit || 'Nos',
            referenceType: 'manufacturing_production',
            referenceId: productionRecord.id,
            occurredOn: entry.productionDate,
          })
        }
      }

      const producedQtyStr = formatMovementQty(targetQty)
      if (producedQtyStr) {
        await recordStockMovement.mutateAsync({
          companyId,
          itemId: targetFinishedItem.id,
          movementType: 'adjustment',
          quantity: producedQtyStr,
          unit: entry.producedUnit || targetFinishedItem.baseUnit || 'Nos',
          referenceType: 'manufacturing_production',
          referenceId: productionRecord.id,
          occurredOn: entry.productionDate,
        })
      }

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: trpc.parties.list.queryKey({ companyId }),
        }),
        queryClient.invalidateQueries({
          queryKey: trpc.inventory.listItems.queryKey({ companyId }),
        }),
        queryClient.invalidateQueries({
          queryKey: trpc.inventory.listStockBalances.queryKey({ companyId }),
        }),
      ])
      setLabourEmployeeId('')
      setFinishedItemId('')
      setBatchNo('')
      setExpiryDate('')
      setMrp('')
      setTextDiscountPercent('')
      setRetailDiscountPercent('')
      setBatchByRowKey({})
      setNotes('')
      toast.success('Production recorded.')
    } catch (error) {
      toastActionError(error, 'Could not record production')
    } finally {
      setIsRecording(false)
    }
  }

  return (
    <WorkspacePage
      description="Record finished goods production batches from your manufacturing processes."
      title="Manufacturing — Production"
    >
      {workspaceError ? (
        <p className="text-sm text-destructive">{workspaceError}</p>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <PackageCheckIcon className="size-4 text-muted-foreground" />
            Record production
          </CardTitle>
          <CardDescription>
            {processes.length === 0 ? (
              <>
                No processes yet.{' '}
                <Link
                  className="underline underline-offset-4"
                  to="/app/manufacturing/process"
                >
                  Create a process formula first
                </Link>
                .
              </>
            ) : (
              'Select a process and choose batch numbers for raw materials and packaging items.'
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="flex flex-col gap-4" onSubmit={handleRecord}>
            <div className="grid gap-3 sm:grid-cols-5">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="prod-date">Date</Label>
                <DatePicker
                  id="prod-date"
                  onChange={setProductionDate}
                  required
                  value={productionDate}
                />
              </div>
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label htmlFor="prod-process">Process</Label>
                <div className="flex items-center gap-1">
                  <Select onValueChange={handleSelectProcess} value={processId}>
                    <SelectTrigger className="w-full" id="prod-process">
                      <SelectValue placeholder="Select process" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {processId ? (
                          <SelectItem value="__clear__">
                            Clear selection
                          </SelectItem>
                        ) : null}
                        {processes.map((proc) => {
                          const data = parseProcessData(proc)
                          return (
                            <SelectItem key={proc.id} value={proc.id}>
                              {data.processName}
                              {data.finishedItemName
                                ? ` (${data.finishedItemName})`
                                : ''}
                            </SelectItem>
                          )
                        })}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                  {processId ? (
                    <Button
                      aria-label="Clear selected process"
                      onClick={() => handleSelectProcess('__clear__')}
                      size="icon-sm"
                      type="button"
                      variant="ghost"
                    >
                      <XIcon className="size-3.5 text-muted-foreground" />
                    </Button>
                  ) : null}
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="prod-qty">Produced qty</Label>
                <Input
                  id="prod-qty"
                  inputMode="decimal"
                  onChange={(event) => setProducedQty(event.target.value)}
                  value={producedQty}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="prod-unit">Unit</Label>
                <Select onValueChange={setProducedUnit} value={producedUnit}>
                  <SelectTrigger className="w-full" id="prod-unit">
                    <SelectValue placeholder="Select unit" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {unitOptions.map((unit) => (
                        <SelectItem key={unit.label} value={unit.label}>
                          {unit.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="prod-finished-item">Finished good item</Label>
                <div className="flex items-center gap-1">
                  <Select
                    onValueChange={(val) => {
                      const nextId = val === '__clear__' ? '' : val
                      setFinishedItemId(nextId)
                      const picked = finishedGoodOptions.find(
                        (entry) => entry.value === nextId,
                      )
                      if (picked) {
                        if (!selectedProcess?.finishedUnit) {
                          setProducedUnit(picked.unit || 'Meter')
                        }
                        if (!mrp && Number(picked.mrp) > 0) {
                          setMrp(picked.mrp)
                        }
                      }
                    }}
                    value={finishedItemId}
                  >
                    <SelectTrigger className="w-full" id="prod-finished-item">
                      <SelectValue placeholder="Select finished good" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {finishedItemId ? (
                          <SelectItem value="__clear__">
                            Clear selection
                          </SelectItem>
                        ) : null}
                        {finishedGoodOptions.length === 0 ? (
                          <div className="px-2 py-1.5 text-xs text-muted-foreground">
                            No Finished Goods items found
                          </div>
                        ) : (
                          finishedGoodOptions.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))
                        )}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                  {finishedItemId ? (
                    <Button
                      aria-label="Clear finished good item"
                      onClick={() => setFinishedItemId('')}
                      size="icon-sm"
                      type="button"
                      variant="ghost"
                    >
                      <XIcon className="size-3.5 text-muted-foreground" />
                    </Button>
                  ) : null}
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="prod-batch">Finished batch no</Label>
                <Input
                  id="prod-batch"
                  onChange={(event) => setBatchNo(event.target.value)}
                  placeholder="Enter batch no"
                  required
                  value={batchNo}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="prod-labour-employee">Labour</Label>
                <div className="flex items-center gap-1">
                  <Select
                    onValueChange={(val) =>
                      setLabourEmployeeId(val === '__clear__' ? '' : val)
                    }
                    value={labourEmployeeId}
                  >
                    <SelectTrigger className="w-full" id="prod-labour-employee">
                      <SelectValue placeholder="Select employee" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {labourEmployeeId ? (
                          <SelectItem value="__clear__">
                            Clear selection
                          </SelectItem>
                        ) : null}
                        {employees.length === 0 ? (
                          <div className="px-2 py-1.5 text-xs text-muted-foreground">
                            No employees found
                          </div>
                        ) : (
                          employees.map((employee) => (
                            <SelectItem key={employee.id} value={employee.id}>
                              {employee.name}
                            </SelectItem>
                          ))
                        )}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                  {labourEmployeeId ? (
                    <Button
                      aria-label="Clear labour employee"
                      onClick={() => setLabourEmployeeId('')}
                      size="icon-sm"
                      type="button"
                      variant="ghost"
                    >
                      <XIcon className="size-3.5 text-muted-foreground" />
                    </Button>
                  ) : null}
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="prod-notes">Notes</Label>
                <Input
                  id="prod-notes"
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Optional"
                  value={notes}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-5">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="prod-mfg-date">Manufacturing date</Label>
                <DatePicker
                  id="prod-mfg-date"
                  onChange={setManufactureDate}
                  value={manufactureDate}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="prod-exp-date">Expiry date</Label>
                <DatePicker
                  id="prod-exp-date"
                  onChange={setExpiryDate}
                  placeholder="Optional"
                  value={expiryDate}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="prod-mrp">MRP</Label>
                <Input
                  id="prod-mrp"
                  inputMode="decimal"
                  onChange={(event) => setMrp(event.target.value)}
                  placeholder="0.00"
                  value={mrp}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="prod-text-disc">Text disc%</Label>
                <Input
                  id="prod-text-disc"
                  inputMode="decimal"
                  onChange={(event) =>
                    setTextDiscountPercent(event.target.value)
                  }
                  placeholder="0"
                  value={textDiscountPercent}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="prod-retail-disc">Retail disc%</Label>
                <Input
                  id="prod-retail-disc"
                  inputMode="decimal"
                  onChange={(event) =>
                    setRetailDiscountPercent(event.target.value)
                  }
                  placeholder="0"
                  value={retailDiscountPercent}
                />
              </div>
            </div>

            {selectedProcess && computedFormulaRows.length > 0 ? (
              <div className="overflow-x-auto rounded-md border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-28">Type</TableHead>
                      <TableHead className="min-w-44">Item name</TableHead>
                      <TableHead className="w-28 text-right">
                        Required qty
                      </TableHead>
                      <TableHead className="min-w-60">Item batch no</TableHead>
                      <TableHead className="w-28 text-right">Rate</TableHead>
                      <TableHead className="min-w-40">
                        Remaining stock
                      </TableHead>
                      <TableHead className="w-28 text-right">Cost</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {computedFormulaRows.map((row) => {
                      const isShort =
                        row.remainingAfter !== null && row.remainingAfter < 0
                      return (
                        <TableRow key={row.rowKey}>
                          <TableCell>
                            <Badge variant="outline">
                              {row.kind === 'raw'
                                ? 'Raw material'
                                : 'Packaging'}
                            </Badge>
                          </TableCell>
                          <TableCell className="font-medium">
                            {row.itemName}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatQty(row.requiredQty)}{' '}
                            <span className="text-xs text-muted-foreground">
                              {row.unit}
                            </span>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1">
                              <Select
                                onValueChange={(val) =>
                                  setBatchByRowKey((current) => ({
                                    ...current,
                                    [row.rowKey]:
                                      val === '__clear__' ? '' : val,
                                  }))
                                }
                                value={row.selectedBatchNo}
                              >
                                <SelectTrigger className="w-full min-w-52">
                                  <SelectValue
                                    placeholder={
                                      row.hasSelectableBatches
                                        ? `Select batch for ${row.itemName}`
                                        : 'No stock batch'
                                    }
                                  />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectGroup>
                                    {row.selectedBatchNo ? (
                                      <SelectItem value="__clear__">
                                        Clear selection
                                      </SelectItem>
                                    ) : null}
                                    {row.availableBatches.length === 0 ? (
                                      <div className="px-2 py-1.5 text-xs text-muted-foreground">
                                        No batches found
                                      </div>
                                    ) : (
                                      row.availableBatches.map((batch) => {
                                        const rate =
                                          Number(batch.purchaseRate || 0) > 0
                                            ? (batch.purchaseRate ?? '0.00')
                                            : (row.item?.purchaseRate ?? '0.00')
                                        return (
                                          <SelectItem
                                            key={batch.batchNo}
                                            value={batch.batchNo}
                                          >
                                            {batch.batchNo} — {batch.stockQty}{' '}
                                            {row.unit} · {formatInr(rate)}
                                            {batch.expiryDate
                                              ? ` · Exp: ${batch.expiryDate}`
                                              : ''}
                                          </SelectItem>
                                        )
                                      })
                                    )}
                                  </SelectGroup>
                                </SelectContent>
                              </Select>
                              {row.selectedBatchNo ? (
                                <Button
                                  aria-label={`Clear batch for ${row.itemName}`}
                                  onClick={() =>
                                    setBatchByRowKey((current) => ({
                                      ...current,
                                      [row.rowKey]: '',
                                    }))
                                  }
                                  size="icon-sm"
                                  type="button"
                                  variant="ghost"
                                >
                                  <XIcon className="size-3.5 text-muted-foreground" />
                                </Button>
                              ) : null}
                            </div>
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs tabular-nums">
                            {formatInr(row.unitRate)}
                          </TableCell>
                          <TableCell className="text-xs tabular-nums">
                            {row.selectedBatch &&
                            row.availableStock !== null &&
                            row.remainingAfter !== null ? (
                              isShort ? (
                                <span className="font-medium text-destructive">
                                  Short ({formatQty(row.availableStock)}{' '}
                                  {row.unit} left)
                                </span>
                              ) : (
                                <span className="text-muted-foreground">
                                  {formatQty(row.availableStock)} {'->'}{' '}
                                  <span className="font-medium text-foreground">
                                    {formatQty(row.remainingAfter)} {row.unit}
                                  </span>
                                </span>
                              )
                            ) : (
                              <span className="text-muted-foreground">
                                {row.hasSelectableBatches
                                  ? 'Select batch'
                                  : 'No batch stock'}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-right font-mono font-medium tabular-nums">
                            {formatInr(row.rowCost)}
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            ) : null}

            {selectedProcess ? (
              <div className="grid gap-3 rounded-md border border-border bg-muted/30 p-3 text-xs sm:grid-cols-5">
                <div>
                  <span className="text-muted-foreground">Finished good</span>
                  <p className="font-medium">{resolvedFinishedItemName}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Finished batch</span>
                  <p className="font-mono font-medium">
                    {batchNo.trim() || '—'}
                    {selectedFinishedItem
                      ? ` (+${formatQty(targetQty)} ${selectedFinishedItem.baseUnit})`
                      : ''}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Item issue</span>
                  <p className="font-mono font-medium">
                    {formatInr(scaledMaterial)}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Labour charge</span>
                  <p className="font-mono font-medium">
                    {formatInr(scaledLabour)}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Total cost</span>
                  <p className="font-mono font-semibold">
                    {formatInr(scaledTotal)} ({formatInr(costPerUnit)} / unit)
                  </p>
                </div>
              </div>
            ) : null}

            {formError ? (
              <p className="text-sm text-destructive">{formError}</p>
            ) : null}

            <div className="flex justify-end">
              <Button disabled={isRecording} type="submit">
                <PlusIcon data-icon="inline-start" />
                {isRecording ? 'Saving…' : 'Record production'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Production register</CardTitle>
          <CardDescription>
            {productions.length}{' '}
            {productions.length === 1 ? 'entry' : 'entries'}
          </CardDescription>
        </CardHeader>
        <CardContent className="px-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Process</TableHead>
                <TableHead>Finished good</TableHead>
                <TableHead>Item batches</TableHead>
                <TableHead>Labour</TableHead>
                <TableHead>Batch no</TableHead>
                <TableHead className="text-right">Qty</TableHead>
                <TableHead className="text-right">Item issue</TableHead>
                <TableHead className="text-right">Labour</TableHead>
                <TableHead className="text-right">Total cost</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {productions.length === 0 ? (
                <TableRow>
                  <TableCell
                    className="py-10 text-center text-muted-foreground"
                    colSpan={10}
                  >
                    No production entries yet.
                  </TableCell>
                </TableRow>
              ) : (
                productions.map((row) => {
                  const data = parseProductionData(row)
                  const batchSummary =
                    data.consumedBatches.length > 0
                      ? data.consumedBatches
                          .map((entry) =>
                            entry.batchNo
                              ? `${entry.itemName} [${entry.batchNo}: ${entry.qty} ${entry.unit}]`
                              : `${entry.itemName} [${entry.qty} ${entry.unit}]`,
                          )
                          .join(', ')
                      : '—'
                  return (
                    <TableRow key={row.id}>
                      <TableCell className="font-mono text-xs">
                        {data.productionDate}
                      </TableCell>
                      <TableCell className="font-medium">
                        {data.processName}
                      </TableCell>
                      <TableCell>{data.finishedItemName || '—'}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {batchSummary}
                      </TableCell>
                      <TableCell>{data.labourEmployeeName || '—'}</TableCell>
                      <TableCell className="font-mono text-xs">
                        {data.batchNo || '—'}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {data.producedQty}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatInr(data.materialCost)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatInr(data.labourCharge)}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatInr(data.totalCost)}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </WorkspacePage>
  )
}
