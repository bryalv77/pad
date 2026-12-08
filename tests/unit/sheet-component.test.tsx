import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Sheet } from '@/components/sheet'
import { emptySheet, setCell } from '@/lib/sheet'

function StatefulSheet({ initial = emptySheet(), onChange = vi.fn() }: { initial?: ReturnType<typeof emptySheet>; onChange?: (v: ReturnType<typeof emptySheet>) => void }) {
  const [sheet, setSheet] = useState(initial)
  return <Sheet sheet={sheet} onChange={(next) => { setSheet(next); onChange(next) }} />
}

describe('Sheet', () => {
  it('renders a grid with column and row headers and editable inputs', () => {
    render(<Sheet sheet={emptySheet()} onChange={vi.fn()} />)
    expect(screen.getByText('A')).toBeInTheDocument()
    expect(screen.getByText('B')).toBeInTheDocument()
    expect(screen.getByText('1')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Cell A1' })).toBeInTheDocument()
  })

  it('shows computed formula results when the cell is blurred', () => {
    const sheet = setCell(setCell(emptySheet(), 'A1', '10'), 'B1', '=A1*2')
    render(<Sheet sheet={sheet} onChange={vi.fn()} />)
    const cell = screen.getByRole('textbox', { name: 'Cell B1' })
    expect(cell).toHaveValue('20')
  })

  it('reveals the raw formula on focus and lets you type immediately', async () => {
    const user = userEvent.setup()
    const sheet = setCell(setCell(emptySheet(), 'A1', '10'), 'B1', '=A1*2')
    render(<StatefulSheet initial={sheet} />)

    const cell = screen.getByRole('textbox', { name: 'Cell B1' })
    await user.click(cell)
    expect(cell).toHaveValue('=A1*2')

    await user.clear(cell)
    await user.type(cell, '5')
    expect(cell).toHaveValue('5')
  })

  it('edits a cell and reports the change', async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<StatefulSheet onChange={onChange} />)

    const cell = screen.getByRole('textbox', { name: 'Cell A1' })
    await user.click(cell)
    await user.type(cell, '42')

    expect(onChange.mock.calls.at(-1)?.[0].cells.A1).toBe('42')
  })

  it('edits the selected cell from the formula bar', async () => {
    const user = userEvent.setup()
    render(<StatefulSheet />)

    await user.click(screen.getByRole('textbox', { name: 'Cell A1' }))
    const bar = screen.getByRole('textbox', { name: 'Formula bar' })
    await user.type(bar, '=1+2')
    expect(screen.getByRole('textbox', { name: 'Cell A1' })).toHaveValue('3')
  })

  it('adds rows and columns', async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<StatefulSheet onChange={onChange} />)

    await user.click(screen.getByRole('button', { name: 'Add row' }))
    await user.click(screen.getByRole('button', { name: 'Add column' }))
    expect(onChange.mock.calls.at(-1)?.[0]).toMatchObject({ rows: 21, cols: 9 })
  })

  it('shows a spreadsheet error instead of crashing on a bad formula', () => {
    render(<Sheet sheet={setCell(emptySheet(), 'A1', '=1/0')} onChange={vi.fn()} />)
    expect(screen.getByRole('textbox', { name: 'Cell A1' })).toHaveValue('#DIV/0!')
  })

  it('moves focus to the cell below when Enter is pressed', async () => {
    const user = userEvent.setup()
    render(<Sheet sheet={emptySheet()} onChange={vi.fn()} />)

    const first = screen.getByRole('textbox', { name: 'Cell A1' })
    await user.click(first)
    await user.type(first, 'hello{Enter}')

    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Cell A2' }))
  })

  it('moves focus up with Shift+Enter and stays put on the last row', async () => {
    const user = userEvent.setup()
    render(<Sheet sheet={emptySheet()} onChange={vi.fn()} />)

    await user.click(screen.getByRole('textbox', { name: 'Cell A2' }))
    await user.keyboard('{Shift>}{Enter}{/Shift}')
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Cell A1' }))

    const last = screen.getByRole('textbox', { name: 'Cell A20' })
    await user.click(last)
    await user.keyboard('{Enter}')
    expect(document.activeElement).toBe(last)
  })

  it('inserts clicked cell references into a formula and keeps focus in the formula cell', async () => {
    const user = userEvent.setup()
    const initial = setCell(setCell(emptySheet(), 'A1', '10'), 'B1', '20')
    render(<StatefulSheet initial={initial} />)

    const c1 = screen.getByRole('textbox', { name: 'Cell C1' })
    await user.click(c1)
    await user.type(c1, '=')

    await user.click(screen.getByRole('textbox', { name: 'Cell A1' }))
    expect(document.activeElement).toBe(c1)
    expect(c1).toHaveValue('=A1')

    await user.type(c1, '+')
    await user.click(screen.getByRole('textbox', { name: 'Cell B1' }))
    expect(document.activeElement).toBe(c1)
    expect(c1).toHaveValue('=A1+B1')

    await user.keyboard('{Enter}')
    expect(c1).toHaveValue('30')
  })

  it('replaces the just-picked reference when clicking another cell immediately (like Excel)', async () => {
    const user = userEvent.setup()
    render(<StatefulSheet />)

    const c1 = screen.getByRole('textbox', { name: 'Cell C1' })
    await user.click(c1)
    await user.type(c1, '=')

    await user.click(screen.getByRole('textbox', { name: 'Cell A1' }))
    expect(c1).toHaveValue('=A1')

    await user.click(screen.getByRole('textbox', { name: 'Cell B2' }))
    expect(document.activeElement).toBe(c1)
    expect(c1).toHaveValue('=B2')
  })

  it('inserts a range when dragging across cells during formula editing', async () => {
    const user = userEvent.setup()
    const initial = setCell(setCell(setCell(emptySheet(), 'A1', '2'), 'A2', '3'), 'A3', '5')
    render(<StatefulSheet initial={initial} />)

    const b1 = screen.getByRole('textbox', { name: 'Cell B1' })
    await user.click(b1)
    await user.type(b1, '=SUM(')

    const a1 = screen.getByRole('textbox', { name: 'Cell A1' })
    const a3 = screen.getByRole('textbox', { name: 'Cell A3' })
    fireEvent.mouseDown(a1, { button: 0 })
    fireEvent.mouseEnter(a3)
    fireEvent.mouseUp(window)

    expect(document.activeElement).toBe(b1)
    expect(b1).toHaveValue('=SUM(A1:A3')

    await user.type(b1, '){Enter}')
    expect(b1).toHaveValue('10')
  })

  it('supports clicking cells while editing a formula in the formula bar', async () => {
    const user = userEvent.setup()
    const initial = setCell(emptySheet(), 'A1', '7')
    render(<StatefulSheet initial={initial} />)

    await user.click(screen.getByRole('textbox', { name: 'Cell B1' }))
    const bar = screen.getByRole('textbox', { name: 'Formula bar' })
    await user.click(bar)
    await user.type(bar, '=')

    await user.click(screen.getByRole('textbox', { name: 'Cell A1' }))
    expect(document.activeElement).toBe(bar)
    expect(bar).toHaveValue('=A1')

    await user.type(bar, '*3{Enter}')
    expect(screen.getByRole('textbox', { name: 'Cell B1' })).toHaveValue('21')
  })

  it('commits and moves focus when clicking another cell after a completed typed formula', async () => {
    const user = userEvent.setup()
    const initial = setCell(emptySheet(), 'A1', '5')
    render(<StatefulSheet initial={initial} />)

    const b1 = screen.getByRole('textbox', { name: 'Cell B1' })
    await user.click(b1)
    await user.type(b1, '=A1+1')

    const c1 = screen.getByRole('textbox', { name: 'Cell C1' })
    await user.click(c1)
    expect(document.activeElement).toBe(c1)
    expect(b1).toHaveValue('6')
  })

  it('highlights cells referenced by the formula being edited', async () => {
    const user = userEvent.setup()
    render(<StatefulSheet />)

    const c1 = screen.getByRole('textbox', { name: 'Cell C1' })
    await user.click(c1)
    await user.type(c1, '=A1+B2')

    expect(screen.getByRole('textbox', { name: 'Cell A1' })).toHaveAttribute('data-formula-ref', 'true')
    expect(screen.getByRole('textbox', { name: 'Cell B2' })).toHaveAttribute('data-formula-ref', 'true')
    expect(screen.getByRole('textbox', { name: 'Cell D1' })).not.toHaveAttribute('data-formula-ref')
  })

  it('picks and moves cell references with arrow keys while editing a formula', async () => {
    const user = userEvent.setup()
    const initial = setCell(setCell(emptySheet(), 'A1', '10'), 'B1', '20')
    render(<StatefulSheet initial={initial} />)

    const c1 = screen.getByRole('textbox', { name: 'Cell C1' })
    await user.click(c1)
    await user.type(c1, '=')

    await user.keyboard('{ArrowLeft}')
    expect(c1).toHaveValue('=B1')
    expect(document.activeElement).toBe(c1)

    await user.keyboard('{ArrowLeft}')
    expect(c1).toHaveValue('=A1')

    await user.type(c1, '+')
    await user.keyboard('{ArrowLeft}')
    expect(c1).toHaveValue('=A1+B1')

    await user.keyboard('{Enter}')
    expect(c1).toHaveValue('30')
  })

  it('expands a range with Shift+Arrow while editing a formula', async () => {
    const user = userEvent.setup()
    const initial = setCell(setCell(setCell(emptySheet(), 'A1', '2'), 'A2', '3'), 'A3', '5')
    render(<StatefulSheet initial={initial} />)

    const b1 = screen.getByRole('textbox', { name: 'Cell B1' })
    await user.click(b1)
    await user.type(b1, '=SUM(')

    await user.keyboard('{ArrowLeft}')
    expect(b1).toHaveValue('=SUM(A1')

    await user.keyboard('{Shift>}{ArrowDown}{ArrowDown}{/Shift}')
    expect(b1).toHaveValue('=SUM(A1:A3')

    await user.type(b1, '){Enter}')
    expect(b1).toHaveValue('10')
  })

  it('moves between cells with the arrows, and moves the caret instead once editing', async () => {
    const user = userEvent.setup()
    render(<StatefulSheet initial={setCell(emptySheet(), 'B1', 'old')} />)
    const cell = (a: string) => screen.getByRole('textbox', { name: `Cell ${a}` })

    await user.click(cell('A1'))
    await user.keyboard('hi{ArrowRight}')
    expect(document.activeElement).toBe(cell('B1'))
    expect(cell('A1')).toHaveValue('hi')

    await user.keyboard('new{ArrowDown}{ArrowLeft}{ArrowUp}')
    expect(cell('B1')).toHaveValue('new')
    expect(document.activeElement).toBe(cell('A1'))

    await user.keyboard('{F2}{ArrowLeft}-')
    expect(document.activeElement).toBe(cell('A1'))
    expect(cell('A1')).toHaveValue('h-i')

    await user.click(cell('B1'))
    await user.click(cell('B1'))
    await user.keyboard('{ArrowLeft}')
    expect(document.activeElement).toBe(cell('B1'))
  })

  it('resizes columns and rows', () => {
    const onChange = vi.fn()
    render(<StatefulSheet onChange={onChange} />)

    fireEvent.keyDown(screen.getByRole('separator', { name: 'Resize column A' }), { key: 'ArrowRight' })
    fireEvent.keyDown(screen.getByRole('separator', { name: 'Resize row 2' }), { key: 'ArrowDown' })

    expect(onChange.mock.calls.at(-1)?.[0].sizes).toMatchObject({ A: 106, B: 96, r2: 42 })
  })
})
