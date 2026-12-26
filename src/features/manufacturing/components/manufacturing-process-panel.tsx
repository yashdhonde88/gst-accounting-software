import * as React from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ClipboardListIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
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
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '#/components/ui/table.tsx'
import { WorkspacePage } from '#/features/app-shell/components/workspace-page.tsx'
import { toastActionError } from '#/features/app-shell/form-error.ts'
import { useWorkspace } from '#/features/app-shell/workspace-context.tsx'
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
  finishedItemId: string
  finishedItemName: string
  finishedQty: string
  rawItems: Array<ProcessRawItem>
  labourCharge: string
  materialCost: string
  totalCost: string
  costPerUnit: string
}

export function parseProcessData(party: PartyRecord): ManufacturingProcessData {
  try {
    const parsed = JSON.parse(party.billingAddress ?? '') as Record<
      string,
      unknown
    >
    const rawItems = Array.isArray(parsed.rawItems)
      ? parsed.rawItems.map((entry) => {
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
      : []
    return {
      processName: String(parsed.processName ?? party.name),
      finishedItemId: String(parsed.finishedItemId ?? ''),
      finishedItemName: String(parsed.finishedItemName ?? ''),
      finishedQty: String(parsed.finishedQty ?? '1'),
      rawItems,
      labourCharge: String(parsed.labourCharge ?? '0.00'),
      materialCost: String(parsed.materialCost ?? '0.00'),
      totalCost: String(parsed.totalCost ?? party.creditLimit ?? '0.00'),
      costPerUnit: String(parsed.costPerUnit ?? '0.00'),
    }
  } catch {
    return {
      processName: party.name,
      finishedItemId: '',
      finishedItemName: '',
      finishedQty: '1',
      rawItems: [],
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
  const isSaving = createParty.isPending || updateParty.isPending

  const items = itemsQuery.data
  const processes = partiesQuery.data.filter(
    (party) => party.partyType === 'mfg_process',
  )

  const [editingId, setEditingId] = React.useState<string | null>(null)
  const [processName, setProcessName] = React.useState('')
  const [finishedItemId, setFinishedItemId] = React.useState('')
  const [finishedQty, setFinishedQty] = React.useState('1')
  const [rawItems, setRawItems] = React.useState<Array<ProcessRawItem>>([
    createEmptyRawItem(),
  ])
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

  const materialCost = React.useMemo(() => {
    return computedRows.reduce((sum, row) => sum + Number(row.amount || 0), 0)
  }, [computedRows])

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
    const matched = items.find((entry) => entry.id === itemId)
    if (!matched) return
    updateRawRow(key, {
      itemId: matched.id,
      itemName: matched.name,
      unit: matched.baseUnit,
      rate: matched.purchaseRate || '0.00',
    })
  }

  function resetForm() {
    setEditingId(null)
    setProcessName('')
    setFinishedItemId('')
    setFinishedQty('1')
    setRawItems([createEmptyRawItem()])
    setLabourCharge('0.00')
    setFormError(null)
  }

  function loadProcess(party: PartyRecord) {
    const data = parseProcessData(party)
    setEditingId(party.id)
    setProcessName(data.processName)
    setFinishedItemId(data.finishedItemId)
    setFinishedQty(data.finishedQty)
    setRawItems(
      data.rawItems.length > 0 ? data.rawItems : [createEmptyRawItem()],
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
    const trimmedName = processName.trim()
    if (!trimmedName) {
      return failForm(setFormError, 'Process name is required.')
    }
    const validRaw = computedRows.filter((row) => row.itemId)
    if (validRaw.length === 0) {
      return failForm(setFormError, 'Select at least one issued item.')
    }

    const finishedItem = items.find((entry) => entry.id === finishedItemId)
    const data: ManufacturingProcessData = {
      processName: trimmedName,
      finishedItemId: finishedItem?.id ?? '',
      finishedItemName: finishedItem?.name ?? '',
      finishedQty: finishedQty.trim() || '1',
      rawItems: validRaw,
      labourCharge: (Number.isFinite(labourNum) ? labourNum : 0).toFixed(2),
      materialCost: materialCost.toFixed(2),
      totalCost: totalCost.toFixed(2),
      costPerUnit: costPerUnit.toFixed(2),
    }

    setFormError(null)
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

    try {
      if (editingId) {
        await updateParty.mutateAsync({ ...payload, id: editingId })
      } else {
        await createParty.mutateAsync({
          ...payload,
          receivableAccountId: null,
          payableAccountId: null,
        })
      }
      await queryClient.invalidateQueries({
        queryKey: trpc.parties.list.queryKey({ companyId }),
      })
      resetForm()
      toast.success(editingId ? 'Process updated.' : 'Process saved.')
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
                <Label htmlFor="mfg-proc-name">Process name</Label>
                <Input
                  id="mfg-proc-name"
                  onChange={(event) => setProcessName(event.target.value)}
                  placeholder="e.g. Stitching / Assembly"
                  required
                  value={processName}
                />
              </div>
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label htmlFor="mfg-finished-item">Finished good item</Label>
                <Select
                  onValueChange={setFinishedItemId}
                  value={finishedItemId}
                >
                  <SelectTrigger className="w-full" id="mfg-finished-item">
                    <SelectValue placeholder="Select finished good (optional)" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {items.map((item) => (
                        <SelectItem key={item.id} value={item.id}>
                          {item.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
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
            </div>

            <div className="overflow-x-auto rounded-md border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Process name</TableHead>
                    <TableHead>Item name</TableHead>
                    <TableHead className="w-28">Qty</TableHead>
                    <TableHead className="text-right">Item issue</TableHead>
                    <TableHead className="w-36">Labour charge</TableHead>
                    <TableHead className="w-12" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {computedRows.map((row, index) => (
                    <TableRow key={row.key}>
                      <TableCell className="text-xs text-muted-foreground">
                        {processName.trim() || `Step ${index + 1}`}
                      </TableCell>
                      <TableCell>
                        <Select
                          onValueChange={(val) => selectRawItem(row.key, val)}
                          value={row.itemId}
                        >
                          <SelectTrigger className="w-full min-w-44">
                            <SelectValue placeholder="Select item" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              {items.map((item) => (
                                <SelectItem key={item.id} value={item.id}>
                                  {item.name}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell>
                        <Input
                          className="tabular-nums"
                          inputMode="decimal"
                          onChange={(event) =>
                            updateRawRow(row.key, { qty: event.target.value })
                          }
                          value={row.qty}
                        />
                      </TableCell>
                      <TableCell className="text-right font-mono text-sm tabular-nums">
                        {formatInr(row.amount)}
                      </TableCell>
                      {index === 0 ? (
                        <TableCell rowSpan={computedRows.length}>
                          <Input
                            className="tabular-nums"
                            inputMode="decimal"
                            onChange={(event) =>
                              setLabourCharge(event.target.value)
                            }
                            placeholder="0.00"
                            value={labourCharge}
                          />
                        </TableCell>
                      ) : null}
                      <TableCell>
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
                    <TableCell colSpan={6}>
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
                <TableFooter>
                  <TableRow>
                    <TableCell colSpan={3}>
                      Total finished good cost ({formatInr(costPerUnit)} / unit)
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">
                      {formatInr(materialCost)}
                    </TableCell>
                    <TableCell className="font-mono tabular-nums">
                      {formatInr(labourNum)}
                    </TableCell>
                    <TableCell className="text-right font-mono font-semibold tabular-nums">
                      {formatInr(totalCost)}
                    </TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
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
                <TableHead>Process name</TableHead>
                <TableHead>Item name</TableHead>
                <TableHead>Qty</TableHead>
                <TableHead className="text-right">Item issue</TableHead>
                <TableHead className="text-right">Labour charge</TableHead>
                <TableHead className="text-right">Total cost</TableHead>
                <TableHead className="w-14" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {processes.length === 0 ? (
                <TableRow>
                  <TableCell
                    className="py-10 text-center text-muted-foreground"
                    colSpan={7}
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
                      <TableCell className="text-right tabular-nums">
                        {formatInr(data.materialCost)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatInr(data.labourCharge)}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatInr(data.totalCost)}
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
