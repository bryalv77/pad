import { Bot, FlipVertical2, RotateCcw, Undo2, Users } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type Color = 'w' | 'b'
type PieceType = 'P' | 'N' | 'B' | 'R' | 'Q' | 'K'
type GameMode = 'ai' | '2p'

interface Piece {
  color: Color
  type: PieceType
}

interface CastlingRights {
  wK: boolean
  wQ: boolean
  bK: boolean
  bQ: boolean
}

interface ChessMove {
  from: number
  to: number
  piece: Piece
  captured?: Piece
  promotion?: PieceType
  enPassant?: boolean
  castle?: 'K' | 'Q'
  san?: string
}

interface ChessState {
  board: (Piece | null)[]
  turn: Color
  castling: CastlingRights
  enPassantTarget: number | null
  halfmoveClock: number
  history: ChessMove[]
  capturedByWhite: PieceType[]
  capturedByBlack: PieceType[]
}

const PIECE_UNICODE: Record<Color, Record<PieceType, string>> = {
  w: { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙' },
  b: { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' },
}

const PIECE_VALUES: Record<PieceType, number> = {
  P: 100,
  N: 320,
  B: 330,
  R: 500,
  Q: 900,
  K: 20000,
}

const PAWN_PST = [
  0, 0, 0, 0, 0, 0, 0, 0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
  5, 5, 10, 25, 25, 10, 5, 5,
  0, 0, 0, 20, 20, 0, 0, 0,
  5, -5, -10, 0, 0, -10, -5, 5,
  5, 10, 10, -20, -20, 10, 10, 5,
  0, 0, 0, 0, 0, 0, 0, 0,
]

const KNIGHT_PST = [
  -50, -40, -30, -30, -30, -30, -40, -50,
  -40, -20, 0, 0, 0, 0, -20, -40,
  -30, 0, 10, 15, 15, 10, 0, -30,
  -30, 5, 15, 20, 20, 15, 5, -30,
  -30, 0, 15, 20, 20, 15, 0, -30,
  -30, 5, 10, 15, 15, 10, 5, -30,
  -40, -20, 0, 5, 5, 0, -20, -40,
  -50, -40, -30, -30, -30, -30, -40, -50,
]

const BISHOP_PST = [
  -20, -10, -10, -10, -10, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 10, 10, 5, 0, -10,
  -10, 5, 5, 10, 10, 5, 5, -10,
  -10, 0, 10, 10, 10, 10, 0, -10,
  -10, 10, 10, 10, 10, 10, 10, -10,
  -10, 5, 0, 0, 0, 0, 5, -10,
  -20, -10, -10, -10, -10, -10, -10, -20,
]

const KING_PST = [
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -20, -30, -30, -40, -40, -30, -30, -20,
  -10, -20, -20, -20, -20, -20, -20, -10,
  20, 20, 0, 0, 0, 0, 20, 20,
  20, 30, 10, 0, 0, 10, 30, 20,
]

const FILES = 'abcdefgh'

function rc(sq: number): [number, number] {
  return [Math.floor(sq / 8), sq % 8]
}

function sqIndex(r: number, c: number): number {
  return r * 8 + c
}

function sqName(sq: number): string {
  const [r, c] = rc(sq)
  return `${FILES[c]}${8 - r}`
}

function opponent(color: Color): Color {
  return color === 'w' ? 'b' : 'w'
}

function createInitialState(): ChessState {
  const board: (Piece | null)[] = Array.from({ length: 64 }, () => null)
  const backRank: readonly PieceType[] = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R']
  for (let c = 0; c < 8; c++) {
    board[sqIndex(0, c)] = { color: 'b', type: backRank[c] }
    board[sqIndex(1, c)] = { color: 'b', type: 'P' }
    board[sqIndex(6, c)] = { color: 'w', type: 'P' }
    board[sqIndex(7, c)] = { color: 'w', type: backRank[c] }
  }
  return {
    board,
    turn: 'w',
    castling: { wK: true, wQ: true, bK: true, bQ: true },
    enPassantTarget: null,
    halfmoveClock: 0,
    history: [],
    capturedByWhite: [],
    capturedByBlack: [],
  }
}

function findKing(board: readonly (Piece | null)[], color: Color): number {
  for (let i = 0; i < 64; i++) {
    const p = board[i]
    if (p && p.color === color && p.type === 'K') return i
  }
  return -1
}

function isSquareAttacked(board: readonly (Piece | null)[], target: number, byColor: Color): boolean {
  const [tr, tc] = rc(target)

  // Pawn attacks
  const pawnRow = byColor === 'w' ? tr + 1 : tr - 1
  if (pawnRow >= 0 && pawnRow < 8) {
    for (const dc of [-1, 1]) {
      const pc = tc + dc
      if (pc >= 0 && pc < 8) {
        const p = board[sqIndex(pawnRow, pc)]
        if (p && p.color === byColor && p.type === 'P') return true
      }
    }
  }

  // Knight attacks
  const knightOffsets = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1],
  ] as const
  for (const [dr, dc] of knightOffsets) {
    const r = tr + dr
    const c = tc + dc
    if (r >= 0 && r < 8 && c >= 0 && c < 8) {
      const p = board[sqIndex(r, c)]
      if (p && p.color === byColor && p.type === 'N') return true
    }
  }

  // King attacks
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue
      const r = tr + dr
      const c = tc + dc
      if (r >= 0 && r < 8 && c >= 0 && c < 8) {
        const p = board[sqIndex(r, c)]
        if (p && p.color === byColor && p.type === 'K') return true
      }
    }
  }

  // Rook / Queen (orthogonal)
  const orthoDirs = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const
  for (const [dr, dc] of orthoDirs) {
    let r = tr + dr
    let c = tc + dc
    while (r >= 0 && r < 8 && c >= 0 && c < 8) {
      const p = board[sqIndex(r, c)]
      if (p) {
        if (p.color === byColor && (p.type === 'R' || p.type === 'Q')) return true
        break
      }
      r += dr
      c += dc
    }
  }

  // Bishop / Queen (diagonal)
  const diagDirs = [[-1, -1], [-1, 1], [1, -1], [1, 1]] as const
  for (const [dr, dc] of diagDirs) {
    let r = tr + dr
    let c = tc + dc
    while (r >= 0 && r < 8 && c >= 0 && c < 8) {
      const p = board[sqIndex(r, c)]
      if (p) {
        if (p.color === byColor && (p.type === 'B' || p.type === 'Q')) return true
        break
      }
      r += dr
      c += dc
    }
  }

  return false
}

