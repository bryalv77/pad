import type { Editor } from '@tiptap/react'
import { ChevronDown, ChevronUp, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

interface MatchRange {
  from: number
  to: number
}

function findDocumentMatches(editor: Editor, query: string, caseSensitive: boolean): MatchRange[] {
  if (!query) return []
  const needle = caseSensitive ? query : query.toLowerCase()
  const matches: MatchRange[] = []
  editor.state.doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return
    const hay = caseSensitive ? node.text : node.text.toLowerCase()
    let offset = 0
    while (offset <= hay.length - needle.length) {
      const idx = hay.indexOf(needle, offset)
      if (idx === -1) break
      matches.push({ from: pos + idx, to: pos + idx + needle.length })
      offset = idx + Math.max(1, needle.length)
    }
  })
  return matches
}

interface Props {
  editor: Editor
  showReplace?: boolean
  onClose: () => void
}

export function DocFindBar({ editor, showReplace = false, onClose }: Props) {
  const [query, setQuery] = useState('')
  const [replacement, setReplacement] = useState('')
  const [caseSensitive, setCaseSensitive] = useState(false)
  const [replaceOpen, setReplaceOpen] = useState(showReplace)
  const [index, setIndex] = useState(0)
  const [revision, setRevision] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const isReplaceVisible = replaceOpen || showReplace

  useEffect(() => {
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [])

  useEffect(() => {
    const bump = () => setRevision((n) => n + 1)
    editor.on('update', bump)
    return () => {
      editor.off('update', bump)
    }
  }, [editor])

  const matches = useMemo(
    () => findDocumentMatches(editor, query, caseSensitive),
    // revision triggers recomputation when editor document text changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [editor, query, caseSensitive, revision],
  )

  const clampedIndex = matches.length ? ((index % matches.length) + matches.length) % matches.length : 0

  const selectMatch = useCallback(
    (target: MatchRange | undefined) => {
      if (!target) return
      editor.chain().setTextSelection(target).scrollIntoView().run()
    },
    [editor],
  )

  function step(delta: number) {
    if (!matches.length) return
    const next = ((clampedIndex + delta) % matches.length + matches.length) % matches.length
    setIndex(next)
    selectMatch(matches[next])
  }

  function replaceCurrent() {
    const current = matches[clampedIndex]
    if (!current) return
    editor.chain().focus().insertContentAt(current, replacement).run()
  }

  function replaceAll() {
    if (!matches.length) return
    const { tr } = editor.state
    for (let i = matches.length - 1; i >= 0; i--) {
      const m = matches[i]
      tr.insertText(replacement, m.from, m.to)
    }
    editor.view.dispatch(tr)
  }

  return (
    <div
      role="search"
      aria-label="Find and replace"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          onClose()
          editor.commands.focus()
        }
      }}
      className="flex flex-wrap items-center gap-1.5 border-b bg-muted/40 px-2.5 py-1.5 text-xs print:hidden"
    >
      <input
        ref={inputRef}
        aria-label="Find text"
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
        placeholder="Find…"
        className="h-7 w-44 rounded-md border border-input bg-background px-2 text-xs outline-none focus-visible:border-ring"
      />
      <span className="min-w-12 text-center font-mono text-[11px] text-muted-foreground">
        {query ? (matches.length ? `${clampedIndex + 1}/${matches.length}` : '0/0') : ''}
      </span>
      <button
        type="button"
        aria-label="Match case"
        aria-pressed={caseSensitive}
        onClick={() => setCaseSensitive((v) => !v)}
        className="rounded border px-1.5 py-1 font-mono text-[11px] aria-pressed:bg-accent"
        title="Match case"
      >
        Aa
      </button>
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
                replaceCurrent()
              }
            }}
            placeholder="Replace with…"
            className="h-7 w-40 rounded-md border border-input bg-background px-2 text-xs outline-none focus-visible:border-ring"
          />
          <button
            type="button"
            disabled={!matches.length}
            onClick={replaceCurrent}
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
      <button
        type="button"
        aria-label="Close find"
        onClick={() => {
          onClose()
          editor.commands.focus()
        }}
        className="ml-auto rounded p-1 hover:bg-accent"
      >
        <X className="size-3.5" />
      </button>
    </div>
  )
}
