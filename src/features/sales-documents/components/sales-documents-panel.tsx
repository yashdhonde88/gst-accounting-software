import * as React from 'react'
import { Link } from '@tanstack/react-router'
import {
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { FileTextIcon, PlusIcon, Trash2Icon, TruckIcon } from 'lucide-react'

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
import { FieldGroup } from '#/features/app-shell/components/field-label.tsx'
import { WorkspacePage } from '#/features/app-shell/components/workspace-page.tsx'
import { stateLabel } from '#/features/app-shell/data/india-masters.ts'
import { useWorkspace } from '#/features/app-shell/workspace-context.tsx'
import {
  parseItemBatches,
  sortBatchesByExpiry,
} from '#/features/inventory/item-batches.ts'
import { formatInr } from '#/lib/format-inr.ts'
import { toastActionError } from '#/features/app-shell/form-error.ts'
import {
  requirePositiveQuantity,
  requireSelection,
  requireWorkspace,
} from '#/lib/form-validation.ts'
import { useTRPC } from '#/integrations/trpc/react.ts'
import { EWayBillDialog } from '#/features/eway-bill/components/eway-bill-dialog.tsx'
import type { EWayBillTarget } from '#/features/eway-bill/components/eway-bill-dialog.tsx'

import { documentStatusBadgeIntent } from '#/lib/badge-intent.ts'

const documentTypeLabels = {
  quotation: 'Quotation',
  sales_order: 'Sales order',
  delivery_challan: 'Delivery challan',
} as const

const documentStatusLabels = {
  open: 'Open',
  converted: 'Converted',
} as const

type SalesDocumentLineDraft = {
  key: string
  itemType: string
  itemId: string
  invoiceType: 'text' | 'retail'
  batchNo: string
  quantity: string
  rate: string
}

function createEmptySalesDocumentLine(): SalesDocumentLineDraft {
  return {
    key: crypto.randomUUID(),
    itemType: 'all',
    itemId: '',
    invoiceType: 'text',
    batchNo: '',
    quantity: '1',
    rate: '',
  }
}

export function SalesDocumentsPanel() {
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const { activeFinancialYearId, companyId, isReady } = useWorkspace()
  const [eWayBillTarget, setEWayBillTarget] =
    React.useState<EWayBillTarget | null>(null)
  const [documentType] =
    React.useState<keyof typeof documentTypeLabels>('quotation')
  const [documentNumber, setDocumentNumber] = React.useState('')
  const [documentDate, setDocumentDate] = React.useState(
    new Date().toISOString().slice(0, 10),
  )
  const [customerId, setCustomerId] = React.useState('')
  const [lines, setLines] = React.useState<Array<SalesDocumentLineDraft>>([
    createEmptySalesDocumentLine(),
  ])

  const documentsQuery = useQuery(
    trpc.salesDocuments.list.queryOptions(
      companyId && isReady ? { companyId } : skipToken,
    ),
  )
  const partiesQuery = useQuery(
    trpc.parties.list.queryOptions(
      companyId && isReady ? { companyId } : skipToken,
    ),
  )
  const itemsQuery = useQuery(
    trpc.inventory.listItems.queryOptions(
      companyId && isReady ? { companyId } : skipToken,
    ),
  )
  const stockBalancesQuery = useQuery(
    trpc.inventory.listStockBalances.queryOptions(
      companyId && isReady ? { companyId } : skipToken,
    ),
  )

  const createDocument = useMutation(
    trpc.salesDocuments.create.mutationOptions(),
  )

  const customers = (partiesQuery.data ?? []).filter(
    (party) => party.partyType === 'customer' || party.partyType === 'both',
  )
  const selectedCustomer = customers.find((party) => party.id === customerId)
  const items = itemsQuery.data ?? []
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
  const itemTypes = React.useMemo(() => {
    const set = new Set<string>([
      'Raw Material',
      'Finished Goods',
      'Packaging Material',
    ])
    for (const item of items) {
      if (item.conversionFactor.trim()) {
        set.add(item.conversionFactor.trim())
      }
    }
    return Array.from(set)
  }, [items])

  function getBatchesForItem(itemId: string) {
    const matched = items.find((entry) => entry.id === itemId)
    if (!matched) return []
    const parsed = parseItemBatches(
      matched,
      stockQtyByItemId.get(matched.id) ?? '0',
    )
    const named = parsed.filter(
      (entry) => entry.batchNo.toLowerCase() !== 'default',
    )
    return sortBatchesByExpiry(named.length > 0 ? named : parsed)
  }

  function resolveBatchRate(
    itemId: string,
    batchNo: string,
    invoiceType: 'text' | 'retail',
  ) {
    const item = items.find((entry) => entry.id === itemId)
    if (!item) return ''
    const batches = getBatchesForItem(itemId)
    const batch = batches.find((entry) => entry.batchNo === batchNo)
    if (!batch) {
      return Number(item.mrp) > 0 ? item.mrp : item.saleRate
    }
    const baseRate =
      Number(batch.mrp) > 0 ? Number(batch.mrp) : Number(batch.saleRate || item.saleRate || 0)
    const discPct = Number(
      invoiceType === 'retail'
        ? batch.retailDiscountPercent
        : batch.textDiscountPercent,
    )
    const net =
      Number.isFinite(discPct) && discPct > 0
        ? baseRate * (1 - discPct / 100)
        : baseRate
    return net.toFixed(2)
  }

  React.useEffect(() => {
    if (!customerId && customers[0]) setCustomerId(customers[0].id)
  }, [customers, customerId])

  React.useEffect(() => {
    if (!items[0]) return

    setLines((current) => {
      if (current[0]?.itemId) return current

      return current.map((line, index) =>
        index === 0
          ? {
              ...line,
              itemId: items[0].id,
              rate: items[0].saleRate,
            }
          : line,
      )
    })
  }, [items])

  function updateLine(index: number, patch: Partial<SalesDocumentLineDraft>) {
    setLines((current) =>
      current.map((line, lineIndex) =>
        lineIndex === index ? { ...line, ...patch } : line,
      ),
    )
  }

  function addLine() {
    const nextItem = items.at(0)
    setLines((current) => [
      ...current,
      {
        ...createEmptySalesDocumentLine(),
        itemId: nextItem?.id ?? '',
        rate: nextItem?.saleRate ?? '',
      },
    ])
  }

  function removeLine(index: number) {
    setLines((current) =>
      current.length > 1
        ? current.filter((_, lineIndex) => lineIndex !== index)
        : current,
    )
  }

  async function handleCreate(event: React.FormEvent) {
    event.preventDefault()
    if (!requireWorkspace(companyId, isReady)) return

    const selectedCustomerId = requireSelection(customerId, 'a customer')
    if (!selectedCustomerId) return

    const payloadLines = []

    for (const line of lines) {
      const item = items.find((entry) => entry.id === line.itemId)
      if (!item) continue

      const lineQuantity = requirePositiveQuantity(line.quantity, 'Quantity')
      if (!lineQuantity) return

      payloadLines.push({
        itemId: item.id,
        description: line.batchNo
          ? `${item.name} (Batch: ${line.batchNo})`
          : item.name,
        quantity: lineQuantity,
        unit: item.baseUnit,
        rate: line.rate || item.saleRate,
      })
    }

    if (payloadLines.length === 0) {
      toast.error('Add at least one item.')
      return
    }

    try {
      await createDocument.mutateAsync({
        companyId,
        documentType,
        documentNumber,
        financialYearId: activeFinancialYearId ?? undefined,
        documentDate,
        customerId: selectedCustomerId,
        lines: payloadLines,
      })
      await queryClient.invalidateQueries({
        queryKey: trpc.salesDocuments.list.queryKey({ companyId }),
      })
      setDocumentNumber('')
      setLines([
        {
          ...createEmptySalesDocumentLine(),
          itemId: items[0]?.id ?? '',
          rate: items[0]?.saleRate ?? '',
        },
      ])
      toast.success(`${documentTypeLabels[documentType]} created.`)
    } catch (err) {
      toastActionError(err, 'Create failed')
    }
  }

  return (
    <WorkspacePage
      description="Quotations, sales orders, and delivery challans before invoicing."
      title="Quotations & orders"
    >
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">New document</CardTitle>
            <CardDescription>
              Convert to a sales invoice when you bill.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form className="flex flex-col gap-3" onSubmit={handleCreate}>
              <FieldGroup label="Document number">
                <Input
                  onChange={(event) => setDocumentNumber(event.target.value)}
                  placeholder="Auto if blank"
                  value={documentNumber}
                />
              </FieldGroup>
              <FieldGroup label="Document date">
                <DatePicker onChange={setDocumentDate} value={documentDate} />
              </FieldGroup>
              <FieldGroup label="Customer">
                <Select onValueChange={setCustomerId} value={customerId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select customer" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {customers.map((party) => (
                        <SelectItem key={party.id} value={party.id}>
                          {party.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </FieldGroup>
              {selectedCustomer ? (
                <div className="grid gap-2 rounded-lg border border-border bg-muted/30 p-3 text-xs sm:grid-cols-2">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-muted-foreground">GSTIN</span>
                    <span className="font-mono font-medium">
                      {selectedCustomer.gstin || 'Unregistered'}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="text-muted-foreground">PAN</span>
                    <span className="font-mono font-medium">
                      {selectedCustomer.pan || '—'}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="text-muted-foreground">State / POS</span>
                    <span className="font-medium">
                      {stateLabel(selectedCustomer.stateCode)}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="text-muted-foreground">Phone</span>
                    <span className="font-medium">
                      {selectedCustomer.contactPhone || '—'}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="text-muted-foreground">Email</span>
                    <span className="truncate font-medium">
                      {selectedCustomer.contactEmail || '—'}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="text-muted-foreground">
                      Terms / Credit limit
                    </span>
                    <span className="font-medium">
                      {selectedCustomer.paymentTermsDays} days
                      {selectedCustomer.creditLimit
                        ? ` · ${formatInr(selectedCustomer.creditLimit)}`
                        : ''}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5 sm:col-span-2">
                    <span className="text-muted-foreground">
                      Billing address
                    </span>
                    <span className="font-medium">
                      {selectedCustomer.billingAddress ||
                        [
                          selectedCustomer.addressLine1,
                          selectedCustomer.addressLine2,
                          selectedCustomer.city,
                          selectedCustomer.pincode,
                        ]
                          .filter(Boolean)
                          .join(', ') ||
                        '—'}
                    </span>
                  </div>
                </div>
              ) : null}
              <div className="flex flex-col gap-3">
                {lines.map((line, index) => (
                  <div
                    key={line.key}
                    className="flex flex-col gap-3 rounded-lg bg-muted/40 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium">
                        Line {index + 1}
                      </span>
                      {lines.length > 1 ? (
                        <Button
                          onClick={() => removeLine(index)}
                          size="icon"
                          type="button"
                          variant="ghost"
                        >
                          <Trash2Icon />
                        </Button>
                      ) : null}
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <FieldGroup label="Item type">
                        <Select
                          onValueChange={(value) => {
                            const filtered =
                              value === 'all'
                                ? items
                                : items.filter(
                                    (entry) =>
                                      entry.conversionFactor === value,
                                  )
                            const nextItem = filtered.find(
                              (entry) => entry.id === line.itemId,
                            )
                              ? items.find((entry) => entry.id === line.itemId)
                              : filtered[0]
                            updateLine(index, {
                              itemType: value,
                              itemId: nextItem?.id ?? '',
                              batchNo: '',
                              rate: nextItem
                                ? Number(nextItem.mrp) > 0
                                  ? nextItem.mrp
                                  : nextItem.saleRate
                                : '',
                            })
                          }}
                          value={line.itemType}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="All types" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              <SelectItem value="all">All types</SelectItem>
                              {itemTypes.map((typeName) => (
                                <SelectItem key={typeName} value={typeName}>
                                  {typeName}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </FieldGroup>
                      <FieldGroup label="Item name">
                        <Select
                          onValueChange={(value) => {
                            const item = items.find(
                              (entry) => entry.id === value,
                            )
                            updateLine(index, {
                              itemId: value,
                              batchNo: '',
                              rate: item
                                ? Number(item.mrp) > 0
                                  ? item.mrp
                                  : item.saleRate
                                : line.rate,
                            })
                          }}
                          value={line.itemId}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select item name" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              {(line.itemType === 'all'
                                ? items
                                : items.filter(
                                    (entry) =>
                                      entry.conversionFactor === line.itemType,
                                  )
                              ).map((item) => (
                                <SelectItem key={item.id} value={item.id}>
                                  {item.name}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </FieldGroup>
                      <FieldGroup label="Invoice type">
                        <Select
                          onValueChange={(value) => {
                            const nextType =
                              value === 'retail' ? 'retail' : 'text'
                            updateLine(index, {
                              invoiceType: nextType,
                              rate: line.batchNo
                                ? resolveBatchRate(
                                    line.itemId,
                                    line.batchNo,
                                    nextType,
                                  )
                                : line.rate,
                            })
                          }}
                          value={line.invoiceType}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select invoice type" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              <SelectItem value="text">Text invoice</SelectItem>
                              <SelectItem value="retail">
                                Retail invoice
                              </SelectItem>
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </FieldGroup>
                      <FieldGroup label="Batch no">
                        <Select
                          onValueChange={(value) => {
                            const nextRate = resolveBatchRate(
                              line.itemId,
                              value,
                              line.invoiceType,
                            )
                            updateLine(index, {
                              batchNo: value,
                              rate: nextRate || line.rate,
                            })
                          }}
                          value={line.batchNo}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select batch no" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              {getBatchesForItem(line.itemId).length === 0 ? (
                                <div className="px-2 py-1.5 text-xs text-muted-foreground">
                                  No batches found
                                </div>
                              ) : (
                                getBatchesForItem(line.itemId).map((batch) => {
                                  const matchedItem = items.find(
                                    (entry) => entry.id === line.itemId,
                                  )
                                  return (
                                    <SelectItem
                                      key={batch.batchNo}
                                      value={batch.batchNo}
                                    >
                                      {batch.batchNo} — {batch.stockQty}{' '}
                                      {matchedItem?.baseUnit ?? ''}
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
                      </FieldGroup>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <FieldGroup label="Quantity">
                        <Input
                          onChange={(event) =>
                            updateLine(index, { quantity: event.target.value })
                          }
                          value={line.quantity}
                        />
                      </FieldGroup>
                      <FieldGroup label="Rate">
                        <Input
                          onChange={(event) =>
                            updateLine(index, { rate: event.target.value })
                          }
                          value={line.rate}
                        />
                      </FieldGroup>
                      {(() => {
                        const selectedItem = items.find(
                          (entry) => entry.id === line.itemId,
                        )
                        const qty = Number(line.quantity)
                        const rate = Number(line.rate || selectedItem?.saleRate || 0)
                        const gstRate = Number(selectedItem?.gstRate || 0)
                        const taxable =
                          Number.isFinite(qty) && Number.isFinite(rate)
                            ? qty * rate
                            : 0
                        const gstAmount =
                          Number.isFinite(gstRate) ? taxable * (gstRate / 100) : 0
                        const lineTotal = taxable + gstAmount
                        return (
                          <>
                            <FieldGroup label="GST">
                              <Input
                                className="bg-muted/40 tabular-nums"
                                readOnly
                                value={`${gstRate}% (${formatInr(gstAmount)})`}
                              />
                            </FieldGroup>
                            <FieldGroup label="Total amount">
                              <Input
                                className="bg-muted/40 font-medium tabular-nums"
                                readOnly
                                value={formatInr(lineTotal)}
                              />
                            </FieldGroup>
                          </>
                        )
                      })()}
                    </div>
                  </div>
                ))}
                <Button onClick={addLine} type="button" variant="outline">
                  <PlusIcon data-icon="inline-start" />
                  Add line
                </Button>
              </div>
              <Button disabled={createDocument.isPending} type="submit">
                <PlusIcon data-icon="inline-start" />
                Create
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Documents</CardTitle>
            <CardDescription>Not yet converted to an invoice.</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Type</TableHead>
                  <TableHead>Number</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {(documentsQuery.data ?? []).map((document) => (
                  <TableRow key={document.id}>
                    <TableCell>
                      <Badge variant="neutral">
                        {documentTypeLabels[document.documentType]}
                      </Badge>
                    </TableCell>
                    <TableCell>{document.documentNumber}</TableCell>
                    <TableCell>{document.documentDate}</TableCell>
                    <TableCell>
                      <Badge
                        variant={documentStatusBadgeIntent(document.status)}
                      >
                        {documentStatusLabels[document.status]}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {formatInr(document.totalAmount)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        {document.documentType === 'delivery_challan' ? (
                          <Button
                            onClick={() =>
                              setEWayBillTarget({
                                kind: 'challan',
                                id: document.id,
                                number: document.documentNumber,
                              })
                            }
                            size="sm"
                            type="button"
                            variant="ghost"
                          >
                            <TruckIcon data-icon="inline-start" />
                            E-way bill
                          </Button>
                        ) : null}
                        {document.status === 'open' ? (
                          <Button asChild size="sm" variant="outline">
                            <Link
                              search={{ fromDocument: document.id }}
                              to="/app/sales/new"
                            >
                              <FileTextIcon data-icon="inline-start" />
                              Convert to invoice
                            </Link>
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
      <EWayBillDialog
        onOpenChange={(open) => {
          if (!open) setEWayBillTarget(null)
        }}
        target={eWayBillTarget}
      />
    </WorkspacePage>
  )
}
