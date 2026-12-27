import { BookOpen, Copy, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { DataWorkspace } from '@/apps/_shared/data-workspace'
import type { DataWorkspaceConfig, WorkspaceRow } from '@/apps/_shared/data-workspace'
import { formatMoney } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'

const CONTRACT_STATUSES = ['Draft', 'In Review', 'Active', 'Expiring Soon', 'Expired'] as const

const INITIAL_CONTRACTS: WorkspaceRow[] = [
  {
    id: 'ctr_1',
    title: 'Master Services Agreement — Northwind',
    counterparty: 'Northwind Labs Inc.',
    type: 'MSA',
    annualValue: 72000,
    renewalDate: '2026-04-15',
    owner: 'Elena Rostova',
    status: 'Expiring Soon',
    notes: '60-day opt-out notice window open.',
  },
  {
    id: 'ctr_2',
    title: 'Cloud Infrastructure Order Form',
    counterparty: 'Stratus Cloud Systems',
    type: 'Vendor',
    annualValue: 36000,
    renewalDate: '2026-11-01',
    owner: 'Marcus Vance',
    status: 'Active',
    notes: 'Includes 99.95% SLA uptime credit schedule.',
  },
  {
    id: 'ctr_3',
    title: 'Enterprise SaaS License — Meridian',
    counterparty: 'Meridian Logistics LLC',
    type: 'Customer',
    annualValue: 48500,
    renewalDate: '2026-09-30',
    owner: 'Elena Rostova',
    status: 'Active',
    notes: 'Auto-renews annually with 5% uplift cap.',
  },
  {
    id: 'ctr_4',
    title: 'Mutual NDA & Data Processing Addendum',
    counterparty: 'Harbor Health Co.',
    type: 'NDA / DPA',
    annualValue: 0,
    renewalDate: '2026-05-01',
    owner: 'Legal Ops',
    status: 'In Review',
    notes: 'Waiting on counterparty privacy counsel sign-off.',
  },
  {
    id: 'ctr_5',
    title: 'Office Sublease Agreement — Suite 400',
    counterparty: 'Downtown Properties LP',
    type: 'Lease',
    annualValue: 38400,
    renewalDate: '2026-01-31',
    owner: 'Finance',
    status: 'Expired',
    notes: 'Converted to month-to-month pending new headquarters.',
  },
  {
    id: 'ctr_6',
    title: 'Design Retainer SOW Q2',
    counterparty: 'Studio Kestrel',
    type: 'Vendor',
    annualValue: 24000,
    renewalDate: '2026-07-01',
    owner: 'Product',
    status: 'Draft',
    notes: 'Pending final deliverable milestones.',
  },
]

const CLAUSE_LIBRARY: readonly { id: string; title: string; category: string; text: string }[] = [
  {
    id: 'cl_1',
    title: 'Mutual Confidentiality (NDA)',
    category: 'Confidentiality',
    text: 'Each party agrees to keep strictly confidential all non-public technical, commercial, and financial information disclosed by the other party and to use such information solely for performing its obligations under this Agreement for a period of three (3) years.',
  },
  {
    id: 'cl_2',
    title: 'Limitation of Liability (12-Month Cap)',
    category: 'Liability',
    text: 'Except for breaches of confidentiality or payment obligations, neither party shall be liable for indirect, incidental, or consequential damages, and each party’s aggregate liability shall not exceed the fees paid or payable in the twelve (12) months preceding the claim.',
  },
  {
    id: 'cl_3',
    title: 'Auto-Renewal & 30-Day Notice',
    category: 'Renewal',
    text: 'This Agreement shall automatically renew for successive one-year terms unless either party delivers written notice of non-renewal at least thirty (30) days prior to the end of the then-current term.',
  },
  {
    id: 'cl_4',
    title: 'Payment Terms (Net 30)',
    category: 'Commercial',
    text: 'All undisputed invoices are due and payable within thirty (30) calendar days of the invoice date. Past-due balances may accrue interest at 1.5% per month or the maximum rate permitted by law.',
  },
  {
    id: 'cl_5',
    title: 'Intellectual Property Ownership',
    category: 'IP',
    text: 'Each party retains all right, title, and interest in its pre-existing intellectual property. Upon full payment of applicable fees, Customer owns all bespoke deliverables created exclusively for Customer under the Statement of Work.',
  },
]

export default function ContractsApp() {
  const [drawerOpen, setDrawerOpen] = useState(false)

  function copyClause(title: string, text: string) {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(
        () => toast.success(`Copied "${title}" to clipboard`),
        () => toast.error('Could not access clipboard'),
      )
    } else {
      toast.info(title)
    }
  }

  const config: DataWorkspaceConfig = useMemo(
    () => ({
      slug: 'business-contracts',
      title: 'Contracts',
      subtitle: 'Central contract repository, renewal watch, and reusable clause library',
      entityLabel: 'Contract',
      statusField: 'status',
      statusOptions: CONTRACT_STATUSES,
      statusTone: (status) => {
        switch (status) {
          case 'Active':
            return 'success'
          case 'Expiring Soon':
            return 'warning'
          case 'Expired':
            return 'danger'
          case 'In Review':
            return 'info'
          default:
            return 'neutral'
        }
      },
      extraToolbar: (
        <Button type="button" variant="outline" size="sm" onClick={() => setDrawerOpen((v) => !v)}>
          <BookOpen className="size-3.5" /> Clause Library
        </Button>
      ),
      metrics: [
        {
          label: 'Active Contract Value',
          value: (rows) =>
            formatMoney(
              rows
                .filter((r) => r.status === 'Active' || r.status === 'Expiring Soon')
                .reduce((s, r) => s + (Number(r.annualValue) || 0), 0),
            ),
          sub: (rows) => `${rows.filter((r) => r.status === 'Active' || r.status === 'Expiring Soon').length} live agreements`,
          tone: 'positive',
        },
        {
          label: 'Renewal Watch',
          value: (rows) => rows.filter((r) => r.status === 'Expiring Soon').length,
          sub: (rows) =>
            formatMoney(
              rows
                .filter((r) => r.status === 'Expiring Soon')
                .reduce((s, r) => s + (Number(r.annualValue) || 0), 0),
            ),
          tone: 'warning',
        },
        {
          label: 'In Review / Draft',
          value: (rows) => rows.filter((r) => r.status === 'In Review' || r.status === 'Draft').length,
          sub: () => 'Pending signature',
        },
        {
          label: 'Expired',
          value: (rows) => rows.filter((r) => r.status === 'Expired').length,
          tone: 'danger',
        },
      ],
      fields: [
        { key: 'title', label: 'Agreement Title', type: 'text', required: true, placeholder: 'Enterprise MSA' },
        { key: 'counterparty', label: 'Counterparty', type: 'text', required: true, placeholder: 'Acme Corp' },
        { key: 'type', label: 'Type', type: 'select', options: ['Customer', 'Vendor', 'MSA', 'NDA / DPA', 'Lease', 'Employment'] },
        {
          key: 'annualValue',
          label: 'Annual Value ($)',
          type: 'number',
          format: (v) => formatMoney(Number(v) || 0),
        },
        { key: 'renewalDate', label: 'Renewal Date', type: 'date' },
        { key: 'owner', label: 'Owner', type: 'text', placeholder: 'Legal / Account Owner' },
        { key: 'status', label: 'Status', type: 'select', options: CONTRACT_STATUSES },
        { key: 'notes', label: 'Key Terms & Notes', type: 'textarea', showInTable: false },
      ],
      initialRows: INITIAL_CONTRACTS,
    }),
    [],
  )

  return (
    <div className="relative flex flex-1 flex-col">
      <DataWorkspace config={config} />

      {drawerOpen && (
        <div className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l bg-card shadow-2xl">
          <div className="flex items-center justify-between border-b px-5 py-4">
            <div>
              <h2 className="text-base font-semibold">Standard Clause Library</h2>
              <p className="text-xs text-muted-foreground">Click copy to insert approved legal language</p>
            </div>
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Close drawer" onClick={() => setDrawerOpen(false)}>
              <X className="size-4" />
            </Button>
          </div>
          <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-4">
            {CLAUSE_LIBRARY.map((clause) => (
              <div key={clause.id} className="rounded-xl border bg-background p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold">{clause.title}</p>
                    <p className="text-xs text-muted-foreground">{clause.category}</p>
                  </div>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => copyClause(clause.title, clause.text)}
                  >
                    <Copy className="size-3" /> Copy
                  </Button>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{clause.text}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
