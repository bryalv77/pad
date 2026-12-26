/** Dependency-free spreadsheet formula engine covering ~65 common Excel/Sheets functions. */

type TokenKind = 'number' | 'string' | 'ident' | 'op' | 'lparen' | 'rparen' | 'comma' | 'colon' | 'bang' | 'percent'
type Token = { kind: TokenKind; text: string }

type Node =
  | { kind: 'number'; value: number }
  | { kind: 'string'; value: string }
  | { kind: 'bool'; value: boolean }
  | { kind: 'ref'; address: string; sheet?: string }
  | { kind: 'range'; from: string; to: string; sheet?: string }
  | { kind: 'call'; name: string; args: Node[] }
  | { kind: 'binary'; op: string; left: Node; right: Node }
  | { kind: 'unary'; op: '+' | '-' | '%'; value: Node }

export type CellValue = number | string | boolean | null
export type SheetLookup = Record<string, Record<string, string>>

export interface FormulaDoc {
  name: string
  signature: string
  summary: string
}

export const FORMULA_CATALOG: FormulaDoc[] = [
  { name: 'SUM', signature: 'SUM(range, ...)', summary: 'Adds numbers' },
  { name: 'AVERAGE', signature: 'AVERAGE(range, ...)', summary: 'Arithmetic mean of numbers' },
  { name: 'MIN', signature: 'MIN(range, ...)', summary: 'Smallest number' },
  { name: 'MAX', signature: 'MAX(range, ...)', summary: 'Largest number' },
  { name: 'COUNT', signature: 'COUNT(range, ...)', summary: 'Counts numeric cells' },
  { name: 'COUNTA', signature: 'COUNTA(range, ...)', summary: 'Counts non-empty cells' },
  { name: 'COUNTBLANK', signature: 'COUNTBLANK(range)', summary: 'Counts empty cells' },
  { name: 'MEDIAN', signature: 'MEDIAN(range, ...)', summary: 'Middle value' },
  { name: 'PRODUCT', signature: 'PRODUCT(range, ...)', summary: 'Multiplies numbers' },
  { name: 'STDEV', signature: 'STDEV(range, ...)', summary: 'Sample standard deviation' },
  { name: 'VAR', signature: 'VAR(range, ...)', summary: 'Sample variance' },
  { name: 'SUMPRODUCT', signature: 'SUMPRODUCT(range1, range2)', summary: 'Sum of element-wise products' },
  { name: 'LARGE', signature: 'LARGE(range, k)', summary: 'k-th largest number' },
  { name: 'SMALL', signature: 'SMALL(range, k)', summary: 'k-th smallest number' },
  { name: 'RANK', signature: 'RANK(value, range, [order])', summary: 'Rank of a number in a range' },
  { name: 'ROUND', signature: 'ROUND(number, digits)', summary: 'Rounds to given digits' },
  { name: 'ROUNDUP', signature: 'ROUNDUP(number, digits)', summary: 'Rounds away from zero' },
  { name: 'ROUNDDOWN', signature: 'ROUNDDOWN(number, digits)', summary: 'Rounds toward zero' },
  { name: 'FLOOR', signature: 'FLOOR(number, significance)', summary: 'Rounds down to multiple' },
  { name: 'CEILING', signature: 'CEILING(number, significance)', summary: 'Rounds up to multiple' },
  { name: 'ABS', signature: 'ABS(number)', summary: 'Absolute value' },
  { name: 'SQRT', signature: 'SQRT(number)', summary: 'Square root' },
  { name: 'POWER', signature: 'POWER(base, exponent)', summary: 'Raises base to exponent' },
  { name: 'MOD', signature: 'MOD(number, divisor)', summary: 'Remainder after division' },
  { name: 'INT', signature: 'INT(number)', summary: 'Rounds down to nearest integer' },
  { name: 'SIGN', signature: 'SIGN(number)', summary: 'Sign of a number (-1, 0, 1)' },
  { name: 'PI', signature: 'PI()', summary: 'Returns π (3.14159...)' },
  { name: 'RAND', signature: 'RAND()', summary: 'Random number in [0, 1)' },
  { name: 'RANDBETWEEN', signature: 'RANDBETWEEN(min, max)', summary: 'Random integer in [min, max]' },
  { name: 'LN', signature: 'LN(number)', summary: 'Natural logarithm' },
  { name: 'LOG', signature: 'LOG(number, [base])', summary: 'Logarithm with base (default 10)' },
  { name: 'LOG10', signature: 'LOG10(number)', summary: 'Base-10 logarithm' },
  { name: 'EXP', signature: 'EXP(number)', summary: 'e raised to a power' },
  { name: 'IF', signature: 'IF(cond, when_true, [when_false])', summary: 'Conditional value' },
  { name: 'IFS', signature: 'IFS(c1, v1, c2, v2, ...)', summary: 'First matching condition' },
  { name: 'IFERROR', signature: 'IFERROR(value, fallback)', summary: 'Fallback if value is an error' },
  { name: 'IFNA', signature: 'IFNA(value, fallback)', summary: 'Fallback if value is #N/A' },
  { name: 'AND', signature: 'AND(cond1, cond2, ...)', summary: 'TRUE if all are true' },
  { name: 'OR', signature: 'OR(cond1, cond2, ...)', summary: 'TRUE if any is true' },
  { name: 'NOT', signature: 'NOT(cond)', summary: 'Negates boolean' },
  { name: 'XOR', signature: 'XOR(cond1, cond2, ...)', summary: 'Exclusive OR' },
  { name: 'SWITCH', signature: 'SWITCH(expr, k1, v1, ..., [default])', summary: 'Matches expression against cases' },
  { name: 'SUMIF', signature: 'SUMIF(range, criteria, [sum_range])', summary: 'Conditional sum' },
  { name: 'COUNTIF', signature: 'COUNTIF(range, criteria)', summary: 'Conditional count' },
  { name: 'AVERAGEIF', signature: 'AVERAGEIF(range, criteria, [avg_range])', summary: 'Conditional average' },
  { name: 'VLOOKUP', signature: 'VLOOKUP(key, range, col_idx, [approx])', summary: 'Vertical table lookup' },
  { name: 'HLOOKUP', signature: 'HLOOKUP(key, range, row_idx, [approx])', summary: 'Horizontal table lookup' },
  { name: 'INDEX', signature: 'INDEX(range, row, [col])', summary: 'Cell at row/col in range' },
  { name: 'MATCH', signature: 'MATCH(key, range, [type])', summary: 'Position of key in range' },
  { name: 'CHOOSE', signature: 'CHOOSE(index, v1, v2, ...)', summary: 'Picks argument by 1-based index' },
  { name: 'CONCAT', signature: 'CONCAT(a, b, ...)', summary: 'Joins text or ranges' },
  { name: 'CONCATENATE', signature: 'CONCATENATE(a, b, ...)', summary: 'Joins strings' },
  { name: 'TEXTJOIN', signature: 'TEXTJOIN(delim, ignore_empty, ...)', summary: 'Joins text with delimiter' },
  { name: 'LEFT', signature: 'LEFT(text, [count])', summary: 'First characters of text' },
  { name: 'RIGHT', signature: 'RIGHT(text, [count])', summary: 'Last characters of text' },
  { name: 'MID', signature: 'MID(text, start, length)', summary: 'Substring starting at 1-based pos' },
  { name: 'LEN', signature: 'LEN(text)', summary: 'Character length' },
  { name: 'LOWER', signature: 'LOWER(text)', summary: 'Converts text to lowercase' },
  { name: 'UPPER', signature: 'UPPER(text)', summary: 'Converts text to uppercase' },
  { name: 'PROPER', signature: 'PROPER(text)', summary: 'Capitalizes each word' },
  { name: 'TRIM', signature: 'TRIM(text)', summary: 'Removes extra spaces' },
  { name: 'SUBSTITUTE', signature: 'SUBSTITUTE(text, old, new, [n])', summary: 'Replaces matching text' },
  { name: 'REPLACE', signature: 'REPLACE(text, start, count, new)', summary: 'Replaces part of text by position' },
  { name: 'FIND', signature: 'FIND(needle, text, [start])', summary: 'Case-sensitive search (1-based)' },
  { name: 'SEARCH', signature: 'SEARCH(needle, text, [start])', summary: 'Case-insensitive search (1-based)' },
  { name: 'REPT', signature: 'REPT(text, times)', summary: 'Repeats text' },
  { name: 'VALUE', signature: 'VALUE(text)', summary: 'Parses text as number' },
  { name: 'TEXT', signature: 'TEXT(value, format)', summary: 'Formats number/date as text' },
  { name: 'TODAY', signature: 'TODAY()', summary: 'Current date (YYYY-MM-DD)' },
  { name: 'NOW', signature: 'NOW()', summary: 'Current date and time' },
  { name: 'DATE', signature: 'DATE(year, month, day)', summary: 'Builds ISO date (YYYY-MM-DD)' },
  { name: 'YEAR', signature: 'YEAR(date)', summary: 'Year of a date' },
  { name: 'MONTH', signature: 'MONTH(date)', summary: 'Month (1-12) of a date' },
  { name: 'DAY', signature: 'DAY(date)', summary: 'Day of month (1-31)' },
  { name: 'WEEKDAY', signature: 'WEEKDAY(date)', summary: 'Day of week (1=Sun..7=Sat)' },
  { name: 'DATEDIF', signature: 'DATEDIF(start, end, unit)', summary: 'Difference in D, M, or Y' },
  { name: 'EDATE', signature: 'EDATE(date, months)', summary: 'Shifts date by months' },
  { name: 'EOMONTH', signature: 'EOMONTH(date, months)', summary: 'Last day of shifted month' },
  { name: 'ISBLANK', signature: 'ISBLANK(value)', summary: 'TRUE if empty' },
  { name: 'ISNUMBER', signature: 'ISNUMBER(value)', summary: 'TRUE if numeric' },
  { name: 'ISTEXT', signature: 'ISTEXT(value)', summary: 'TRUE if text' },
  { name: 'ISERROR', signature: 'ISERROR(value)', summary: 'TRUE if error' },
  { name: 'ISNA', signature: 'ISNA(value)', summary: 'TRUE if #N/A' },
  { name: 'ISLOGICAL', signature: 'ISLOGICAL(value)', summary: 'TRUE if boolean' },
]

