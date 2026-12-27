// @vitest-environment node
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import {
  onRequestDelete,
  onRequestGet,
  onRequestOptions,
  onRequestPost,
  onRequestPut,
  resolvePadObjectKey,
  sanitizePdfName,
  type R2Bucket,
  type R2Object,
  type R2ObjectBody,
} from '../../functions/api/pdf'

const google = await generateKeyPair('RS256')
const other = await generateKeyPair('RS256')

function createMemoryR2(): R2Bucket {
  const map = new Map<string, { bytes: Uint8Array; obj: R2Object }>()
  return {
    async head(key) {
      return map.get(key)?.obj ?? null
    },
    async get(key) {
      const entry = map.get(key)
      if (!entry) return null
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(entry.bytes)
          controller.close()
        },
      })
      const objBody: R2ObjectBody = {
        ...entry.obj,
        body,
        async arrayBuffer() {
          return entry.bytes.slice().buffer
        },
      }
      return objBody
    },
    async put(key, value, options) {
      let bytes: Uint8Array
      if (value instanceof ReadableStream) {
        const reader = value.getReader()
        const chunks: Uint8Array[] = []
        for (;;) {
          const { done, value: chunk } = await reader.read()
          if (done) break
          if (chunk) chunks.push(chunk)
        }
        const total = chunks.reduce((sum, c) => sum + c.byteLength, 0)
        bytes = new Uint8Array(total)
        let offset = 0
        for (const chunk of chunks) {
          bytes.set(chunk, offset)
          offset += chunk.byteLength
        }
      } else if (value instanceof Blob) {
        bytes = new Uint8Array(await value.arrayBuffer())
      } else if (value instanceof ArrayBuffer) {
        bytes = new Uint8Array(value)
      } else if (ArrayBuffer.isView(value)) {
        bytes = new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
      } else if (typeof value === 'string') {
        bytes = new TextEncoder().encode(value)
      } else {
        bytes = new Uint8Array()
      }
      const obj: R2Object = {
        key,
        size: bytes.byteLength,
        etag: `"etag-${Date.now()}-${Math.random()}"`,
        uploaded: new Date(),
        httpMetadata: options?.httpMetadata,
        customMetadata: options?.customMetadata,
      }
      map.set(key, { bytes, obj })
      return obj
    },
    async delete(keys) {
      const list = Array.isArray(keys) ? keys : [keys]
      for (const k of list) map.delete(k)
    },
    async list(options) {
      const prefix = options?.prefix ?? ''
      const objects = [...map.entries()]
        .filter(([k]) => k.startsWith(prefix))
        .map(([, v]) => v.obj)
      return { objects, truncated: false }
    },
  }
}

beforeAll(async () => {
  const jwk = { ...(await exportJWK(google.publicKey)), kid: 'k', alg: 'RS256' }
  vi.stubGlobal('fetch', async () => Response.json({ keys: [jwk] }))
})
afterAll(() => vi.unstubAllGlobals())

const makeToken = (aud = 'pad-note', key = google.privateKey) =>
  new SignJWT({})
    .setProtectedHeader({ alg: 'RS256', kid: 'k' })
    .setSubject('alice')
    .setAudience(aud)
    .setIssuer(`https://securetoken.google.com/${aud}`)
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(key)

