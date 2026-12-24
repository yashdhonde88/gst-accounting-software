import * as React from 'react'
import { skipToken, useQuery } from '@tanstack/react-query'
import { FileTextIcon, PencilIcon, PlusIcon, UsersIcon } from 'lucide-react'

import { Badge } from '#/components/ui/badge.tsx'
import { Button } from '#/components/ui/button.tsx'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#/components/ui/card.tsx'
import { SearchInput } from '#/components/ui/search-input.tsx'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#/components/ui/table.tsx'
import { ScrollableTabsList } from '#/components/ui/scrollable-tabs-list.tsx'
import { Tabs, TabsTrigger } from '#/components/ui/tabs.tsx'
import { WorkspacePage } from '#/features/app-shell/components/workspace-page.tsx'
import { useWorkspace } from '#/features/app-shell/workspace-context.tsx'
import {
  paymentTermsOptions,
  stateLabel,
} from '#/features/app-shell/data/india-masters.ts'
import { formatInr } from '#/lib/format-inr.ts'
import { usePartiesList } from '#/features/masters/use-master-data.ts'
import { CreatePartyDialog } from '#/features/parties/components/create-party-dialog.tsx'
import { PartyStatementSheet } from '#/features/parties/components/party-statement-sheet.tsx'
import { useTRPC } from '#/integrations/trpc/react.ts'
import { partyTypeBadgeIntent } from '#/lib/badge-intent.ts'
import type {
  PartyRecord,
  PartyType,
} from '#/features/parties/party-service.ts'

function partyTypeBadge(partyType: PartyType) {
  const label =
    partyType === 'customer'
      ? 'Client'
      : partyType === 'income'
        ? 'Income'
        : partyType === 'expense'
          ? 'Expenses'
          : partyType === 'bank'
            ? 'Bank a/c'
            : partyType === 'bank_loan'
              ? 'Bank A/C loan'
              : partyType === 'supplier'
                ? 'Supplier'
                : 'Both'
  return <Badge variant={partyTypeBadgeIntent(partyType)}>{label}</Badge>
}

