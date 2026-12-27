import { useTheme } from 'next-themes'
import { useEffect, useRef, useState } from 'react'
import type { SaveStatus } from '@/components/pad-editor'
import type { PdfPadData } from '@/lib/pdf-pad'

interface Props {
  padId: string
  pdf: PdfPadData
  onChange: (next: PdfPadData) => void
  onStatus?: (status: SaveStatus) => void
  getAuthToken?: () => Promise<string | null>
}

interface PdfSavedMessage {
  type: 'pdf:saved'
  file: PdfPadData
}

interface PdfStatusMessage {
  type: 'pdf:status'
  status: SaveStatus
}

interface PdfGetTokenMessage {
  type: 'pdf:get-token'
  reqId: string
}

interface PdfReadyMessage {
  type: 'pdf:ready'
}

type ChildMessage = PdfSavedMessage | PdfStatusMessage | PdfGetTokenMessage | PdfReadyMessage

function isChildMessage(data: unknown): data is ChildMessage {
  if (!data || typeof data !== 'object' || !('type' in data)) return false
  const type = (data as { type?: unknown }).type
  return type === 'pdf:saved' || type === 'pdf:status' || type === 'pdf:get-token' || type === 'pdf:ready'
}

/**
 * Full-featured PDF editor workspace (PDF.js + pdf-lib + Tesseract OCR) backed by Cloudflare R2.
 * Hosted in a same-origin iframe so its desktop workspace styles, modals, and shortcuts stay isolated from Tailwind.
 */
export default function PdfWorkspace({ padId, pdf, onChange, onStatus, getAuthToken }: Props) {
  const { resolvedTheme } = useTheme()
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const lastSavedRef = useRef<string | null>(pdf.activePath)
  const lastUpdatedRef = useRef<number>(pdf.updatedAt)

  const [initialSrc] = useState(() => {
    const params = new URLSearchParams({ pad: padId })
    if (resolvedTheme === 'light' || resolvedTheme === 'dark') params.set('theme', resolvedTheme)
    if (pdf.activePath) {
      params.set('activePath', pdf.activePath)
      params.set('activeName', pdf.fileName)
    }
    return `/pdf-workspace.html?${params.toString()}`
  })

  const callbacksRef = useRef({ onChange, onStatus, getAuthToken, resolvedTheme })
  useEffect(() => {
    callbacksRef.current = { onChange, onStatus, getAuthToken, resolvedTheme }
  }, [onChange, onStatus, getAuthToken, resolvedTheme])

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return
      const win = iframeRef.current?.contentWindow
      if (!win || event.source !== win) return
      if (!isChildMessage(event.data)) return

      const msg = event.data
      if (msg.type === 'pdf:get-token') {
        const resolver = callbacksRef.current.getAuthToken
        Promise.resolve(resolver ? resolver() : null)
          .catch(() => null)
          .then((token) => {
            iframeRef.current?.contentWindow?.postMessage(
              { type: 'pdf:token', reqId: msg.reqId, token },
              window.location.origin,
            )
          })
      } else if (msg.type === 'pdf:saved') {
        lastSavedRef.current = msg.file.activePath
        lastUpdatedRef.current = msg.file.updatedAt
        callbacksRef.current.onChange(msg.file)
      } else if (msg.type === 'pdf:status') {
        callbacksRef.current.onStatus?.(msg.status)
      } else if (msg.type === 'pdf:ready') {
        const theme = callbacksRef.current.resolvedTheme
        if (theme === 'light' || theme === 'dark') {
          win.postMessage({ type: 'pad:theme', theme }, window.location.origin)
        }
      }
    }

    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  // Keep the PDF workspace theme in sync with Pad's light/dark toggle.
  useEffect(() => {
    if (resolvedTheme !== 'light' && resolvedTheme !== 'dark') return
    iframeRef.current?.contentWindow?.postMessage(
      { type: 'pad:theme', theme: resolvedTheme },
      window.location.origin,
    )
  }, [resolvedTheme])

  // Notify the PDF workspace when a remote collaborator saves a newer PDF to this pad.
  useEffect(() => {
    if (!pdf.activePath) return
    if (pdf.activePath === lastSavedRef.current && pdf.updatedAt === lastUpdatedRef.current) return
    lastSavedRef.current = pdf.activePath
    lastUpdatedRef.current = pdf.updatedAt
    iframeRef.current?.contentWindow?.postMessage(
      { type: 'pad:open-path', path: pdf.activePath, name: pdf.fileName },
      window.location.origin,
    )
  }, [pdf.activePath, pdf.fileName, pdf.updatedAt])

  return (
    <div data-testid="pdf-root" className="flex flex-1 flex-col bg-background">
      <iframe
        ref={iframeRef}
        src={initialSrc}
        title="PDF Editor"
        className="min-h-[calc(100svh-6.5rem)] w-full flex-1 border-0"
        allow="clipboard-read; clipboard-write; fullscreen"
      />
    </div>
  )
}