function inCheck(board: readonly (Piece | null)[], color: Color): boolean {
  const kingSq = findKing(board, color)
  return kingSq >= 0 && isSquareAttacked(board, kingSq, opponent(color))
}

function applyMoveRaw(state: ChessState, move: ChessMove): ChessState {
  const board = state.board.slice()
  const movedPiece: Piece = move.promotion ? { color: move.piece.color, type: move.promotion } : move.piece
  board[move.from] = null
  board[move.to] = movedPiece

  if (move.enPassant) {
    const [fromR] = rc(move.from)
    const [, toC] = rc(move.to)
    board[sqIndex(fromR, toC)] = null
  }

  if (move.castle) {
    const rank = move.piece.color === 'w' ? 7 : 0
    if (move.castle === 'K') {
      board[sqIndex(rank, 5)] = board[sqIndex(rank, 7)]
      board[sqIndex(rank, 7)] = null
    } else {
      board[sqIndex(rank, 3)] = board[sqIndex(rank, 0)]
      board[sqIndex(rank, 0)] = null
    }
  }

  const castling: CastlingRights = { ...state.castling }
  if (move.piece.type === 'K') {
    if (move.piece.color === 'w') {
      castling.wK = false
      castling.wQ = false
    } else {
      castling.bK = false
      castling.bQ = false
    }
  }
  if (move.from === 63 || move.to === 63) castling.wK = false
  if (move.from === 56 || move.to === 56) castling.wQ = false
  if (move.from === 7 || move.to === 7) castling.bK = false
  if (move.from === 0 || move.to === 0) castling.bQ = false

  let enPassantTarget: number | null = null
  if (move.piece.type === 'P' && Math.abs(move.to - move.from) === 16) {
    enPassantTarget = (move.from + move.to) / 2
  }

  const capturedByWhite = move.captured && move.piece.color === 'w'
    ? [...state.capturedByWhite, move.captured.type]
    : state.capturedByWhite
  const capturedByBlack = move.captured && move.piece.color === 'b'
    ? [...state.capturedByBlack, move.captured.type]
    : state.capturedByBlack

  return {
    board,
    turn: opponent(state.turn),
    castling,
    enPassantTarget,
    halfmoveClock: move.piece.type === 'P' || move.captured ? 0 : state.halfmoveClock + 1,
    history: [...state.history, move],
    capturedByWhite,
    capturedByBlack,
  }
}

