import * as React from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { IdCardIcon, PencilIcon, PlusIcon } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '#/components/ui/button.tsx'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#/components/ui/card.tsx'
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
import { SearchInput } from '#/components/ui/search-input.tsx'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#/components/ui/table.tsx'
import { WorkspacePage } from '#/features/app-shell/components/workspace-page.tsx'
import { toastActionError } from '#/features/app-shell/form-error.ts'
import { useWorkspace } from '#/features/app-shell/workspace-context.tsx'
import { usePartiesList } from '#/features/masters/use-master-data.ts'
import { useTRPC } from '#/integrations/trpc/react.ts'
import { formatInr } from '#/lib/format-inr.ts'
import { failForm } from '#/lib/form-validation.ts'
import type { PartyRecord } from '#/features/parties/party-service.ts'

type EmployeeFormState = {
  employeeId: string
  password: string
  firstName: string
  fatherName: string
  surname: string
  phoneNo: string
  emailId: string
  address: string
  aadhaarId: string
  role: string
  joiningDate: string
  salary: string
}

const emptyEmployeeForm: EmployeeFormState = {
  employeeId: '',
  password: '',
  firstName: '',
  fatherName: '',
  surname: '',
  phoneNo: '',
  emailId: '',
  address: '',
  aadhaarId: '',
  role: '',
  joiningDate: new Date().toISOString().slice(0, 10),
  salary: '',
}

function parseEmployeeMeta(raw: string): {
  role: string
  password: string
  address: string
  attendance: Record<string, { status: string; note: string }>
} {
  const trimmed = raw.trim()
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>
      const attendance =
        typeof parsed.attendance === 'object' && parsed.attendance !== null
          ? (parsed.attendance as Record<string, { status: string; note: string }>)
          : {}
      return {
        role: String(parsed.role ?? '').trim(),
        password: String(parsed.password ?? '').trim(),
        address: String(parsed.address ?? '').trim(),
        attendance,
      }
    } catch {
      // Fall back to plain role text.
    }
  }
  return { role: trimmed, password: '', address: '', attendance: {} }
}

function employeeFormFromParty(party: PartyRecord): EmployeeFormState {
  const parts = party.name.trim().split(/\s+/)
  const meta = parseEmployeeMeta(party.billingAddress ?? '')
  return {
    employeeId: party.shippingAddress ?? '',
    password: meta.password,
    firstName: party.addressLine1 || parts[0] || '',
    fatherName:
      party.addressLine2 || (parts.length >= 3 ? parts.slice(1, -1).join(' ') : ''),
    surname: party.city || (parts.length >= 2 ? parts[parts.length - 1] : ''),
    phoneNo: party.contactPhone ?? '',
    emailId: party.contactEmail ?? '',
    address: meta.address,
    aadhaarId: party.pan ?? '',
    role: meta.role,
    joiningDate: party.pincode || new Date().toISOString().slice(0, 10),
    salary: party.creditLimit ?? '',
  }
}