export function PartiesPanel({
  initialFilter = 'all',
  onFilterChange,
}: {
  initialFilter?: 'all' | PartyType
  onFilterChange?: (nextFilter: 'all' | PartyType) => void
} = {}) {
  const trpc = useTRPC()
  const { companyId, isReady, error: workspaceError } = useWorkspace()
  const [query, setQuery] = React.useState('')
  const [filter, setFilter] = React.useState<'all' | PartyType>(initialFilter)
  const [editParty, setEditParty] = React.useState<PartyRecord | null>(null)
  const [statementParty, setStatementParty] =
    React.useState<PartyRecord | null>(null)

  React.useEffect(() => {
    setFilter(initialFilter)
  }, [initialFilter])

  function handleFilterChange(nextFilter: 'all' | PartyType) {
    setFilter(nextFilter)
    onFilterChange?.(nextFilter)
  }

  const partiesQuery = usePartiesList()
  const salesQuery = useQuery(
    trpc.sales.list.queryOptions(
      companyId && isReady ? { companyId } : skipToken,
    ),
  )
  const purchasesQuery = useQuery(
    trpc.purchases.list.queryOptions(
      companyId && isReady ? { companyId } : skipToken,
    ),
  )
  const openingBalancesQuery = useQuery(
    trpc.parties.listOpeningBalances.queryOptions(
      companyId && isReady ? { companyId } : skipToken,
    ),
  )
  const priceListsQuery = useQuery(
    trpc.inventory.listPriceLists.queryOptions(
      companyId && isReady ? { companyId } : skipToken,
    ),
  )

  const priceListNameById = React.useMemo(() => {
    return new Map(
      (priceListsQuery.data ?? []).map((list) => [list.id, list.name]),
    )
  }, [priceListsQuery.data])

  const outstandingByPartyId = React.useMemo(() => {
    const map = new Map<string, number>()
    for (const invoice of salesQuery.data ?? []) {
      map.set(
        invoice.customerId,
        (map.get(invoice.customerId) ?? 0) + Number(invoice.outstandingAmount),
      )
    }
    for (const bill of purchasesQuery.data ?? []) {
      map.set(
        bill.supplierId,
        (map.get(bill.supplierId) ?? 0) + Number(bill.outstandingAmount),
      )
    }
    for (const opening of openingBalancesQuery.data ?? []) {
      map.set(
        opening.partyId,
        (map.get(opening.partyId) ?? 0) + Number(opening.outstandingAmount),
      )
    }
    return map
  }, [openingBalancesQuery.data, purchasesQuery.data, salesQuery.data])

  const openingByPartyId = React.useMemo(() => {
    return new Map(
      (openingBalancesQuery.data ?? []).map((entry) => [entry.partyId, entry]),
    )
  }, [openingBalancesQuery.data])

  const parties = partiesQuery.data
  const filtered = parties.filter((party) => {
    const matchesFilter = filter === 'all' || party.partyType === filter
    const haystack =
      `${party.name} ${party.gstin ?? ''} ${party.stateCode} ${party.addressLine1 ?? ''} ${party.addressLine2 ?? ''} ${party.city ?? ''}`.toLowerCase()
    return matchesFilter && haystack.includes(query.trim().toLowerCase())
  })

  const isSimpleTab = filter === 'income' || filter === 'expense'
  const isBankTab = filter === 'bank' || filter === 'bank_loan'
  const colCount = isSimpleTab ? 3 : isBankTab ? 8 : 10

  const pageTitle =
    filter === 'customer'
      ? 'Clients'
      : filter === 'income'
        ? 'Income'
        : filter === 'expense'
          ? 'Expenses'
          : filter === 'bank'
            ? 'Bank a/c'
            : filter === 'bank_loan'
              ? 'Bank A/C loan'
              : filter === 'supplier'
                ? 'Suppliers'
                : 'Account'
  const newPartyLabel =
    filter === 'customer'
      ? 'New client'
      : filter === 'income'
        ? 'New income'
        : filter === 'expense'
          ? 'New expense'
          : filter === 'bank'
            ? 'New bank a/c'
            : filter === 'bank_loan'
              ? 'New bank A/C loan'
              : filter === 'supplier'
                ? 'New supplier'
                : 'New account'

  return (
    <WorkspacePage
      actions={
        <CreatePartyDialog
          defaultPartyType={filter === 'all' ? 'customer' : filter}
          trigger={
            <Button>
              <PlusIcon data-icon="inline-start" />
              {newPartyLabel}
            </Button>
          }
        />
      }
      description="GST billing address, PAN, and contact details for tax invoices."
      title={pageTitle}
    >
      {workspaceError ? (
        <p className="text-sm text-destructive">{workspaceError}</p>
      ) : null}
      <Card>
        <CardHeader className="gap-3">
          <div className="flex flex-col gap-1">
            <CardTitle className="flex items-center gap-2 text-base">
              <UsersIcon className="size-4 text-muted-foreground" />
              Account list
            </CardTitle>
            <CardDescription>
              {filtered.length} accounts · State drives CGST/SGST vs IGST
            </CardDescription>
          </div>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <Tabs
              onValueChange={(value) =>
                handleFilterChange(value as 'all' | PartyType)
              }
              value={filter}
            >
              <ScrollableTabsList>
                <TabsTrigger value="all">All</TabsTrigger>
                <TabsTrigger value="customer">Clients</TabsTrigger>
                <TabsTrigger value="supplier">Suppliers</TabsTrigger>
                <TabsTrigger value="income">Income</TabsTrigger>
                <TabsTrigger value="expense">Expenses</TabsTrigger>
                <TabsTrigger value="bank">Bank a/c</TabsTrigger>
                <TabsTrigger value="bank_loan">Bank A/C loan</TabsTrigger>
              </ScrollableTabsList>
            </Tabs>
            <SearchInput
              onChange={(event) => setQuery(event.target.value)}
              placeholder={
                isBankTab
                  ? 'Search name, bank, IFSC or branch'
                  : isSimpleTab
                    ? 'Search name'
                    : 'Search name or GSTIN'
              }
              value={query}
              wrapperClassName="w-full max-w-sm"
            />
          </div>
        </CardHeader>
        <CardContent className="px-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Type</TableHead>
                {isSimpleTab ? null : isBankTab ? (
                  <>
                    <TableHead>Bank name</TableHead>
                    <TableHead>IFSC code</TableHead>
                    <TableHead>Branch</TableHead>
                    <TableHead className="text-right">
                      Opening balance
                    </TableHead>
                    <TableHead>Balance type</TableHead>
                  </>
                ) : (
                  <>
                    <TableHead>GSTIN</TableHead>
                    <TableHead>State</TableHead>
                    <TableHead>City</TableHead>
                    <TableHead>Credit limit</TableHead>
                    <TableHead>Terms</TableHead>
                    <TableHead>Price list</TableHead>
                    <TableHead className="text-right">Outstanding</TableHead>
                  </>
                )}
                <TableHead className="w-20" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {partiesQuery.isLoading ? (
                <TableRow>
                  <TableCell
                    className="py-10 text-center text-muted-foreground"
                    colSpan={colCount}
                  >
                    Loading…
                  </TableCell>
                </TableRow>
              ) : filtered.length === 0 ? (
                <TableRow>
                  <TableCell
                    className="py-10 text-center text-muted-foreground"
                    colSpan={colCount}
                  >
                    No accounts yet.
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((party) => {
                  const opening = openingByPartyId.get(party.id)
                  const balanceSideLabel =
                    (opening?.side ??
                      (party.partyType === 'bank_loan'
                        ? 'payable'
                        : 'receivable')) === 'payable'
                      ? 'Credit (Cr)'
                      : 'Debit (Dr)'
                  return (
                    <TableRow key={party.id}>
                      <TableCell className="font-medium">
                        {party.name}
                      </TableCell>
                      <TableCell>{partyTypeBadge(party.partyType)}</TableCell>
                      {isSimpleTab ? null : isBankTab ? (
                        <>
                          <TableCell className="truncate">
                            {party.addressLine1 || '—'}
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            {party.addressLine2 || '—'}
                          </TableCell>
                          <TableCell className="truncate">
                            {party.city || '—'}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {opening ? formatInr(opening.amount) : '—'}
                          </TableCell>
                          <TableCell>{balanceSideLabel}</TableCell>
                        </>
                      ) : (
                        <>
                          <TableCell className="font-mono text-xs">
                            {party.gstin ?? 'Unregistered'}
                          </TableCell>
                          <TableCell className="truncate">
                            {stateLabel(party.stateCode)}
                          </TableCell>
                          <TableCell className="truncate">
                            {party.city || '—'}
                          </TableCell>
                          <TableCell>
                            {party.creditLimit
                              ? `₹${Number(party.creditLimit).toLocaleString('en-IN')}`
                              : '—'}
                          </TableCell>
                          <TableCell>
                            {paymentTermsOptions.find(
                              (term) => term.days === party.paymentTermsDays,
                            )?.label ?? `${party.paymentTermsDays}d`}
                          </TableCell>
                          <TableCell className="truncate">
                            {party.priceListId
                              ? (priceListNameById.get(party.priceListId) ??
                                'Assigned')
                              : '—'}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatInr(outstandingByPartyId.get(party.id) ?? 0)}
                          </TableCell>
                        </>
                      )}
                      <TableCell>
                        <div className="flex gap-1">
                          <Button
                            aria-label={`Statement for ${party.name}`}
                            className="text-muted-foreground"
                            onClick={() => setStatementParty(party)}
                            size="icon-sm"
                            title="Statement"
                            type="button"
                            variant="ghost"
                          >
                            <FileTextIcon />
                          </Button>
                          <Button
                            aria-label={`Edit ${party.name}`}
                            className="text-muted-foreground"
                            onClick={() => setEditParty(party)}
                            size="icon-sm"
                            type="button"
                            variant="ghost"
                          >
                            <PencilIcon />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <CreatePartyDialog
        onOpenChange={(next) => {
          if (!next) setEditParty(null)
        }}
        open={Boolean(editParty)}
        party={editParty}
      />
      <PartyStatementSheet
        onOpenChange={(next) => {
          if (!next) setStatementParty(null)
        }}
        party={statementParty}
      />
    </WorkspacePage>
  )
}