function generateLegalMoves(state: ChessState, color: Color = state.turn): ChessMove[] {
  const pseudo: ChessMove[] = []
  const { board, castling, enPassantTarget } = state

  for (let sq = 0; sq < 64; sq++) {
    const piece = board[sq]
    if (!piece || piece.color !== color) continue
    const [r, c] = rc(sq)

    if (piece.type === 'P') {
      const dir = color === 'w' ? -1 : 1
      const startRow = color === 'w' ? 6 : 1
      const promoRow = color === 'w' ? 0 : 7
      const oneR = r + dir
      if (oneR >= 0 && oneR < 8) {
        const oneSq = sqIndex(oneR, c)
        if (!board[oneSq]) {
          pseudo.push({
            from: sq,
            to: oneSq,
            piece,
            promotion: oneR === promoRow ? 'Q' : undefined,
          })
          const twoR = r + dir * 2
          const twoSq = sqIndex(twoR, c)
          if (r === startRow && !board[twoSq]) {
            pseudo.push({ from: sq, to: twoSq, piece })
          }
        }
        for (const dc of [-1, 1]) {
          const nc = c + dc
          if (nc < 0 || nc >= 8) continue
          const capSq = sqIndex(oneR, nc)
          const target = board[capSq]
          if (target && target.color !== color) {
            pseudo.push({
              from: sq,
              to: capSq,
              piece,
              captured: target,
              promotion: oneR === promoRow ? 'Q' : undefined,
            })
          } else if (enPassantTarget === capSq) {
            const epPawn = board[sqIndex(r, nc)]
            if (epPawn && epPawn.color !== color && epPawn.type === 'P') {
              pseudo.push({
                from: sq,
                to: capSq,
                piece,
                captured: epPawn,
                enPassant: true,
              })
            }
          }
        }
      }
    } else if (piece.type === 'N') {
      const jumps = [
        [-2, -1], [-2, 1], [-1, -2], [-1, 2],
        [1, -2], [1, 2], [2, -1], [2, 1],
      ] as const
      for (const [dr, dc] of jumps) {
        const nr = r + dr
        const nc = c + dc
        if (nr < 0 || nr >= 8 || nc < 0 || nc >= 8) continue
        const to = sqIndex(nr, nc)
        const target = board[to]
        if (!target || target.color !== color) {
          pseudo.push({ from: sq, to, piece, captured: target ?? undefined })
        }
      }
    } else if (piece.type === 'K') {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue
          const nr = r + dr
          const nc = c + dc
          if (nr < 0 || nr >= 8 || nc < 0 || nc >= 8) continue
          const to = sqIndex(nr, nc)
          const target = board[to]
          if (!target || target.color !== color) {
            pseudo.push({ from: sq, to, piece, captured: target ?? undefined })
          }
        }
      }
      // Castling
      const rank = color === 'w' ? 7 : 0
      const enemy = opponent(color)
      if (sq === sqIndex(rank, 4) && !isSquareAttacked(board, sq, enemy)) {
        const canK = color === 'w' ? castling.wK : castling.bK
        const canQ = color === 'w' ? castling.wQ : castling.bQ
        if (
          canK &&
          !board[sqIndex(rank, 5)] &&
          !board[sqIndex(rank, 6)] &&
          board[sqIndex(rank, 7)]?.type === 'R' &&
          board[sqIndex(rank, 7)]?.color === color &&
          !isSquareAttacked(board, sqIndex(rank, 5), enemy) &&
          !isSquareAttacked(board, sqIndex(rank, 6), enemy)
        ) {
          pseudo.push({ from: sq, to: sqIndex(rank, 6), piece, castle: 'K' })
        }
        if (
          canQ &&
          !board[sqIndex(rank, 1)] &&
          !board[sqIndex(rank, 2)] &&
          !board[sqIndex(rank, 3)] &&
          board[sqIndex(rank, 0)]?.type === 'R' &&
          board[sqIndex(rank, 0)]?.color === color &&
          !isSquareAttacked(board, sqIndex(rank, 3), enemy) &&
          !isSquareAttacked(board, sqIndex(rank, 2), enemy)
        ) {
          pseudo.push({ from: sq, to: sqIndex(rank, 2), piece, castle: 'Q' })
        }
      }
    } else {
      const dirs: readonly (readonly [number, number])[] =
        piece.type === 'B'
          ? [[-1, -1], [-1, 1], [1, -1], [1, 1]]
          : piece.type === 'R'
            ? [[-1, 0], [1, 0], [0, -1], [0, 1]]
            : [[-1, -1], [-1, 1], [1, -1], [1, 1], [-1, 0], [1, 0], [0, -1], [0, 1]]

      for (const [dr, dc] of dirs) {
        let nr = r + dr
        let nc = c + dc
        while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
          const to = sqIndex(nr, nc)
          const target = board[to]
          if (!target) {
            pseudo.push({ from: sq, to, piece })
          } else {
            if (target.color !== color) {
              pseudo.push({ from: sq, to, piece, captured: target })
            }
            break
          }
          nr += dr
          nc += dc
        }
      }
    }
  }

  return pseudo.filter((move) => {
    const next = applyMoveRaw(state, move)
    return !inCheck(next.board, color)
  })
}

