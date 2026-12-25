import * as React from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { CalendarCheckIcon, CheckCheckIcon, SaveIcon } from 'lucide-react'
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
import { WorkspacePage } from '#/features/app-shell/components/workspace-page.tsx'
import { toastActionError } from '#/features/app-shell/form-error.ts'
import { useWorkspace } from '#/features/app-shell/workspace-context.tsx'
import { usePartiesList } from '#/features/masters/use-master-data.ts'
import { useTRPC } from '#/integrations/trpc/react.ts'
import { requireWorkspace } from '#/lib/form-validation.ts'
import type { PartyRecord } from '#/features/parties/party-service.ts'

type AttendanceStatus = 'present' | 'absent' | 'half_day' | 'leave'

type AttendanceEntry = {
  status: AttendanceStatus
  note: string
}

const ATTENDANCE_LABELS: Record<AttendanceStatus, string> = {
  present: 'Present',
  absent: 'Absent',
  half_day: 'Half day',
  leave: 'Leave',
}

function parseEmployeeAttendanceMeta(raw: string): {
  role: string
  password: string
  address: string
  attendance: Record<string, AttendanceEntry>
} {
  const trimmed = raw.trim()
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>
      const attendance =
        typeof parsed.attendance === 'object' && parsed.attendance !== null
          ? (parsed.attendance as Record<string, AttendanceEntry>)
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

function statusBadgeVariant(status: AttendanceStatus) {
  if (status === 'present') return 'success'
  if (status === 'absent') return 'destructive'
  if (status === 'half_day') return 'warning'
  return 'neutral'
}

export function EmployeeAttendancePanel() {
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const { companyId, isReady, error: workspaceError } = useWorkspace()
  const [date, setDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10),
  )
  const [drafts, setDrafts] = React.useState<
    Partial<Record<string, AttendanceEntry>>
  >({})

  const partiesQuery = usePartiesList()
  const updateParty = useMutation(trpc.parties.update.mutationOptions())

  const employees = React.useMemo(
    () =>
      partiesQuery.data.filter((party) => party.partyType === 'employee'),
    [partiesQuery.data],
  )

  React.useEffect(() => {
    const next: Record<string, AttendanceEntry> = {}
    for (const employee of employees) {
      const meta = parseEmployeeAttendanceMeta(employee.billingAddress ?? '')
      next[employee.id] = meta.attendance[date] ?? {
        status: 'present',
        note: '',
      }
    }
    setDrafts(next)
  }, [date, employees])

  function updateEmployeeDraft(
    employeeId: string,
    patch: Partial<AttendanceEntry>,
  ) {
    setDrafts((current) => ({
      ...current,
      [employeeId]: {
        status: current[employeeId]?.status ?? 'present',
        note: current[employeeId]?.note ?? '',
        ...patch,
      },
    }))
  }

  function markAllPresent() {
    setDrafts((current) => {
      const next: Record<string, AttendanceEntry> = {}
      for (const employee of employees) {
        next[employee.id] = {
          status: 'present',
          note: current[employee.id]?.note ?? '',
        }
      }
      return next
    })
  }

  async function handleSaveAttendance() {
    if (!requireWorkspace(companyId, isReady)) return
    if (employees.length === 0) return
    try {
      await Promise.all(
        employees.map(async (employee: PartyRecord) => {
          const meta = parseEmployeeAttendanceMeta(
            employee.billingAddress ?? '',
          )
          const entry = drafts[employee.id] ?? {
            status: 'present' as const,
            note: '',
          }
          const nextAttendance = {
            ...meta.attendance,
            [date]: {
              status: entry.status,
              note: entry.note.trim(),
            },
          }
          await updateParty.mutateAsync({
            id: employee.id,
            companyId,
            name: employee.name,
            partyType: 'employee',
            gstin: employee.gstin,
            stateCode: employee.stateCode,
            creditLimit: employee.creditLimit,
            paymentTermsDays: employee.paymentTermsDays,
            pan: employee.pan,
            addressLine1: employee.addressLine1,
            addressLine2: employee.addressLine2,
            city: employee.city,
            pincode: employee.pincode,
            contactPhone: employee.contactPhone,
            contactEmail: employee.contactEmail,
            billingAddress: JSON.stringify({
              role: meta.role,
              password: meta.password,
              address: meta.address,
              attendance: nextAttendance,
            }),
            shippingAddress: employee.shippingAddress,
          })
        }),
      )
      await queryClient.invalidateQueries({
        queryKey: trpc.parties.list.queryKey({ companyId }),
      })
      toast.success(`Attendance saved for ${date}.`)
    } catch (error) {
      toastActionError(error, 'Could not save attendance')
    }
  }

  const counts = React.useMemo(() => {
    const summary = { present: 0, absent: 0, half_day: 0, leave: 0 }
    for (const employee of employees) {
      const status = drafts[employee.id]?.status ?? 'present'
      summary[status] += 1
    }
    return summary
  }, [drafts, employees])

  return (
    <WorkspacePage
      actions={
        <>
          <Button
            disabled={employees.length === 0 || updateParty.isPending}
            onClick={markAllPresent}
            type="button"
            variant="outline"
          >
            <CheckCheckIcon data-icon="inline-start" />
            Mark all present
          </Button>
          <Button
            disabled={employees.length === 0 || updateParty.isPending}
            onClick={() => void handleSaveAttendance()}
            type="button"
          >
            <SaveIcon data-icon="inline-start" />
            {updateParty.isPending ? 'Saving…' : 'Save attendance'}
          </Button>
        </>
      }
      description="Mark daily attendance for registered employees."
      title="Employee attendance"
    >
      {workspaceError ? (
        <p className="text-sm text-destructive">{workspaceError}</p>
      ) : null}

      <Card>
        <CardHeader className="gap-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-1">
              <CardTitle className="flex items-center gap-2 text-base">
                <CalendarCheckIcon className="size-4 text-muted-foreground" />
                Daily attendance
              </CardTitle>
              <CardDescription>
                {employees.length}{' '}
                {employees.length === 1 ? 'employee' : 'employees'} · Present{' '}
                {counts.present} · Absent {counts.absent} · Half day{' '}
                {counts.half_day} · Leave {counts.leave}
              </CardDescription>
            </div>
            <div className="flex shrink-0 items-center gap-2 sm:mr-2">
              <Label className="text-xs text-muted-foreground" htmlFor="att-date">
                Date
              </Label>
              <DatePicker
                className="w-40"
                id="att-date"
                onChange={setDate}
                required
                value={date}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="px-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>Employee name</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Notes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {partiesQuery.isLoading ? (
                <TableRow>
                  <TableCell
                    className="py-10 text-center text-muted-foreground"
                    colSpan={5}
                  >
                    Loading…
                  </TableCell>
                </TableRow>
              ) : employees.length === 0 ? (
                <TableRow>
                  <TableCell
                    className="py-10 text-center text-muted-foreground"
                    colSpan={5}
                  >
                    No registered employees yet.{' '}
                    <Link
                      className="underline underline-offset-4"
                      to="/app/masters/employees"
                    >
                      Add employees
                    </Link>
                    .
                  </TableCell>
                </TableRow>
              ) : (
                employees.map((employee) => {
                  const meta = parseEmployeeAttendanceMeta(
                    employee.billingAddress ?? '',
                  )
                  const entry = drafts[employee.id] ?? {
                    status: 'present' as const,
                    note: '',
                  }
                  return (
                    <TableRow key={employee.id}>
                      <TableCell className="font-mono text-xs">
                        {employee.shippingAddress || '—'}
                      </TableCell>
                      <TableCell className="font-medium">
                        {employee.name}
                      </TableCell>
                      <TableCell>{meta.role || '—'}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Select
                            onValueChange={(value) =>
                              updateEmployeeDraft(employee.id, {
                                status: value as AttendanceStatus,
                              })
                            }
                            value={entry.status}
                          >
                            <SelectTrigger className="w-36">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectGroup>
                                <SelectItem value="present">Present</SelectItem>
                                <SelectItem value="absent">Absent</SelectItem>
                                <SelectItem value="half_day">
                                  Half day
                                </SelectItem>
                                <SelectItem value="leave">Leave</SelectItem>
                              </SelectGroup>
                            </SelectContent>
                          </Select>
                          <Badge variant={statusBadgeVariant(entry.status)}>
                            {ATTENDANCE_LABELS[entry.status]}
                          </Badge>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Input
                          onChange={(event) =>
                            updateEmployeeDraft(employee.id, {
                              note: event.target.value,
                            })
                          }
                          placeholder="Optional note"
                          value={entry.note}
                        />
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
