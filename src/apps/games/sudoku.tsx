import { Calendar, Clock, Eraser, Lightbulb, Pencil, RotateCcw, Trophy } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { todayIso } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const DIFFICULTIES = ['Easy', 'Medium', 'Hard', 'Expert', 'Daily'] as const
type Difficulty = (typeof DIFFICULTIES)[number]

interface SudokuPuzzle {
  given: number[] // 0 = empty, 1..9 = fixed clue
  solution: number[]
}

function createRng(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function hashDateSeed(iso: string): number {
  let h = 2166136261
  for (let i = 0; i < iso.length; i++) {
    h ^= iso.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function shuffle<T>(arr: T[], rand: () => number): T[] {
  const out = arr.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    const tmp = out[i]
    out[i] = out[j]
    out[j] = tmp
  }
  return out
}

function isValidPlacement(grid: readonly number[], idx: number, val: number): boolean {
  const r = Math.floor(idx / 9)
  const c = idx % 9
  const br = Math.floor(r / 3) * 3
  const bc = Math.floor(c / 3) * 3

  for (let i = 0; i < 9; i++) {
    if (grid[r * 9 + i] === val) return false
    if (grid[i * 9 + c] === val) return false
    const boxIdx = (br + Math.floor(i / 3)) * 9 + (bc + (i % 3))
    if (grid[boxIdx] === val) return false
  }
  return true
}

function solveFill(grid: number[], rand: () => number): boolean {
  const empty = grid.indexOf(0)
  if (empty === -1) return true
  const candidates = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], rand)
  for (const val of candidates) {
    if (isValidPlacement(grid, empty, val)) {
      grid[empty] = val
      if (solveFill(grid, rand)) return true
      grid[empty] = 0
    }
  }
  return false
}

function countSolutions(grid: number[], limit = 2): number {
  // MRV heuristic: pick empty cell with fewest valid candidates for fast uniqueness verification
  let bestIdx = -1
  let bestCands: number[] = []
  for (let i = 0; i < 81; i++) {
    if (grid[i] !== 0) continue
    const cands: number[] = []
    for (let v = 1; v <= 9; v++) {
      if (isValidPlacement(grid, i, v)) cands.push(v)
    }
    if (cands.length === 0) return 0
    if (bestIdx === -1 || cands.length < bestCands.length) {
      bestIdx = i
      bestCands = cands
      if (cands.length === 1) break
    }
  }
  if (bestIdx === -1) return 1

  let total = 0
  for (const v of bestCands) {
    grid[bestIdx] = v
    total += countSolutions(grid, limit - total)
    grid[bestIdx] = 0
    if (total >= limit) return total
  }
  return total
}

function targetClues(difficulty: Difficulty): number {
  switch (difficulty) {
    case 'Easy':
      return 40
    case 'Medium':
      return 33
    case 'Hard':
      return 28
    case 'Expert':
      return 24
    case 'Daily':
      return 31
  }
}

