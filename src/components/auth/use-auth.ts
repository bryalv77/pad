import { createContext, useContext } from 'react'
import type { AuthUser } from '@/lib/auth-client'

export type AuthDialogMode = 'signin' | 'signup'

export interface AuthContextValue {
  user: AuthUser | null
  loading: boolean
  authAvailable: boolean
  googleEnabled: boolean
  dialogOpen: boolean
  dialogMode: AuthDialogMode
  openAuthDialog: (mode?: AuthDialogMode) => void
  closeAuthDialog: () => void
  setDialogMode: (mode: AuthDialogMode) => void
  signIn: (email: string, password: string) => Promise<AuthUser>
  signUp: (name: string, email: string, password: string) => Promise<AuthUser>
  signInGoogle: () => Promise<void>
  signOut: () => Promise<void>
  refresh: () => Promise<AuthUser | null>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useOptionalAuth(): AuthContextValue | null {
  return useContext(AuthContext)
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>')
  }
  return ctx
}
