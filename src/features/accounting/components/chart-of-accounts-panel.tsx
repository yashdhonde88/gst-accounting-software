import * as React from 'react'
import {
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { BookOpenIcon, PlusIcon, WalletCardsIcon } from 'lucide-react'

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
import { SearchInput } from '#/components/ui/search-input.tsx'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#/components/ui/table.tsx'
import { Tabs, TabsList, TabsTrigger } from '#/components/ui/tabs.tsx'
import { AccountLedgerSheet } from '#/features/accounting/components/account-ledger-sheet.tsx'
import { CreateLedgerAccountDialog } from '#/features/accounting/components/create-ledger-account-dialog.tsx'
import { matchesLedgerAccountMasterGroup } from '#/features/accounting/chart-of-accounts.ts'
import { WorkspacePage } from '#/features/app-shell/components/workspace-page.tsx'
import { useWorkspace } from '#/features/app-shell/workspace-context.tsx'
import { toastActionError } from '#/features/app-shell/form-error.ts'
import { useTRPC } from '#/integrations/trpc/react.ts'

import type {
  LedgerAccountMasterGroup,
  LedgerAccountPreset,
  LedgerAccountRecord,
  LedgerAccountType,
} from '#/features/accounting/chart-of-accounts.ts'

import { accountTypeBadgeIntent } from '#/lib/badge-intent.ts'

type AccountTypeFilter = 'all' | LedgerAccountType

const accountTypeTabs: Array<{ value: AccountTypeFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'asset', label: 'Asset' },
  { value: 'liability', label: 'Liability' },
  { value: 'equity', label: 'Equity' },
  { value: 'income', label: 'Income' },
  { value: 'expense', label: 'Expense' },
]

function formatAccountType(accountType: LedgerAccountType) {
  return accountType.charAt(0).toUpperCase() + accountType.slice(1)
}

const masterGroupMeta: Record<
  LedgerAccountMasterGroup,
  { title: string; description: string; defaultPreset: LedgerAccountPreset }
> = {
  bank: {
    title: 'Bank account / Current account',
    description:
      'Bank, current, savings, cash, and overdraft ledger accounts.',
    defaultPreset: 'bank',
  },
  main_loan: {
    title: 'Main account / Loan account',
    description:
      'Main capital, equity, opening balance, and business loan accounts.',
    defaultPreset: 'loan',
  },
  expense: {
    title: 'Expenses',
    description:
      'Expense ledger accounts for rent, salary, utilities, and operating costs.',
    defaultPreset: 'expense',
  },
}

