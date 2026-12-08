/** A small, dependency-free spreadsheet formula evaluator covering the common basics. */

type Token = { kind: 'number' | 'ident' | 'op' | 'lparen' | 'rparen' | 'comma' | 'colon'; text: string }

type Node =
  | { kind: 'number'; value: number }
  | { kind: 'ref'; address: string }
  | { kind: 'range'; from: string; to: string }
  | { kind: 'call'; name: string; args: Node[] }
  | { kind: 'binary'; op: '+' | '-' | '*' | '/'; left: Node; right: Node }
  | { kind: 'unary'; op: '-'; value: Node }

export type CellValue = number | string | null

const ERRORS = {
  div: '#DIV/0!',
  name: '#NAME?',
  ref: '#REF!',
  value: '#VALUE!',
  cycle: '#CYCLE!',
  error: '#ERROR!',
} as const

const isError = (value: unknown): value is string => typeof value === 'string' && value.startsWith('#')

export function columnLabel(index: number): string {
  let label = ''
  let n = index
  while (n >= 0) {
    label = String.fromCharCode(65 + (n % 26)) + label
    n = Math.floor(n / 26) - 1
  }
  return label
}

/** `A1` -> { row: 0, col: 0 } (zero-based internally). */
export function parseCellRef(ref: string): { row: number; col: number } | null {
  const match = /^([A-Z]+)([1-9]\d*)$/.exec(ref.toUpperCase())
  if (!match) return null
  let col = 0
  for (const char of match[1]) col = col * 26 + (char.charCodeAt(0) - 64)
  return { row: Number(match[2]) - 1, col: col - 1 }
}

const address = (row: number, col: number) => `${columnLabel(col)}${row + 1}`

function tokenize(source: string): Token[] {
  const tokens: Token[] = []
  let i = 0
  while (i < source.length) {
    const char = source[i]
    if (/\s/.test(char)) { i++; continue }
    if (/[0-9.]/.test(char)) {
      let num = ''
      while (i < source.length && /[0-9.]/.test(source[i])) num += source[i++]
      tokens.push({ kind: 'number', text: num })
      continue
    }
    if (/[A-Za-z]/.test(char)) {
      let ident = ''
      while (i < source.length && /[A-Za-z0-9]/.test(source[i])) ident += source[i++]
      tokens.push({ kind: 'ident', text: ident })
      continue
    }
    const kind = char === '(' ? 'lparen' : char === ')' ? 'rparen' : char === ',' ? 'comma' : char === ':' ? 'colon' : 'op'
    if (!'+-*/() ,:'.includes(char)) throw new Error(ERRORS.error)
    tokens.push({ kind, text: char })
    i++
  }
  return tokens
}

class Parser {
  private pos = 0
  private readonly tokens: Token[]

  constructor(tokens: Token[]) {
    this.tokens = tokens
  }

  private peek() { return this.tokens[this.pos] }

  private take() { return this.tokens[this.pos++] }

  parse(): Node {
    const node = this.expression()
    if (this.peek()) throw new Error(ERRORS.error)
    return node
  }

  private expression(): Node {
    let left = this.term()
    while (this.peek()?.text === '+' || this.peek()?.text === '-') {
      const op = this.take().text as '+' | '-'
      left = { kind: 'binary', op, left, right: this.term() }
    }
    return left
  }

  private term(): Node {
    let left = this.unary()
    while (this.peek()?.text === '*' || this.peek()?.text === '/') {
      const op = this.take().text as '*' | '/'
      left = { kind: 'binary', op, left, right: this.unary() }
    }
    return left
  }

  private unary(): Node {
    if (this.peek()?.text === '-') {
      this.take()
      return { kind: 'unary', op: '-', value: this.unary() }
    }
    return this.primary()
  }

  private primary(): Node {
    const token = this.take()
    if (!token) throw new Error(ERRORS.error)
    if (token.kind === 'number') {
      const value = Number(token.text)
      if (!Number.isFinite(value)) throw new Error(ERRORS.error)
      return { kind: 'number', value }
    }
    if (token.kind === 'lparen') {
      const node = this.expression()
      if (this.take()?.kind !== 'rparen') throw new Error(ERRORS.error)
      return node
    }
    if (token.kind === 'ident') {
      if (this.peek()?.kind === 'lparen') {
        this.take()
        const args: Node[] = []
        if (this.peek()?.kind !== 'rparen') {
          while (true) {
            args.push(this.argument())
            if (this.peek()?.kind !== 'comma') break
            this.take()
          }
        }
        if (this.peek()?.kind !== 'rparen') throw new Error(ERRORS.error)
        this.take()
        return { kind: 'call', name: token.text.toUpperCase(), args }
      }
      if (!parseCellRef(token.text)) throw new Error(token.text === '' ? ERRORS.error : ERRORS.ref)
      return { kind: 'ref', address: token.text.toUpperCase() }
    }
    throw new Error(ERRORS.error)
  }

  private argument(): Node {
    const token = this.peek()
    if (token?.kind === 'ident' && this.tokens[this.pos + 1]?.kind === 'colon') {
      const from = this.take().text.toUpperCase()
      this.take()
      const to = this.take()?.text.toUpperCase()
      if (!to || !parseCellRef(from) || !parseCellRef(to)) throw new Error(ERRORS.ref)
      return { kind: 'range', from, to }
    }
    return this.expression()
  }
}

