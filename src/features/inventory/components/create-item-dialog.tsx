import * as React from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'

import { Button } from '#/components/ui/button.tsx'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '#/components/ui/dialog.tsx'
import { Checkbox } from '#/components/ui/checkbox.tsx'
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
import { useWorkspace } from '#/features/app-shell/workspace-context.tsx'
import {
  formatGstRateLabel,
  gstRateOptions,
  itemGroups,
  unitOptions,
} from '#/features/app-shell/data/india-masters.ts'
import { getFormErrorMessage } from '#/features/app-shell/form-error.ts'
import { failForm } from '#/lib/form-validation.ts'
import { useTRPC } from '#/integrations/trpc/react.ts'
import { computeDiscountedSaleRate } from '#/features/inventory/item-service.ts'
import type { ItemRecord } from '#/features/inventory/item-service.ts'

const emptyForm = {
  name: '',
  companyName: '',
  alias: '',
  barcode: '',
  group: 'Fabrics',
  itemCategory: 'Raw Material',
  hsnCode: '',
  gstRate: '5.00',
  baseUnit: 'Meter',
  batchNo: '',
  purchaseRate: '',
  saleRate: '',
  discountPercent: '',
  saleRateDiscount: '',
  mrp: '',
  manufactureDate: '',
  expiryDate: '',
  reorderLevel: '',
  openingGodowns: [] as Array<string>,
  tracksInventory: 'yes',
}

function splitItemNameAndCompany(rawName: string): {
  name: string
  companyName: string
} {
  const match = rawName.trim().match(/^(.*?)\s*\(([^()]+)\)$/)
  if (!match || !match[1].trim()) {
    return { name: rawName, companyName: '' }
  }
  return { name: match[1].trim(), companyName: match[2].trim() }
}

function formatItemNameWithCompany(name: string, companyName: string): string {
  const base = name.trim()
  const company = companyName.trim()
  return company ? `${base} (${company})` : base
}

function formFromItem(item: ItemRecord): typeof emptyForm {
  const parsed = splitItemNameAndCompany(item.name)
  return {
    ...emptyForm,
    name: parsed.name,
    companyName: parsed.companyName,
    alias: item.alias,
    barcode: item.barcode ?? '',
    group: item.itemGroup,
    itemCategory:
      item.conversionFactor === 'Raw Material' ||
      item.conversionFactor === 'Finished Goods'
        ? item.conversionFactor
        : 'Raw Material',
    hsnCode: item.hsnCode,
    gstRate: item.gstRate,
    baseUnit: item.baseUnit,
    batchNo: item.alternateUnit || '',
    purchaseRate: item.purchaseRate,
    saleRate: item.saleRate,
    discountPercent:
      item.discountPercent && Number(item.discountPercent) > 0
        ? item.discountPercent
        : '',
    saleRateDiscount:
      item.saleRateDiscount && Number(item.saleRateDiscount) > 0
        ? item.saleRateDiscount
        : '',
    mrp: item.mrp,
    manufactureDate: item.manufactureDate ?? '',
    expiryDate: item.expiryDate ?? '',
    reorderLevel: item.reorderLevel,
    tracksInventory: item.tracksInventory ? 'yes' : 'no',
  }
}

type CreateItemDialogProps = {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  trigger?: React.ReactNode
  onCreated?: (item: ItemRecord) => void
  /** Edits this item instead of creating a new one. */
  item?: ItemRecord
}

