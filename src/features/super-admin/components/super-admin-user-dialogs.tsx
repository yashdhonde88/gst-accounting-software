import * as React from 'react'
import { useMutation } from '@tanstack/react-query'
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
import { Button } from '#/components/ui/button.tsx'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog.tsx'
import { Input } from '#/components/ui/input.tsx'
import { Label } from '#/components/ui/label.tsx'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#/components/ui/select.tsx'
import { Switch } from '#/components/ui/switch.tsx'
import { getFormErrorMessage } from '#/features/app-shell/form-error.ts'
import {
  SUBSCRIPTION_BILLING_CYCLES,
  SUBSCRIPTION_CYCLE_LABELS,
  SUBSCRIPTION_PLAN_IDS,
  SUBSCRIPTION_PLAN_LABELS,
  SUBSCRIPTION_STATUSES,
  SUBSCRIPTION_STATUS_LABELS,
  computeSubscriptionExpiry,
  getDefaultPlanAmountInr,
  normalizeBillingCycle,
  normalizeSubscriptionPlan,
  normalizeSubscriptionStatus,
} from '#/features/subscriptions/subscription-plan.ts'
import { useTRPC } from '#/integrations/trpc/react.ts'
import { failForm } from '#/lib/form-validation.ts'

import type {
  StoredUserSubscription,
  SubscriptionBillingCycle,
  SubscriptionPlanId,
  SubscriptionStatus,
} from '#/features/subscriptions/subscription-plan.ts'
import type { SuperAdminUserView } from '#/features/super-admin/super-admin-service.ts'

export type ManageSubscriptionTarget = {
  userId: string
  userName: string
  userEmail: string
  subscription: StoredUserSubscription
}

function toDateInputValue(value: Date | string | null | undefined): string {
  if (!value) return ''
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toISOString().slice(0, 10)
}

function parseDateInputValue(value: string): Date | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const parsed = new Date(`${trimmed}T00:00:00.000Z`)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

const NO_PLAN_VALUE = 'none'

