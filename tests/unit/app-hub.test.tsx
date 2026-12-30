import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { AppHub } from '@/components/apps/app-hub'

describe('AppHub', () => {
  it('renders all 47 apps and filters by search query and category', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <AppHub />
      </MemoryRouter>,
    )

    expect(screen.getByText('Workspace Apps (47)')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /PDF Editor/i })).toHaveAttribute('href', '/app/pdf')
    expect(screen.getByRole('link', { name: /Photo Studio/i })).toHaveAttribute('href', '/app/photo-studio')
    expect(screen.getByRole('link', { name: /API Client/i })).toHaveAttribute('href', '/app/api-client')
    expect(screen.getByRole('link', { name: /Tasks/i })).toHaveTextContent('Sign in required')
    expect(screen.getByRole('link', { name: /Photo Studio/i })).not.toHaveTextContent('Sign in required')

    const search = screen.getByLabelText(/search workspace apps/i)
    await user.type(search, 'AutoCAD')
    expect(screen.getByRole('link', { name: /CAD/i })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Chess/i })).not.toBeInTheDocument()

    await user.clear(search)
    await user.click(screen.getByRole('button', { name: /Games \(5\)/i }))
    expect(screen.getByRole('link', { name: /Chess/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Sudoku/i })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /CRM/i })).not.toBeInTheDocument()
  })
})