describe('Cloudflare R2 PDF API', () => {
  it('sanitizes filenames and prevents path traversal', () => {
    expect(sanitizePdfName('report')).toBe('report.pdf')
    expect(sanitizePdfName('../secret/file?.pdf')).toBe('-secret-file-.pdf')
    expect(resolvePadObjectKey('my-pad', 'pads/my-pad/doc.pdf')).toBe('pads/my-pad/doc.pdf')
    expect(resolvePadObjectKey('my-pad', 'pads/other-pad/doc.pdf')).toBeNull()
    expect(resolvePadObjectKey('my-pad', 'pads/my-pad/../other.pdf')).toBeNull()
    expect(resolvePadObjectKey('my-pad', 'pads/my-pad/sub/doc.pdf')).toBeNull()
  })

  it('rejects unauthenticated requests, forged tokens, invalid pad IDs, and missing R2 binding', async () => {
    const bucket = createMemoryR2()
    const valid = await makeToken()
    const forged = await makeToken('pad-note', other.privateKey)

    expect(
      (await onRequestGet({ request: new Request('https://x/api/pdf?padId=my-pad&action=list'), env: { PDF_BUCKET: bucket } })).status,
    ).toBe(401)
    expect(
      (
        await onRequestGet({
          request: new Request('https://x/api/pdf?padId=my-pad&action=list', {
            headers: { Authorization: `Bearer ${forged}` },
          }),
          env: { PDF_BUCKET: bucket },
        })
      ).status,
    ).toBe(401)
    expect(
      (
        await onRequestGet({
          request: new Request('https://x/api/pdf?padId=BAD&action=list', {
            headers: { Authorization: `Bearer ${valid}` },
          }),
          env: { PDF_BUCKET: bucket },
        })
      ).status,
    ).toBe(400)
    expect(
      (
        await onRequestGet({
          request: new Request('https://x/api/pdf?padId=my-pad&action=list', {
            headers: { Authorization: `Bearer ${valid}` },
          }),
          env: {},
        })
      ).status,
    ).toBe(503)
  })

  it('uploads, deduplicates, downloads, stats, renames, lists, and deletes PDFs in R2', async () => {
    const bucket = createMemoryR2()
    const env = { PDF_BUCKET: bucket }
    const token = await makeToken()
    const auth = { Authorization: `Bearer ${token}` }
    const pdfBytes = new TextEncoder().encode('%PDF-1.7\nhello')

    // Upload first file
    const put1 = await onRequestPut({
      request: new Request('https://x/api/pdf?padId=team-pdf&name=Proposal.pdf&overwrite=0', {
        method: 'PUT',
        headers: { ...auth, 'Content-Type': 'application/pdf' },
        body: pdfBytes,
      }),
      env,
    })
    expect(put1.status).toBe(200)
    const { file: f1 } = (await put1.json()) as { file: { path: string; name: string; size: number } }
    expect(f1.path).toBe('pads/team-pdf/Proposal.pdf')
    expect(f1.size).toBe(pdfBytes.byteLength)

    // Uploading again without overwrite deduplicates the filename
    const put2 = await onRequestPut({
      request: new Request('https://x/api/pdf?padId=team-pdf&name=Proposal.pdf&overwrite=0', {
        method: 'PUT',
        headers: { ...auth, 'Content-Type': 'application/pdf' },
        body: pdfBytes,
      }),
      env,
    })
    const { file: f2 } = (await put2.json()) as { file: { path: string; name: string } }
    expect(f2.name).toBe('Proposal (2).pdf')

    // List files
    const listRes = await onRequestGet({
      request: new Request('https://x/api/pdf?padId=team-pdf&action=list', { headers: auth }),
      env,
    })
    const { files } = (await listRes.json()) as { files: { name: string }[] }
    expect(files.map((f) => f.name).sort()).toEqual(['Proposal (2).pdf', 'Proposal.pdf'])

    // Download bytes
    const dlRes = await onRequestGet({
      request: new Request(`https://x/api/pdf?padId=team-pdf&path=${encodeURIComponent(f1.path)}`, { headers: auth }),
      env,
    })
    expect(dlRes.status).toBe(200)
    expect(new Uint8Array(await dlRes.arrayBuffer())).toEqual(pdfBytes)

    // Stat file
    const statRes = await onRequestGet({
      request: new Request(`https://x/api/pdf?padId=team-pdf&action=stat&path=${encodeURIComponent(f1.path)}`, {
        headers: auth,
      }),
      env,
    })
    expect(statRes.status).toBe(200)

    // Rename collision returns 409
    const conflictRes = await onRequestPost({
      request: new Request('https://x/api/pdf?padId=team-pdf&action=rename', {
        method: 'POST',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: f2.path, newName: 'Proposal.pdf' }),
      }),
      env,
    })
    expect(conflictRes.status).toBe(409)

    // Rename to new name succeeds
    const renameRes = await onRequestPost({
      request: new Request('https://x/api/pdf?padId=team-pdf&action=rename', {
        method: 'POST',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: f2.path, newName: 'Final Deck.pdf' }),
      }),
      env,
    })
    expect(renameRes.status).toBe(200)
    const { file: renamed } = (await renameRes.json()) as { file: { path: string; name: string } }
    expect(renamed.path).toBe('pads/team-pdf/Final Deck.pdf')

    // Delete removes file
    const delRes = await onRequestDelete({
      request: new Request(`https://x/api/pdf?padId=team-pdf&path=${encodeURIComponent(renamed.path)}`, {
        method: 'DELETE',
        headers: auth,
      }),
      env,
    })
    expect(delRes.status).toBe(200)

    // Deleting again returns 404
    const delAgain = await onRequestDelete({
      request: new Request(`https://x/api/pdf?padId=team-pdf&path=${encodeURIComponent(renamed.path)}`, {
        method: 'DELETE',
        headers: auth,
      }),
      env,
    })
    expect(delAgain.status).toBe(404)
  })

  it('allows Authorization and Sentry trace headers on CORS preflight', () => {
    const res = onRequestOptions()
    expect(res.status).toBe(204)
    const allowHeaders = res.headers.get('access-control-allow-headers') ?? ''
    expect(allowHeaders).toContain('Authorization')
    expect(allowHeaders).toContain('sentry-trace')
    expect(allowHeaders).toContain('baggage')
  })
})