function SubscriptionPlanField({
  id,
  value,
  onChange,
}: {
  id: string
  value: SubscriptionPlanId | null
  onChange: (next: SubscriptionPlanId | null) => void
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>Subscription plan</Label>
      <Select
        onValueChange={(next) =>
          onChange(next === NO_PLAN_VALUE ? null : normalizeSubscriptionPlan(next))
        }
        value={value ?? NO_PLAN_VALUE}
      >
        <SelectTrigger className="w-full" id={id}>
          <SelectValue placeholder="Select a subscription plan" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NO_PLAN_VALUE}>
            Free (Default after signup)
          </SelectItem>
          {SUBSCRIPTION_PLAN_IDS.map((planId) => (
            <SelectItem key={planId} value={planId}>
              {SUBSCRIPTION_PLAN_LABELS[planId]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <span className="text-[11px] text-muted-foreground">
        Signed-up users get free GST tools automatically; assign a paid tier as
        needed.
      </span>
    </div>
  )
}

function FormAlert({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p
      className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
      role="alert"
    >
      {message}
    </p>
  )
}

function requireDialogField(
  value: string,
  label: string,
  setFormError: (message: string | null) => void,
) {
  const trimmed = value.trim()
  if (!trimmed) {
    failForm(setFormError, `${label} is required.`)
    return null
  }
  return trimmed
}

export function CreateUserDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated: () => void
}) {
  const trpc = useTRPC()
  const [name, setName] = React.useState('')
  const [email, setEmail] = React.useState('')
  const [password, setPassword] = React.useState('')
  const [emailVerified, setEmailVerified] = React.useState(true)
  const [subscriptionPlan, setSubscriptionPlan] =
    React.useState<SubscriptionPlanId | null>(null)
  const [formError, setFormError] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (!open) {
      setName('')
      setEmail('')
      setPassword('')
      setEmailVerified(true)
      setSubscriptionPlan(null)
      setFormError(null)
    }
  }, [open])

  const createMutation = useMutation({
    ...trpc.superAdmin.createUser.mutationOptions(),
    onSuccess: (created) => {
      toast.success(`Created account for ${created.email}.`)
      onOpenChange(false)
      onCreated()
    },
    onError: (error) => {
      setFormError(getFormErrorMessage(error, 'Unable to create user account.'))
    },
  })

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    const validName = requireDialogField(name, 'Name', setFormError)
    const validEmail = requireDialogField(email, 'Email', setFormError)
    if (!validName || !validEmail) return
    if (password.length < 8) {
      failForm(setFormError, 'Password must be at least 8 characters.')
      return
    }
    createMutation.mutate({
      name: validName,
      email: validEmail,
      password,
      emailVerified,
      subscriptionPlan,
    })
  }

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Create user account</DialogTitle>
          <DialogDescription>
            Create a password-enabled BRH Books user account immediately.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => handleSubmit(event)}
        >
          <FormAlert message={formError} />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="create-user-name">Full name</Label>
            <Input
              id="create-user-name"
              onChange={(event) => setName(event.target.value)}
              placeholder="Aarav Mehta"
              required
              value={name}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="create-user-email">Email</Label>
            <Input
              id="create-user-email"
              onChange={(event) => setEmail(event.target.value)}
              placeholder="user@company.in"
              required
              type="email"
              value={email}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="create-user-password">Temporary password</Label>
            <Input
              id="create-user-password"
              minLength={8}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="At least 8 characters"
              required
              type="password"
              value={password}
            />
          </div>
          <div className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2">
            <div className="flex flex-col gap-0.5">
              <Label className="font-medium" htmlFor="create-user-verified">
                Mark email as verified
              </Label>
              <span className="text-[11px] text-muted-foreground">
                Allow immediate email and password sign-in
              </span>
            </div>
            <Switch
              checked={emailVerified}
              id="create-user-verified"
              onCheckedChange={setEmailVerified}
            />
          </div>
          <SubscriptionPlanField
            id="create-user-plan"
            onChange={setSubscriptionPlan}
            value={subscriptionPlan}
          />
          <DialogFooter>
            <Button
              onClick={() => onOpenChange(false)}
              type="button"
              variant="outline"
            >
              Cancel
            </Button>
            <Button disabled={createMutation.isPending} type="submit">
              {createMutation.isPending ? 'Creating...' : 'Create user'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function EditUserDialog({
  user,
  onOpenChange,
  onUpdated,
}: {
  user: SuperAdminUserView | null
  onOpenChange: (open: boolean) => void
  onUpdated: () => void
}) {
  const trpc = useTRPC()
  const [name, setName] = React.useState('')
  const [email, setEmail] = React.useState('')
  const [emailVerified, setEmailVerified] = React.useState(false)
  const [subscriptionPlan, setSubscriptionPlan] =
    React.useState<SubscriptionPlanId | null>(null)
  const [formError, setFormError] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (user) {
      setName(user.name)
      setEmail(user.email)
      setEmailVerified(user.emailVerified)
      setSubscriptionPlan(user.subscriptionPlan)
      setFormError(null)
    }
  }, [user])

  const updateMutation = useMutation({
    ...trpc.superAdmin.updateUser.mutationOptions(),
    onSuccess: (updated) => {
      toast.success(`Updated account for ${updated.email}.`)
      onOpenChange(false)
      onUpdated()
    },
    onError: (error) => {
      setFormError(getFormErrorMessage(error, 'Unable to update user account.'))
    },
  })

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!user) return
    setFormError(null)
    const validName = requireDialogField(name, 'Name', setFormError)
    const validEmail = requireDialogField(email, 'Email', setFormError)
    if (!validName || !validEmail) return
    updateMutation.mutate({
      userId: user.id,
      name: validName,
      email: validEmail,
      emailVerified,
      subscriptionPlan,
    })
  }

  return (
    <Dialog onOpenChange={onOpenChange} open={Boolean(user)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit user account</DialogTitle>
          <DialogDescription>
            Update profile name, login email, or verification status.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => handleSubmit(event)}
        >
          <FormAlert message={formError} />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-user-name">Full name</Label>
            <Input
              id="edit-user-name"
              onChange={(event) => setName(event.target.value)}
              required
              value={name}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-user-email">Email</Label>
            <Input
              id="edit-user-email"
              onChange={(event) => setEmail(event.target.value)}
              required
              type="email"
              value={email}
            />
          </div>
          <div className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2">
            <div className="flex flex-col gap-0.5">
              <Label className="font-medium" htmlFor="edit-user-verified">
                Email verified
              </Label>
              <span className="text-[11px] text-muted-foreground">
                Controls whether the user email shows as verified
              </span>
            </div>
            <Switch
              checked={emailVerified}
              id="edit-user-verified"
              onCheckedChange={setEmailVerified}
            />
          </div>
          <SubscriptionPlanField
            id="edit-user-plan"
            onChange={setSubscriptionPlan}
            value={subscriptionPlan}
          />
          <DialogFooter>
            <Button
              onClick={() => onOpenChange(false)}
              type="button"
              variant="outline"
            >
              Cancel
            </Button>
            <Button disabled={updateMutation.isPending} type="submit">
              {updateMutation.isPending ? 'Saving...' : 'Save changes'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function ResetPasswordDialog({
  user,
  onOpenChange,
  onReset,
}: {
  user: SuperAdminUserView | null
  onOpenChange: (open: boolean) => void
  onReset: () => void
}) {
  const trpc = useTRPC()
  const [newPassword, setNewPassword] = React.useState('')
  const [confirmPassword, setConfirmPassword] = React.useState('')
  const [formError, setFormError] = React.useState<string | null>(null)

  React.useEffect(() => {
    setNewPassword('')
    setConfirmPassword('')
    setFormError(null)
  }, [user])

  const resetMutation = useMutation({
    ...trpc.superAdmin.resetPassword.mutationOptions(),
    onSuccess: () => {
      if (user) {
        toast.success(`Password updated for ${user.email}.`)
      }
      onOpenChange(false)
      onReset()
    },
    onError: (error) => {
      setFormError(getFormErrorMessage(error, 'Unable to reset password.'))
    },
  })

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!user) return
    setFormError(null)
    if (newPassword.length < 8) {
      failForm(setFormError, 'New password must be at least 8 characters.')
      return
    }
    if (newPassword !== confirmPassword) {
      failForm(setFormError, 'Passwords do not match.')
      return
    }
    resetMutation.mutate({
      userId: user.id,
      newPassword,
    })
  }

  return (
    <Dialog onOpenChange={onOpenChange} open={Boolean(user)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Reset password</DialogTitle>
          <DialogDescription>
            {user
              ? `Set a new email-login password for ${user.name} (${user.email}).`
              : 'Set a new password.'}
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => handleSubmit(event)}
        >
          <FormAlert message={formError} />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="reset-user-password">New password</Label>
            <Input
              id="reset-user-password"
              minLength={8}
              onChange={(event) => setNewPassword(event.target.value)}
              placeholder="At least 8 characters"
              required
              type="password"
              value={newPassword}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="reset-user-password-confirm">Confirm password</Label>
            <Input
              id="reset-user-password-confirm"
              minLength={8}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="Re-enter password"
              required
              type="password"
              value={confirmPassword}
            />
          </div>
          <DialogFooter>
            <Button
              onClick={() => onOpenChange(false)}
              type="button"
              variant="outline"
            >
              Cancel
            </Button>
            <Button disabled={resetMutation.isPending} type="submit">
              {resetMutation.isPending ? 'Updating...' : 'Update password'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function DeleteUserDialog({
  user,
  onOpenChange,
  onDeleted,
}: {
  user: SuperAdminUserView | null
  onOpenChange: (open: boolean) => void
  onDeleted: () => void
}) {
  const trpc = useTRPC()
  const deleteMutation = useMutation({
    ...trpc.superAdmin.deleteUser.mutationOptions(),
    onSuccess: () => {
      if (user) {
        toast.success(`Deleted user ${user.email}.`)
      }
      onOpenChange(false)
      onDeleted()
    },
    onError: (error) => {
      toast.error(getFormErrorMessage(error, 'Unable to delete user account.'))
    },
  })

  return (
    <AlertDialog onOpenChange={onOpenChange} open={Boolean(user)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete user account?</AlertDialogTitle>
          <AlertDialogDescription>
            {user
              ? `This permanently deletes ${user.name} (${user.email}), revokes ${user.activeSessionCount} active session(s), and removes their ${user.companies.length} company membership(s).`
              : 'This permanently deletes the user account and active sessions.'}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={!user || deleteMutation.isPending}
            onClick={(event) => {
              event.preventDefault()
              if (!user) return
              deleteMutation.mutate({ userId: user.id })
            }}
            variant="destructive"
          >
            {deleteMutation.isPending ? 'Deleting...' : 'Delete user'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export function ManageSubscriptionDialog({
  target,
  onOpenChange,
  onSaved,
}: {
  target: ManageSubscriptionTarget | null
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}) {
  const trpc = useTRPC()
  const [plan, setPlan] = React.useState<SubscriptionPlanId | null>(null)
  const [cycle, setCycle] = React.useState<SubscriptionBillingCycle>('yearly')
  const [status, setStatus] = React.useState<SubscriptionStatus>('active')
  const [amountText, setAmountText] = React.useState('')
  const [purchasedDate, setPurchasedDate] = React.useState('')
  const [expiresDate, setExpiresDate] = React.useState('')
  const [paymentReference, setPaymentReference] = React.useState('')
  const [notes, setNotes] = React.useState('')
  const [formError, setFormError] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (!target) return
    const sub = target.subscription
    const nextPlan = sub.plan
    const nextCycle = sub.billingCycle ?? 'yearly'
    setPlan(nextPlan)
    setCycle(nextCycle)
    setStatus(sub.status ?? 'active')
    setAmountText(
      sub.amountInr !== null
        ? String(sub.amountInr)
        : nextPlan
          ? String(getDefaultPlanAmountInr(nextPlan, nextCycle))
          : '',
    )
    setPurchasedDate(
      toDateInputValue(sub.purchasedAt) || toDateInputValue(new Date()),
    )
    setExpiresDate(toDateInputValue(sub.expiresAt))
    setPaymentReference(sub.paymentReference ?? '')
    setNotes(sub.notes ?? '')
    setFormError(null)
  }, [target])

  function applyPlanDefaults(
    nextPlan: SubscriptionPlanId | null,
    nextCycle: SubscriptionBillingCycle,
  ) {
    if (!nextPlan) {
      setAmountText('')
      setExpiresDate('')
      return
    }
    setAmountText(String(getDefaultPlanAmountInr(nextPlan, nextCycle)))
    const basePurchase = parseDateInputValue(purchasedDate) ?? new Date()
    if (!purchasedDate) {
      setPurchasedDate(toDateInputValue(basePurchase))
    }
    setExpiresDate(
      nextPlan === 'free'
        ? ''
        : toDateInputValue(computeSubscriptionExpiry(basePurchase, nextCycle)),
    )
  }

  const updateSubMutation = useMutation({
    ...trpc.superAdmin.updateSubscription.mutationOptions(),
    onSuccess: (saved) => {
      if (target) {
        const label = saved.plan
          ? `${SUBSCRIPTION_PLAN_LABELS[saved.plan]} (${saved.status ?? 'active'})`
          : 'Free (Default)'
        toast.success(`Updated subscription for ${target.userEmail}: ${label}.`)
      }
      onOpenChange(false)
      onSaved()
    },
    onError: (error) => {
      setFormError(
        getFormErrorMessage(error, 'Unable to update subscription details.'),
      )
    },
  })

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!target) return
    setFormError(null)

    if (!plan) {
      updateSubMutation.mutate({
        userId: target.userId,
        plan: null,
      })
      return
    }

    const parsedAmount = amountText.trim()
      ? Number(amountText.trim())
      : getDefaultPlanAmountInr(plan, cycle)
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
      failForm(setFormError, 'Enter a valid INR amount (0 or higher).')
      return
    }

    updateSubMutation.mutate({
      userId: target.userId,
      plan,
      billingCycle: cycle,
      status,
      amountInr: Math.round(parsedAmount),
      purchasedAt: parseDateInputValue(purchasedDate),
      expiresAt: parseDateInputValue(expiresDate),
      paymentReference: paymentReference.trim() || null,
      notes: notes.trim() || null,
    })
  }

  return (
    <Dialog onOpenChange={onOpenChange} open={Boolean(target)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Manage subscription &amp; purchase info</DialogTitle>
          <DialogDescription>
            {target
              ? `${target.userName} (${target.userEmail})`
              : 'Record or update plan purchase details.'}
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => handleSubmit(event)}
        >
          <FormAlert message={formError} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sub-plan-select">Plan tier</Label>
              <Select
                onValueChange={(next) => {
                  const nextPlan =
                    next === NO_PLAN_VALUE ? null : normalizeSubscriptionPlan(next)
                  setPlan(nextPlan)
                  applyPlanDefaults(nextPlan, cycle)
                }}
                value={plan ?? NO_PLAN_VALUE}
              >
                <SelectTrigger className="w-full" id="sub-plan-select">
                  <SelectValue placeholder="Select plan" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_PLAN_VALUE}>
                    Free (Default — clear paid plan)
                  </SelectItem>
                  {SUBSCRIPTION_PLAN_IDS.map((planId) => (
                    <SelectItem key={planId} value={planId}>
                      {SUBSCRIPTION_PLAN_LABELS[planId]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sub-cycle-select">Billing cycle</Label>
              <Select
                disabled={!plan}
                onValueChange={(next) => {
                  const nextCycle = normalizeBillingCycle(next) ?? 'yearly'
                  setCycle(nextCycle)
                  applyPlanDefaults(plan, nextCycle)
                }}
                value={cycle}
              >
                <SelectTrigger className="w-full" id="sub-cycle-select">
                  <SelectValue placeholder="Select cycle" />
                </SelectTrigger>
                <SelectContent>
                  {SUBSCRIPTION_BILLING_CYCLES.map((cycleId) => (
                    <SelectItem key={cycleId} value={cycleId}>
                      {SUBSCRIPTION_CYCLE_LABELS[cycleId]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {plan ? (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="sub-status-select">Status</Label>
                  <Select
                    onValueChange={(next) =>
                      setStatus(normalizeSubscriptionStatus(next) ?? 'active')
                    }
                    value={status}
                  >
                    <SelectTrigger className="w-full" id="sub-status-select">
                      <SelectValue placeholder="Select status" />
                    </SelectTrigger>
                    <SelectContent>
                      {SUBSCRIPTION_STATUSES.map((statusId) => (
                        <SelectItem key={statusId} value={statusId}>
                          {SUBSCRIPTION_STATUS_LABELS[statusId]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="sub-amount-inr">Amount paid (INR)</Label>
                  <Input
                    id="sub-amount-inr"
                    min={0}
                    onChange={(event) => setAmountText(event.target.value)}
                    placeholder="0"
                    type="number"
                    value={amountText}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="sub-purchased-date">Purchase date</Label>
                  <Input
                    id="sub-purchased-date"
                    onChange={(event) => setPurchasedDate(event.target.value)}
                    type="date"
                    value={purchasedDate}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="sub-expires-date">Renewal / expiry date</Label>
                  <Input
                    id="sub-expires-date"
                    onChange={(event) => setExpiresDate(event.target.value)}
                    type="date"
                    value={expiresDate}
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="sub-payment-ref">
                  Payment / transaction reference
                </Label>
                <Input
                  id="sub-payment-ref"
                  onChange={(event) => setPaymentReference(event.target.value)}
                  placeholder="UTR, Razorpay ID, or invoice number"
                  value={paymentReference}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="sub-notes">Billing notes / GSTIN</Label>
                <Input
                  id="sub-notes"
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Optional customer GSTIN, discount, or activation note"
                  value={notes}
                />
              </div>
            </>
          ) : (
            <p className="rounded-md border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
              Saving with the default Free option clears any recorded paid plan
              and billing dates for this user.
            </p>
          )}

          <DialogFooter>
            <Button
              onClick={() => onOpenChange(false)}
              type="button"
              variant="outline"
            >
              Cancel
            </Button>
            <Button disabled={updateSubMutation.isPending} type="submit">
              {updateSubMutation.isPending
                ? 'Saving...'
                : 'Save subscription'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
