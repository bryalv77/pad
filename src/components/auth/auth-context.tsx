import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AuthContext,
  type AuthContextValue,
  type AuthDialogMode,
} from '@/components/auth/use-auth'
import {
  fetchBackendHealth,
  getSessionUser,
  signInEmail,
  signOutSession,
  signUpEmail,
  startGoogleSignIn,
  type AuthUser,
} from '@/lib/auth-client'

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [authAvailable, setAuthAvailable] = useState(false)
  const [googleEnabled, setGoogleEnabled] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [dialogMode, setDialogMode] = useState<AuthDialogMode>('signin')

  const refresh = useCallback(async () => {
    const [health, sessionUser] = await Promise.all([fetchBackendHealth(), getSessionUser()])
    setAuthAvailable(health.authConfigured)
    setGoogleEnabled(health.googleOAuthConfigured)
    setUser(sessionUser)
    setLoading(false)
    return sessionUser
  }, [])

  useEffect(() => {
    let active = true
    void Promise.all([fetchBackendHealth(), getSessionUser()]).then(([health, sessionUser]) => {
      if (!active) return
      setAuthAvailable(health.authConfigured)
      setGoogleEnabled(health.googleOAuthConfigured)
      setUser(sessionUser)
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [])

  const openAuthDialog = useCallback((mode: AuthDialogMode = 'signin') => {
    setDialogMode(mode)
    setDialogOpen(true)
  }, [])

  const closeAuthDialog = useCallback(() => {
    setDialogOpen(false)
  }, [])

  const signIn = useCallback(async (email: string, password: string) => {
    const next = await signInEmail(email, password)
    setUser(next)
    setDialogOpen(false)
    return next
  }, [])

  const signUp = useCallback(async (name: string, email: string, password: string) => {
    const next = await signUpEmail(name, email, password)
    setUser(next)
    setDialogOpen(false)
    return next
  }, [])

  const signInGoogle = useCallback(async () => {
    await startGoogleSignIn()
  }, [])

  const signOut = useCallback(async () => {
    await signOutSession()
    setUser(null)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      authAvailable,
      googleEnabled,
      dialogOpen,
      dialogMode,
      openAuthDialog,
      closeAuthDialog,
      setDialogMode,
      signIn,
      signUp,
      signInGoogle,
      signOut,
      refresh,
    }),
    [
      user,
      loading,
      authAvailable,
      googleEnabled,
      dialogOpen,
      dialogMode,
      openAuthDialog,
      closeAuthDialog,
      signIn,
      signUp,
      signInGoogle,
      signOut,
      refresh,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