function generateSudoku(difficulty: Difficulty): SudokuPuzzle {
  const seed =
    difficulty === 'Daily'
      ? hashDateSeed(`pad-daily-sudoku-${todayIso()}`)
      : (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0
  const rand = createRng(seed)

  const solution = Array.from({ length: 81 }, () => 0)
  solveFill(solution, rand)

  const given = solution.slice()
  const positions = shuffle(
    Array.from({ length: 81 }, (_, i) => i),
    rand,
  )
  const keepCount = targetClues(difficulty)
  let remaining = 81

  for (const pos of positions) {
    if (remaining <= keepCount) break
    const backup = given[pos]
    given[pos] = 0
    const copy = given.slice()
    if (countSolutions(copy, 2) === 1) {
      remaining -= 1
    } else {
      given[pos] = backup
    }
  }

  return { given, solution }
}

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export default function SudokuApp() {
  const [difficulty, setDifficulty] = useState<Difficulty>('Medium')
  const [puzzle, setPuzzle] = useState<SudokuPuzzle>(() => generateSudoku('Medium'))
  const [values, setValues] = useState<number[]>(() => puzzle.given.slice())
  const [notes, setNotes] = useState<number[][]>(() => Array.from({ length: 81 }, () => []))
  const [selected, setSelected] = useState<number | null>(null)
  const [pencilMode, setPencilMode] = useState(false)
  const [mistakes, setMistakes] = useState(0)
  const [hintsUsed, setHintsUsed] = useState(0)
  const [seconds, setSeconds] = useState(0)

  const solved = useMemo(
    () => values.every((v, i) => v === puzzle.solution[i]),
    [puzzle.solution, values],
  )

  useEffect(() => {
    if (solved) return
    const id = setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => clearInterval(id)
  }, [solved])

  const conflicts = useMemo(() => {
    const bad = new Set<number>()
    for (let i = 0; i < 81; i++) {
      const v = values[i]
      if (v === 0) continue
      const r = Math.floor(i / 9)
      const c = i % 9
      const br = Math.floor(r / 3) * 3
      const bc = Math.floor(c / 3) * 3
      for (let k = 0; k < 9; k++) {
        const ri = r * 9 + k
        const ci = k * 9 + c
        const bi = (br + Math.floor(k / 3)) * 9 + (bc + (k % 3))
        if (ri !== i && values[ri] === v) bad.add(i)
        if (ci !== i && values[ci] === v) bad.add(i)
        if (bi !== i && values[bi] === v) bad.add(i)
      }
    }
    return bad
  }, [values])

  const startNewGame = useCallback((nextDiff: Difficulty) => {
    const next = generateSudoku(nextDiff)
    setDifficulty(nextDiff)
    setPuzzle(next)
    setValues(next.given.slice())
    setNotes(Array.from({ length: 81 }, () => []))
    setSelected(null)
    setMistakes(0)
    setHintsUsed(0)
    setSeconds(0)
  }, [])

  const applyDigit = useCallback(
    (digit: number) => {
      if (selected === null || solved) return
      if (puzzle.given[selected] !== 0) return

      if (pencilMode && digit !== 0) {
        if (values[selected] !== 0) return
        setNotes((prev) => {
          const next = prev.slice()
          const cur = next[selected]
          next[selected] = cur.includes(digit)
            ? cur.filter((d) => d !== digit)
            : [...cur, digit].sort((a, b) => a - b)
          return next
        })
        return
      }

      setValues((prev) => {
        const next = prev.slice()
        next[selected] = digit
        return next
      })

      if (digit !== 0) {
        if (digit !== puzzle.solution[selected]) {
          setMistakes((m) => m + 1)
        }
        // Clear matching pencil marks from peers
        const r = Math.floor(selected / 9)
        const c = selected % 9
        const br = Math.floor(r / 3) * 3
        const bc = Math.floor(c / 3) * 3
        setNotes((prev) =>
          prev.map((cellNotes, idx) => {
            if (idx === selected) return []
            const nr = Math.floor(idx / 9)
            const nc = idx % 9
            const sameBox = Math.floor(nr / 3) * 3 === br && Math.floor(nc / 3) * 3 === bc
            if (nr === r || nc === c || sameBox) {
              return cellNotes.filter((d) => d !== digit)
            }
            return cellNotes
          }),
        )
      }
    },
    [pencilMode, puzzle.given, puzzle.solution, selected, solved, values],
  )

  const handleHint = useCallback(() => {
    if (solved) return
    let target = selected
    if (target === null || values[target] === puzzle.solution[target]) {
      const candidates: number[] = []
      for (let i = 0; i < 81; i++) {
        if (values[i] !== puzzle.solution[i]) candidates.push(i)
      }
      if (candidates.length === 0) return
      target = candidates[Math.floor(Math.random() * candidates.length)]
    }
    const answer = puzzle.solution[target]
    setValues((prev) => {
      const next = prev.slice()
      next[target] = answer
      return next
    })
    setNotes((prev) => {
      const next = prev.slice()
      next[target] = []
      return next
    })
    setSelected(target)
    setHintsUsed((h) => h + 1)
    toast.info(`Filled cell (${Math.floor(target / 9) + 1}, ${(target % 9) + 1}) with ${answer}`)
  }, [puzzle.solution, selected, solved, values])

  // Keyboard support
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.key >= '1' && e.key <= '9') {
        e.preventDefault()
        applyDigit(Number(e.key))
      } else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
        e.preventDefault()
        applyDigit(0)
      } else if (e.key.toLowerCase() === 'n') {
        e.preventDefault()
        setPencilMode((p) => !p)
      } else if (selected !== null) {
        const r = Math.floor(selected / 9)
        const c = selected % 9
        if (e.key === 'ArrowUp') setSelected(((r + 8) % 9) * 9 + c)
        else if (e.key === 'ArrowDown') setSelected(((r + 1) % 9) * 9 + c)
        else if (e.key === 'ArrowLeft') setSelected(r * 9 + ((c + 8) % 9))
        else if (e.key === 'ArrowRight') setSelected(r * 9 + ((c + 1) % 9))
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [applyDigit, selected])

  const digitCounts = useMemo(() => {
    const counts = Array.from({ length: 10 }, () => 0)
    for (const v of values) counts[v] += 1
    return counts
  }, [values])

  const selectedValue = selected !== null ? values[selected] : 0
  const selectedRow = selected !== null ? Math.floor(selected / 9) : -1
  const selectedCol = selected !== null ? selected % 9 : -1
  const selectedBox = selected !== null ? Math.floor(selectedRow / 3) * 3 + Math.floor(selectedCol / 3) : -1

  return (
    <WorkspaceFrame
      title="Sudoku"
      subtitle="Unique-solution 9×9 generator with 4 difficulties, deterministic Daily puzzle, pencil notes & hints."
      actions={
        <>
          <div className="flex flex-wrap rounded-md border p-0.5">
            {DIFFICULTIES.map((diff) => (
              <Button
                key={diff}
                type="button"
                size="sm"
                variant={difficulty === diff ? 'secondary' : 'ghost'}
                onClick={() => startNewGame(diff)}
                className="h-7 gap-1 px-2.5"
              >
                {diff === 'Daily' && <Calendar className="size-3" />}
                {diff}
              </Button>
            ))}
          </div>
          <Button type="button" size="sm" onClick={() => startNewGame(difficulty)} className="gap-1.5">
            <RotateCcw className="size-3.5" /> New Puzzle
          </Button>
        </>
      }
    >
      <div className="mx-auto flex w-full max-w-[520px] flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card px-4 py-2.5 text-sm">
          <div className="flex items-center gap-3">
            <StatusPill
              label={difficulty === 'Daily' ? `Daily (${todayIso()})` : difficulty}
              tone="info"
            />
            <span className="text-xs text-muted-foreground">
              Mistakes: <strong className={mistakes > 0 ? 'text-destructive' : 'text-foreground'}>{mistakes}</strong>
            </span>
            <span className="text-xs text-muted-foreground">
              Hints: <strong className="text-foreground">{hintsUsed}</strong>
            </span>
          </div>
          <span className="flex items-center gap-1 font-mono text-xs text-muted-foreground">
            <Clock className="size-3.5" /> {formatTimer(seconds)}
          </span>
        </div>

        {solved && (
          <div className="flex items-center justify-between rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm">
            <div className="flex items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-300">
              <Trophy className="size-4" />
              Solved in {formatTimer(seconds)} with {mistakes} mistake(s)!
            </div>
            <Button type="button" size="xs" onClick={() => startNewGame(difficulty)}>
              Next Puzzle
            </Button>
          </div>
        )}

        {/* 9x9 Grid */}
        <div className="grid aspect-square w-full grid-cols-9 overflow-hidden rounded-xl border-2 border-foreground/70 bg-card shadow-md select-none">
          {values.map((val, idx) => {
            const r = Math.floor(idx / 9)
            const c = idx % 9
            const box = Math.floor(r / 3) * 3 + Math.floor(c / 3)
            const isGiven = puzzle.given[idx] !== 0
            const isSelected = selected === idx
            const isPeer = selected !== null && (r === selectedRow || c === selectedCol || box === selectedBox)
            const isSameNum = selectedValue !== 0 && val === selectedValue && !isSelected
            const isConflict = conflicts.has(idx)
            const isWrong = !isGiven && val !== 0 && val !== puzzle.solution[idx]
            const cellNotes = notes[idx]

            return (
              <button
                key={idx}
                type="button"
                onClick={() => setSelected(idx)}
                aria-label={`Row ${r + 1} Col ${c + 1}${val ? ` value ${val}` : ' empty'}`}
                className={cn(
                  'relative flex items-center justify-center border-r border-b border-border/70 text-lg transition-colors sm:text-2xl',
                  c === 8 && 'border-r-0',
                  r === 8 && 'border-b-0',
                  (c === 2 || c === 5) && 'border-r-2 border-r-foreground/60',
                  (r === 2 || r === 5) && 'border-b-2 border-b-foreground/60',
                  isPeer && 'bg-muted/50',
                  isSameNum && 'bg-primary/15',
                  isSelected && 'bg-primary/25 ring-2 ring-inset ring-primary',
                  (isConflict || isWrong) && 'bg-destructive/15',
                )}
              >
                {val !== 0 ? (
                  <span
                    className={cn(
                      'font-semibold tabular-nums',
                      isGiven
                        ? 'text-foreground'
                        : isConflict || isWrong
                          ? 'text-destructive'
                          : 'text-blue-600 dark:text-blue-400',
                    )}
                  >
                    {val}
                  </span>
                ) : cellNotes.length > 0 ? (
                  <div className="grid size-full grid-cols-3 grid-rows-3 p-0.5 text-[9px] leading-none text-muted-foreground sm:text-[10px]">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                      <span key={n} className="flex items-center justify-center">
                        {cellNotes.includes(n) ? n : ''}
                      </span>
                    ))}
                  </div>
                ) : null}
              </button>
            )
          })}
        </div>

        {/* Controls */}
        <div className="flex items-center justify-between gap-2">
          <Button
            type="button"
            variant={pencilMode ? 'default' : 'outline'}
            size="sm"
            onClick={() => setPencilMode((p) => !p)}
            className="flex-1 gap-1.5"
          >
            <Pencil className="size-3.5" /> Notes {pencilMode ? 'ON' : 'OFF'}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => applyDigit(0)}
            disabled={selected === null || puzzle.given[selected] !== 0}
            className="flex-1 gap-1.5"
          >
            <Eraser className="size-3.5" /> Erase
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleHint}
            disabled={solved}
            className="flex-1 gap-1.5"
          >
            <Lightbulb className="size-3.5" /> Hint
          </Button>
        </div>

        {/* Number Pad */}
        <div className="grid grid-cols-9 gap-1.5">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => {
            const done = digitCounts[n] >= 9
            return (
              <Button
                key={n}
                type="button"
                variant={done ? 'ghost' : 'outline'}
                onClick={() => applyDigit(n)}
                className={cn(
                  'flex h-12 flex-col gap-0 px-0 font-semibold',
                  done && 'opacity-40',
                )}
              >
                <span className="text-base">{n}</span>
                <span className="text-[10px] font-normal text-muted-foreground">
                  {Math.max(0, 9 - digitCounts[n])}
                </span>
              </Button>
            )
          })}
        </div>
      </div>
    </WorkspaceFrame>
  )
}
