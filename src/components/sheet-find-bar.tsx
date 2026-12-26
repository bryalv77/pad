import { ChevronDown, ChevronUp, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { parseCellRef, type CellValue } from '@/lib/formula'
import { formatCellValue, syncActiveTab, type SheetData } from '@/lib/sheet'

interface Props {
  sheet: SheetData
  computed: Record<string, CellValue>
  showReplace?: boolean
  onSelectAddress: (address: string) => void
  onChangeSheet: (sheet: SheetData) => void
  onClose: () => void
}

export function SheetFindBar({
  sheet,
  computed,
  showReplace = false,
  onSelectAddress,
  onChangeSheet,
  onClose,
}: Props) {
  const [query, setQuery] = useState('')
  const [replacement, setReplacement] = useState('')
  const [replaceOpen, setReplaceOpen] = useState(showReplace)
  const [index, setIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const isReplaceVisible = replaceOpen || showReplace

  useEffect(() => {
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [])

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    const hits: string[] = []
    for (const [addr, raw] of Object.entries(sheet.cells)) {
      const display = formatCellValue(computed[addr] ?? null, sheet.styles?.[addr])
      if (raw.toLowerCase().includes(q) || display.toLowerCase().includes(q)) hits.push(addr)
    }
    return hits.sort((a, b) => {
      const pa = parseCellRef(a)
      const pb = parseCellRef(b)
      if (!pa || !pb) return a.localeCompare(b)
      return pa.row - pb.row || pa.col - pb.col
    })
  }, [query, sheet.cells, sheet.styles, computed])

  const clamped = matches.length ? ((index % matches.length) + matches.length) % matches.length : 0

  function step(delta: number) {
    if (!matches.length) return
    const next = ((clamped + delta) % matches.length + matches.length) % matches.length
    setIndex(next)
    onSelectAddress(matches[next])
  }

  function replaceOne() {
    const addr = matches[clamped]
    if (!addr || !query) return
    const raw = sheet.cells[addr] ?? ''
    const regex = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
    const updated = raw.replace(regex, replacement)
    const cells = { ...sheet.cells }
    if (updated === '') delete cells[addr]
    else cells[addr] = updated
    onChangeSheet(syncActiveTab({ ...sheet, cells }))
  }

  function replaceAll() {
    if (!matches.length || !query) return
    const regex = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')
    const cells = { ...sheet.cells }
    for (const addr of matches) {
      const raw = cells[addr] ?? ''
      const updated = raw.replace(regex, replacement)
      if (updated === '') delete cells[addr]
      else cells[addr] = updated
    }
    onChangeSheet(syncActiveTab({ ...sheet, cells }))
  }

  return (
    <div
      role="search"
      aria-label="Find and replace in sheet"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          onClose()
        }
      }}
      className="flex flex-wrap items-center gap-1.5 border-b bg-muted/40 px-2.5 py-1.5 text-xs"
    >
      <input
        ref={inputRef}
        aria-label="Find in sheet"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setIndex(0)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            step(e.shiftKey ? -1 : 1)
          }
        }}
        placeholder="Find cell…"
        className="h-7 w-40 rounded-md border border-input bg-background px-2 text-xs outline-none focus-visible:border-ring"
      />
      <span className="min-w-12 text-center font-mono text-[11px] text-muted-foreground">
        {query ? (matches.length ? `${clamped + 1}/${matches.length}` : '0/0') : ''}
      </span>
      <button type="button" aria-label="Previous match" onClick={() => step(-1)} className="rounded p-1 hover:bg-accent">
        <ChevronUp className="size-3.5" />
      </button>
      <button type="button" aria-label="Next match" onClick={() => step(1)} className="rounded p-1 hover:bg-accent">
        <ChevronDown className="size-3.5" />
      </button>
      <button
        type="button"
        onClick={() => setReplaceOpen((v) => !v)}
        className="rounded border px-2 py-1 hover:bg-accent"
      >
        Replace
      </button>
      {isReplaceVisible && (
        <>
          <input
            aria-label="Replace with"
            value={replacement}
            onChange={(e) => setReplacement(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                replaceOne()
              }
            }}
            placeholder="Replace with…"
            className="h-7 w-36 rounded-md border border-input bg-background px-2 text-xs outline-none focus-visible:border-ring"
          />
          <button
            type="button"
            disabled={!matches.length}
            onClick={replaceOne}
            className="rounded border px-2 py-1 hover:bg-accent disabled:opacity-40"
          >
            One
          </button>
          <button
            type="button"
            disabled={!matches.length}
            onClick={replaceAll}
            className="rounded border px-2 py-1 hover:bg-accent disabled:opacity-40"
          >
            All
          </button>
        </>
      )}
      <button type="button" aria-label="Close find" onClick={onClose} className="ml-auto rounded p-1 hover:bg-accent">
        <X className="size-3.5" />
      </button>
    </div>
  )
}