export function EmployeesPanel() {
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const { companyId, isReady, error: workspaceError } = useWorkspace()
  const [query, setQuery] = React.useState('')
  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [editingEmployee, setEditingEmployee] =
    React.useState<PartyRecord | null>(null)
  const [form, setForm] = React.useState<EmployeeFormState>(emptyEmployeeForm)
  const [formError, setFormError] = React.useState<string | null>(null)

  const partiesQuery = usePartiesList()
  const createParty = useMutation(trpc.parties.create.mutationOptions())
  const updateParty = useMutation(trpc.parties.update.mutationOptions())
  const isSaving = createParty.isPending || updateParty.isPending

  const employees = partiesQuery.data.filter(
    (party) => party.partyType === 'employee',
  )
  const filtered = employees.filter((employee) => {
    const details = employeeFormFromParty(employee)
    const haystack =
      `${employee.name} ${details.employeeId} ${details.phoneNo} ${details.emailId} ${details.address} ${details.aadhaarId} ${details.role}`.toLowerCase()
    return haystack.includes(query.trim().toLowerCase())
  })

  function openNewDialog() {
    setEditingEmployee(null)
    setForm({
      ...emptyEmployeeForm,
      joiningDate: new Date().toISOString().slice(0, 10),
    })
    setFormError(null)
    setDialogOpen(true)
  }

  function openEditDialog(employee: PartyRecord) {
    setEditingEmployee(employee)
    setForm(employeeFormFromParty(employee))
    setFormError(null)
    setDialogOpen(true)
  }

  function updateField<TField extends keyof EmployeeFormState>(
    field: TField,
    value: EmployeeFormState[TField],
  ) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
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

    const firstName = form.firstName.trim()
    const fatherName = form.fatherName.trim()
    const surname = form.surname.trim()
    if (!firstName) {
      return failForm(setFormError, 'First name is required.')
    }
    if (!surname) {
      return failForm(setFormError, 'Surname is required.')
    }

    const salaryTrimmed = form.salary.trim()
    if (salaryTrimmed && !/^\d+(\.\d{1,2})?$/.test(salaryTrimmed)) {
      return failForm(setFormError, 'Salary must be a valid amount.')
    }

    const fullName = [firstName, fatherName, surname]
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')

    setFormError(null)
    const payload = {
      companyId,
      name: fullName,
      partyType: 'employee' as const,
      gstin: null,
      stateCode: '27',
      creditLimit: salaryTrimmed ? Number(salaryTrimmed).toFixed(2) : null,
      paymentTermsDays: 0,
      pan: form.aadhaarId.trim(),
      addressLine1: firstName,
      addressLine2: fatherName,
      city: surname,
      pincode: form.joiningDate.trim(),
      contactPhone: form.phoneNo.trim(),
      contactEmail: form.emailId.trim(),
      billingAddress: JSON.stringify({
        role: form.role.trim(),
        password: form.password.trim(),
        address: form.address.trim(),
        attendance: editingEmployee
          ? parseEmployeeMeta(editingEmployee.billingAddress ?? '').attendance
          : {},
      }),
      shippingAddress: form.employeeId.trim(),
    }

    try {
      if (editingEmployee) {
        await updateParty.mutateAsync({
          ...payload,
          id: editingEmployee.id,
        })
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
      setDialogOpen(false)
      setEditingEmployee(null)
      toast.success(
        editingEmployee ? 'Employee updated.' : 'Employee added.',
      )
    } catch (error) {
      toastActionError(error, 'Could not save employee')
    }
  }

  return (
    <WorkspacePage
      actions={
        <Button onClick={openNewDialog} type="button">
          <PlusIcon data-icon="inline-start" />
          Add new employee
        </Button>
      }
      description="Create and manage employee profiles, roles, joining dates, and salaries."
      title="Employee management"
    >
      {workspaceError ? (
        <p className="text-sm text-destructive">{workspaceError}</p>
      ) : null}

      <Card>
        <CardHeader className="gap-3">
          <div className="flex flex-col gap-1">
            <CardTitle className="flex items-center gap-2 text-base">
              <IdCardIcon className="size-4 text-muted-foreground" />
              Employee directory
            </CardTitle>
            <CardDescription>
              {filtered.length}{' '}
              {filtered.length === 1 ? 'employee' : 'employees'}
            </CardDescription>
          </div>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <SearchInput
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search name, phone, role, or Aadhaar"
              value={query}
              wrapperClassName="w-full max-w-sm"
            />
          </div>
        </CardHeader>
        <CardContent className="px-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Father name</TableHead>
                <TableHead>Phone no</TableHead>
                <TableHead>Email ID</TableHead>
                <TableHead>Address</TableHead>
                <TableHead>Aadhaar card ID</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Joining date</TableHead>
                <TableHead className="text-right">Salary</TableHead>
                <TableHead className="w-14" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {partiesQuery.isLoading ? (
                <TableRow>
                  <TableCell
                    className="py-10 text-center text-muted-foreground"
                    colSpan={11}
                  >
                    Loading…
                  </TableCell>
                </TableRow>
              ) : filtered.length === 0 ? (
                <TableRow>
                  <TableCell
                    className="py-10 text-center text-muted-foreground"
                    colSpan={11}
                  >
                    No employees yet.
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((employee) => {
                  const details = employeeFormFromParty(employee)
                  return (
                    <TableRow key={employee.id}>
                      <TableCell className="font-mono text-xs">
                        {details.employeeId || '—'}
                      </TableCell>
                      <TableCell className="font-medium">
                        {[details.firstName, details.surname]
                          .filter(Boolean)
                          .join(' ') || employee.name}
                      </TableCell>
                      <TableCell>{details.fatherName || '—'}</TableCell>
                      <TableCell className="font-mono text-xs">
                        {details.phoneNo || '—'}
                      </TableCell>
                      <TableCell className="truncate">
                        {details.emailId || '—'}
                      </TableCell>
                      <TableCell className="max-w-48 truncate">
                        {details.address || '—'}
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {details.aadhaarId || '—'}
                      </TableCell>
                      <TableCell>{details.role || '—'}</TableCell>
                      <TableCell className="font-mono text-xs">
                        {details.joiningDate || '—'}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {details.salary ? formatInr(details.salary) : '—'}
                      </TableCell>
                      <TableCell>
                        <Button
                          aria-label={`Edit ${employee.name}`}
                          className="text-muted-foreground"
                          onClick={() => openEditDialog(employee)}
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

      <Dialog onOpenChange={setDialogOpen} open={dialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editingEmployee ? 'Edit employee' : 'Add new employee'}
            </DialogTitle>
            <DialogDescription>
              Enter employee profile, contact, Aadhaar, role, and salary
              details.
            </DialogDescription>
          </DialogHeader>
          <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="emp-id">Employee ID</Label>
                <Input
                  id="emp-id"
                  onChange={(event) =>
                    updateField('employeeId', event.target.value)
                  }
                  placeholder="e.g. EMP-001"
                  value={form.employeeId}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="emp-password">Password</Label>
                <Input
                  id="emp-password"
                  onChange={(event) =>
                    updateField('password', event.target.value)
                  }
                  placeholder="Enter password"
                  type="password"
                  value={form.password}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="emp-first-name">First name</Label>
                <Input
                  id="emp-first-name"
                  onChange={(event) =>
                    updateField('firstName', event.target.value)
                  }
                  placeholder="First name"
                  required
                  value={form.firstName}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="emp-father-name">Father name</Label>
                <Input
                  id="emp-father-name"
                  onChange={(event) =>
                    updateField('fatherName', event.target.value)
                  }
                  placeholder="Father name"
                  value={form.fatherName}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="emp-surname">Surname</Label>
                <Input
                  id="emp-surname"
                  onChange={(event) =>
                    updateField('surname', event.target.value)
                  }
                  placeholder="Surname"
                  required
                  value={form.surname}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="emp-phone">Phone no</Label>
                <Input
                  id="emp-phone"
                  inputMode="tel"
                  onChange={(event) =>
                    updateField('phoneNo', event.target.value)
                  }
                  placeholder="10-digit mobile number"
                  value={form.phoneNo}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="emp-email">Email ID</Label>
                <Input
                  id="emp-email"
                  onChange={(event) =>
                    updateField('emailId', event.target.value)
                  }
                  placeholder="name@example.com"
                  type="email"
                  value={form.emailId}
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="emp-address">Address</Label>
              <Input
                id="emp-address"
                onChange={(event) => updateField('address', event.target.value)}
                placeholder="Full address"
                value={form.address}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="emp-aadhaar">Aadhaar card ID</Label>
                <Input
                  id="emp-aadhaar"
                  onChange={(event) =>
                    updateField('aadhaarId', event.target.value)
                  }
                  placeholder="12-digit Aadhaar number"
                  value={form.aadhaarId}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="emp-role">Role</Label>
                <Input
                  id="emp-role"
                  onChange={(event) => updateField('role', event.target.value)}
                  placeholder="e.g. Salesman, Accountant"
                  value={form.role}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="emp-joining-date">Joining date</Label>
                <Input
                  id="emp-joining-date"
                  onChange={(event) =>
                    updateField('joiningDate', event.target.value)
                  }
                  type="date"
                  value={form.joiningDate}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="emp-salary">Salary</Label>
                <Input
                  id="emp-salary"
                  inputMode="decimal"
                  onChange={(event) =>
                    updateField('salary', event.target.value)
                  }
                  placeholder="e.g. 25000.00"
                  value={form.salary}
                />
              </div>
            </div>

            {formError ? (
              <p className="text-sm text-destructive">{formError}</p>
            ) : null}

            <DialogFooter>
              <Button disabled={isSaving} type="submit">
                {isSaving
                  ? 'Saving…'
                  : editingEmployee
                    ? 'Save changes'
                    : 'Save employee'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </WorkspacePage>
  )
}
