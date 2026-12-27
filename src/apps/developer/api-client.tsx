import {
  Check,
  Copy,
  Globe,
  Play,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Variable,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { uid } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState, workspaceHeaders } from '@/lib/use-app-state'
import { cn } from '@/lib/utils'

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const
type HttpMethod = (typeof METHODS)[number]

type AuthMode = 'none' | 'bearer'
type BodyMode = 'none' | 'json' | 'raw'
type ReqTab = 'params' | 'headers' | 'auth' | 'body' | 'env'
type ResTab = 'pretty' | 'raw' | 'headers'

interface KvPair {
  id: string
  key: string
  value: string
  enabled: boolean
}

interface SavedRequest {
  id: string
  name: string
  collection: string
  method: HttpMethod
  url: string
  params: KvPair[]
  headers: KvPair[]
  authMode: AuthMode
  bearerToken: string
  bodyMode: BodyMode
  bodyText: string
}

interface EnvVar {
  id: string
  key: string
  value: string
}

interface ApiResponseState {
  status: number
  statusText: string
  ok: boolean
  latencyMs: number
  sizeBytes: number
  headers: Record<string, string>
  bodyText: string
  via: 'proxy' | 'direct'
  finalUrl: string
}

const INITIAL_ENV: EnvVar[] = [
  { id: 'env_1', key: 'baseUrl', value: 'https://jsonplaceholder.typicode.com' },
  { id: 'env_2', key: 'postId', value: '1' },
  { id: 'env_3', key: 'apiToken', value: 'demo-token-123' },
]

const INITIAL_REQUESTS: SavedRequest[] = [
  {
    id: 'req_1',
    name: 'List Posts',
    collection: 'JSONPlaceholder',
    method: 'GET',
    url: '{{baseUrl}}/posts',
    params: [{ id: 'p_1', key: '_limit', value: '5', enabled: true }],
    headers: [{ id: 'h_1', key: 'Accept', value: 'application/json', enabled: true }],
    authMode: 'none',
    bearerToken: '',
    bodyMode: 'none',
    bodyText: '',
  },
  {
    id: 'req_2',
    name: 'Get Single Post',
    collection: 'JSONPlaceholder',
    method: 'GET',
    url: '{{baseUrl}}/posts/{{postId}}',
    params: [],
    headers: [{ id: 'h_2', key: 'Accept', value: 'application/json', enabled: true }],
    authMode: 'none',
    bearerToken: '',
    bodyMode: 'none',
    bodyText: '',
  },
  {
    id: 'req_3',
    name: 'Create Post',
    collection: 'JSONPlaceholder',
    method: 'POST',
    url: '{{baseUrl}}/posts',
    params: [],
    headers: [{ id: 'h_3', key: 'Content-Type', value: 'application/json', enabled: true }],
    authMode: 'bearer',
    bearerToken: '{{apiToken}}',
    bodyMode: 'json',
    bodyText: JSON.stringify({ title: 'Hello from Pad API Client', body: 'Testing native HTTP proxy', userId: 1 }, null, 2),
  },
]

function methodColor(method: HttpMethod): string {
  switch (method) {
    case 'GET':
      return 'text-emerald-600 dark:text-emerald-400'
    case 'POST':
      return 'text-amber-600 dark:text-amber-400'
    case 'PUT':
      return 'text-blue-600 dark:text-blue-400'
    case 'PATCH':
      return 'text-violet-600 dark:text-violet-400'
    case 'DELETE':
      return 'text-destructive'
  }
}

function statusTone(status: number): 'success' | 'info' | 'warning' | 'danger' {
  if (status >= 200 && status < 300) return 'success'
  if (status >= 300 && status < 400) return 'info'
  if (status >= 400 && status < 500) return 'warning'
  return 'danger'
}

function interpolate(text: string, vars: readonly EnvVar[]): string {
  const map = new Map(vars.filter((v) => v.key.trim()).map((v) => [v.key.trim(), v.value]))
  return text.replace(/\{\{\s*([^}\s]+)\s*\}\}/g, (match, name: string) => {
    return map.has(name) ? (map.get(name) ?? '') : match
  })
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function decodeBase64Utf8(b64: string): { text: string; sizeBytes: number } {
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i)
  }
  const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes)
  return { text, sizeBytes: bytes.byteLength }
}