function formatSan(state: ChessState, move: ChessMove, nextState: ChessState): string {
  let san = ''
  if (move.castle === 'K') {
    san = 'O-O'
  } else if (move.castle === 'Q') {
    san = 'O-O-O'
  } else {
    const prefix = move.piece.type === 'P' ? (move.captured ? FILES[move.from % 8] : '') : move.piece.type
    const cap = move.captured ? 'x' : ''
    const promo = move.promotion ? `=${move.promotion}` : ''
    san = `${prefix}${cap}${sqName(move.to)}${promo}`
  }
  const enemy = opponent(state.turn)
  if (inCheck(nextState.board, enemy)) {
    const replies = generateLegalMoves(nextState, enemy)
    san += replies.length === 0 ? '#' : '+'
  }
  return san
}

function commitMove(state: ChessState, move: ChessMove): ChessState {
  const next = applyMoveRaw(state, move)
  const san = formatSan(state, move, next)
  const updatedHistory = next.history.slice()
  updatedHistory[updatedHistory.length - 1] = { ...move, san }
  return { ...next, history: updatedHistory }
}

function evaluateBoard(board: readonly (Piece | null)[]): number {
  let score = 0
  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq]
    if (!p) continue
    const pstIdx = p.color === 'w' ? sq : (7 - Math.floor(sq / 8)) * 8 + (sq % 8)
    let pos = 0
    if (p.type === 'P') pos = PAWN_PST[pstIdx]
    else if (p.type === 'N') pos = KNIGHT_PST[pstIdx]
    else if (p.type === 'B') pos = BISHOP_PST[pstIdx]
    else if (p.type === 'K') pos = KING_PST[pstIdx]
    else if (p.type === 'Q' || p.type === 'R') {
      const [r, c] = rc(sq)
      pos = Math.round((3.5 - Math.abs(3.5 - r) + (3.5 - Math.abs(3.5 - c))) * 2)
    }
    const val = PIECE_VALUES[p.type] + pos
    score += p.color === 'w' ? val : -val
  }
  return score
}

