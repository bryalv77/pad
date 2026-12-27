import { Loader2, X } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { useAuth } from '@/components/auth/use-auth'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function AuthDialog() {
  const {
    dialogOpen,
    dialogMode,
    authAvailable,
    googleEnabled,
    closeAuthDialog,
    setDialogMode,
    signIn,
    signUp,
    signInGoogle,
  } = useAuth()

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (!dialogOpen) return null

  const isSignUp = dialogMode === 'signup'

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      if (isSignUp) {
        await signUp(name.trim() || email.split('@')[0], email.trim(), password)
        toast.success('Account created and signed in')
      } else {
        await signIn(email.trim(), password)
        toast.success('Signed in')
      }
      setPassword('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isSignUp ? 'Create account' : 'Sign in'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeAuthDialog()
      }}
    >
      <Card className="relative w-full max-w-md shadow-xl">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Close"
          onClick={closeAuthDialog}
          className="absolute top-3 right-3"
        >
          <X className="size-4" />
        </Button>
        <CardHeader>
          <CardTitle>{isSignUp ? 'Create your account' : 'Sign in to Pad Suite'}</CardTitle>
          <CardDescription>
            Sync your files and workspace state across devices with Better Auth &amp; Neon PostgreSQL.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {!authAvailable && (
            <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-muted-foreground">
              Cloud accounts require deploying the Hono Worker (<code>backend/</code>) with{' '}
              <code>DATABASE_URL</code> and <code>BETTER_AUTH_SECRET</code>. You can continue using all
              apps immediately in guest mode (saved locally in your browser).
            </div>
          )}

          <form className="flex flex-col gap-3" onSubmit={(e) => void handleSubmit(e)}>
            {isSignUp && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="auth-name">Name</Label>
                <Input
                  id="auth-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivera"
                  autoComplete="name"
                />
              </div>
            )}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="auth-email">Email</Label>
              <Input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="auth-password">Password</Label>
              <Input
                id="auth-password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                autoComplete={isSignUp ? 'new-password' : 'current-password'}
              />
            </div>

            {error && <p className="text-sm text-destructive">{error}</p>}

            <Button type="submit" disabled={busy || !authAvailable} className="mt-1 w-full">
              {busy && <Loader2 className="animate-spin" />}
              {isSignUp ? 'Create account' : 'Sign in'}
            </Button>
          </form>

          {googleEnabled && authAvailable && (
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => {
                setError('')
                void signInGoogle().catch((err) =>
                  setError(err instanceof Error ? err.message : 'Google sign-in failed.'),
                )
              }}
              className="w-full"
            >
              Continue with Google
            </Button>
          )}

          <div className="flex items-center justify-between border-t pt-3 text-xs text-muted-foreground">
            <button
              type="button"
              onClick={() => {
                setError('')
                setDialogMode(isSignUp ? 'signin' : 'signup')
              }}
              className="font-medium text-foreground hover:underline"
            >
              {isSignUp ? 'Already have an account? Sign in' : 'Need an account? Sign up'}
            </button>
            <button type="button" onClick={closeAuthDialog} className="hover:underline">
              Continue as guest
            </button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
