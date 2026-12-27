import { Bot, Dices, RotateCcw, Users } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type Player = 'white' | 'black'
type GameMode = 'ai' | '2p'

// Board points 0..23 correspond to points 1..24.
// Positive = White checkers (moving 23 -> 0, home 0..5, bear off -1)
// Negative = Black checkers (moving 0 -> 23, home 18..23, bear off 24)
interface BgState {
  points: number[]
  barWhite: number
  barBlack: number
  offWhite: number
  offBlack: number
  turn: Player
  dice: number[]
  rolled: [number, number] | null
  winner: Player | null
  lastNote: string
}

interface BgMove {
  from: number | 'bar'
  to: number | 'off'
  dieIndex: number
  dieValue: number
  hit: boolean
}

function createInitialBgState(): BgState {
  const points = Array.from({ length: 24 }, () => 0)
  // Standard Backgammon setup
  points[23] = 2 // Point 24: 2 White
  points[12] = 5 // Point 13: 5 White
  points[7] = 3 // Point 8: 3 White
  points[5] = 5 // Point 6: 5 White

  points[0] = -2 // Point 1: 2 Black
  points[11] = -5 // Point 12: 5 Black
  points[16] = -3 // Point 17: 3 Black
  points[18] = -5 // Point 19: 5 Black

  return {
    points,
    barWhite: 0,
    barBlack: 0,
    offWhite: 0,
    offBlack: 0,
    turn: 'white',
    dice: [],
    rolled: null,
    winner: null,
    lastNote: 'Roll the dice to begin.',
  }
}

function signOf(player: Player): number {
  return player === 'white' ? 1 : -1
}

function canBearOff(state: BgState, player: Player): boolean {
  if (player === 'white') {
    if (state.barWhite > 0) return false
    for (let i = 6; i < 24; i++) {
      if (state.points[i] > 0) return false
    }
    return true
  } else {
    if (state.barBlack > 0) return false
    for (let i = 0; i < 18; i++) {
      if (state.points[i] < 0) return false
    }
    return true
  }
}

function canLandOn(points: readonly number[], idx: number, player: Player): { ok: boolean; hit: boolean } {
  const v = points[idx]
  if (player === 'white') {
    if (v >= 0) return { ok: true, hit: false }
    if (v === -1) return { ok: true, hit: true }
    return { ok: false, hit: false }
  } else {
    if (v <= 0) return { ok: true, hit: false }
    if (v === 1) return { ok: true, hit: true }
    return { ok: false, hit: false }
  }
}

function getLegalMoves(state: BgState): BgMove[] {
  if (state.winner || state.dice.length === 0) return []
  const player = state.turn
  const moves: BgMove[] = []
  const seenDieVals = new Set<number>()

  for (let di = 0; di < state.dice.length; di++) {
    const die = state.dice[di]
    if (seenDieVals.has(die)) continue
    seenDieVals.add(die)

    const onBar = player === 'white' ? state.barWhite : state.barBlack
    if (onBar > 0) {
      const target = player === 'white' ? 24 - die : die - 1
      const landing = canLandOn(state.points, target, player)
      if (landing.ok) {
        moves.push({ from: 'bar', to: target, dieIndex: di, dieValue: die, hit: landing.hit })
      }
      continue
    }

    const bearingOff = canBearOff(state, player)

    for (let i = 0; i < 24; i++) {
      const count = state.points[i]
      if (player === 'white' ? count <= 0 : count >= 0) continue

      const dest = player === 'white' ? i - die : i + die
      if (dest >= 0 && dest < 24) {
        const landing = canLandOn(state.points, dest, player)
        if (landing.ok) {
          moves.push({ from: i, to: dest, dieIndex: di, dieValue: die, hit: landing.hit })
        }
      } else if (bearingOff) {
        if (player === 'white') {
          if (dest === -1) {
            moves.push({ from: i, to: 'off', dieIndex: di, dieValue: die, hit: false })
          } else if (dest < -1) {
            // Valid only if no White checker sits on a higher home point (i+1..5)
            let hasHigher = false
            for (let k = i + 1; k <= 5; k++) {
              if (state.points[k] > 0) hasHigher = true
            }
            if (!hasHigher) {
              moves.push({ from: i, to: 'off', dieIndex: di, dieValue: die, hit: false })
            }
          }
        } else {
          if (dest === 24) {
            moves.push({ from: i, to: 'off', dieIndex: di, dieValue: die, hit: false })
          } else if (dest > 24) {
            let hasFurther = false
            for (let k = 18; k < i; k++) {
              if (state.points[k] < 0) hasFurther = true
            }
            if (!hasFurther) {
              moves.push({ from: i, to: 'off', dieIndex: di, dieValue: die, hit: false })
            }
          }
        }
      }
    }
  }

  return moves
}

