import * as React from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ClipboardListIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '#/components/ui/button.tsx'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#/components/ui/card.tsx'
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
import { WorkspacePage } from '#/features/app-shell/components/workspace-page.tsx'
import { toastActionError } from '#/features/app-shell/form-error.ts'
import { unitOptions } from '#/features/app-shell/data/india-masters.ts'
import { useWorkspace } from '#/features/app-shell/workspace-context.tsx'
import {
  formatItemNameWithCompany,
  splitItemNameAndCompany,
} from '#/features/inventory/components/create-item-dialog.tsx'
import {
  useItemsList,
  usePartiesList,
} from '#/features/masters/use-master-data.ts'
import { useTRPC } from '#/integrations/trpc/react.ts'
import { formatInr } from '#/lib/format-inr.ts'
import { failForm } from '#/lib/form-validation.ts'
import type { PartyRecord } from '#/features/parties/party-service.ts'

export type ProcessRawItem = {
  key: string
  itemId: string
  itemName: string
  qty: string
  unit: string
  rate: string
  amount: string
}

export type ManufacturingProcessData = {
  processName: string
  companyName: string
  finishedItemId: string
  finishedItemName: string
  finishedQty: string
  finishedUnit: string
  rawItems: Array<ProcessRawItem>
  packagingItems: Array<ProcessRawItem>
  labourCharge: string
  materialCost: string
  totalCost: string
  costPerUnit: string
}

function parseItemRows(raw: unknown): Array<ProcessRawItem> {
  if (!Array.isArray(raw)) return []
  return raw.map((entry) => {
    const row = entry as Record<string, unknown>
    return {
      key: String(row.key ?? crypto.randomUUID()),
      itemId: String(row.itemId ?? ''),
      itemName: String(row.itemName ?? ''),
      qty: String(row.qty ?? '1'),
      unit: String(row.unit ?? ''),
      rate: String(row.rate ?? '0.00'),
      amount: String(row.amount ?? '0.00'),
    }
  })
}

export function parseProcessData(party: PartyRecord): ManufacturingProcessData {
  try {
    const parsed = JSON.parse(party.billingAddress ?? '') as Record<
      string,
      unknown
    >
    const rawItems = parseItemRows(parsed.rawItems)
    const packagingItems = parseItemRows(parsed.packagingItems)
    const processName = String(parsed.processName ?? party.name)
    const split = splitItemNameAndCompany(processName)
    return {
      processName,
      companyName: String(parsed.companyName ?? split.companyName),
      finishedItemId: String(parsed.finishedItemId ?? ''),
      finishedItemName: String(parsed.finishedItemName ?? ''),
      finishedQty: String(parsed.finishedQty ?? '1'),
      finishedUnit: String(parsed.finishedUnit ?? ''),
      rawItems,
      packagingItems,
      labourCharge: String(parsed.labourCharge ?? '0.00'),
      materialCost: String(parsed.materialCost ?? '0.00'),
      totalCost: String(parsed.totalCost ?? party.creditLimit ?? '0.00'),
      costPerUnit: String(parsed.costPerUnit ?? '0.00'),
    }
  } catch {
    const split = splitItemNameAndCompany(party.name)
    return {
      processName: party.name,
      companyName: split.companyName,
      finishedItemId: '',
      finishedItemName: '',
      finishedQty: '1',
      finishedUnit: '',
      rawItems: [],
      packagingItems: [],
      labourCharge: '0.00',
      materialCost: '0.00',
      totalCost: party.creditLimit ?? '0.00',
      costPerUnit: '0.00',
    }
  }
}

function createEmptyRawItem(): ProcessRawItem {
  return {
    key: crypto.randomUUID(),
    itemId: '',
    itemName: '',
    qty: '1',
    unit: '',
    rate: '0.00',
    amount: '0.00',
  }
}

