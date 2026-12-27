import { Bot, Crown, RotateCcw, Undo2, Users } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type Side = 'red' | 'black'
type GameMode = 'ai' | '2p'

interface CheckerPiece {
  side: Side
  king: boolean
}

interface CheckerMove {
  fromR: number
  fromC: number
  toR: number
  toC: number
  captured?: [number, number]
}

interface CheckersState {
  board: (CheckerPiece | null)[][]
  turn: Side
  mustJumpFrom: [number, number] | null
  redCaptured: number
  blackCaptured: number
  moves: number
}

function createInitialBoard(): (CheckerPiece | null)[][] {
  const board: (CheckerPiece | null)[][] = Array.from({ length: 8 }, () =>
    Array.from({ length: 8 }, () => null),
  )
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if ((r + c) % 2 === 1) {
        if (r < 3) board[r][c] = { side: 'black', king: false }
        else if (r > 4) board[r][c] = { side: 'red', king: false }
      }
    }
  }
  return board
}

function createInitialState(): CheckersState {
  return {
    board: createInitialBoard(),
    turn: 'red',
    mustJumpFrom: null,
    redCaptured: 0,
    blackCaptured: 0,
    moves: 0,
  }
}

function cloneBoard(board: readonly (readonly (CheckerPiece | null)[])[]): (CheckerPiece | null)[][] {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)))
}

function pieceDirs(piece: CheckerPiece): readonly (readonly [number, number])[] {
  if (piece.king) return [[-1, -1], [-1, 1], [1, -1], [1, 1]]
  return piece.side === 'red' ? [[-1, -1], [-1, 1]] : [[1, -1], [1, 1]]
}

function getJumpsFrom(
  board: readonly (readonly (CheckerPiece | null)[])[],
  r: number,
  c: number,
): CheckerMove[] {
  const piece = board[r][c]
  if (!piece) return []
  const jumps: CheckerMove[] = []
  for (const [dr, dc] of pieceDirs(piece)) {
    const midR = r + dr
    const midC = c + dc
    const toR = r + dr * 2
    const toC = c + dc * 2
    if (toR < 0 || toR >= 8 || toC < 0 || toC >= 8) continue
    const mid = board[midR][midC]
    if (mid && mid.side !== piece.side && !board[toR][toC]) {
      jumps.push({ fromR: r, fromC: c, toR, toC, captured: [midR, midC] })
    }
  }
  return jumps
}

function getLegalMoves(state: CheckersState): CheckerMove[] {
  if (state.mustJumpFrom) {
    const [r, c] = state.mustJumpFrom
    return getJumpsFrom(state.board, r, c)
  }

  const jumps: CheckerMove[] = []
  const simples: CheckerMove[] = []

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = state.board[r][c]
      if (!piece || piece.side !== state.turn) continue
      const pieceJumps = getJumpsFrom(state.board, r, c)
      jumps.push(...pieceJumps)
      if (jumps.length === 0) {
        for (const [dr, dc] of pieceDirs(piece)) {
          const nr = r + dr
          const nc = c + dc
          if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && !state.board[nr][nc]) {
            simples.push({ fromR: r, fromC: c, toR: nr, toC: nc })
          }
        }
      }
    }
  }

  return jumps.length > 0 ? jumps : simples
}

function applyCheckerMove(state: CheckersState, move: CheckerMove): CheckersState {
  const board = cloneBoard(state.board)
  const piece = board[move.fromR][move.fromC]
  if (!piece) return state

  board[move.fromR][move.fromC] = null
  const crowned =
    !piece.king && ((piece.side === 'red' && move.toR === 0) || (piece.side === 'black' && move.toR === 7))
  board[move.toR][move.toC] = { side: piece.side, king: piece.king || crowned }

  let { redCaptured, blackCaptured } = state
  if (move.captured) {
    const [cr, cc] = move.captured
    board[cr][cc] = null
    if (state.turn === 'red') redCaptured += 1
    else blackCaptured += 1

    // American Checkers: continue multi-jump unless newly crowned
    if (!crowned) {
      const furtherJumps = getJumpsFrom(board, move.toR, move.toC)
      if (furtherJumps.length > 0) {
        return {
          board,
          turn: state.turn,
          mustJumpFrom: [move.toR, move.toC],
          redCaptured,
          blackCaptured,
          moves: state.moves + 1,
        }
      }
    }
  }

  return {
    board,
    turn: state.turn === 'red' ? 'black' : 'red',
    mustJumpFrom: null,
    redCaptured,
    blackCaptured,
    moves: state.moves + 1,
  }
}

