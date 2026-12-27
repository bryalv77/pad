import { DataWorkspace } from '@/apps/_shared/data-workspace'
import type { DataWorkspaceConfig, WorkspaceRow } from '@/apps/_shared/data-workspace'
import { formatMoney } from '@/apps/_shared/export'

const ASSET_STATUSES = ['Available', 'Assigned', 'Maintenance', 'Retired'] as const
const ASSET_CATEGORIES = ['Laptop', 'Monitor', 'Mobile', 'Audio / Video', 'Networking', 'Tools'] as const

const INITIAL_ASSETS: WorkspaceRow[] = [
  {
    id: 'ast_1',
    name: 'MacBook Pro 16" M4 Max',
    category: 'Laptop',
    serial: 'C02YQ8X1MD6R',
    assignee: 'Marcus Vance',
    location: 'San Francisco HQ',
    bookValue: 3499,
    warrantyDate: '2028-01-15',
    status: 'Assigned',
    notes: '64GB RAM / 2TB SSD — Engineering lead workstation.',
  },
  {
    id: 'ast_2',
    name: 'Apple Studio Display 27"',
    category: 'Monitor',
    serial: 'H2LJ4091Q6W8',
    assignee: 'Elena Rostova',
    location: 'San Francisco HQ',
    bookValue: 1599,
    warrantyDate: '2027-06-30',
    status: 'Assigned',
    notes: 'Standard glass, tilt-adjustable stand.',
  },
  {
    id: 'ast_3',
    name: 'ThinkPad X1 Carbon Gen 12',
    category: 'Laptop',
    serial: 'PF4K9L2M8T10',
    assignee: 'Unassigned',
    location: 'IT Closet B',
    bookValue: 1850,
    warrantyDate: '2027-09-01',
    status: 'Available',
    notes: 'Wiped and imaged for next onboarding cohort.',
  },
  {
    id: 'ast_4',
    name: 'Sony FX30 Cinema Camera Kit',
    category: 'Audio / Video',
    serial: 'SN-88241039',
    assignee: 'Creative Studio',
    location: 'Austin Studio',
    bookValue: 2299,
    warrantyDate: '2026-11-12',
    status: 'Maintenance',
    notes: 'Sensor cleaning & firmware calibration in progress.',
  },
  {
    id: 'ast_5',
    name: 'Ubiquiti UniFi Dream Machine Pro',
    category: 'Networking',
    serial: 'UBNT-7741A9C',
    assignee: 'IT Infrastructure',
    location: 'Server Rack 1',
    bookValue: 379,
    warrantyDate: '2026-08-20',
    status: 'Assigned',
    notes: 'Primary office gateway router.',
  },
  {
    id: 'ast_6',
    name: 'Dell UltraSharp 27" (2021)',
    category: 'Monitor',
    serial: 'CN-0V892K-74445',
    assignee: 'Unassigned',
    location: 'Storage Locker',
    bookValue: 150,
    warrantyDate: '2024-05-01',
    status: 'Retired',
    notes: 'Depreciated; scheduled for e-waste recycling.',
  },
]

const ASSETS_CONFIG: DataWorkspaceConfig = {
  slug: 'business-assets',
  title: 'Assets Registry',
  subtitle: 'Track company laptops, monitors, tools, serials, warranties, and book value',
  entityLabel: 'Asset',
  statusField: 'status',
  statusOptions: ASSET_STATUSES,
  statusTone: (status) => {
    switch (status) {
      case 'Available':
        return 'success'
      case 'Assigned':
        return 'info'
      case 'Maintenance':
        return 'warning'
      default:
        return 'neutral'
    }
  },
  metrics: [
    {
      label: 'Total Book Value',
      value: (rows) =>
        formatMoney(
          rows
            .filter((r) => r.status !== 'Retired')
            .reduce((s, r) => s + (Number(r.bookValue) || 0), 0),
        ),
      sub: (rows) => `${rows.filter((r) => r.status !== 'Retired').length} active assets`,
      tone: 'positive',
    },
    {
      label: 'Assigned',
      value: (rows) => rows.filter((r) => r.status === 'Assigned').length,
      sub: () => 'Checked out to staff',
    },
    {
      label: 'Available Stock',
      value: (rows) => rows.filter((r) => r.status === 'Available').length,
      sub: () => 'Ready for deployment',
      tone: 'positive',
    },
    {
      label: 'In Maintenance',
      value: (rows) => rows.filter((r) => r.status === 'Maintenance').length,
      sub: (rows) => `${rows.filter((r) => r.status === 'Retired').length} retired`,
      tone: 'warning',
    },
  ],
  fields: [
    { key: 'name', label: 'Asset Name', type: 'text', required: true, placeholder: 'MacBook Pro 14"' },
    { key: 'category', label: 'Category', type: 'select', options: ASSET_CATEGORIES },
    { key: 'serial', label: 'Serial #', type: 'text', required: true, placeholder: 'SN-12345678' },
    { key: 'assignee', label: 'Assignee', type: 'text', placeholder: 'Employee name or Unassigned' },
    { key: 'location', label: 'Location', type: 'text', placeholder: 'HQ / Remote' },
    {
      key: 'bookValue',
      label: 'Book Value ($)',
      type: 'number',
      format: (v) => formatMoney(Number(v) || 0),
    },
    { key: 'warrantyDate', label: 'Warranty Until', type: 'date' },
    { key: 'status', label: 'Status', type: 'select', options: ASSET_STATUSES },
    { key: 'notes', label: 'Notes', type: 'textarea', showInTable: false },
  ],
  initialRows: INITIAL_ASSETS,
}

export default function AssetsApp() {
  return <DataWorkspace config={ASSETS_CONFIG} />
}
