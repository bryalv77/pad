import { Banknote, CheckCircle2, Download, Plus, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { MetricTile, ModalSheet, StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { downloadCsv, formatMoney, todayIso, uid } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState } from '@/lib/use-app-state'

type ExpenseStatus = 'Pending' | 'Approved' | 'Reimbursed'
type ExpenseCategory =
  | 'Travel'
  | 'Meals'
  | 'Software & SaaS'
  | 'Office Supplies'
  | 'Marketing'
  | 'Utilities'
  | 'Other'
type PaymentMethod = 'Corporate Card' | 'Personal Card' | 'Bank Transfer' | 'Cash'

interface Expense {
  id: string
  merchant: string
  category: ExpenseCategory
  date: string
  amount: number
  paymentMethod: PaymentMethod
  reimbursable: boolean
  status: ExpenseStatus
  notes: string
}

const CATEGORIES: readonly ExpenseCategory[] = [
  'Travel',
  'Meals',
  'Software & SaaS',
  'Office Supplies',
  'Marketing',
  'Utilities',
  'Other',
]

const PAYMENT_METHODS: readonly PaymentMethod[] = ['Corporate Card', 'Personal Card', 'Bank Transfer', 'Cash']
const STATUSES: readonly ExpenseStatus[] = ['Pending', 'Approved', 'Reimbursed']

const INITIAL_EXPENSES: Expense[] = [
  {
    id: 'exp_1',
    merchant: 'Delta Air Lines',
    category: 'Travel',
    date: '2026-02-22',
    amount: 642.5,
    paymentMethod: 'Personal Card',
    reimbursable: true,
    status: 'Pending',
    notes: 'Round-trip flight for Austin customer summit',
  },
  {
    id: 'exp_2',
    merchant: 'Figma Enterprise',
    category: 'Software & SaaS',
    date: '2026-02-19',
    amount: 450,
    paymentMethod: 'Corporate Card',
    reimbursable: false,
    status: 'Approved',
    notes: 'Monthly design seats',
  },
  {
    id: 'exp_3',
    merchant: 'Blue Bottle Coffee',
    category: 'Meals',
    date: '2026-02-16',
    amount: 84.2,
    paymentMethod: 'Personal Card',
    reimbursable: true,
    status: 'Approved',
    notes: 'Client kickoff breakfast',
  },
  {
    id: 'exp_4',
    merchant: 'Linear App',
    category: 'Software & SaaS',
    date: '2026-02-10',
    amount: 192,
    paymentMethod: 'Corporate Card',
    reimbursable: false,
    status: 'Reimbursed',
    notes: 'Engineering issue tracker',
  },
  {
    id: 'exp_5',
    merchant: 'LinkedIn Ads',
    category: 'Marketing',
    date: '2026-02-05',
    amount: 1250,
    paymentMethod: 'Corporate Card',
    reimbursable: false,
    status: 'Approved',
    notes: 'Q1 demand generation campaign',
  },
  {
    id: 'exp_6',
    merchant: 'Uber Business',
    category: 'Travel',
    date: '2026-02-24',
    amount: 76.4,
    paymentMethod: 'Personal Card',
    reimbursable: true,
    status: 'Pending',
    notes: 'Airport transfer',
  },
]

function statusTone(status: ExpenseStatus): 'warning' | 'info' | 'success' {
  switch (status) {
    case 'Pending':
      return 'warning'
    case 'Approved':
      return 'info'
    case 'Reimbursed':
      return 'success'
  }
}

export default function ExpenseApp() {
  const [expenses, setExpenses] = useAppState<Expense[]>('finance-expenses', 'items', INITIAL_EXPENSES)
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | ExpenseStatus>('all')
  const [categoryFilter, setCategoryFilter] = useState<'all' | ExpenseCategory>('all')

  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [merchant, setMerchant] = useState('')
  const [category, setCategory] = useState<ExpenseCategory>('Travel')
  const [date, setDate] = useState(todayIso)
  const [amount, setAmount] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Corporate Card')
  const [reimbursable, setReimbursable] = useState(false)
  const [status, setStatus] = useState<ExpenseStatus>('Pending')
  const [notes, setNotes] = useState('')

  const metrics = useMemo(() => {
    let total = 0
    let pending = 0
    let pendingCount = 0
    let readyToReimburse = 0
    let reimbursed = 0

    for (const exp of expenses) {
      total += exp.amount
      if (exp.status === 'Pending') {
        pending += exp.amount
        pendingCount += 1
      } else if (exp.status === 'Approved' && exp.reimbursable) {
        readyToReimburse += exp.amount
      } else if (exp.status === 'Reimbursed') {
        reimbursed += exp.amount
      }
    }
    return { total, pending, pendingCount, readyToReimburse, reimbursed }
  }, [expenses])

  const categoryBreakdown = useMemo(() => {
    const totals = new Map<ExpenseCategory, number>()
    for (const exp of expenses) {
      totals.set(exp.category, (totals.get(exp.category) ?? 0) + exp.amount)
    }
    const maxTotal = Math.max(1, metrics.total)
    return Array.from(totals.entries())
      .map(([cat, sum]) => ({ category: cat, amount: sum, pct: (sum / maxTotal) * 100 }))
      .sort((a, b) => b.amount - a.amount)
  }, [expenses, metrics.total])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return expenses.filter((exp) => {
      if (statusFilter !== 'all' && exp.status !== statusFilter) return false
      if (categoryFilter !== 'all' && exp.category !== categoryFilter) return false
      if (!q) return true
      return (
        exp.merchant.toLowerCase().includes(q) ||
        exp.category.toLowerCase().includes(q) ||
        exp.notes.toLowerCase().includes(q)
      )
    })
  }, [categoryFilter, expenses, query, statusFilter])

  function openNew() {
    setEditingId(null)
    setMerchant('')
    setCategory('Travel')
    setDate(todayIso())
    setAmount('')
    setPaymentMethod('Personal Card')
    setReimbursable(true)
    setStatus('Pending')
    setNotes('')
    setModalOpen(true)
  }

  function openEdit(exp: Expense) {
    setEditingId(exp.id)
    setMerchant(exp.merchant)
    setCategory(exp.category)
    setDate(exp.date)
    setAmount(String(exp.amount))
    setPaymentMethod(exp.paymentMethod)
    setReimbursable(exp.reimbursable)
    setStatus(exp.status)
    setNotes(exp.notes)
    setModalOpen(true)
  }

  function saveExpense(e: React.FormEvent) {
    e.preventDefault()
    const numAmount = Number(amount)
    if (!merchant.trim() || !Number.isFinite(numAmount) || numAmount <= 0) {
      toast.error('Enter a merchant and valid positive amount.')
      return
    }
    const next: Expense = {
      id: editingId ?? uid('exp'),
      merchant: merchant.trim(),
      category,
      date: date || todayIso(),
      amount: numAmount,
      paymentMethod,
      reimbursable,
      status,
      notes: notes.trim(),
    }
    setExpenses((prev) => (editingId ? prev.map((x) => (x.id === editingId ? next : x)) : [next, ...prev]))
    setModalOpen(false)
    toast.success(editingId ? 'Expense updated' : 'Expense submitted')
  }

  function setExpenseStatus(id: string, nextStatus: ExpenseStatus) {
    setExpenses((prev) => prev.map((x) => (x.id === id ? { ...x, status: nextStatus } : x)))
    toast.success(`Expense marked ${nextStatus}`)
  }

  function deleteExpense(id: string) {
    setExpenses((prev) => prev.filter((x) => x.id !== id))
    toast.success('Expense deleted')
  }

  function exportCsv() {
    downloadCsv(
      'expenses.csv',
      ['date', 'merchant', 'category', 'amount', 'paymentMethod', 'reimbursable', 'status', 'notes'],
      filtered.map((e) => ({
        date: e.date,
        merchant: e.merchant,
        category: e.category,
        amount: e.amount.toFixed(2),
        paymentMethod: e.paymentMethod,
        reimbursable: e.reimbursable ? 'Yes' : 'No',
        status: e.status,
        notes: e.notes,
      })),
    )
    toast.success('Exported expenses CSV')
  }

  return (
    <WorkspaceFrame
      title="Expenses"
      subtitle="Submit receipts, approve spend, and track employee reimbursements"
      actions={
        <>
          <Button type="button" variant="outline" size="sm" onClick={exportCsv}>
            <Download className="size-3.5" /> Export CSV
          </Button>
          <Button type="button" size="sm" onClick={openNew}>
            <Plus className="size-3.5" /> Log Expense
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricTile label="Total Spend" value={formatMoney(metrics.total)} sub={`${expenses.length} expenses`} />
        <MetricTile
          label="Pending Approval"
          value={formatMoney(metrics.pending)}
          sub={`${metrics.pendingCount} awaiting review`}
          tone={metrics.pendingCount > 0 ? 'warning' : 'default'}
        />
        <MetricTile label="Ready to Reimburse" value={formatMoney(metrics.readyToReimburse)} tone="default" />
        <MetricTile label="Reimbursed" value={formatMoney(metrics.reimbursed)} tone="positive" />
      </div>

      {categoryBreakdown.length > 0 && (
        <div className="rounded-xl border bg-card p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Category Spend Breakdown</h2>
            <span className="text-xs text-muted-foreground">Share of total spend</span>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {categoryBreakdown.map((item) => (
              <div key={item.category} className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium">{item.category}</span>
                  <span className="font-mono text-muted-foreground">
                    {formatMoney(item.amount)} ({item.pct.toFixed(1)}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: `${Math.max(2, item.pct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search merchant or notes..."
            className="pl-9"
          />
        </div>
        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as 'all' | ExpenseCategory)}
          className="h-8 rounded-md border bg-background px-2.5 text-sm"
        >
          <option value="all">All Categories</option>
          {CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
        <div className="flex flex-wrap gap-1">
          <Button
            type="button"
            size="sm"
            variant={statusFilter === 'all' ? 'default' : 'outline'}
            onClick={() => setStatusFilter('all')}
          >
            All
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
              <th className="px-4 py-3 font-medium">Merchant</th>
              <th className="px-4 py-3 font-medium">Category</th>
              <th className="px-4 py-3 font-medium">Date</th>
              <th className="px-4 py-3 font-medium">Payment</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 text-right font-medium">Amount</th>
              <th className="px-4 py-3 text-right font-medium">Workflow</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                  No expenses match your filters.
                </td>
              </tr>
            ) : (
              filtered.map((exp) => (
                <tr key={exp.id} className="border-b last:border-0 hover:bg-muted/20">
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => openEdit(exp)}
                      className="font-medium hover:text-primary hover:underline"
                    >
                      {exp.merchant}
                    </button>
                    {exp.notes && <p className="text-xs text-muted-foreground">{exp.notes}</p>}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{exp.category}</td>
                  <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{exp.date}</td>
                  <td className="px-4 py-3 text-xs">
                    <div>{exp.paymentMethod}</div>
                    {exp.reimbursable && (
                      <span className="text-amber-600 dark:text-amber-400">Reimbursable</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <StatusPill label={exp.status} tone={statusTone(exp.status)} />
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold">{formatMoney(exp.amount)}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      {exp.status === 'Pending' && (
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => setExpenseStatus(exp.id, 'Approved')}
                        >
                          <CheckCircle2 className="size-3" /> Approve
                        </Button>
                      )}
                      {exp.status === 'Approved' && (
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => setExpenseStatus(exp.id, 'Reimbursed')}
                        >
                          <Banknote className="size-3" /> Reimburse
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label="Delete expense"
                        onClick={() => deleteExpense(exp.id)}
                      >
                        <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <ModalSheet open={modalOpen} title={editingId ? 'Edit Expense' : 'Log New Expense'} onClose={() => setModalOpen(false)}>
        <form className="flex flex-col gap-3" onSubmit={saveExpense}>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="exp-merchant">Merchant</Label>
            <Input
              id="exp-merchant"
              required
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
              placeholder="Delta Air Lines, AWS, Stripe..."
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="exp-cat">Category</Label>
              <select
                id="exp-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="h-8 rounded-md border bg-background px-2.5 text-sm"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="exp-amount">Amount ($)</Label>
              <Input
                id="exp-amount"
                type="number"
                min="0.01"
                step="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="exp-date">Date</Label>
              <Input id="exp-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="exp-method">Payment Method</Label>
              <select
                id="exp-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="h-8 rounded-md border bg-background px-2.5 text-sm"
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 items-center gap-3">
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={reimbursable}
                onChange={(e) => setReimbursable(e.target.checked)}
                className="size-4 rounded border"
              />
              Reimbursable to employee
            </label>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="exp-status">Status</Label>
              <select
                id="exp-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as ExpenseStatus)}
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

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="exp-notes">Notes</Label>
            <Input
              id="exp-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Business purpose or receipt reference"
            />
          </div>

          <div className="mt-1 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Expense</Button>
          </div>
        </form>
      </ModalSheet>
    </WorkspaceFrame>
  )
}