export function ManufacturingProcessPanel() {
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const { companyId, isReady, error: workspaceError } = useWorkspace()

  const itemsQuery = useItemsList()
  const partiesQuery = usePartiesList()
  const createParty = useMutation(trpc.parties.create.mutationOptions())
  const updateParty = useMutation(trpc.parties.update.mutationOptions())
  const createItemMutation = useMutation(
    trpc.inventory.createItem.mutationOptions(),
  )
  const updateItemMutation = useMutation(
    trpc.inventory.updateItem.mutationOptions(),
  )
  const isSaving =
    createParty.isPending ||
    updateParty.isPending ||
    createItemMutation.isPending ||
    updateItemMutation.isPending

  const items = itemsQuery.data
  const rawMaterialItems = items.filter(
    (item) => item.conversionFactor === 'Raw Material',
  )
  const packagingMaterialItems = items.filter(
    (item) => item.conversionFactor === 'Packaging Material',
  )
  const processes = partiesQuery.data.filter(
    (party) => party.partyType === 'mfg_process',
  )

  const [editingId, setEditingId] = React.useState<string | null>(null)
  const [processName, setProcessName] = React.useState('')
  const [companyName, setCompanyName] = React.useState('')
  const [finishedItemId, setFinishedItemId] = React.useState('')
  const [finishedQty, setFinishedQty] = React.useState('1')
  const [finishedUnit, setFinishedUnit] = React.useState('Meter')
  const [rawItems, setRawItems] = React.useState<Array<ProcessRawItem>>([
    createEmptyRawItem(),
  ])
  const [packagingItems, setPackagingItems] = React.useState<
    Array<ProcessRawItem>
  >([createEmptyRawItem()])
  const [labourCharge, setLabourCharge] = React.useState('0.00')
  const [formError, setFormError] = React.useState<string | null>(null)

  const computedRows = React.useMemo(() => {
    return rawItems.map((row) => {
      const qtyNum = Number(row.qty || 0)
      const rateNum = Number(row.rate || 0)
      const amt =
        Number.isFinite(qtyNum) && Number.isFinite(rateNum)
          ? qtyNum * rateNum
          : 0
      return {
        ...row,
        amount: amt.toFixed(2),
      }
    })
  }, [rawItems])

  const computedPackagingRows = React.useMemo(() => {
    return packagingItems.map((row) => {
      const qtyNum = Number(row.qty || 0)
      const rateNum = Number(row.rate || 0)
      const amt =
        Number.isFinite(qtyNum) && Number.isFinite(rateNum)
          ? qtyNum * rateNum
          : 0
      return {
        ...row,
        amount: amt.toFixed(2),
      }
    })
  }, [packagingItems])

  const materialCost = React.useMemo(() => {
    const rawSum = computedRows.reduce(
      (sum, row) => sum + Number(row.amount || 0),
      0,
    )
    const pkgSum = computedPackagingRows.reduce(
      (sum, row) => sum + Number(row.amount || 0),
      0,
    )
    return rawSum + pkgSum
  }, [computedPackagingRows, computedRows])

  const labourNum = Number(labourCharge || 0)
  const totalCost = materialCost + (Number.isFinite(labourNum) ? labourNum : 0)
  const finishedQtyNum = Number(finishedQty || 1)
  const costPerUnit =
    Number.isFinite(finishedQtyNum) && finishedQtyNum > 0
      ? totalCost / finishedQtyNum
      : totalCost

  function updateRawRow(key: string, patch: Partial<ProcessRawItem>) {
    setRawItems((current) =>
      current.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    )
  }

  function selectRawItem(key: string, itemId: string) {
    if (itemId === '__clear__') {
      updateRawRow(key, {
        itemId: '',
        itemName: '',
        unit: '',
        rate: '0.00',
      })
      return
    }
    const matched = rawMaterialItems.find((entry) => entry.id === itemId)
    if (!matched) return
    updateRawRow(key, {
      itemId: matched.id,
      itemName: matched.name,
      unit: matched.baseUnit,
      rate: matched.purchaseRate || '0.00',
    })
  }

  function updatePackagingRow(key: string, patch: Partial<ProcessRawItem>) {
    setPackagingItems((current) =>
      current.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    )
  }

  function selectPackagingItem(key: string, itemId: string) {
    if (itemId === '__clear__') {
      updatePackagingRow(key, {
        itemId: '',
        itemName: '',
        unit: '',
        rate: '0.00',
      })
      return
    }
    const matched = packagingMaterialItems.find((entry) => entry.id === itemId)
    if (!matched) return
    updatePackagingRow(key, {
      itemId: matched.id,
      itemName: matched.name,
      unit: matched.baseUnit,
      rate: matched.purchaseRate || '0.00',
    })
  }

  function resetForm() {
    setEditingId(null)
    setProcessName('')
    setCompanyName('')
    setFinishedItemId('')
    setFinishedQty('1')
    setFinishedUnit('Meter')
    setRawItems([createEmptyRawItem()])
    setPackagingItems([createEmptyRawItem()])
    setLabourCharge('0.00')
    setFormError(null)
  }

  function loadProcess(party: PartyRecord) {
    const data = parseProcessData(party)
    const parsedName = splitItemNameAndCompany(data.processName)
    setEditingId(party.id)
    setProcessName(parsedName.name)
    setCompanyName(data.companyName || parsedName.companyName)
    setFinishedItemId(data.finishedItemId)
    setFinishedQty(data.finishedQty)
    setFinishedUnit(data.finishedUnit || 'Meter')
    setRawItems(
      data.rawItems.length > 0 ? data.rawItems : [createEmptyRawItem()],
    )
    setPackagingItems(
      data.packagingItems.length > 0
        ? data.packagingItems
        : [createEmptyRawItem()],
    )
    setLabourCharge(data.labourCharge)
    setFormError(null)
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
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
    if (!processName.trim()) {
      return failForm(setFormError, 'Process name is required.')
    }
    const trimmedName = formatItemNameWithCompany(processName, companyName)
    const validRaw = computedRows.filter((row) => row.itemId)
    if (validRaw.length === 0) {
      return failForm(setFormError, 'Select at least one raw material item.')
    }
    const validPackaging = computedPackagingRows.filter((row) => row.itemId)

    setFormError(null)
    try {
      let finishedItem =
        items.find((entry) => entry.id === finishedItemId) ??
        items.find(
          (entry) =>
            entry.name.trim().toLowerCase() === trimmedName.toLowerCase(),
        )
      let createdNewItem = false
      const usedInputIds = new Set([
        ...validRaw.map((row) => row.itemId),
        ...validPackaging.map((row) => row.itemId),
      ])

      if (!finishedItem) {
        const firstRawItem = items.find(
          (entry) => entry.id === validRaw[0]?.itemId,
        )
        finishedItem = await createItemMutation.mutateAsync({
          companyId,
          name: trimmedName,
          alias: '',
          barcode: '',
          itemGroup: 'Finished Goods',
          hsnCode: firstRawItem?.hsnCode || '0000',
          gstRate: firstRawItem?.gstRate || '5.00',
          baseUnit: finishedUnit || 'Meter',
          alternateUnit: '',
          conversionFactor: 'Finished Goods',
          mrp: '0.00',
          reorderLevel: '0',
          manufactureDate: '',
          expiryDate: '',
          discountPercent: '0',
          saleRateDiscount: '0.00',
          purchaseRate: costPerUnit.toFixed(2),
          saleRate: '0.00',
          tracksInventory: true,
        })
        createdNewItem = true
      } else if (
        finishedItem.conversionFactor !== 'Finished Goods' &&
        !usedInputIds.has(finishedItem.id)
      ) {
        finishedItem = await updateItemMutation.mutateAsync({
          companyId,
          itemId: finishedItem.id,
          name: finishedItem.name,
          alias: finishedItem.alias,
          barcode: finishedItem.barcode ?? '',
          itemGroup: finishedItem.itemGroup || 'Finished Goods',
          hsnCode: finishedItem.hsnCode,
          gstRate: finishedItem.gstRate,
          baseUnit: finishedUnit || finishedItem.baseUnit,
          alternateUnit: finishedItem.alternateUnit,
          conversionFactor: 'Finished Goods',
          mrp: finishedItem.mrp,
          reorderLevel: finishedItem.reorderLevel,
          manufactureDate: finishedItem.manufactureDate ?? '',
          expiryDate: finishedItem.expiryDate ?? '',
          discountPercent: finishedItem.discountPercent ?? '0',
          saleRateDiscount: finishedItem.saleRateDiscount ?? '0.00',
          purchaseRate: finishedItem.purchaseRate,
          saleRate: finishedItem.saleRate,
          tracksInventory: finishedItem.tracksInventory,
        })
      }

      const data: ManufacturingProcessData = {
        processName: trimmedName,
        companyName: companyName.trim(),
        finishedItemId: finishedItem.id,
        finishedItemName: finishedItem.name,
        finishedQty: finishedQty.trim() || '1',
        finishedUnit,
        rawItems: validRaw,
        packagingItems: validPackaging,
        labourCharge: (Number.isFinite(labourNum) ? labourNum : 0).toFixed(2),
        materialCost: materialCost.toFixed(2),
        totalCost: totalCost.toFixed(2),
        costPerUnit: costPerUnit.toFixed(2),
      }

      const payload = {
        companyId,
        name: trimmedName,
        partyType: 'mfg_process' as const,
        gstin: null,
        stateCode: '27',
        creditLimit: data.totalCost,
        paymentTermsDays: 0,
        pan: '',
        addressLine1: data.finishedItemName,
        addressLine2: data.finishedQty,
        city: data.labourCharge,
        pincode: '',
        contactPhone: '',
        contactEmail: '',
        billingAddress: JSON.stringify(data),
        shippingAddress: '',
      }

      if (editingId) {
        await updateParty.mutateAsync({ ...payload, id: editingId })
      } else {
        await createParty.mutateAsync({
          ...payload,
          receivableAccountId: null,
          payableAccountId: null,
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
      resetForm()
      toast.success(
        editingId
          ? 'Process updated.'
          : createdNewItem
            ? 'Process saved and finished good item created (0 qty).'
            : 'Process saved.',
      )
    } catch (error) {
      toastActionError(error, 'Could not save process')
    }
  }

  return (
    <WorkspacePage
      description="Define manufacturing formulas, issued items, labour charges, and finished good cost."
      title="Manufacturing — Process"
    >
      {workspaceError ? (
        <p className="text-sm text-destructive">{workspaceError}</p>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ClipboardListIcon className="size-4 text-muted-foreground" />
            {editingId ? 'Edit process formula' : 'New process formula'}
          </CardTitle>
          <CardDescription>
            Formula: Total cost = Item issue cost + Labour charge · Cost per
            unit = Total cost / Output qty
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="flex flex-col gap-4" onSubmit={handleSave}>
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="mfg-proc-name">
                  Create new finish good item
                </Label>
                <Input
                  id="mfg-proc-name"
                  onChange={(event) => setProcessName(event.target.value)}
                  placeholder="e.g. Stitching / Assembly"
                  required
                  value={processName}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="mfg-finished-qty">Output qty</Label>
                <Input
                  id="mfg-finished-qty"
                  inputMode="decimal"
                  onChange={(event) => setFinishedQty(event.target.value)}
                  value={finishedQty}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="mfg-company-name">Company name</Label>
                <Input
                  id="mfg-company-name"
                  onChange={(event) => setCompanyName(event.target.value)}
                  placeholder="Optional"
                  value={companyName}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="mfg-finished-unit">Unit</Label>
                <Select onValueChange={setFinishedUnit} value={finishedUnit}>
                  <SelectTrigger className="w-full" id="mfg-finished-unit">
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

            <div className="overflow-x-auto rounded-md border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="min-w-28">
                      Create new finish good item
                    </TableHead>
                    <TableHead className="min-w-52">Item name</TableHead>
                    <TableHead className="w-28 min-w-24">Qty</TableHead>
                    <TableHead className="w-12" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {computedRows.map((row, index) => (
                    <TableRow key={row.key}>
                      <TableCell className="text-xs text-muted-foreground">
                        {processName.trim()
                          ? formatItemNameWithCompany(processName, companyName)
                          : `Step ${index + 1}`}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Select
                            onValueChange={(val) => selectRawItem(row.key, val)}
                            value={row.itemId}
                          >
                            <SelectTrigger className="w-full min-w-44">
                              <SelectValue placeholder="Select raw material" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectGroup>
                                {row.itemId ? (
                                  <SelectItem value="__clear__">
                                    Clear selection
                                  </SelectItem>
                                ) : null}
                                {rawMaterialItems.length === 0 ? (
                                  <div className="px-2 py-1.5 text-xs text-muted-foreground">
                                    No Raw Material items found
                                  </div>
                                ) : (
                                  rawMaterialItems.map((item) => (
                                    <SelectItem key={item.id} value={item.id}>
                                      {item.name}
                                    </SelectItem>
                                  ))
                                )}
                              </SelectGroup>
                            </SelectContent>
                          </Select>
                          {row.itemId ? (
                            <Button
                              aria-label="Clear selected item"
                              onClick={() =>
                                selectRawItem(row.key, '__clear__')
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
                      <TableCell>
                        <Input
                          className="w-full tabular-nums"
                          inputMode="decimal"
                          onChange={(event) =>
                            updateRawRow(row.key, { qty: event.target.value })
                          }
                          value={row.qty}
                        />
                      </TableCell>
                      <TableCell className="text-right">
                        {rawItems.length > 1 ? (
                          <Button
                            onClick={() =>
                              setRawItems((current) =>
                                current.filter((item) => item.key !== row.key),
                              )
                            }
                            size="icon-sm"
                            type="button"
                            variant="ghost"
                          >
                            <Trash2Icon className="text-destructive" />
                          </Button>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))}
                  <TableRow>
                    <TableCell colSpan={4}>
                      <Button
                        className="h-8 w-full justify-start gap-1.5 text-xs text-muted-foreground"
                        onClick={() =>
                          setRawItems((current) => [
                            ...current,
                            createEmptyRawItem(),
                          ])
                        }
                        type="button"
                        variant="ghost"
                      >
                        <PlusIcon className="size-3.5" />
                        Add item
                      </Button>
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>

              <div className="grid gap-4 border-t border-border p-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
                <div className="flex flex-col gap-2">
                  <Label className="text-xs font-medium text-muted-foreground">
                    Packaging material
                  </Label>
                  {computedPackagingRows.map((pkg) => (
                    <div
                      className="grid grid-cols-[minmax(10rem,1fr)_5rem_4rem_2rem] items-center gap-2"
                      key={pkg.key}
                    >
                      <div className="flex items-center gap-1">
                        <Select
                          onValueChange={(val) =>
                            selectPackagingItem(pkg.key, val)
                          }
                          value={pkg.itemId}
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue placeholder="Select packaging" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              {pkg.itemId ? (
                                <SelectItem value="__clear__">
                                  Clear selection
                                </SelectItem>
                              ) : null}
                              {packagingMaterialItems.length === 0 ? (
                                <div className="px-2 py-1.5 text-xs text-muted-foreground">
                                  No Packaging Material items
                                </div>
                              ) : (
                                packagingMaterialItems.map((item) => (
                                  <SelectItem key={item.id} value={item.id}>
                                    {item.name}
                                  </SelectItem>
                                ))
                              )}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                        {pkg.itemId ? (
                          <Button
                            aria-label="Clear selected packaging item"
                            onClick={() =>
                              selectPackagingItem(pkg.key, '__clear__')
                            }
                            size="icon-sm"
                            type="button"
                            variant="ghost"
                          >
                            <XIcon className="size-3.5 text-muted-foreground" />
                          </Button>
                        ) : null}
                      </div>
                      <Input
                        className="w-full tabular-nums"
                        inputMode="decimal"
                        onChange={(event) =>
                          updatePackagingRow(pkg.key, {
                            qty: event.target.value,
                          })
                        }
                        placeholder="Qty"
                        value={pkg.qty}
                      />
                      <span className="truncate text-xs text-muted-foreground">
                        {pkg.unit || '—'}
                      </span>
                      {packagingItems.length > 1 ? (
                        <Button
                          onClick={() =>
                            setPackagingItems((current) =>
                              current.filter((entry) => entry.key !== pkg.key),
                            )
                          }
                          size="icon-sm"
                          type="button"
                          variant="ghost"
                        >
                          <Trash2Icon className="text-destructive" />
                        </Button>
                      ) : (
                        <span />
                      )}
                    </div>
                  ))}
                  <Button
                    className="h-7 w-fit justify-start gap-1 px-2 text-xs text-muted-foreground"
                    onClick={() =>
                      setPackagingItems((current) => [
                        ...current,
                        createEmptyRawItem(),
                      ])
                    }
                    type="button"
                    variant="ghost"
                  >
                    <PlusIcon className="size-3" />
                    Add packaging
                  </Button>
                </div>

                <div className="flex flex-col gap-2">
                  <Label
                    className="text-xs font-medium text-muted-foreground"
                    htmlFor="mfg-labour-charge"
                  >
                    Labour charge
                  </Label>
                  <Input
                    className="w-full tabular-nums"
                    id="mfg-labour-charge"
                    inputMode="decimal"
                    onChange={(event) => setLabourCharge(event.target.value)}
                    placeholder="0.00"
                    value={labourCharge}
                  />
                </div>
              </div>
            </div>

            {formError ? (
              <p className="text-sm text-destructive">{formError}</p>
            ) : null}

            <div className="flex justify-end gap-2">
              {editingId ? (
                <Button onClick={resetForm} type="button" variant="outline">
                  Cancel
                </Button>
              ) : null}
              <Button disabled={isSaving} type="submit">
                <PlusIcon data-icon="inline-start" />
                {isSaving
                  ? 'Saving…'
                  : editingId
                    ? 'Update process'
                    : 'Save process'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Saved processes</CardTitle>
          <CardDescription>
            {processes.length}{' '}
            {processes.length === 1 ? 'process' : 'processes'}
          </CardDescription>
        </CardHeader>
        <CardContent className="px-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Create new finish good item</TableHead>
                <TableHead>Item name</TableHead>
                <TableHead>Qty</TableHead>
                <TableHead>Packaging material</TableHead>
                <TableHead className="text-right">Labour charge</TableHead>
                <TableHead className="w-14" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {processes.length === 0 ? (
                <TableRow>
                  <TableCell
                    className="py-10 text-center text-muted-foreground"
                    colSpan={6}
                  >
                    No manufacturing processes saved yet.
                  </TableCell>
                </TableRow>
              ) : (
                processes.map((proc) => {
                  const data = parseProcessData(proc)
                  const totalQty = data.rawItems.reduce(
                    (sum, row) => sum + Number(row.qty || 0),
                    0,
                  )
                  const pkgSummary =
                    data.packagingItems.length > 0
                      ? data.packagingItems
                          .map(
                            (pkg) =>
                              `${pkg.itemName} (${pkg.qty} ${pkg.unit || ''})`.trim(),
                          )
                          .join(', ')
                      : '—'
                  return (
                    <TableRow key={proc.id}>
                      <TableCell className="font-medium">
                        {data.processName}
                      </TableCell>
                      <TableCell>
                        {data.finishedItemName ||
                          data.rawItems.map((r) => r.itemName).join(', ')}
                      </TableCell>
                      <TableCell className="tabular-nums">{totalQty}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {pkgSummary}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatInr(data.labourCharge)}
                      </TableCell>
                      <TableCell>
                        <Button
                          aria-label={`Edit ${data.processName}`}
                          onClick={() => loadProcess(proc)}
                          size="icon-sm"
                          type="button"
                          variant="ghost"
                        >
                          <PencilIcon />
                        </Button>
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