function applyBgMove(state: BgState, move: BgMove): BgState {
  const points = state.points.slice()
  let { barWhite, barBlack, offWhite, offBlack } = state
  const s = signOf(state.turn)

  if (move.from === 'bar') {
    if (state.turn === 'white') barWhite -= 1
    else barBlack -= 1
  } else {
    points[move.from] -= s
  }

  if (move.to === 'off') {
    if (state.turn === 'white') offWhite += 1
    else offBlack += 1
  } else {
    if (move.hit) {
      points[move.to] = 0
      if (state.turn === 'white') barBlack += 1
      else barWhite += 1
    }
    points[move.to] += s
  }

  const nextDice = state.dice.slice()
  nextDice.splice(move.dieIndex, 1)

  const winner: Player | null = offWhite === 15 ? 'white' : offBlack === 15 ? 'black' : null
  const labelFrom = move.from === 'bar' ? 'Bar' : `Pt ${move.from + 1}`
  const labelTo = move.to === 'off' ? 'Off' : `Pt ${move.to + 1}`
  const note = `${state.turn === 'white' ? 'White' : 'Black'}: ${labelFrom} → ${labelTo}${move.hit ? ' (Hit!)' : ''}`

  const intermediate: BgState = {
    ...state,
    points,
    barWhite,
    barBlack,
    offWhite,
    offBlack,
    dice: winner ? [] : nextDice,
    winner,
    lastNote: winner ? `${winner === 'white' ? 'White' : 'Black'} wins the game!` : note,
  }

  if (winner) return intermediate

  // If no dice remain or no legal moves remain, switch turn
  if (intermediate.dice.length === 0 || getLegalMoves(intermediate).length === 0) {
    const nextTurn: Player = state.turn === 'white' ? 'black' : 'white'
    const stalled = intermediate.dice.length > 0
    return {
      ...intermediate,
      turn: nextTurn,
      dice: [],
      rolled: null,
      lastNote: stalled
        ? `${note} · No further legal moves, ${nextTurn === 'white' ? 'White' : 'Black'}'s turn.`
        : `${note} · ${nextTurn === 'white' ? 'White' : 'Black'}'s turn.`,
    }
  }

  return intermediate
}

function rollDiceForState(state: BgState): BgState {
  if (state.winner || state.dice.length > 0) return state
  const d1 = Math.floor(Math.random() * 6) + 1
  const d2 = Math.floor(Math.random() * 6) + 1
  const dice = d1 === d2 ? [d1, d1, d1, d1] : [d1, d2]
  const next: BgState = {
    ...state,
    dice,
    rolled: [d1, d2],
    lastNote: `${state.turn === 'white' ? 'White' : 'Black'} rolled ${d1} & ${d2}${d1 === d2 ? ' (Doubles!)' : ''}.`,
  }
  if (getLegalMoves(next).length === 0) {
    const nextTurn: Player = state.turn === 'white' ? 'black' : 'white'
    return {
      ...next,
      turn: nextTurn,
      dice: [],
      lastNote: `${state.turn === 'white' ? 'White' : 'Black'} rolled ${d1}-${d2} with no legal moves. Turn passed.`,
    }
  }
  return next
}

function scoreBlackState(state: BgState): number {
  let score = state.offBlack * 60 + state.barWhite * 45 - state.barBlack * 55
  for (let i = 0; i < 24; i++) {
    const v = state.points[i]
    if (v < 0) {
      const count = -v
      // Advancing toward 23 is good
      score += count * (i * 1.4)
      // Making a safe point (>=2) is strong, especially in home board
      if (count >= 2) score += i >= 18 ? 18 : 10
      // Single blot is risky
      if (count === 1) score -= i >= 12 ? 12 : 16
    }
  }
  return score
}

