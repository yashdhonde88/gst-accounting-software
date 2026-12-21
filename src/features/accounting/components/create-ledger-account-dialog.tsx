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
  LEDGER_ACCOUNT_PRESETS,
  nextLedgerCodeForPreset,
} from '#/features/accounting/chart-of-accounts.ts'
import type {
  LedgerAccountPreset,
  LedgerAccountRecord,
} from '#/features/accounting/chart-of-accounts.ts'
import { toastActionError } from '#/features/app-shell/form-error.ts'
import { useWorkspace } from '#/features/app-shell/workspace-context.tsx'
import { useTRPC } from '#/integrations/trpc/react.ts'

const PRESET_ORDER: Array<LedgerAccountPreset> = [
  'bank',
  'loan',
  'main',
  'expense',
  'income',
]

export function CreateLedgerAccountDialog({
  accounts,
  defaultPreset = 'bank',
  trigger,
  onCreated,
}: {
  accounts: ReadonlyArray<LedgerAccountRecord>
  defaultPreset?: LedgerAccountPreset
  trigger: React.ReactNode
  onCreated?: (account: LedgerAccountRecord) => void
}) {
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const { companyId } = useWorkspace()
  const [open, setOpen] = React.useState(false)
  const [preset, setPreset] = React.useState<LedgerAccountPreset>(defaultPreset)
  const [name, setName] = React.useState('')
  const [code, setCode] = React.useState('')

  const createAccount = useMutation(
    trpc.accounting.createLedgerAccount.mutationOptions(),
  )

  React.useEffect(() => {
    if (!open) return
    setPreset(defaultPreset)
    setName('')
    setCode(nextLedgerCodeForPreset(accounts, defaultPreset))
  }, [open, defaultPreset, accounts])

  function handlePresetChange(next: LedgerAccountPreset) {
    setPreset(next)
    setCode(nextLedgerCodeForPreset(accounts, next))
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!companyId) {
      toast.error('Workspace is still loading. Try again in a moment.')
      return
    }
    const trimmedName = name.trim()
    const trimmedCode = code.trim()
    if (!trimmedName || !trimmedCode) {
      toast.error('Enter both an account name and code.')
      return
    }
    try {
      const created = await createAccount.mutateAsync({
        companyId,
        code: trimmedCode,
        name: trimmedName,
        accountType: LEDGER_ACCOUNT_PRESETS[preset].accountType,
      })
      await queryClient.invalidateQueries({
        queryKey: trpc.accounting.listLedgerAccounts.queryKey({ companyId }),
      })
      toast.success(`Added account "${created.name}".`)
      setOpen(false)
      onCreated?.(created)
    } catch (error) {
      toastActionError(error, 'Failed to create account')
    }
  }

  const presetMeta = LEDGER_ACCOUNT_PRESETS[preset]

  return (
    <Dialog onOpenChange={setOpen} open={open}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New account</DialogTitle>
          <DialogDescription>{presetMeta.description}</DialogDescription>
        </DialogHeader>

        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ledger-account-preset">Account group</Label>
            <Select
              onValueChange={(value) =>
                handlePresetChange(value as LedgerAccountPreset)
              }
              value={preset}
            >
              <SelectTrigger id="ledger-account-preset">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {PRESET_ORDER.map((key) => (
                    <SelectItem key={key} value={key}>
                      {LEDGER_ACCOUNT_PRESETS[key].label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ledger-account-name">Account name</Label>
            <Input
              autoFocus
              id="ledger-account-name"
              maxLength={120}
              onChange={(event) => setName(event.target.value)}
              placeholder={presetMeta.placeholder}
              required
              value={name}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ledger-account-code">Account code</Label>
            <Input
              id="ledger-account-code"
              maxLength={32}
              onChange={(event) => setCode(event.target.value)}
              required
              value={code}
            />
          </div>

          <DialogFooter>
            <Button
              disabled={createAccount.isPending}
              onClick={() => setOpen(false)}
              type="button"
              variant="outline"
            >
              Cancel
            </Button>
            <Button disabled={createAccount.isPending} type="submit">
              {createAccount.isPending ? 'Saving…' : 'Create account'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
