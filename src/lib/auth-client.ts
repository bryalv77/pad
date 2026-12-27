export interface AuthUser {
  id: string
  name: string
  email: string
  image?: string | null
  emailVerified?: boolean
}

export interface AuthHealth {
  authConfigured: boolean
  googleOAuthConfigured: boolean
  dbConfigured: boolean
  r2Configured: boolean
}

interface AuthResponseError {
  message?: string
  error?: string
}

async function parseError(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as AuthResponseError
    return data.message || data.error || fallback
  } catch {
    return fallback
  }
}

export async function fetchBackendHealth(): Promise<AuthHealth> {
  try {
    const res = await fetch('/api/health', { credentials: 'include' })
    if (!res.ok) {
      return { authConfigured: false, googleOAuthConfigured: false, dbConfigured: false, r2Configured: false }
    }
    const data = (await res.json()) as Partial<AuthHealth>
    return {
      authConfigured: Boolean(data.authConfigured),
      googleOAuthConfigured: Boolean(data.googleOAuthConfigured),
      dbConfigured: Boolean(data.dbConfigured),
      r2Configured: Boolean(data.r2Configured),
    }
  } catch {
    return { authConfigured: false, googleOAuthConfigured: false, dbConfigured: false, r2Configured: false }
  }
}

export async function getSessionUser(): Promise<AuthUser | null> {
  try {
    const res = await fetch('/api/auth/get-session', { credentials: 'include' })
    if (!res.ok) return null
    const data = (await res.json()) as { user?: AuthUser | null } | null
    return data?.user ?? null
  } catch {
    return null
  }
}

export async function signInEmail(email: string, password: string): Promise<AuthUser> {
  const res = await fetch('/api/auth/sign-in/email', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  if (!res.ok) {
    throw new Error(await parseError(res, 'Could not sign in. Check your email and password.'))
  }
  const data = (await res.json()) as { user?: AuthUser }
  if (!data.user) {
    const user = await getSessionUser()
    if (!user) throw new Error('Signed in, but could not load session.')
    return user
  }
  return data.user
}

export async function signUpEmail(name: string, email: string, password: string): Promise<AuthUser> {
  const res = await fetch('/api/auth/sign-up/email', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password }),
  })
  if (!res.ok) {
    throw new Error(await parseError(res, 'Could not create account.'))
  }
  const data = (await res.json()) as { user?: AuthUser }
  if (!data.user) {
    const user = await getSessionUser()
    if (!user) throw new Error('Account created, but could not load session.')
    return user
  }
  return data.user
}

export async function signOutSession(): Promise<void> {
  await fetch('/api/auth/sign-out', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  }).catch(() => undefined)
}

export async function startGoogleSignIn(): Promise<void> {
  const res = await fetch('/api/auth/sign-in/social', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      provider: 'google',
      callbackURL: window.location.href,
    }),
  })
  if (!res.ok) {
    throw new Error(await parseError(res, 'Google sign-in is not configured.'))
  }
  const data = (await res.json()) as { url?: string }
  if (data.url) {
    window.location.assign(data.url)
  }
}
