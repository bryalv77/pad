import { DataWorkspace, type DataWorkspaceConfig, type WorkspaceRow } from '@/apps/_shared/data-workspace'
import { formatMoney, todayIso } from '@/apps/_shared/export'

const STATUSES = ['Scheduled', 'En Route', 'In Progress', 'Completed', 'Invoiced'] as const

function jobTotal(row: WorkspaceRow): number {
  return (Number(row.partsCost) || 0) + (Number(row.laborCost) || 0)
}

const CONFIG: DataWorkspaceConfig = {
  slug: 'field-service',
  title: 'Field Service Dispatch',
  subtitle: 'Manage technician work orders, dispatch board stages, parts & labor billing, and site notes.',
  entityLabel: 'Work Order',
  statusField: 'status',
  statusOptions: STATUSES,
  enableKanban: true,
  statusTone: (status) => {
    switch (status) {
      case 'Scheduled':
        return 'neutral'
      case 'En Route':
        return 'info'
      case 'In Progress':
        return 'warning'
      case 'Completed':
        return 'success'
      case 'Invoiced':
        return 'success'
      default:
        return 'neutral'
    }
  },
  fields: [
    { key: 'jobTitle', label: 'Work Order', type: 'text', required: true, placeholder: 'HVAC Compressor Replacement' },
    { key: 'customer', label: 'Customer', type: 'text', required: true, placeholder: 'Oakridge Dental' },
    { key: 'technician', label: 'Technician', type: 'text', required: true, placeholder: 'Carlos Mendez' },
    { key: 'address', label: 'Service Address', type: 'text', required: true, placeholder: '412 Pine St, Suite 200' },
    { key: 'status', label: 'Dispatch Stage', type: 'select', options: STATUSES, required: true },
    { key: 'scheduledDate', label: 'Scheduled Date', type: 'date', required: true },
    {
      key: 'partsCost',
      label: 'Parts ($)',
      type: 'number',
      format: (v) => formatMoney(Number(v) || 0),
    },
    {
      key: 'laborCost',
      label: 'Labor / Total',
      type: 'number',
      format: (v, row) => `${formatMoney(Number(v) || 0)} (Total ${formatMoney(jobTotal(row))})`,
    },
    { key: 'notes', label: 'Job Notes', type: 'textarea', showInTable: false, placeholder: 'Access code, equipment serial, warranty notes...' },
  ],
  metrics: [
    {
      label: 'Active Dispatches',
      value: (rows) =>
        rows.filter((r) => r.status === 'Scheduled' || r.status === 'En Route' || r.status === 'In Progress').length,
      sub: (rows) => `${rows.length} total work orders`,
      tone: 'warning',
    },
    {
      label: 'In Progress / En Route',
      value: (rows) => rows.filter((r) => r.status === 'En Route' || r.status === 'In Progress').length,
      sub: () => 'Technicians currently on field',
    },
    {
      label: 'Total Parts & Labor',
      value: (rows) => formatMoney(rows.reduce((sum, r) => sum + jobTotal(r), 0)),
      sub: () => 'Combined work order value',
      tone: 'positive',
    },
    {
      label: 'Completed & Invoiced',
      value: (rows) =>
        formatMoney(
          rows
            .filter((r) => r.status === 'Completed' || r.status === 'Invoiced')
            .reduce((sum, r) => sum + jobTotal(r), 0),
        ),
      sub: (rows) =>
        `${rows.filter((r) => r.status === 'Completed' || r.status === 'Invoiced').length} finished jobs`,
      tone: 'positive',
    },
  ],
  initialRows: [
    {
      id: 'wo_101',
      jobTitle: 'WO-1042 Rooftop HVAC Tune-Up',
      customer: 'Harborview Bistro',
      technician: 'Carlos Mendez',
      address: '880 Bayfront Ave',
      status: 'In Progress',
      scheduledDate: todayIso(),
      partsCost: 145,
      laborCost: 320,
      notes: 'Replaced condenser capacitor and cleaned coils.',
    },
    {
      id: 'wo_102',
      jobTitle: 'WO-1043 Commercial Panel Upgrade',
      customer: 'Northstar Print Co.',
      technician: 'Aisha Grant',
      address: '215 Industrial Pkwy',
      status: 'En Route',
      scheduledDate: todayIso(),
      partsCost: 680,
      laborCost: 540,
      notes: 'Check loading dock gate code #4491.',
    },
    {
      id: 'wo_103',
      jobTitle: 'WO-1044 Backflow Valve Inspection',
      customer: 'Cedar Grove Apartments',
      technician: 'Derek Wu',
      address: '1402 Cedar Ln',
      status: 'Scheduled',
      scheduledDate: todayIso(),
      partsCost: 40,
      laborCost: 185,
      notes: 'Annual municipal compliance test.',
    },
    {
      id: 'wo_104',
      jobTitle: 'WO-1039 Walk-In Cooler Leak Repair',
      customer: 'FreshMart Grocer',
      technician: 'Carlos Mendez',
      address: '59 Market St',
      status: 'Invoiced',
      scheduledDate: todayIso(),
      partsCost: 290,
      laborCost: 410,
      notes: 'Sealed suction line and recharged refrigerant.',
    },
  ],
}

export default function FieldServiceApp() {
  return <DataWorkspace config={CONFIG} />
}
