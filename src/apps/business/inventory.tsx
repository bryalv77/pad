import { AlertTriangle, Download, PackageMinus, PackagePlus, Plus, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { MetricTile, ModalSheet, StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { downloadCsv, formatMoney, uid } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState } from '@/lib/use-app-state'

interface InventoryItem {
  id: string
  sku: string
  name: string
  category: string
  warehouse: string
  qty: number
  reorderPoint: number
  unitCost: number
}

const WAREHOUSES = ['Main Warehouse', 'East Coast Hub', 'West Coast Hub', 'Retail Backroom'] as const
const CATEGORIES = ['Hardware', 'Accessories', 'Packaging', 'Consumables', 'Apparel'] as const

const INITIAL_INVENTORY: InventoryItem[] = [
  {
    id: 'inv_1',
    sku: 'HW-1001',
    name: 'USB-C Docking Station Pro',
    category: 'Hardware',
    warehouse: 'Main Warehouse',
    qty: 42,
    reorderPoint: 15,
    unitCost: 89.5,
  },
  {
    id: 'inv_2',
    sku: 'HW-1004',
    name: 'Mechanical Keyboard 75%',
    category: 'Hardware',
    warehouse: 'East Coast Hub',
    qty: 7,
    reorderPoint: 12,
    unitCost: 74,
  },
  {
    id: 'inv_3',
    sku: 'ACC-201',
    name: 'Braided Thunderbolt 4 Cable (2m)',
    category: 'Accessories',
    warehouse: 'West Coast Hub',
    qty: 128,
    reorderPoint: 30,
    unitCost: 14.25,
  },
  {
    id: 'inv_4',
    sku: 'PKG-010',
    name: 'Corrugated Mailer Box (Medium)',
    category: 'Packaging',
    warehouse: 'Main Warehouse',
    qty: 18,
    reorderPoint: 50,
    unitCost: 1.8,
  },
  {
    id: 'inv_5',
    sku: 'CON-305',
    name: 'Thermal Shipping Labels (Roll of 500)',
    category: 'Consumables',
    warehouse: 'Retail Backroom',
    qty: 0,
    reorderPoint: 10,
    unitCost: 9.5,
  },
  {
    id: 'inv_6',
    sku: 'APP-402',
    name: 'Heavyweight Branded Hoodie (L)',
    category: 'Apparel',
    warehouse: 'West Coast Hub',
    qty: 34,
    reorderPoint: 10,
    unitCost: 26,
  },
]

function stockStatus(item: InventoryItem): { label: string; tone: 'success' | 'warning' | 'danger' } {
  if (item.qty <= 0) return { label: 'Out of Stock', tone: 'danger' }
  if (item.qty <= item.reorderPoint) return { label: 'Low Stock', tone: 'warning' }
  return { label: 'In Stock', tone: 'success' }
}

export default function InventoryApp() {
  const [items, setItems] = useAppState<InventoryItem[]>('business-inventory', 'items', INITIAL_INVENTORY)
  const [query, setQuery] = useState('')
  const [warehouseFilter, setWarehouseFilter] = useState('all')
  const [lowStockOnly, setLowStockOnly] = useState(false)

  // Modal state
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [sku, setSku] = useState('')
  const [name, setName] = useState('')
  const [category, setCategory] = useState<string>(CATEGORIES[0])
  const [warehouse, setWarehouse] = useState<string>(WAREHOUSES[0])
  const [qty, setQty] = useState('0')
  const [reorderPoint, setReorderPoint] = useState('10')
  const [unitCost, setUnitCost] = useState('0')

  const metrics = useMemo(() => {
    const totalSkus = items.length
    const totalUnits = items.reduce((s, i) => s + i.qty, 0)
    const totalValue = items.reduce((s, i) => s + i.qty * i.unitCost, 0)
    const lowStockItems = items.filter((i) => i.qty <= i.reorderPoint)
    return { totalSkus, totalUnits, totalValue, lowStockItems }
  }, [items])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return items.filter((item) => {
      if (warehouseFilter !== 'all' && item.warehouse !== warehouseFilter) return false
      if (lowStockOnly && item.qty > item.reorderPoint) return false
      if (!q) return true
      return (
        item.sku.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      )
    })
  }, [items, lowStockOnly, query, warehouseFilter])

  function adjustStock(id: string, delta: number) {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item
        const nextQty = Math.max(0, item.qty + delta)
        return { ...item, qty: nextQty }
      }),
    )
    toast.success(delta > 0 ? `Restocked +${delta} units` : `Shipped ${Math.abs(delta)} unit`)
  }

  function openNew() {
    setEditingId(null)
    setSku('')
    setName('')
    setCategory(CATEGORIES[0])
    setWarehouse(WAREHOUSES[0])
    setQty('25')
    setReorderPoint('10')
    setUnitCost('0')
    setModalOpen(true)
  }

  function openEdit(item: InventoryItem) {
    setEditingId(item.id)
    setSku(item.sku)
    setName(item.name)
    setCategory(item.category)
    setWarehouse(item.warehouse)
    setQty(String(item.qty))
    setReorderPoint(String(item.reorderPoint))
    setUnitCost(String(item.unitCost))
    setModalOpen(true)
  }

  function saveItem(e: React.FormEvent) {
    e.preventDefault()
    if (!sku.trim() || !name.trim()) {
      toast.error('SKU and item name are required.')
      return
    }
    const next: InventoryItem = {
      id: editingId ?? uid('sku'),
      sku: sku.trim().toUpperCase(),
      name: name.trim(),
      category,
      warehouse,
      qty: Math.max(0, Math.round(Number(qty) || 0)),
      reorderPoint: Math.max(0, Math.round(Number(reorderPoint) || 0)),
      unitCost: Math.max(0, Number(unitCost) || 0),
    }
    setItems((prev) => (editingId ? prev.map((x) => (x.id === editingId ? next : x)) : [next, ...prev]))
    setModalOpen(false)
    toast.success(editingId ? `Updated ${next.sku}` : `Added ${next.sku}`)
  }

  function removeItem(id: string) {
    setItems((prev) => prev.filter((x) => x.id !== id))
    toast.success('SKU removed')
  }

  function exportCsv() {
    downloadCsv(
      'inventory.csv',
      ['sku', 'name', 'category', 'warehouse', 'qty', 'reorderPoint', 'unitCost', 'stockValue', 'status'],
      filtered.map((item) => ({
        sku: item.sku,
        name: item.name,
        category: item.category,
        warehouse: item.warehouse,
        qty: item.qty,
        reorderPoint: item.reorderPoint,
        unitCost: item.unitCost.toFixed(2),
        stockValue: (item.qty * item.unitCost).toFixed(2),
        status: stockStatus(item).label,
      })),
    )
    toast.success('Exported inventory CSV')
  }

  return (
    <WorkspaceFrame
      title="Inventory"
      subtitle="Multi-warehouse SKU stock levels, reorder alerts, and quick stock adjustments"
      actions={
        <>
          <Button type="button" variant="outline" size="sm" onClick={exportCsv}>
            <Download className="size-3.5" /> Export CSV
          </Button>
          <Button type="button" size="sm" onClick={openNew}>
            <Plus className="size-3.5" /> Add SKU
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricTile label="Total Stock Value" value={formatMoney(metrics.totalValue)} tone="positive" />
        <MetricTile label="Active SKUs" value={metrics.totalSkus} sub={`${WAREHOUSES.length} warehouses`} />
        <MetricTile label="Units On Hand" value={metrics.totalUnits.toLocaleString()} />
        <MetricTile
          label="Low Stock Alerts"
          value={metrics.lowStockItems.length}
          sub={metrics.lowStockItems.length > 0 ? 'At or below reorder point' : 'All healthy'}
          tone={metrics.lowStockItems.length > 0 ? 'danger' : 'positive'}
        />
      </div>

      {metrics.lowStockItems.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm">
          <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300">
            <AlertTriangle className="size-4 shrink-0" />
            <span>
              <strong>{metrics.lowStockItems.length} SKU(s)</strong> need replenishment:{' '}
              {metrics.lowStockItems.map((i) => i.sku).join(', ')}
            </span>
          </div>
          <Button
            type="button"
            size="xs"
            variant={lowStockOnly ? 'default' : 'outline'}
            onClick={() => setLowStockOnly((v) => !v)}
          >
            {lowStockOnly ? 'Showing Low Stock' : 'Filter Low Stock'}
          </Button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search SKU, item name, or category..."
            className="pl-9"
          />
        </div>
        <select
          aria-label="Filter by warehouse"
          value={warehouseFilter}
          onChange={(e) => setWarehouseFilter(e.target.value)}
          className="h-8 rounded-md border bg-background px-2.5 text-sm"
        >
          <option value="all">All Warehouses</option>
          {WAREHOUSES.map((w) => (
            <option key={w} value={w}>
              {w}
            </option>
          ))}
        </select>
        <Button
          type="button"
          size="sm"
          variant={lowStockOnly ? 'default' : 'outline'}
          onClick={() => setLowStockOnly((v) => !v)}
        >
          Low Stock Only
        </Button>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/40 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <th className="px-4 py-3 font-medium">SKU / Product</th>
              <th className="px-4 py-3 font-medium">Warehouse</th>
              <th className="px-4 py-3 text-right font-medium">On Hand</th>
              <th className="px-4 py-3 text-right font-medium">Reorder Pt</th>
              <th className="px-4 py-3 text-right font-medium">Unit Cost</th>
              <th className="px-4 py-3 text-right font-medium">Stock Value</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 text-right font-medium">Quick Adjust</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">
                  No inventory SKUs match your filters.
                </td>
              </tr>
            ) : (
              filtered.map((item) => {
                const st = stockStatus(item)
                return (
                  <tr key={item.id} className="border-b last:border-0 hover:bg-muted/20">
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        className="font-medium hover:text-primary hover:underline"
                      >
                        {item.name}
                      </button>
                      <p className="font-mono text-xs text-muted-foreground">
                        {item.sku} · {item.category}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">{item.warehouse}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold">{item.qty}</td>
                    <td className="px-4 py-3 text-right font-mono text-muted-foreground">{item.reorderPoint}</td>
                    <td className="px-4 py-3 text-right font-mono text-muted-foreground">
                      {formatMoney(item.unitCost)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-medium">
                      {formatMoney(item.qty * item.unitCost)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusPill label={st.label} tone={st.tone} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => adjustStock(item.id, 10)}
                        >
                          <PackagePlus className="size-3" /> +10 Restock
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          disabled={item.qty <= 0}
                          onClick={() => adjustStock(item.id, -1)}
                        >
                          <PackageMinus className="size-3" /> -1 Ship
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          aria-label="Delete SKU"
                          onClick={() => removeItem(item.id)}
                        >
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

      <ModalSheet open={modalOpen} title={editingId ? `Edit ${sku}` : 'Add Inventory SKU'} onClose={() => setModalOpen(false)}>
        <form className="flex flex-col gap-3" onSubmit={saveItem}>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="inv-sku">SKU Code</Label>
              <Input id="inv-sku" required value={sku} onChange={(e) => setSku(e.target.value)} placeholder="HW-2050" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="inv-cat">Category</Label>
              <select
                id="inv-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="h-8 rounded-md border bg-background px-2.5 text-sm"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="inv-name">Item Name</Label>
            <Input
              id="inv-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Wireless Barcode Scanner"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="inv-wh">Warehouse</Label>
            <select
              id="inv-wh"
              value={warehouse}
              onChange={(e) => setWarehouse(e.target.value)}
              className="h-8 rounded-md border bg-background px-2.5 text-sm"
            >
              {WAREHOUSES.map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="inv-qty">Quantity</Label>
              <Input id="inv-qty" type="number" min="0" value={qty} onChange={(e) => setQty(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="inv-reorder">Reorder Pt</Label>
              <Input
                id="inv-reorder"
                type="number"
                min="0"
                value={reorderPoint}
                onChange={(e) => setReorderPoint(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="inv-cost">Unit Cost ($)</Label>
              <Input
                id="inv-cost"
                type="number"
                min="0"
                step="0.01"
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
              />
            </div>
          </div>
          <div className="mt-1 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save SKU</Button>
          </div>
        </form>
      </ModalSheet>
    </WorkspaceFrame>
  )
}
