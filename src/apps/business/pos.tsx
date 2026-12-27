import { Banknote, CreditCard, Download, Minus, Plus, Printer, Receipt, Search, ShoppingCart, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { MetricTile, ModalSheet, StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { downloadCsv, formatMoney, todayIso, uid } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState } from '@/lib/use-app-state'

interface PosProduct {
  id: string
  name: string
  category: string
  price: number
  sku: string
}

interface CartItem {
  product: PosProduct
  qty: number
}

interface SaleRecord {
  id: string
  receiptNo: string
  timestamp: string
  date: string
  paymentMethod: 'Card' | 'Cash'
  items: { name: string; qty: number; price: number }[]
  subtotal: number
  discountPct: number
  discountAmount: number
  taxRate: number
  taxAmount: number
  total: number
  tendered: number
  changeDue: number
}

const PRODUCTS: readonly PosProduct[] = [
  { id: 'p_1', name: 'Flat White', category: 'Coffee', price: 4.75, sku: 'COF-01' },
  { id: 'p_2', name: 'Cold Brew', category: 'Coffee', price: 5.25, sku: 'COF-02' },
  { id: 'p_3', name: 'Matcha Latte', category: 'Tea', price: 5.75, sku: 'TEA-01' },
  { id: 'p_4', name: 'Chai Latte', category: 'Tea', price: 5.0, sku: 'TEA-02' },
  { id: 'p_5', name: 'Butter Croissant', category: 'Bakery', price: 4.25, sku: 'BAK-01' },
  { id: 'p_6', name: 'Almond Danish', category: 'Bakery', price: 4.95, sku: 'BAK-02' },
  { id: 'p_7', name: 'Avocado Toast', category: 'Kitchen', price: 11.5, sku: 'KIT-01' },
  { id: 'p_8', name: 'Turkey Pesto Panini', category: 'Kitchen', price: 13.25, sku: 'KIT-02' },
  { id: 'p_9', name: 'Sparkling Water', category: 'Cold Drinks', price: 3.0, sku: 'DRK-01' },
  { id: 'p_10', name: 'Fresh Orange Juice', category: 'Cold Drinks', price: 6.0, sku: 'DRK-02' },
  { id: 'p_11', name: 'House Blend Beans (12oz)', category: 'Merch', price: 18.0, sku: 'MRC-01' },
  { id: 'p_12', name: 'Ceramic Travel Tumbler', category: 'Merch', price: 24.0, sku: 'MRC-02' },
]

const CATEGORIES = ['All', ...Array.from(new Set(PRODUCTS.map((p) => p.category)))]

const INITIAL_SALES: SaleRecord[] = [
  {
    id: 'sale_1',
    receiptNo: 'POS-1001',
    timestamp: '08:42 AM',
    date: todayIso(),
    paymentMethod: 'Card',
    items: [
      { name: 'Flat White', qty: 2, price: 4.75 },
      { name: 'Butter Croissant', qty: 1, price: 4.25 },
    ],
    subtotal: 13.75,
    discountPct: 0,
    discountAmount: 0,
    taxRate: 8.25,
    taxAmount: 1.13,
    total: 14.88,
    tendered: 14.88,
    changeDue: 0,
  },
  {
    id: 'sale_2',
    receiptNo: 'POS-1002',
    timestamp: '09:15 AM',
    date: todayIso(),
    paymentMethod: 'Cash',
    items: [
      { name: 'Avocado Toast', qty: 1, price: 11.5 },
      { name: 'Cold Brew', qty: 1, price: 5.25 },
    ],
    subtotal: 16.75,
    discountPct: 10,
    discountAmount: 1.68,
    taxRate: 8.25,
    taxAmount: 1.24,
    total: 16.31,
    tendered: 20,
    changeDue: 3.69,
  },
]

export default function PosApp() {
  const [sales, setSales] = useAppState<SaleRecord[]>('business-pos', 'sales', INITIAL_SALES)
  const [tab, setTab] = useState<'register' | 'history'>('register')
  const [category, setCategory] = useState('All')
  const [query, setQuery] = useState('')

  const [cart, setCart] = useState<CartItem[]>([])
  const [discountPct, setDiscountPct] = useState('0')
  const [taxRate, setTaxRate] = useState('8.25')

  // Checkout modal
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState<'Card' | 'Cash'>('Card')
  const [cashTendered, setCashTendered] = useState('')
  const [receiptSale, setReceiptSale] = useState<SaleRecord | null>(null)

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase()
    return PRODUCTS.filter((p) => {
      if (category !== 'All' && p.category !== category) return false
      if (!q) return true
      return p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)
    })
  }, [category, query])

  const totals = useMemo(() => {
    const subtotal = cart.reduce((s, item) => s + item.product.price * item.qty, 0)
    const dPct = Math.min(100, Math.max(0, Number(discountPct) || 0))
    const discountAmount = (subtotal * dPct) / 100
    const taxable = Math.max(0, subtotal - discountAmount)
    const tRate = Math.max(0, Number(taxRate) || 0)
    const taxAmount = (taxable * tRate) / 100
    const total = Math.round((taxable + taxAmount) * 100) / 100
    return { subtotal, dPct, discountAmount, tRate, taxAmount, total }
  }, [cart, discountPct, taxRate])

  const todayStats = useMemo(() => {
    const revenue = sales.reduce((s, x) => s + x.total, 0)
    const count = sales.length
    const avg = count > 0 ? revenue / count : 0
    const cashSales = sales.filter((s) => s.paymentMethod === 'Cash').reduce((sum, x) => sum + x.total, 0)
    const cardSales = revenue - cashSales
    return { revenue, count, avg, cashSales, cardSales }
  }, [sales])

  function addToCart(product: PosProduct) {
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id)
      if (existing) {
        return prev.map((i) => (i.product.id === product.id ? { ...i, qty: i.qty + 1 } : i))
      }
      return [...prev, { product, qty: 1 }]
    })
  }

  function updateQty(productId: string, delta: number) {
    setCart((prev) =>
      prev
        .map((i) => (i.product.id === productId ? { ...i, qty: i.qty + delta } : i))
        .filter((i) => i.qty > 0),
    )
  }

  function openCheckout() {
    if (cart.length === 0) return
    setPaymentMethod('Card')
    setCashTendered(totals.total.toFixed(2))
    setCheckoutOpen(true)
  }

  const parsedCash = Number(cashTendered) || 0
  const changeDue = paymentMethod === 'Cash' ? Math.round((parsedCash - totals.total) * 100) / 100 : 0
  const canCompleteSale = paymentMethod === 'Card' || parsedCash + 0.001 >= totals.total

  function completeSale() {
    if (!canCompleteSale) {
      toast.error('Cash tendered must cover the order total.')
      return
    }
    const sale: SaleRecord = {
      id: uid('sale'),
      receiptNo: `POS-${1001 + sales.length}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      date: todayIso(),
      paymentMethod,
      items: cart.map((c) => ({ name: c.product.name, qty: c.qty, price: c.product.price })),
      subtotal: totals.subtotal,
      discountPct: totals.dPct,
      discountAmount: totals.discountAmount,
      taxRate: totals.tRate,
      taxAmount: totals.taxAmount,
      total: totals.total,
      tendered: paymentMethod === 'Cash' ? parsedCash : totals.total,
      changeDue: Math.max(0, changeDue),
    }
    setSales((prev) => [sale, ...prev])
    setCart([])
    setDiscountPct('0')
    setCheckoutOpen(false)
    setReceiptSale(sale)
    toast.success(`Sale ${sale.receiptNo} completed (${formatMoney(sale.total)})`)
  }

  function exportSalesCsv() {
    downloadCsv(
      'pos-sales.csv',
      ['receiptNo', 'date', 'timestamp', 'paymentMethod', 'itemCount', 'subtotal', 'discount', 'tax', 'total'],
      sales.map((s) => ({
        receiptNo: s.receiptNo,
        date: s.date,
        timestamp: s.timestamp,
        paymentMethod: s.paymentMethod,
        itemCount: s.items.reduce((sum, i) => sum + i.qty, 0),
        subtotal: s.subtotal.toFixed(2),
        discount: s.discountAmount.toFixed(2),
        tax: s.taxAmount.toFixed(2),
        total: s.total.toFixed(2),
      })),
    )
    toast.success('Exported sales CSV')
  }

  return (
    <WorkspaceFrame
      title="Point of Sale"
      subtitle="Fast checkout register with live cart, cash change calculator, and receipts"
      actions={
        <div className="flex items-center gap-2">
          <div className="flex rounded-md border p-0.5">
            <Button
              type="button"
              size="sm"
              variant={tab === 'register' ? 'secondary' : 'ghost'}
              onClick={() => setTab('register')}
              className="h-7 px-2.5"
            >
              <ShoppingCart className="size-3.5" /> Register
            </Button>
            <Button
              type="button"
              size="sm"
              variant={tab === 'history' ? 'secondary' : 'ghost'}
              onClick={() => setTab('history')}
              className="h-7 px-2.5"
            >
              <Receipt className="size-3.5" /> Today&apos;s Sales ({sales.length})
            </Button>
          </div>
          {tab === 'history' && (
            <Button type="button" variant="outline" size="sm" onClick={exportSalesCsv}>
              <Download className="size-3.5" /> Export CSV
            </Button>
          )}
        </div>
      }
    >
      {tab === 'register' ? (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Product Grid */}
          <div className="flex flex-col gap-3 lg:col-span-8">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-48 flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search menu or SKU..."
                  className="pl-9"
                />
              </div>
              <div className="flex flex-wrap gap-1">
                {CATEGORIES.map((cat) => (
                  <Button
                    key={cat}
                    type="button"
                    size="sm"
                    variant={category === cat ? 'default' : 'outline'}
                    onClick={() => setCategory(cat)}
                  >
                    {cat}
                  </Button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {filteredProducts.map((product) => (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => addToCart(product)}
                  className="flex flex-col justify-between rounded-xl border bg-card p-3.5 text-left transition-all hover:border-primary hover:shadow-xs active:scale-[0.99]"
                >
                  <div>
                    <span className="font-mono text-[11px] text-muted-foreground">{product.sku}</span>
                    <p className="mt-0.5 font-medium leading-snug">{product.name}</p>
                    <p className="text-xs text-muted-foreground">{product.category}</p>
                  </div>
                  <p className="mt-3 font-mono text-base font-semibold text-primary">
                    {formatMoney(product.price)}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {/* Live Cart */}
          <div className="flex flex-col rounded-xl border bg-card lg:col-span-4">
            <div className="flex items-center justify-between border-b px-4 py-3">
              <h2 className="text-sm font-semibold">Current Ticket</h2>
              {cart.length > 0 && (
                <Button type="button" variant="ghost" size="xs" onClick={() => setCart([])}>
                  Clear
                </Button>
              )}
            </div>

            <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-4">
              {cart.length === 0 ? (
                <p className="py-12 text-center text-xs text-muted-foreground">
                  Tap any product to add it to the cart.
                </p>
              ) : (
                cart.map((item) => (
                  <div key={item.product.id} className="flex items-center justify-between gap-2 rounded-lg border p-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{item.product.name}</p>
                      <p className="font-mono text-xs text-muted-foreground">
                        {formatMoney(item.product.price)} each
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-xs"
                        aria-label="Decrease quantity"
                        onClick={() => updateQty(item.product.id, -1)}
                      >
                        <Minus className="size-3" />
                      </Button>
                      <span className="w-6 text-center font-mono text-xs font-semibold">{item.qty}</span>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-xs"
                        aria-label="Increase quantity"
                        onClick={() => updateQty(item.product.id, 1)}
                      >
                        <Plus className="size-3" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label="Remove item"
                        onClick={() => updateQty(item.product.id, -item.qty)}
                      >
                        <Trash2 className="size-3 text-muted-foreground hover:text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="flex flex-col gap-3 border-t bg-muted/20 p-4">
              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1">
                  <Label htmlFor="pos-disc" className="text-xs">
                    Discount (%)
                  </Label>
                  <Input
                    id="pos-disc"
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    value={discountPct}
                    onChange={(e) => setDiscountPct(e.target.value)}
                    className="h-7 text-xs"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="pos-tax" className="text-xs">
                    Tax (%)
                  </Label>
                  <Input
                    id="pos-tax"
                    type="number"
                    min="0"
                    max="30"
                    step="0.25"
                    value={taxRate}
                    onChange={(e) => setTaxRate(e.target.value)}
                    className="h-7 text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="font-mono">{formatMoney(totals.subtotal)}</span>
                </div>
                {totals.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                    <span>Discount ({totals.dPct}%)</span>
                    <span className="font-mono">-{formatMoney(totals.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Tax ({totals.tRate}%)</span>
                  <span className="font-mono">{formatMoney(totals.taxAmount)}</span>
                </div>
                <div className="mt-1 flex justify-between border-t pt-2 text-base font-bold">
                  <span>Total</span>
                  <span className="font-mono">{formatMoney(totals.total)}</span>
                </div>
              </div>

              <Button type="button" size="lg" disabled={cart.length === 0} onClick={openCheckout} className="w-full">
                Charge {formatMoney(totals.total)}
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <MetricTile label="Today's Revenue" value={formatMoney(todayStats.revenue)} tone="positive" />
            <MetricTile label="Transactions" value={todayStats.count} />
            <MetricTile label="Average Ticket" value={formatMoney(todayStats.avg)} />
            <MetricTile
              label="Card / Cash Split"
              value={formatMoney(todayStats.cardSales)}
              sub={`Cash: ${formatMoney(todayStats.cashSales)}`}
            />
          </div>

          <div className="overflow-x-auto rounded-xl border bg-card">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-left text-xs uppercase tracking-wider text-muted-foreground">
                  <th className="px-4 py-3 font-medium">Receipt</th>
                  <th className="px-4 py-3 font-medium">Time</th>
                  <th className="px-4 py-3 font-medium">Items</th>
                  <th className="px-4 py-3 font-medium">Payment</th>
                  <th className="px-4 py-3 text-right font-medium">Total</th>
                  <th className="px-4 py-3 text-right font-medium">Receipt</th>
                </tr>
              </thead>
              <tbody>
                {sales.map((s) => (
                  <tr key={s.id} className="border-b last:border-0 hover:bg-muted/20">
                    <td className="px-4 py-3 font-mono font-medium">{s.receiptNo}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {s.date} · {s.timestamp}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {s.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}
                    </td>
                    <td className="px-4 py-3">
                      <StatusPill label={s.paymentMethod} tone={s.paymentMethod === 'Card' ? 'info' : 'success'} />
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold">{formatMoney(s.total)}</td>
                    <td className="px-4 py-3 text-right">
                      <Button type="button" variant="outline" size="xs" onClick={() => setReceiptSale(s)}>
                        <Receipt className="size-3" /> View
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ModalSheet open={checkoutOpen} title="Complete Payment" onClose={() => setCheckoutOpen(false)}>
        <div className="flex flex-col gap-4">
          <div className="rounded-xl border bg-muted/30 p-4 text-center">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Amount Due</p>
            <p className="mt-1 font-mono text-3xl font-bold">{formatMoney(totals.total)}</p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant={paymentMethod === 'Card' ? 'default' : 'outline'}
              onClick={() => setPaymentMethod('Card')}
              className="h-11"
            >
              <CreditCard className="size-4" /> Card Terminal
            </Button>
            <Button
              type="button"
              variant={paymentMethod === 'Cash' ? 'default' : 'outline'}
              onClick={() => setPaymentMethod('Cash')}
              className="h-11"
            >
              <Banknote className="size-4" /> Cash Drawer
            </Button>
          </div>

          {paymentMethod === 'Cash' && (
            <div className="flex flex-col gap-3 rounded-xl border p-3.5">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="cash-tender">Cash Tendered ($)</Label>
                <Input
                  id="cash-tender"
                  type="number"
                  min="0"
                  step="0.01"
                  value={cashTendered}
                  onChange={(e) => setCashTendered(e.target.value)}
                  className="font-mono"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[totals.total, 10, 20, 50, 100].map((amt, idx) => (
                  <Button
                    key={`${amt}-${idx}`}
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => setCashTendered(amt.toFixed(2))}
                  >
                    {idx === 0 ? 'Exact' : `$${amt}`}
                  </Button>
                ))}
              </div>
              <div className="flex items-center justify-between border-t pt-2 text-sm font-semibold">
                <span>Change Due</span>
                <span className={`font-mono ${changeDue < 0 ? 'text-destructive' : 'text-emerald-600 dark:text-emerald-400'}`}>
                  {changeDue < 0 ? `Short ${formatMoney(Math.abs(changeDue))}` : formatMoney(changeDue)}
                </span>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCheckoutOpen(false)}>
              Cancel
            </Button>
            <Button type="button" disabled={!canCompleteSale} onClick={completeSale}>
              Confirm Sale
            </Button>
          </div>
        </div>
      </ModalSheet>

      <ModalSheet
        open={receiptSale !== null}
        title={receiptSale ? `Receipt ${receiptSale.receiptNo}` : 'Receipt'}
        onClose={() => setReceiptSale(null)}
      >
        {receiptSale && (
          <div className="flex flex-col gap-4">
            <div className="mx-auto w-full max-w-xs rounded-lg border bg-background p-4 font-mono text-xs">
              <div className="border-b border-dashed pb-3 text-center">
                <p className="text-sm font-bold">PAD POS REGISTER</p>
                <p className="text-muted-foreground">
                  {receiptSale.date} · {receiptSale.timestamp}
                </p>
                <p className="text-muted-foreground">{receiptSale.receiptNo}</p>
              </div>
              <div className="my-3 flex flex-col gap-1.5">
                {receiptSale.items.map((it, idx) => (
                  <div key={`${it.name}-${idx}`} className="flex justify-between">
                    <span>
                      {it.qty}× {it.name}
                    </span>
                    <span>{formatMoney(it.qty * it.price)}</span>
                  </div>
                ))}
              </div>
              <div className="flex flex-col gap-1 border-t border-dashed pt-2">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>{formatMoney(receiptSale.subtotal)}</span>
                </div>
                {receiptSale.discountAmount > 0 && (
                  <div className="flex justify-between">
                    <span>Discount ({receiptSale.discountPct}%)</span>
                    <span>-{formatMoney(receiptSale.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Tax ({receiptSale.taxRate}%)</span>
                  <span>{formatMoney(receiptSale.taxAmount)}</span>
                </div>
                <div className="mt-1 flex justify-between border-t border-dashed pt-1.5 text-sm font-bold">
                  <span>TOTAL</span>
                  <span>{formatMoney(receiptSale.total)}</span>
                </div>
                <div className="mt-1 flex justify-between text-muted-foreground">
                  <span>Paid ({receiptSale.paymentMethod})</span>
                  <span>{formatMoney(receiptSale.tendered)}</span>
                </div>
                {receiptSale.changeDue > 0 && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>Change</span>
                    <span>{formatMoney(receiptSale.changeDue)}</span>
                  </div>
                )}
              </div>
              <p className="mt-4 text-center text-[11px] text-muted-foreground">Thank you for your purchase!</p>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setReceiptSale(null)}>
                Close
              </Button>
              <Button type="button" onClick={() => window.print()}>
                <Printer className="size-3.5" /> Print Receipt
              </Button>
            </div>
          </div>
        )}
      </ModalSheet>
    </WorkspaceFrame>
  )
}
