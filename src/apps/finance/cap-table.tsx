import { Calculator, Download, PieChart, Plus, Sparkles, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { MetricTile, ModalSheet, StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { downloadCsv, formatMoney, todayIso, uid } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState } from '@/lib/use-app-state'

type ShareClass = 'Common' | 'Seed Preferred' | 'Option Pool' | 'SAFE'

interface Shareholder {
  id: string
  name: string
  role: string
  shareClass: ShareClass
  shares: number
  invested: number
  grantDate: string
}

const SHARE_CLASSES: readonly ShareClass[] = ['Common', 'Seed Preferred', 'Option Pool', 'SAFE']

const INITIAL_HOLDERS: Shareholder[] = [
  {
    id: 'sh_1',
    name: 'Elena Rostova',
    role: 'Co-Founder & CEO',
    shareClass: 'Common',
    shares: 4200000,
    invested: 420,
    grantDate: '2024-06-01',
  },
  {
    id: 'sh_2',
    name: 'Marcus Vance',
    role: 'Co-Founder & CTO',
    shareClass: 'Common',
    shares: 3800000,
    invested: 380,
    grantDate: '2024-06-01',
  },
  {
    id: 'sh_3',
    name: 'Redwood Seed Ventures',
    role: 'Lead Seed Investor',
    shareClass: 'Seed Preferred',
    shares: 1200000,
    invested: 1500000,
    grantDate: '2025-03-15',
  },
  {
    id: 'sh_4',
    name: 'Operator Angel Syndicate',
    role: 'Seed Investor',
    shareClass: 'Seed Preferred',
    shares: 300000,
    invested: 375000,
    grantDate: '2025-03-15',
  },
  {
    id: 'sh_5',
    name: '2025 Equity Incentive Plan',
    role: 'Unallocated Pool',
    shareClass: 'Option Pool',
    shares: 500000,
    invested: 0,
    grantDate: '2025-03-15',
  },
]

function classTone(sc: ShareClass): 'info' | 'success' | 'warning' | 'neutral' {
  switch (sc) {
    case 'Common':
      return 'info'
    case 'Seed Preferred':
      return 'success'
    case 'Option Pool':
      return 'warning'
    case 'SAFE':
      return 'neutral'
  }
}

export default function CapTableApp() {
  const [holders, setHolders] = useAppState<Shareholder[]>('finance-cap-table', 'holders', INITIAL_HOLDERS)
  const [currentValuation, setCurrentValuation] = useAppState<number>('finance-cap-table', 'valuation', 12500000)
  const [tab, setTab] = useState<'table' | 'simulator'>('table')

  // Round Simulator inputs
  const [simRoundName, setSimRoundName] = useState('Series A Lead')
  const [simPreMoney, setSimPreMoney] = useState('20000000')
  const [simInvestment, setSimInvestment] = useState('5000000')
  const [simPoolRefreshPct, setSimPoolRefreshPct] = useState('10')

  // Add/Edit Shareholder modal
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [role, setRole] = useState('')
  const [shareClass, setShareClass] = useState<ShareClass>('Common')
  const [shares, setShares] = useState('')
  const [invested, setInvested] = useState('')
  const [grantDate, setGrantDate] = useState(todayIso)

  const summary = useMemo(() => {
    const totalShares = holders.reduce((s, h) => s + h.shares, 0)
    const totalInvested = holders.reduce((s, h) => s + h.invested, 0)
    const pricePerShare = totalShares > 0 ? currentValuation / totalShares : 0

    const byClass = SHARE_CLASSES.map((sc) => {
      const classShares = holders.filter((h) => h.shareClass === sc).reduce((s, h) => s + h.shares, 0)
      return {
        shareClass: sc,
        shares: classShares,
        pct: totalShares > 0 ? (classShares / totalShares) * 100 : 0,
      }
    }).filter((c) => c.shares > 0)

    return { totalShares, totalInvested, pricePerShare, byClass }
  }, [currentValuation, holders])

  const simulation = useMemo(() => {
    const preMoney = Math.max(0, Number(simPreMoney) || 0)
    const newInvest = Math.max(0, Number(simInvestment) || 0)
    const targetPoolPct = Math.min(40, Math.max(0, Number(simPoolRefreshPct) || 0))
    const postMoney = preMoney + newInvest
    const existingShares = Math.max(1, summary.totalShares)
    const existingPoolShares = holders
      .filter((h) => h.shareClass === 'Option Pool')
      .reduce((s, h) => s + h.shares, 0)

    // Standard VC pre-money option pool shuffle:
    // Post-money investor pct = newInvest / postMoney
    // Existing holders + pool refresh share (1 - investorPct) of post-money,
    // while targetPoolPct of post-money is reserved for the option pool.
    const investorFrac = postMoney > 0 ? newInvest / postMoney : 0
    const targetPoolFrac = targetPoolPct / 100
    const nonPoolExisting = existingShares - existingPoolShares
    const existingNonPoolPostFrac = Math.max(0.01, 1 - investorFrac - targetPoolFrac)
    const totalPostShares = Math.round(nonPoolExisting / existingNonPoolPostFrac)
    const desiredTotalPoolShares = Math.round(totalPostShares * targetPoolFrac)
    const poolRefreshShares = Math.max(0, desiredTotalPoolShares - existingPoolShares)
    const preRoundWithPoolShares = existingShares + poolRefreshShares
    const newSharePrice = preRoundWithPoolShares > 0 ? preMoney / preRoundWithPoolShares : 0
    const newInvestorShares = newSharePrice > 0 ? Math.round(newInvest / newSharePrice) : 0
    const actualPostShares = existingShares + poolRefreshShares + newInvestorShares

    const rows = holders.map((h) => {
      const prePct = (h.shares / existingShares) * 100
      const postPct = actualPostShares > 0 ? (h.shares / actualPostShares) * 100 : 0
      return {
        id: h.id,
        name: h.name,
        shareClass: h.shareClass,
        shares: h.shares,
        prePct,
        postPct,
        dilution: postPct - prePct,
        preValue: (prePct / 100) * preMoney,
        postValue: (postPct / 100) * postMoney,
      }
    })

    return {
      preMoney,
      newInvest,
      postMoney,
      newSharePrice,
      poolRefreshShares,
      newInvestorShares,
      actualPostShares,
      investorPct: actualPostShares > 0 ? (newInvestorShares / actualPostShares) * 100 : 0,
      poolRefreshPct: actualPostShares > 0 ? (poolRefreshShares / actualPostShares) * 100 : 0,
      rows,
    }
  }, [holders, simInvestment, simPoolRefreshPct, simPreMoney, summary.totalShares])

  function openNew() {
    setEditingId(null)
    setName('')
    setRole('')
    setShareClass('Common')
    setShares('')
    setInvested('0')
    setGrantDate(todayIso())
    setModalOpen(true)
  }

  function openEdit(h: Shareholder) {
    setEditingId(h.id)
    setName(h.name)
    setRole(h.role)
    setShareClass(h.shareClass)
    setShares(String(h.shares))
    setInvested(String(h.invested))
    setGrantDate(h.grantDate)
    setModalOpen(true)
  }

  function saveHolder(e: React.FormEvent) {
    e.preventDefault()
    const numShares = Math.round(Number(shares) || 0)
    if (!name.trim() || numShares <= 0) {
      toast.error('Enter a shareholder name and positive share count.')
      return
    }
    const next: Shareholder = {
      id: editingId ?? uid('sh'),
      name: name.trim(),
      role: role.trim() || 'Shareholder',
      shareClass,
      shares: numShares,
      invested: Math.max(0, Number(invested) || 0),
      grantDate: grantDate || todayIso(),
    }
    setHolders((prev) => (editingId ? prev.map((x) => (x.id === editingId ? next : x)) : [...prev, next]))
    setModalOpen(false)
    toast.success(editingId ? 'Shareholder updated' : 'Shareholder added')
  }

  function removeHolder(id: string) {
    setHolders((prev) => prev.filter((x) => x.id !== id))
    toast.success('Shareholder removed')
  }

  function commitSimulatedRound() {
    if (simulation.newInvestorShares <= 0) {
      toast.error('Enter a valid pre-money valuation and investment amount first.')
      return
    }
    const additions: Shareholder[] = []
    if (simulation.poolRefreshShares > 0) {
      additions.push({
        id: uid('sh'),
        name: 'Option Pool Refresh',
        role: 'New Round Pool Top-Up',
        shareClass: 'Option Pool',
        shares: simulation.poolRefreshShares,
        invested: 0,
        grantDate: todayIso(),
      })
    }
    additions.push({
      id: uid('sh'),
      name: simRoundName.trim() || 'New Round Investor',
      role: 'New Preferred Investor',
      shareClass: 'Seed Preferred',
      shares: simulation.newInvestorShares,
      invested: simulation.newInvest,
      grantDate: todayIso(),
    })
    setHolders((prev) => [...prev, ...additions])
    setCurrentValuation(simulation.postMoney)
    setTab('table')
    toast.success(`Applied ${simRoundName} at ${formatMoney(simulation.postMoney)} post-money`)
  }

  function exportCsv() {
    downloadCsv(
      'cap-table.csv',
      ['name', 'role', 'shareClass', 'shares', 'ownershipPct', 'invested', 'impliedValue', 'grantDate'],
      holders.map((h) => {
        const pct = summary.totalShares > 0 ? (h.shares / summary.totalShares) * 100 : 0
        return {
          name: h.name,
          role: h.role,
          shareClass: h.shareClass,
          shares: h.shares,
          ownershipPct: `${pct.toFixed(2)}%`,
          invested: h.invested.toFixed(2),
          impliedValue: ((pct / 100) * currentValuation).toFixed(2),
          grantDate: h.grantDate,
        }
      }),
    )
    toast.success('Exported cap table CSV')
  }

  return (
    <WorkspaceFrame
      title="Cap Table"
      subtitle="Track equity ownership, share classes, and model funding round dilution"
      actions={
        <>
          <Button type="button" variant="outline" size="sm" onClick={exportCsv}>
            <Download className="size-3.5" /> Export CSV
          </Button>
          <Button type="button" size="sm" onClick={openNew}>
            <Plus className="size-3.5" /> Add Stakeholder
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricTile
          label="Fully Diluted Shares"
          value={summary.totalShares.toLocaleString()}
          sub={`${holders.length} stakeholders`}
        />
        <MetricTile label="Current Valuation" value={formatMoney(currentValuation)} tone="positive" />
        <MetricTile
          label="Implied Share Price"
          value={`$${summary.pricePerShare.toFixed(4)}`}
          sub="Per fully diluted share"
        />
        <MetricTile label="Total Capital Raised" value={formatMoney(summary.totalInvested)} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
        <div className="flex gap-1.5">
          <Button
            type="button"
            size="sm"
            variant={tab === 'table' ? 'default' : 'outline'}
            onClick={() => setTab('table')}
          >
            <PieChart className="size-3.5" /> Ownership Table
          </Button>
          <Button
            type="button"
            size="sm"
            variant={tab === 'simulator' ? 'default' : 'outline'}
            onClick={() => setTab('simulator')}
          >
            <Calculator className="size-3.5" /> New Funding Round Simulator
          </Button>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <Label htmlFor="val-input" className="text-muted-foreground">
            Current Valuation ($)
          </Label>
          <Input
            id="val-input"
            type="number"
            min="0"
            step="100000"
            value={currentValuation}
            onChange={(e) => setCurrentValuation(Math.max(0, Number(e.target.value) || 0))}
            className="w-36 font-mono text-xs"
          />
        </div>
      </div>

      {tab === 'table' ? (
        <>
          <div className="rounded-xl border bg-card p-4">
            <div className="mb-2 flex items-center justify-between text-xs font-medium">
              <span>Share Class Breakdown</span>
              <span className="text-muted-foreground">100% Fully Diluted</span>
            </div>
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted">
              {summary.byClass.map((c) => {
                const bg =
                  c.shareClass === 'Common'
                    ? 'bg-blue-500'
                    : c.shareClass === 'Seed Preferred'
                      ? 'bg-emerald-500'
                      : c.shareClass === 'Option Pool'
                        ? 'bg-amber-500'
                        : 'bg-purple-500'
                return <div key={c.shareClass} className={bg} style={{ width: `${c.pct}%` }} />
              })}
            </div>
            <div className="mt-2.5 flex flex-wrap gap-4 text-xs">
              {summary.byClass.map((c) => (
                <div key={c.shareClass} className="flex items-center gap-1.5">
                  <StatusPill label={c.shareClass} tone={classTone(c.shareClass)} />
                  <span className="font-mono font-medium">{c.pct.toFixed(2)}%</span>
                  <span className="text-muted-foreground">({c.shares.toLocaleString()})</span>
                </div>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border bg-card">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-left text-xs uppercase tracking-wider text-muted-foreground">
                  <th className="px-4 py-3 font-medium">Stakeholder</th>
                  <th className="px-4 py-3 font-medium">Share Class</th>
                  <th className="px-4 py-3 text-right font-medium">Shares</th>
                  <th className="px-4 py-3 text-right font-medium">Ownership %</th>
                  <th className="px-4 py-3 text-right font-medium">Invested</th>
                  <th className="px-4 py-3 text-right font-medium">Implied Value</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {holders.map((h) => {
                  const pct = summary.totalShares > 0 ? (h.shares / summary.totalShares) * 100 : 0
                  const val = (pct / 100) * currentValuation
                  return (
                    <tr key={h.id} className="border-b last:border-0 hover:bg-muted/20">
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => openEdit(h)}
                          className="font-medium hover:text-primary hover:underline"
                        >
                          {h.name}
                        </button>
                        <p className="text-xs text-muted-foreground">
                          {h.role} · Granted {h.grantDate}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <StatusPill label={h.shareClass} tone={classTone(h.shareClass)} />
                      </td>
                      <td className="px-4 py-3 text-right font-mono">{h.shares.toLocaleString()}</td>
                      <td className="px-4 py-3 text-right font-mono font-semibold">{pct.toFixed(2)}%</td>
                      <td className="px-4 py-3 text-right font-mono text-muted-foreground">
                        {formatMoney(h.invested)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-medium">{formatMoney(val)}</td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          aria-label="Remove stakeholder"
                          onClick={() => removeHolder(h.id)}
                        >
                          <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" />
                        </Button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sim-name">New Investor / Round</Label>
              <Input
                id="sim-name"
                value={simRoundName}
                onChange={(e) => setSimRoundName(e.target.value)}
                placeholder="Series A Lead"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sim-pre">Pre-Money Valuation ($)</Label>
              <Input
                id="sim-pre"
                type="number"
                min="0"
                step="500000"
                value={simPreMoney}
                onChange={(e) => setSimPreMoney(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sim-inv">New Investment ($)</Label>
              <Input
                id="sim-inv"
                type="number"
                min="0"
                step="250000"
                value={simInvestment}
                onChange={(e) => setSimInvestment(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sim-pool">Target Post-Money Pool (%)</Label>
              <Input
                id="sim-pool"
                type="number"
                min="0"
                max="40"
                step="0.5"
                value={simPoolRefreshPct}
                onChange={(e) => setSimPoolRefreshPct(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <MetricTile label="Post-Money Valuation" value={formatMoney(simulation.postMoney)} tone="positive" />
            <MetricTile
              label="Round Share Price"
              value={`$${simulation.newSharePrice.toFixed(4)}`}
              sub={`${simulation.newInvestorShares.toLocaleString()} new shares`}
            />
            <MetricTile
              label="New Investor Ownership"
              value={`${simulation.investorPct.toFixed(2)}%`}
              tone="warning"
            />
            <MetricTile
              label="Pool Refresh Issued"
              value={simulation.poolRefreshShares.toLocaleString()}
              sub={`+${simulation.poolRefreshPct.toFixed(2)}% post-money`}
            />
          </div>

          <div className="overflow-x-auto rounded-xl border bg-card">
            <div className="flex items-center justify-between border-b bg-muted/30 px-4 py-3">
              <div>
                <h3 className="text-sm font-semibold">Live Post-Money Dilution Preview</h3>
                <p className="text-xs text-muted-foreground">
                  Total post-round shares: {simulation.actualPostShares.toLocaleString()}
                </p>
              </div>
              <Button type="button" size="sm" onClick={commitSimulatedRound}>
                <Sparkles className="size-3.5" /> Apply Round to Cap Table
              </Button>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-left text-xs uppercase tracking-wider text-muted-foreground">
                  <th className="px-4 py-2.5 font-medium">Stakeholder</th>
                  <th className="px-4 py-2.5 text-right font-medium">Pre-Round %</th>
                  <th className="px-4 py-2.5 text-right font-medium">Post-Round %</th>
                  <th className="px-4 py-2.5 text-right font-medium">Dilution</th>
                  <th className="px-4 py-2.5 text-right font-medium">Post-Money Value</th>
                </tr>
              </thead>
              <tbody>
                {simulation.rows.map((r) => (
                  <tr key={r.id} className="border-b hover:bg-muted/20">
                    <td className="px-4 py-2.5 font-medium">{r.name}</td>
                    <td className="px-4 py-2.5 text-right font-mono">{r.prePct.toFixed(2)}%</td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold">{r.postPct.toFixed(2)}%</td>
                    <td className="px-4 py-2.5 text-right font-mono text-amber-600 dark:text-amber-400">
                      {r.dilution.toFixed(2)}%
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono">{formatMoney(r.postValue)}</td>
                  </tr>
                ))}
                {simulation.poolRefreshShares > 0 && (
                  <tr className="border-b bg-amber-500/5">
                    <td className="px-4 py-2.5 font-medium">Option Pool Refresh (New)</td>
                    <td className="px-4 py-2.5 text-right font-mono">0.00%</td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold">
                      {simulation.poolRefreshPct.toFixed(2)}%
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-emerald-600 dark:text-emerald-400">
                      +{simulation.poolRefreshPct.toFixed(2)}%
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono">
                      {formatMoney((simulation.poolRefreshPct / 100) * simulation.postMoney)}
                    </td>
                  </tr>
                )}
                <tr className="bg-emerald-500/5 font-semibold">
                  <td className="px-4 py-2.5">{simRoundName || 'New Investor'} (New)</td>
                  <td className="px-4 py-2.5 text-right font-mono">0.00%</td>
                  <td className="px-4 py-2.5 text-right font-mono">{simulation.investorPct.toFixed(2)}%</td>
                  <td className="px-4 py-2.5 text-right font-mono text-emerald-600 dark:text-emerald-400">
                    +{simulation.investorPct.toFixed(2)}%
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono">{formatMoney(simulation.newInvest)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ModalSheet
        open={modalOpen}
        title={editingId ? 'Edit Stakeholder' : 'Add Stakeholder'}
        onClose={() => setModalOpen(false)}
      >
        <form className="flex flex-col gap-3" onSubmit={saveHolder}>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sh-name">Name</Label>
              <Input id="sh-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Jane Doe" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sh-role">Role / Title</Label>
              <Input id="sh-role" value={role} onChange={(e) => setRole(e.target.value)} placeholder="Founder, Investor..." />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sh-class">Share Class</Label>
              <select
                id="sh-class"
                value={shareClass}
                onChange={(e) => setShareClass(e.target.value as ShareClass)}
                className="h-8 rounded-md border bg-background px-2.5 text-sm"
              >
                {SHARE_CLASSES.map((sc) => (
                  <option key={sc} value={sc}>
                    {sc}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sh-date">Grant Date</Label>
              <Input id="sh-date" type="date" value={grantDate} onChange={(e) => setGrantDate(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sh-shares">Shares</Label>
              <Input id="sh-shares" type="number" min="1" required value={shares} onChange={(e) => setShares(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sh-inv">Amount Invested ($)</Label>
              <Input id="sh-inv" type="number" min="0" step="0.01" value={invested} onChange={(e) => setInvested(e.target.value)} />
            </div>
          </div>
          <div className="mt-1 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Stakeholder</Button>
          </div>
        </form>
      </ModalSheet>
    </WorkspaceFrame>
  )
}
