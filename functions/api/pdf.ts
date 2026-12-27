import * as Sentry from '@sentry/cloudflare'

export interface R2HTTPMetadata {
  contentType?: string
  contentDisposition?: string
  cacheControl?: string
}

export interface R2Object {
  key: string
  version?: string
  size: number
  etag: string
  uploaded: Date
  httpMetadata?: R2HTTPMetadata
  customMetadata?: Record<string, string>
}

export interface R2ObjectBody extends R2Object {
  body: ReadableStream<Uint8Array>
  arrayBuffer(): Promise<ArrayBuffer>
}

export interface R2Objects {
  objects: R2Object[]
  truncated: boolean
  cursor?: string
}

export interface R2PutOptions {
  httpMetadata?: R2HTTPMetadata
  customMetadata?: Record<string, string>
}

export interface R2ListOptions {
  prefix?: string
  limit?: number
  cursor?: string
  include?: ('httpMetadata' | 'customMetadata')[]
}

export interface R2Bucket {
  head(key: string): Promise<R2Object | null>
  get(key: string): Promise<R2ObjectBody | null>
  put(
    key: string,
    value: ReadableStream<Uint8Array> | ArrayBuffer | ArrayBufferView | string | Blob | null,
    options?: R2PutOptions,
  ): Promise<R2Object | null>
  delete(keys: string | string[]): Promise<void>
  list(options?: R2ListOptions): Promise<R2Objects>
}

export interface ServiceFetcher {
  fetch(request: Request): Promise<Response>
}

export interface Env {
  PDF_BUCKET?: R2Bucket
  BACKEND?: ServiceFetcher
}

export interface PdfFileRecord {
  path: string
  name: string
  size: number
  modified: number
  uid: string
  etag: string
}

const PAD_ID_PATTERN = /^[a-z0-9][a-z0-9-]{3,38}[a-z0-9]$/
const GUEST_ID_PATTERN = /^[a-zA-Z0-9_-]{8,64}$/
const MAX_PDF_BYTES = 100 * 1024 * 1024

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, PUT, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Guest-Id, X-File-Name, X-Overwrite, sentry-trace, baggage',
}

