import { render, screen } from '@testing-library/react'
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
})