function tryPrettyJson(raw: string): { formatted: string; isJson: boolean } {
  const trimmed = raw.trim()
  if (!trimmed) return { formatted: '', isJson: false }
  try {
    const parsed: unknown = JSON.parse(trimmed)
    return { formatted: JSON.stringify(parsed, null, 2), isJson: true }
  } catch {
    return { formatted: raw, isJson: false }
  }
}

export default function ApiClientApp() {
  const [requests, setRequests] = useAppState<SavedRequest[]>('api-client', 'requests', INITIAL_REQUESTS)
  const [envVars, setEnvVars] = useAppState<EnvVar[]>('api-client', 'env', INITIAL_ENV)
  const [activeId, setActiveId] = useState<string>(requests[0]?.id ?? INITIAL_REQUESTS[0].id)
  const [reqTab, setReqTab] = useState<ReqTab>('params')
  const [resTab, setResTab] = useState<ResTab>('pretty')
  const [loading, setLoading] = useState(false)
  const [response, setResponse] = useState<ApiResponseState | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const activeRequest = useMemo(
    () => requests.find((r) => r.id === activeId) ?? requests[0] ?? INITIAL_REQUESTS[0],
    [activeId, requests],
  )

  const resolvedUrl = useMemo(() => {
    const base = interpolate(activeRequest.url.trim(), envVars)
    if (!base) return ''
    try {
      const parsed = new URL(base)
      for (const p of activeRequest.params) {
        if (p.enabled && p.key.trim()) {
          parsed.searchParams.set(interpolate(p.key.trim(), envVars), interpolate(p.value, envVars))
        }
      }
      return parsed.toString()
    } catch {
      const enabledParams = activeRequest.params.filter((p) => p.enabled && p.key.trim())
      if (enabledParams.length === 0) return base
      const qs = enabledParams
        .map((p) => `${encodeURIComponent(interpolate(p.key.trim(), envVars))}=${encodeURIComponent(interpolate(p.value, envVars))}`)
        .join('&')
      return `${base}${base.includes('?') ? '&' : '?'}${qs}`
    }
  }, [activeRequest.params, activeRequest.url, envVars])

  function updateActive(updater: (req: SavedRequest) => SavedRequest) {
    setRequests((prev) => prev.map((r) => (r.id === activeRequest.id ? updater(r) : r)))
  }

  function createRequest() {
    const next: SavedRequest = {
      id: uid('req'),
      name: `New Request ${requests.length + 1}`,
      collection: activeRequest.collection || 'General',
      method: 'GET',
      url: '{{baseUrl}}/todos/1',
      params: [],
      headers: [{ id: uid('hdr'), key: 'Accept', value: 'application/json', enabled: true }],
      authMode: 'none',
      bearerToken: '',
      bodyMode: 'none',
      bodyText: '',
    }
    setRequests((prev) => [next, ...prev])
    setActiveId(next.id)
    setResponse(null)
    setErrorMsg(null)
  }

  function deleteRequest(id: string) {
    if (requests.length <= 1) {
      toast.info('Keep at least one request in the collection')
      return
    }
    const remaining = requests.filter((r) => r.id !== id)
    setRequests(remaining)
    if (activeRequest.id === id) {
      setActiveId(remaining[0].id)
    }
  }

  function updateKvList(field: 'params' | 'headers', id: string, patch: Partial<KvPair>) {
    updateActive((req) => ({
      ...req,
      [field]: req[field].map((item) => (item.id === id ? { ...item, ...patch } : item)),
    }))
  }

  function addKvRow(field: 'params' | 'headers') {
    updateActive((req) => ({
      ...req,
      [field]: [...req[field], { id: uid(field), key: '', value: '', enabled: true }],
    }))
  }

  function removeKvRow(field: 'params' | 'headers', id: string) {
    updateActive((req) => ({
      ...req,
      [field]: req[field].filter((item) => item.id !== id),
    }))
  }

  function formatBodyJson() {
    const { formatted, isJson } = tryPrettyJson(activeRequest.bodyText)
    if (!isJson) {
      toast.error('Body is not valid JSON')
      return
    }
    updateActive((req) => ({ ...req, bodyText: formatted }))
  }

  async function sendRequest(e?: React.FormEvent) {
    e?.preventDefault()
    const targetUrl = resolvedUrl.trim()
    if (!targetUrl) {
      toast.error('Enter a request URL first')
      return
    }

    setLoading(true)
    setErrorMsg(null)

    const headersObj: Record<string, string> = {}
    for (const h of activeRequest.headers) {
      if (h.enabled && h.key.trim()) {
        headersObj[interpolate(h.key.trim(), envVars)] = interpolate(h.value, envVars)
      }
    }
    if (activeRequest.authMode === 'bearer' && activeRequest.bearerToken.trim()) {
      headersObj.Authorization = `Bearer ${interpolate(activeRequest.bearerToken.trim(), envVars)}`
    }

    const hasBody =
      activeRequest.method !== 'GET' && activeRequest.bodyMode !== 'none' && activeRequest.bodyText.length > 0
    const resolvedBody = hasBody ? interpolate(activeRequest.bodyText, envVars) : undefined
    if (hasBody && activeRequest.bodyMode === 'json' && !Object.keys(headersObj).some((k) => k.toLowerCase() === 'content-type')) {
      headersObj['Content-Type'] = 'application/json'
    }

    const start = performance.now()

    try {
      // Attempt via Pad's Hono CORS proxy first
      let usedProxy = false
      try {
        const proxyRes = await fetch('/api/workspace/proxy/fetch', {
          method: 'POST',
          credentials: 'include',
          headers: workspaceHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            url: targetUrl,
            method: activeRequest.method,
            headers: headersObj,
            body: resolvedBody,
          }),
        })
        if (proxyRes.ok) {
          const data = (await proxyRes.json()) as {
            ok: boolean
            status: number
            statusText: string
            url: string
            headers: Record<string, string>
            bodyBase64: string
          }
          const decoded = decodeBase64Utf8(data.bodyBase64 ?? '')
          setResponse({
            status: data.status,
            statusText: data.statusText || '',
            ok: data.ok,
            latencyMs: Math.round(performance.now() - start),
            sizeBytes: decoded.sizeBytes,
            headers: data.headers ?? {},
            bodyText: decoded.text,
            via: 'proxy',
            finalUrl: data.url || targetUrl,
          })
          usedProxy = true
        }
      } catch {
        // Fall through to direct fetch
      }

      if (!usedProxy) {
        const directRes = await fetch(targetUrl, {
          method: activeRequest.method,
          headers: headersObj,
          body: resolvedBody,
        })
        const buf = await directRes.arrayBuffer()
        const text = new TextDecoder('utf-8', { fatal: false }).decode(buf)
        const outHeaders: Record<string, string> = {}
        directRes.headers.forEach((val, key) => {
          outHeaders[key] = val
        })
        setResponse({
          status: directRes.status,
          statusText: directRes.statusText,
          ok: directRes.ok,
          latencyMs: Math.round(performance.now() - start),
          sizeBytes: buf.byteLength,
          headers: outHeaders,
          bodyText: text,
          via: 'direct',
          finalUrl: directRes.url || targetUrl,
        })
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Request failed (network or CORS blocked)'
      setErrorMsg(msg)
      setResponse(null)
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  const prettyResponse = useMemo(() => {
    if (!response) return { formatted: '', isJson: false }
    return tryPrettyJson(response.bodyText)
  }, [response])

  function copyResponseBody() {
    if (!response) return
    const text = resTab === 'pretty' ? prettyResponse.formatted : response.bodyText
    navigator.clipboard.writeText(text).then(
      () => {
        setCopied(true)
        setTimeout(() => setCopied(false), 1500)
      },
      () => toast.error('Could not copy to clipboard'),
    )
  }

  const collections = useMemo(() => {
    const groups = new Map<string, SavedRequest[]>()
    for (const r of requests) {
      const col = r.collection || 'General'
      const list = groups.get(col) ?? []
      list.push(r)
      groups.set(col, list)
    }
    return Array.from(groups.entries())
  }, [requests])

  return (
    <WorkspaceFrame
      title="API Client"
      subtitle="Build & test HTTP requests with {{envVar}} substitution, saved collections, and CORS proxy fallback."
      actions={
        <Button type="button" size="sm" onClick={createRequest} className="gap-1.5">
          <Plus className="size-3.5" /> New Request
        </Button>
      }
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Collections Sidebar */}
        <aside className="flex flex-col gap-3 rounded-xl border bg-card p-3 lg:col-span-3">
          <div className="flex items-center justify-between border-b pb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Collections ({requests.length})
            </span>
            <Button type="button" variant="ghost" size="icon-xs" onClick={createRequest} aria-label="New Request">
              <Plus className="size-3.5" />
            </Button>
          </div>
          <div className="flex max-h-[540px] flex-col gap-3 overflow-y-auto pr-1">
            {collections.map(([colName, items]) => (
              <div key={colName} className="flex flex-col gap-1">
                <p className="px-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  {colName}
                </p>
                {items.map((req) => {
                  const selected = req.id === activeRequest.id
                  return (
                    <div
                      key={req.id}
                      className={cn(
                        'group flex items-center justify-between gap-1 rounded-lg px-2 py-1.5 text-xs transition-colors',
                        selected ? 'bg-primary/10 text-foreground' : 'hover:bg-muted/60 text-muted-foreground',
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveId(req.id)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <span className={cn('w-12 shrink-0 font-mono text-[10px] font-bold', methodColor(req.method))}>
                          {req.method}
                        </span>
                        <span className="truncate font-medium">{req.name}</span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${req.name}`}
                        onClick={() => deleteRequest(req.id)}
                        className="opacity-0 transition-opacity group-hover:opacity-100 hover:text-destructive"
                      >
                        <Trash2 className="size-3" />
                      </button>
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        </aside>

        {/* Request Builder + Response Viewer */}
        <div className="flex flex-col gap-4 lg:col-span-9">
          <form onSubmit={sendRequest} className="flex flex-col gap-3 rounded-xl border bg-card p-4">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Input
                aria-label="Request name"
                value={activeRequest.name}
                onChange={(e) => updateActive((r) => ({ ...r, name: e.target.value }))}
                placeholder="Request Name"
                className="h-8 text-sm font-medium"
              />
              <Input
                aria-label="Collection name"
                value={activeRequest.collection}
                onChange={(e) => updateActive((r) => ({ ...r, collection: e.target.value }))}
                placeholder="Collection Folder"
                className="h-8 text-xs text-muted-foreground"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <select
                aria-label="HTTP Method"
                value={activeRequest.method}
                onChange={(e) => updateActive((r) => ({ ...r, method: e.target.value as HttpMethod }))}
                className={cn(
                  'h-9 rounded-lg border bg-background px-3 font-mono text-xs font-bold',
                  methodColor(activeRequest.method),
                )}
              >
                {METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <Input
                aria-label="Request URL"
                value={activeRequest.url}
                onChange={(e) => updateActive((r) => ({ ...r, url: e.target.value }))}
                placeholder="https://api.example.com/v1/items or {{baseUrl}}/posts"
                className="min-w-56 flex-1 font-mono text-xs"
              />
              <Button type="submit" disabled={loading} className="h-9 gap-1.5 px-4">
                {loading ? <Play className="size-3.5 animate-pulse" /> : <Send className="size-3.5" />}
                {loading ? 'Sending...' : 'Send'}
              </Button>
            </div>

            {resolvedUrl && resolvedUrl !== activeRequest.url && (
              <div className="flex items-center gap-1.5 truncate rounded-md bg-muted/40 px-2.5 py-1 font-mono text-[11px] text-muted-foreground">
                <Globe className="size-3 shrink-0" />
                <span className="truncate">{resolvedUrl}</span>
              </div>
            )}

            {/* Request Config Tabs */}
            <div className="flex flex-wrap gap-1 border-b pb-2">
              {(
                [
                  ['params', `Params (${activeRequest.params.filter((p) => p.enabled && p.key).length})`],
                  ['headers', `Headers (${activeRequest.headers.filter((h) => h.enabled && h.key).length})`],
                  ['auth', `Auth (${activeRequest.authMode === 'bearer' ? 'Bearer' : 'None'})`],
                  ['body', `Body (${activeRequest.bodyMode.toUpperCase()})`],
                  ['env', `Env Vars (${envVars.length})`],
                ] as const
              ).map(([tabKey, label]) => (
                <Button
                  key={tabKey}
                  type="button"
                  size="xs"
                  variant={reqTab === tabKey ? 'secondary' : 'ghost'}
                  onClick={() => setReqTab(tabKey)}
                >
                  {label}
                </Button>
              ))}
            </div>

            {reqTab === 'params' && (
              <div className="flex flex-col gap-2">
                {activeRequest.params.map((p) => (
                  <div key={p.id} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={p.enabled}
                      onChange={(e) => updateKvList('params', p.id, { enabled: e.target.checked })}
                      aria-label="Enable param"
                    />
                    <Input
                      value={p.key}
                      onChange={(e) => updateKvList('params', p.id, { key: e.target.value })}
                      placeholder="Key"
                      className="h-8 font-mono text-xs"
                    />
                    <Input
                      value={p.value}
                      onChange={(e) => updateKvList('params', p.id, { value: e.target.value })}
                      placeholder="Value (supports {{var}})"
                      className="h-8 font-mono text-xs"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => removeKvRow('params', p.id)}
                      aria-label="Remove param"
                    >
                      <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" />
                    </Button>
                  </div>
                ))}
                <div>
                  <Button type="button" variant="outline" size="xs" onClick={() => addKvRow('params')} className="gap-1">
                    <Plus className="size-3" /> Add Query Param
                  </Button>
                </div>
              </div>
            )}

            {reqTab === 'headers' && (
              <div className="flex flex-col gap-2">
                {activeRequest.headers.map((h) => (
                  <div key={h.id} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={h.enabled}
                      onChange={(e) => updateKvList('headers', h.id, { enabled: e.target.checked })}
                      aria-label="Enable header"
                    />
                    <Input
                      value={h.key}
                      onChange={(e) => updateKvList('headers', h.id, { key: e.target.value })}
                      placeholder="Header Name"
                      className="h-8 font-mono text-xs"
                    />
                    <Input
                      value={h.value}
                      onChange={(e) => updateKvList('headers', h.id, { value: e.target.value })}
                      placeholder="Header Value"
                      className="h-8 font-mono text-xs"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => removeKvRow('headers', h.id)}
                      aria-label="Remove header"
                    >
                      <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" />
                    </Button>
                  </div>
                ))}
                <div>
                  <Button type="button" variant="outline" size="xs" onClick={() => addKvRow('headers')} className="gap-1">
                    <Plus className="size-3" /> Add Header
                  </Button>
                </div>
              </div>
            )}

            {reqTab === 'auth' && (
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="xs"
                    variant={activeRequest.authMode === 'none' ? 'default' : 'outline'}
                    onClick={() => updateActive((r) => ({ ...r, authMode: 'none' }))}
                  >
                    None
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant={activeRequest.authMode === 'bearer' ? 'default' : 'outline'}
                    onClick={() => updateActive((r) => ({ ...r, authMode: 'bearer' }))}
                  >
                    Bearer Token
                  </Button>
                </div>
                {activeRequest.authMode === 'bearer' && (
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="bearer-tok" className="text-xs">
                      Token (sent as <code>Authorization: Bearer &lt;token&gt;</code>)
                    </Label>
                    <Input
                      id="bearer-tok"
                      value={activeRequest.bearerToken}
                      onChange={(e) => updateActive((r) => ({ ...r, bearerToken: e.target.value }))}
                      placeholder="{{apiToken}}"
                      className="font-mono text-xs"
                    />
                  </div>
                )}
              </div>
            )}

            {reqTab === 'body' && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex gap-1">
                    {(['none', 'json', 'raw'] as const).map((mode) => (
                      <Button
                        key={mode}
                        type="button"
                        size="xs"
                        variant={activeRequest.bodyMode === mode ? 'default' : 'outline'}
                        onClick={() => updateActive((r) => ({ ...r, bodyMode: mode }))}
                      >
                        {mode.toUpperCase()}
                      </Button>
                    ))}
                  </div>
                  {activeRequest.bodyMode === 'json' && (
                    <Button type="button" variant="outline" size="xs" onClick={formatBodyJson} className="gap-1">
                      <Sparkles className="size-3" /> Format JSON
                    </Button>
                  )}
                </div>
                {activeRequest.bodyMode !== 'none' && (
                  <textarea
                    rows={6}
                    value={activeRequest.bodyText}
                    onChange={(e) => updateActive((r) => ({ ...r, bodyText: e.target.value }))}
                    placeholder={activeRequest.bodyMode === 'json' ? '{\n  "key": "value"\n}' : 'Raw request body'}
                    className="w-full rounded-lg border bg-background p-3 font-mono text-xs"
                  />
                )}
              </div>
            )}

            {reqTab === 'env' && (
              <div className="flex flex-col gap-2">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Variable className="size-3.5" /> Reference variables anywhere with{' '}
                  <code className="rounded bg-muted px-1 py-0.5 text-foreground">{'{{varName}}'}</code>.
                </p>
                {envVars.map((v) => (
                  <div key={v.id} className="flex items-center gap-2">
                    <Input
                      value={v.key}
                      onChange={(e) =>
                        setEnvVars((prev) => prev.map((item) => (item.id === v.id ? { ...item, key: e.target.value } : item)))
                      }
                      placeholder="variableName"
                      className="h-8 font-mono text-xs"
                    />
                    <Input
                      value={v.value}
                      onChange={(e) =>
                        setEnvVars((prev) => prev.map((item) => (item.id === v.id ? { ...item, value: e.target.value } : item)))
                      }
                      placeholder="value"
                      className="h-8 font-mono text-xs"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => setEnvVars((prev) => prev.filter((item) => item.id !== v.id))}
                      aria-label="Remove env var"
                    >
                      <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" />
                    </Button>
                  </div>
                ))}
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => setEnvVars((prev) => [...prev, { id: uid('env'), key: '', value: '' }])}
                    className="gap-1"
                  >
                    <Plus className="size-3" /> Add Variable
                  </Button>
                </div>
              </div>
            )}
          </form>

          {/* Response Viewer */}
          <div className="flex flex-col gap-3 rounded-xl border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold">Response</span>
                {response && (
                  <>
                    <StatusPill
                      label={`${response.status} ${response.statusText}`.trim()}
                      tone={statusTone(response.status)}
                    />
                    <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground">
                      {response.latencyMs} ms
                    </span>
                    <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground">
                      {formatBytes(response.sizeBytes)}
                    </span>
                    <StatusPill label={response.via === 'proxy' ? 'CORS Proxy' : 'Direct Fetch'} tone="neutral" />
                  </>
                )}
              </div>

              {response && (
                <div className="flex items-center gap-1.5">
                  {(['pretty', 'raw', 'headers'] as const).map((t) => (
                    <Button
                      key={t}
                      type="button"
                      size="xs"
                      variant={resTab === t ? 'secondary' : 'ghost'}
                      onClick={() => setResTab(t)}
                    >
                      {t === 'pretty'
                        ? 'Pretty'
                        : t === 'raw'
                          ? 'Raw'
                          : `Headers (${Object.keys(response.headers).length})`}
                    </Button>
                  ))}
                  <Button type="button" variant="outline" size="xs" onClick={copyResponseBody} className="gap-1">
                    {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
                    {copied ? 'Copied' : 'Copy'}
                  </Button>
                </div>
              )}
            </div>

            {errorMsg && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                {errorMsg}
              </div>
            )}

            {!response && !errorMsg && (
              <div className="py-12 text-center text-sm text-muted-foreground">
                Click <strong>Send</strong> to execute this request and inspect the response.
              </div>
            )}

            {response && resTab !== 'headers' && (
              <pre className="max-h-[420px] overflow-auto rounded-lg border bg-muted/30 p-3 font-mono text-xs leading-relaxed">
                {resTab === 'pretty' ? prettyResponse.formatted : response.bodyText || '(empty response body)'}
              </pre>
            )}

            {response && resTab === 'headers' && (
              <div className="max-h-[420px] overflow-auto rounded-lg border">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b bg-muted/40 text-left text-muted-foreground">
                      <th className="px-3 py-2 font-medium">Header</th>
                      <th className="px-3 py-2 font-medium">Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(response.headers).map(([k, v]) => (
                      <tr key={k} className="border-b last:border-0">
                        <td className="px-3 py-2 font-mono font-medium">{k}</td>
                        <td className="break-all px-3 py-2 font-mono text-muted-foreground">{v}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </WorkspaceFrame>
  )
}
