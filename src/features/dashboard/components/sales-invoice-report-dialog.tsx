import * as React from 'react'
import { Link } from '@tanstack/react-router'
import { skipToken, useQuery } from '@tanstack/react-query'
import { FileTextIcon, PrinterIcon } from 'lucide-react'

import { Badge } from '#/components/ui/badge.tsx'
import { Button } from '#/components/ui/button.tsx'
import { DatePicker } from '#/components/ui/date-picker.tsx'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#/components/ui/table.tsx'
import { Tabs, TabsList, TabsTrigger } from '#/components/ui/tabs.tsx'
import { useWorkspace } from '#/features/app-shell/workspace-context.tsx'
import { useTRPC } from '#/integrations/trpc/react.ts'
import { formatInr } from '#/lib/format-inr.ts'

export type SalesReportPeriod = 'daily' | 'monthly' | 'yearly' | 'custom'

function lastDayOfMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}

function buildMonthRange(monthKey: string): {
  startDate: string
  endDate: string
} {
  const [yStr, mStr] = monthKey.split('-')
  const year = Number(yStr)
  const month = Number(mStr)
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12
  ) {
    const now = new Date()
    const y = now.getFullYear()
    const m = now.getMonth() + 1
    const mm = String(m).padStart(2, '0')
    const dd = String(lastDayOfMonth(y, m)).padStart(2, '0')
    return { startDate: `${y}-${mm}-01`, endDate: `${y}-${mm}-${dd}` }
  }
  const mm = String(month).padStart(2, '0')
  const dd = String(lastDayOfMonth(year, month)).padStart(2, '0')
  return {
    startDate: `${year}-${mm}-01`,
    endDate: `${year}-${mm}-${dd}`,
  }
}