const ERRORS = {
  div: '#DIV/0!',
  name: '#NAME?',
  ref: '#REF!',
  value: '#VALUE!',
  na: '#N/A',
  num: '#NUM!',
  cycle: '#CYCLE!',
  error: '#ERROR!',
} as const

export const isFormulaError = (value: unknown): value is string => typeof value === 'string' && value.startsWith('#')

export function columnLabel(index: number): string {
  let label = ''
  let n = index
  while (n >= 0) {
    label = String.fromCharCode(65 + (n % 26)) + label
    n = Math.floor(n / 26) - 1
  }
  return label
}

/** `A1` or `$A$1` -> { row: 0, col: 0 } (zero-based internally). */
export function parseCellRef(ref: string): { row: number; col: number } | null {
  const match = /^\$?([A-Z]+)\$?([1-9]\d*)$/.exec(ref.toUpperCase())
  if (!match) return null
  let col = 0
  for (const char of match[1]) col = col * 26 + (char.charCodeAt(0) - 64)
  return { row: Number(match[2]) - 1, col: col - 1 }
}

const stripDollars = (ref: string) => ref.replace(/\$/g, '').toUpperCase()
const address = (row: number, col: number) => `${columnLabel(col)}${row + 1}`

function tokenize(source: string): Token[] {
  const tokens: Token[] = []
  let i = 0
  while (i < source.length) {
    const char = source[i]
    if (/\s/.test(char)) {
      i++
      continue
    }
    if (char === '"') {
      let text = ''
      i++
      while (i < source.length) {
        if (source[i] === '"') {
          if (source[i + 1] === '"') {
            text += '"'
            i += 2
            continue
          }
          i++
          break
        }
        text += source[i++]
      }
      tokens.push({ kind: 'string', text })
      continue
    }
    if (char === "'") {
      // Quoted sheet name, e.g. 'Sales Q1'!A1
      let name = ''
      i++
      while (i < source.length) {
        if (source[i] === "'") {
          if (source[i + 1] === "'") {
            name += "'"
            i += 2
            continue
          }
          i++
          break
        }
        name += source[i++]
      }
      tokens.push({ kind: 'ident', text: name })
      continue
    }
    if (/[0-9]/.test(char) || (char === '.' && /[0-9]/.test(source[i + 1] ?? ''))) {
      let num = ''
      while (i < source.length && /[0-9.]/.test(source[i])) num += source[i++]
      tokens.push({ kind: 'number', text: num })
      continue
    }
    if (/[A-Za-z_$]/.test(char)) {
      let ident = ''
      while (i < source.length && /[A-Za-z0-9_$.]/.test(source[i])) ident += source[i++]
      tokens.push({ kind: 'ident', text: ident })
      continue
    }
    const two = source.slice(i, i + 2)
    if (two === '<=' || two === '>=' || two === '<>') {
      tokens.push({ kind: 'op', text: two })
      i += 2
      continue
    }
    if (char === '(') tokens.push({ kind: 'lparen', text: char })
    else if (char === ')') tokens.push({ kind: 'rparen', text: char })
    else if (char === ',') tokens.push({ kind: 'comma', text: char })
    else if (char === ':') tokens.push({ kind: 'colon', text: char })
    else if (char === '!') tokens.push({ kind: 'bang', text: char })
    else if (char === '%') tokens.push({ kind: 'percent', text: char })
    else if ('+-*/^&=<>'.includes(char)) tokens.push({ kind: 'op', text: char })
    else throw new Error(ERRORS.error)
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

  private peek(offset = 0) {
    return this.tokens[this.pos + offset]
  }

  private take() {
    return this.tokens[this.pos++]
  }

  parse(): Node {
    const node = this.comparison()
    if (this.peek()) throw new Error(ERRORS.error)
    return node
  }

  private comparison(): Node {
    let left = this.concat()
    while (this.peek()?.kind === 'op' && ['=', '<>', '<', '<=', '>', '>='].includes(this.peek()!.text)) {
      const op = this.take().text
      left = { kind: 'binary', op, left, right: this.concat() }
    }
    return left
  }

  private concat(): Node {
    let left = this.additive()
    while (this.peek()?.kind === 'op' && this.peek()!.text === '&') {
      const op = this.take().text
      left = { kind: 'binary', op, left, right: this.additive() }
    }
    return left
  }

  private additive(): Node {
    let left = this.multiplicative()
    while (this.peek()?.kind === 'op' && (this.peek()!.text === '+' || this.peek()!.text === '-')) {
      const op = this.take().text
      left = { kind: 'binary', op, left, right: this.multiplicative() }
    }
    return left
  }

  private multiplicative(): Node {
    let left = this.power()
    while (this.peek()?.kind === 'op' && (this.peek()!.text === '*' || this.peek()!.text === '/')) {
      const op = this.take().text
      left = { kind: 'binary', op, left, right: this.power() }
    }
    return left
  }

  private power(): Node {
    let left = this.unary()
    while (this.peek()?.kind === 'op' && this.peek()!.text === '^') {
      this.take()
      left = { kind: 'binary', op: '^', left, right: this.unary() }
    }
    return left
  }

  private unary(): Node {
    if (this.peek()?.kind === 'op' && (this.peek()!.text === '-' || this.peek()!.text === '+')) {
      const op = this.take().text as '+' | '-'
      return { kind: 'unary', op, value: this.unary() }
    }
    let node = this.primary()
    while (this.peek()?.kind === 'percent') {
      this.take()
      node = { kind: 'unary', op: '%', value: node }
    }
    return node
  }

  private primary(): Node {
    const token = this.take()
    if (!token) throw new Error(ERRORS.error)
    if (token.kind === 'number') {
      const value = Number(token.text)
      if (!Number.isFinite(value)) throw new Error(ERRORS.error)
      return { kind: 'number', value }
    }
    if (token.kind === 'string') return { kind: 'string', value: token.text }
    if (token.kind === 'lparen') {
      const node = this.comparison()
      if (this.take()?.kind !== 'rparen') throw new Error(ERRORS.error)
      return node
    }
    if (token.kind === 'ident') {
      // Cross-sheet ref or range: SheetName!A1 or SheetName!A1:B2
      if (this.peek()?.kind === 'bang') {
        this.take()
        const refTok = this.take()
        if (!refTok || refTok.kind !== 'ident' || !parseCellRef(refTok.text)) throw new Error(ERRORS.ref)
        const from = stripDollars(refTok.text)
        if (this.peek()?.kind === 'colon') {
          this.take()
          const toTok = this.take()
          if (!toTok || toTok.kind !== 'ident' || !parseCellRef(toTok.text)) throw new Error(ERRORS.ref)
          return { kind: 'range', from, to: stripDollars(toTok.text), sheet: token.text }
        }
        return { kind: 'ref', address: from, sheet: token.text }
      }
      // Function call
      if (this.peek()?.kind === 'lparen') {
        this.take()
        const args: Node[] = []
        if (this.peek()?.kind !== 'rparen') {
          while (true) {
            args.push(this.comparison())
            if (this.peek()?.kind !== 'comma') break
            this.take()
          }
        }
        if (this.peek()?.kind !== 'rparen') throw new Error(ERRORS.error)
        this.take()
        return { kind: 'call', name: token.text.toUpperCase(), args }
      }
      const upper = token.text.toUpperCase()
      if (upper === 'TRUE') return { kind: 'bool', value: true }
      if (upper === 'FALSE') return { kind: 'bool', value: false }
      if (!parseCellRef(token.text)) throw new Error(ERRORS.ref)
      const from = stripDollars(token.text)
      if (this.peek()?.kind === 'colon') {
        this.take()
        const toTok = this.take()
        if (!toTok || toTok.kind !== 'ident' || !parseCellRef(toTok.text)) throw new Error(ERRORS.ref)
        return { kind: 'range', from, to: stripDollars(toTok.text) }
      }
      return { kind: 'ref', address: from }
    }
    throw new Error(ERRORS.error)
  }
}

interface EvalCtx {
  cells: Record<string, string>
  sheets?: SheetLookup
  visiting: Set<string>
}

function targetCells(ctx: EvalCtx, sheet?: string): Record<string, string> | null {
  if (!sheet) return ctx.cells
  if (!ctx.sheets) return null
  const exact = ctx.sheets[sheet]
  if (exact) return exact
  const lower = sheet.toLowerCase()
  const key = Object.keys(ctx.sheets).find((k) => k.toLowerCase() === lower)
  return key ? ctx.sheets[key] : null
}

function rangeMatrix(from: string, to: string, sheet: string | undefined, ctx: EvalCtx): CellValue[][] | string {
  const cells = targetCells(ctx, sheet)
  if (!cells) return ERRORS.ref
  const a = parseCellRef(from)
  const b = parseCellRef(to)
  if (!a || !b) return ERRORS.ref
  const minR = Math.min(a.row, b.row)
  const maxR = Math.max(a.row, b.row)
  const minC = Math.min(a.col, b.col)
  const maxC = Math.max(a.col, b.col)
  const rows: CellValue[][] = []
  let count = 0
  for (let r = minR; r <= maxR; r++) {
    const row: CellValue[] = []
    for (let c = minC; c <= maxC; c++) {
      row.push(evaluateCellInternal(address(r, c), cells, ctx.sheets, ctx.visiting, sheet))
      if (++count >= 2500) {
        rows.push(row)
        return rows
      }
    }
    rows.push(row)
  }
  return rows
}

function flattenArgs(args: Node[], ctx: EvalCtx): CellValue[] {
  const out: CellValue[] = []
  for (const arg of args) {
    if (arg.kind === 'range') {
      const m = rangeMatrix(arg.from, arg.to, arg.sheet, ctx)
      if (typeof m === 'string') out.push(m)
      else m.forEach((row) => out.push(...row))
    } else {
      out.push(evaluateNode(arg, ctx))
    }
  }
  return out
}

const toNumber = (v: CellValue): number | null => {
  if (typeof v === 'number') return v
  if (typeof v === 'boolean') return v ? 1 : 0
  if (v === null || v === '') return 0
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

const toBool = (v: CellValue): boolean => {
  if (typeof v === 'boolean') return v
  if (typeof v === 'number') return v !== 0
  if (typeof v === 'string') return v.toUpperCase() === 'TRUE'
  return false
}

const toText = (v: CellValue): string => {
  if (v === null || v === undefined) return ''
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE'
  return String(v)
}

function parseDateValue(v: CellValue): Date | null {
  if (v === null || v === '') return null
  if (typeof v === 'number') {
    // Excel serial date (days since 1899-12-30)
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86_400_000)
    return Number.isNaN(d.getTime()) ? null : d
  }
  const str = String(v).trim()
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(str)
  if (iso) {
    const d = new Date(Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])))
    return Number.isNaN(d.getTime()) ? null : d
  }
  const parsed = new Date(str)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

