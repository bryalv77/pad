import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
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

describe('Sheet selection', () => {
  const input = (a: string) => screen.getByRole('textbox', { name: `Cell ${a}` })
  const td = (a: string) => screen.getByTestId(`cell-${a}`)
  const nameBox = () => screen.getByLabelText('Name box')
  const originalElementFromPoint = document.elementFromPoint

  afterEach(() => {
    document.elementFromPoint = originalElementFromPoint
  })

  /** jsdom has no layout, so a drag is told which cell sits under the pointer. */
  function pointAt(a: string, x = 60, y = 60) {
    document.elementFromPoint = () => td(a) as unknown as HTMLElement
    return { pointerId: 1, buttons: 1, clientX: x, clientY: y }
  }

  it('selects a range when dragging across cells', () => {
    render(<StatefulSheet />)
    fireEvent.pointerDown(input('A1'), pointAt('A1', 10, 10))
    fireEvent.pointerMove(input('A1'), pointAt('C3'))
    fireEvent.pointerUp(input('A1'), { pointerId: 1 })

    expect(nameBox()).toHaveTextContent('A1:C3')
    expect(td('A1')).toHaveAttribute('data-in-range', 'true')
    expect(td('B2')).toHaveAttribute('data-in-range', 'true')
    expect(td('C3')).toHaveAttribute('data-in-range', 'true')
    expect(td('D4')).not.toHaveAttribute('data-in-range')
    // The cell where the drag started stays active and keeps focus.
    expect(td('A1')).toHaveAttribute('data-active', 'true')
    expect(td('B2')).not.toHaveAttribute('data-active')
    expect(document.activeElement).toBe(input('A1'))
    // The range is outlined on its outer edges only.
    expect(td('A1')).toHaveAttribute('data-range-edges', 'top left')
    expect(td('C3')).toHaveAttribute('data-range-edges', 'bottom right')
    expect(td('B3')).toHaveAttribute('data-range-edges', 'bottom')
    expect(td('B2')).not.toHaveAttribute('data-range-edges')
  })

  it('keeps a single selection when a press does not turn into a drag', async () => {
    const user = userEvent.setup()
    render(<StatefulSheet />)

    await user.click(input('B2'))
    expect(nameBox()).toHaveTextContent('B2')
    expect(td('B2')).toHaveAttribute('data-active', 'true')
    expect(td('B2')).not.toHaveAttribute('data-in-range')
  })

  it('extends the selection with Shift+click without moving the active cell', () => {
    render(<StatefulSheet />)

    fireEvent.mouseDown(input('C3'), { button: 0 })
    fireEvent.mouseDown(input('A1'), { button: 0, shiftKey: true })

    expect(nameBox()).toHaveTextContent('A1:C3')
    expect(document.activeElement).toBe(input('C3'))
    expect(td('C3')).toHaveAttribute('data-active', 'true')
    expect(td('A1')).toHaveAttribute('data-in-range', 'true')
    expect(td('B2')).toHaveAttribute('data-in-range', 'true')
    expect(td('A1')).toHaveAttribute('data-range-edges', 'top left')
  })

  it('extends and shrinks the selection with Shift+Arrow while the active cell keeps focus', async () => {
    const user = userEvent.setup()
    render(<StatefulSheet />)

    await user.click(input('B2'))
    await user.keyboard('{Shift>}{ArrowDown}{ArrowRight}{/Shift}')
    expect(nameBox()).toHaveTextContent('B2:C3')
    expect(document.activeElement).toBe(input('B2'))
    expect(td('C3')).toHaveAttribute('data-in-range', 'true')

    await user.keyboard('{Shift>}{ArrowUp}{ArrowLeft}{/Shift}')
    expect(nameBox()).toHaveTextContent('B2')
    expect(td('C3')).not.toHaveAttribute('data-in-range')
  })

  it('moves and collapses with the arrow keys, staying inside the grid', async () => {
    const user = userEvent.setup()
    render(<StatefulSheet />)

    await user.click(input('A1'))
    await user.keyboard('{Shift>}{ArrowDown}{/Shift}')
    expect(nameBox()).toHaveTextContent('A1:A2')

    await user.keyboard('{ArrowRight}')
    expect(nameBox()).toHaveTextContent('B1')
    expect(td('A1')).not.toHaveAttribute('data-in-range')
    expect(td('A2')).not.toHaveAttribute('data-in-range')
    expect(td('B1')).toHaveAttribute('data-active', 'true')

    await user.keyboard('{ArrowUp}')
    expect(nameBox()).toHaveTextContent('B1')
  })

  it('types into the active cell of a range', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<StatefulSheet onChange={onChange} />)

    await user.click(input('B2'))
    await user.keyboard('{Shift>}{ArrowDown}{ArrowRight}{/Shift}')
    await user.keyboard('7')

    expect(onChange.mock.calls.at(-1)?.[0].cells.B2).toBe('7')
    expect(nameBox()).toHaveTextContent('B2:C3')
  })

  it('selects a row or a column from its header', () => {
    render(<StatefulSheet />)

    fireEvent.mouseDown(screen.getByRole('rowheader', { name: 'Row 2' }), { button: 0 })
    expect(nameBox()).toHaveTextContent('A2:H2')
    expect(document.activeElement).toBe(input('A2'))
    expect(td('H2')).toHaveAttribute('data-in-range', 'true')
    expect(td('H3')).not.toHaveAttribute('data-in-range')

    fireEvent.mouseDown(screen.getByRole('columnheader', { name: 'Column B' }), { button: 0 })
    expect(nameBox()).toHaveTextContent('B1:B20')
    expect(document.activeElement).toBe(input('B1'))
    expect(td('B20')).toHaveAttribute('data-in-range', 'true')
  })

  it('extends across whole rows with Shift+click on a row header', () => {
    render(<StatefulSheet />)

    fireEvent.mouseDown(input('C3'), { button: 0 })
    fireEvent.mouseDown(screen.getByRole('rowheader', { name: 'Row 5' }), { button: 0, shiftKey: true })

    expect(nameBox()).toHaveTextContent('A3:H5')
    expect(document.activeElement).toBe(input('C3'))
  })

  it('selects everything from the corner and with Ctrl+A', async () => {
    const user = userEvent.setup()
    render(<StatefulSheet />)

    fireEvent.mouseDown(screen.getByRole('columnheader', { name: 'Select all' }), { button: 0 })
    expect(nameBox()).toHaveTextContent('A1:H20')
    expect(td('H20')).toHaveAttribute('data-in-range', 'true')
    expect(td('A1')).toHaveAttribute('data-active', 'true')

    await user.click(input('C3'))
    expect(nameBox()).toHaveTextContent('C3')
    await user.keyboard('{Control>}a{/Control}')
    expect(nameBox()).toHaveTextContent('A1:H20')
    expect(td('H20')).toHaveAttribute('data-in-range', 'true')
    // The active cell does not move.
    expect(td('C3')).toHaveAttribute('data-active', 'true')

    await user.click(input('C3'))
    await user.keyboard('{Meta>}a{/Meta}')
    expect(nameBox()).toHaveTextContent('A1:H20')
  })

  it('selects the row of the active cell with Shift+Space', async () => {
    const user = userEvent.setup()
    render(<StatefulSheet />)

    await user.click(input('C3'))
    await user.keyboard('{Shift>} {/Shift}')

    expect(nameBox()).toHaveTextContent('A3:H3')
    expect(td('C3')).toHaveAttribute('data-active', 'true')
  })

  it('does not select a column when resizing it from its handle', () => {
    render(<StatefulSheet />)

    const handle = screen.getByRole('separator', { name: 'Resize column A' })
    fireEvent.pointerDown(handle, { button: 0, pointerId: 1 })
    fireEvent.mouseDown(handle, { button: 0 })
    fireEvent.pointerUp(handle, { pointerId: 1 })

    expect(nameBox()).toHaveTextContent('A1')
  })

  it('supports undo/redo, bold formatting, formula autocomplete, and adding tabs', async () => {
    const user = userEvent.setup()
    render(<StatefulSheet />)

    await user.click(input('A1'))
    await user.keyboard('100{Enter}')
    expect(input('A1')).toHaveValue('100')

    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(input('A1')).toHaveValue('')
    await user.click(screen.getByRole('button', { name: 'Redo' }))
    expect(input('A1')).toHaveValue('100')

    await user.click(input('A1'))
    await user.click(screen.getByRole('button', { name: 'Bold' }))
    expect(input('A1').style.fontWeight).toBe('700')

    await user.click(input('B1'))
    await user.keyboard('=SU')
    expect(screen.getByRole('listbox', { name: 'Formula suggestions' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Add sheet tab' }))
    expect(screen.getByRole('tab', { name: 'Sheet 2' })).toHaveAttribute('aria-selected', 'true')
  })
})
