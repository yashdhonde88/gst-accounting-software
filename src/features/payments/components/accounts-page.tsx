import * as React from 'react'
import {
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  PencilIcon,
  PlusIcon,
  PrinterIcon,
  Trash2Icon,
  WalletIcon,
} from 'lucide-react'
import { toast } from 'sonner'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '#/components/ui/alert-dialog.tsx'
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
import { MasterLookup } from '#/features/app-shell/components/master-lookup.tsx'
import { WorkspacePage } from '#/features/app-shell/components/workspace-page.tsx'
import { toastActionError } from '#/features/app-shell/form-error.ts'
import { useWorkspace } from '#/features/app-shell/workspace-context.tsx'
import { formatIndianDate } from '#/features/documents/gst-invoice-format.ts'
import { useTRPC } from '#/integrations/trpc/react.ts'
import { formatInr } from '#/lib/format-inr.ts'
import {
  requirePositiveAmount,
  requireTrimmed,
  requireWorkspace,
} from '#/lib/form-validation.ts'

import type {
  PaymentVoucherKind,
  PaymentVoucherMode,
} from '#/features/payments/payment-voucher-service.ts'

export type AccountEntryTypeChoice = 'auto' | 'cash' | 'bank' | 'upi'
export type ResolvedAccountEntryType = 'cash' | 'bank' | 'upi'
type AccountCategory =
  | 'customer'
  | 'supplier'
  | 'income'
  | 'expense'
  | 'bank'
  | 'bank_loan'

const ACCOUNT_CATEGORY_OPTIONS: Array<{
  value: AccountCategory
  label: string
}> = [
  { value: 'customer', label: 'Clients' },
  { value: 'supplier', label: 'Suppliers' },
  { value: 'income', label: 'Income' },
  { value: 'expense', label: 'Expenses' },
  { value: 'bank', label: 'Bank a/c' },
  { value: 'bank_loan', label: 'Bank A/C loan' },
]

const TYPE_LABELS: Record<ResolvedAccountEntryType | 'cheque', string> = {
  cash: 'Cash',
  bank: 'Bank',
  upi: 'UPI',
  cheque: 'Bank',
}

const UPI_PATTERN = /\b(upi|gpay|google\s*pay|phonepe|paytm|bhim|qr)\b/i
const BANK_PATTERN =
  /\b(bank|neft|rtgs|imps|cheque|chq|transfer|current|hdfc|sbi|icici|axis|kotak)\b/i

export function resolveAutoAccountEntryType(
  name: string,
  narration: string,
  choice: AccountEntryTypeChoice,
): ResolvedAccountEntryType {
  if (choice !== 'auto') return choice
  const combined = `${name} ${narration}`
  if (UPI_PATTERN.test(combined)) return 'upi'
  if (BANK_PATTERN.test(combined)) return 'bank'
  return 'cash'
}

function encodeLedgerNarration(
  name: string,
  type: ResolvedAccountEntryType,
  narration: string,
) {
  const tag = `[${TYPE_LABELS[type]}]`
  return narration ? `${tag} ${name} — ${narration}` : `${tag} ${name}`
}

function decodeLedgerNarration(
  raw: string,
  fallbackType: ResolvedAccountEntryType,
): { name: string; typeLabel: string; narration: string } {
  let text = raw.trim()
  let typeLabel = TYPE_LABELS[fallbackType]
  const tagMatch = /^\[(Cash|Bank|UPI)\]\s*/i.exec(text)
  if (tagMatch) {
    typeLabel = TYPE_LABELS[tagMatch[1].toLowerCase() as ResolvedAccountEntryType]
    text = text.slice(tagMatch[0].length)
  }
  const splitIndex = text.indexOf(' — ')
  if (splitIndex !== -1) {
    return {
      name: text.slice(0, splitIndex).trim() || '—',
      typeLabel,
      narration: text.slice(splitIndex + 3).trim(),
    }
  }
  return {
    name: text || '—',
    typeLabel,
    narration: '',
  }
}

const REVERSAL_MARKER_PATTERN = /^\[Reversal:([^\]]+)\]/

function reversalMarker(entryId: string) {
  return `[Reversal:${entryId}]`
}