function formatIsoDate(d: Date): string {
  const y = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  const day = String(d.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function matchesCriteria(value: CellValue, criteria: CellValue): boolean {
  if (criteria === null) return value === null || value === ''
  if (typeof criteria === 'number' || typeof criteria === 'boolean') return value === criteria
  const raw = String(criteria)
  const opMatch = /^(<=|>=|<>|=|<|>)(.*)$/.exec(raw)
  if (opMatch) {
    const [, op, rhs] = opMatch
    const rhsNum = rhs.trim() !== '' && Number.isFinite(Number(rhs)) ? Number(rhs) : null
    if (rhsNum !== null && typeof value === 'number') {
      if (op === '=') return value === rhsNum
      if (op === '<>') return value !== rhsNum
      if (op === '<') return value < rhsNum
      if (op === '<=') return value <= rhsNum
      if (op === '>') return value > rhsNum
      if (op === '>=') return value >= rhsNum
    }
    const a = toText(value).toLowerCase()
    const b = rhs.toLowerCase()
    if (op === '=') return a === b
    if (op === '<>') return a !== b
    if (op === '<') return a < b
    if (op === '<=') return a <= b
    if (op === '>') return a > b
    if (op === '>=') return a >= b
  }
  // Wildcard matching (`*`, `?`) case-insensitive
  if (raw.includes('*') || raw.includes('?')) {
    const escaped = raw.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')
    return new RegExp(`^${escaped}$`, 'i').test(toText(value))
  }
  return toText(value).toLowerCase() === raw.toLowerCase()
}

function roundWith(val: number, digits: number, mode: 'round' | 'up' | 'down'): number {
  const factor = Math.pow(10, Math.trunc(digits))
  const scaled = val * factor
  const rounded =
    mode === 'round'
      ? Math.round(scaled)
      : mode === 'up'
        ? scaled >= 0
          ? Math.ceil(scaled)
          : Math.floor(scaled)
        : Math.trunc(scaled)
  return rounded / factor
}

function compareValues(a: CellValue, b: CellValue): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return toText(a).toLowerCase().localeCompare(toText(b).toLowerCase())
}

function firstError(values: CellValue[]): string | null {
  for (const v of values) if (isFormulaError(v)) return v
  return null
}

function callFunction(name: string, args: Node[], ctx: EvalCtx): CellValue {
  // Short-circuit / error-catching functions first
  if (name === 'IF') {
    if (args.length < 2) return ERRORS.value
    const cond = evaluateNode(args[0], ctx)
    if (isFormulaError(cond)) return cond
    return toBool(cond) ? evaluateNode(args[1], ctx) : args[2] ? evaluateNode(args[2], ctx) : false
  }
  if (name === 'IFS') {
    for (let i = 0; i + 1 < args.length; i += 2) {
      const cond = evaluateNode(args[i], ctx)
      if (isFormulaError(cond)) return cond
      if (toBool(cond)) return evaluateNode(args[i + 1], ctx)
    }
    return ERRORS.na
  }
  if (name === 'IFERROR') {
    if (args.length < 2) return ERRORS.value
    const val = evaluateNode(args[0], ctx)
    return isFormulaError(val) ? evaluateNode(args[1], ctx) : val
  }
  if (name === 'IFNA') {
    if (args.length < 2) return ERRORS.value
    const val = evaluateNode(args[0], ctx)
    return val === ERRORS.na ? evaluateNode(args[1], ctx) : val
  }
  if (name === 'SWITCH') {
    if (args.length < 3) return ERRORS.value
    const expr = evaluateNode(args[0], ctx)
    if (isFormulaError(expr)) return expr
    for (let i = 1; i + 1 < args.length; i += 2) {
      const match = evaluateNode(args[i], ctx)
      if (compareValues(expr, match) === 0) return evaluateNode(args[i + 1], ctx)
    }
    return args.length % 2 === 0 ? evaluateNode(args[args.length - 1], ctx) : ERRORS.na
  }
  if (name === 'ISERROR') return args.length ? isFormulaError(evaluateNode(args[0], ctx)) : false
  if (name === 'ISNA') return args.length ? evaluateNode(args[0], ctx) === ERRORS.na : false
  if (name === 'ISBLANK') {
    const v = args.length ? evaluateNode(args[0], ctx) : null
    return v === null || v === ''
  }
  if (name === 'ISNUMBER') return args.length ? typeof evaluateNode(args[0], ctx) === 'number' : false
  if (name === 'ISTEXT') {
    const v = args.length ? evaluateNode(args[0], ctx) : null
    return typeof v === 'string' && !isFormulaError(v)
  }
  if (name === 'ISLOGICAL') return args.length ? typeof evaluateNode(args[0], ctx) === 'boolean' : false
  if (name === 'TRUE') return true
  if (name === 'FALSE') return false
  if (name === 'PI') return Math.PI
  if (name === 'RAND') return Math.random()
  if (name === 'TODAY') return formatIsoDate(new Date())
  if (name === 'NOW') {
    const d = new Date()
    return `${formatIsoDate(d)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  }

  // Range-aware functions
  if (name === 'SUMIF' || name === 'COUNTIF' || name === 'AVERAGEIF') {
    if (args.length < 2 || args[0].kind !== 'range') return ERRORS.value
    const checkMat = rangeMatrix(args[0].from, args[0].to, args[0].sheet, ctx)
    if (typeof checkMat === 'string') return checkMat
    const criteria = evaluateNode(args[1], ctx)
    if (isFormulaError(criteria)) return criteria
    const flatCheck = checkMat.flat()
    const sumArg = args[2]
    let flatSum = flatCheck
    if (sumArg && sumArg.kind === 'range') {
      const sumMat = rangeMatrix(sumArg.from, sumArg.to, sumArg.sheet, ctx)
      if (typeof sumMat === 'string') return sumMat
      flatSum = sumMat.flat()
    }
    let count = 0
    let sum = 0
    for (let i = 0; i < flatCheck.length; i++) {
      if (matchesCriteria(flatCheck[i], criteria)) {
        count++
        const n = flatSum[i]
        if (typeof n === 'number') sum += n
      }
    }
    if (name === 'COUNTIF') return count
    if (name === 'SUMIF') return sum
    return count ? sum / count : ERRORS.div
  }

  if (name === 'VLOOKUP' || name === 'HLOOKUP') {
    if (args.length < 3 || args[1].kind !== 'range') return ERRORS.value
    const key = evaluateNode(args[0], ctx)
    if (isFormulaError(key)) return key
    const mat = rangeMatrix(args[1].from, args[1].to, args[1].sheet, ctx)
    if (typeof mat === 'string') return mat
    const idx = toNumber(evaluateNode(args[2], ctx))
    if (idx === null || idx < 1) return ERRORS.value
    const approx = args[3] ? toBool(evaluateNode(args[3], ctx)) : true
    const colOrRow = Math.trunc(idx) - 1
    if (name === 'VLOOKUP') {
      if (colOrRow >= (mat[0]?.length ?? 0)) return ERRORS.ref
      let best = -1
      for (let r = 0; r < mat.length; r++) {
        const cmp = compareValues(mat[r][0], key)
        if (cmp === 0) return mat[r][colOrRow] ?? null
        if (approx && cmp < 0) best = r
      }
      return best >= 0 ? (mat[best][colOrRow] ?? null) : ERRORS.na
    } else {
      if (colOrRow >= mat.length) return ERRORS.ref
      const header = mat[0] ?? []
      let best = -1
      for (let c = 0; c < header.length; c++) {
        const cmp = compareValues(header[c], key)
        if (cmp === 0) return mat[colOrRow][c] ?? null
        if (approx && cmp < 0) best = c
      }
      return best >= 0 ? (mat[colOrRow][best] ?? null) : ERRORS.na
    }
  }

  if (name === 'INDEX') {
    if (args.length < 2 || args[0].kind !== 'range') return ERRORS.value
    const mat = rangeMatrix(args[0].from, args[0].to, args[0].sheet, ctx)
    if (typeof mat === 'string') return mat
    const r = toNumber(evaluateNode(args[1], ctx))
    const c = args[2] ? toNumber(evaluateNode(args[2], ctx)) : 1
    if (r === null || c === null || r < 1 || c < 1) return ERRORS.value
    const row = mat[Math.trunc(r) - 1]
    if (!row || Math.trunc(c) - 1 >= row.length) return ERRORS.ref
    return row[Math.trunc(c) - 1] ?? null
  }

  if (name === 'MATCH') {
    if (args.length < 2 || args[1].kind !== 'range') return ERRORS.value
    const key = evaluateNode(args[0], ctx)
    if (isFormulaError(key)) return key
    const mat = rangeMatrix(args[1].from, args[1].to, args[1].sheet, ctx)
    if (typeof mat === 'string') return mat
    const list = mat.flat()
    const matchType = args[2] ? (toNumber(evaluateNode(args[2], ctx)) ?? 1) : 1
    if (matchType === 0) {
      const idx = list.findIndex((v) => compareValues(v, key) === 0)
      return idx >= 0 ? idx + 1 : ERRORS.na
    }
    let best = -1
    for (let i = 0; i < list.length; i++) {
      const cmp = compareValues(list[i], key)
      if (cmp === 0) return i + 1
      if (matchType > 0 && cmp < 0) best = i
      if (matchType < 0 && cmp > 0) best = i
    }
    return best >= 0 ? best + 1 : ERRORS.na
  }

  if (name === 'SUMPRODUCT') {
    if (!args.length) return ERRORS.value
    const arrays = args.map((arg) => {
      if (arg.kind === 'range') {
        const m = rangeMatrix(arg.from, arg.to, arg.sheet, ctx)
        return typeof m === 'string' ? m : m.flat()
      }
      return [evaluateNode(arg, ctx)]
    })
    for (const a of arrays) if (typeof a === 'string') return a
    const typed = arrays as CellValue[][]
    const len = typed[0].length
    if (typed.some((a) => a.length !== len)) return ERRORS.value
    let total = 0
    for (let i = 0; i < len; i++) {
      let prod = 1
      for (const arr of typed) {
        const v = arr[i]
        if (isFormulaError(v)) return v
        prod *= typeof v === 'number' ? v : 0
      }
      total += prod
    }
    return total
  }

  if (name === 'LARGE' || name === 'SMALL') {
    if (args.length < 2) return ERRORS.value
    const list = flattenArgs([args[0]], ctx)
    const err = firstError(list)
    if (err) return err
    const k = toNumber(evaluateNode(args[1], ctx))
    const nums = list.filter((v): v is number => typeof v === 'number').sort((a, b) => (name === 'LARGE' ? b - a : a - b))
    if (k === null || k < 1 || k > nums.length) return ERRORS.num
    return nums[Math.trunc(k) - 1]
  }

  if (name === 'RANK') {
    if (args.length < 2) return ERRORS.value
    const target = toNumber(evaluateNode(args[0], ctx))
    if (target === null) return ERRORS.value
    const list = flattenArgs([args[1]], ctx)
    const err = firstError(list)
    if (err) return err
    const asc = args[2] ? Boolean(toNumber(evaluateNode(args[2], ctx))) : false
    const nums = list.filter((v): v is number => typeof v === 'number').sort((a, b) => (asc ? a - b : b - a))
    const idx = nums.indexOf(target)
    return idx >= 0 ? idx + 1 : ERRORS.na
  }

  if (name === 'TEXTJOIN') {
    if (args.length < 3) return ERRORS.value
    const delim = toText(evaluateNode(args[0], ctx))
    const ignoreEmpty = toBool(evaluateNode(args[1], ctx))
    const items = flattenArgs(args.slice(2), ctx)
    const err = firstError(items)
    if (err) return err
    const strings = items.map(toText).filter((s) => !ignoreEmpty || s !== '')
    return strings.join(delim)
  }

  // Flattened value aggregates & scalar functions
  const values = flattenArgs(args, ctx)
  const err = firstError(values)
  if (err) return err
  const numbers = values.filter((v): v is number => typeof v === 'number')
  const numArg = (i: number, fallback?: number): number | null => {
    if (i >= values.length) return fallback ?? null
    return toNumber(values[i])
  }

  switch (name) {
    case 'SUM':
      return numbers.reduce((a, b) => a + b, 0)
    case 'COUNT':
      return numbers.length
    case 'COUNTA':
      return values.filter((v) => v !== null && v !== '').length
    case 'COUNTBLANK':
      return values.filter((v) => v === null || v === '').length
    case 'AVERAGE':
      return numbers.length ? numbers.reduce((a, b) => a + b, 0) / numbers.length : ERRORS.div
    case 'MIN':
      return numbers.length ? Math.min(...numbers) : 0
    case 'MAX':
      return numbers.length ? Math.max(...numbers) : 0
    case 'MEDIAN': {
      if (!numbers.length) return ERRORS.num
      const sorted = [...numbers].sort((a, b) => a - b)
      const mid = Math.floor(sorted.length / 2)
      return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
    }
    case 'PRODUCT':
      return numbers.length ? numbers.reduce((a, b) => a * b, 1) : 0
    case 'VAR':
    case 'STDEV': {
      if (numbers.length < 2) return ERRORS.div
      const mean = numbers.reduce((a, b) => a + b, 0) / numbers.length
      const variance = numbers.reduce((s, x) => s + (x - mean) ** 2, 0) / (numbers.length - 1)
      return name === 'VAR' ? variance : Math.sqrt(variance)
    }
    case 'ROUND':
    case 'ROUNDUP':
    case 'ROUNDDOWN': {
      const n = numArg(0)
      const d = numArg(1, 0)
      if (n === null || d === null) return ERRORS.value
      return roundWith(n, d, name === 'ROUND' ? 'round' : name === 'ROUNDUP' ? 'up' : 'down')
    }
    case 'FLOOR':
    case 'CEILING': {
      const n = numArg(0)
      const sig = numArg(1, 1)
      if (n === null || sig === null || sig === 0) return ERRORS.value
      return (name === 'FLOOR' ? Math.floor(n / sig) : Math.ceil(n / sig)) * sig
    }
    case 'ABS': {
      const n = numArg(0)
      return n === null ? ERRORS.value : Math.abs(n)
    }
    case 'SQRT': {
      const n = numArg(0)
      if (n === null) return ERRORS.value
      return n < 0 ? ERRORS.num : Math.sqrt(n)
    }
    case 'POWER': {
      const a = numArg(0)
      const b = numArg(1)
      return a === null || b === null ? ERRORS.value : Math.pow(a, b)
    }
    case 'MOD': {
      const a = numArg(0)
      const b = numArg(1)
      if (a === null || b === null) return ERRORS.value
      if (b === 0) return ERRORS.div
      return ((a % b) + b) % b
    }
    case 'INT': {
      const n = numArg(0)
      return n === null ? ERRORS.value : Math.floor(n)
    }
    case 'SIGN': {
      const n = numArg(0)
      return n === null ? ERRORS.value : Math.sign(n)
    }
    case 'RANDBETWEEN': {
      const lo = numArg(0)
      const hi = numArg(1)
      if (lo === null || hi === null || lo > hi) return ERRORS.num
      return Math.floor(Math.random() * (Math.floor(hi) - Math.ceil(lo) + 1)) + Math.ceil(lo)
    }
    case 'LN': {
      const n = numArg(0)
      if (n === null) return ERRORS.value
      return n <= 0 ? ERRORS.num : Math.log(n)
    }
    case 'LOG': {
      const n = numArg(0)
      const base = numArg(1, 10)
      if (n === null || base === null) return ERRORS.value
      return n <= 0 || base <= 0 || base === 1 ? ERRORS.num : Math.log(n) / Math.log(base)
    }
    case 'LOG10': {
      const n = numArg(0)
      if (n === null) return ERRORS.value
      return n <= 0 ? ERRORS.num : Math.log10(n)
    }
    case 'EXP': {
      const n = numArg(0)
      return n === null ? ERRORS.value : Math.exp(n)
    }
    case 'AND':
      return values.length ? values.every(toBool) : ERRORS.value
    case 'OR':
      return values.length ? values.some(toBool) : ERRORS.value
    case 'NOT':
      return values.length ? !toBool(values[0]) : ERRORS.value
    case 'XOR':
      return values.length ? values.filter(toBool).length % 2 === 1 : ERRORS.value
    case 'CHOOSE': {
      const idx = numArg(0)
      if (idx === null || idx < 1 || Math.trunc(idx) >= values.length) return ERRORS.value
      return values[Math.trunc(idx)]
    }
    case 'CONCAT':
    case 'CONCATENATE':
      return values.map(toText).join('')
    case 'LEFT': {
      const text = toText(values[0] ?? '')
      const count = numArg(1, 1)
      if (count === null || count < 0) return ERRORS.value
      return text.slice(0, Math.trunc(count))
    }
    case 'RIGHT': {
      const text = toText(values[0] ?? '')
      const count = numArg(1, 1)
      if (count === null || count < 0) return ERRORS.value
      const n = Math.trunc(count)
      return n === 0 ? '' : text.slice(-n)
    }
    case 'MID': {
      const text = toText(values[0] ?? '')
      const start = numArg(1)
      const len = numArg(2)
      if (start === null || len === null || start < 1 || len < 0) return ERRORS.value
      return text.slice(Math.trunc(start) - 1, Math.trunc(start) - 1 + Math.trunc(len))
    }
    case 'LEN':
      return toText(values[0] ?? '').length
    case 'LOWER':
      return toText(values[0] ?? '').toLowerCase()
    case 'UPPER':
      return toText(values[0] ?? '').toUpperCase()
    case 'PROPER':
      return toText(values[0] ?? '').replace(/\b\w/g, (c) => c.toUpperCase())
    case 'TRIM':
      return toText(values[0] ?? '').trim().replace(/\s+/g, ' ')
    case 'SUBSTITUTE': {
      const text = toText(values[0] ?? '')
      const oldText = toText(values[1] ?? '')
      const newText = toText(values[2] ?? '')
      if (!oldText) return text
      const instance = numArg(3)
      if (instance === null) return text.split(oldText).join(newText)
      let count = 0
      return text.replace(new RegExp(oldText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), (m) =>
        ++count === Math.trunc(instance) ? newText : m,
      )
    }
    case 'REPLACE': {
      const text = toText(values[0] ?? '')
      const start = numArg(1)
      const count = numArg(2)
      const next = toText(values[3] ?? '')
      if (start === null || count === null || start < 1 || count < 0) return ERRORS.value
      const s = Math.trunc(start) - 1
      return text.slice(0, s) + next + text.slice(s + Math.trunc(count))
    }
    case 'FIND':
    case 'SEARCH': {
      const needle = toText(values[0] ?? '')
      const hay = toText(values[1] ?? '')
      const start = numArg(2, 1)
      if (start === null || start < 1) return ERRORS.value
      const pos =
        name === 'FIND'
          ? hay.indexOf(needle, Math.trunc(start) - 1)
          : hay.toLowerCase().indexOf(needle.toLowerCase(), Math.trunc(start) - 1)
      return pos >= 0 ? pos + 1 : ERRORS.value
    }
    case 'REPT': {
      const text = toText(values[0] ?? '')
      const times = numArg(1)
      if (times === null || times < 0 || times > 1000) return ERRORS.value
      return text.repeat(Math.trunc(times))
    }
    case 'VALUE': {
      const raw = toText(values[0] ?? '').replace(/[$,%\s]/g, '')
      const n = Number(raw)
      return Number.isFinite(n) && raw !== '' ? n : ERRORS.value
    }
    case 'TEXT': {
      const val = values[0] ?? ''
      const fmt = toText(values[1] ?? '')
      if (typeof val === 'number') {
        if (fmt.includes('%')) {
          const dec = (fmt.split('.')[1] ?? '').replace(/[^0#]/g, '').length
          return `${(val * 100).toFixed(dec)}%`
        }
        const dec = (fmt.split('.')[1] ?? '').replace(/[^0#]/g, '').length
        const formatted = fmt.includes(',')
          ? val.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec })
          : val.toFixed(dec)
        return fmt.startsWith('$') ? `$${formatted}` : formatted
      }
      return toText(val)
    }
    case 'DATE': {
      const y = numArg(0)
      const m = numArg(1)
      const d = numArg(2)
      if (y === null || m === null || d === null) return ERRORS.value
      return formatIsoDate(new Date(Date.UTC(Math.trunc(y), Math.trunc(m) - 1, Math.trunc(d))))
    }
    case 'YEAR':
    case 'MONTH':
    case 'DAY':
    case 'WEEKDAY': {
      const d = parseDateValue(values[0] ?? null)
      if (!d) return ERRORS.value
      if (name === 'YEAR') return d.getUTCFullYear()
      if (name === 'MONTH') return d.getUTCMonth() + 1
      if (name === 'DAY') return d.getUTCDate()
      return d.getUTCDay() + 1
    }
    case 'DATEDIF': {
      const a = parseDateValue(values[0] ?? null)
      const b = parseDateValue(values[1] ?? null)
      const unit = toText(values[2] ?? 'D').toUpperCase()
      if (!a || !b || a > b) return ERRORS.num
      if (unit === 'D') return Math.floor((b.getTime() - a.getTime()) / 86_400_000)
      if (unit === 'M') {
        let months = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth())
        if (b.getUTCDate() < a.getUTCDate()) months--
        return months
      }
      if (unit === 'Y') {
        let years = b.getUTCFullYear() - a.getUTCFullYear()
        if (
          b.getUTCMonth() < a.getUTCMonth() ||
          (b.getUTCMonth() === a.getUTCMonth() && b.getUTCDate() < a.getUTCDate())
        ) {
          years--
        }
        return years
      }
      return ERRORS.value
    }
    case 'EDATE':
    case 'EOMONTH': {
      const d = parseDateValue(values[0] ?? null)
      const months = numArg(1)
      if (!d || months === null) return ERRORS.value
      const shifted =
        name === 'EDATE'
          ? new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + Math.trunc(months), d.getUTCDate()))
          : new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + Math.trunc(months) + 1, 0))
      return formatIsoDate(shifted)
    }
    default:
      return ERRORS.name
  }
}

function evaluateNode(node: Node, ctx: EvalCtx): CellValue {
  switch (node.kind) {
    case 'number':
      return node.value
    case 'string':
      return node.value
    case 'bool':
      return node.value
    case 'ref': {
      const cells = targetCells(ctx, node.sheet)
      if (!cells) return ERRORS.ref
      return evaluateCellInternal(node.address, cells, ctx.sheets, ctx.visiting, node.sheet)
    }
    case 'range':
      return ERRORS.error
    case 'call':
      return callFunction(node.name, node.args, ctx)
    case 'unary': {
      const value = evaluateNode(node.value, ctx)
      if (isFormulaError(value)) return value
      const num = toNumber(value)
      if (num === null) return ERRORS.value
      if (node.op === '-') return -num
      if (node.op === '%') return num / 100
      return num
    }
    case 'binary': {
      const left = evaluateNode(node.left, ctx)
      if (isFormulaError(left)) return left
      const right = evaluateNode(node.right, ctx)
      if (isFormulaError(right)) return right
      if (node.op === '&') return toText(left) + toText(right)
      if (['=', '<>', '<', '<=', '>', '>='].includes(node.op)) {
        const cmp = compareValues(left, right)
        if (node.op === '=') return cmp === 0
        if (node.op === '<>') return cmp !== 0
        if (node.op === '<') return cmp < 0
        if (node.op === '<=') return cmp <= 0
        if (node.op === '>') return cmp > 0
        return cmp >= 0
      }
      const a = toNumber(left)
      const b = toNumber(right)
      if (a === null || b === null) return ERRORS.value
      if (node.op === '+') return a + b
      if (node.op === '-') return a - b
      if (node.op === '*') return a * b
      if (node.op === '^') return Math.pow(a, b)
      if (b === 0) return ERRORS.div
      return a / b
    }
  }
}

function evaluateCellInternal(
  address_: string,
  cells: Record<string, string>,
  sheets: SheetLookup | undefined,
  visiting: Set<string>,
  sheetKey?: string,
): CellValue {
  if (!parseCellRef(address_)) return ERRORS.ref
  const visitKey = sheetKey ? `${sheetKey}!${address_}` : address_
  if (visiting.has(visitKey)) return ERRORS.cycle
  const raw = cells[address_] ?? ''
  if (!raw.startsWith('=')) {
    if (raw === '') return null
    const trimmed = raw.trim()
    if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed)
    if (trimmed.toUpperCase() === 'TRUE') return true
    if (trimmed.toUpperCase() === 'FALSE') return false
    return raw
  }
  const next = new Set(visiting).add(visitKey)
  try {
    return evaluateNode(new Parser(tokenize(raw.slice(1))).parse(), { cells, sheets, visiting: next })
  } catch (error) {
    return error instanceof Error && isFormulaError(error.message) ? error.message : ERRORS.error
  }
}

/** Evaluates one cell. Error values are returned as `#...!` strings, like a spreadsheet. */
export function evaluateCell(
  address_: string,
  cells: Record<string, string>,
  visiting: Set<string> = new Set(),
  sheets?: SheetLookup,
): CellValue {
  return evaluateCellInternal(address_, cells, sheets, visiting)
}

export function computeSheet(cells: Record<string, string>, sheets?: SheetLookup): Record<string, CellValue> {
  const result: Record<string, CellValue> = {}
  for (const address_ of Object.keys(cells)) result[address_] = evaluateCell(address_, cells, new Set(), sheets)
  return result
}

const REF_PREFIX_CHARS = new Set(['=', '+', '-', '*', '/', '^', '&', '<', '>', '(', ',', ':'])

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

/** Extracts local cell references and ranges from a formula for visual highlighting. */
export function extractFormulaRefs(formula: string): Array<{ from: string; to: string }> {
  if (!formula.startsWith('=')) return []
  // Strip quoted strings so text literals aren't highlighted as cell refs.
  const stripped = formula.slice(1).replace(/"(?:[^"]|"")*"/g, '""')
  const refs: Array<{ from: string; to: string }> = []
  const pattern = /(?<![A-Za-z0-9_!])\$?([A-Za-z]+)\$?([1-9]\d*)(?::\$?([A-Za-z]+)\$?([1-9]\d*))?\b(?!\s*\()/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(stripped)) !== null) {
    const from = `${match[1].toUpperCase()}${match[2]}`
    const to = match[3] && match[4] ? `${match[3].toUpperCase()}${match[4]}` : from
    if (parseCellRef(from) && parseCellRef(to)) {
      refs.push({ from, to })
    }
  }
  return refs
}

/** Extract the incomplete function identifier before the caret for formula autocomplete. */
export function formulaTokenAtCaret(formula: string, caret: number): { prefix: string; start: number } | null {
  if (!formula.startsWith('=') || caret < 2) return null
  const before = formula.slice(0, caret)
  const match = /([A-Za-z][A-Za-z0-9.]*)$/.exec(before)
  if (!match) return null
  const start = caret - match[1].length
  const prevChar = before[start - 1]
  if (!prevChar || (!REF_PREFIX_CHARS.has(prevChar) && !/\s/.test(prevChar))) return null
  return { prefix: match[1].toUpperCase(), start }
}