export function ChartOfAccountsPanel({
  group,
  initialType,
}: {
  group?: LedgerAccountMasterGroup
  initialType?: AccountTypeFilter
} = {}) {
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const { companyId, company, capabilities, isReady, refresh } = useWorkspace()
  const [typeFilter, setTypeFilter] = React.useState<AccountTypeFilter>(
    initialType ?? 'all',
  )
  const [searchQuery, setSearchQuery] = React.useState('')
  const [ledgerAccount, setLedgerAccount] =
    React.useState<LedgerAccountRecord | null>(null)
  const canViewLedger = capabilities.includes('view_reports')
  const canManageMasters = capabilities.includes('manage_masters')

  React.useEffect(() => {
    setTypeFilter(initialType ?? 'all')
  }, [initialType, group])

  const accountsQuery = useQuery(
    trpc.accounting.listLedgerAccounts.queryOptions(
      companyId && isReady ? { companyId } : skipToken,
    ),
  )

  const setupChart = useMutation(
    trpc.accounting.setupChartOfAccounts.mutationOptions(),
  )

  const accounts = accountsQuery.data ?? []
  const groupAccounts = React.useMemo(
    () =>
      group
        ? accounts.filter((account) =>
            matchesLedgerAccountMasterGroup(account, group),
          )
        : accounts,
    [accounts, group],
  )

  const normalizedQuery = searchQuery.trim().toLowerCase()
  const filteredAccounts = groupAccounts
    .filter((account) => {
      if (!group && typeFilter !== 'all' && account.accountType !== typeFilter) {
        return false
      }

      if (!normalizedQuery) {
        return true
      }

      return (
        account.name.toLowerCase().includes(normalizedQuery) ||
        account.code.toLowerCase().includes(normalizedQuery)
      )
    })
    .sort((left, right) => left.code.localeCompare(right.code))

  const typeCounts: Record<AccountTypeFilter, number> = {
    all: groupAccounts.length,
    asset: 0,
    liability: 0,
    equity: 0,
    income: 0,
    expense: 0,
  }

  for (const account of groupAccounts) {
    typeCounts[account.accountType] += 1
  }

  async function handleSetupDefaultAccounts() {
    if (!companyId || !company) {
      toast.error('Workspace is still loading. Try again in a moment.')
      return
    }

    try {
      await setupChart.mutateAsync({
        companyId,
        businessType: company.businessType,
      })
      await queryClient.invalidateQueries({
        queryKey: trpc.accounting.listLedgerAccounts.queryKey({ companyId }),
      })
      await refresh()
      setTypeFilter('all')
      setSearchQuery('')
    } catch (err) {
      toastActionError(err, 'Failed to set up chart of accounts')
    }
  }

  const hasAccounts = accounts.length > 0
  const hasFilteredResults = filteredAccounts.length > 0
  const isLoading = accountsQuery.isLoading || !isReady
  const activeMeta = group ? masterGroupMeta[group] : null
  const pageTitle = activeMeta?.title ?? 'Chart of accounts'
  const pageDescription =
    activeMeta?.description ??
    'Company ledgers used for posting sales, purchases, GST, and cash movements.'
  const defaultPreset: LedgerAccountPreset =
    activeMeta?.defaultPreset ??
    (typeFilter === 'expense'
      ? 'expense'
      : typeFilter === 'income'
        ? 'income'
        : typeFilter === 'liability'
          ? 'loan'
          : typeFilter === 'equity'
            ? 'main'
            : 'bank')

  return (
    <WorkspacePage
      actions={
        hasAccounts ? (
          <div className="flex flex-wrap items-center gap-2">
            {group === 'expense' ? (
              <Button asChild variant="outline">
                <Link to="/app/expenses">Record expense</Link>
              </Button>
            ) : null}
            {canManageMasters ? (
              <CreateLedgerAccountDialog
                accounts={accounts}
                defaultPreset={defaultPreset}
                trigger={
                  <Button>
                    <PlusIcon data-icon="inline-start" />
                    New account
                  </Button>
                }
              />
            ) : null}
          </div>
        ) : undefined
      }
      description={pageDescription}
      title={pageTitle}
    >
      {isLoading ? (
        <Card className="flex flex-1 items-center justify-center">
          <CardContent className="py-16 text-center text-sm text-muted-foreground">
            Loading ledgers…
          </CardContent>
        </Card>
      ) : !hasAccounts ? (
        <Card className="flex flex-1 items-center justify-center">
          <CardContent className="flex flex-col items-center gap-4 py-16 text-center">
            <div className="grid size-12 place-items-center rounded-lg bg-muted text-muted-foreground">
              <WalletCardsIcon />
            </div>
            <div className="flex flex-col gap-1">
              <p className="text-base font-medium">No ledgers yet</p>
              <p className="max-w-sm text-sm text-muted-foreground">
                Set up the default trading chart to create cash, bank, GST,
                sales, purchase, and stock ledgers.
              </p>
            </div>
            <Button
              disabled={setupChart.isPending}
              onClick={handleSetupDefaultAccounts}
            >
              <BookOpenIcon data-icon="inline-start" />
              Set up default accounts
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card className="gap-0 overflow-hidden py-0">
          <CardHeader className="gap-4 border-b py-4">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
              <div className="flex flex-col gap-1">
                <CardTitle>Ledgers</CardTitle>
                <CardDescription>
                  {groupAccounts.length} accounts ·{' '}
                  {company?.businessType ?? 'company'}
                </CardDescription>
              </div>
              <SearchInput
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search by name or code"
                value={searchQuery}
                wrapperClassName="w-full max-w-xs"
              />
            </div>
            {!group ? (
              <Tabs
                onValueChange={(value) =>
                  setTypeFilter(value as AccountTypeFilter)
                }
                value={typeFilter}
              >
                <TabsList className="h-auto w-full flex-wrap justify-start">
                  {accountTypeTabs.map((tab) => (
                    <TabsTrigger key={tab.value} value={tab.value}>
                      {tab.label}
                      <Badge className="ml-1.5" variant="neutral">
                        {typeCounts[tab.value]}
                      </Badge>
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            ) : null}
          </CardHeader>
          <CardContent className="p-0">
            {hasFilteredResults ? (
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="w-28 pl-6">Code</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead className="w-36">Type</TableHead>
                    <TableHead className="w-28 pr-6">Built-in</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredAccounts.map((account: LedgerAccountRecord) => (
                    <TableRow key={account.id}>
                      <TableCell className="pl-6 font-mono tabular-nums text-muted-foreground">
                        {account.code}
                      </TableCell>
                      <TableCell className="font-medium">
                        {canViewLedger ? (
                          <button
                            className="text-left underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
                            onClick={() => setLedgerAccount(account)}
                            type="button"
                          >
                            {account.name}
                          </button>
                        ) : (
                          account.name
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={accountTypeBadgeIntent(account.accountType)}
                        >
                          {formatAccountType(account.accountType)}
                        </Badge>
                      </TableCell>
                      <TableCell className="pr-6">
                        {account.isSystem ? (
                          <Badge variant="neutral">Built-in</Badge>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
                <p className="text-sm font-medium">No matching ledgers</p>
                <p className="text-sm text-muted-foreground">
                  Try a different type tab or clear the search.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      )}
      <AccountLedgerSheet
        account={ledgerAccount}
        onOpenChange={(open) => {
          if (!open) setLedgerAccount(null)
        }}
      />
    </WorkspacePage>
  )
}
