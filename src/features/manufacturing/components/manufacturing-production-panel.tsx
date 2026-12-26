import * as React from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { PackageCheckIcon, PlusIcon } from 'lucide-react'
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
import { parseProcessData } from '#/features/manufacturing/components/manufacturing-process-panel.tsx'
import { useTRPC } from '#/integrations/trpc/react.ts'
import { formatInr } from '#/lib/format-inr.ts'
import { failForm } from '#/lib/form-validation.ts'
import type { PartyRecord } from '#/features/parties/party-service.ts'

type ProductionEntryData = {
  productionDate: string
  processId: string
  processName: string
  finishedItemName: string
  batchNo: string
  producedQty: string
  labourEmployeeId: string
  labourEmployeeName: string
  materialCost: string
  labourCharge: string
  totalCost: string
  notes: string
}

function parseProductionData(party: PartyRecord): ProductionEntryData {
  try {
    const parsed = JSON.parse(party.billingAddress ?? '') as Record<
      string,
      unknown
    >
    return {
      productionDate: String(parsed.productionDate ?? party.pincode ?? ''),
      processId: String(parsed.processId ?? ''),
      processName: String(parsed.processName ?? party.name),
      finishedItemName: String(parsed.finishedItemName ?? ''),
      batchNo: String(parsed.batchNo ?? ''),
      producedQty: String(parsed.producedQty ?? '1'),
      labourEmployeeId: String(parsed.labourEmployeeId ?? ''),
      labourEmployeeName: String(parsed.labourEmployeeName ?? ''),
      materialCost: String(parsed.materialCost ?? '0.00'),
      labourCharge: String(parsed.labourCharge ?? '0.00'),
      totalCost: String(parsed.totalCost ?? party.creditLimit ?? '0.00'),
      notes: String(parsed.notes ?? ''),
    }
  } catch {
    return {
      productionDate: party.pincode || '',
      processId: '',
      processName: party.name,
      finishedItemName: '',
      batchNo: '',
      producedQty: '1',
      labourEmployeeId: '',
      labourEmployeeName: '',
      materialCost: '0.00',
      labourCharge: '0.00',
      totalCost: party.creditLimit ?? '0.00',
      notes: '',
    }
  }
}

