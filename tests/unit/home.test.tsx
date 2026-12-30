import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import Home from '@/pages/home'

vi.mock('@/components/turnstile', () => ({ Turnstile: () => null }))

describe('Home', () => {
  it('shows only Create a pad with the four core kinds', () => {
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    )

    expect(screen.getByText('Create a pad')).toBeInTheDocument()
    for (const name of ['Pad', 'Sheet', 'Board', 'Slides']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument()
    }
    expect(screen.queryByRole('button', { name: 'PDF' })).not.toBeInTheDocument()
    expect(screen.queryByText(/Workspace Apps/)).not.toBeInTheDocument()
  })
})