function chooseAiBgMove(state: BgState): BgMove | null {
  const moves = getLegalMoves(state)
  if (moves.length === 0) return null
  let best = moves[0]
  let bestScore = -Infinity
  for (const m of moves) {
    const next = applyBgMove(state, m)
    const s = scoreBlackState(next) + (m.hit ? 14 : 0) + (m.to === 'off' ? 35 : 0)
    if (s > bestScore) {
      bestScore = s
      best = m
    }
  }
  return best
}

function pipCount(state: BgState, player: Player): number {
  let pips = 0
  if (player === 'white') {
    pips += state.barWhite * 25
    for (let i = 0; i < 24; i++) {
      if (state.points[i] > 0) pips += state.points[i] * (i + 1)
    }
  } else {
    pips += state.barBlack * 25
    for (let i = 0; i < 24; i++) {
      if (state.points[i] < 0) pips += -state.points[i] * (24 - i)
    }
  }
  return pips
}

export default function BackgammonApp() {
  const [state, setState] = useState<BgState>(() => createInitialBgState())
  const [mode, setMode] = useState<GameMode>('ai')
  const [selectedFrom, setSelectedFrom] = useState<number | 'bar' | null>(null)

  const legalMoves = useMemo(() => getLegalMoves(state), [state])

  // AI turn automation for Black
  useEffect(() => {
    if (mode !== 'ai' || state.turn !== 'black' || state.winner) return
    const timer = setTimeout(() => {
      setState((prev) => {
        if (prev.turn !== 'black' || prev.winner) return prev
        if (prev.dice.length === 0) {
          return rollDiceForState(prev)
        }
        const move = chooseAiBgMove(prev)
        return move ? applyBgMove(prev, move) : prev
      })
    }, 520)
    return () => clearTimeout(timer)
  }, [mode, state])

  const selectableSources = useMemo(() => {
    const s = new Set<number | 'bar'>()
    for (const m of legalMoves) s.add(m.from)
    return s
  }, [legalMoves])

  const targetMoves = useMemo(() => {
    const map = new Map<number | 'off', BgMove>()
    if (selectedFrom === null) return map
    for (const m of legalMoves) {
      if (m.from === selectedFrom && !map.has(m.to)) {
        map.set(m.to, m)
      }
    }
    return map
  }, [legalMoves, selectedFrom])

  function handleRoll() {
    if (state.winner || state.dice.length > 0) return
    if (mode === 'ai' && state.turn === 'black') return
    const next = rollDiceForState(state)
    if (next.turn !== state.turn) {
      toast.info(next.lastNote)
    }
    setState(next)
    setSelectedFrom(null)
  }

  function handlePointClick(ptIdx: number) {
    if (state.winner || state.dice.length === 0) return
    if (mode === 'ai' && state.turn === 'black') return

    const move = targetMoves.get(ptIdx)
    if (move) {
      setState((prev) => applyBgMove(prev, move))
      setSelectedFrom(null)
      return
    }

    if (selectableSources.has(ptIdx)) {
      setSelectedFrom(ptIdx === selectedFrom ? null : ptIdx)
    } else {
      setSelectedFrom(null)
    }
  }

  function handleBarClick() {
    if (state.winner || state.dice.length === 0) return
    if (mode === 'ai' && state.turn === 'black') return
    if (selectableSources.has('bar')) {
      setSelectedFrom(selectedFrom === 'bar' ? null : 'bar')
    }
  }

  function handleBearOffClick() {
    const move = targetMoves.get('off')
    if (move) {
      setState((prev) => applyBgMove(prev, move))
      setSelectedFrom(null)
    }
  }

  function resetGame(nextMode: GameMode = mode) {
    setMode(nextMode)
    setState(createInitialBgState())
    setSelectedFrom(null)
  }

  const topLeft = [12, 13, 14, 15, 16, 17] // Points 13..18
  const topRight = [18, 19, 20, 21, 22, 23] // Points 19..24
  const botLeft = [11, 10, 9, 8, 7, 6] // Points 12..7
  const botRight = [5, 4, 3, 2, 1, 0] // Points 6..1

  function renderPoint(ptIdx: number, isTop: boolean) {
    const count = state.points[ptIdx]
    const abs = Math.abs(count)
    const isWhite = count > 0
    const isSelected = selectedFrom === ptIdx
    const isTarget = targetMoves.has(ptIdx)
    const isSource = selectableSources.has(ptIdx) && !(mode === 'ai' && state.turn === 'black')
    const darkTri = ptIdx % 2 === 0

    return (
      <button
        key={ptIdx}
        type="button"
        onClick={() => handlePointClick(ptIdx)}
        className={cn(
          'relative flex h-44 flex-1 flex-col items-center justify-between py-1.5 transition-colors',
          isTop ? 'flex-col' : 'flex-col-reverse',
          isTarget && 'bg-emerald-500/20 ring-2 ring-inset ring-emerald-500',
          isSelected && 'bg-blue-500/20 ring-2 ring-inset ring-blue-500',
        )}
      >
        {/* Triangle backdrop */}
        <div
          className={cn(
            'pointer-events-none absolute inset-x-1 h-36 opacity-80',
            isTop ? 'top-0' : 'bottom-0',
          )}
          style={{
            clipPath: isTop ? 'polygon(0 0, 100% 0, 50% 100%)' : 'polygon(50% 0, 0 100%, 100% 100%)',
            backgroundColor: darkTri ? 'rgba(120, 53, 15, 0.45)' : 'rgba(217, 119, 6, 0.22)',
          }}
        />

        {/* Point number */}
        <span className="relative z-10 text-[10px] font-mono text-muted-foreground">{ptIdx + 1}</span>

        {/* Checkers stack */}
        <div
          className={cn(
            'relative z-10 flex flex-1 flex-col items-center gap-0.5 py-1',
            isTop ? 'justify-start' : 'justify-end',
          )}
        >
          {Array.from({ length: Math.min(abs, 5) }).map((_, idx) => (
            <div
              key={idx}
              className={cn(
                'flex size-7 items-center justify-center rounded-full border-2 text-[11px] font-bold shadow-xs transition-transform sm:size-8',
                isWhite
                  ? 'border-amber-900/50 bg-amber-50 text-zinc-900'
                  : 'border-zinc-500 bg-zinc-900 text-amber-50',
                isSource && idx === Math.min(abs, 5) - 1 && 'ring-2 ring-amber-400',
              )}
            >
              {idx === 4 && abs > 5 ? abs : ''}
            </div>
          ))}
        </div>
      </button>
    )
  }

  return (
    <WorkspaceFrame
      title="Backgammon"
      subtitle="White moves 24 → 1 (bear off bottom-right). Black moves 1 → 24 (bear off top-right). Hit blots, enter from bar & bear off."
      actions={
        <>
          <div className="flex rounded-md border p-0.5">
            <Button
              type="button"
              size="sm"
              variant={mode === 'ai' ? 'secondary' : 'ghost'}
              onClick={() => resetGame('ai')}
              className="h-7 gap-1 px-2.5"
            >
              <Bot className="size-3.5" /> vs AI
            </Button>
            <Button
              type="button"
              size="sm"
              variant={mode === '2p' ? 'secondary' : 'ghost'}
              onClick={() => resetGame('2p')}
              className="h-7 gap-1 px-2.5"
            >
              <Users className="size-3.5" /> 2-Player
            </Button>
          </div>
          <Button type="button" size="sm" onClick={() => resetGame()} className="gap-1.5">
            <RotateCcw className="size-3.5" /> New Game
          </Button>
        </>
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <StatusPill
            label={
              state.winner
                ? `${state.winner === 'white' ? 'White' : 'Black'} Wins!`
                : `${state.turn === 'white' ? 'White' : mode === 'ai' ? 'Black (AI)' : 'Black'}'s Turn`
            }
            tone={state.winner ? 'success' : state.turn === 'white' ? 'info' : 'warning'}
          />
          <span className="text-xs text-muted-foreground">{state.lastNote}</span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            {state.dice.length > 0 ? (
              state.dice.map((d, i) => (
                <span
                  key={`${d}-${i}`}
                  className="flex size-8 items-center justify-center rounded-lg border-2 border-primary/40 bg-primary/10 font-mono text-sm font-bold"
                >
                  {d}
                </span>
              ))
            ) : (
              <span className="text-xs text-muted-foreground">No active dice</span>
            )}
          </div>
          <Button
            type="button"
            size="sm"
            onClick={handleRoll}
            disabled={!!state.winner || state.dice.length > 0 || (mode === 'ai' && state.turn === 'black')}
            className="gap-1.5"
          >
            <Dices className="size-4" /> Roll Dice
          </Button>
        </div>
      </div>

      {/* Board */}
      <div className="overflow-x-auto">
        <div className="mx-auto flex min-w-[700px] max-w-4xl flex-col overflow-hidden rounded-2xl border-4 border-amber-900/60 bg-amber-950/10 shadow-lg select-none">
          {/* Top Half (Points 13-18 | BAR | Points 19-24 | Black Off) */}
          <div className="flex border-b border-amber-900/30">
            <div className="flex flex-1">{topLeft.map((i) => renderPoint(i, true))}</div>

            {/* Center Bar (Top) */}
            <button
              type="button"
              onClick={handleBarClick}
              className={cn(
                'flex w-14 flex-col items-center justify-center gap-1 border-x-2 border-amber-900/50 bg-amber-950/30 p-1 text-xs',
                selectedFrom === 'bar' && 'ring-2 ring-inset ring-blue-500',
                selectableSources.has('bar') && state.turn === 'white' && 'ring-2 ring-inset ring-amber-400',
              )}
              title="Bar (White captured checkers)"
            >
              <span className="text-[10px] font-semibold uppercase text-muted-foreground">Bar</span>
              {state.barWhite > 0 && (
                <span className="flex size-8 items-center justify-center rounded-full border-2 border-amber-900/60 bg-amber-50 font-bold text-zinc-900">
                  {state.barWhite}
                </span>
              )}
            </button>

            <div className="flex flex-1">{topRight.map((i) => renderPoint(i, true))}</div>

            {/* Black Bear-off Tray */}
            <button
              type="button"
              onClick={handleBearOffClick}
              disabled={!(targetMoves.has('off') && state.turn === 'black')}
              className={cn(
                'flex w-16 flex-col items-center justify-center gap-1 border-l-2 border-amber-900/40 bg-muted/40 p-1 text-center text-[10px]',
                targetMoves.has('off') && state.turn === 'black' && 'bg-emerald-500/25 ring-2 ring-inset ring-emerald-500',
              )}
            >
              <span className="font-semibold uppercase text-muted-foreground">B Off</span>
              <span className="text-lg font-bold">{state.offBlack}</span>
              <span className="text-muted-foreground">/ 15</span>
            </button>
          </div>

          {/* Bottom Half (Points 12-7 | BAR | Points 6-1 | White Off) */}
          <div className="flex">
            <div className="flex flex-1">{botLeft.map((i) => renderPoint(i, false))}</div>

            {/* Center Bar (Bottom) */}
            <button
              type="button"
              onClick={handleBarClick}
              className={cn(
                'flex w-14 flex-col items-center justify-center gap-1 border-x-2 border-amber-900/50 bg-amber-950/30 p-1 text-xs',
                selectedFrom === 'bar' && 'ring-2 ring-inset ring-blue-500',
                selectableSources.has('bar') && state.turn === 'black' && 'ring-2 ring-inset ring-amber-400',
              )}
              title="Bar (Black captured checkers)"
            >
              {state.barBlack > 0 && (
                <span className="flex size-8 items-center justify-center rounded-full border-2 border-zinc-500 bg-zinc-900 font-bold text-amber-50">
                  {state.barBlack}
                </span>
              )}
              <span className="text-[10px] font-semibold uppercase text-muted-foreground">Bar</span>
            </button>

            <div className="flex flex-1">{botRight.map((i) => renderPoint(i, false))}</div>

            {/* White Bear-off Tray */}
            <button
              type="button"
              onClick={handleBearOffClick}
              disabled={!(targetMoves.has('off') && state.turn === 'white')}
              className={cn(
                'flex w-16 flex-col items-center justify-center gap-1 border-l-2 border-amber-900/40 bg-muted/40 p-1 text-center text-[10px]',
                targetMoves.has('off') && state.turn === 'white' && 'bg-emerald-500/25 ring-2 ring-inset ring-emerald-500',
              )}
            >
              <span className="font-semibold uppercase text-muted-foreground">W Off</span>
              <span className="text-lg font-bold">{state.offWhite}</span>
              <span className="text-muted-foreground">/ 15</span>
            </button>
          </div>
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <div>
          White Pip Count: <strong className="text-foreground">{pipCount(state, 'white')}</strong> · Off:{' '}
          <strong className="text-foreground">{state.offWhite}/15</strong>
        </div>
        <div>
          Black Pip Count: <strong className="text-foreground">{pipCount(state, 'black')}</strong> · Off:{' '}
          <strong className="text-foreground">{state.offBlack}/15</strong>
        </div>
      </div>
    </WorkspaceFrame>
  )
}
