export interface Env {
  DATABASE_URL?: string
  BETTER_AUTH_SECRET?: string
  BETTER_AUTH_URL?: string
  TRUSTED_ORIGINS?: string
  GOOGLE_CLIENT_ID?: string
  GOOGLE_CLIENT_SECRET?: string
  NEON_AUTH_JWKS_URL?: string
  TURNSTILE_SECRET?: string
  STORAGE_BUCKET?: R2Bucket
  PAD_ROOM?: DurableObjectNamespace
  PAD_QUOTA?: DurableObjectNamespace
  SENTRY_DSN?: string
  SENTRY_ENVIRONMENT?: string
}

export interface Actor {
  id: string
  username: string
  email: string | null
  name: string
  image: string | null
  isGuest: boolean
}

export interface FsItemPayload {
  id: string
  uid: string
  name: string
  path: string
  is_dir: boolean
  size: number
  mime_type: string | null
  created: number
  modified: number
}