export function ManufacturingProductionPanel() {
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const { companyId, isReady, error: workspaceError } = useWorkspace()

  const partiesQuery = usePartiesList()
  const createParty = useMutation(trpc.parties.create.mutationOptions())

  const processes = partiesQuery.data.filter(
    (party) => party.partyType === 'mfg_process',
  )
  const productions = partiesQuery.data.filter(
    (party) => party.partyType === 'mfg_production',
  )
  const employees = partiesQuery.data.filter(
    (party) => party.partyType === 'employee',
  )

  const [productionDate, setProductionDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10),
  )
  const [processId, setProcessId] = React.useState('')
  const [producedQty, setProducedQty] = React.useState('1')
  const [labourEmployeeId, setLabourEmployeeId] = React.useState('')
  const [batchNo, setBatchNo] = React.useState('')
  const [notes, setNotes] = React.useState('')
  const [formError, setFormError] = React.useState<string | null>(null)

  const selectedProcessParty = processes.find((p) => p.id === processId)
  const selectedProcess = selectedProcessParty
    ? parseProcessData(selectedProcessParty)
    : null

  const baseQty = Number(selectedProcess?.finishedQty || 1)
  const targetQty = Number(producedQty || 0)
  const scale =
    Number.isFinite(baseQty) && baseQty > 0 && Number.isFinite(targetQty)
      ? targetQty / baseQty
      : 1
  const scaledMaterial = selectedProcess
    ? Number(selectedProcess.materialCost || 0) * scale
    : 0
  const scaledLabour = selectedProcess
    ? Number(selectedProcess.labourCharge || 0) * scale
    : 0
  const scaledTotal = scaledMaterial + scaledLabour

  async function handleRecord(event: React.FormEvent<HTMLFormElement>) {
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
    if (!selectedProcess) {
      return failForm(setFormError, 'Select a manufacturing process.')
    }
    if (!Number.isFinite(targetQty) || targetQty <= 0) {
      return failForm(setFormError, 'Produced qty must be greater than 0.')
    }

    const selectedEmployee = employees.find(
      (emp) => emp.id === labourEmployeeId,
    )
    const entry: ProductionEntryData = {
      productionDate,
      processId,
      processName: selectedProcess.processName,
      finishedItemName: selectedProcess.finishedItemName || 'Finished good',
      batchNo: batchNo.trim(),
      producedQty: String(targetQty),
      labourEmployeeId: selectedEmployee?.id ?? '',
      labourEmployeeName: selectedEmployee?.name ?? '',
      materialCost: scaledMaterial.toFixed(2),
      labourCharge: scaledLabour.toFixed(2),
      totalCost: scaledTotal.toFixed(2),
      notes: notes.trim(),
    }

    setFormError(null)
    try {
      await createParty.mutateAsync({
        companyId,
        name: `${entry.processName} (${entry.productionDate} · ${crypto.randomUUID().slice(0, 6)})`,
        partyType: 'mfg_production',
        gstin: null,
        stateCode: '27',
        creditLimit: entry.totalCost,
        paymentTermsDays: 0,
        pan: '',
        addressLine1: entry.processName,
        addressLine2: entry.finishedItemName,
        city: entry.batchNo,
        pincode: entry.productionDate,
        contactPhone: '',
        contactEmail: '',
        billingAddress: JSON.stringify(entry),
        shippingAddress: '',
        receivableAccountId: null,
        payableAccountId: null,
      })
      await queryClient.invalidateQueries({
        queryKey: trpc.parties.list.queryKey({ companyId }),
      })
      setLabourEmployeeId('')
      setBatchNo('')
      setNotes('')
      toast.success('Production recorded.')
    } catch (error) {
      toastActionError(error, 'Could not record production')
    }
  }

  return (
    <WorkspacePage
      description="Record finished goods production batches from your manufacturing processes."
      title="Manufacturing — Production"
    >
      {workspaceError ? (
        <p className="text-sm text-destructive">{workspaceError}</p>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <PackageCheckIcon className="size-4 text-muted-foreground" />
            Record production
          </CardTitle>
          <CardDescription>
            {processes.length === 0 ? (
              <>
                No processes yet.{' '}
                <Link
                  className="underline underline-offset-4"
                  to="/app/manufacturing/process"
                >
                  Create a process formula first
                </Link>
                .
              </>
            ) : (
              'Select a process to calculate material issue, labour, and total production cost.'
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="flex flex-col gap-4" onSubmit={handleRecord}>
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="prod-date">Date</Label>
                <DatePicker
                  id="prod-date"
                  onChange={setProductionDate}
                  required
                  value={productionDate}
                />
              </div>
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label htmlFor="prod-process">Process</Label>
                <Select onValueChange={setProcessId} value={processId}>
                  <SelectTrigger className="w-full" id="prod-process">
                    <SelectValue placeholder="Select process" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {processes.map((proc) => {
                        const data = parseProcessData(proc)
                        return (
                          <SelectItem key={proc.id} value={proc.id}>
                            {data.processName}
                            {data.finishedItemName
                              ? ` (${data.finishedItemName})`
                              : ''}
                          </SelectItem>
                        )
                      })}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="prod-qty">Produced qty</Label>
                <Input
                  id="prod-qty"
                  inputMode="decimal"
                  onChange={(event) => setProducedQty(event.target.value)}
                  value={producedQty}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="prod-labour-employee">Labour</Label>
                <Select
                  onValueChange={setLabourEmployeeId}
                  value={labourEmployeeId}
                >
                  <SelectTrigger className="w-full" id="prod-labour-employee">
                    <SelectValue placeholder="Select employee" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {employees.length === 0 ? (
                        <div className="px-2 py-1.5 text-xs text-muted-foreground">
                          No employees found
                        </div>
                      ) : (
                        employees.map((employee) => (
                          <SelectItem key={employee.id} value={employee.id}>
                            {employee.name}
                          </SelectItem>
                        ))
                      )}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="prod-batch">Batch no</Label>
                <Input
                  id="prod-batch"
                  onChange={(event) => setBatchNo(event.target.value)}
                  placeholder="Optional"
                  value={batchNo}
                />
              </div>
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label htmlFor="prod-notes">Notes</Label>
                <Input
                  id="prod-notes"
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Optional"
                  value={notes}
                />
              </div>
            </div>

            {selectedProcess ? (
              <div className="grid gap-3 rounded-md border border-border bg-muted/30 p-3 text-xs sm:grid-cols-4">
                <div>
                  <span className="text-muted-foreground">Finished good</span>
                  <p className="font-medium">
                    {selectedProcess.finishedItemName || '—'}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Item issue</span>
                  <p className="font-mono font-medium">
                    {formatInr(scaledMaterial)}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Labour charge</span>
                  <p className="font-mono font-medium">
                    {formatInr(scaledLabour)}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Total cost</span>
                  <p className="font-mono font-semibold">
                    {formatInr(scaledTotal)}
                  </p>
                </div>
              </div>
            ) : null}

            {formError ? (
              <p className="text-sm text-destructive">{formError}</p>
            ) : null}

            <div className="flex justify-end">
              <Button disabled={createParty.isPending} type="submit">
                <PlusIcon data-icon="inline-start" />
                {createParty.isPending ? 'Saving…' : 'Record production'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Production register</CardTitle>
          <CardDescription>
            {productions.length}{' '}
            {productions.length === 1 ? 'entry' : 'entries'}
          </CardDescription>
        </CardHeader>
        <CardContent className="px-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Process</TableHead>
                <TableHead>Finished good</TableHead>
                <TableHead>Labour</TableHead>
                <TableHead>Batch no</TableHead>
                <TableHead className="text-right">Qty</TableHead>
                <TableHead className="text-right">Item issue</TableHead>
                <TableHead className="text-right">Labour</TableHead>
                <TableHead className="text-right">Total cost</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {productions.length === 0 ? (
                <TableRow>
                  <TableCell
                    className="py-10 text-center text-muted-foreground"
                    colSpan={9}
                  >
                    No production entries yet.
                  </TableCell>
                </TableRow>
              ) : (
                productions.map((row) => {
                  const data = parseProductionData(row)
                  return (
                    <TableRow key={row.id}>
                      <TableCell className="font-mono text-xs">
                        {data.productionDate}
                      </TableCell>
                      <TableCell className="font-medium">
                        {data.processName}
                      </TableCell>
                      <TableCell>{data.finishedItemName || '—'}</TableCell>
                      <TableCell>{data.labourEmployeeName || '—'}</TableCell>
                      <TableCell className="font-mono text-xs">
                        {data.batchNo || '—'}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {data.producedQty}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatInr(data.materialCost)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatInr(data.labourCharge)}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatInr(data.totalCost)}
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