const today = () => new Date().toISOString().slice(0, 10)

type AccountRegisterRow = {
  key: string
  slNo: number
  date: string
  name: string
  kind: PaymentVoucherKind
  typeLabel: string
  resolvedType: ResolvedAccountEntryType
  amount: string
  narration: string
  voucherId?: string
  ledgerEntryId?: string
  cashBankAccountId?: string
  counterAccountId?: string
  createdAtMs: number
}

export function AccountsPage() {
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const { companyId, ledgerBySystemKey, capabilities, isReady } = useWorkspace()
  const enabled = Boolean(companyId && isReady)
  const canViewReports = capabilities.includes('view_reports')

  const [entryDate, setEntryDate] = React.useState(today)
  const [accountType, setAccountType] =
    React.useState<AccountCategory>('customer')
  const [nameLookupOpen, setNameLookupOpen] = React.useState(false)
  const [name, setName] = React.useState('')
  const [mode, setMode] = React.useState<PaymentVoucherKind>('receipt')
  const [typeChoice, setTypeChoice] =
    React.useState<AccountEntryTypeChoice>('auto')
  const [amount, setAmount] = React.useState('')
  const [narration, setNarration] = React.useState('')
  const [editingRow, setEditingRow] =
    React.useState<AccountRegisterRow | null>(null)
  const [deleteTarget, setDeleteTarget] =
    React.useState<AccountRegisterRow | null>(null)

  const vouchersQuery = useQuery(
    trpc.payments.list.queryOptions(
      enabled && companyId ? { companyId } : skipToken,
    ),
  )
  const partiesQuery = useQuery(
    trpc.parties.list.queryOptions(
      enabled && companyId ? { companyId } : skipToken,
    ),
  )
  const cashLedgerQuery = useQuery(
    trpc.accounting.accountLedger.queryOptions(
      enabled && canViewReports && companyId && ledgerBySystemKey.cash
        ? {
            companyId,
            ledgerAccountId: ledgerBySystemKey.cash,
            from: '2000-01-01',
            to: '2099-12-31',
          }
        : skipToken,
    ),
  )
  const bankLedgerQuery = useQuery(
    trpc.accounting.accountLedger.queryOptions(
      enabled && canViewReports && companyId && ledgerBySystemKey.bank
        ? {
            companyId,
            ledgerAccountId: ledgerBySystemKey.bank,
            from: '2000-01-01',
            to: '2099-12-31',
          }
        : skipToken,
    ),
  )

  const postVoucher = useMutation(trpc.payments.post.mutationOptions())
  const cancelVoucher = useMutation(trpc.payments.cancel.mutationOptions())
  const postLedger = useMutation(
    trpc.accounting.postLedgerEntry.mutationOptions(),
  )

  const parties = partiesQuery.data ?? []
  const partyById = React.useMemo(
    () => new Map(parties.map((party) => [party.id, party])),
    [parties],
  )
  const partyByNameLower = React.useMemo(
    () =>
      new Map(
        parties.map((party) => [party.name.trim().toLowerCase(), party]),
      ),
    [parties],
  )

  const rows = React.useMemo<Array<AccountRegisterRow>>(() => {
    const vouchers = (vouchersQuery.data ?? []).filter(
      (voucher) => voucher.status !== 'cancelled',
    )
    const voucherLedgerIds = new Set(
      vouchers.map((voucher) => voucher.ledgerEntryId),
    )

    const items: Array<Omit<AccountRegisterRow, 'slNo'>> = vouchers.map(
      (voucher) => ({
        key: `voucher:${voucher.id}`,
        date: voucher.voucherDate,
        name: partyById.get(voucher.partyId)?.name ?? voucher.voucherNumber,
        kind: voucher.kind,
        typeLabel: TYPE_LABELS[voucher.mode],
        resolvedType:
          voucher.mode === 'cash'
            ? 'cash'
            : voucher.mode === 'upi'
              ? 'upi'
              : 'bank',
        amount: voucher.amount,
        narration: voucher.narration,
        voucherId: voucher.id,
        createdAtMs: new Date(voucher.createdAt).getTime(),
      }),
    )

    const seenLedgerIds = new Set<string>(voucherLedgerIds)
    const reversedLedgerIds = new Set<string>()
    const ledgerSources: Array<{
      rows: NonNullable<typeof cashLedgerQuery.data>['rows']
      fallbackType: ResolvedAccountEntryType
      cashBankAccountId?: string
    }> = [
      {
        rows: cashLedgerQuery.data?.rows ?? [],
        fallbackType: 'cash',
        cashBankAccountId: ledgerBySystemKey.cash,
      },
      {
        rows: bankLedgerQuery.data?.rows ?? [],
        fallbackType: 'bank',
        cashBankAccountId: ledgerBySystemKey.bank,
      },
    ]

    for (const source of ledgerSources) {
      for (const row of source.rows) {
        const reversalMatch = REVERSAL_MARKER_PATTERN.exec(row.narration)
        if (reversalMatch) {
          reversedLedgerIds.add(reversalMatch[1])
        }
      }
    }

    for (const source of ledgerSources) {
      for (const row of source.rows) {
        if (
          (row.voucherType !== 'receipt' && row.voucherType !== 'payment') ||
          seenLedgerIds.has(row.entryId) ||
          reversedLedgerIds.has(row.entryId) ||
          REVERSAL_MARKER_PATTERN.test(row.narration)
        ) {
          continue
        }
        seenLedgerIds.add(row.entryId)
        const parsed = decodeLedgerNarration(row.narration, source.fallbackType)
        const rowAmount =
          row.voucherType === 'receipt' ? row.debit : row.credit
        items.push({
          key: `ledger:${row.entryId}`,
          date: row.entryDate,
          name: parsed.name,
          kind: row.voucherType,
          typeLabel: parsed.typeLabel,
          resolvedType:
            parsed.typeLabel === 'UPI'
              ? 'upi'
              : parsed.typeLabel === 'Bank'
                ? 'bank'
                : 'cash',
          amount: rowAmount,
          narration: parsed.narration,
          ledgerEntryId: row.entryId,
          cashBankAccountId: source.cashBankAccountId,
          counterAccountId: row.counterAccounts[0]?.id,
          createdAtMs: new Date(row.entryDate).getTime(),
        })
      }
    }

    items.sort((a, b) => {
      const dateCompare = a.date.localeCompare(b.date)
      return dateCompare !== 0 ? dateCompare : a.createdAtMs - b.createdAtMs
    })

    return items.map((item, index) => ({
      ...item,
      slNo: index + 1,
    }))
  }, [
    vouchersQuery.data,
    cashLedgerQuery.data,
    bankLedgerQuery.data,
    ledgerBySystemKey.cash,
    ledgerBySystemKey.bank,
    partyById,
  ])

  const nextSlNo = rows.length + 1
  const displayedSlNo = editingRow ? editingRow.slNo : nextSlNo
  const resolvedType = resolveAutoAccountEntryType(name, narration, typeChoice)

  function resetForm() {
    setEditingRow(null)
    setEntryDate(today())
    setAccountType('customer')
    setNameLookupOpen(false)
    setName('')
    setMode('receipt')
    setTypeChoice('auto')
    setAmount('')
    setNarration('')
  }

  function startEdit(row: AccountRegisterRow) {
    setEditingRow(row)
    setEntryDate(row.date)
    const matched = partyByNameLower.get(row.name.toLowerCase())
    if (matched && matched.partyType !== 'both') {
      setAccountType(matched.partyType)
    }
    setName(row.name)
    setMode(row.kind)
    setTypeChoice(row.resolvedType)
    setAmount(row.amount)
    setNarration(row.narration)
  }

  async function reverseExistingEntry(row: AccountRegisterRow) {
    if (!companyId) return
    if (row.voucherId) {
      await cancelVoucher.mutateAsync({ companyId, id: row.voucherId })
      return
    }
    if (!row.ledgerEntryId || !row.cashBankAccountId) {
      throw new Error('Cannot reverse this ledger entry.')
    }
    const fallbackCounter =
      row.kind === 'payment'
        ? (ledgerBySystemKey.expenses ?? ledgerBySystemKey.sales)
        : (ledgerBySystemKey.sales ?? ledgerBySystemKey.expenses)
    const counterAccountId = row.counterAccountId ?? fallbackCounter
    if (!counterAccountId) {
      throw new Error('Counter ledger is missing.')
    }
    const lines =
      row.kind === 'receipt'
        ? [
            {
              ledgerAccountId: row.cashBankAccountId,
              debit: '0.00',
              credit: row.amount,
            },
            {
              ledgerAccountId: counterAccountId,
              debit: row.amount,
              credit: '0.00',
            },
          ]
        : [
            {
              ledgerAccountId: counterAccountId,
              debit: '0.00',
              credit: row.amount,
            },
            {
              ledgerAccountId: row.cashBankAccountId,
              debit: row.amount,
              credit: '0.00',
            },
          ]
    await postLedger.mutateAsync({
      companyId,
      entryDate: row.date,
      narration: `${reversalMarker(row.ledgerEntryId)} ${row.name}`,
      voucherType: row.kind,
      lines,
    })
  }

  async function invalidateEntries() {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: trpc.payments.list.pathKey(),
      }),
      queryClient.invalidateQueries({
        queryKey: trpc.accounting.accountLedger.pathKey(),
      }),
    ])
  }

  async function handleDelete(row: AccountRegisterRow) {
    if (!requireWorkspace(companyId, isReady)) return
    try {
      await reverseExistingEntry(row)
      if (editingRow?.key === row.key) {
        resetForm()
      }
      await invalidateEntries()
      toast.success(`Entry #${row.slNo} deleted`)
    } catch (error) {
      toastActionError(error, 'Failed to delete entry')
    } finally {
      setDeleteTarget(null)
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!requireWorkspace(companyId, isReady)) return

    const enteredName = requireTrimmed(name, 'Name')
    if (!enteredName) return

    const enteredAmount = requirePositiveAmount(amount, 'Amount')
    if (!enteredAmount) return

    const cashBankAccountId =
      resolvedType === 'cash'
        ? (ledgerBySystemKey.cash ?? ledgerBySystemKey.bank)
        : (ledgerBySystemKey.bank ?? ledgerBySystemKey.cash)

    if (!cashBankAccountId) {
      toast.error('Cash or Bank ledger is not set up for this company.')
      return
    }

    const matchedParty = partyByNameLower.get(enteredName.toLowerCase())
    const canPostPartyVoucher =
      matchedParty &&
      ((mode === 'receipt' &&
        (matchedParty.partyType === 'customer' ||
          matchedParty.partyType === 'both') &&
        matchedParty.receivableAccountId) ||
        (mode === 'payment' &&
          (matchedParty.partyType === 'supplier' ||
            matchedParty.partyType === 'both') &&
          matchedParty.payableAccountId))

    try {
      if (editingRow) {
        await reverseExistingEntry(editingRow)
      }

      if (canPostPartyVoucher) {
        const voucherMode: PaymentVoucherMode = resolvedType
        await postVoucher.mutateAsync({
          companyId,
          kind: mode,
          partyId: matchedParty.id,
          voucherDate: entryDate,
          mode: voucherMode,
          cashBankAccountId,
          amount: enteredAmount,
          narration: narration.trim(),
          allocations: [],
        })
      } else {
        const counterAccountId =
          mode === 'payment'
            ? (ledgerBySystemKey.expenses ?? ledgerBySystemKey.sales)
            : (ledgerBySystemKey.sales ?? ledgerBySystemKey.expenses)

        if (!counterAccountId) {
          toast.error('Counter ledger is missing. Set up default accounts first.')
          return
        }

        const lines =
          mode === 'receipt'
            ? [
                {
                  ledgerAccountId: cashBankAccountId,
                  debit: enteredAmount,
                  credit: '0.00',
                },
                {
                  ledgerAccountId: counterAccountId,
                  debit: '0.00',
                  credit: enteredAmount,
                },
              ]
            : [
                {
                  ledgerAccountId: counterAccountId,
                  debit: enteredAmount,
                  credit: '0.00',
                },
                {
                  ledgerAccountId: cashBankAccountId,
                  debit: '0.00',
                  credit: enteredAmount,
                },
              ]

        await postLedger.mutateAsync({
          companyId,
          entryDate,
          narration: encodeLedgerNarration(
            enteredName,
            resolvedType,
            narration.trim(),
          ),
          voucherType: mode,
          lines,
        })
      }

      await invalidateEntries()
      const savedSlNo = displayedSlNo
      const wasEditing = Boolean(editingRow)
      resetForm()
      toast.success(
        wasEditing
          ? `Entry #${savedSlNo} updated`
          : `Entry #${savedSlNo} (${mode === 'receipt' ? 'Receive' : 'Payment'}) saved`,
      )
    } catch (error) {
      toastActionError(error, 'Failed to save entry')
    }
  }

  const isSaving =
    postVoucher.isPending || postLedger.isPending || cancelVoucher.isPending

  return (
    <WorkspacePage
      actions={
        <Button
          onClick={() => window.print()}
          type="button"
          variant="outline"
        >
          <PrinterIcon data-icon="inline-start" />
          Print
        </Button>
      }
      description="Record receive and payment entries in one place."
      title="Accounts"
    >
      <Card className="print:hidden">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <WalletIcon className="size-4 text-muted-foreground" />
            {editingRow ? `Edit entry #${editingRow.slNo}` : 'New entry'}
          </CardTitle>
          <CardDescription>
            Entry #{displayedSlNo} · Auto-detects Cash, Bank, or UPI
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
            onSubmit={handleSubmit}
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="acc-sl">SL No</Label>
              <Input
                className="font-mono tabular-nums"
                id="acc-sl"
                readOnly
                value={String(displayedSlNo)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="acc-date">Date</Label>
              <DatePicker
                id="acc-date"
                onChange={setEntryDate}
                required
                value={entryDate}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="acc-account-type">Account type</Label>
              <Select
                onValueChange={(value) => {
                  setAccountType(value as AccountCategory)
                  setName('')
                  setNameLookupOpen(true)
                }}
                value={accountType}
              >
                <SelectTrigger className="w-full" id="acc-account-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {ACCOUNT_CATEGORY_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="acc-name">Name</Label>
              {(() => {
                const activeLabel =
                  ACCOUNT_CATEGORY_OPTIONS.find(
                    (option) => option.value === accountType,
                  )?.label ?? 'Account'
                const filteredParties = parties.filter(
                  (party) =>
                    party.partyType === accountType ||
                    (party.partyType === 'both' &&
                      (accountType === 'customer' ||
                        accountType === 'supplier')),
                )
                const selectedParty = filteredParties.find(
                  (party) => party.name.toLowerCase() === name.toLowerCase(),
                )
                return (
                  <MasterLookup
                    emptyText={`No ${activeLabel.toLowerCase()} found.`}
                    onOpenChange={setNameLookupOpen}
                    onValueChange={(partyId) => {
                      const picked = filteredParties.find(
                        (party) => party.id === partyId,
                      )
                      if (picked) setName(picked.name)
                    }}
                    open={nameLookupOpen}
                    options={filteredParties.map((party) => ({
                      value: party.id,
                      label: party.name,
                      keywords: party.gstin ?? '',
                    }))}
                    placeholder={`Select ${activeLabel.toLowerCase()}`}
                    searchPlaceholder={`Search ${activeLabel.toLowerCase()}...`}
                    title={`Select ${activeLabel}`}
                    value={selectedParty?.id ?? ''}
                  />
                )
              })()}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="acc-mode">
                Mode{' '}
                {typeChoice === 'auto' ? (
                  <span className="font-normal text-muted-foreground">
                    ({TYPE_LABELS[resolvedType]})
                  </span>
                ) : null}
              </Label>
              <Select
                onValueChange={(value) =>
                  setTypeChoice(value as AccountEntryTypeChoice)
                }
                value={typeChoice}
              >
                <SelectTrigger className="w-full" id="acc-mode">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="auto">
                      Auto ({TYPE_LABELS[resolvedType]})
                    </SelectItem>
                    <SelectItem value="cash">Cash</SelectItem>
                    <SelectItem value="bank">Bank</SelectItem>
                    <SelectItem value="upi">UPI</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="acc-type">Type</Label>
              <Select
                onValueChange={(value) =>
                  setMode(value as PaymentVoucherKind)
                }
                value={mode}
              >
                <SelectTrigger className="w-full" id="acc-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="receipt">Receive</SelectItem>
                    <SelectItem value="payment">Payment</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="acc-amount">Amount</Label>
              <Input
                className="font-mono tabular-nums"
                id="acc-amount"
                inputMode="decimal"
                onChange={(event) => setAmount(event.target.value)}
                placeholder="0.00"
                required
                value={amount}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="acc-narration">Narration</Label>
              <Input
                id="acc-narration"
                maxLength={500}
                onChange={(event) => setNarration(event.target.value)}
                placeholder="Enter narration"
                value={narration}
              />
            </div>

            <div className="flex justify-end gap-2 sm:col-span-2 lg:col-span-4">
              {editingRow ? (
                <Button
                  disabled={isSaving}
                  onClick={resetForm}
                  type="button"
                  variant="outline"
                >
                  Cancel
                </Button>
              ) : null}
              <Button disabled={isSaving} type="submit">
                <PlusIcon data-icon="inline-start" />
                {isSaving
                  ? 'Saving…'
                  : editingRow
                    ? 'Update entry'
                    : 'Save entry'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Entries</CardTitle>
          <CardDescription>
            {rows.length} {rows.length === 1 ? 'entry' : 'entries'}
          </CardDescription>
        </CardHeader>
        <CardContent className="px-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-16">SL No</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Mode</TableHead>
                <TableHead>Type</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Narration</TableHead>
                <TableHead className="text-right print:hidden">
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {vouchersQuery.isLoading ? (
                <TableRow>
                  <TableCell
                    className="py-10 text-center text-muted-foreground"
                    colSpan={8}
                  >
                    Loading…
                  </TableCell>
                </TableRow>
              ) : rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    className="py-10 text-center text-muted-foreground"
                    colSpan={8}
                  >
                    No entries yet.
                  </TableCell>
                </TableRow>
              ) : (
                [...rows].reverse().map((row) => (
                  <TableRow key={row.key}>
                    <TableCell className="font-mono tabular-nums">
                      {row.slNo}
                    </TableCell>
                    <TableCell>{formatIndianDate(row.date)}</TableCell>
                    <TableCell className="font-medium">{row.name}</TableCell>
                    <TableCell>{row.typeLabel}</TableCell>
                    <TableCell>
                      <Badge
                        variant={row.kind === 'receipt' ? 'success' : 'warning'}
                      >
                        {row.kind === 'receipt' ? 'Receive' : 'Payment'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">
                      {formatInr(row.amount)}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {row.narration || '—'}
                    </TableCell>
                    <TableCell className="text-right print:hidden">
                      <div className="inline-flex items-center justify-end gap-1">
                        <Button
                          aria-label={`Edit entry ${row.slNo}`}
                          onClick={() => startEdit(row)}
                          size="xs"
                          type="button"
                          variant="ghost"
                        >
                          <PencilIcon data-icon="inline-start" />
                          Edit
                        </Button>
                        <Button
                          aria-label={`Delete entry ${row.slNo}`}
                          onClick={() => setDeleteTarget(row)}
                          size="xs"
                          type="button"
                          variant="ghost"
                        >
                          <Trash2Icon data-icon="inline-start" />
                          Delete
                        </Button>
                        {row.voucherId ? (
                          <Button asChild size="xs" variant="ghost">
                            <Link
                              aria-label={`Print entry ${row.slNo}`}
                              params={{ voucherId: row.voucherId }}
                              to="/app/payments/$voucherId/print"
                            >
                              <PrinterIcon data-icon="inline-start" />
                              Print
                            </Link>
                          </Button>
                        ) : (
                          <Button
                            aria-label={`Print entry ${row.slNo}`}
                            onClick={() => window.print()}
                            size="xs"
                            type="button"
                            variant="ghost"
                          >
                            <PrinterIcon data-icon="inline-start" />
                            Print
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <AlertDialog
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        open={deleteTarget !== null}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete entry #{deleteTarget?.slNo}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This reverses the accounting entry for {deleteTarget?.name} (
              {deleteTarget ? formatInr(deleteTarget.amount) : ''}).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep entry</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleteTarget) {
                  void handleDelete(deleteTarget)
                }
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </WorkspacePage>
  )
}
