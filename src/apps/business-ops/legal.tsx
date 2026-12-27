import { DataWorkspace, type DataWorkspaceConfig, type WorkspaceRow } from '@/apps/_shared/data-workspace'
import { formatMoney } from '@/apps/_shared/export'

const MATTER_STAGES = ['Open', 'Discovery', 'Trial', 'Settled', 'Closed'] as const
const PRACTICE_AREAS = ['Litigation', 'Corporate', 'Intellectual Property', 'Real Estate', 'Employment', 'Family'] as const

function billableFee(row: WorkspaceRow): number {
  return (Number(row.billableHours) || 0) * (Number(row.hourlyRate) || 0)
}

function addDaysIso(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

const CONFIG: DataWorkspaceConfig = {
  slug: 'legal-matters',
  title: 'Legal Matter Management',
  subtitle: 'Track cases, practice areas, billable hours & fees, trust retainer balances, and court deadlines.',
  entityLabel: 'Matter',
  statusField: 'stage',
  statusOptions: MATTER_STAGES,
  enableKanban: true,
  statusTone: (status) => {
    switch (status) {
      case 'Open':
        return 'info'
      case 'Discovery':
        return 'warning'
      case 'Trial':
        return 'danger'
      case 'Settled':
        return 'success'
      case 'Closed':
        return 'neutral'
      default:
        return 'neutral'
    }
  },
  fields: [
    { key: 'matterName', label: 'Matter / Case', type: 'text', required: true, placeholder: '2026-0412 Acme Corp v. Apex' },
    { key: 'client', label: 'Client', type: 'text', required: true, placeholder: 'Acme Holdings LLC' },
    { key: 'practiceArea', label: 'Practice Area', type: 'select', options: PRACTICE_AREAS, required: true },
    { key: 'stage', label: 'Stage', type: 'select', options: MATTER_STAGES, required: true },
    {
      key: 'billableHours',
      label: 'Billable Hrs / Fees',
      type: 'number',
      format: (v, row) => `${Number(v) || 0}h (${formatMoney(billableFee(row))})`,
    },
    {
      key: 'hourlyRate',
      label: 'Rate ($/hr)',
      type: 'number',
      format: (v) => `${formatMoney(Number(v) || 0)}/hr`,
    },
    {
      key: 'trustRetainer',
      label: 'Trust Retainer ($)',
      type: 'number',
      format: (v) => formatMoney(Number(v) || 0),
    },
    { key: 'nextDeadline', label: 'Next Court Deadline', type: 'date', required: true },
    { key: 'notes', label: 'Case Notes', type: 'textarea', showInTable: false, placeholder: 'Opposing counsel, docket number, key filings...' },
  ],
  metrics: [
    {
      label: 'Active Matters',
      value: (rows) => rows.filter((r) => r.stage !== 'Closed' && r.stage !== 'Settled').length,
      sub: (rows) => `${rows.length} total matters`,
    },
    {
      label: 'Total Billable Fees',
      value: (rows) => formatMoney(rows.reduce((sum, r) => sum + billableFee(r), 0)),
      sub: (rows) => `${rows.reduce((sum, r) => sum + (Number(r.billableHours) || 0), 0).toFixed(1)} billable hrs`,
      tone: 'positive',
    },
    {
      label: 'Trust Retainer Held',
      value: (rows) => formatMoney(rows.reduce((sum, r) => sum + (Number(r.trustRetainer) || 0), 0)),
      sub: () => 'Client IOLTA trust balances',
    },
    {
      label: 'Deadlines (Next 14d)',
      value: (rows) => {
        const now = Date.now()
        const limit = now + 14 * 86_400_000
        return rows.filter((r) => {
          if (r.stage === 'Closed' || r.stage === 'Settled') return false
          const t = Date.parse(String(r.nextDeadline ?? ''))
          return Number.isFinite(t) && t >= now - 86_400_000 && t <= limit
        }).length
      },
      sub: () => 'Active filings due soon',
      tone: 'warning',
    },
  ],
  initialRows: [
    {
      id: 'mat_1',
      matterName: '2026-0118 Meridian IP Licensing Dispute',
      client: 'Meridian Labs Inc.',
      practiceArea: 'Intellectual Property',
      stage: 'Discovery',
      billableHours: 34.5,
      hourlyRate: 450,
      trustRetainer: 25000,
      nextDeadline: addDaysIso(6),
      notes: 'Interrogatory responses due; expert witness retained.',
    },
    {
      id: 'mat_2',
      matterName: '2026-0142 Harbor Commercial Lease Acquisition',
      client: 'Bluewater Properties',
      practiceArea: 'Real Estate',
      stage: 'Open',
      billableHours: 12,
      hourlyRate: 390,
      trustRetainer: 10000,
      nextDeadline: addDaysIso(12),
      notes: 'Title review and environmental addendum pending.',
    },
    {
      id: 'mat_3',
      matterName: '2025-0891 Vance v. Northbridge Logistics',
      client: 'R. Vance',
      practiceArea: 'Employment',
      stage: 'Trial',
      billableHours: 68,
      hourlyRate: 425,
      trustRetainer: 18500,
      nextDeadline: addDaysIso(3),
      notes: 'Pre-trial conference brief filed in Superior Court.',
    },
    {
      id: 'mat_4',
      matterName: '2025-0740 Series A Preferred Financing',
      client: 'Kestrel Robotics',
      practiceArea: 'Corporate',
      stage: 'Settled',
      billableHours: 29,
      hourlyRate: 475,
      trustRetainer: 5000,
      nextDeadline: addDaysIso(30),
      notes: 'Closing binder delivered to board.',
    },
  ],
}

export default function LegalApp() {
  return <DataWorkspace config={CONFIG} />
}
