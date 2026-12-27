import { CheckCircle2, Download, Eye, Plus, Printer, Search, Send, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { MetricTile, ModalSheet, StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { downloadCsv, formatMoney, todayIso, uid } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState } from '@/lib/use-app-state'

type InvoiceStatus = 'Draft' | 'Sent' | 'Paid' | 'Overdue'

interface InvoiceItem {
  id: string
  description: string
  qty: number
  rate: number
}

interface Invoice {
  id: string
  number: string
  clientName: string
  clientEmail: string
  clientAddress: string
  issueDate: string
  dueDate: string
  status: InvoiceStatus
  taxRate: number
  discount: number
  notes: string
  items: InvoiceItem[]
}

const STATUSES: readonly InvoiceStatus[] = ['Draft', 'Sent', 'Paid', 'Overdue']

const INITIAL_INVOICES: Invoice[] = [
  {
    id: 'inv_1',
    number: 'INV-2026-001',
    clientName: 'Northwind Labs',
    clientEmail: 'ap@northwindlabs.io',
    clientAddress: '410 Market St, San Francisco, CA',
    issueDate: '2026-02-01',
    dueDate: '2026-03-03',
    status: 'Paid',
    taxRate: 8.5,
    discount: 0,
    notes: 'Thank you for your business. Wire instructions attached.',
    items: [
      { id: 'it_1', description: 'Product Design Sprint (2 weeks)', qty: 1, rate: 6500 },
      { id: 'it_2', description: 'Design System Component Audit', qty: 12, rate: 175 },
    ],
  },
  {
    id: 'inv_2',
    number: 'INV-2026-002',
    clientName: 'Meridian Logistics',
    clientEmail: 'billing@meridianlog.com',
    clientAddress: '88 Congress Ave, Austin, TX',
    issueDate: '2026-02-18',
    dueDate: '2026-03-20',
    status: 'Sent',
    taxRate: 6.25,
    discount: 250,
    notes: 'Net 30 terms.',
    items: [
      { id: 'it_3', description: 'Custom Fleet Portal Engineering', qty: 40, rate: 165 },
      { id: 'it_4', description: 'Cloud Infrastructure Setup', qty: 1, rate: 1400 },
    ],
  },
  {
    id: 'inv_3',
    number: 'INV-2026-003',
    clientName: 'Harbor Health Co.',
    clientEmail: 'finance@harborhealth.org',
    clientAddress: '200 Seaport Blvd, Boston, MA',
    issueDate: '2026-01-10',
    dueDate: '2026-02-09',
    status: 'Overdue',
    taxRate: 0,
    discount: 0,
    notes: 'Please remit payment at your earliest convenience.',
    items: [{ id: 'it_5', description: 'HIPAA Security Architecture Review', qty: 1, rate: 4800 }],
  },
  {
    id: 'inv_4',
    number: 'INV-2026-004',
    clientName: 'Solstice Commerce',
    clientEmail: 'ops@solsticecommerce.co',
    clientAddress: '1500 Broadway, New York, NY',
    issueDate: '2026-03-01',
    dueDate: '2026-03-31',
    status: 'Draft',
    taxRate: 8.875,
    discount: 500,
    notes: 'Q2 Retainer kickoff.',
    items: [{ id: 'it_6', description: 'Checkout Conversion Optimization', qty: 24, rate: 180 }],
  },
]

function calcInvoiceTotals(inv: Pick<Invoice, 'items' | 'taxRate' | 'discount'>) {
  const subtotal = inv.items.reduce((sum, item) => sum + item.qty * item.rate, 0)
  const discountAmount = Math.min(subtotal, Math.max(0, inv.discount))
  const taxable = Math.max(0, subtotal - discountAmount)
  const taxAmount = (taxable * Math.max(0, inv.taxRate)) / 100
  const total = taxable + taxAmount
  return { subtotal, discountAmount, taxAmount, total }
}

function statusTone(status: InvoiceStatus): 'neutral' | 'info' | 'success' | 'danger' {
  switch (status) {
    case 'Draft':
      return 'neutral'
    case 'Sent':
      return 'info'
    case 'Paid':
      return 'success'
    case 'Overdue':
      return 'danger'
  }
}

export default function InvoicingApp() {
  const [invoices, setInvoices] = useAppState<Invoice[]>('finance-invoicing', 'invoices', INITIAL_INVOICES)
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | InvoiceStatus>('all')
  const [editorOpen, setEditorOpen] = useState(false)
  const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [number, setNumber] = useState('')
  const [clientName, setClientName] = useState('')
  const [clientEmail, setClientEmail] = useState('')
  const [clientAddress, setClientAddress] = useState('')
  const [issueDate, setIssueDate] = useState(todayIso)
  const [dueDate, setDueDate] = useState(todayIso)
  const [status, setStatus] = useState<InvoiceStatus>('Draft')
  const [taxRate, setTaxRate] = useState('0')
  const [discount, setDiscount] = useState('0')
  const [notes, setNotes] = useState('')
  const [items, setItems] = useState<InvoiceItem[]>([])

  const metrics = useMemo(() => {
    let billed = 0
    let paid = 0
    let outstanding = 0
    let overdue = 0
    for (const inv of invoices) {
      const { total } = calcInvoiceTotals(inv)
      billed += total
      if (inv.status === 'Paid') paid += total
      if (inv.status === 'Sent' || inv.status === 'Overdue') outstanding += total
      if (inv.status === 'Overdue') overdue += total
    }
    return { billed, paid, outstanding, overdue }
  }, [invoices])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return invoices.filter((inv) => {
      if (statusFilter !== 'all' && inv.status !== statusFilter) return false
      if (!q) return true
      return (
        inv.number.toLowerCase().includes(q) ||
        inv.clientName.toLowerCase().includes(q) ||
        inv.clientEmail.toLowerCase().includes(q)
      )
    })
  }, [invoices, query, statusFilter])

  function openNew() {
    setEditingId(null)
    setNumber(`INV-2026-${String(invoices.length + 1).padStart(3, '0')}`)
    setClientName('')
    setClientEmail('')
    setClientAddress('')
    setIssueDate(todayIso())
    setDueDate(todayIso())
    setStatus('Draft')
    setTaxRate('0')
    setDiscount('0')
    setNotes('Net 30. Thank you for your business.')
    setItems([{ id: uid('item'), description: '', qty: 1, rate: 0 }])
    setEditorOpen(true)
  }

  function openEdit(inv: Invoice) {
    setEditingId(inv.id)
    setNumber(inv.number)
    setClientName(inv.clientName)
    setClientEmail(inv.clientEmail)
    setClientAddress(inv.clientAddress)
    setIssueDate(inv.issueDate)
    setDueDate(inv.dueDate)
    setStatus(inv.status)
    setTaxRate(String(inv.taxRate))
    setDiscount(String(inv.discount))
    setNotes(inv.notes)
    setItems(inv.items.map((it) => ({ ...it })))
    setEditorOpen(true)
  }

  const draftTotals = useMemo(
    () =>
      calcInvoiceTotals({
        items,
        taxRate: Number(taxRate) || 0,
        discount: Number(discount) || 0,
      }),
    [discount, items, taxRate],
  )

  function saveInvoice(e: React.FormEvent) {
    e.preventDefault()
    const cleanItems = items.filter((it) => it.description.trim() && it.qty > 0)
    if (cleanItems.length === 0) {
      toast.error('Add at least one line item with a description.')
      return
    }
    const next: Invoice = {
      id: editingId ?? uid('inv'),
      number: number.trim() || `INV-${Date.now().toString().slice(-4)}`,
      clientName: clientName.trim(),
      clientEmail: clientEmail.trim(),
      clientAddress: clientAddress.trim(),
      issueDate,
      dueDate,
      status,
      taxRate: Number(taxRate) || 0,
      discount: Number(discount) || 0,
      notes: notes.trim(),
      items: cleanItems,
    }
    setInvoices((prev) => (editingId ? prev.map((inv) => (inv.id === editingId ? next : inv)) : [next, ...prev]))
    setEditorOpen(false)
    toast.success(editingId ? `Updated ${next.number}` : `Created ${next.number}`)
  }

  function updateStatus(id: string, nextStatus: InvoiceStatus) {
    setInvoices((prev) => prev.map((inv) => (inv.id === id ? { ...inv, status: nextStatus } : inv)))
    toast.success(`Marked invoice as ${nextStatus}`)
  }

  function deleteInvoice(id: string) {
    setInvoices((prev) => prev.filter((inv) => inv.id !== id))
    toast.success('Invoice deleted')
  }

  function exportCsv() {
    const rows = filtered.map((inv) => {
      const t = calcInvoiceTotals(inv)
      return {
        number: inv.number,
        clientName: inv.clientName,
        clientEmail: inv.clientEmail,
        issueDate: inv.issueDate,
        dueDate: inv.dueDate,
        status: inv.status,
        subtotal: t.subtotal.toFixed(2),
        discount: t.discountAmount.toFixed(2),
        tax: t.taxAmount.toFixed(2),
        total: t.total.toFixed(2),
      }
    })
    downloadCsv(
      'invoices.csv',
      ['number', 'clientName', 'clientEmail', 'issueDate', 'dueDate', 'status', 'subtotal', 'discount', 'tax', 'total'],
      rows,
    )
    toast.success('Exported invoices CSV')
  }

  const previewTotals = previewInvoice ? calcInvoiceTotals(previewInvoice) : null

  return (
    <WorkspaceFrame
      title="Invoicing"
      subtitle="Create client invoices, track payments, and print clean PDFs"
      actions={
        <>
          <Button type="button" variant="outline" size="sm" onClick={exportCsv}>
            <Download className="size-3.5" /> Export CSV
          </Button>
          <Button type="button" size="sm" onClick={openNew}>
            <Plus className="size-3.5" /> New Invoice
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricTile label="Total Billed" value={formatMoney(metrics.billed)} sub={`${invoices.length} invoices`} />
        <MetricTile label="Paid" value={formatMoney(metrics.paid)} tone="positive" />
        <MetricTile label="Outstanding" value={formatMoney(metrics.outstanding)} tone="warning" />
        <MetricTile
          label="Overdue"
          value={formatMoney(metrics.overdue)}
          tone={metrics.overdue > 0 ? 'danger' : 'default'}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search invoice # or client..."
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap gap-1">
          <Button
            type="button"
            size="sm"
            variant={statusFilter === 'all' ? 'default' : 'outline'}
            onClick={() => setStatusFilter('all')}
          >
            All ({invoices.length})
          </Button>
          {STATUSES.map((st) => (
            <Button
              key={st}
              type="button"
              size="sm"
              variant={statusFilter === st ? 'default' : 'outline'}
              onClick={() => setStatusFilter(st)}
            >
              {st}
            </Button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/40 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <th className="px-4 py-3 font-medium">Invoice</th>
              <th className="px-4 py-3 font-medium">Client</th>
              <th className="px-4 py-3 font-medium">Issued / Due</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 text-right font-medium">Amount</th>
              <th className="px-4 py-3 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">
                  No invoices match your filter.
                </td>
              </tr>
            ) : (
              filtered.map((inv) => {
                const { total } = calcInvoiceTotals(inv)
                return (
                  <tr key={inv.id} className="border-b last:border-0 hover:bg-muted/20">
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => openEdit(inv)}
                        className="font-mono font-medium hover:text-primary hover:underline"
                      >
                        {inv.number}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{inv.clientName}</p>
                      <p className="text-xs text-muted-foreground">{inv.clientEmail}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      <div>{inv.issueDate}</div>
                      <div>Due {inv.dueDate}</div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusPill label={inv.status} tone={statusTone(inv.status)} />
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold">{formatMoney(total)}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        {inv.status === 'Draft' && (
                          <Button type="button" variant="outline" size="xs" onClick={() => updateStatus(inv.id, 'Sent')}>
                            <Send className="size-3" /> Send
                          </Button>
                        )}
                        {(inv.status === 'Sent' || inv.status === 'Overdue') && (
                          <Button type="button" variant="outline" size="xs" onClick={() => updateStatus(inv.id, 'Paid')}>
                            <CheckCircle2 className="size-3" /> Mark Paid
                          </Button>
                        )}
                        <Button type="button" variant="ghost" size="icon-xs" aria-label="Preview" onClick={() => setPreviewInvoice(inv)}>
                          <Eye className="size-3.5" />
                        </Button>
                        <Button type="button" variant="ghost" size="icon-xs" aria-label="Delete" onClick={() => deleteInvoice(inv.id)}>
                          <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      <ModalSheet open={editorOpen} title={editingId ? `Edit ${number}` : 'New Invoice'} onClose={() => setEditorOpen(false)}>
        <form className="flex flex-col gap-3" onSubmit={saveInvoice}>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="inv-num">Invoice #</Label>
              <Input id="inv-num" required value={number} onChange={(e) => setNumber(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="inv-status">Status</Label>
              <select
                id="inv-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as InvoiceStatus)}
                className="h-8 rounded-md border bg-background px-2.5 text-sm"
              >
                {STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="inv-client">Client Name</Label>
              <Input id="inv-client" required value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder="Acme Corp" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="inv-email">Client Email</Label>
              <Input id="inv-email" type="email" value={clientEmail} onChange={(e) => setClientEmail(e.target.value)} placeholder="ap@acme.com" />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="inv-addr">Billing Address</Label>
            <Input id="inv-addr" value={clientAddress} onChange={(e) => setClientAddress(e.target.value)} placeholder="123 Main St, Suite 400" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="inv-issue">Issue Date</Label>
              <Input id="inv-issue" type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="inv-due">Due Date</Label>
              <Input id="inv-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <Label>Line Items</Label>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => setItems((prev) => [...prev, { id: uid('item'), description: '', qty: 1, rate: 0 }])}
              >
                <Plus className="size-3" /> Add Item
              </Button>
            </div>
            {items.map((it) => (
              <div key={it.id} className="grid grid-cols-12 items-center gap-1.5">
                <Input
                  placeholder="Description"
                  value={it.description}
                  onChange={(e) =>
                    setItems((prev) => prev.map((x) => (x.id === it.id ? { ...x, description: e.target.value } : x)))
                  }
                  className="col-span-6 text-xs"
                />
                <Input
                  type="number"
                  min="1"
                  step="any"
                  placeholder="Qty"
                  value={it.qty}
                  onChange={(e) =>
                    setItems((prev) => prev.map((x) => (x.id === it.id ? { ...x, qty: Number(e.target.value) || 0 } : x)))
                  }
                  className="col-span-2 text-xs"
                />
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Rate"
                  value={it.rate}
                  onChange={(e) =>
                    setItems((prev) => prev.map((x) => (x.id === it.id ? { ...x, rate: Number(e.target.value) || 0 } : x)))
                  }
                  className="col-span-3 text-xs"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  disabled={items.length <= 1}
                  onClick={() => setItems((prev) => prev.filter((x) => x.id !== it.id))}
                  className="col-span-1"
                >
                  <Trash2 className="size-3" />
                </Button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="inv-tax">Tax (%)</Label>
              <Input id="inv-tax" type="number" min="0" step="0.01" value={taxRate} onChange={(e) => setTaxRate(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="inv-disc">Discount ($)</Label>
              <Input id="inv-disc" type="number" min="0" step="0.01" value={discount} onChange={(e) => setDiscount(e.target.value)} />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="inv-notes">Notes</Label>
            <Input id="inv-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>

          <div className="rounded-lg border bg-muted/30 p-3 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Subtotal</span>
              <span className="font-mono">{formatMoney(draftTotals.subtotal)}</span>
            </div>
            {draftTotals.discountAmount > 0 && (
              <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                <span>Discount</span>
                <span className="font-mono">-{formatMoney(draftTotals.discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-muted-foreground">Tax ({taxRate || 0}%)</span>
              <span className="font-mono">{formatMoney(draftTotals.taxAmount)}</span>
            </div>
            <div className="mt-1.5 flex justify-between border-t pt-1.5 text-sm font-semibold">
              <span>Total</span>
              <span className="font-mono">{formatMoney(draftTotals.total)}</span>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setEditorOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Invoice</Button>
          </div>
        </form>
      </ModalSheet>

      <ModalSheet
        open={previewInvoice !== null}
        title={previewInvoice ? `Invoice Preview — ${previewInvoice.number}` : 'Invoice Preview'}
        onClose={() => setPreviewInvoice(null)}
      >
        {previewInvoice && previewTotals && (
          <div className="flex flex-col gap-4">
            <div className="rounded-lg border bg-background p-5 text-sm">
              <div className="flex items-start justify-between border-b pb-4">
                <div>
                  <p className="text-lg font-bold tracking-tight">INVOICE</p>
                  <p className="font-mono text-xs text-muted-foreground">{previewInvoice.number}</p>
                </div>
                <StatusPill label={previewInvoice.status} tone={statusTone(previewInvoice.status)} />
              </div>

              <div className="my-4 grid grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="font-semibold uppercase text-muted-foreground">Bill To</p>
                  <p className="mt-1 font-medium text-foreground">{previewInvoice.clientName}</p>
                  {previewInvoice.clientEmail && <p className="text-muted-foreground">{previewInvoice.clientEmail}</p>}
                  {previewInvoice.clientAddress && <p className="text-muted-foreground">{previewInvoice.clientAddress}</p>}
                </div>
                <div className="text-right">
                  <p>
                    <span className="text-muted-foreground">Issued:</span> {previewInvoice.issueDate}
                  </p>
                  <p>
                    <span className="text-muted-foreground">Due:</span> {previewInvoice.dueDate}
                  </p>
                </div>
              </div>

              <table className="w-full border-t text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2">Description</th>
                    <th className="py-2 text-right">Qty</th>
                    <th className="py-2 text-right">Rate</th>
                    <th className="py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {previewInvoice.items.map((it) => (
                    <tr key={it.id} className="border-b last:border-0">
                      <td className="py-2">{it.description}</td>
                      <td className="py-2 text-right font-mono">{it.qty}</td>
                      <td className="py-2 text-right font-mono">{formatMoney(it.rate)}</td>
                      <td className="py-2 text-right font-mono">{formatMoney(it.qty * it.rate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="mt-4 flex flex-col items-end gap-1 text-xs">
                <div className="flex w-48 justify-between">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="font-mono">{formatMoney(previewTotals.subtotal)}</span>
                </div>
                {previewTotals.discountAmount > 0 && (
                  <div className="flex w-48 justify-between">
                    <span className="text-muted-foreground">Discount</span>
                    <span className="font-mono">-{formatMoney(previewTotals.discountAmount)}</span>
                  </div>
                )}
                <div className="flex w-48 justify-between">
                  <span className="text-muted-foreground">Tax ({previewInvoice.taxRate}%)</span>
                  <span className="font-mono">{formatMoney(previewTotals.taxAmount)}</span>
                </div>
                <div className="mt-1 flex w-48 justify-between border-t pt-1.5 text-sm font-bold">
                  <span>Total Due</span>
                  <span className="font-mono">{formatMoney(previewTotals.total)}</span>
                </div>
              </div>

              {previewInvoice.notes && (
                <p className="mt-4 border-t pt-3 text-xs text-muted-foreground">{previewInvoice.notes}</p>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setPreviewInvoice(null)}>
                Close
              </Button>
              <Button type="button" onClick={() => window.print()}>
                <Printer className="size-3.5" /> Print Invoice
              </Button>
            </div>
          </div>
        )}
      </ModalSheet>
    </WorkspaceFrame>
  )
}