function minimax(
  state: ChessState,
  depth: number,
  alpha: number,
  beta: number,
  maximizingWhite: boolean,
): number {
  const moves = generateLegalMoves(state)
  if (moves.length === 0) {
    if (inCheck(state.board, state.turn)) {
      return maximizingWhite ? -100000 - depth : 100000 + depth
    }
    return 0
  }
  if (depth === 0) return evaluateBoard(state.board)

  // Move ordering: captures & promotions first for faster alpha-beta pruning
  moves.sort((a, b) => {
    const scoreA = (a.captured ? PIECE_VALUES[a.captured.type] : 0) + (a.promotion ? 800 : 0)
    const scoreB = (b.captured ? PIECE_VALUES[b.captured.type] : 0) + (b.promotion ? 800 : 0)
    return scoreB - scoreA
  })

  if (maximizingWhite) {
    let best = -Infinity
    let a = alpha
    for (const m of moves) {
      const val = minimax(applyMoveRaw(state, m), depth - 1, a, beta, false)
      if (val > best) best = val
      if (best > a) a = best
      if (beta <= a) break
    }
    return best
  } else {
    let best = Infinity
    let b = beta
    for (const m of moves) {
      const val = minimax(applyMoveRaw(state, m), depth - 1, alpha, b, true)
      if (val < best) best = val
      if (best < b) b = best
      if (b <= alpha) break
    }
    return best
  }
}

function chooseAiMove(state: ChessState): ChessMove | null {
  const moves = generateLegalMoves(state)
  if (moves.length === 0) return null
  const maximizingWhite = state.turn === 'w'
  let bestScore = maximizingWhite ? -Infinity : Infinity
  let bestMoves: ChessMove[] = []

  for (const m of moves) {
    const next = applyMoveRaw(state, m)
    const score = minimax(next, 2, -Infinity, Infinity, !maximizingWhite)
    if (maximizingWhite ? score > bestScore : score < bestScore) {
      bestScore = score
      bestMoves = [m]
    } else if (score === bestScore) {
      bestMoves.push(m)
    }
  }
  return bestMoves[Math.floor(Math.random() * bestMoves.length)] ?? moves[0]
}