export function CreateItemDialog({
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
  trigger,
  onCreated,
  item,
}: CreateItemDialogProps) {
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const { companyId, isReady, error: workspaceError, godowns } = useWorkspace()
  const godownNames = godowns.map((entry) => entry.name)

  const [internalOpen, setInternalOpen] = React.useState(false)
  const open = controlledOpen ?? internalOpen
  const setOpen = controlledOnOpenChange ?? setInternalOpen

  const [form, setForm] = React.useState(() =>
    item
      ? formFromItem(item)
      : {
          ...emptyForm,
          openingGodowns: godownNames[0] ? [godownNames[0]] : [],
        },
  )
  const [formError, setFormError] = React.useState<string | null>(null)

  const createItem = useMutation(
    trpc.inventory.createItemWithOpening.mutationOptions(),
  )
  const updateItem = useMutation(trpc.inventory.updateItem.mutationOptions())
  const isSaving = createItem.isPending || updateItem.isPending

  function updateForm(field: string, value: string) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  function toggleOpeningGodown(godownName: string, checked: boolean) {
    setForm((current) => ({
      ...current,
      openingGodowns: checked
        ? current.openingGodowns.includes(godownName)
          ? current.openingGodowns
          : [...current.openingGodowns, godownName]
        : current.openingGodowns.filter((entry) => entry !== godownName),
    }))
  }

  function resetForm() {
    setForm(
      item
        ? formFromItem(item)
        : {
            ...emptyForm,
            openingGodowns: godownNames[0] ? [godownNames[0]] : [],
          },
    )
    setFormError(null)
  }

  function handleOpenChange(next: boolean) {
    setOpen(next)
    if (!next) resetForm()
  }

  async function handleCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!companyId) {
      setFormError(
        isReady
          ? (workspaceError ??
              'No active company. Open Companies and create one.')
          : 'Workspace is still loading. Try again in a moment.',
      )
      return
    }
    if (!form.name.trim()) {
      return failForm(setFormError, 'Item name is required.')
    }
    if (!form.hsnCode.trim()) {
      return failForm(setFormError, 'HSN code is required.')
    }
    if (
      form.manufactureDate &&
      form.expiryDate &&
      form.expiryDate < form.manufactureDate
    ) {
      return failForm(
        setFormError,
        'Expiry date cannot be earlier than manufacture date.',
      )
    }
    if (form.discountPercent.trim()) {
      const percent = Number(form.discountPercent)
      if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
        return failForm(
          setFormError,
          'Percentage discount must be between 0 and 100.',
        )
      }
    }
    if (form.saleRateDiscount.trim()) {
      const flat = Number(form.saleRateDiscount)
      if (!Number.isFinite(flat) || flat < 0) {
        return failForm(
          setFormError,
          'Sale rate discount cannot be negative.',
        )
      }
    }

    setFormError(null)
    const details = {
      companyId,
      name: formatItemNameWithCompany(form.name, form.companyName),
      alias: form.alias.trim(),
      barcode: form.barcode.trim(),
      itemGroup: form.group,
      hsnCode: form.hsnCode.trim(),
      gstRate: form.gstRate,
      baseUnit: form.baseUnit,
      alternateUnit: form.batchNo.trim(),
      conversionFactor: form.itemCategory,
      mrp: form.mrp || '0.00',
      reorderLevel: form.reorderLevel || '0',
      manufactureDate: form.manufactureDate.trim(),
      expiryDate: form.expiryDate.trim(),
      discountPercent: form.discountPercent.trim() || '0',
      saleRateDiscount: form.saleRateDiscount.trim() || '0.00',
      purchaseRate: form.purchaseRate || '0.00',
      saleRate: form.saleRate || '0.00',
      tracksInventory: form.tracksInventory === 'yes',
    }
    try {
      if (item) {
        await updateItem.mutateAsync({ ...details, itemId: item.id })
      } else {
        const result = await createItem.mutateAsync({
          ...details,
          openingQuantity: null,
          openingOccurredOn: new Date().toISOString().slice(0, 10),
        })
        onCreated?.(result.item)
      }
      await queryClient.invalidateQueries({
        queryKey: trpc.inventory.listItems.queryKey({ companyId }),
      })
      await queryClient.invalidateQueries({
        queryKey: trpc.inventory.listStockBalances.queryKey({ companyId }),
      })
      resetForm()
      setOpen(false)
      toast.success(item ? 'Item updated.' : 'Item created.')
    } catch (error) {
      setFormError(getFormErrorMessage(error))
    }
  }

  const hasDiscount =
    Number(form.discountPercent || 0) > 0 ||
    Number(form.saleRateDiscount || 0) > 0
  const effectiveSaleRate = hasDiscount
    ? computeDiscountedSaleRate(
        form.saleRate,
        form.discountPercent,
        form.saleRateDiscount,
      )
    : null

  const dialog = (
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>{item ? 'Edit item' : 'New item'}</DialogTitle>
        <DialogDescription>
          {item
            ? 'Barcode, HSN, GST rate, units and rates.'
            : 'HSN, GST rate, units, rates and any stock you already have.'}
        </DialogDescription>
      </DialogHeader>
      <form className="flex flex-col gap-4" onSubmit={handleCreate}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label className="text-sm" htmlFor="item-name">
              Item name
            </Label>
            <Input
              id="item-name"
              onChange={(event) => updateForm('name', event.target.value)}
              required
              value={form.name}
            />
          </div>
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label className="text-sm" htmlFor="item-company-name">
              Company name
            </Label>
            <Input
              id="item-company-name"
              onChange={(event) => updateForm('companyName', event.target.value)}
              placeholder="Optional"
              value={form.companyName}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label className="text-sm" htmlFor="item-alias">
              Alias / code
            </Label>
            <Input
              id="item-alias"
              onChange={(event) => updateForm('alias', event.target.value)}
              value={form.alias}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label className="text-sm" htmlFor="item-barcode">
              Barcode (EAN / UPC)
            </Label>
            <Input
              id="item-barcode"
              inputMode="numeric"
              onChange={(event) => updateForm('barcode', event.target.value)}
              onKeyDown={(event) => {
                // Scanners end with Enter; keep it from submitting the form.
                if (event.key === 'Enter') event.preventDefault()
              }}
              placeholder="Optional"
              value={form.barcode}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Item Type</span>
            <Select
              onValueChange={(value) => updateForm('group', value)}
              value={form.group}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {itemGroups.map((group) => (
                    <SelectItem key={group} value={group}>
                      {group}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Item Group</span>
            <Select
              onValueChange={(value) => updateForm('itemCategory', value)}
              value={form.itemCategory}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="Raw Material">Raw Material</SelectItem>
                  <SelectItem value="Finished Goods">Finished Goods</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label className="text-sm" htmlFor="item-hsn">
              HSN / SAC
            </Label>
            <Input
              id="item-hsn"
              onChange={(event) => updateForm('hsnCode', event.target.value)}
              required
              value={form.hsnCode}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">GST tax slab</span>
            <Select
              onValueChange={(value) => updateForm('gstRate', value)}
              value={form.gstRate}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {gstRateOptions.map((rate) => (
                    <SelectItem key={rate} value={rate}>
                      {formatGstRateLabel(rate)}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Main unit</span>
            <Select
              onValueChange={(value) => updateForm('baseUnit', value)}
              value={form.baseUnit}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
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
          <div className="flex flex-col gap-1.5">
            <Label className="text-sm" htmlFor="item-pur">
              Purchase rate
            </Label>
            <Input
              id="item-pur"
              onChange={(event) =>
                updateForm('purchaseRate', event.target.value)
              }
              value={form.purchaseRate}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label className="text-sm" htmlFor="item-sale">
              Sale rate
            </Label>
            <Input
              id="item-sale"
              onChange={(event) => updateForm('saleRate', event.target.value)}
              value={form.saleRate}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label className="text-sm" htmlFor="item-discount-pct">
              Percentage discount (%)
            </Label>
            <Input
              id="item-discount-pct"
              inputMode="decimal"
              max="100"
              min="0"
              onChange={(event) =>
                updateForm('discountPercent', event.target.value)
              }
              placeholder="0"
              step="0.01"
              type="number"
              value={form.discountPercent}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label className="text-sm" htmlFor="item-sale-discount">
              Sale rate discount (₹)
            </Label>
            <Input
              id="item-sale-discount"
              inputMode="decimal"
              min="0"
              onChange={(event) =>
                updateForm('saleRateDiscount', event.target.value)
              }
              placeholder="0.00"
              step="0.01"
              type="number"
              value={form.saleRateDiscount}
            />
          </div>
          {effectiveSaleRate && Number(form.saleRate || 0) > 0 ? (
            <p className="text-xs text-muted-foreground sm:col-span-2">
              Effective sale rate:{' '}
              <span className="font-medium tabular-nums text-foreground">
                ₹{effectiveSaleRate}
              </span>
            </p>
          ) : null}
          <div className="flex flex-col gap-1.5">
            <Label className="text-sm" htmlFor="item-batch-no">
              Batch No
            </Label>
            <Input
              id="item-batch-no"
              onChange={(event) => updateForm('batchNo', event.target.value)}
              placeholder="Optional"
              value={form.batchNo}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label className="text-sm" htmlFor="item-mfg-date">
              Manufacture date
            </Label>
            <Input
              id="item-mfg-date"
              onChange={(event) =>
                updateForm('manufactureDate', event.target.value)
              }
              type="date"
              value={form.manufactureDate}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label className="text-sm" htmlFor="item-exp-date">
              Expiry date
            </Label>
            <Input
              id="item-exp-date"
              min={form.manufactureDate || undefined}
              onChange={(event) => updateForm('expiryDate', event.target.value)}
              type="date"
              value={form.expiryDate}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label className="text-sm" htmlFor="item-mrp">
              MRP
            </Label>
            <Input
              id="item-mrp"
              onChange={(event) => updateForm('mrp', event.target.value)}
              placeholder="Optional"
              value={form.mrp}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label className="text-sm" htmlFor="item-reorder">
              Reorder level
            </Label>
            <Input
              id="item-reorder"
              onChange={(event) =>
                updateForm('reorderLevel', event.target.value)
              }
              placeholder="Optional"
              value={form.reorderLevel}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Track inventory</span>
            <Select
              onValueChange={(value) => updateForm('tracksInventory', value)}
              value={form.tracksInventory}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="yes">Yes — stock item</SelectItem>
                  <SelectItem value="no">No — service / non-stock</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
          {item ? null : (
            <div className="flex flex-col gap-1.5 sm:col-span-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium">Opening godown</span>
                  {form.openingGodowns.length > 0 ? (
                    <span className="text-xs text-muted-foreground">
                      {form.openingGodowns.length} selected
                    </span>
                  ) : null}
                </div>
                {godownNames.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No godowns configured.
                  </p>
                ) : (
                  <div className="grid gap-2 rounded-md border border-border p-3 sm:grid-cols-2">
                    {godownNames.map((godown, index) => {
                      const checkboxId = `item-opening-godown-${index}`
                      const checked = form.openingGodowns.includes(godown)
                      return (
                        <div className="flex items-center gap-2" key={godown}>
                          <Checkbox
                            checked={checked}
                            disabled={form.tracksInventory !== 'yes'}
                            id={checkboxId}
                            onCheckedChange={(nextChecked) =>
                              toggleOpeningGodown(godown, nextChecked === true)
                            }
                          />
                          <Label
                            className="cursor-pointer text-sm font-normal"
                            htmlFor={checkboxId}
                          >
                            {godown}
                          </Label>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
          )}
        </div>
        {formError ? (
          <p className="text-sm text-destructive">{formError}</p>
        ) : null}
        <DialogFooter>
          <Button disabled={isSaving} type="submit">
            {isSaving ? 'Saving…' : 'Save item'}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )

  if (trigger) {
    return (
      <Dialog onOpenChange={handleOpenChange} open={open}>
        <DialogTrigger asChild>{trigger}</DialogTrigger>
        {dialog}
      </Dialog>
    )
  }

  return (
    <Dialog onOpenChange={handleOpenChange} open={open}>
      {dialog}
    </Dialog>
  )
}
