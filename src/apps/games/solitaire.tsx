import { Clock, RotateCcw, Sparkles, Trophy, Undo2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const SUITS = ['spades', 'hearts', 'clubs', 'diamonds'] as const
type Suit = (typeof SUITS)[number]
type DrawMode = 1 | 3

interface Card {
  id: string
  suit: Suit
  rank: number // 1 (A) .. 13 (K)
  faceUp: boolean
}

interface SolitaireState {
  stock: Card[]
  waste: Card[]
  foundations: [Card[], Card[], Card[], Card[]]
  tableau: [Card[], Card[], Card[], Card[], Card[], Card[], Card[]]
  score: number
  moves: number
}

type Selection =
  | { source: 'waste' }
  | { source: 'foundation'; fIdx: number }
  | { source: 'tableau'; col: number; cardIndex: number }

const SUIT_SYMBOL: Record<Suit, string> = {
  spades: '♠',
  hearts: '♥',
  clubs: '♣',
  diamonds: '♦',
}

function isRed(suit: Suit): boolean {
  return suit === 'hearts' || suit === 'diamonds'
}

function rankLabel(rank: number): string {
  if (rank === 1) return 'A'
  if (rank === 11) return 'J'
  if (rank === 12) return 'Q'
  if (rank === 13) return 'K'
  return String(rank)
}

function createShuffledDeck(): Card[] {
  const deck: Card[] = []
  for (const suit of SUITS) {
    for (let rank = 1; rank <= 13; rank++) {
      deck.push({ id: `${suit}-${rank}`, suit, rank, faceUp: false })
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = deck[i]
    deck[i] = deck[j]
    deck[j] = tmp
  }
  return deck
}

function dealNewGame(): SolitaireState {
  const deck = createShuffledDeck()
  let cursor = 0
  const tableau: Card[][] = []
  for (let col = 0; col < 7; col++) {
    const pile: Card[] = []
    for (let row = 0; row <= col; row++) {
      const card = { ...deck[cursor++], faceUp: row === col }
      pile.push(card)
    }
    tableau.push(pile)
  }
  const stock = deck.slice(cursor).map((c) => ({ ...c, faceUp: false }))
  return {
    stock,
    waste: [],
    foundations: [[], [], [], []],
    tableau: tableau as SolitaireState['tableau'],
    score: 0,
    moves: 0,
  }
}

function cloneState(s: SolitaireState): SolitaireState {
  return {
    stock: s.stock.map((c) => ({ ...c })),
    waste: s.waste.map((c) => ({ ...c })),
    foundations: s.foundations.map((f) => f.map((c) => ({ ...c }))) as SolitaireState['foundations'],
    tableau: s.tableau.map((t) => t.map((c) => ({ ...c }))) as SolitaireState['tableau'],
    score: s.score,
    moves: s.moves,
  }
}

function canPlaceOnFoundation(card: Card, pile: readonly Card[]): boolean {
  if (pile.length === 0) return card.rank === 1
  const top = pile[pile.length - 1]
  return top.suit === card.suit && card.rank === top.rank + 1
}

function canPlaceOnTableau(card: Card, pile: readonly Card[]): boolean {
  if (pile.length === 0) return card.rank === 13
  const top = pile[pile.length - 1]
  return top.faceUp && isRed(card.suit) !== isRed(top.suit) && card.rank === top.rank - 1
}

function flipTopIfNeeded(pile: Card[]): number {
  if (pile.length > 0 && !pile[pile.length - 1].faceUp) {
    pile[pile.length - 1].faceUp = true
    return 5
  }
  return 0
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export default function SolitaireApp() {
  const [drawMode, setDrawMode] = useState<DrawMode>(1)
  const [history, setHistory] = useState<SolitaireState[]>(() => [dealNewGame()])
  const [selection, setSelection] = useState<Selection | null>(null)
  const [seconds, setSeconds] = useState(0)

  const state = history[history.length - 1]
  const won = useMemo(
    () => state.foundations.every((f) => f.length === 13),
    [state.foundations],
  )

  const canAutoFinish = useMemo(
    () =>
      !won &&
      state.stock.length === 0 &&
      state.waste.length === 0 &&
      state.tableau.every((col) => col.every((c) => c.faceUp)),
    [state.stock.length, state.tableau, state.waste.length, won],
  )

  useEffect(() => {
    if (won) return
    const id = setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => clearInterval(id)
  }, [won])

  function pushState(next: SolitaireState) {
    setHistory((prev) => [...prev.slice(-40), next])
    setSelection(null)
  }

  function handleStockClick() {
    const next = cloneState(state)
    if (next.stock.length > 0) {
      const count = Math.min(drawMode, next.stock.length)
      for (let i = 0; i < count; i++) {
        const card = next.stock.pop()
        if (card) {
          card.faceUp = true
          next.waste.push(card)
        }
      }
      next.moves += 1
      pushState(next)
    } else if (next.waste.length > 0) {
      while (next.waste.length > 0) {
        const card = next.waste.pop()
        if (card) {
          card.faceUp = false
          next.stock.push(card)
        }
      }
      next.score = Math.max(0, next.score - (drawMode === 1 ? 20 : 0))
      next.moves += 1
      pushState(next)
    }
  }

  function tryMoveSelectionToFoundation(sel: Selection, targetIdx?: number): boolean {
    let card: Card | undefined
    if (sel.source === 'waste') {
      card = state.waste[state.waste.length - 1]
    } else if (sel.source === 'tableau') {
      const pile = state.tableau[sel.col]
      if (sel.cardIndex !== pile.length - 1) return false
      card = pile[sel.cardIndex]
    } else {
      return false
    }
    if (!card) return false

    const indices = targetIdx !== undefined ? [targetIdx] : [0, 1, 2, 3]
    for (const fIdx of indices) {
      if (canPlaceOnFoundation(card, state.foundations[fIdx])) {
        const next = cloneState(state)
        let bonus = 10
        if (sel.source === 'waste') {
          const moved = next.waste.pop()
          if (moved) next.foundations[fIdx].push(moved)
        } else {
          const moved = next.tableau[sel.col].pop()
          if (moved) next.foundations[fIdx].push(moved)
          bonus += flipTopIfNeeded(next.tableau[sel.col])
        }
        next.score += bonus
        next.moves += 1
        pushState(next)
        return true
      }
    }
    return false
  }

  function tryMoveSelectionToTableau(sel: Selection, targetCol: number): boolean {
    if (sel.source === 'tableau' && sel.col === targetCol) return false
    let moving: Card[] = []

    if (sel.source === 'waste') {
      const top = state.waste[state.waste.length - 1]
      if (!top) return false
      moving = [top]
    } else if (sel.source === 'foundation') {
      const top = state.foundations[sel.fIdx][state.foundations[sel.fIdx].length - 1]
      if (!top) return false
      moving = [top]
    } else {
      moving = state.tableau[sel.col].slice(sel.cardIndex)
      if (moving.length === 0 || !moving[0].faceUp) return false
    }

    if (!canPlaceOnTableau(moving[0], state.tableau[targetCol])) return false

    const next = cloneState(state)
    let deltaScore = 0
    if (sel.source === 'waste') {
      const moved = next.waste.pop()
      if (moved) next.tableau[targetCol].push(moved)
      deltaScore = 5
    } else if (sel.source === 'foundation') {
      const moved = next.foundations[sel.fIdx].pop()
      if (moved) next.tableau[targetCol].push(moved)
      deltaScore = -15
    } else {
      const slice = next.tableau[sel.col].splice(sel.cardIndex)
      next.tableau[targetCol].push(...slice)
      deltaScore = flipTopIfNeeded(next.tableau[sel.col])
    }
    next.score = Math.max(0, next.score + deltaScore)
    next.moves += 1
    pushState(next)
    return true
  }

  function handleAutoComplete() {
    let cur = cloneState(state)
    let moved = true
    while (moved) {
      moved = false
      for (let col = 0; col < 7; col++) {
        const pile = cur.tableau[col]
        const top = pile[pile.length - 1]
        if (!top) continue
        const fIdx = cur.foundations.findIndex((f) => canPlaceOnFoundation(top, f))
        if (fIdx >= 0) {
          const card = pile.pop()
          if (card) {
            cur.foundations[fIdx].push(card)
            cur.score += 10
            cur.moves += 1
            moved = true
          }
        }
      }
    }
    pushState(cur)
  }

  function handleNewDeal(nextDraw: DrawMode = drawMode) {
    setDrawMode(nextDraw)
    setHistory([dealNewGame()])
    setSelection(null)
    setSeconds(0)
  }

  function handleUndo() {
    if (history.length <= 1) return
    setHistory((prev) => prev.slice(0, prev.length - 1))
    setSelection(null)
  }

  const visibleWaste = state.waste.slice(-Math.min(drawMode, state.waste.length))

  return (
    <WorkspaceFrame
      title="Klondike Solitaire"
      subtitle="Click a card to select and click destination to move, or double-click any card to send it straight to foundations."
      actions={
        <>
          <div className="flex rounded-md border p-0.5">
            <Button
              type="button"
              size="sm"
              variant={drawMode === 1 ? 'secondary' : 'ghost'}
              onClick={() => handleNewDeal(1)}
              className="h-7 px-2.5"
            >
              Draw 1
            </Button>
            <Button
              type="button"
              size="sm"
              variant={drawMode === 3 ? 'secondary' : 'ghost'}
              onClick={() => handleNewDeal(3)}
              className="h-7 px-2.5"
            >
              Draw 3
            </Button>
          </div>
          {canAutoFinish && (
            <Button type="button" size="sm" variant="secondary" onClick={handleAutoComplete} className="gap-1.5">
              <Sparkles className="size-3.5" /> Auto-Complete
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleUndo}
            disabled={history.length <= 1}
            className="gap-1.5"
          >
            <Undo2 className="size-3.5" /> Undo
          </Button>
          <Button type="button" size="sm" onClick={() => handleNewDeal()} className="gap-1.5">
            <RotateCcw className="size-3.5" /> New Deal
          </Button>
        </>
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card px-4 py-2.5 text-sm">
        <div className="flex items-center gap-4">
          <span>
            Score: <strong className="tabular-nums">{state.score}</strong>
          </span>
          <span>
            Moves: <strong className="tabular-nums">{state.moves}</strong>
          </span>
          <span className="flex items-center gap-1 tabular-nums text-muted-foreground">
            <Clock className="size-3.5" /> {formatTime(seconds)}
          </span>
        </div>
        {won ? (
          <StatusPill label="You Won!" tone="success" />
        ) : (
          <span className="text-xs text-muted-foreground">
            Foundations: {state.foundations.reduce((s, f) => s + f.length, 0)} / 52
          </span>
        )}
      </div>

      {/* Felt Table */}
      <div className="rounded-2xl border bg-emerald-950/90 p-4 text-white shadow-inner select-none sm:p-6">
        {won && (
          <div className="mb-5 flex items-center justify-between rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-4 py-3">
            <div className="flex items-center gap-2 font-semibold">
              <Trophy className="size-5 text-amber-300" />
              Congratulations! Completed in {state.moves} moves ({formatTime(seconds)}) · Score {state.score}
            </div>
            <Button type="button" size="sm" onClick={() => handleNewDeal()}>
              Play Again
            </Button>
          </div>
        )}

        {/* Top Row: Stock + Waste + Spacer + 4 Foundations */}
        <div className="mb-6 grid grid-cols-7 gap-2 sm:gap-3">
          {/* Stock */}
          <button
            type="button"
            onClick={handleStockClick}
            className={cn(
              'flex aspect-[5/7] w-full flex-col items-center justify-center rounded-lg border-2 text-xs font-semibold transition-transform hover:scale-[1.02]',
              state.stock.length > 0
                ? 'border-blue-300/60 bg-gradient-to-br from-blue-700 to-indigo-900 text-blue-100 shadow-md'
                : 'border-dashed border-emerald-400/40 bg-emerald-900/40 text-emerald-200/80',
            )}
          >
            {state.stock.length > 0 ? (
              <>
                <span className="text-lg">🂠</span>
                <span className="mt-1 text-[11px]">{state.stock.length}</span>
              </>
            ) : (
              <RotateCcw className="size-5" />
            )}
          </button>

          {/* Waste */}
          <div className="relative col-span-2 flex items-start">
            {visibleWaste.length === 0 ? (
              <div className="aspect-[5/7] w-1/2 rounded-lg border-2 border-dashed border-emerald-400/25 bg-emerald-900/20" />
            ) : (
              visibleWaste.map((card, i) => {
                const isTop = i === visibleWaste.length - 1
                const isSel = isTop && selection?.source === 'waste'
                return (
                  <button
                    key={card.id}
                    type="button"
                    disabled={!isTop}
                    onClick={() => {
                      if (!isTop) return
                      if (isSel) setSelection(null)
                      else setSelection({ source: 'waste' })
                    }}
                    onDoubleClick={() => {
                      if (isTop) tryMoveSelectionToFoundation({ source: 'waste' })
                    }}
                    style={{ marginLeft: i === 0 ? 0 : -24 }}
                    className={cn(
                      'flex aspect-[5/7] w-[48%] flex-col justify-between rounded-lg border bg-white p-1.5 text-left shadow-md transition-transform',
                      isRed(card.suit) ? 'text-red-600' : 'text-zinc-900',
                      isSel && 'ring-3 ring-amber-400 -translate-y-1',
                    )}
                  >
                    <div className="flex items-center justify-between text-xs font-bold leading-none sm:text-sm">
                      <span>{rankLabel(card.rank)}</span>
                      <span>{SUIT_SYMBOL[card.suit]}</span>
                    </div>
                    <div className="text-center text-xl sm:text-2xl">{SUIT_SYMBOL[card.suit]}</div>
                    <div className="text-right text-xs font-bold leading-none sm:text-sm">
                      {rankLabel(card.rank)}
                    </div>
                  </button>
                )
              })
            )}
          </div>

          {/* 4 Foundations */}
          {state.foundations.map((pile, fIdx) => {
            const top = pile[pile.length - 1]
            const isSel = selection?.source === 'foundation' && selection.fIdx === fIdx
            return (
              <button
                key={fIdx}
                type="button"
                onClick={() => {
                  if (selection && tryMoveSelectionToFoundation(selection, fIdx)) return
                  if (top) {
                    setSelection(isSel ? null : { source: 'foundation', fIdx })
                  } else {
                    setSelection(null)
                  }
                }}
                className={cn(
                  'flex aspect-[5/7] w-full flex-col justify-between rounded-lg border-2 p-1.5 shadow-sm transition-transform',
                  top
                    ? cn('border-zinc-300 bg-white', isRed(top.suit) ? 'text-red-600' : 'text-zinc-900')
                    : 'items-center justify-center border-dashed border-emerald-400/40 bg-emerald-900/30 text-emerald-300/60',
                  isSel && 'ring-3 ring-amber-400',
                )}
              >
                {top ? (
                  <>
                    <div className="flex w-full items-center justify-between text-xs font-bold sm:text-sm">
                      <span>{rankLabel(top.rank)}</span>
                      <span>{SUIT_SYMBOL[top.suit]}</span>
                    </div>
                    <div className="text-center text-xl sm:text-2xl">{SUIT_SYMBOL[top.suit]}</div>
                    <div className="w-full text-right text-xs font-bold sm:text-sm">{rankLabel(top.rank)}</div>
                  </>
                ) : (
                  <span className="text-xl font-semibold">A</span>
                )}
              </button>
            )
          })}
        </div>

        {/* 7 Tableau Columns */}
        <div className="grid min-h-[340px] grid-cols-7 gap-2 sm:gap-3">
          {state.tableau.map((pile, col) => (
            <div key={col} className="relative flex flex-col">
              {pile.length === 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    if (selection) tryMoveSelectionToTableau(selection, col)
                  }}
                  className="flex aspect-[5/7] w-full items-center justify-center rounded-lg border-2 border-dashed border-emerald-400/35 bg-emerald-900/20 text-sm font-semibold text-emerald-300/50 hover:border-emerald-300/60"
                >
                  K
                </button>
              ) : (
                pile.map((card, cardIndex) => {
                  const isLast = cardIndex === pile.length - 1
                  const isSel =
                    selection?.source === 'tableau' &&
                    selection.col === col &&
                    cardIndex >= selection.cardIndex

                  return (
                    <button
                      key={card.id}
                      type="button"
                      disabled={!card.faceUp}
                      onClick={() => {
                        if (!card.faceUp) return
                        if (selection) {
                          if (selection.source === 'tableau' && selection.col === col && selection.cardIndex === cardIndex) {
                            setSelection(null)
                            return
                          }
                          if (tryMoveSelectionToTableau(selection, col)) return
                        }
                        setSelection({ source: 'tableau', col, cardIndex })
                      }}
                      onDoubleClick={() => {
                        if (card.faceUp && isLast) {
                          tryMoveSelectionToFoundation({ source: 'tableau', col, cardIndex })
                        }
                      }}
                      style={{ marginTop: cardIndex === 0 ? 0 : card.faceUp ? -78 : -94 }}
                      className={cn(
                        'relative flex aspect-[5/7] w-full flex-col justify-between rounded-lg border p-1.5 text-left shadow-md transition-transform',
                        card.faceUp
                          ? cn(
                              'border-zinc-300 bg-white',
                              isRed(card.suit) ? 'text-red-600' : 'text-zinc-900',
                            )
                          : 'border-blue-300/40 bg-gradient-to-br from-blue-700 to-indigo-900',
                        isSel && 'ring-3 ring-amber-400',
                      )}
                    >
                      {card.faceUp && (
                        <>
                          <div className="flex w-full items-center justify-between text-xs font-bold leading-none sm:text-sm">
                            <span>{rankLabel(card.rank)}</span>
                            <span>{SUIT_SYMBOL[card.suit]}</span>
                          </div>
                          {isLast && (
                            <div className="text-center text-xl sm:text-2xl">{SUIT_SYMBOL[card.suit]}</div>
                          )}
                          <div className="w-full text-right text-xs font-bold leading-none sm:text-sm">
                            {rankLabel(card.rank)}
                          </div>
                        </>
                      )}
                    </button>
                  )
                })
              )}
            </div>
          ))}
        </div>
      </div>
    </WorkspaceFrame>
  )
}