function evaluateCheckers(state: CheckersState): number {
  let score = 0
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c]
      if (!p) continue
      const base = p.king ? 175 : 100
      const centerBonus = c >= 2 && c <= 5 && r >= 2 && r <= 5 ? 10 : 0
      const advanceBonus = p.king ? 0 : p.side === 'black' ? r * 5 : (7 - r) * 5
      const backRowDefense = !p.king && ((p.side === 'black' && r === 0) || (p.side === 'red' && r === 7)) ? 12 : 0
      const total = base + centerBonus + advanceBonus + backRowDefense
      score += p.side === 'black' ? total : -total
    }
  }
  return score
}

function minimaxCheckers(
  state: CheckersState,
  depth: number,
  alpha: number,
  beta: number,
): number {
  const moves = getLegalMoves(state)
  if (moves.length === 0) {
    return state.turn === 'black' ? -10000 - depth : 10000 + depth
  }
  if (depth === 0) return evaluateCheckers(state)

  const maximizing = state.turn === 'black'
  if (maximizing) {
    let best = -Infinity
    let a = alpha
    for (const m of moves) {
      const next = applyCheckerMove(state, m)
      const nextDepth = next.turn === state.turn ? depth : depth - 1
      const val = minimaxCheckers(next, nextDepth, a, beta)
      if (val > best) best = val
      if (best > a) a = best
      if (beta <= a) break
    }
    return best
  } else {
    let best = Infinity
    let b = beta
    for (const m of moves) {
      const next = applyCheckerMove(state, m)
      const nextDepth = next.turn === state.turn ? depth : depth - 1
      const val = minimaxCheckers(next, nextDepth, alpha, b)
      if (val < best) best = val
      if (best < b) b = best
      if (b <= alpha) break
    }
    return best
  }
}

function chooseAiCheckerMove(state: CheckersState): CheckerMove | null {
  const moves = getLegalMoves(state)
  if (moves.length === 0) return null
  let bestScore = -Infinity
  let bestMoves: CheckerMove[] = []

  for (const m of moves) {
    const next = applyCheckerMove(state, m)
    const val = minimaxCheckers(next, 3, -Infinity, Infinity)
    if (val > bestScore) {
      bestScore = val
      bestMoves = [m]
    } else if (val === bestScore) {
      bestMoves.push(m)
    }
  }
  return bestMoves[Math.floor(Math.random() * bestMoves.length)] ?? moves[0]
}

