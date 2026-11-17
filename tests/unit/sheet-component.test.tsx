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
  it('renders a grid with column and row headers', () => {
    render(<Sheet sheet={emptySheet()} onChange={vi.fn()} />)
    expect(screen.getByText('A')).toBeInTheDocument()
    expect(screen.getByText('B')).toBeInTheDocument()
    expect(screen.getByText('1')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cell A1' })).toBeInTheDocument()
  })

  it('displays computed formula results', () => {
    const sheet = setCell(setCell(emptySheet(), 'A1', '10'), 'B1', '=A1*2')
    render(<Sheet sheet={sheet} onChange={vi.fn()} />)
    expect(screen.getByTestId('cell-B1')).toHaveTextContent('20')
  })

  it('edits a cell and reports the change', async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<StatefulSheet onChange={onChange} />)

    await user.click(screen.getByRole('button', { name: 'Cell A1' }))
    const input = screen.getByRole('textbox', { name: 'Cell A1' })
    await user.type(input, '42')
    await user.click(screen.getByRole('button', { name: 'Cell B1' }))

    expect(onChange.mock.calls.at(-1)?.[0].cells.A1).toBe('42')
  })

  it('edits the selected cell from the formula bar', async () => {
    const user = userEvent.setup()
    render(<StatefulSheet />)

    await user.click(screen.getByRole('button', { name: 'Cell A1' }))
    const bar = screen.getByRole('textbox', { name: 'Formula bar' })
    await user.type(bar, '=1+2')
    expect(screen.getByTestId('cell-A1')).toHaveTextContent('3')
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
    expect(screen.getByTestId('cell-A1')).toHaveTextContent('#DIV/0!')
  })
})