export default function ChessApp() {
  const [snapshots, setSnapshots] = useState<ChessState[]>(() => [createInitialState()])
  const [mode, setMode] = useState<GameMode>('ai')
  const [flipped, setFlipped] = useState(false)
  const [selectedSq, setSelectedSq] = useState<number | null>(null)
  const [aiThinking, setAiThinking] = useState(false)

  const state = snapshots[snapshots.length - 1]
  const legalMoves = useMemo(() => generateLegalMoves(state), [state])
  const kingInCheck = useMemo(() => inCheck(state.board, state.turn), [state])
  const checkedKingSq = kingInCheck ? findKing(state.board, state.turn) : -1

  const gameStatus = useMemo(() => {
    if (legalMoves.length === 0) {
      if (kingInCheck) {
        return {
          over: true,
          label: `Checkmate — ${state.turn === 'w' ? 'Black' : 'White'} Wins`,
          tone: 'success' as const,
        }
      }
      return { over: true, label: 'Stalemate — Draw', tone: 'neutral' as const }
    }
    if (state.halfmoveClock >= 100) {
      return { over: true, label: 'Draw (50-Move Rule)', tone: 'neutral' as const }
    }
    if (kingInCheck) {
      return {
        over: false,
        label: `${state.turn === 'w' ? 'White' : 'Black'} in Check`,
        tone: 'danger' as const,
      }
    }
    return {
      over: false,
      label: `${state.turn === 'w' ? 'White' : 'Black'} to Move`,
      tone: 'info' as const,
    }
  }, [kingInCheck, legalMoves.length, state.halfmoveClock, state.turn])

  // Trigger AI move when it's Black's turn in AI mode
  useEffect(() => {
    if (mode !== 'ai' || state.turn !== 'b' || gameStatus.over) return
    const startTimer = setTimeout(() => setAiThinking(true), 0)
    const moveTimer = setTimeout(() => {
      const move = chooseAiMove(state)
      if (move) {
        setSnapshots((prev) => [...prev, commitMove(prev[prev.length - 1], move)])
      }
      setAiThinking(false)
    }, 260)
    return () => {
      clearTimeout(startTimer)
      clearTimeout(moveTimer)
    }
  }, [gameStatus.over, mode, state])

  const selectedTargets = useMemo(() => {
    if (selectedSq === null) return new Map<number, ChessMove>()
    const map = new Map<number, ChessMove>()
    for (const m of legalMoves) {
      if (m.from === selectedSq) map.set(m.to, m)
    }
    return map
  }, [legalMoves, selectedSq])

  function handleSquareClick(sq: number) {
    if (gameStatus.over || aiThinking) return
    if (mode === 'ai' && state.turn === 'b') return

    const candidate = selectedTargets.get(sq)
    if (candidate) {
      setSnapshots((prev) => [...prev, commitMove(prev[prev.length - 1], candidate)])
      setSelectedSq(null)
      return
    }

    const piece = state.board[sq]
    if (piece && piece.color === state.turn) {
      setSelectedSq(sq === selectedSq ? null : sq)
    } else {
      setSelectedSq(null)
    }
  }

  function handleUndo() {
    if (snapshots.length <= 1 || aiThinking) return
    const steps = mode === 'ai' && state.turn === 'w' && snapshots.length >= 3 ? 2 : 1
    setSnapshots((prev) => prev.slice(0, prev.length - steps))
    setSelectedSq(null)
  }

  function resetGame(nextMode: GameMode = mode) {
    setMode(nextMode)
    setSnapshots([createInitialState()])
    setSelectedSq(null)
    setAiThinking(false)
  }

  const lastMove = state.history[state.history.length - 1]
  const displaySquares = useMemo(() => {
    const arr: number[] = []
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const boardR = flipped ? 7 - r : r
        const boardC = flipped ? 7 - c : c
        arr.push(sqIndex(boardR, boardC))
      }
    }
    return arr
  }, [flipped])

  const movePairs = useMemo(() => {
    const pairs: { num: number; white?: string; black?: string }[] = []
    for (let i = 0; i < state.history.length; i += 2) {
      pairs.push({
        num: i / 2 + 1,
        white: state.history[i]?.san,
        black: state.history[i + 1]?.san,
      })
    }
    return pairs
  }, [state.history])

  const materialBalance = useMemo(() => {
    const val = (types: PieceType[]) => types.reduce((s, t) => s + Math.round(PIECE_VALUES[t] / 100), 0)
    return val(state.capturedByWhite) - val(state.capturedByBlack)
  }, [state.capturedByBlack, state.capturedByWhite])

  return (
    <WorkspaceFrame
      title="Chess"
      subtitle="Full FIDE rules (castling, en passant, pins, promotion, checkmate) with minimax AI or Pass & Play."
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
          <Button type="button" variant="outline" size="sm" onClick={() => setFlipped((f) => !f)} className="gap-1.5">
            <FlipVertical2 className="size-3.5" /> Flip
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleUndo}
            disabled={snapshots.length <= 1 || aiThinking}
            className="gap-1.5"
          >
            <Undo2 className="size-3.5" /> Undo
          </Button>
          <Button type="button" size="sm" onClick={() => resetGame()} className="gap-1.5">
            <RotateCcw className="size-3.5" /> New Game
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="flex flex-col items-center gap-3 lg:col-span-8">
          <div className="flex w-full max-w-[540px] items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-medium">
              <span>{flipped ? 'White' : mode === 'ai' ? 'Black (AI)' : 'Black'}</span>
              <span className="text-base tracking-tight text-muted-foreground">
                {(flipped ? state.capturedByWhite : state.capturedByBlack)
                  .map((t) => PIECE_UNICODE[flipped ? 'b' : 'w'][t])
                  .join('')}
              </span>
              {(flipped ? materialBalance > 0 : materialBalance < 0) && (
                <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  +{Math.abs(materialBalance)}
                </span>
              )}
            </div>
            <StatusPill label={aiThinking ? 'AI thinking...' : gameStatus.label} tone={gameStatus.tone} />
          </div>

          <div className="grid aspect-square w-full max-w-[540px] grid-cols-8 overflow-hidden rounded-xl border-2 border-border shadow-md select-none">
            {displaySquares.map((sq, visualIdx) => {
              const [r, c] = rc(sq)
              const isLight = (r + c) % 2 === 0
              const piece = state.board[sq]
              const isSelected = selectedSq === sq
              const isTarget = selectedTargets.has(sq)
              const isLast = lastMove && (lastMove.from === sq || lastMove.to === sq)
              const isCheckedKing = sq === checkedKingSq
              const showRank = visualIdx % 8 === 0
              const showFile = visualIdx >= 56

              return (
                <button
                  key={sq}
                  type="button"
                  onClick={() => handleSquareClick(sq)}
                  aria-label={`Square ${sqName(sq)}${piece ? ` ${piece.color === 'w' ? 'White' : 'Black'} ${piece.type}` : ''}`}
                  className={cn(
                    'relative flex items-center justify-center text-3xl transition-colors sm:text-4xl',
                    isLight ? 'bg-amber-100/90 dark:bg-amber-200/80' : 'bg-emerald-700/85 dark:bg-emerald-800',
                    isLast && (isLight ? 'bg-yellow-200 dark:bg-yellow-300/80' : 'bg-yellow-600/80'),
                    isSelected && 'ring-3 ring-inset ring-blue-500',
                    isCheckedKing && 'bg-red-500/85!',
                  )}
                >
                  {showRank && (
                    <span
                      className={cn(
                        'pointer-events-none absolute top-0.5 left-1 text-[10px] font-bold',
                        isLight ? 'text-emerald-900/70' : 'text-amber-100/80',
                      )}
                    >
                      {8 - r}
                    </span>
                  )}
                  {showFile && (
                    <span
                      className={cn(
                        'pointer-events-none absolute right-1 bottom-0.5 text-[10px] font-bold',
                        isLight ? 'text-emerald-900/70' : 'text-amber-100/80',
                      )}
                    >
                      {FILES[c]}
                    </span>
                  )}

                  {isTarget && !piece && (
                    <span className="pointer-events-none size-3 rounded-full bg-black/30" />
                  )}
                  {isTarget && piece && (
                    <span className="pointer-events-none absolute inset-1 rounded-full border-4 border-black/35" />
                  )}
                  {piece && (
                    <span
                      className={cn(
                        'leading-none drop-shadow-xs',
                        piece.color === 'w'
                          ? 'text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.85)]'
                          : 'text-zinc-950 [text-shadow:0_1px_1px_rgba(255,255,255,0.35)]',
                      )}
                    >
                      {PIECE_UNICODE[piece.color][piece.type]}
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          <div className="flex w-full max-w-[540px] items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-medium">
              <span>{flipped ? (mode === 'ai' ? 'Black (AI)' : 'Black') : 'White'}</span>
              <span className="text-base tracking-tight text-muted-foreground">
                {(flipped ? state.capturedByBlack : state.capturedByWhite)
                  .map((t) => PIECE_UNICODE[flipped ? 'w' : 'b'][t])
                  .join('')}
              </span>
              {(flipped ? materialBalance < 0 : materialBalance > 0) && (
                <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  +{Math.abs(materialBalance)}
                </span>
              )}
            </div>
            <span className="text-xs text-muted-foreground">
              {state.history.length} plies played
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 lg:col-span-4">
          <h2 className="border-b pb-2 text-sm font-semibold">Move History</h2>
          <div className="max-h-[440px] flex-1 overflow-y-auto">
            {movePairs.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                White moves first. Select a piece to see legal moves.
              </p>
            ) : (
              <table className="w-full text-xs">
                <tbody>
                  {movePairs.map((pair) => (
                    <tr key={pair.num} className="border-b last:border-0">
                      <td className="w-8 py-1.5 font-mono text-muted-foreground">{pair.num}.</td>
                      <td className="py-1.5 font-mono font-medium">{pair.white ?? ''}</td>
                      <td className="py-1.5 font-mono font-medium">{pair.black ?? ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <div className="border-t pt-2.5 text-xs text-muted-foreground">
            Supports castling (move king 2 squares), en passant, automatic queen promotion, and 2-ply alpha-beta AI.
          </div>
        </div>
      </div>
    </WorkspaceFrame>
  )
}
