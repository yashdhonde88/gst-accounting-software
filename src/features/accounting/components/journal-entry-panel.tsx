import * as React from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { PlusIcon, Trash2Icon } from 'lucide-react'
import { toast } from 'sonner'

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
import { WorkspacePage } from '#/features/app-shell/components/workspace-page.tsx'
import { useWorkspace } from '#/features/app-shell/workspace-context.tsx'
import { toastActionError } from '#/features/app-shell/form-error.ts'
import { usePartiesList } from '#/features/masters/use-master-data.ts'
import {
  requireBalancedJournal,
  requireWorkspace,
} from '#/lib/form-validation.ts'
import { useTRPC } from '#/integrations/trpc/react.ts'

type JournalPartyType = 'supplier' | 'customer' | 'income'

type JournalLine = {
  key: string
  partyType: JournalPartyType
  partyId: string
  debit: string
  credit: string
}

function emptyLine(): JournalLine {
  return {
    key: crypto.randomUUID(),
    partyType: 'supplier',
    partyId: '',
    debit: '',
    credit: '',
  }
}

export function JournalEntryPanel() {
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const { companyId, ledgerBySystemKey, isReady } = useWorkspace()
  const [entryDate, setEntryDate] = React.useState(
    new Date().toISOString().slice(0, 10),
  )
  const [lines, setLines] = React.useState<Array<JournalLine>>([
    emptyLine(),
    emptyLine(),
  ])

  const partiesQuery = usePartiesList()
  const postEntry = useMutation(
    trpc.accounting.postLedgerEntry.mutationOptions(),
  )

  const parties = partiesQuery.data

  function partiesForType(type: JournalPartyType) {
    return parties.filter((party) => {
      if (type === 'supplier') {
        return party.partyType === 'supplier' || party.partyType === 'both'
      }
      if (type === 'customer') {
        return party.partyType === 'customer' || party.partyType === 'both'
      }
      return party.partyType === 'income'
    })
  }

  function resolveLedgerAccountId(line: JournalLine): string | undefined {
    const matched = parties.find((party) => party.id === line.partyId)
    if (line.partyType === 'supplier') {
      return matched?.payableAccountId ?? ledgerBySystemKey.supplier_payable
    }
    if (line.partyType === 'customer') {
      return matched?.receivableAccountId ?? ledgerBySystemKey.customer_receivable
    }
    return ledgerBySystemKey.sales ?? ledgerBySystemKey.expenses
  }

  function updateLine(key: string, patch: Partial<JournalLine>) {
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    )
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!requireWorkspace(companyId, isReady)) return

    const filled = lines.filter(
      (line) => line.partyId && (line.debit || line.credit),
    )
    if (filled.length < 2) {
      toast.error('Add at least two entries with name and debit/credit.')
      return
    }
    if (!requireBalancedJournal(filled)) return

    const resolvedLines = filled.map((line) => ({
      line,
      ledgerAccountId: resolveLedgerAccountId(line),
      partyName:
        parties.find((party) => party.id === line.partyId)?.name ?? 'Account',
    }))
    if (resolvedLines.some((entry) => !entry.ledgerAccountId)) {
      toast.error('Missing ledger account configuration for this company.')
      return
    }

    const narrationSummary = resolvedLines
      .map(
        (entry) =>
          `${entry.partyName} (${entry.line.debit ? `Dr ${entry.line.debit}` : `Cr ${entry.line.credit}`})`,
      )
      .join(', ')

    try {
      await postEntry.mutateAsync({
        companyId,
        entryDate,
        narration: narrationSummary || 'Journal entry',
        voucherType: 'journal',
        lines: resolvedLines.map((entry) => ({
          ledgerAccountId: entry.ledgerAccountId!,
          debit: entry.line.debit || '0.00',
          credit: entry.line.credit || '0.00',
        })),
      })
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: trpc.accounting.listLedgerAccounts.queryKey({ companyId }),
        }),
        queryClient.invalidateQueries({
          queryKey: trpc.dashboard.getOwnerSnapshot.pathKey(),
        }),
      ])
      toast.success('Journal entry posted')
      setLines([emptyLine(), emptyLine()])
    } catch (err) {
      toastActionError(err, 'Post failed')
    }
  }

  return (
    <WorkspacePage
      description="Adjustment entries between accounts."
      title="Journal"
    >
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Journal entry</CardTitle>
          <CardDescription>
            Minimum two lines; debits must equal credits.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
            <div className="flex max-w-xs flex-col gap-1.5">
              <Label htmlFor="journal-date">Date</Label>
              <DatePicker
                id="journal-date"
                onChange={setEntryDate}
                value={entryDate}
              />
            </div>

            <div className="hidden gap-2 text-xs font-medium text-muted-foreground sm:grid sm:grid-cols-[10rem_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_2.5rem]">
              <span>Type</span>
              <span>Name</span>
              <span>Debit</span>
              <span>Credit</span>
              <span />
            </div>

            <div className="flex flex-col gap-2">
              {lines.map((line) => {
                const options = partiesForType(line.partyType)
                return (
                  <div
                    className="grid grid-cols-1 gap-2 sm:grid-cols-[10rem_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_2.5rem]"
                    key={line.key}
                  >
                    <Select
                      onValueChange={(value) =>
                        updateLine(line.key, {
                          partyType: value as JournalPartyType,
                          partyId: '',
                        })
                      }
                      value={line.partyType}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Type" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="supplier">Supplier</SelectItem>
                          <SelectItem value="customer">Client</SelectItem>
                          <SelectItem value="income">Income</SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>

                    <Select
                      onValueChange={(value) =>
                        updateLine(line.key, { partyId: value })
                      }
                      value={line.partyId}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Select name" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {options.length === 0 ? (
                            <div className="px-2 py-1.5 text-xs text-muted-foreground">
                              No{' '}
                              {line.partyType === 'supplier'
                                ? 'suppliers'
                                : line.partyType === 'customer'
                                  ? 'clients'
                                  : 'income accounts'}{' '}
                              found
                            </div>
                          ) : (
                            options.map((party) => (
                              <SelectItem key={party.id} value={party.id}>
                                {party.name}
                              </SelectItem>
                            ))
                          )}
                        </SelectGroup>
                      </SelectContent>
                    </Select>

                    <Input
                      inputMode="decimal"
                      onChange={(event) =>
                        updateLine(line.key, {
                          debit: event.target.value,
                          credit: '',
                        })
                      }
                      placeholder="Debit"
                      value={line.debit}
                    />
                    <Input
                      inputMode="decimal"
                      onChange={(event) =>
                        updateLine(line.key, {
                          credit: event.target.value,
                          debit: '',
                        })
                      }
                      placeholder="Credit"
                      value={line.credit}
                    />
                    <Button
                      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                      onClick={() =>
                        setLines((current) =>
                          current.length <= 2
                            ? current
                            : current.filter((entry) => entry.key !== line.key),
                        )
                      }
                      size="icon"
                      type="button"
                      variant="ghost"
                    >
                      <Trash2Icon />
                    </Button>
                  </div>
                )
              })}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={() => setLines((current) => [...current, emptyLine()])}
                type="button"
              >
                <PlusIcon data-icon="inline-start" />
                Add line
              </Button>
              <Button disabled={postEntry.isPending} type="submit">
                Post journal
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </WorkspacePage>
  )
}
