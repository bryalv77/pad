import { BookOpen, CheckCircle2, Download, Plus, Scale, Trash2, AlertCircle } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { MetricTile, ModalSheet, StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { downloadCsv, formatMoney, todayIso, uid } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState } from '@/lib/use-app-state'

type AccountType = 'Asset' | 'Liability' | 'Equity' | 'Revenue' | 'Expense'
type TabId = 'journal' | 'trial-balance' | 'income' | 'balance-sheet' | 'accounts'

interface Account {
  id: string
  code: string
  name: string
  type: AccountType
}

interface JournalLine {
  id: string
  accountId: string
  debit: number
  credit: number
}

interface JournalEntry {
  id: string
  date: string
  reference: string
  memo: string
  lines: JournalLine[]
}

const ACCOUNT_TYPES: readonly AccountType[] = ['Asset', 'Liability', 'Equity', 'Revenue', 'Expense']

const INITIAL_ACCOUNTS: Account[] = [
  { id: 'acc_1000', code: '1000', name: 'Cash & Checking', type: 'Asset' },
  { id: 'acc_1200', code: '1200', name: 'Accounts Receivable', type: 'Asset' },
  { id: 'acc_1500', code: '1500', name: 'Office Equipment', type: 'Asset' },
  { id: 'acc_2000', code: '2000', name: 'Accounts Payable', type: 'Liability' },
  { id: 'acc_2100', code: '2100', name: 'Accrued Expenses', type: 'Liability' },
  { id: 'acc_3000', code: '3000', name: "Owner's Equity", type: 'Equity' },
  { id: 'acc_4000', code: '4000', name: 'SaaS Subscription Revenue', type: 'Revenue' },
  { id: 'acc_4100', code: '4100', name: 'Advisory Services Revenue', type: 'Revenue' },
  { id: 'acc_5000', code: '5000', name: 'Payroll & Contractors', type: 'Expense' },
  { id: 'acc_5100', code: '5100', name: 'Rent & Workspace', type: 'Expense' },
  { id: 'acc_5200', code: '5200', name: 'Cloud & Software Tools', type: 'Expense' },
]

const INITIAL_ENTRIES: JournalEntry[] = [
  {
    id: 'je_1',
    date: '2026-01-05',
    reference: 'JE-1001',
    memo: 'Initial founder capital contribution',
    lines: [
      { id: 'jl_1', accountId: 'acc_1000', debit: 50000, credit: 0 },
      { id: 'jl_2', accountId: 'acc_3000', debit: 0, credit: 50000 },
    ],
  },
  {
    id: 'je_2',
    date: '2026-01-12',
    reference: 'JE-1002',
    memo: 'Purchase studio workstations on credit',
    lines: [
      { id: 'jl_3', accountId: 'acc_1500', debit: 8400, credit: 0 },
      { id: 'jl_4', accountId: 'acc_2000', debit: 0, credit: 8400 },
    ],
  },
  {
    id: 'je_3',
    date: '2026-02-01',
    reference: 'JE-1003',
    memo: 'February SaaS subscriptions collected',
    lines: [
      { id: 'jl_5', accountId: 'acc_1000', debit: 28500, credit: 0 },
      { id: 'jl_6', accountId: 'acc_4000', debit: 0, credit: 28500 },
    ],
  },
  {
    id: 'je_4',
    date: '2026-02-14',
    reference: 'JE-1004',
    memo: 'Advisory retainer invoiced to Northwind',
    lines: [
      { id: 'jl_7', accountId: 'acc_1200', debit: 12000, credit: 0 },
      { id: 'jl_8', accountId: 'acc_4100', debit: 0, credit: 12000 },
    ],
  },
  {
    id: 'je_5',
    date: '2026-02-28',
    reference: 'JE-1005',
    memo: 'Monthly payroll, workspace rent, and cloud infrastructure',
    lines: [
      { id: 'jl_9', accountId: 'acc_5000', debit: 14200, credit: 0 },
      { id: 'jl_10', accountId: 'acc_5100', debit: 3200, credit: 0 },
      { id: 'jl_11', accountId: 'acc_5200', debit: 1850, credit: 0 },
      { id: 'jl_12', accountId: 'acc_1000', debit: 0, credit: 19250 },
    ],
  },
]