export default function CheckersApp() {
  const [history, setHistory] = useState<CheckersState[]>(() => [createInitialState()])
  const [mode, setMode] = useState<GameMode>('ai')
  const [selected, setSelected] = useState<[number, number] | null>(null)

  const state = history[history.length - 1]
  const legalMoves = useMemo(() => getLegalMoves(state), [state])
  const hasForcedJump = legalMoves.some((m) => !!m.captured)

  const winner: Side | null = useMemo(() => {
    if (legalMoves.length === 0) {
      return state.turn === 'red' ? 'black' : 'red'
    }
    return null
  }, [legalMoves.length, state.turn])

  // Auto-play Black in AI mode
  useEffect(() => {
    if (mode !== 'ai' || state.turn !== 'black' || winner) return
    const timer = setTimeout(() => {
      const move = chooseAiCheckerMove(state)
      if (move) {
        setHistory((prev) => [...prev, applyCheckerMove(prev[prev.length - 1], move)])
      }
    }, 340)
    return () => clearTimeout(timer)
  }, [mode, state, winner])

  const activeSelection = state.mustJumpFrom ?? selected

  const targetMap = useMemo(() => {
    const map = new Map<string, CheckerMove>()
    if (!activeSelection) return map
    const [sr, sc] = activeSelection
    for (const m of legalMoves) {
      if (m.fromR === sr && m.fromC === sc) {
        map.set(`${m.toR},${m.toC}`, m)
      }
    }
    return map
  }, [activeSelection, legalMoves])

  const movableSources = useMemo(() => {
    const set = new Set<string>()
    for (const m of legalMoves) set.add(`${m.fromR},${m.fromC}`)
    return set
  }, [legalMoves])

  function handleSquareClick(r: number, c: number) {
    if (winner) return
    if (mode === 'ai' && state.turn === 'black') return

    const move = targetMap.get(`${r},${c}`)
    if (move) {
      const next = applyCheckerMove(state, move)
      setHistory((prev) => [...prev, next])
      setSelected(next.mustJumpFrom)
      return
    }

    if (state.mustJumpFrom) return

    if (movableSources.has(`${r},${c}`)) {
      setSelected(selected && selected[0] === r && selected[1] === c ? null : [r, c])
    } else {
      setSelected(null)
    }
  }

  function handleUndo() {
    if (history.length <= 1) return
    if (mode === 'ai') {
      // Rewind back to previous Red turn
      let idx = history.length - 2
      while (idx > 0 && history[idx].turn !== 'red') idx -= 1
      setHistory((prev) => prev.slice(0, idx + 1))
    } else {
      setHistory((prev) => prev.slice(0, prev.length - 1))
    }
    setSelected(null)
  }

  function resetGame(nextMode: GameMode = mode) {
    setMode(nextMode)
    setHistory([createInitialState()])
    setSelected(null)
  }

  return (
    <WorkspaceFrame
      title="Checkers"
      subtitle="American 8×8 rules with forced captures, multi-jump chains, king crowning, and minimax AI."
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
          <Button type="button" size="sm" onClick={() => resetGame()} className="gap-1.5">
            <RotateCcw className="size-3.5" /> Restart
          </Button>
        </>
      }
    >
      <div className="mx-auto flex w-full max-w-[540px] flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card px-4 py-3">
          <div className="flex items-center gap-3 text-sm">
            <span className="flex items-center gap-1.5 font-medium">
              <span className="size-3.5 rounded-full bg-red-600 ring-1 ring-red-900/40" />
              Red: {state.redCaptured}
            </span>
            <span className="text-muted-foreground">·</span>
            <span className="flex items-center gap-1.5 font-medium">
              <span className="size-3.5 rounded-full bg-zinc-900 ring-1 ring-zinc-500" />
              {mode === 'ai' ? 'Black (AI)' : 'Black'}: {state.blackCaptured}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {hasForcedJump && !winner && <StatusPill label="Forced Jump" tone="warning" />}
            <StatusPill
              label={
                winner
                  ? `${winner === 'red' ? 'Red' : 'Black'} Wins!`
                  : state.mustJumpFrom
                    ? 'Continue Multi-Jump'
                    : `${state.turn === 'red' ? 'Red' : mode === 'ai' ? 'Black (AI)' : 'Black'} to Move`
              }
              tone={winner ? 'success' : state.turn === 'red' ? 'danger' : 'info'}
            />
          </div>
        </div>

        <div className="grid aspect-square w-full grid-cols-8 overflow-hidden rounded-xl border-2 border-border shadow-md select-none">
          {state.board.map((row, r) =>
            row.map((piece, c) => {
              const isDark = (r + c) % 2 === 1
              const isSelected = activeSelection?.[0] === r && activeSelection?.[1] === c
              const isTarget = targetMap.has(`${r},${c}`)
              const canMove = movableSources.has(`${r},${c}`) && !(mode === 'ai' && state.turn === 'black')

              return (
                <button
                  key={`${r}-${c}`}
                  type="button"
                  onClick={() => handleSquareClick(r, c)}
                  aria-label={`Row ${r + 1} Column ${c + 1}`}
                  className={cn(
                    'relative flex items-center justify-center transition-colors',
                    isDark ? 'bg-stone-700 dark:bg-stone-800' : 'bg-stone-200 dark:bg-stone-300/80',
                    isSelected && 'bg-blue-600/70!',
                    isTarget && 'bg-emerald-600/65!',
                  )}
                >
                  {isTarget && !piece && (
                    <span className="size-3.5 rounded-full bg-emerald-200 shadow-xs" />
                  )}
                  {piece && (
                    <div
                      className={cn(
                        'flex size-[74%] items-center justify-center rounded-full border-2 shadow-md transition-transform',
                        piece.side === 'red'
                          ? 'border-red-300 bg-gradient-to-b from-red-500 to-red-700 text-amber-200'
                          : 'border-zinc-500 bg-gradient-to-b from-zinc-700 to-zinc-950 text-amber-300',
                        canMove && 'ring-2 ring-amber-400/80 hover:scale-105',
                        isSelected && 'scale-105 ring-2 ring-white',
                      )}
                    >
                      {piece.king && <Crown className="size-4 sm:size-5" />}
                    </div>
                  )}
                </button>
              )
            }),
          )}
        </div>

        <p className="text-center text-xs text-muted-foreground">
          Pieces with a golden halo have legal moves. Captures are mandatory under American Checkers rules.
        </p>
      </div>
    </WorkspaceFrame>
  )
}
