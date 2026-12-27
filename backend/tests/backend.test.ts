import { describe, expect, it } from 'vitest'
import app from '../src/index'
import { basenameOf, normalizeFsPath, parentOf } from '../src/routes/fs'
import { globToSqlLike } from '../src/routes/kv'
import { isAllowedProxyUrl } from '../src/routes/net'

describe('backend helpers', () => {
  it('normalizes virtual filesystem paths safely', () => {
    expect(normalizeFsPath('')).toBe('/')
    expect(normalizeFsPath('/docs/report.pdf')).toBe('/docs/report.pdf')
    expect(normalizeFsPath('docs//sub/./file.txt')).toBe('/docs/sub/file.txt')
    expect(normalizeFsPath('/docs/../secret')).toBeNull()
    expect(normalizeFsPath('..\\etc\\passwd')).toBeNull()
    expect(parentOf('/docs/sub/file.txt')).toBe('/docs/sub')
    expect(parentOf('/file.txt')).toBe('/')
    expect(basenameOf('/docs/sub/file.txt')).toBe('file.txt')
  })

  it('escapes SQL LIKE wildcards when converting KV glob patterns', () => {
    expect(globToSqlLike('notes_*')).toBe('notes\\_%')
    expect(globToSqlLike('100%_done?')).toBe('100\\%\\_done_')
  })

  it('blocks private, loopback, and non-HTTP URLs in net proxy', () => {
    expect(isAllowedProxyUrl('https://api.github.com/repos')?.hostname).toBe('api.github.com')
    expect(isAllowedProxyUrl('http://localhost:8787/secret')).toBeNull()
    expect(isAllowedProxyUrl('http://127.0.0.1/admin')).toBeNull()
    expect(isAllowedProxyUrl('http://169.254.169.254/latest/meta-data')).toBeNull()
    expect(isAllowedProxyUrl('http://10.0.0.5/internal')).toBeNull()
    expect(isAllowedProxyUrl('http://192.168.1.1/router')).toBeNull()
    expect(isAllowedProxyUrl('http://172.16.0.1/private')).toBeNull()
    expect(isAllowedProxyUrl('file:///etc/passwd')).toBeNull()
  })

  it('serves health and guest whoami endpoints without requiring DB bindings', async () => {
    const health = await app.request('/api/health', {}, {})
    expect(health.status).toBe(200)
    const body = (await health.json()) as { ok: boolean; service: string }
    expect(body.ok).toBe(true)
    expect(body.service).toBe('pad-api')

    const whoami = await app.request(
      '/api/workspace/whoami',
      { headers: { 'X-Guest-Id': 'guest_12345678' } },
      {},
    )
    expect(whoami.status).toBe(200)
    const who = (await whoami.json()) as { signedIn: boolean; user: { isGuest: boolean } }
    expect(who.signedIn).toBe(false)
    expect(who.user.isGuest).toBe(true)
  })
})