function isDebitNormal(type: AccountType): boolean {
  return type === 'Asset' || type === 'Expense'
}

function accountTone(type: AccountType): 'info' | 'warning' | 'neutral' | 'success' | 'danger' {
  switch (type) {
    case 'Asset':
      return 'info'
    case 'Liability':
      return 'warning'
    case 'Equity':
      return 'neutral'
    case 'Revenue':
      return 'success'
    case 'Expense':
      return 'danger'
  }
}

export default function AccountingApp() {
  const [accounts, setAccounts] = useAppState<Account[]>('finance-accounting', 'accounts', INITIAL_ACCOUNTS)
  const [entries, setEntries] = useAppState<JournalEntry[]>('finance-accounting', 'entries', INITIAL_ENTRIES)
  const [tab, setTab] = useState<TabId>('journal')

  // Journal Entry modal state
  const [jeOpen, setJeOpen] = useState(false)
  const [jeDate, setJeDate] = useState(todayIso)
  const [jeRef, setJeRef] = useState('')
  const [jeMemo, setJeMemo] = useState('')
  const [jeLines, setJeLines] = useState<{ id: string; accountId: string; debit: string; credit: string }[]>([])

  // Account modal state
  const [accOpen, setAccOpen] = useState(false)
  const [accCode, setAccCode] = useState('')
  const [accName, setAccName] = useState('')
  const [accType, setAccType] = useState<AccountType>('Asset')

  const accountMap = useMemo(() => {
    const map = new Map<string, Account>()
    for (const acc of accounts) map.set(acc.id, acc)
    return map
  }, [accounts])

  const ledger = useMemo(() => {
    const totals = new Map<string, { debit: number; credit: number }>()
    for (const acc of accounts) {
      totals.set(acc.id, { debit: 0, credit: 0 })
    }
    for (const entry of entries) {
      for (const line of entry.lines) {
        const prev = totals.get(line.accountId) ?? { debit: 0, credit: 0 }
        totals.set(line.accountId, {
          debit: prev.debit + line.debit,
          credit: prev.credit + line.credit,
        })
      }
    }

    const rows = [...accounts]
      .sort((a, b) => a.code.localeCompare(b.code))
      .map((account) => {
        const t = totals.get(account.id) ?? { debit: 0, credit: 0 }
        const rawDiff = t.debit - t.credit
        const normalBalance = isDebitNormal(account.type) ? rawDiff : -rawDiff
        return {
          account,
          totalDebit: t.debit,
          totalCredit: t.credit,
          endingDebit: rawDiff > 0 ? rawDiff : 0,
          endingCredit: rawDiff < 0 ? -rawDiff : 0,
          normalBalance,
        }
      })

    const trialDebit = rows.reduce((s, r) => s + r.endingDebit, 0)
    const trialCredit = rows.reduce((s, r) => s + r.endingCredit, 0)
    const assets = rows.filter((r) => r.account.type === 'Asset')
    const liabilities = rows.filter((r) => r.account.type === 'Liability')
    const equity = rows.filter((r) => r.account.type === 'Equity')
    const revenues = rows.filter((r) => r.account.type === 'Revenue')
    const expenses = rows.filter((r) => r.account.type === 'Expense')

    const totalAssets = assets.reduce((s, r) => s + r.normalBalance, 0)
    const totalLiabilities = liabilities.reduce((s, r) => s + r.normalBalance, 0)
    const totalEquity = equity.reduce((s, r) => s + r.normalBalance, 0)
    const totalRevenue = revenues.reduce((s, r) => s + r.normalBalance, 0)
    const totalExpenses = expenses.reduce((s, r) => s + r.normalBalance, 0)
    const netIncome = totalRevenue - totalExpenses
    const totalLiabilitiesAndEquity = totalLiabilities + totalEquity + netIncome

    return {
      rows,
      trialDebit,
      trialCredit,
      assets,
      liabilities,
      equity,
      revenues,
      expenses,
      totalAssets,
      totalLiabilities,
      totalEquity,
      totalRevenue,
      totalExpenses,
      netIncome,
      totalLiabilitiesAndEquity,
      isBalanced: Math.abs(totalAssets - totalLiabilitiesAndEquity) < 0.01,
    }
  }, [accounts, entries])

  function openNewJournal() {
    const firstId = accounts[0]?.id ?? ''
    const secondId = accounts[1]?.id ?? firstId
    setJeDate(todayIso())
    setJeRef(`JE-${1001 + entries.length}`)
    setJeMemo('')
    setJeLines([
      { id: uid('line'), accountId: firstId, debit: '', credit: '' },
      { id: uid('line'), accountId: secondId, debit: '', credit: '' },
    ])
    setJeOpen(true)
  }

  const draftTotals = useMemo(() => {
    const debit = jeLines.reduce((sum, l) => sum + (Number(l.debit) || 0), 0)
    const credit = jeLines.reduce((sum, l) => sum + (Number(l.credit) || 0), 0)
    const diff = Math.round((debit - credit) * 100) / 100
    return { debit, credit, diff, balanced: debit > 0 && Math.abs(diff) < 0.005 }
  }, [jeLines])

  function updateDraftLine(id: string, patch: Partial<{ accountId: string; debit: string; credit: string }>) {
    setJeLines((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)))
  }

  function submitJournal(e: React.FormEvent) {
    e.preventDefault()
    if (!draftTotals.balanced) {
      toast.error('Journal entry must be balanced: Total Debits must equal Total Credits.')
      return
    }
    const parsedLines: JournalLine[] = jeLines
      .map((l) => ({
        id: l.id,
        accountId: l.accountId,
        debit: Math.max(0, Number(l.debit) || 0),
        credit: Math.max(0, Number(l.credit) || 0),
      }))
      .filter((l) => l.accountId && (l.debit > 0 || l.credit > 0))

    if (parsedLines.length < 2) {
      toast.error('Add at least two non-zero lines to post a journal entry.')
      return
    }

    const nextEntry: JournalEntry = {
      id: uid('je'),
      date: jeDate || todayIso(),
      reference: jeRef.trim() || `JE-${1001 + entries.length}`,
      memo: jeMemo.trim() || 'Manual journal entry',
      lines: parsedLines,
    }
    setEntries((prev) => [nextEntry, ...prev])
    setJeOpen(false)
    toast.success(`Posted ${nextEntry.reference}`)
  }

  function deleteEntry(id: string) {
    setEntries((prev) => prev.filter((e) => e.id !== id))
    toast.success('Journal entry removed')
  }

  function submitAccount(e: React.FormEvent) {
    e.preventDefault()
    if (!accCode.trim() || !accName.trim()) {
      toast.error('Enter both an account code and name.')
      return
    }
    if (accounts.some((a) => a.code === accCode.trim())) {
      toast.error('An account with that code already exists.')
      return
    }
    const created: Account = {
      id: uid('acc'),
      code: accCode.trim(),
      name: accName.trim(),
      type: accType,
    }
    setAccounts((prev) => [...prev, created])
    setAccCode('')
    setAccName('')
    setAccType('Asset')
    setAccOpen(false)
    toast.success(`Added account ${created.code} ${created.name}`)
  }

  function exportCurrentCsv() {
    if (tab === 'journal') {
      const flatRows = entries.flatMap((entry) =>
        entry.lines.map((line) => {
          const acc = accountMap.get(line.accountId)
          return {
            date: entry.date,
            reference: entry.reference,
            memo: entry.memo,
            accountCode: acc?.code ?? '',
            accountName: acc?.name ?? 'Unknown',
            debit: line.debit,
            credit: line.credit,
          }
        }),
      )
      downloadCsv('accounting-journal.csv', ['date', 'reference', 'memo', 'accountCode', 'accountName', 'debit', 'credit'], flatRows)
    } else {
      const tbRows = ledger.rows.map((r) => ({
        code: r.account.code,
        name: r.account.name,
        type: r.account.type,
        endingDebit: r.endingDebit,
        endingCredit: r.endingCredit,
        balance: r.normalBalance,
      }))
      downloadCsv('accounting-trial-balance.csv', ['code', 'name', 'type', 'endingDebit', 'endingCredit', 'balance'], tbRows)
    }
    toast.success('Exported CSV')
  }

  return (
    <WorkspaceFrame
      title="Accounting"
      subtitle="Double-entry general ledger, trial balance, P&L, and balance sheet"
      actions={
        <>
          <Button type="button" variant="outline" size="sm" onClick={() => setAccOpen(true)}>
            <BookOpen className="size-3.5" /> Add Account
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={exportCurrentCsv}>
            <Download className="size-3.5" /> Export CSV
          </Button>
          <Button type="button" size="sm" onClick={openNewJournal}>
            <Plus className="size-3.5" /> New Journal Entry
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricTile label="Total Assets" value={formatMoney(ledger.totalAssets)} sub="Debit normal" />
        <MetricTile
          label="Net Income (P&L)"
          value={formatMoney(ledger.netIncome)}
          sub={
            ledger.totalRevenue > 0
              ? `${((ledger.netIncome / ledger.totalRevenue) * 100).toFixed(1)}% net margin`
              : 'No revenue yet'
          }
          tone={ledger.netIncome >= 0 ? 'positive' : 'danger'}
        />
        <MetricTile label="Total Revenue" value={formatMoney(ledger.totalRevenue)} tone="positive" />
        <MetricTile
          label="Books Status"
          value={ledger.isBalanced ? 'Balanced' : 'Unbalanced'}
          sub={`${entries.length} posted entries`}
          tone={ledger.isBalanced ? 'positive' : 'danger'}
        />
      </div>

      <div className="flex flex-wrap gap-1.5 border-b pb-3">
        {(
          [
            ['journal', 'Journal Entries'],
            ['trial-balance', 'Trial Balance'],
            ['income', 'Income Statement (P&L)'],
            ['balance-sheet', 'Balance Sheet'],
            ['accounts', 'Chart of Accounts'],
          ] as const
        ).map(([id, label]) => (
          <Button
            key={id}
            type="button"
            size="sm"
            variant={tab === id ? 'default' : 'outline'}
            onClick={() => setTab(id)}
          >
            {label}
          </Button>
        ))}
      </div>

      {tab === 'journal' && (
        <div className="flex flex-col gap-3">
          {entries.length === 0 ? (
            <div className="rounded-xl border bg-card p-10 text-center text-sm text-muted-foreground">
              No journal entries recorded yet.
            </div>
          ) : (
            entries.map((entry) => {
              const entryDebit = entry.lines.reduce((s, l) => s + l.debit, 0)
              return (
                <div key={entry.id} className="overflow-hidden rounded-xl border bg-card">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/30 px-4 py-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold">{entry.reference}</span>
                      <span className="text-xs text-muted-foreground">{entry.date}</span>
                      <span className="text-sm font-medium">{entry.memo}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-muted-foreground">
                        Total {formatMoney(entryDebit)}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label="Delete entry"
                        onClick={() => deleteEntry(entry.id)}
                      >
                        <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" />
                      </Button>
                    </div>
                  </div>
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-xs text-muted-foreground">
                        <th className="px-4 py-2 font-medium">Account</th>
                        <th className="px-4 py-2 text-right font-medium">Debit</th>
                        <th className="px-4 py-2 text-right font-medium">Credit</th>
                      </tr>
                    </thead>
                    <tbody>
                      {entry.lines.map((line) => {
                        const acc = accountMap.get(line.accountId)
                        return (
                          <tr key={line.id} className="border-b last:border-0">
                            <td className="px-4 py-2">
                              <span className="mr-2 font-mono text-xs text-muted-foreground">
                                {acc?.code ?? '—'}
                              </span>
                              <span className={line.credit > 0 ? 'pl-4 text-muted-foreground' : 'font-medium'}>
                                {acc?.name ?? 'Unknown Account'}
                              </span>
                            </td>
                            <td className="px-4 py-2 text-right font-mono">
                              {line.debit > 0 ? formatMoney(line.debit) : '—'}
                            </td>
                            <td className="px-4 py-2 text-right font-mono">
                              {line.credit > 0 ? formatMoney(line.credit) : '—'}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )
            })
          )}
        </div>
      )}

      {tab === 'trial-balance' && (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-left text-xs uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3 font-medium">Code</th>
                <th className="px-4 py-3 font-medium">Account</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 text-right font-medium">Debit Balance</th>
                <th className="px-4 py-3 text-right font-medium">Credit Balance</th>
              </tr>
            </thead>
            <tbody>
              {ledger.rows.map((r) => (
                <tr key={r.account.id} className="border-b last:border-0 hover:bg-muted/20">
                  <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">{r.account.code}</td>
                  <td className="px-4 py-2.5 font-medium">{r.account.name}</td>
                  <td className="px-4 py-2.5">
                    <StatusPill label={r.account.type} tone={accountTone(r.account.type)} />
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono">
                    {r.endingDebit > 0 ? formatMoney(r.endingDebit) : '—'}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono">
                    {r.endingCredit > 0 ? formatMoney(r.endingCredit) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 bg-muted/40 font-semibold">
                <td colSpan={3} className="px-4 py-3">
                  Totals
                </td>
                <td className="px-4 py-3 text-right font-mono">{formatMoney(ledger.trialDebit)}</td>
                <td className="px-4 py-3 text-right font-mono">{formatMoney(ledger.trialCredit)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {tab === 'income' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border bg-card p-5">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">Revenue</h2>
            <div className="flex flex-col gap-2">
              {ledger.revenues.map((r) => (
                <div key={r.account.id} className="flex items-center justify-between text-sm">
                  <span>
                    <span className="mr-2 font-mono text-xs text-muted-foreground">{r.account.code}</span>
                    {r.account.name}
                  </span>
                  <span className="font-mono font-medium">{formatMoney(r.normalBalance)}</span>
                </div>
              ))}
              <div className="mt-2 flex items-center justify-between border-t pt-2.5 font-semibold">
                <span>Total Revenue</span>
                <span className="font-mono text-emerald-600 dark:text-emerald-400">
                  {formatMoney(ledger.totalRevenue)}
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border bg-card p-5">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">Expenses</h2>
            <div className="flex flex-col gap-2">
              {ledger.expenses.map((r) => (
                <div key={r.account.id} className="flex items-center justify-between text-sm">
                  <span>
                    <span className="mr-2 font-mono text-xs text-muted-foreground">{r.account.code}</span>
                    {r.account.name}
                  </span>
                  <span className="font-mono font-medium">{formatMoney(r.normalBalance)}</span>
                </div>
              ))}
              <div className="mt-2 flex items-center justify-between border-t pt-2.5 font-semibold">
                <span>Total Expenses</span>
                <span className="font-mono text-destructive">{formatMoney(ledger.totalExpenses)}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border bg-card p-5 lg:col-span-2">
            <div>
              <p className="text-sm font-semibold">Net Income (Revenue − Expenses)</p>
              <p className="text-xs text-muted-foreground">Automatically flows into Retained Earnings on Balance Sheet</p>
            </div>
            <p
              className={`font-mono text-2xl font-bold ${
                ledger.netIncome >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-destructive'
              }`}
            >
              {formatMoney(ledger.netIncome)}
            </p>
          </div>
        </div>
      )}

      {tab === 'balance-sheet' && (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between rounded-xl border bg-muted/30 px-4 py-3 text-sm">
            <div className="flex items-center gap-2 font-medium">
              <Scale className="size-4" />
              <span>Accounting Equation: Assets = Liabilities + Equity</span>
            </div>
            <StatusPill
              label={ledger.isBalanced ? 'Balanced' : 'Out of Balance'}
              tone={ledger.isBalanced ? 'success' : 'danger'}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border bg-card p-5">
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">Assets</h2>
              <div className="flex flex-col gap-2">
                {ledger.assets.map((r) => (
                  <div key={r.account.id} className="flex items-center justify-between text-sm">
                    <span>
                      <span className="mr-2 font-mono text-xs text-muted-foreground">{r.account.code}</span>
                      {r.account.name}
                    </span>
                    <span className="font-mono">{formatMoney(r.normalBalance)}</span>
                  </div>
                ))}
                <div className="mt-3 flex items-center justify-between border-t pt-3 font-semibold">
                  <span>Total Assets</span>
                  <span className="font-mono">{formatMoney(ledger.totalAssets)}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-4 rounded-xl border bg-card p-5">
              <div>
                <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                  Liabilities
                </h2>
                <div className="flex flex-col gap-2">
                  {ledger.liabilities.map((r) => (
                    <div key={r.account.id} className="flex items-center justify-between text-sm">
                      <span>
                        <span className="mr-2 font-mono text-xs text-muted-foreground">{r.account.code}</span>
                        {r.account.name}
                      </span>
                      <span className="font-mono">{formatMoney(r.normalBalance)}</span>
                    </div>
                  ))}
                  <div className="flex items-center justify-between border-t pt-2 text-sm font-medium">
                    <span>Total Liabilities</span>
                    <span className="font-mono">{formatMoney(ledger.totalLiabilities)}</span>
                  </div>
                </div>
              </div>

              <div>
                <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">Equity</h2>
                <div className="flex flex-col gap-2">
                  {ledger.equity.map((r) => (
                    <div key={r.account.id} className="flex items-center justify-between text-sm">
                      <span>
                        <span className="mr-2 font-mono text-xs text-muted-foreground">{r.account.code}</span>
                        {r.account.name}
                      </span>
                      <span className="font-mono">{formatMoney(r.normalBalance)}</span>
                    </div>
                  ))}
                  <div className="flex items-center justify-between text-sm">
                    <span>Current Period Net Income</span>
                    <span className="font-mono">{formatMoney(ledger.netIncome)}</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between border-t pt-3 font-semibold">
                    <span>Total Liabilities & Equity</span>
                    <span className="font-mono">{formatMoney(ledger.totalLiabilitiesAndEquity)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'accounts' && (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-left text-xs uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3 font-medium">Code</th>
                <th className="px-4 py-3 font-medium">Account Name</th>
                <th className="px-4 py-3 font-medium">Category</th>
                <th className="px-4 py-3 font-medium">Normal Side</th>
                <th className="px-4 py-3 text-right font-medium">Current Balance</th>
              </tr>
            </thead>
            <tbody>
              {ledger.rows.map((r) => (
                <tr key={r.account.id} className="border-b last:border-0 hover:bg-muted/20">
                  <td className="px-4 py-2.5 font-mono text-xs">{r.account.code}</td>
                  <td className="px-4 py-2.5 font-medium">{r.account.name}</td>
                  <td className="px-4 py-2.5">
                    <StatusPill label={r.account.type} tone={accountTone(r.account.type)} />
                  </td>
                  <td className="px-4 py-2.5 text-muted-foreground">
                    {isDebitNormal(r.account.type) ? 'Debit' : 'Credit'}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono">{formatMoney(r.normalBalance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ModalSheet open={jeOpen} title="Compose Balanced Journal Entry" onClose={() => setJeOpen(false)}>
        <form className="flex flex-col gap-3" onSubmit={submitJournal}>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="je-date">Date</Label>
              <Input id="je-date" type="date" required value={jeDate} onChange={(e) => setJeDate(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="je-ref">Reference</Label>
              <Input
                id="je-ref"
                value={jeRef}
                onChange={(e) => setJeRef(e.target.value)}
                placeholder="JE-1006"
              />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="je-memo">Memo</Label>
            <Input
              id="je-memo"
              required
              value={jeMemo}
              onChange={(e) => setJeMemo(e.target.value)}
              placeholder="Describe the transaction..."
            />
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <Label>Journal Lines</Label>
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() =>
                  setJeLines((prev) => [
                    ...prev,
                    { id: uid('line'), accountId: accounts[0]?.id ?? '', debit: '', credit: '' },
                  ])
                }
              >
                <Plus className="size-3" /> Add Line
              </Button>
            </div>
            {jeLines.map((line) => (
              <div key={line.id} className="grid grid-cols-12 items-center gap-1.5">
                <select
                  aria-label="Account"
                  value={line.accountId}
                  onChange={(e) => updateDraftLine(line.id, { accountId: e.target.value })}
                  className="col-span-6 h-8 rounded-md border bg-background px-2 text-xs"
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.code} · {acc.name}
                    </option>
                  ))}
                </select>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Debit"
                  value={line.debit}
                  onChange={(e) => updateDraftLine(line.id, { debit: e.target.value, credit: e.target.value ? '' : line.credit })}
                  className="col-span-2 text-xs"
                />
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Credit"
                  value={line.credit}
                  onChange={(e) => updateDraftLine(line.id, { credit: e.target.value, debit: e.target.value ? '' : line.debit })}
                  className="col-span-3 text-xs"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  disabled={jeLines.length <= 2}
                  onClick={() => setJeLines((prev) => prev.filter((l) => l.id !== line.id))}
                  className="col-span-1"
                >
                  <Trash2 className="size-3" />
                </Button>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between rounded-lg border bg-muted/40 px-3 py-2 text-xs">
            <div className="flex gap-3 font-mono">
              <span>Dr: {formatMoney(draftTotals.debit)}</span>
              <span>Cr: {formatMoney(draftTotals.credit)}</span>
            </div>
            <div className="flex items-center gap-1 font-medium">
              {draftTotals.balanced ? (
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="size-3.5" /> Balanced
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-destructive">
                  <AlertCircle className="size-3.5" /> Diff {formatMoney(Math.abs(draftTotals.diff))}
                </span>
              )}
            </div>
          </div>

          <div className="mt-1 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setJeOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!draftTotals.balanced}>
              Post Journal Entry
            </Button>
          </div>
        </form>
      </ModalSheet>

      <ModalSheet open={accOpen} title="Add Account to Chart of Accounts" onClose={() => setAccOpen(false)}>
        <form className="flex flex-col gap-3" onSubmit={submitAccount}>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="acc-code">Account Code</Label>
              <Input
                id="acc-code"
                required
                value={accCode}
                onChange={(e) => setAccCode(e.target.value)}
                placeholder="5300"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="acc-type">Account Type</Label>
              <select
                id="acc-type"
                value={accType}
                onChange={(e) => setAccType(e.target.value as AccountType)}
                className="h-8 rounded-md border bg-background px-2.5 text-sm"
              >
                {ACCOUNT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="acc-name">Account Name</Label>
            <Input
              id="acc-name"
              required
              value={accName}
              onChange={(e) => setAccName(e.target.value)}
              placeholder="Marketing & Advertising"
            />
          </div>
          <div className="mt-1 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setAccOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Create Account</Button>
          </div>
        </form>
      </ModalSheet>
    </WorkspaceFrame>
  )
}
