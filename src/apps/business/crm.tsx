import { DataWorkspace } from '@/apps/_shared/data-workspace'
import type { DataWorkspaceConfig, WorkspaceRow } from '@/apps/_shared/data-workspace'
import { formatMoney } from '@/apps/_shared/export'

const STAGES = ['Lead', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost'] as const

const INITIAL_DEALS: WorkspaceRow[] = [
  {
    id: 'deal_1',
    name: 'Northwind Enterprise Rollout',
    company: 'Northwind Labs',
    contact: 'claire@northwindlabs.io',
    stage: 'Negotiation',
    value: 48000,
    probability: 75,
    closeDate: '2026-03-28',
    notes: 'Security questionnaire approved; redlining MSA.',
  },
  {
    id: 'deal_2',
    name: 'Meridian Fleet Analytics',
    company: 'Meridian Logistics',
    contact: 'd.patel@meridianlog.com',
    stage: 'Proposal',
    value: 32000,
    probability: 50,
    closeDate: '2026-04-12',
    notes: 'Sent tiered 2-year pricing proposal.',
  },
  {
    id: 'deal_3',
    name: 'Harbor Health Team Plan',
    company: 'Harbor Health Co.',
    contact: 'm.chen@harborhealth.org',
    stage: 'Qualified',
    value: 19500,
    probability: 30,
    closeDate: '2026-04-30',
    notes: 'Technical demo scheduled with VP of Ops.',
  },
  {
    id: 'deal_4',
    name: 'Solstice Annual Expansion',
    company: 'Solstice Commerce',
    contact: 'elena@solsticecommerce.co',
    stage: 'Won',
    value: 54000,
    probability: 100,
    closeDate: '2026-02-20',
    notes: 'Signed 12-month expansion for 120 seats.',
  },
  {
    id: 'deal_5',
    name: 'Kestrel Retail Pilot',
    company: 'Kestrel Retail Group',
    contact: 'ops@kestrelretail.com',
    stage: 'Lead',
    value: 15000,
    probability: 15,
    closeDate: '2026-05-15',
    notes: 'Inbound inquiry from product webinar.',
  },
  {
    id: 'deal_6',
    name: 'Vanguard Legacy Migration',
    company: 'Vanguard Freight',
    contact: 'it@vanguardfreight.net',
    stage: 'Lost',
    value: 26000,
    probability: 0,
    closeDate: '2026-02-10',
    notes: 'Deferred budget to Q4.',
  },
]

function weightedValue(row: WorkspaceRow): number {
  const stage = String(row.stage ?? '')
  if (stage === 'Lost') return 0
  const val = Number(row.value) || 0
  const prob = stage === 'Won' ? 100 : Math.min(100, Math.max(0, Number(row.probability) || 0))
  return (val * prob) / 100
}

const CRM_CONFIG: DataWorkspaceConfig = {
  slug: 'business-crm',
  title: 'CRM Pipeline',
  subtitle: 'Track deals across stages with weighted revenue forecasting',
  entityLabel: 'Deal',
  statusField: 'stage',
  statusOptions: STAGES,
  enableKanban: true,
  statusTone: (stage) => {
    switch (stage) {
      case 'Won':
        return 'success'
      case 'Lost':
        return 'danger'
      case 'Negotiation':
      case 'Proposal':
        return 'warning'
      case 'Qualified':
        return 'info'
      default:
        return 'neutral'
    }
  },
  metrics: [
    {
      label: 'Weighted Forecast',
      value: (rows) =>
        formatMoney(
          rows
            .filter((r) => r.stage !== 'Won' && r.stage !== 'Lost')
            .reduce((sum, r) => sum + weightedValue(r), 0),
        ),
      sub: (rows) => {
        const open = rows.filter((r) => r.stage !== 'Won' && r.stage !== 'Lost')
        return `${open.length} open deals weighted by %`
      },
      tone: 'positive',
    },
    {
      label: 'Open Pipeline',
      value: (rows) =>
        formatMoney(
          rows
            .filter((r) => r.stage !== 'Won' && r.stage !== 'Lost')
            .reduce((sum, r) => sum + (Number(r.value) || 0), 0),
        ),
      sub: () => 'Unweighted active deals',
    },
    {
      label: 'Closed Won',
      value: (rows) =>
        formatMoney(
          rows
            .filter((r) => r.stage === 'Won')
            .reduce((sum, r) => sum + (Number(r.value) || 0), 0),
        ),
      tone: 'positive',
    },
    {
      label: 'Win Rate',
      value: (rows) => {
        const won = rows.filter((r) => r.stage === 'Won').length
        const closed = rows.filter((r) => r.stage === 'Won' || r.stage === 'Lost').length
        return closed > 0 ? `${Math.round((won / closed) * 100)}%` : '—'
      },
      sub: (rows) => {
        const won = rows.filter((r) => r.stage === 'Won').length
        const lost = rows.filter((r) => r.stage === 'Lost').length
        return `${won} won · ${lost} lost`
      },
    },
  ],
  fields: [
    { key: 'name', label: 'Deal Name', type: 'text', required: true, placeholder: 'Acme Annual Plan' },
    { key: 'company', label: 'Company', type: 'text', required: true, placeholder: 'Acme Corp' },
    { key: 'contact', label: 'Contact Email', type: 'email', placeholder: 'buyer@acme.com' },
    { key: 'stage', label: 'Stage', type: 'select', options: STAGES },
    {
      key: 'value',
      label: 'Value ($)',
      type: 'number',
      required: true,
      format: (v) => formatMoney(Number(v) || 0),
    },
    {
      key: 'probability',
      label: 'Probability (%)',
      type: 'number',
      placeholder: '50',
      format: (v, row) => `${Number(v) || 0}% (${formatMoney(weightedValue(row))})`,
    },
    { key: 'closeDate', label: 'Expected Close', type: 'date' },
    { key: 'notes', label: 'Notes', type: 'textarea', showInTable: false, placeholder: 'Next steps and context...' },
  ],
  initialRows: INITIAL_DEALS,
}

export default function CrmApp() {
  return <DataWorkspace config={CRM_CONFIG} />
}