function rangeValues(from: string, to: string, cells: Record<string, string>, visiting: Set<string>): CellValue[] {
  const a = parseCellRef(from)!
  const b = parseCellRef(to)!
  const values: CellValue[] = []
  for (let row = Math.min(a.row, b.row); row <= Math.max(a.row, b.row); row++) {
    for (let col = Math.min(a.col, b.col); col <= Math.max(a.col, b.col); col++) {
      values.push(evaluateCell(address(row, col), cells, visiting))
      if (values.length >= 2000) return values
    }
  }
  return values
}

function callFunction(name: string, args: Node[], cells: Record<string, string>, visiting: Set<string>): CellValue {
  const values: CellValue[] = []
  for (const arg of args) {
    if (arg.kind === 'range') values.push(...rangeValues(arg.from, arg.to, cells, visiting))
    else values.push(evaluateNode(arg, cells, visiting))
  }
  for (const value of values) if (isError(value)) return value

  const numbers = values.filter((v): v is number => typeof v === 'number')
  switch (name) {
    case 'SUM': return numbers.reduce((a, b) => a + b, 0)
    case 'COUNT': return numbers.length
    case 'AVERAGE': return numbers.length ? numbers.reduce((a, b) => a + b, 0) / numbers.length : ERRORS.div
    case 'MIN': return numbers.length ? Math.min(...numbers) : 0
    case 'MAX': return numbers.length ? Math.max(...numbers) : 0
    default: return ERRORS.name
  }
}

function evaluateNode(node: Node, cells: Record<string, string>, visiting: Set<string>): CellValue {
  switch (node.kind) {
    case 'number': return node.value
    case 'ref': return evaluateCell(node.address, cells, visiting)
    case 'range': return ERRORS.error
    case 'call': return callFunction(node.name, node.args, cells, visiting)
    case 'unary': {
      const value = evaluateNode(node.value, cells, visiting)
      return typeof value === 'number' ? -value : value ?? ERRORS.value
    }
    case 'binary': {
      const left = evaluateNode(node.left, cells, visiting)
      if (isError(left)) return left
      const right = evaluateNode(node.right, cells, visiting)
      if (isError(right)) return right
      const a = left === null ? 0 : Number(left)
      const b = right === null ? 0 : Number(right)
      if (Number.isNaN(a) || Number.isNaN(b)) return ERRORS.value
      if (node.op === '+') return a + b
      if (node.op === '-') return a - b
      if (node.op === '*') return a * b
      if (b === 0) return ERRORS.div
      return a / b
    }
  }
}

/** Evaluates one cell. Error values are returned as `#...!` strings, like a spreadsheet. */
export function evaluateCell(address_: string, cells: Record<string, string>, visiting: Set<string> = new Set()): CellValue {
  if (!parseCellRef(address_)) return ERRORS.ref
  if (visiting.has(address_)) return ERRORS.cycle
  const raw = cells[address_] ?? ''
  if (!raw.startsWith('=')) {
    if (raw === '') return null
    return /^-?\d+(\.\d+)?$/.test(raw.trim()) ? Number(raw) : raw
  }
  const next = new Set(visiting).add(address_)
  try {
    return evaluateNode(new Parser(tokenize(raw.slice(1))).parse(), cells, next)
  } catch (error) {
    return error instanceof Error && isError(error.message) ? error.message : ERRORS.error
  }
}

export function computeSheet(cells: Record<string, string>): Record<string, CellValue> {
  const result: Record<string, CellValue> = {}
  for (const address_ of Object.keys(cells)) result[address_] = evaluateCell(address_, cells)
  return result
}

const REF_PREFIX_CHARS = new Set(['=', '+', '-', '*', '/', '(', ',', ':'])

/** True when a formula's caret sits right after `=`, an operator, `(`, `,`, or `:`. */
export function canInsertCellRef(formula: string, caret: number): boolean {
  if (!formula.startsWith('=') || caret < 1) return false
  let i = caret - 1
  while (i >= 0 && /\s/.test(formula[i])) i--
  return i >= 0 && REF_PREFIX_CHARS.has(formula[i])
}

/** Normalizes two cell addresses into either a single ref (`A1`) or top-left:bottom-right range (`A1:B3`). */
export function formatRangeRef(from: string, to: string): string {
  if (from === to) return from
  const a = parseCellRef(from)
  const b = parseCellRef(to)
  if (!a || !b) return `${from}:${to}`
  const topLeft = address(Math.min(a.row, b.row), Math.min(a.col, b.col))
  const bottomRight = address(Math.max(a.row, b.row), Math.max(a.col, b.col))
  return `${topLeft}:${bottomRight}`
}

/** Extracts cell references and ranges from a formula for visual highlighting. */
export function extractFormulaRefs(formula: string): Array<{ from: string; to: string }> {
  if (!formula.startsWith('=')) return []
  const refs: Array<{ from: string; to: string }> = []
  const pattern = /\b([A-Za-z]+[1-9]\d*)(?::([A-Za-z]+[1-9]\d*))?\b(?!\s*\()/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(formula.slice(1))) !== null) {
    const from = match[1].toUpperCase()
    const to = (match[2] ?? match[1]).toUpperCase()
    if (parseCellRef(from) && parseCellRef(to)) {
      refs.push({ from, to })
    }
  }
  return refs
}

