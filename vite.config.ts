import { cpSync, createReadStream, existsSync, mkdirSync } from 'node:fs'
import path, { dirname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

const ocrAssets: Record<string, string> = {
  'worker.min.js': 'node_modules/tesseract.js/dist/worker.min.js',
  'core/tesseract-core-relaxedsimd-lstm.wasm.js':
    'node_modules/tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js',
  'core/tesseract-core-simd-lstm.wasm.js':
    'node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
  'core/tesseract-core-lstm.wasm.js': 'node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js',
  'lang/eng.traineddata.gz':
    'node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
  'LICENSE-tesseract.js.md': 'node_modules/tesseract.js/LICENSE.md',
  'LICENSE-tesseract.js-core.txt': 'node_modules/tesseract.js-core/LICENSE',
}

function pdfWorkerPlugin(): Plugin {
  let workerDevUrl = '/src/pdf-editor/pdf-worker.js'
  return {
    name: 'pdf-worker-entry',
    configResolved(config) {
      workerDevUrl = `${config.base}src/pdf-editor/pdf-worker.js`
    },
    resolveId(id) {
      if (id === 'virtual:pdf-worker-url') return '\0pdf-worker-url'
    },
    load(id) {
      if (id !== '\0pdf-worker-url') return
      if (this.environment.mode === 'dev') {
        return `export default ${JSON.stringify(workerDevUrl)}`
      }
      const ref = this.emitFile({
        type: 'chunk',
        id: fileURLToPath(new URL('./src/pdf-editor/pdf-worker.js', import.meta.url)),
        preserveSignature: 'strict',
      })
      return `export default import.meta.ROLLUP_FILE_URL_${ref}`
    },
  }
}

function pdfAssetsPlugin(): Plugin {
  return {
    name: 'pdf-assets',
    closeBundle() {
      for (const dir of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
        mkdirSync(`dist/pdfjs/${dir}`, { recursive: true })
        cpSync(`node_modules/pdfjs-dist/${dir}`, `dist/pdfjs/${dir}`, { recursive: true })
      }
      if (existsSync('vendor/liberation-fonts')) {
        cpSync('vendor/liberation-fonts', 'dist/pdfjs/standard_fonts/liberation-source', {
          recursive: true,
        })
      }
    },
    configureServer(server) {
      server.middlewares.use('/pdfjs', (req, res, next) => {
        const root = resolve('node_modules/pdfjs-dist')
        const target = resolve(root, '.' + (req.url || '').split('?')[0])
        if (!target.startsWith(root + sep) || !existsSync(target)) return next()
        if (target.endsWith('.wasm')) res.setHeader('Content-Type', 'application/wasm')
        createReadStream(target).on('error', next).pipe(res)
      })
    },
  }
}

function ocrAssetsPlugin(): Plugin {
  return {
    name: 'ocr-assets',
    closeBundle() {
      for (const [to, from] of Object.entries(ocrAssets)) {
        mkdirSync(dirname(`dist/ocr/${to}`), { recursive: true })
        cpSync(from, `dist/ocr/${to}`)
      }
    },
    configureServer(server) {
      server.middlewares.use('/ocr', (req, res, next) => {
        const key = decodeURIComponent((req.url || '').split('?')[0]).slice(1)
        const from = ocrAssets[key]
        if (!from) return next()
        const type = from.endsWith('.gz')
          ? 'application/octet-stream'
          : from.endsWith('.js')
            ? 'text/javascript'
            : 'text/plain'
        res.setHeader('Content-Type', type)
        createReadStream(from).on('error', next).pipe(res)
      })
    },
  }
}

/**
 * Dev-only in-memory R2 emulator for `/api/pdf` so `pnpm run dev` and Playwright E2E
 * can test full cloud save/open/rename/delete without running `wrangler pages dev`.
 */
function localR2DevPlugin(): Plugin {
  const store = new Map<string, { name: string; bytes: Buffer; modified: number; etag: string }>()

  const cleanName = (raw: string) => {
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

  const readBody = (req: NodeJS.ReadableStream) =>
    new Promise<Buffer>((resolveBody, rejectBody) => {
      const chunks: Buffer[] = []
      req.on('data', (chunk: Buffer | string) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)))
      req.on('end', () => resolveBody(Buffer.concat(chunks)))
      req.on('error', rejectBody)
    })

  return {
    name: 'local-r2-dev',
    configureServer(server) {
      server.middlewares.use('/api/pdf', async (req, res) => {
        const url = new URL(req.url || '/', 'http://localhost')
        const padId = (url.searchParams.get('padId') || 'document').trim().toLowerCase()
        const prefix = `pads/${padId}/`
        const sendJson = (status: number, body: object) => {
          res.statusCode = status
          res.setHeader('Content-Type', 'application/json')
          res.setHeader('Cache-Control', 'no-store')
          res.end(JSON.stringify(body))
        }

        const record = (key: string, entry: { name: string; bytes: Buffer; modified: number; etag: string }) => ({
          path: key,
          name: entry.name,
          size: entry.bytes.byteLength,
          modified: entry.modified,
          uid: key,
          etag: entry.etag,
        })

        if (req.method === 'OPTIONS') {
          res.statusCode = 204
          res.end()
          return
        }

        if (req.method === 'GET') {
          const action = url.searchParams.get('action') || 'download'
          if (action === 'list') {
            const files = [...store.entries()]
              .filter(([k]) => k.startsWith(prefix))
              .map(([k, v]) => record(k, v))
              .sort((a, b) => b.modified - a.modified)
            return sendJson(200, { files })
          }
          const key = url.searchParams.get('path') || ''
          const entry = key.startsWith(prefix) ? store.get(key) : undefined
          if (!entry) return sendJson(404, { error: 'not-found', message: 'File not found.' })
          if (action === 'stat') return sendJson(200, { file: record(key, entry) })
          res.statusCode = 200
          res.setHeader('Content-Type', 'application/pdf')
          res.setHeader('Content-Length', String(entry.bytes.byteLength))
          res.setHeader('ETag', entry.etag)
          res.setHeader('Cache-Control', 'no-store')
          res.end(entry.bytes)
          return
        }

        if (req.method === 'PUT') {
          const bytes = await readBody(req)
          const overwrite = url.searchParams.get('overwrite') === '1'
          const rawPath = url.searchParams.get('path') || ''
          const reqName = url.searchParams.get('name') || 'Untitled.pdf'
          let key: string
          let name: string
          if (overwrite && rawPath.startsWith(prefix)) {
            key = rawPath
            name = rawPath.slice(prefix.length)
          } else {
            const base = cleanName(reqName)
            const stem = base.replace(/\.pdf$/i, '')
            name = base
            key = `${prefix}${name}`
            let n = 2
            while (store.has(key)) {
              name = `${stem} (${n++}).pdf`
              key = `${prefix}${name}`
            }
          }
          const entry = { name, bytes, modified: Date.now(), etag: `"dev-${Date.now()}"` }
          store.set(key, entry)
          return sendJson(200, { file: record(key, entry) })
        }

        if (req.method === 'POST' && url.searchParams.get('action') === 'rename') {
          const raw = (await readBody(req)).toString('utf8')
          const parsed = JSON.parse(raw || '{}') as { path?: string; newName?: string }
          const oldKey = parsed.path || ''
          const existing = oldKey.startsWith(prefix) ? store.get(oldKey) : undefined
          if (!existing) return sendJson(404, { error: 'not-found', message: 'File not found.' })
          const nextName = cleanName(parsed.newName || 'Untitled.pdf')
          const newKey = `${prefix}${nextName}`
          if (newKey !== oldKey && store.has(newKey)) {
            return sendJson(409, { error: 'already-exists', message: `A file named ${nextName} already exists.` })
          }
          const next = { ...existing, name: nextName, modified: Date.now() }
          store.delete(oldKey)
          store.set(newKey, next)
          return sendJson(200, { file: record(newKey, next) })
        }

        if (req.method === 'DELETE') {
          const key = url.searchParams.get('path') || ''
          if (!key.startsWith(prefix) || !store.has(key)) {
            return sendJson(404, { error: 'not-found', message: 'File not found.' })
          }
          store.delete(key)
          return sendJson(200, { deleted: true, path: key })
        }

        sendJson(405, { error: 'method-not-allowed' })
      })
    },
  }
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    pdfWorkerPlugin(),
    pdfAssetsPlugin(),
    ocrAssetsPlugin(),
    localR2DevPlugin(),
  ],
  server: {
    proxy: {
      '/api/auth': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
      },
      '/api/pads': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
        ws: true,
      },
      '/api/workspace': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
      },
      '/api/health': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
      },
    },
  },
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  optimizeDeps: {
    include: [
      'pdfjs-dist',
      'pdfjs-dist/build/pdf.worker.mjs',
      'pdf-lib',
      '@pdf-lib/fontkit',
      'lucide',
      '@xmldom/xmldom',
    ],
  },
  build: {
    rolldownOptions: {
      input: {
        index: path.resolve(import.meta.dirname, 'index.html'),
        'pdf-workspace': path.resolve(import.meta.dirname, 'pdf-workspace.html'),
      },
      output: {
        codeSplitting: {
          groups: [
            { name: 'editor', test: /node_modules[\\/](@tiptap|prosemirror-[^\\/]+|linkifyjs)[\\/]/ },
            { name: 'sentry', test: /node_modules[\\/]@sentry[\\/]/ },
          ],
        },
      },
    },
  },
})
