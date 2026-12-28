import * as React from 'react'
import { Link } from '@tanstack/react-router'
import {
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import {
  ChevronDownIcon,
  PlusIcon,
  ScanBarcodeIcon,
  Trash2Icon,
} from 'lucide-react'
import { toast } from 'sonner'

import { trackEvent } from '#/features/analytics/events.ts'
import { Badge } from '#/components/ui/badge.tsx'
import { Button } from '#/components/ui/button.tsx'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '#/components/ui/collapsible.tsx'
import { DatePicker } from '#/components/ui/date-picker.tsx'
import { Input } from '#/components/ui/input.tsx'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '#/components/ui/input-group.tsx'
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
import { Textarea } from '#/components/ui/textarea.tsx'
import { MasterLookup } from '#/features/app-shell/components/master-lookup.tsx'
import { WorkspacePage } from '#/features/app-shell/components/workspace-page.tsx'
import { useWorkspace } from '#/features/app-shell/workspace-context.tsx'
import {
  purchaseSeriesOptions,
  salesSeriesOptions,
  stateLabel,
  uqcForUnit,
} from '#/features/app-shell/data/india-masters.ts'
import { isExportSupply } from '#/features/gst/export-supply.ts'
import { formatInr } from '#/lib/format-inr.ts'
import { currentFinancialYearStart } from '#/lib/gst-period.ts'
import {
  addScannedItem,
  computeVoucherLine,
  computeVoucherTotals,
  createEmptyVoucherLines,
  emptyVoucherLine,
  isValidStateCode,
  partyStateForRegion,
  partySupplyDefaults,
  resolvePlaceOfSupply,
  resolveBillDiscount,
  resolveStateCode,
} from '#/features/accounting/voucher-math.ts'
import type {
  BillDiscountMode,
  SupplyRegion,
  TaxMode,
  VoucherLineDraft,
} from '#/features/accounting/voucher-math.ts'
import { AmountField } from '#/features/accounting/components/amount-field.tsx'
import { AMOUNT_MESSAGE, isValidAmount } from '#/lib/amount-schema.ts'
import { toastActionError } from '#/features/app-shell/form-error.ts'
import { requireVoucherLines } from '#/lib/form-validation.ts'
import { cn } from '#/lib/utils.ts'
import {
  useItemsList,
  usePartiesList,
} from '#/features/masters/use-master-data.ts'
import { VoucherPreviewSheet } from '#/features/documents/components/voucher-preview-sheet.tsx'
import { useProductUpdatesPrompt } from '#/features/product-updates/use-product-updates-prompt.ts'
import type { VoucherPreviewTarget } from '#/features/documents/components/voucher-preview-sheet.tsx'
import { CreateItemDialog } from '#/features/inventory/components/create-item-dialog.tsx'
import { findItemByBarcode } from '#/features/inventory/barcode.ts'
import {
  deductSaleBatch,
  parseItemBatches,
  serializeItemBatches,
  sortBatchesByExpiry,
  upsertPurchaseBatch,
} from '#/features/inventory/item-batches.ts'
import { CreatePartyDialog } from '#/features/parties/components/create-party-dialog.tsx'
import {
  SupplyRegionBadge,
  useRecentParties,
} from '#/features/parties/components/recent-party-chips.tsx'
import { useTRPC } from '#/integrations/trpc/react.ts'
import type { ItemRecord } from '#/features/inventory/item-service.ts'
import type { PartyRecord } from '#/features/parties/party-service.ts'

type SalesVoucherProps = {
  mode: 'sales' | 'purchase'
  sourceDocumentId?: string
  /** A sales invoice to cancel and reissue with the changes made here. */
  editInvoiceId?: string
  sourceGrnId?: string
  gstr2bPrefill?: {
    supplierGstin?: string
    supplierBillNumber?: string
    billDate?: string
    taxableAmount?: string
  }
}

function lineGstAmount(
  line: { cgstAmount: string; sgstAmount: string; igstAmount: string },
  region: SupplyRegion,
) {
  if (region === 'local') {
    return Number(line.cgstAmount) + Number(line.sgstAmount)
  }
  return Number(line.igstAmount)
}

/** Focuses a voucher field by its data-voucher-cell id; false if not on screen. */
function focusVoucherCell(cellId: string): boolean {
  const cell = document.querySelector<HTMLElement>(
    `[data-voucher-cell="${cellId}"]`,
  )
  if (!cell) return false
  cell.focus()
  if (cell instanceof HTMLInputElement) cell.select()
  return document.activeElement === cell
}

function countFilled(...values: Array<string | undefined | null>) {
  return values.filter((value) => value?.trim()).length
}

const CollapsibleSectionTrigger = React.forwardRef<
  HTMLButtonElement,
  React.ComponentProps<typeof Button> & {
    title: string
    filledCount?: number
  }
>(function CollapsibleSectionTrigger(
  { title, filledCount, className, ...props },
  ref,
) {
  return (
    <Button
      className={cn('-ml-2 h-8 gap-2 px-2 font-medium', className)}
      ref={ref}
      type="button"
      variant="ghost"
      {...props}
    >
      {title}
      {filledCount ? (
        <Badge className="font-normal" variant="secondary">
          {filledCount}
        </Badge>
      ) : null}
      <ChevronDownIcon className="ml-auto shrink-0 transition-transform duration-200 group-data-[state=open]/collapsible:rotate-180" />
    </Button>
  )
})

export function VoucherEntryPage(props: SalesVoucherProps) {
  // "Create another" links back to this same route, so React would keep the
  // saved voucher in state; a new key mounts a blank form instead.
  const [formKey, setFormKey] = React.useState(0)
  return (
    <VoucherEntryForm
      key={formKey}
      {...props}
      onCreateAnother={() => setFormKey((key) => key + 1)}
    />
  )
}

function VoucherEntryForm({
  mode,
  sourceDocumentId,
  editInvoiceId,
  sourceGrnId,
  gstr2bPrefill,
  onCreateAnother,
}: SalesVoucherProps & { onCreateAnother: () => void }) {
  const isSales = mode === 'sales'
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const {
    companyId,
    company,
    activeFinancialYearId,
    ledgerBySystemKey,
    godowns,
    isReady,
  } = useWorkspace()
  const godownNames = godowns.map((entry) => entry.name)
  const seriesOptions = isSales ? salesSeriesOptions : purchaseSeriesOptions

  const partiesQuery = usePartiesList()
  const itemsQuery = useItemsList()

  const postSales = useMutation(trpc.sales.postInvoice.mutationOptions())
  const askForProductUpdates = useProductUpdatesPrompt()
  const postPurchase = useMutation(trpc.purchases.postBill.mutationOptions())
  const updateItem = useMutation(trpc.inventory.updateItem.mutationOptions())
  const createParty = useMutation(trpc.parties.create.mutationOptions())
  const markDocumentConverted = useMutation(
    trpc.salesDocuments.markConverted.mutationOptions(),
  )
  const markGrnConverted = useMutation(
    trpc.purchaseGrns.markConverted.mutationOptions(),
  )
  const createAttachment = useMutation(
    trpc.documents.uploadAttachment.mutationOptions(),
  )

  const parties = partiesQuery.data.filter((party) =>
    isSales
      ? party.partyType === 'customer' || party.partyType === 'both'
      : party.partyType === 'supplier' || party.partyType === 'both',
  )
  const items = itemsQuery.data
  const stockBalancesQuery = useQuery(
    trpc.inventory.listStockBalances.queryOptions(
      companyId && isReady ? { companyId } : skipToken,
    ),
  )
  const stockQtyByItemId = React.useMemo(() => {
    return new Map(
      (stockBalancesQuery.data ?? []).map((entry) => [
        entry.itemId,
        entry.quantity,
      ]),
    )
  }, [stockBalancesQuery.data])

  const [series, setSeries] = React.useState<string>(seriesOptions[0])
  const [voucherNoPreview, setVoucherNoPreview] = React.useState('Auto')
  const effectiveSeries = series
  const [voucherDate, setVoucherDate] = React.useState(
    new Date().toISOString().slice(0, 10),
  )
  const [region, setRegion] = React.useState<SupplyRegion>(
    isSales ? 'local' : 'central',
  )
  const [taxMode, setTaxMode] = React.useState<TaxMode>('exclusive')
  const [reverseCharge, setReverseCharge] = React.useState(false)
  const billIsReverseCharge = !isSales && reverseCharge
  const [partyId, setPartyId] = React.useState('')
  const [placeOfSupply, setPlaceOfSupply] = React.useState(
    company?.stateCode ?? '',
  )
  const [godown, setGodown] = React.useState<string>(godownNames[0] ?? '')
  const [paymentMode, setPaymentMode] = React.useState<'credit' | 'cash'>(
    'credit',
  )
  const [invoiceType, setInvoiceType] = React.useState<'tax' | 'retail'>('tax')
  const [supplierBillNo, setSupplierBillNo] = React.useState('')
  const [dueDate, setDueDate] = React.useState('')
  const [poReference, setPoReference] = React.useState('')
  const [transportMode, setTransportMode] = React.useState('')
  const [vehicleNo, setVehicleNo] = React.useState('')
  const [lrNumber, setLrNumber] = React.useState('')
  const [challanRef, setChallanRef] = React.useState('')
  const [narration, setNarration] = React.useState('')
  const [freight, setFreight] = React.useState('0.00')
  const [packing, setPacking] = React.useState('0.00')
  const [roundOff, setRoundOff] = React.useState('0.00')
  const [billDiscountInput, setBillDiscountInput] = React.useState('0.00')
  const [billDiscountMode, setBillDiscountMode] =
    React.useState<BillDiscountMode>('amount')
  const [lines, setLines] = React.useState<Array<VoucherLineDraft>>(() =>
    createEmptyVoucherLines(1, godownNames[0] ?? ''),
  )
  const [priceListRates, setPriceListRates] = React.useState<
    Record<string, string>
  >({})
  const [prefillApplied, setPrefillApplied] = React.useState(false)
  const [previewTarget, setPreviewTarget] =
    React.useState<VoucherPreviewTarget | null>(null)
  const [previewOpen, setPreviewOpen] = React.useState(false)
  const [attachmentFile, setAttachmentFile] = React.useState<File | null>(null)
  const [partyCreateOpen, setPartyCreateOpen] = React.useState(false)
  const [itemCreateOpen, setItemCreateOpen] = React.useState(false)
  const [scanCode, setScanCode] = React.useState('')
  const [itemCreateLineKey, setItemCreateLineKey] = React.useState<
    string | null
  >(null)
  const formRef = React.useRef<HTMLFormElement>(null)
  const activeRowIndexRef = React.useRef(0)
  // A new voucher opens with the cursor in the party field, as in Tally.
  const focusedOnOpenRef = React.useRef(false)
  React.useEffect(() => {
    if (focusedOnOpenRef.current) return
    // Never pull the cursor out of a field the user is already typing in.
    if (document.activeElement?.matches('input, textarea, [contenteditable]')) {
      focusedOnOpenRef.current = true
      return
    }
    focusedOnOpenRef.current = focusVoucherCell('party')
  })
  // Once the user touches the form, stop trying to auto-focus the party
  // field. Otherwise a retry on a later re-render moves focus out of an open
  // date picker, select or lookup, which dismisses it, so the picker seemed
  // to need a second click. React focus and pointer events bubble through
  // portals, so this also covers picker content rendered outside the form.
  function stopAutoFocus() {
    focusedOnOpenRef.current = true
  }
  const companyState = resolveStateCode(company?.stateCode)
  const party = parties.find((item) => item.id === partyId)
  const fyStart = currentFinancialYearStart()
  const partyStatementQuery = useQuery(
    trpc.reports.partyStatement.queryOptions(
      companyId && isReady && isSales && partyId
        ? {
            companyId,
            partyId,
            from: fyStart,
            to: `${Number(fyStart.slice(0, 4)) + 1}-03-31`,
          }
        : skipToken,
    ),
  )
  const customerClosingBalance = partyStatementQuery.data?.closingBalance
  const { rememberParty } = useRecentParties(
    companyId ?? undefined,
    isSales ? 'customer' : 'supplier',
  )

  function syncPlaceOfSupplyForParty(
    partyStateCode: string,
    nextRegion?: SupplyRegion,
  ) {
    const activeRegion = nextRegion ?? region
    setPlaceOfSupply(
      resolvePlaceOfSupply({
        region: activeRegion,
        selectedPlaceOfSupply: '',
        partyStateCode,
        companyStateCode: companyState,
      }),
    )
  }

  function applyPartySupply(partyStateCode: string) {
    const defaults = partySupplyDefaults(partyStateCode, companyState)
    setRegion(defaults.region)
    setPlaceOfSupply(defaults.placeOfSupply)
  }

  function reportSaveError(error: unknown, fallback = 'Save failed') {
    if (typeof error === 'string') {
      toast.error(error)
      return
    }
    toastActionError(error, fallback)
  }

  React.useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'F2') {
        const target = event.target as HTMLElement | null
        if (target?.closest('[data-master-lookup]')) return
        if (document.querySelector('[role="dialog"][data-state="open"]')) return
        event.preventDefault()
        formRef.current?.requestSubmit()
        return
      }
      if (event.key === 'F9') {
        const target = event.target as HTMLElement | null
        if (!target?.closest('[data-voucher-grid]')) return
        event.preventDefault()
        const lineKey = lines[activeRowIndexRef.current]?.key
        if (lineKey) {
          setLines((current) => {
            const next = current.filter((line) => line.key !== lineKey)
            return next.length === 0
              ? createEmptyVoucherLines(1, godown)
              : ensureTrailingEmptyRows(next)
          })
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [lines])

  React.useEffect(() => {
    if (!isSales && !partyId && parties[0]) {
      setPartyId(parties[0].id)
      applyPartySupply(parties[0].stateCode)
    }
  }, [isSales, parties, partyId, companyState])

  React.useEffect(() => {
    if (!isValidStateCode(placeOfSupply)) {
      syncPlaceOfSupplyForParty(party?.stateCode ?? '')
    }
  }, [companyState, party?.stateCode, region])

  React.useEffect(() => {
    if (godowns.length > 0 && !godowns.some((entry) => entry.name === godown)) {
      setGodown(godowns[0].name)
    }
  }, [godowns, godown])

  const activePriceListId = party?.priceListId ?? null

  const salesDraftQuery = useQuery({
    ...trpc.salesDocuments.buildInvoiceDraft.queryOptions(
      companyId && isReady
        ? {
            companyId,
            documentId:
              sourceDocumentId ?? '00000000-0000-4000-8000-000000000000',
          }
        : skipToken,
    ),
    enabled: isSales && Boolean(sourceDocumentId) && !prefillApplied,
  })

  const seriesQuery = useQuery({
    ...trpc.sales.listSeries.queryOptions(
      companyId ? { companyId } : skipToken,
    ),
    enabled: isSales,
  })
  const salesSeriesChoices = seriesQuery.data ?? [...salesSeriesOptions]

  const editQuery = useQuery({
    ...trpc.sales.getById.queryOptions(
      companyId && editInvoiceId ? { companyId, id: editInvoiceId } : skipToken,
    ),
    enabled: isSales && Boolean(editInvoiceId) && !prefillApplied,
  })
  const replacedInvoice = editQuery.data

  React.useEffect(() => {
    if (prefillApplied || !replacedInvoice || items.length === 0) return

    const invoice = replacedInvoice
    const itemById = new Map(items.map((item) => [item.id, item]))
    const exported = isExportSupply(invoice.placeOfSupply)
    const invoiceSeries = salesSeriesChoices.find((entry) =>
      invoice.invoiceNumber.startsWith(`${entry}-`),
    )

    setPartyId(invoice.customerId)
    setRegion(invoice.placeOfSupply === companyState ? 'local' : 'central')
    setPlaceOfSupply(invoice.placeOfSupply)
    if (invoiceSeries) setSeries(invoiceSeries)
    setVoucherDate(invoice.invoiceDate)
    setPaymentMode(invoice.paymentMode)
    setTaxMode(invoice.taxMode)
    setDueDate(invoice.dueDate)
    setPoReference(invoice.poReference)
    setTransportMode(invoice.transportMode)
    setVehicleNo(invoice.vehicleNo)
    setLrNumber(invoice.lrNumber)
    setChallanRef(invoice.challanRef)
    setNarration(invoice.narration)
    setFreight(invoice.freight)
    setPacking(invoice.packing)
    setRoundOff(invoice.roundOff)
    setBillDiscountMode('amount')
    setBillDiscountInput(invoice.billDiscount)
    if (invoice.godownName) setGodown(invoice.godownName)
    setLines([
      ...invoice.lines.map((line) => {
        const item = itemById.get(line.itemId)
        return {
          key: crypto.randomUUID(),
          itemId: line.itemId,
          itemName: line.description,
          hsnCode: item?.hsnCode ?? '',
          // An export stored 0%; keep the item's own rate in case the
          // customer is changed to one in India.
          gstRate: exported ? (item?.gstRate ?? line.gstRate) : line.gstRate,
          unit: line.unit,
          uqc: uqcForUnit(line.unit),
          quantity: line.quantity,
          rate: line.rate,
          // Stored as "0.00"; the narrow cell shows "0".
          discountPercent: String(Number(line.discountPercent)),
          godownName: line.godownName ?? godown,
        }
      }),
      emptyVoucherLine(godown),
    ])
    setPrefillApplied(true)
  }, [replacedInvoice, items, companyState, godown, prefillApplied])

  const grnDraftQuery = useQuery({
    ...trpc.purchaseGrns.buildBillDraft.queryOptions(
      companyId && isReady
        ? {
            companyId,
            grnId: sourceGrnId ?? '00000000-0000-4000-8000-000000000000',
          }
        : skipToken,
    ),
    enabled: !isSales && Boolean(sourceGrnId) && !prefillApplied,
  })

  const priceListItemsQuery = useQuery({
    ...trpc.inventory.listPriceListItems.queryOptions(
      companyId && isReady
        ? {
            companyId,
            priceListId:
              activePriceListId ?? '00000000-0000-4000-8000-000000000000',
          }
        : skipToken,
    ),
    enabled: Boolean(activePriceListId),
  })

  React.useEffect(() => {
    if (!priceListItemsQuery.data) {
      setPriceListRates({})
      return
    }

    const nextRates: Record<string, string> = {}
    for (const entry of priceListItemsQuery.data) {
      nextRates[entry.itemId] = entry.rate
    }
    setPriceListRates(nextRates)
  }, [priceListItemsQuery.data])

  React.useEffect(() => {
    if (
      prefillApplied ||
      isSales ||
      !gstr2bPrefill ||
      sourceGrnId ||
      parties.length === 0
    ) {
      return
    }

    if (gstr2bPrefill.supplierBillNumber) {
      setSupplierBillNo(gstr2bPrefill.supplierBillNumber)
    }
    if (gstr2bPrefill.billDate) {
      setVoucherDate(gstr2bPrefill.billDate)
    }
    if (gstr2bPrefill.supplierGstin) {
      const normalizedGstin = gstr2bPrefill.supplierGstin.trim().toUpperCase()
      const match = parties.find(
        (entry) => entry.gstin?.trim().toUpperCase() === normalizedGstin,
      )
      if (match) {
        setPartyId(match.id)
      }
    }
    setPrefillApplied(true)
  }, [gstr2bPrefill, isSales, parties, prefillApplied, sourceGrnId])

  React.useEffect(() => {
    if (prefillApplied) return

    const draft = isSales ? salesDraftQuery.data : grnDraftQuery.data
    if (!draft) return

    if (isSales && 'customerId' in draft) {
      setPartyId(draft.customerId)
      setVoucherDate(draft.documentDate)
      setNarration(draft.narration)
      setLines(
        draft.lines.map((line) => ({
          key: crypto.randomUUID(),
          itemId: line.itemId,
          itemName: line.itemName,
          hsnCode: line.hsnCode,
          gstRate: line.gstRate,
          unit: line.unit,
          uqc: uqcForUnit(line.unit),
          quantity: line.quantity,
          rate: line.rate,
          discountPercent: '0',
          godownName: godown,
        })),
      )
      setPrefillApplied(true)
      return
    }

    if (!isSales && 'supplierId' in draft) {
      setPartyId(draft.supplierId)
      setVoucherDate(draft.grnDate)
      setNarration(draft.narration)
      if (draft.godownName) {
        setGodown(draft.godownName)
      }
      setLines(
        draft.lines.map((line) => ({
          key: crypto.randomUUID(),
          itemId: line.itemId,
          itemName: line.itemName,
          hsnCode: line.hsnCode,
          gstRate: line.gstRate,
          unit: line.unit,
          uqc: uqcForUnit(line.unit),
          quantity: line.quantity,
          rate: line.rate,
          discountPercent: '0',
          godownName: draft.godownName ?? godown,
        })),
      )
      setPrefillApplied(true)
    }
  }, [
    grnDraftQuery.data,
    godown,
    isSales,
    prefillApplied,
    salesDraftQuery.data,
  ])

  const chargesGst = !isSales || !company || Boolean(company.gstin?.trim())
  // Exports are billed without GST (under bond or LUT).
  const isExport =
    isSales && region === 'central' && isExportSupply(placeOfSupply)
  const showsGst = chargesGst && !isExport
  const computedLines = lines.map((line) =>
    computeVoucherLine(
      showsGst ? line : { ...line, gstRate: '0.00' },
      region,
      placeOfSupply,
      taxMode,
      companyState,
    ),
  )
  const billBeforeCharges = computeVoucherTotals(
    computedLines,
    { freight: '0', packing: '0', roundOff: '0' },
    { reverseCharge: billIsReverseCharge },
  ).grandTotal
  const billDiscount = resolveBillDiscount(
    billDiscountMode,
    billDiscountInput,
    billBeforeCharges,
  )
  const totals = computeVoucherTotals(
    computedLines,
    { freight, packing, roundOff, billDiscount },
    { reverseCharge: billIsReverseCharge },
  )

  function ensureTrailingEmptyRows(next: Array<VoucherLineDraft>) {
    return next.length === 0 ? [emptyVoucherLine(godown)] : next
  }

  function updateLine(key: string, patch: Partial<VoucherLineDraft>) {
    setLines((current) =>
      ensureTrailingEmptyRows(
        current.map((line) =>
          line.key === key ? { ...line, ...patch } : line,
        ),
      ),
    )
  }

  function handleGridKeyDown(
    event: React.KeyboardEvent<HTMLInputElement>,
    rowIndex: number,
    column: 'quantity' | 'rate' | 'discountPercent',
  ) {
    if (event.key !== 'Enter') return
    event.preventDefault()
    const order: Array<'quantity' | 'rate' | 'discountPercent'> = [
      'quantity',
      'rate',
      'discountPercent',
    ]
    const colIndex = order.indexOf(column)
    if (colIndex < order.length - 1) {
      const next = document.querySelector<HTMLInputElement>(
        `[data-voucher-cell="${rowIndex}-${order[colIndex + 1]}"]`,
      )
      next?.focus()
      next?.select()
      return
    }
    // Like Tally, a finished line continues at the next line's item.
    if (focusVoucherCell(`${rowIndex + 1}-item`)) return
    addLine()
    requestAnimationFrame(() => focusVoucherCell(`${rowIndex + 1}-item`))
  }

  // A party created from this form is not in `parties` until the list refetches.
  function selectParty(nextPartyId: string, knownParty?: PartyRecord) {
    rememberParty(nextPartyId)
    const nextParty =
      knownParty ?? parties.find((entry) => entry.id === nextPartyId)
    setPartyId(nextPartyId)
    if (nextParty) {
      applyPartySupply(nextParty.stateCode)
      if (nextParty.paymentTermsDays > 0) {
        const due = new Date()
        due.setDate(due.getDate() + nextParty.paymentTermsDays)
        setDueDate(due.toISOString().slice(0, 10))
      }
    }
  }

  function applyCreatedParty(createdParty: PartyRecord) {
    selectParty(createdParty.id, createdParty)
    if (!isSales && createdParty.paymentTermsDays > 0) {
      const due = new Date()
      due.setDate(due.getDate() + createdParty.paymentTermsDays)
      setDueDate(due.toISOString().slice(0, 10))
    }
  }

  function itemLineFields(item: ItemRecord) {
    if (isSales) {
      return {
        itemId: item.id,
        itemName: item.name,
        hsnCode: item.hsnCode,
        gstRate: item.gstRate,
        unit: item.baseUnit,
        uqc: uqcForUnit(item.baseUnit),
        batchNo: '',
        manufactureDate: '',
        expiryDate: '',
        freeQuantity: '',
        rate: '0.00',
        mrp: item.mrp,
        discountPercent: '0',
        textDiscountPercent:
          item.discountPercent && Number(item.discountPercent) > 0
            ? item.discountPercent
            : '',
        retailDiscountPercent:
          item.saleRateDiscount && Number(item.saleRateDiscount) > 0
            ? item.saleRateDiscount
            : '',
        godownName: godown,
      }
    }
    return {
      itemId: item.id,
      itemName: item.name,
      hsnCode: item.hsnCode,
      gstRate: item.gstRate,
      unit: item.baseUnit,
      uqc: uqcForUnit(item.baseUnit),
      itemGroup:
        item.conversionFactor === 'Raw Material' ||
        item.conversionFactor === 'Finished Goods' ||
        item.conversionFactor === 'Packaging Material'
          ? item.conversionFactor
          : 'Raw Material',
      batchNo: '',
      manufactureDate: '',
      expiryDate: '',
      freeQuantity: '',
      rate: '',
      mrp: '',
      textDiscountPercent: '',
      retailDiscountPercent: '',
      godownName: godown,
    }
  }

  function getBatchRecordsForItem(itemId: string) {
    const primary = items.find((entry) => entry.id === itemId)
    if (!primary) return []
    const parsed = parseItemBatches(
      primary,
      stockQtyByItemId.get(primary.id) ?? '0',
    )
    const named = parsed.filter(
      (entry) => entry.batchNo.toLowerCase() !== 'default',
    )
    const visible = sortBatchesByExpiry(named.length > 0 ? named : parsed)
    return visible.map((batch) => ({
      value: `${primary.id}::${batch.batchNo}`,
      batchNo: batch.batchNo,
      item: primary,
      manufactureDate: batch.manufactureDate,
      expiryDate: batch.expiryDate,
      purchaseRate: batch.purchaseRate ?? primary.purchaseRate,
      mrp: batch.mrp,
      saleRate: batch.saleRate,
      textDiscountPercent: batch.textDiscountPercent,
      retailDiscountPercent: batch.retailDiscountPercent,
      stockQty: batch.stockQty,
    }))
  }

  function getBatchStockShortage(line: VoucherLineDraft) {
    if (!isSales || !line.itemId || !line.batchNo) return null
    const batch = getBatchRecordsForItem(line.itemId).find(
      (entry) => entry.batchNo === line.batchNo,
    )
    if (!batch) return null
    const available = Number(batch.stockQty || 0)
    const requested = Number(line.quantity || 0) + Number(line.freeQuantity || 0)
    if (
      !Number.isFinite(available) ||
      !Number.isFinite(requested) ||
      requested <= available
    ) {
      return null
    }
    return {
      available: batch.stockQty,
      batchNo: batch.batchNo,
      unit: line.unit || batch.item.baseUnit,
    }
  }

  function selectBatch(key: string, line: VoucherLineDraft, batchValue: string) {
    const batches = getBatchRecordsForItem(line.itemId)
    const picked = batches.find((entry) => entry.value === batchValue)
    if (!picked) return
    const listRate = activePriceListId
      ? priceListRates[picked.item.id]
      : undefined
    const nextRate =
      Number(picked.mrp) > 0
        ? picked.mrp
        : (listRate ?? picked.saleRate)
    const nextDiscount =
      invoiceType === 'retail'
        ? picked.retailDiscountPercent
        : picked.textDiscountPercent
    updateLine(key, {
      batchNo: picked.batchNo,
      manufactureDate: picked.manufactureDate,
      expiryDate: picked.expiryDate,
      mrp: picked.mrp,
      textDiscountPercent: picked.textDiscountPercent,
      retailDiscountPercent: picked.retailDiscountPercent,
      rate: nextRate,
      discountPercent: nextDiscount,
    })
  }

  function handleInvoiceTypeChange(nextType: 'tax' | 'retail') {
    setInvoiceType(nextType)
    setLines((current) =>
      current.map((line) => {
        if (!line.itemId) return line
        const matched = items.find((entry) => entry.id === line.itemId)
        if (!matched) return line
        const listRate = activePriceListId
          ? priceListRates[matched.id]
          : undefined
        const mrpValue = line.mrp ?? matched.mrp
        const nextRate =
          Number(mrpValue) > 0
            ? mrpValue
            : (listRate ?? matched.saleRate)
        const textDisc =
          line.textDiscountPercent ??
          (matched.discountPercent && Number(matched.discountPercent) > 0
            ? matched.discountPercent
            : '0')
        const retailDisc =
          line.retailDiscountPercent ??
          (matched.saleRateDiscount && Number(matched.saleRateDiscount) > 0
            ? matched.saleRateDiscount
            : '0')
        const nextDiscount = line.batchNo
          ? nextType === 'retail'
            ? retailDisc || '0'
            : textDisc || '0'
          : line.discountPercent
        return { ...line, rate: nextRate, discountPercent: nextDiscount }
      }),
    )
  }

  function applyItemToLine(key: string, item: ItemRecord) {
    updateLine(key, itemLineFields(item))
  }

  /** Adds the item with this barcode to the bill; false when none has it. */
  function addScannedBarcode(code: string) {
    const item = findItemByBarcode(items, code)
    if (!item) {
      toast.error(`No item has barcode ${code.trim()}.`)
      return false
    }
    setLines((current) =>
      ensureTrailingEmptyRows(addScannedItem(current, itemLineFields(item))),
    )
    return true
  }

  function selectItem(key: string, itemId: string) {
    const item = items.find((entry) => entry.id === itemId)
    if (!item) return
    applyItemToLine(key, item)
  }

  function openItemCreate(lineKey: string) {
    setItemCreateLineKey(lineKey)
    setItemCreateOpen(true)
  }

  function handleItemCreated(item: ItemRecord) {
    const lineKey = itemCreateLineKey
    setItemCreateLineKey(null)
    if (lineKey) {
      applyItemToLine(lineKey, item)
    }
  }

  function selectUnit(key: string, unit: string) {
    updateLine(key, {
      unit,
      uqc: uqcForUnit(unit),
    })
  }

  function addLine() {
    setLines((current) => [...current, emptyVoucherLine(godown)])
  }

  function removeLine(key: string) {
    setLines((current) => {
      const next = current.filter((line) => line.key !== key)
      return next.length === 0
        ? createEmptyVoucherLines(1, godown)
        : ensureTrailingEmptyRows(next)
    })
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!companyId || !company) {
      reportSaveError('Workspace is still loading. Try again in a moment.')
      return
    }
    const cashSaleWithoutParty = isSales && paymentMode === 'cash' && !party
    if (!party && !cashSaleWithoutParty) {
      reportSaveError(
        isSales
          ? 'Select a customer or add one from the lookup.'
          : 'Select a supplier or add one from the lookup.',
      )
      return
    }

    const filledLines = computedLines.filter((line) => line.itemId)
    if (!requireVoucherLines(filledLines)) return
    if (![freight, packing, roundOff, billDiscountInput].every(isValidAmount)) {
      reportSaveError(
        `Check Freight, Packing, Round off and Bill discount. ${AMOUNT_MESSAGE}.`,
      )
      return
    }
    if (!isSales && !supplierBillNo.trim()) {
      reportSaveError('Supplier bill no. is required')
      return
    }
    if (isSales) {
      for (const line of filledLines) {
        const shortage = getBatchStockShortage(line)
        if (shortage) {
          reportSaveError(
            `Not enough quantity in batch ${shortage.batchNo} for ${line.itemName}: only ${shortage.available} ${shortage.unit} available.`,
          )
          return
        }
      }
    }

    const companyStateCode = resolveStateCode(company.stateCode)
    if (!isValidStateCode(companyStateCode)) {
      reportSaveError(
        'Set a valid company state code in Company settings before posting.',
      )
      return
    }

    const resolvedPlaceOfSupply = resolvePlaceOfSupply({
      region,
      selectedPlaceOfSupply: placeOfSupply,
      partyStateCode: party?.stateCode ?? companyStateCode,
      companyStateCode,
    })
    if (!isValidStateCode(resolvedPlaceOfSupply)) {
      reportSaveError(
        isSales
          ? 'Select a place of supply or set the customer state.'
          : 'Select a place of supply or set the supplier state.',
      )
      return
    }

    const requiredLedgers = isSales
      ? ['sales', 'output_gst', 'customer_receivable', 'cash']
      : ['purchase', 'input_gst', 'supplier_payable', 'stock_in_hand']

    for (const key of requiredLedgers) {
      if (!ledgerBySystemKey[key]) {
        reportSaveError(`Missing ledger mapping: ${key}`)
        return
      }
    }

    const salesAccountId = ledgerBySystemKey.sales as string
    const outputGstAccountId = ledgerBySystemKey.output_gst as string
    const receivableAccountId = ledgerBySystemKey.customer_receivable as string
    const cashAccountId = ledgerBySystemKey.cash as string
    const purchaseAccountId = ledgerBySystemKey.purchase as string
    const inputGstAccountId = ledgerBySystemKey.input_gst as string
    const payableAccountId = ledgerBySystemKey.supplier_payable as string
    const stockAccountId = ledgerBySystemKey.stock_in_hand as string
    const cogsAccountId = ledgerBySystemKey.cogs

    if (isSales && !activeFinancialYearId) {
      reportSaveError('No active financial year. Set one in Company settings.')
      return
    }

    try {
      if (isSales) {
        if (editInvoiceId && !prefillApplied) {
          reportSaveError('The invoice to edit has not loaded yet.')
          return
        }
        const gstPartyState = partyStateForRegion(
          region,
          resolvedPlaceOfSupply,
          companyStateCode,
        )
        if (!isValidStateCode(gstPartyState)) {
          reportSaveError(
            region === 'central'
              ? 'Inter-state (IGST) sale needs a place of supply outside your company state.'
              : 'Customer state is missing. Update the customer master or place of supply.',
          )
          return
        }
        let activeParty = party
        if (!activeParty) {
          const existingCash = parties.find(
            (entry) => entry.name.toLowerCase() === 'cash customer',
          )
          if (existingCash) {
            activeParty = existingCash
          } else {
            activeParty = await createParty.mutateAsync({
              companyId,
              name: 'Cash Customer',
              partyType: 'customer',
              gstin: null,
              stateCode: companyStateCode,
              creditLimit: null,
              paymentTermsDays: 0,
              receivableAccountId,
              payableAccountId: null,
            })
            await queryClient.invalidateQueries({
              queryKey: trpc.parties.list.queryKey({ companyId }),
            })
          }
        }
        const invoice = await postSales.mutateAsync({
          companyId,
          companyStateCode,
          companyGstin: company.gstin,
          companyAddressLine1: company.addressLine1,
          companyAddressLine2: company.addressLine2,
          companyCity: company.city,
          companyPincode: company.pincode,
          customerId: activeParty.id,
          customerStateCode: gstPartyState,
          placeOfSupply: resolvedPlaceOfSupply,
          financialYearId: activeFinancialYearId ?? undefined,
          series: effectiveSeries,
          invoiceDate: voucherDate,
          dueDate: dueDate || voucherDate,
          poReference,
          transportMode,
          vehicleNo,
          lrNumber,
          challanRef,
          paymentMode,
          taxMode,
          narration,
          freight,
          packing,
          roundOff,
          billDiscount,
          godownName: godown,
          salesAccountId,
          outputGstAccountId,
          receivableAccountId,
          cashAccountId,
          cogsAccountId,
          stockAccountId,
          replacesInvoiceId: editInvoiceId,
          lines: filledLines.map((line) => ({
            itemId: line.itemId,
            description: line.itemName,
            quantity: line.quantity,
            unit: line.unit,
            rate: line.rate,
            gstRate: line.gstRate,
            discountPercent: line.discountPercent,
            godownName: line.godownName || godown,
          })),
        })
        trackEvent('sales_invoice_created')
        if (sourceDocumentId) {
          await markDocumentConverted.mutateAsync({
            companyId,
            documentId: sourceDocumentId,
            invoiceId: invoice.id,
          })
          await queryClient.invalidateQueries({
            queryKey: trpc.salesDocuments.list.queryKey({ companyId }),
          })
        }
        setVoucherNoPreview(invoice.invoiceNumber)
        const linesByItemId = new Map<string, typeof filledLines>()
        for (const line of filledLines) {
          if (!line.batchNo) continue
          const group = linesByItemId.get(line.itemId) ?? []
          group.push(line)
          linesByItemId.set(line.itemId, group)
        }
        await Promise.all(
          Array.from(linesByItemId.entries()).map(async ([id, itemLines]) => {
            const matched = items.find((entry) => entry.id === id)
            if (!matched) return
            let nextBatches = parseItemBatches(
              matched,
              stockQtyByItemId.get(matched.id) ?? '0',
            )
            for (const line of itemLines) {
              const soldQty =
                Number(line.quantity || 0) + Number(line.freeQuantity || 0)
              nextBatches = deductSaleBatch(
                nextBatches,
                line.batchNo ?? '',
                String(soldQty),
              )
            }
            await updateItem.mutateAsync({
              companyId,
              itemId: matched.id,
              name: matched.name,
              alias: matched.alias,
              barcode: matched.barcode ?? '',
              itemGroup: matched.itemGroup,
              hsnCode: matched.hsnCode,
              gstRate: matched.gstRate,
              baseUnit: matched.baseUnit,
              alternateUnit: serializeItemBatches(nextBatches),
              conversionFactor: matched.conversionFactor,
              mrp: matched.mrp,
              reorderLevel: matched.reorderLevel,
              manufactureDate: matched.manufactureDate ?? '',
              expiryDate: matched.expiryDate ?? '',
              discountPercent: matched.discountPercent ?? '0',
              saleRateDiscount: matched.saleRateDiscount ?? '0.00',
              purchaseRate: matched.purchaseRate,
              saleRate: matched.saleRate,
              tracksInventory: matched.tracksInventory,
            })
          }),
        )
        await queryClient.invalidateQueries({
          queryKey: trpc.inventory.listItems.queryKey({ companyId }),
        })
        await queryClient.invalidateQueries({
          queryKey: trpc.sales.list.pathKey(),
        })
        setPreviewTarget({
          kind: 'sales',
          id: invoice.id,
          number: invoice.invoiceNumber,
        })
        setPreviewOpen(true)
        void askForProductUpdates()
      } else {
        const gstPartyState = partyStateForRegion(
          region,
          resolvedPlaceOfSupply,
          companyStateCode,
        )
        if (!isValidStateCode(gstPartyState)) {
          reportSaveError(
            region === 'central'
              ? 'Inter-state (IGST) purchase needs a supplier state outside your company state.'
              : 'Supplier state is missing. Update the supplier master.',
          )
          return
        }
        const bill = await postPurchase.mutateAsync({
          companyId,
          companyStateCode,
          companyGstin: company.gstin,
          companyAddressLine1: company.addressLine1,
          companyAddressLine2: company.addressLine2,
          companyCity: company.city,
          companyPincode: company.pincode,
          financialYearStart: company.financialYearStart,
          supplierId: party.id,
          supplierStateCode: gstPartyState,
          placeOfSupply: resolvedPlaceOfSupply,
          supplierBillNumber: supplierBillNo.trim(),
          billDate: voucherDate,
          dueDate: dueDate || voucherDate,
          poReference,
          transportMode,
          vehicleNo,
          lrNumber,
          challanRef,
          taxMode,
          reverseCharge: billIsReverseCharge || undefined,
          narration,
          freight,
          packing,
          roundOff,
          billDiscount,
          godownName: godown,
          purchaseAccountId,
          inputGstAccountId,
          payableAccountId,
          stockAccountId,
          skipStockMovement: Boolean(sourceGrnId),
          lines: filledLines.map((line) => ({
            itemId: line.itemId,
            description: line.itemName,
            quantity: line.quantity,
            unit: line.unit,
            rate: line.rate,
            gstRate: line.gstRate,
            discountPercent: line.discountPercent,
            godownName: line.godownName || godown,
          })),
        })
        trackEvent('purchase_bill_created')
        if (sourceGrnId) {
          await markGrnConverted.mutateAsync({
            companyId,
            grnId: sourceGrnId,
            billId: bill.id,
          })
          await queryClient.invalidateQueries({
            queryKey: trpc.purchaseGrns.list.queryKey({ companyId }),
          })
        }
        if (attachmentFile) {
          const buffer = await attachmentFile.arrayBuffer()
          const bytes = new Uint8Array(buffer)
          let binary = ''
          for (const byte of bytes) {
            binary += String.fromCharCode(byte)
          }
          await createAttachment.mutateAsync({
            companyId,
            linkedDocumentType: 'purchase_bill',
            linkedDocumentId: bill.id,
            originalFilename: attachmentFile.name,
            contentType: attachmentFile.type || 'application/octet-stream',
            sizeBytes: attachmentFile.size,
            contentBase64: btoa(binary),
          })
          setAttachmentFile(null)
        }
        const linesByItemId = new Map<string, typeof filledLines>()
        for (const line of filledLines) {
          const group = linesByItemId.get(line.itemId) ?? []
          group.push(line)
          linesByItemId.set(line.itemId, group)
        }
        await Promise.all(
          Array.from(linesByItemId.entries()).map(async ([id, itemLines]) => {
            const matched = items.find((entry) => entry.id === id)
            if (!matched) return
            let nextBatches = parseItemBatches(
              matched,
              stockQtyByItemId.get(matched.id) ?? '0',
            )
            let latest = itemLines[itemLines.length - 1]
            for (const line of itemLines) {
              latest = line
              const addedQty =
                Number(line.quantity || 0) + Number(line.freeQuantity || 0)
              nextBatches = upsertPurchaseBatch(nextBatches, {
                batchNo: line.batchNo?.trim() || 'Default',
                manufactureDate: line.manufactureDate?.trim() ?? '',
                expiryDate: line.expiryDate?.trim() ?? '',
                purchaseRate: line.rate.trim() || matched.purchaseRate || '0.00',
                mrp: line.mrp?.trim() || matched.mrp || '0.00',
                saleRate: matched.saleRate,
                textDiscountPercent: line.textDiscountPercent?.trim() || '0',
                retailDiscountPercent:
                  line.retailDiscountPercent?.trim() || '0',
                stockQty: String(addedQty),
              })
            }
            const nextMrp = latest.mrp?.trim() || matched.mrp || '0.00'
            const nextTextDisc = latest.textDiscountPercent?.trim() || '0'
            const nextRetailDisc =
              latest.retailDiscountPercent?.trim() || '0.00'
            const nextMfg =
              latest.manufactureDate?.trim() ?? matched.manufactureDate ?? ''
            const nextExp =
              latest.expiryDate?.trim() ?? matched.expiryDate ?? ''
            await updateItem.mutateAsync({
              companyId,
              itemId: matched.id,
              name: matched.name,
              alias: matched.alias,
              barcode: matched.barcode ?? '',
              itemGroup: matched.itemGroup,
              hsnCode: matched.hsnCode,
              gstRate: matched.gstRate,
              baseUnit: matched.baseUnit,
              alternateUnit: serializeItemBatches(nextBatches),
              conversionFactor:
                latest.itemGroup || matched.conversionFactor || '1',
              mrp: nextMrp,
              reorderLevel: matched.reorderLevel,
              manufactureDate: nextMfg,
              expiryDate: nextExp,
              discountPercent: nextTextDisc,
              saleRateDiscount: nextRetailDisc,
              purchaseRate: latest.rate || matched.purchaseRate,
              saleRate: matched.saleRate,
              tracksInventory: matched.tracksInventory,
            })
          }),
        )
        await queryClient.invalidateQueries({
          queryKey: trpc.inventory.listItems.queryKey({ companyId }),
        })
        await queryClient.invalidateQueries({
          queryKey: trpc.purchases.list.pathKey(),
        })
        setPreviewTarget({
          kind: 'purchase',
          id: bill.id,
          number: bill.supplierBillNumber,
        })
        setPreviewOpen(true)
      }
      await queryClient.invalidateQueries({
        queryKey: trpc.inventory.listStockBalances.queryKey({ companyId }),
      })
    } catch (error) {
      reportSaveError(error, 'Save failed')
    }
  }

  const partyOptions = parties.map((entry) => ({
    value: entry.id,
    label: entry.name,
    keywords: `${entry.gstin ?? ''} ${entry.stateCode}`,
    description: `${entry.gstin ?? 'Unregistered'} · ${stateLabel(entry.stateCode)}`,
  }))

  const itemOptions = items.map((entry) => ({
    value: entry.id,
    label: entry.name,
    keywords:
      `${entry.hsnCode} ${entry.barcode ?? ''} ${entry.alternateUnit}`.trim(),
  }))

  const saving = postSales.isPending || postPurchase.isPending

  const transportFilledCount = isSales
    ? countFilled(transportMode, vehicleNo, lrNumber, narration)
    : countFilled(transportMode, poReference, vehicleNo)
  const activeLineTotals = React.useMemo(() => {
    const active = computedLines.filter((line) => Boolean(line.itemId))
    let qty = 0
    let free = 0
    let total = 0
    const units = new Set<string>()
    for (const line of active) {
      const q = Number(line.quantity)
      if (Number.isFinite(q)) qty += q
      const f = Number(line.freeQuantity ?? 0)
      if (Number.isFinite(f)) free += f
      const amount = Number(
        billIsReverseCharge ? line.taxableAmount : line.lineTotal,
      )
      if (Number.isFinite(amount)) total += amount
      if (line.unit) units.add(line.unit)
    }
    const formatQty = (value: number) =>
      Number.isInteger(value) ? String(value) : Number(value.toFixed(3)).toString()
    const unitSummary =
      active.length === 0
        ? '—'
        : units.size === 1
          ? `${formatQty(qty + free)} ${[...units][0]}`
          : `${units.size} units`
    return {
      qty: formatQty(qty),
      free: formatQty(free),
      unitSummary,
      total: formatInr(total),
    }
  }, [billIsReverseCharge, computedLines])

  const chargesFilledCount = countFilled(
    narration,
    freight !== '0.00' ? freight : '',
    packing !== '0.00' ? packing : '',
    roundOff !== '0.00' ? roundOff : '',
    billDiscountInput !== '0.00' ? billDiscountInput : '',
  )

  return (
    <WorkspacePage
      actions={
        <Button asChild variant="outline">
          <Link to={isSales ? '/app/sales' : '/app/purchases'}>
            Back to list
          </Link>
        </Button>
      }
      title={
        editInvoiceId
          ? 'Edit sales invoice'
          : isSales
            ? 'New sales invoice'
            : 'New purchase bill'
      }
    >
      <form
        className="flex flex-col gap-4 pb-[calc(5.75rem+env(safe-area-inset-bottom,0px))] sm:pb-24"
        onFocusCapture={stopAutoFocus}
        onPointerDownCapture={stopAutoFocus}
        onSubmit={handleSave}
        ref={formRef}
      >
        <div className="flex flex-col gap-4">
          <section className="flex flex-col gap-4">
            {isSales ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[8rem_11rem_9rem_minmax(0,1fr)_11rem] lg:items-start">
                <div className="flex flex-col gap-1.5">
                  <Label
                    className="text-xs font-normal text-muted-foreground"
                    htmlFor="sales-sl-no"
                  >
                    SL no
                  </Label>
                  <Input
                    className="bg-muted/40 font-mono"
                    id="sales-sl-no"
                    readOnly
                    value={voucherNoPreview}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label
                    className="text-xs font-normal text-muted-foreground"
                    htmlFor="vch-date"
                  >
                    Date
                  </Label>
                  <DatePicker
                    id="vch-date"
                    onChange={setVoucherDate}
                    required
                    value={voucherDate}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs text-muted-foreground">Payment</span>
                  <Select
                    onValueChange={(value) => {
                      const nextMode = value as 'credit' | 'cash'
                      setPaymentMode(nextMode)
                      if (nextMode === 'cash') setDueDate('')
                    }}
                    value={paymentMode}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="credit">Credit</SelectItem>
                        <SelectItem value="cash">Cash</SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex min-w-0 flex-col gap-1.5 sm:col-span-2 lg:col-span-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <span>Customer name</span>
                    {paymentMode === 'cash' && !party ? (
                      <span>(optional for cash)</span>
                    ) : null}
                    {customerClosingBalance ? (
                      <span className="font-mono font-medium text-foreground">
                        ({formatInr(customerClosingBalance.amount)}{' '}
                        {customerClosingBalance.side.toLowerCase()})
                      </span>
                    ) : null}
                  </div>
                  <MasterLookup
                    createAction={{
                      label: 'Add new customer…',
                      onSelect: () => setPartyCreateOpen(true),
                    }}
                    emptyText="No contacts yet."
                    cellId="party"
                    onPicked={() => focusVoucherCell('0-item')}
                    onValueChange={selectParty}
                    options={partyOptions}
                    placeholder={
                      paymentMode === 'cash'
                        ? 'Select customer (optional)'
                        : 'Select customer'
                    }
                    searchPlaceholder="Search name / GSTIN"
                    title="Customer lookup"
                    value={partyId}
                  />
                  {party ? (
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
                      {party.gstin ? (
                        <span className="break-all font-mono">
                          {party.gstin}
                        </span>
                      ) : (
                        <span>Unregistered</span>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="break-words">
                        {stateLabel(placeOfSupply)}
                      </span>
                      {showsGst ? <SupplyRegionBadge region={region} /> : null}
                    </div>
                  ) : null}
                </div>
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs text-muted-foreground">
                    Invoice type
                  </span>
                  <Select
                    onValueChange={(value) =>
                      handleInvoiceTypeChange(value as 'tax' | 'retail')
                    }
                    value={invoiceType}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="tax">Text Invoice</SelectItem>
                        <SelectItem value="retail">Retail Invoice</SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[11rem_13rem_minmax(0,1fr)_12rem] lg:items-start">
                <div className="flex flex-col gap-1.5">
                  <Label
                    className="text-xs font-normal text-muted-foreground"
                    htmlFor="vch-date"
                  >
                    Date
                  </Label>
                  <DatePicker
                    id="vch-date"
                    onChange={setVoucherDate}
                    required
                    value={voucherDate}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label
                    className="text-xs font-normal text-muted-foreground"
                    htmlFor="sup-bill"
                  >
                    Supplier bill no.
                  </Label>
                  <Input
                    id="sup-bill"
                    onChange={(event) => setSupplierBillNo(event.target.value)}
                    required
                    value={supplierBillNo}
                  />
                </div>
                <div className="flex min-w-0 flex-col gap-1.5 sm:col-span-2 lg:col-span-1">
                  <span className="text-xs text-muted-foreground">
                    Supplier name
                  </span>
                  <MasterLookup
                    createAction={{
                      label: 'Add new supplier…',
                      onSelect: () => setPartyCreateOpen(true),
                    }}
                    emptyText="No contacts yet."
                    cellId="party"
                    onPicked={() => focusVoucherCell('0-item')}
                    onValueChange={selectParty}
                    options={partyOptions}
                    placeholder="Select supplier"
                    searchPlaceholder="Search name / GSTIN"
                    title="Supplier lookup"
                    value={partyId}
                  />
                  {party ? (
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
                      {party.gstin ? (
                        <span className="break-all font-mono">
                          {party.gstin}
                        </span>
                      ) : (
                        <span>Unregistered</span>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="break-words">
                        {stateLabel(placeOfSupply)}
                      </span>
                      {showsGst ? <SupplyRegionBadge region={region} /> : null}
                    </div>
                  ) : null}
                </div>
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs text-muted-foreground">Godown</span>
                  <Select
                    onValueChange={(nextGodown) => {
                      setGodown(nextGodown)
                      setLines((current) =>
                        current.map((line) => ({
                          ...line,
                          godownName: nextGodown,
                        })),
                      )
                    }}
                    value={godown}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select godown" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {godownNames.map((entry) => (
                          <SelectItem key={entry} value={entry}>
                            {entry}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}
          </section>

          {isSales && party ? (
            <div className="grid gap-2 rounded-lg border border-border bg-muted/30 p-3 text-xs sm:grid-cols-3 lg:grid-cols-4">
              <div className="flex flex-col gap-0.5">
                <span className="text-muted-foreground">Customer</span>
                <span className="font-medium">{party.name}</span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-muted-foreground">GSTIN</span>
                <span className="font-mono font-medium">
                  {party.gstin || 'Unregistered'}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-muted-foreground">PAN</span>
                <span className="font-mono font-medium">
                  {party.pan || '—'}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-muted-foreground">State / POS</span>
                <span className="font-medium">
                  {stateLabel(party.stateCode)}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-muted-foreground">Phone</span>
                <span className="font-medium">
                  {party.contactPhone || '—'}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-muted-foreground">Email</span>
                <span className="truncate font-medium">
                  {party.contactEmail || '—'}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-muted-foreground">
                  Terms / Credit limit
                </span>
                <span className="font-medium">
                  {party.paymentTermsDays} days
                  {party.creditLimit ? ` · ${formatInr(party.creditLimit)}` : ''}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-muted-foreground">Billing address</span>
                <span className="font-medium">
                  {party.billingAddress ||
                    [
                      party.addressLine1,
                      party.addressLine2,
                      party.city,
                      party.pincode,
                    ]
                      .filter(Boolean)
                      .join(', ') ||
                    '—'}
                </span>
              </div>
            </div>
          ) : null}

          <Collapsible className="group/collapsible" defaultOpen={false}>
            <CollapsibleTrigger asChild>
              <CollapsibleSectionTrigger
                filledCount={transportFilledCount}
                title="Transport & references"
              />
            </CollapsibleTrigger>
            <CollapsibleContent>
              <section className="grid gap-3 pt-2 sm:grid-cols-2 lg:grid-cols-3">
                <div className="flex flex-col gap-1.5">
                  <Label
                    className="text-xs font-normal text-muted-foreground"
                    htmlFor="transport-mode"
                  >
                    Transport
                  </Label>
                  <Input
                    id="transport-mode"
                    onChange={(event) => setTransportMode(event.target.value)}
                    placeholder="Road / Rail"
                    value={transportMode}
                  />
                </div>
                {!isSales ? (
                  <div className="flex flex-col gap-1.5">
                    <Label
                      className="text-xs font-normal text-muted-foreground"
                      htmlFor="transport-name"
                    >
                      Transport name
                    </Label>
                    <Input
                      id="transport-name"
                      onChange={(event) => setPoReference(event.target.value)}
                      placeholder="Transporter / carrier name"
                      value={poReference}
                    />
                  </div>
                ) : null}
                <div className="flex flex-col gap-1.5">
                  <Label
                    className="text-xs font-normal text-muted-foreground"
                    htmlFor="vehicle-no"
                  >
                    Vehicle no.
                  </Label>
                  <Input
                    id="vehicle-no"
                    onChange={(event) => setVehicleNo(event.target.value)}
                    value={vehicleNo}
                  />
                </div>
                {isSales ? (
                  <>
                    <div className="flex flex-col gap-1.5">
                      <Label
                        className="text-xs font-normal text-muted-foreground"
                        htmlFor="lr-number"
                      >
                        LR / AWB
                      </Label>
                      <Input
                        id="lr-number"
                        onChange={(event) => setLrNumber(event.target.value)}
                        value={lrNumber}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5 sm:col-span-2 lg:col-span-3">
                      <Label
                        className="text-xs font-normal text-muted-foreground"
                        htmlFor="transport-narration"
                      >
                        Narration
                      </Label>
                      <Textarea
                        id="transport-narration"
                        onChange={(event) => setNarration(event.target.value)}
                        placeholder="Optional notes"
                        rows={2}
                        value={narration}
                      />
                    </div>
                  </>
                ) : null}
              </section>
            </CollapsibleContent>
          </Collapsible>

          <section className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-medium">Line items</h2>
              <div className="flex flex-1 items-center justify-end gap-2">
                <InputGroup className="max-w-56">
                  <InputGroupAddon>
                    <ScanBarcodeIcon />
                  </InputGroupAddon>
                  <InputGroupInput
                    aria-label="Scan barcode"
                    inputMode="numeric"
                    onChange={(event) => setScanCode(event.target.value)}
                    onKeyDown={(event) => {
                      // Scanners type the code and press Enter.
                      if (event.key !== 'Enter') return
                      event.preventDefault()
                      if (!scanCode.trim()) return
                      if (addScannedBarcode(scanCode)) setScanCode('')
                      else event.currentTarget.select()
                    }}
                    placeholder="Scan barcode"
                    value={scanCode}
                  />
                </InputGroup>
                <Button onClick={addLine} size="sm" type="button">
                  <PlusIcon data-icon="inline-start" />
                  Add row
                </Button>
              </div>
            </div>
            {replacedInvoice ? (
              <Badge className="w-fit" role="status" variant="info">
                Replaces {replacedInvoice.invoiceNumber}
              </Badge>
            ) : null}
            {chargesGst ? null : (
              <Badge className="w-fit" role="status" variant="warning">
                No GST: your company has no GSTIN
              </Badge>
            )}
            {isExport && chargesGst ? (
              <Badge className="w-fit" role="status" variant="gst">
                Export under LUT: no GST
              </Badge>
            ) : null}
            <div
              className="overflow-x-auto rounded-md border border-border"
              data-voucher-grid
            >
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead data-voucher-col="item">Item</TableHead>
                    {!isSales ? (
                      <TableHead data-voucher-col="item-group">
                        Item Group
                      </TableHead>
                    ) : null}
                    <TableHead data-voucher-col="batch">Batch no</TableHead>
                    <TableHead data-voucher-col="mfg">MFG</TableHead>
                    <TableHead data-voucher-col="exp">EXP</TableHead>
                    <TableHead data-voucher-col="qty">Qty</TableHead>
                    <TableHead data-voucher-col="unit">Unit</TableHead>
                    <TableHead data-voucher-col="free">Free</TableHead>
                    <TableHead data-voucher-col="rate">
                      {isSales ? 'MRP' : 'Purchase Rate'}
                    </TableHead>
                    {isSales ? (
                      <TableHead data-voucher-col="disc">Disc%</TableHead>
                    ) : (
                      <TableHead data-voucher-col="mrp">MRP</TableHead>
                    )}
                    {showsGst ? (
                      <TableHead data-voucher-col="taxable-gst">
                        Taxable - {region === 'local' ? 'GST' : 'IGST'}
                      </TableHead>
                    ) : null}
                    <TableHead data-voucher-col="total">Total</TableHead>
                    {!isSales ? (
                      <>
                        <TableHead data-voucher-col="text-disc">
                          Text disc%
                        </TableHead>
                        <TableHead data-voucher-col="retail-disc">
                          Retail disc%
                        </TableHead>
                      </>
                    ) : null}
                    <TableHead data-voucher-col="actions" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {computedLines.map((line, rowIndex) => {
                    const batchShortage = getBatchStockShortage(line)
                    return (
                    <TableRow key={line.key}>
                      <TableCell data-voucher-col="item" data-voucher-grid-cell>
                        <div className="flex min-w-0 flex-col gap-0.5 py-1">
                          <MasterLookup
                            appearance="grid"
                            createAction={
                              isSales
                                ? undefined
                                : {
                                    label: 'Add new item…',
                                    onSelect: () => openItemCreate(line.key),
                                  }
                            }
                            emptyText="No items yet."
                            onFocus={() => {
                              activeRowIndexRef.current = rowIndex
                            }}
                            cellId={`${rowIndex}-item`}
                            onValueChange={(value) =>
                              selectItem(line.key, value)
                            }
                            onPicked={() =>
                              focusVoucherCell(`${rowIndex}-quantity`)
                            }
                            options={itemOptions}
                            placeholder="Select item"
                            searchPlaceholder="Search name / HSN / barcode"
                            title="Item lookup"
                            value={line.itemId}
                          />
                          {line.hsnCode ? (
                            <span className="truncate px-2 font-mono text-[10px] text-muted-foreground">
                              HSN {line.hsnCode}
                            </span>
                          ) : null}
                        </div>
                      </TableCell>
                      {!isSales ? (
                        <TableCell
                          data-voucher-col="item-group"
                          data-voucher-grid-cell
                        >
                          {line.itemId ? (
                            <Select
                              onValueChange={(value) =>
                                updateLine(line.key, { itemGroup: value })
                              }
                              value={line.itemGroup || 'Raw Material'}
                            >
                              <SelectTrigger data-voucher-grid-control>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectGroup>
                                  <SelectItem value="Raw Material">
                                    Raw Material
                                  </SelectItem>
                                  <SelectItem value="Finished Goods">
                                    Finished Goods
                                  </SelectItem>
                                  <SelectItem value="Packaging Material">
                                    Packaging Material
                                  </SelectItem>
                                </SelectGroup>
                              </SelectContent>
                            </Select>
                          ) : (
                            <span className="block px-2 text-muted-foreground">
                              —
                            </span>
                          )}
                        </TableCell>
                      ) : null}
                      <TableCell data-voucher-col="batch" data-voucher-grid-cell>
                        {isSales ? (
                          <MasterLookup
                            appearance="grid"
                            disabled={!line.itemId}
                            emptyText="No batches for this item."
                            onFocus={() => {
                              activeRowIndexRef.current = rowIndex
                            }}
                            onPicked={() =>
                              focusVoucherCell(`${rowIndex}-quantity`)
                            }
                            onValueChange={(value) =>
                              selectBatch(line.key, line, value)
                            }
                            options={getBatchRecordsForItem(line.itemId).map(
                              (batch) => ({
                                value: batch.value,
                                label: `${batch.batchNo} - ${batch.stockQty} ${batch.item.baseUnit}`,
                                keywords: `${batch.batchNo} ${batch.manufactureDate} ${batch.expiryDate}`,
                                description: `MFG: ${batch.manufactureDate || '—'} · EXP: ${batch.expiryDate || '—'} · Purchase: ${formatInr(batch.purchaseRate)} · MRP: ${formatInr(batch.mrp)} · Text disc: ${batch.textDiscountPercent}% · Retail disc: ${batch.retailDiscountPercent}%`,
                              }),
                            )}
                            placeholder="Select batch"
                            searchPlaceholder="Search batch no / MFG / EXP"
                            title="Batch lookup"
                            value={
                              getBatchRecordsForItem(line.itemId).find(
                                (batch) => batch.batchNo === line.batchNo,
                              )?.value ?? ''
                            }
                          />
                        ) : (
                          <Input
                            data-voucher-grid-control
                            onChange={(event) =>
                              updateLine(line.key, {
                                batchNo: event.target.value,
                              })
                            }
                            onFocus={() => {
                              activeRowIndexRef.current = rowIndex
                            }}
                            placeholder="—"
                            value={line.batchNo ?? ''}
                            variant="grid"
                          />
                        )}
                      </TableCell>
                      <TableCell data-voucher-col="mfg" data-voucher-grid-cell>
                        <Input
                          className={isSales ? 'bg-muted/30' : undefined}
                          data-voucher-grid-control
                          onChange={(event) => {
                            if (isSales) return
                            updateLine(line.key, {
                              manufactureDate: event.target.value,
                            })
                          }}
                          onFocus={() => {
                            activeRowIndexRef.current = rowIndex
                          }}
                          readOnly={isSales}
                          type="date"
                          value={line.manufactureDate ?? ''}
                          variant="grid"
                        />
                      </TableCell>
                      <TableCell data-voucher-col="exp" data-voucher-grid-cell>
                        <Input
                          className={isSales ? 'bg-muted/30' : undefined}
                          data-voucher-grid-control
                          onChange={(event) => {
                            if (isSales) return
                            updateLine(line.key, {
                              expiryDate: event.target.value,
                            })
                          }}
                          onFocus={() => {
                            activeRowIndexRef.current = rowIndex
                          }}
                          readOnly={isSales}
                          type="date"
                          value={line.expiryDate ?? ''}
                          variant="grid"
                        />
                      </TableCell>
                      <TableCell data-voucher-col="qty" data-voucher-grid-cell>
                        <div className="flex flex-col">
                          <Input
                            aria-invalid={batchShortage ? true : undefined}
                            className={cn(
                              'tabular-nums',
                              batchShortage && 'text-destructive',
                            )}
                            data-voucher-cell={`${rowIndex}-quantity`}
                            data-voucher-grid-control
                            variant="grid"
                            onChange={(event) => {
                              const nextQty = event.target.value
                              updateLine(line.key, {
                                quantity: nextQty,
                              })
                              const nextShortage = getBatchStockShortage({
                                ...line,
                                quantity: nextQty,
                              })
                              if (nextShortage && !batchShortage) {
                                toast.warning(
                                  `Only ${nextShortage.available} ${nextShortage.unit} available in batch ${nextShortage.batchNo}.`,
                                )
                              }
                            }}
                            onFocus={() => {
                              activeRowIndexRef.current = rowIndex
                            }}
                            onKeyDown={(event) =>
                              handleGridKeyDown(event, rowIndex, 'quantity')
                            }
                            value={line.quantity}
                          />
                          {batchShortage ? (
                            <span className="block px-1 pb-1 text-center text-[10px] leading-tight text-destructive">
                              Only {batchShortage.available} {batchShortage.unit}{' '}
                              left
                            </span>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell data-voucher-col="unit" data-voucher-grid-cell>
                        {line.itemId ? (
                          <Select
                            onValueChange={(value) =>
                              selectUnit(line.key, value)
                            }
                            value={line.unit}
                          >
                            <SelectTrigger data-voucher-grid-control>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectGroup>
                                <SelectItem value={line.unit}>
                                  {line.unit}
                                </SelectItem>
                              </SelectGroup>
                            </SelectContent>
                          </Select>
                        ) : (
                          <span className="block px-2 text-muted-foreground">
                            —
                          </span>
                        )}
                      </TableCell>
                      <TableCell data-voucher-col="free" data-voucher-grid-cell>
                        <Input
                          className="tabular-nums"
                          data-voucher-grid-control
                          inputMode="decimal"
                          onChange={(event) =>
                            updateLine(line.key, {
                              freeQuantity: event.target.value,
                            })
                          }
                          onFocus={() => {
                            activeRowIndexRef.current = rowIndex
                          }}
                          placeholder="0"
                          value={line.freeQuantity ?? ''}
                          variant="grid"
                        />
                      </TableCell>
                      <TableCell data-voucher-col="rate" data-voucher-grid-cell>
                        <Input
                          className={cn(
                            'tabular-nums',
                            isSales && 'bg-muted/30',
                          )}
                          data-voucher-cell={`${rowIndex}-rate`}
                          data-voucher-grid-control
                          variant="grid"
                          onChange={(event) => {
                            if (isSales) return
                            updateLine(line.key, { rate: event.target.value })
                          }}
                          onFocus={() => {
                            activeRowIndexRef.current = rowIndex
                          }}
                          onKeyDown={(event) =>
                            handleGridKeyDown(event, rowIndex, 'rate')
                          }
                          readOnly={isSales}
                          value={line.rate}
                        />
                      </TableCell>
                      {isSales ? (
                        <TableCell data-voucher-col="disc" data-voucher-grid-cell>
                          <Input
                            className="bg-muted/30 tabular-nums"
                            data-voucher-cell={`${rowIndex}-discountPercent`}
                            data-voucher-grid-control
                            readOnly
                            variant="grid"
                            onFocus={() => {
                              activeRowIndexRef.current = rowIndex
                            }}
                            onKeyDown={(event) =>
                              handleGridKeyDown(
                                event,
                                rowIndex,
                                'discountPercent',
                              )
                            }
                            value={line.discountPercent}
                          />
                        </TableCell>
                      ) : (
                        <TableCell data-voucher-col="mrp" data-voucher-grid-cell>
                          <Input
                            className="tabular-nums"
                            data-voucher-grid-control
                            inputMode="decimal"
                            onChange={(event) =>
                              updateLine(line.key, { mrp: event.target.value })
                            }
                            onFocus={() => {
                              activeRowIndexRef.current = rowIndex
                            }}
                            placeholder="0.00"
                            value={line.mrp ?? ''}
                            variant="grid"
                          />
                        </TableCell>
                      )}
                      {showsGst ? (
                        <TableCell
                          className="text-sm tabular-nums"
                          data-voucher-col="taxable-gst"
                        >
                          <div className="flex flex-col items-end leading-tight">
                            <span>{formatInr(line.taxableAmount)}</span>
                            <span className="text-[11px] text-muted-foreground">
                              {formatInr(lineGstAmount(line, region))}
                            </span>
                          </div>
                        </TableCell>
                      ) : null}
                      <TableCell
                        className="text-sm font-medium tabular-nums"
                        data-voucher-col="total"
                      >
                        {formatInr(
                          billIsReverseCharge
                            ? line.taxableAmount
                            : line.lineTotal,
                        )}
                      </TableCell>
                      {!isSales ? (
                        <>
                          <TableCell
                            data-voucher-col="text-disc"
                            data-voucher-grid-cell
                          >
                            <Input
                              className="tabular-nums"
                              data-voucher-grid-control
                              inputMode="decimal"
                              onChange={(event) =>
                                updateLine(line.key, {
                                  textDiscountPercent: event.target.value,
                                })
                              }
                              onFocus={() => {
                                activeRowIndexRef.current = rowIndex
                              }}
                              placeholder="0"
                              value={line.textDiscountPercent ?? ''}
                              variant="grid"
                            />
                          </TableCell>
                          <TableCell
                            data-voucher-col="retail-disc"
                            data-voucher-grid-cell
                          >
                            <Input
                              className="tabular-nums"
                              data-voucher-grid-control
                              inputMode="decimal"
                              onChange={(event) =>
                                updateLine(line.key, {
                                  retailDiscountPercent: event.target.value,
                                })
                              }
                              onFocus={() => {
                                activeRowIndexRef.current = rowIndex
                              }}
                              placeholder="0"
                              value={line.retailDiscountPercent ?? ''}
                              variant="grid"
                            />
                          </TableCell>
                        </>
                      ) : null}
                      <TableCell data-voucher-col="actions">
                        <Button
                          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                          onClick={() => removeLine(line.key)}
                          size="icon-sm"
                          type="button"
                          variant="ghost"
                        >
                          <Trash2Icon />
                          <span className="sr-only">Remove row</span>
                        </Button>
                      </TableCell>
                    </TableRow>
                    )
                  })}
                  <TableRow className="hover:bg-muted/40">
                    <TableCell colSpan={(isSales ? 11 : 14) + (showsGst ? 1 : 0)}>
                      <Button
                        className="h-9 w-full justify-start gap-2 rounded-none px-3 text-xs font-medium text-muted-foreground hover:text-foreground"
                        onClick={addLine}
                        type="button"
                        variant="ghost"
                      >
                        <PlusIcon className="size-3.5" data-icon="inline-start" />
                        Add new item
                      </Button>
                    </TableCell>
                  </TableRow>
                </TableBody>
                <TableFooter>
                  <TableRow className="font-medium">
                    <TableCell colSpan={isSales ? 4 : 5}>Total</TableCell>
                    <TableCell
                      className="text-center tabular-nums"
                      data-voucher-col="qty"
                    >
                      {activeLineTotals.qty}
                    </TableCell>
                    <TableCell
                      className="text-xs text-muted-foreground"
                      data-voucher-col="unit"
                    >
                      {activeLineTotals.unitSummary}
                    </TableCell>
                    <TableCell
                      className="text-center tabular-nums"
                      data-voucher-col="free"
                    >
                      {activeLineTotals.free}
                    </TableCell>
                    <TableCell data-voucher-col="rate" />
                    {isSales ? (
                      <TableCell data-voucher-col="disc" />
                    ) : (
                      <TableCell data-voucher-col="mrp" />
                    )}
                    {showsGst ? <TableCell data-voucher-col="taxable-gst" /> : null}
                    <TableCell
                      className="font-semibold tabular-nums"
                      data-voucher-col="total"
                    >
                      {activeLineTotals.total}
                    </TableCell>
                    {!isSales ? (
                      <>
                        <TableCell data-voucher-col="text-disc" />
                        <TableCell data-voucher-col="retail-disc" />
                      </>
                    ) : null}
                    <TableCell data-voucher-col="actions" />
                  </TableRow>
                </TableFooter>
              </Table>
            </div>
          </section>

          <section className="flex flex-col gap-4">
            <Collapsible
              className="group/collapsible min-w-0"
              defaultOpen={false}
            >
              <CollapsibleTrigger asChild>
                <CollapsibleSectionTrigger
                  filledCount={chargesFilledCount}
                  title="Charges & notes"
                />
              </CollapsibleTrigger>
              <CollapsibleContent>
                <section className="grid gap-3 pt-2 sm:grid-cols-2 lg:grid-cols-3">
                  <AmountField
                    id="freight"
                    label="Freight"
                    onValueChange={setFreight}
                    value={freight}
                  />
                  <AmountField
                    id="packing"
                    label="Packing"
                    onValueChange={setPacking}
                    value={packing}
                  />
                  <AmountField
                    id="roundoff"
                    label="Round off"
                    onValueChange={setRoundOff}
                    value={roundOff}
                  />
                  <AmountField
                    id="bill-discount"
                    label="Bill discount"
                    mode={billDiscountMode}
                    onModeChange={setBillDiscountMode}
                    onValueChange={setBillDiscountInput}
                    value={billDiscountInput}
                  />
                  <div className="flex flex-col gap-1.5 sm:col-span-2">
                    <Label
                      className="text-xs font-normal text-muted-foreground"
                      htmlFor="narration"
                    >
                      Narration
                    </Label>
                    <Textarea
                      id="narration"
                      onChange={(event) => setNarration(event.target.value)}
                      placeholder="Optional notes"
                      rows={2}
                      value={narration}
                    />
                  </div>
                </section>
              </CollapsibleContent>
            </Collapsible>
          </section>
        </div>

        <div
          className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] backdrop-blur supports-[backdrop-filter]:bg-background/80 print:hidden md:left-[var(--sidebar-width)] md:transition-[left] md:duration-200 md:ease-linear group-has-data-[state=collapsed]/sidebar-wrapper:md:left-[var(--sidebar-width-icon)]"
          data-ui="chrome"
        >
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-end sm:gap-4">
            <div className="flex items-center justify-between gap-4 rounded-lg bg-muted/50 px-3 py-2 sm:hidden">
              {showsGst ? (
                <>
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs text-muted-foreground">
                      Taxable
                    </span>
                    <span className="text-sm font-medium tabular-nums">
                      {formatInr(totals.taxableAmount)}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs text-muted-foreground">
                      {billIsReverseCharge ? 'GST (RCM)' : 'GST'}
                    </span>
                    <span className="text-sm font-medium tabular-nums">
                      {formatInr(
                        region === 'local'
                          ? Number(totals.cgstAmount) +
                              Number(totals.sgstAmount)
                          : Number(totals.igstAmount),
                      )}
                    </span>
                  </div>
                </>
              ) : null}
              <div className="ml-auto flex flex-col items-end gap-0.5">
                <span className="text-xs text-muted-foreground">Total</span>
                <span className="text-sm font-semibold tabular-nums">
                  {formatInr(totals.grandTotal)}
                </span>
              </div>
            </div>
            <div className="hidden flex-col items-end gap-0.5 sm:flex">
              <span className="text-xs text-muted-foreground">Grand total</span>
              <span
                className={cn(
                  'text-lg font-semibold tabular-nums',
                  isSales ? 'text-money-in' : 'text-money-out',
                )}
              >
                {formatInr(totals.grandTotal)}
              </span>
            </div>
            <Button
              className="w-full sm:w-auto"
              disabled={saving}
              type="submit"
            >
              {saving ? 'Saving…' : 'Save bill'}
            </Button>
          </div>
        </div>
      </form>

      <VoucherPreviewSheet
        onCreateAnother={onCreateAnother}
        onOpenChange={setPreviewOpen}
        open={previewOpen}
        target={previewTarget}
      />

      <CreatePartyDialog
        defaultPartyType={isSales ? 'customer' : 'supplier'}
        lockPartyType
        onCreated={applyCreatedParty}
        onOpenChange={setPartyCreateOpen}
        open={partyCreateOpen}
      />
      <CreateItemDialog
        onCreated={handleItemCreated}
        onOpenChange={(next) => {
          setItemCreateOpen(next)
          if (!next) setItemCreateLineKey(null)
        }}
        open={itemCreateOpen}
      />
    </WorkspacePage>
  )
}