const reply = (status: number, body: object) =>
  Response.json(body, { status, headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store' } })

export function onRequestOptions(): Response {
  return new Response(null, { status: 204, headers: CORS_HEADERS })
}

export function sanitizePdfName(raw: string): string {
  const noControls = Array.from(raw)
    .filter((ch) => {
      const code = ch.charCodeAt(0)
      return code >= 32 && code !== 127
    })
    .join('')
  const cleaned = noControls
    .replace(/[/\\:*?"<>|]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '')
    .slice(0, 180)
  const base = cleaned || 'Untitled'
  return /\.pdf$/i.test(base) ? base : `${base}.pdf`
}

function prefixForPad(padId: string): string {
  return `pads/${padId}/`
}

export function resolvePadObjectKey(padId: string, rawPath: string): string | null {
  const prefix = prefixForPad(padId)
  if (!rawPath.startsWith(prefix)) return null
  const leaf = rawPath.slice(prefix.length)
  if (!leaf || leaf.includes('/') || leaf.includes('\\') || leaf.includes('..') || leaf.startsWith('.')) {
    return null
  }
  return `${prefix}${leaf}`
}

function toRecord(obj: R2Object, padId: string): PdfFileRecord {
  const prefix = prefixForPad(padId)
  const fallbackName = obj.key.startsWith(prefix) ? obj.key.slice(prefix.length) : obj.key
  const updatedMeta = Number(obj.customMetadata?.updatedAt)
  const modified = Number.isFinite(updatedMeta) && updatedMeta > 0 ? updatedMeta : obj.uploaded.getTime()
  return {
    path: obj.key,
    name: obj.customMetadata?.name || fallbackName,
    size: obj.size,
    modified,
    uid: obj.key,
    etag: obj.etag,
  }
}

async function authenticate(request: Request, env: Env): Promise<string | null> {
  if (env.BACKEND && request.headers.get('Cookie')) {
    try {
      const origin = new URL(request.url).origin
      const res = await env.BACKEND.fetch(
        new Request(`${origin}/api/workspace/whoami`, {
          method: 'GET',
          headers: { Cookie: request.headers.get('Cookie') ?? '' },
        }),
      )
      if (res.ok) {
        const data = (await res.json()) as { signedIn?: boolean; user?: { id?: string } | null }
        if (data.signedIn && data.user?.id) {
          return data.user.id
        }
      }
    } catch {
      // Fall through to guest ID authentication
    }
  }

  const guestHeader = (request.headers.get('X-Guest-Id') ?? '').trim()
  if (GUEST_ID_PATTERN.test(guestHeader)) {
    return `guest:${guestHeader}`
  }

  const authHeader = request.headers.get('Authorization') ?? ''
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim())
  if (match && GUEST_ID_PATTERN.test(match[1])) {
    return `guest:${match[1]}`
  }

  return null
}

function validateContext(request: Request, env: Env): { url: URL; padId: string; bucket: R2Bucket } | Response {
  if (!env.PDF_BUCKET) {
    Sentry.logger.error('PDF API misconfigured: PDF_BUCKET binding missing')
    return reply(503, { error: 'storage-not-configured', message: 'Cloudflare R2 bucket is not configured.' })
  }
  const url = new URL(request.url)
  const padId = (url.searchParams.get('padId') ?? '').trim().toLowerCase()
  if (!PAD_ID_PATTERN.test(padId)) {
    return reply(400, { error: 'invalid-pad-id', message: 'Invalid pad identifier.' })
  }
  return { url, padId, bucket: env.PDF_BUCKET }
}

async function pickAvailableKey(bucket: R2Bucket, padId: string, requestedName: string): Promise<{ key: string; name: string }> {
  const clean = sanitizePdfName(requestedName)
  const prefix = prefixForPad(padId)
  const stem = clean.replace(/\.pdf$/i, '')
  const directKey = `${prefix}${clean}`
  if (!(await bucket.head(directKey))) {
    return { key: directKey, name: clean }
  }
  for (let i = 2; i <= 200; i++) {
    const candidateName = `${stem} (${i}).pdf`
    const candidateKey = `${prefix}${candidateName}`
    if (!(await bucket.head(candidateKey))) {
      return { key: candidateKey, name: candidateName }
    }
  }
  const fallbackName = `${stem} (${Date.now()}).pdf`
  return { key: `${prefix}${fallbackName}`, name: fallbackName }
}

export async function onRequestGet({ request, env }: { request: Request; env: Env }): Promise<Response> {
  const uid = await authenticate(request, env)
  if (!uid) return reply(401, { error: 'unauthorized', message: 'Authentication required.' })
  const ctx = validateContext(request, env)
  if (ctx instanceof Response) return ctx
  const { url, padId, bucket } = ctx
  const action = url.searchParams.get('action') ?? 'download'

  if (action === 'list') {
    const files: PdfFileRecord[] = []
    let cursor: string | undefined
    const prefix = prefixForPad(padId)
    do {
      const page = await bucket.list({ prefix, cursor, limit: 500, include: ['customMetadata'] })
      for (const obj of page.objects) {
        if (/\.pdf$/i.test(obj.key)) files.push(toRecord(obj, padId))
      }
      cursor = page.truncated ? page.cursor : undefined
    } while (cursor && files.length < 1000)
    files.sort((a, b) => b.modified - a.modified)
    return reply(200, { files })
  }

  const rawPath = url.searchParams.get('path') ?? ''
  const key = resolvePadObjectKey(padId, rawPath)
  if (!key) return reply(400, { error: 'invalid-path', message: 'Invalid file path.' })

  if (action === 'stat') {
    const head = await bucket.head(key)
    if (!head) return reply(404, { error: 'not-found', message: 'File not found.' })
    return reply(200, { file: toRecord(head, padId) })
  }

  const obj = await bucket.get(key)
  if (!obj) return reply(404, { error: 'not-found', message: 'File not found.' })

  return new Response(obj.body, {
    status: 200,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': obj.httpMetadata?.contentType || 'application/pdf',
      'Content-Length': String(obj.size),
      ETag: obj.etag,
      'Cache-Control': 'no-store',
    },
  })
}

export async function onRequestPut({ request, env }: { request: Request; env: Env }): Promise<Response> {
  const uid = await authenticate(request, env)
  if (!uid) return reply(401, { error: 'unauthorized', message: 'Authentication required.' })
  const ctx = validateContext(request, env)
  if (ctx instanceof Response) return ctx
  const { url, padId, bucket } = ctx

  const contentLengthHeader = request.headers.get('Content-Length')
  if (contentLengthHeader) {
    const length = Number(contentLengthHeader)
    if (Number.isFinite(length) && length > MAX_PDF_BYTES) {
      return reply(413, { error: 'file-too-large', message: 'Choose a PDF smaller than 100 MB.' })
    }
  }
  if (!request.body) {
    return reply(400, { error: 'empty-body', message: 'PDF payload is empty.' })
  }

  const overwrite = url.searchParams.get('overwrite') === '1' || request.headers.get('X-Overwrite') === '1'
  const rawPath = url.searchParams.get('path') ?? ''
  const requestedName =
    url.searchParams.get('name') ||
    decodeURIComponent(request.headers.get('X-File-Name') ?? '') ||
    'Untitled.pdf'

  let key: string
  let fileName: string
  if (overwrite && rawPath) {
    const resolved = resolvePadObjectKey(padId, rawPath)
    if (!resolved) return reply(400, { error: 'invalid-path', message: 'Invalid file path.' })
    key = resolved
    fileName = resolved.slice(prefixForPad(padId).length)
  } else {
    const picked = await pickAvailableKey(bucket, padId, requestedName)
    key = picked.key
    fileName = picked.name
  }

  const now = Date.now()
  const stored = await bucket.put(key, request.body, {
    httpMetadata: { contentType: 'application/pdf' },
    customMetadata: {
      name: fileName,
      uploadedBy: uid,
      updatedAt: String(now),
    },
  })

  if (!stored) {
    return reply(500, { error: 'write-failed', message: 'Cloudflare R2 could not save the PDF.' })
  }

  Sentry.logger.info('PDF saved to R2', { padId, key, size: stored.size, uid })
  return reply(200, { file: toRecord(stored, padId) })
}

export async function onRequestPost({ request, env }: { request: Request; env: Env }): Promise<Response> {
  const uid = await authenticate(request, env)
  if (!uid) return reply(401, { error: 'unauthorized', message: 'Authentication required.' })
  const ctx = validateContext(request, env)
  if (ctx instanceof Response) return ctx
  const { url, padId, bucket } = ctx

  const action = url.searchParams.get('action') ?? ''
  if (action !== 'rename') {
    return reply(400, { error: 'unsupported-action', message: 'Unsupported action.' })
  }

  const body = (await request.json().catch(() => null)) as { path?: unknown; newName?: unknown } | null
  if (typeof body?.path !== 'string' || typeof body?.newName !== 'string') {
    return reply(400, { error: 'bad-request', message: 'Missing path or newName.' })
  }

  const oldKey = resolvePadObjectKey(padId, body.path)
  if (!oldKey) return reply(400, { error: 'invalid-path', message: 'Invalid source path.' })

  const nextName = sanitizePdfName(body.newName)
  const newKey = `${prefixForPad(padId)}${nextName}`
  if (oldKey === newKey) {
    const existing = await bucket.head(oldKey)
    if (!existing) return reply(404, { error: 'not-found', message: 'File not found.' })
    return reply(200, { file: toRecord(existing, padId) })
  }

  const source = await bucket.get(oldKey)
  if (!source) return reply(404, { error: 'not-found', message: 'File not found.' })

  if (await bucket.head(newKey)) {
    return reply(409, { error: 'already-exists', message: `A file named ${nextName} already exists.` })
  }

  const now = Date.now()
  const copied = await bucket.put(newKey, source.body, {
    httpMetadata: source.httpMetadata ?? { contentType: 'application/pdf' },
    customMetadata: {
      ...(source.customMetadata ?? {}),
      name: nextName,
      uploadedBy: uid,
      updatedAt: String(now),
    },
  })
  if (!copied) {
    return reply(500, { error: 'rename-failed', message: 'Could not rename the PDF.' })
  }

  await bucket.delete(oldKey)
  Sentry.logger.info('PDF renamed in R2', { padId, oldKey, newKey, uid })
  return reply(200, { file: toRecord(copied, padId) })
}

export async function onRequestDelete({ request, env }: { request: Request; env: Env }): Promise<Response> {
  const uid = await authenticate(request, env)
  if (!uid) return reply(401, { error: 'unauthorized', message: 'Authentication required.' })
  const ctx = validateContext(request, env)
  if (ctx instanceof Response) return ctx
  const { url, padId, bucket } = ctx

  const rawPath = url.searchParams.get('path') ?? ''
  const key = resolvePadObjectKey(padId, rawPath)
  if (!key) return reply(400, { error: 'invalid-path', message: 'Invalid file path.' })

  const head = await bucket.head(key)
  if (!head) return reply(404, { error: 'not-found', message: 'File not found.' })

  await bucket.delete(key)
  Sentry.logger.info('PDF deleted from R2', { padId, key, uid })
  return reply(200, { deleted: true, path: key })
}