export function SalesInvoiceReportDialog({
  open,
  onOpenChange,
  selectedDate,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  selectedDate: string
}) {
  const trpc = useTRPC()
  const { companyId, isReady } = useWorkspace()

  const [period, setPeriod] = React.useState<SalesReportPeriod>('monthly')
  const [dailyDate, setDailyDate] = React.useState(selectedDate)
  const [monthValue, setMonthValue] = React.useState(selectedDate.slice(0, 7))
  const [yearValue, setYearValue] = React.useState(selectedDate.slice(0, 4))
  const [customFrom, setCustomFrom] = React.useState(
    `${selectedDate.slice(0, 7)}-01`,
  )
  const [customTo, setCustomTo] = React.useState(selectedDate)

  React.useEffect(() => {
    if (!open) return
    setDailyDate(selectedDate)
    setMonthValue(selectedDate.slice(0, 7))
    setYearValue(selectedDate.slice(0, 4))
    setCustomFrom(`${selectedDate.slice(0, 7)}-01`)
    setCustomTo(selectedDate)
  }, [open, selectedDate])

  const yearOptions = React.useMemo(() => {
    const baseYear = Number(selectedDate.slice(0, 4)) || new Date().getFullYear()
    const years: Array<string> = []
    for (let y = baseYear + 1; y >= baseYear - 5; y -= 1) {
      years.push(String(y))
    }
    return years
  }, [selectedDate])

  const { startDate, endDate, invalidRange } = React.useMemo(() => {
    if (period === 'daily') {
      return { startDate: dailyDate, endDate: dailyDate, invalidRange: false }
    }
    if (period === 'monthly') {
      const range = buildMonthRange(monthValue)
      return { ...range, invalidRange: false }
    }
    if (period === 'yearly') {
      return {
        startDate: `${yearValue}-01-01`,
        endDate: `${yearValue}-12-31`,
        invalidRange: false,
      }
    }
    const invalid = Boolean(customFrom && customTo && customFrom > customTo)
    return {
      startDate: customFrom,
      endDate: customTo,
      invalidRange: invalid,
    }
  }, [period, dailyDate, monthValue, yearValue, customFrom, customTo])

  const salesQuery = useQuery(
    trpc.sales.list.queryOptions(
      open && companyId && isReady && !invalidRange && startDate && endDate
        ? {
            companyId,
            startDate,
            endDate,
            limit: 500,
          }
        : skipToken,
    ),
  )

  const partiesQuery = useQuery(
    trpc.parties.list.queryOptions(
      open && companyId && isReady ? { companyId } : skipToken,
    ),
  )

  const partyNameById = React.useMemo(() => {
    return new Map(
      (partiesQuery.data ?? []).map((party) => [party.id, party.name]),
    )
  }, [partiesQuery.data])

  const activeInvoices = React.useMemo(
    () => (salesQuery.data ?? []).filter((row) => row.status !== 'cancelled'),
    [salesQuery.data],
  )

  const totals = React.useMemo(() => {
    let taxable = 0
    let gst = 0
    let total = 0
    for (const row of activeInvoices) {
      taxable += Number(row.taxableAmount || 0)
      gst += Number(row.totalGstAmount || 0)
      total += Number(row.totalAmount || 0)
    }
    return { taxable, gst, total }
  }, [activeInvoices])

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileTextIcon className="size-4 text-muted-foreground" />
            Sale invoice report
          </DialogTitle>
          <DialogDescription>
            View sales invoices by daily, monthly, yearly, or custom date range.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <Tabs
              onValueChange={(value) => setPeriod(value as SalesReportPeriod)}
              value={period}
            >
              <TabsList>
                <TabsTrigger value="daily">Daily</TabsTrigger>
                <TabsTrigger value="monthly">Monthly</TabsTrigger>
                <TabsTrigger value="yearly">Yearly</TabsTrigger>
                <TabsTrigger value="custom">Customize</TabsTrigger>
              </TabsList>
            </Tabs>

            {period === 'daily' ? (
              <div className="flex items-center gap-2">
                <Label className="text-xs text-muted-foreground" htmlFor="sr-day">
                  Date
                </Label>
                <DatePicker
                  id="sr-day"
                  onChange={setDailyDate}
                  value={dailyDate}
                />
              </div>
            ) : period === 'monthly' ? (
              <div className="flex items-center gap-2">
                <Label
                  className="text-xs text-muted-foreground"
                  htmlFor="sr-month"
                >
                  Month
                </Label>
                <Input
                  className="w-40"
                  id="sr-month"
                  onChange={(event) => setMonthValue(event.target.value)}
                  type="month"
                  value={monthValue}
                />
              </div>
            ) : period === 'yearly' ? (
              <div className="flex items-center gap-2">
                <Label
                  className="text-xs text-muted-foreground"
                  htmlFor="sr-year"
                >
                  Year
                </Label>
                <Select onValueChange={setYearValue} value={yearValue}>
                  <SelectTrigger className="w-28" id="sr-year">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {yearOptions.map((y) => (
                        <SelectItem key={y} value={y}>
                          {y}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <Label
                    className="text-xs text-muted-foreground"
                    htmlFor="sr-from"
                  >
                    From
                  </Label>
                  <DatePicker
                    id="sr-from"
                    onChange={setCustomFrom}
                    value={customFrom}
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <Label
                    className="text-xs text-muted-foreground"
                    htmlFor="sr-to"
                  >
                    To
                  </Label>
                  <DatePicker
                    id="sr-to"
                    onChange={setCustomTo}
                    value={customTo}
                  />
                </div>
              </div>
            )}
          </div>

          {invalidRange ? (
            <p className="text-sm text-destructive">
              From date cannot be after To date.
            </p>
          ) : null}

          <div className="grid grid-cols-2 gap-3 rounded-md border border-border bg-muted/30 p-3 sm:grid-cols-4">
            <div className="flex flex-col gap-0.5">
              <span className="text-xs text-muted-foreground">Invoices</span>
              <span className="text-base font-semibold tabular-nums">
                {activeInvoices.length}
              </span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-xs text-muted-foreground">Taxable</span>
              <span className="text-base font-semibold tabular-nums">
                {formatInr(totals.taxable)}
              </span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-xs text-muted-foreground">Total GST</span>
              <span className="text-base font-semibold tabular-nums">
                {formatInr(totals.gst)}
              </span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-xs text-muted-foreground">Total sales</span>
              <span className="text-base font-semibold text-money-in tabular-nums">
                {formatInr(totals.total)}
              </span>
            </div>
          </div>

          <div className="max-h-96 overflow-y-auto rounded-md border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Invoice</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Payment</TableHead>
                  <TableHead className="text-right">Taxable</TableHead>
                  <TableHead className="text-right">GST</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="w-12" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {salesQuery.isLoading ? (
                  <TableRow>
                    <TableCell
                      className="py-8 text-center text-muted-foreground"
                      colSpan={8}
                    >
                      Loading invoices…
                    </TableCell>
                  </TableRow>
                ) : activeInvoices.length === 0 ? (
                  <TableRow>
                    <TableCell
                      className="py-8 text-center text-muted-foreground"
                      colSpan={8}
                    >
                      No sales invoices for {startDate} to {endDate}.
                    </TableCell>
                  </TableRow>
                ) : (
                  activeInvoices.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="font-medium">
                        {row.invoiceNumber}
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {row.invoiceDate}
                      </TableCell>
                      <TableCell>
                        {partyNameById.get(row.customerId) ?? 'Cash sale'}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">
                          {row.paymentMode === 'cash' ? 'Cash' : 'Credit'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatInr(row.taxableAmount)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatInr(row.totalGstAmount)}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatInr(row.totalAmount)}
                      </TableCell>
                      <TableCell>
                        <Button asChild size="icon-sm" variant="ghost">
                          <Link
                            params={{ invoiceId: row.id }}
                            to="/app/sales/$invoiceId/print"
                          >
                            <PrinterIcon />
                            <span className="sr-only">Print invoice</span>
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
