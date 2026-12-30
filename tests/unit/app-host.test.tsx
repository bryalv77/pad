import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthContextValue } from '@/components/auth/use-auth'
import AppHostPage from '@/pages/app-host'

function authValue(): AuthContextValue {
  return {
    user: null,
    loading: false,
    authAvailable: true,
    googleEnabled: false,
    dialogOpen: false,
    dialogMode: 'signin',
    openAuthDialog: vi.fn(),
    closeAuthDialog: vi.fn(),
    setDialogMode: vi.fn(),
    signIn: vi.fn(),
    signUp: vi.fn(),
    signInGoogle: vi.fn(),
    signOut: vi.fn(),
    refresh: vi.fn(),
  }
}

function renderApp(slug: string, auth = authValue()) {
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[`/app/${slug}`]}>
        <Routes>
          <Route path="/app/:slug" element={<AppHostPage />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  return auth
}

describe('AppHostPage', () => {
  it('asks guests to sign in for gated categories', () => {
    const auth = renderApp('tasks')
    expect(screen.getByText('Sign in to use Tasks')).toBeInTheDocument()
    expect(auth.openAuthDialog).toHaveBeenCalledWith('signin')
  })
})
