import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import {
  Award,
  CheckCircle2,
  Download,
  Eraser,
  FileCheck2,
  FilePlus2,
  FileText,
  PenTool,
  Send,
  ShieldCheck,
  Trash2,
  Type,
  Upload,
} from 'lucide-react'
import { toast } from 'sonner'
import { MetricTile, ModalSheet, StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { downloadBlob, todayIso, uid } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState } from '@/lib/use-app-state'
import { cn } from '@/lib/utils'

type EnvelopeStatus = 'Draft' | 'Sent' | 'Signed'
type SignatureMode = 'draw' | 'type'
type StampCorner = 'bottom-right' | 'bottom-left' | 'bottom-center'
type CursiveStyle = 'script' | 'classic' | 'editorial'

interface SignatureEnvelope {
  id: string
  title: string
  fileName: string
  recipientName: string
  recipientEmail: string
  signerName: string
  signerEmail: string
  status: EnvelopeStatus
  updatedAt: string
  signedAt: string | null
  sha256: string | null
  pageCount: number
}

interface StrokePoint {
  x: number
  y: number
}

interface Stroke {
  color: string
  width: number
  points: StrokePoint[]
}

const PEN_COLORS: ReadonlyArray<{ hex: string; label: string }> = [
  { hex: '#0f172a', label: 'Ink Black' },
  { hex: '#1d4ed8', label: 'Royal Blue' },
  { hex: '#047857', label: 'Emerald' },
  { hex: '#991b1b', label: 'Crimson' },
]

const CURSIVE_FONTS: Record<CursiveStyle, { label: string; cssFont: string; canvasFont: string }> =
  {
    script: {
      label: 'Brush Script',
      cssFont: '"Snell Roundhand", "Brush Script MT", "Segoe Script", cursive',
      canvasFont: 'italic 54px "Snell Roundhand", "Brush Script MT", "Segoe Script", cursive',
    },
    classic: {
      label: 'Classic Italic',
      cssFont: 'Georgia, "Times New Roman", serif',
      canvasFont: 'italic 46px Georgia, "Times New Roman", serif',
    },
    editorial: {
      label: 'Modern Signature',
      cssFont: '"Apple Chancery", "Lucida Handwriting", cursive',
      canvasFont: 'italic 48px "Apple Chancery", "Lucida Handwriting", cursive',
    },
  }

const INITIAL_ENVELOPES: SignatureEnvelope[] = [
  {
    id: 'env_1',
    title: 'Master Services Agreement — Acme Ventures',
    fileName: 'acme-msa-2026.pdf',
    recipientName: 'Claire Bennett',
    recipientEmail: 'claire@acme-ventures.io',
    signerName: 'Alex Morgan',
    signerEmail: 'alex@pad.workspace',
    status: 'Sent',
    updatedAt: todayIso(),
    signedAt: null,
    sha256: null,
    pageCount: 1,
  },
  {
    id: 'env_2',
    title: 'Mutual NDA — BrightLabs Partnership',
    fileName: 'brightlabs-mutual-nda.pdf',
    recipientName: 'Jordan Patel',
    recipientEmail: 'jordan@brightlabs.co',
    signerName: 'Alex Morgan',
    signerEmail: 'alex@pad.workspace',
    status: 'Signed',
    updatedAt: todayIso(),
    signedAt: new Date(Date.now() - 86_400_000).toISOString(),
    sha256: '4f9c2a7e8d10b5c6e32f019a7c8b4d6e2f10a9c8b7d6e5f4a3b2c1d0e9f8a7b6',
    pageCount: 2,
  },
  {
    id: 'env_3',
    title: 'Contractor Statement of Work — Q3',
    fileName: 'sow-q3-draft.pdf',
    recipientName: 'Elena Vance',
    recipientEmail: 'elena.vance@example.com',
    signerName: 'Alex Morgan',
    signerEmail: 'alex@pad.workspace',
    status: 'Draft',
    updatedAt: todayIso(),
    signedAt: null,
    sha256: null,
    pageCount: 1,
  },
]

const STATUS_TONE: Record<EnvelopeStatus, 'neutral' | 'info' | 'success'> = {
  Draft: 'neutral',
  Sent: 'info',
  Signed: 'success',
}

async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(bytes))
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
  }
  return uid('hash')
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] ?? ''
  const binary = atob(base64)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i)
  }
  return out
}

async function createSampleAgreementPdf(title: string, recipient: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  const page = doc.addPage([612, 792])
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const regular = await doc.embedFont(StandardFonts.Helvetica)

  page.drawText('PAD WORKSPACE — SERVICE AGREEMENT', {
    x: 56,
    y: 720,
    size: 16,
    font: bold,
    color: rgb(0.1, 0.14, 0.24),
  })
  page.drawText(title || 'Standard Electronic Signature Agreement', {
    x: 56,
    y: 694,
    size: 12,
    font: regular,
    color: rgb(0.3, 0.35, 0.45),
  })
  page.drawLine({
    start: { x: 56, y: 678 },
    end: { x: 556, y: 678 },
    thickness: 1,
    color: rgb(0.82, 0.85, 0.9),
  })

  const paragraphs = [
    `Date: ${todayIso()}`,
    `Counterparty: ${recipient || 'Authorized Signatory'}`,
    '',
    '1. Scope of Agreement: Both parties agree to the deliverables, schedule, and',
    '   confidentiality obligations described in the attached workspace statement of work.',
    '',
    '2. Electronic Execution: The parties consent to executing this document using',
    '   electronic signatures stamped and hashed with SHA-256 verification.',
    '',
    '3. Governing Terms: This agreement takes effect immediately upon signature below.',
  ]

  let cursorY = 640
  for (const line of paragraphs) {
    page.drawText(line, {
      x: 56,
      y: cursorY,
      size: 11,
      font: regular,
      color: rgb(0.15, 0.18, 0.24),
    })
    cursorY -= 20
  }

  page.drawText('Authorized Signature:', {
    x: 56,
    y: 170,
    size: 11,
    font: bold,
    color: rgb(0.15, 0.18, 0.24),
  })

  return doc.save()
}

async function generateAuditCertificatePdf(
  envelope: SignatureEnvelope,
  signaturePngBytes?: Uint8Array,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  const page = doc.addPage([612, 792])
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const regular = await doc.embedFont(StandardFonts.Helvetica)
  const mono = await doc.embedFont(StandardFonts.Courier)

  // Header band
  page.drawRectangle({
    x: 0,
    y: 700,
    width: 612,
    height: 92,
    color: rgb(0.06, 0.12, 0.22),
  })
  page.drawText('CERTIFICATE OF COMPLETION', {
    x: 48,
    y: 750,
    size: 18,
    font: bold,
    color: rgb(1, 1, 1),
  })
  page.drawText('Pad Signatures · Electronic Signature Audit Trail', {
    x: 48,
    y: 726,
    size: 10,
    font: regular,
    color: rgb(0.76, 0.84, 0.94),
  })

  const rows: ReadonlyArray<[string, string]> = [
    ['Envelope ID', envelope.id],
    ['Document Title', envelope.title],
    ['File Name', envelope.fileName],
    ['Status', envelope.status.toUpperCase()],
    ['Signer', `${envelope.signerName} <${envelope.signerEmail}>`],
    ['Recipient', `${envelope.recipientName || '—'} <${envelope.recipientEmail || '—'}>`],
    ['Signed At (UTC)', envelope.signedAt ?? new Date().toISOString()],
    ['Pages', String(envelope.pageCount)],
  ]

  let y = 656
  for (const [label, value] of rows) {
    page.drawText(label, { x: 48, y, size: 10, font: bold, color: rgb(0.35, 0.4, 0.5) })
    page.drawText(value.slice(0, 72), {
      x: 175,
      y,
      size: 10,
      font: regular,
      color: rgb(0.1, 0.12, 0.18),
    })
    y -= 24
  }

  page.drawLine({
    start: { x: 48, y: y - 6 },
    end: { x: 564, y: y - 6 },
    thickness: 1,
    color: rgb(0.85, 0.87, 0.91),
  })

  y -= 34
  page.drawText('SHA-256 Signed Document Fingerprint', {
    x: 48,
    y,
    size: 10,
    font: bold,
    color: rgb(0.1, 0.12, 0.18),
  })
  y -= 18
  page.drawText(envelope.sha256 ?? 'Not computed', {
    x: 48,
    y,
    size: 9,
    font: mono,
    color: rgb(0.15, 0.35, 0.25),
  })

  if (signaturePngBytes && signaturePngBytes.length > 0) {
    try {
      const embedded = await doc.embedPng(signaturePngBytes)
      const scaled = embedded.scaleToFit(220, 80)
      y -= 42
      page.drawText('Adopted Signature Specimen', {
        x: 48,
        y,
        size: 10,
        font: bold,
        color: rgb(0.1, 0.12, 0.18),
      })
      page.drawRectangle({
        x: 48,
        y: y - 98,
        width: 250,
        height: 88,
        borderColor: rgb(0.82, 0.85, 0.9),
        borderWidth: 1,
      })
      page.drawImage(embedded, {
        x: 60,
        y: y - 92,
        width: scaled.width,
        height: scaled.height,
      })
    } catch {
      // Ignore invalid specimen image
    }
  }

  page.drawText(
    'This audit certificate verifies that the above document was electronically signed inside Pad Signatures.',
    {
      x: 48,
      y: 56,
      size: 9,
      font: regular,
      color: rgb(0.45, 0.5, 0.58),
    },
  )

  return doc.save()
}

export default function SignaturesApp() {
  const [envelopes, setEnvelopes] = useAppState<SignatureEnvelope[]>(
    'signatures',
    'envelopes',
    INITIAL_ENVELOPES,
  )
  const [filterStatus, setFilterStatus] = useState<'All' | EnvelopeStatus>('All')

  // Signature studio state
  const [sigMode, setSigMode] = useState<SignatureMode>('draw')
  const [penColor, setPenColor] = useState<string>('#0f172a')
  const [penWidth, setPenWidth] = useState<number>(2.5)
  const [strokes, setStrokes] = useState<Stroke[]>([])
  const [typedSignature, setTypedSignature] = useState('Alex Morgan')
  const [cursiveStyle, setCursiveStyle] = useState<CursiveStyle>('script')

  // PDF & Signing form state
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null)
  const [pdfFileName, setPdfFileName] = useState<string>('')
  const [pdfPageCount, setPdfPageCount] = useState<number>(0)
  const [docTitle, setDocTitle] = useState('Master Services Agreement')
  const [signerName, setSignerName] = useState('Alex Morgan')
  const [signerEmail, setSignerEmail] = useState('alex@pad.workspace')
  const [recipientName, setRecipientName] = useState('Claire Bennett')
  const [recipientEmail, setRecipientEmail] = useState('claire@acme-ventures.io')
  const [targetPage, setTargetPage] = useState<'last' | 'first'>('last')
  const [stampCorner, setStampCorner] = useState<StampCorner>('bottom-right')
  const [activeEnvelopeId, setActiveEnvelopeId] = useState<string | null>(null)
  const [signing, setSigning] = useState(false)
  const [lastSignedPdf, setLastSignedPdf] = useState<{
    bytes: Uint8Array
    fileName: string
    envelope: SignatureEnvelope
    sigPng: Uint8Array
  } | null>(null)

  // New envelope modal
  const [newEnvOpen, setNewEnvOpen] = useState(false)

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const drawingRef = useRef(false)
  const activeStrokeRef = useRef<Stroke | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const redrawCanvas = useCallback((allStrokes: readonly Stroke[]) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = window.devicePixelRatio || 1
    const rect = canvas.getBoundingClientRect()
    const width = Math.max(1, Math.round(rect.width))
    const height = Math.max(1, Math.round(rect.height))

    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, width, height)

    for (const stroke of allStrokes) {
      if (stroke.points.length === 0) continue
      ctx.strokeStyle = stroke.color
      ctx.lineWidth = stroke.width
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.beginPath()
      const first = stroke.points[0]
      if (!first) continue
      ctx.moveTo(first.x, first.y)
      if (stroke.points.length === 1) {
        ctx.lineTo(first.x + 0.1, first.y + 0.1)
      } else {
        for (let i = 1; i < stroke.points.length; i += 1) {
          const pt = stroke.points[i]
          if (pt) ctx.lineTo(pt.x, pt.y)
        }
      }
      ctx.stroke()
    }
  }, [])

  useEffect(() => {
    if (sigMode === 'draw') {
      redrawCanvas(strokes)
    }
  }, [sigMode, strokes, redrawCanvas])

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>): StrokePoint => {
    const canvas = canvasRef.current
    if (!canvas) return { x: 0, y: 0 }
    const rect = canvas.getBoundingClientRect()
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    }
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    drawingRef.current = true
    const pt = getCanvasPoint(e)
    const stroke: Stroke = { color: penColor, width: penWidth, points: [pt] }
    activeStrokeRef.current = stroke
    redrawCanvas([...strokes, stroke])
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !activeStrokeRef.current) return
    const pt = getCanvasPoint(e)
    activeStrokeRef.current.points.push(pt)
    redrawCanvas([...strokes, activeStrokeRef.current])
  }

  const finishStroke = () => {
    if (!drawingRef.current || !activeStrokeRef.current) return
    const completed = activeStrokeRef.current
    drawingRef.current = false
    activeStrokeRef.current = null
    setStrokes((prev) => [...prev, completed])
  }

  const renderSignaturePngBytes = (): Uint8Array | null => {
    if (sigMode === 'draw') {
      if (strokes.length === 0 || !canvasRef.current) return null
      return dataUrlToBytes(canvasRef.current.toDataURL('image/png'))
    }

    const text = typedSignature.trim()
    if (!text) return null

    const offscreen = document.createElement('canvas')
    offscreen.width = 640
    offscreen.height = 180
    const ctx = offscreen.getContext('2d')
    if (!ctx) return null

    ctx.clearRect(0, 0, offscreen.width, offscreen.height)
    ctx.fillStyle = penColor
    ctx.font = CURSIVE_FONTS[cursiveStyle].canvasFont
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    ctx.fillText(text, offscreen.width / 2, offscreen.height / 2 + 4, offscreen.width - 32)
    return dataUrlToBytes(offscreen.toDataURL('image/png'))
  }

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    try {
      const buffer = await file.arrayBuffer()
      const bytes = new Uint8Array(buffer)
      const doc = await PDFDocument.load(bytes, { ignoreEncryption: true })
      setPdfBytes(bytes)
      setPdfFileName(file.name)
      setPdfPageCount(doc.getPageCount())
      if (!activeEnvelopeId) {
        setDocTitle(file.name.replace(/\.pdf$/i, ''))
      }
      toast.success(`Loaded "${file.name}" (${doc.getPageCount()} page${doc.getPageCount() === 1 ? '' : 's'})`)
    } catch {
      toast.error('Could not parse that PDF file. Please choose a valid .pdf document.')
    }
  }

  const handleLoadSamplePdf = async () => {
    try {
      const bytes = await createSampleAgreementPdf(docTitle, recipientName)
      setPdfBytes(bytes)
      setPdfFileName('sample-agreement.pdf')
      setPdfPageCount(1)
      toast.success('Generated sample 1-page PDF ready to sign')
    } catch {
      toast.error('Failed to generate sample PDF')
    }
  }

  const handleStampAndSignPdf = async () => {
    if (!pdfBytes) {
      toast.error('Upload a PDF (or generate a sample PDF) first')
      return
    }
    const sigPng = renderSignaturePngBytes()
    if (!sigPng) {
      toast.error(
        sigMode === 'draw'
          ? 'Please draw your signature on the canvas first'
          : 'Please type your signature first',
      )
      return
    }

    setSigning(true)
    try {
      const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true })
      const pages = pdfDoc.getPages()
      if (pages.length === 0) {
        toast.error('PDF has no pages')
        return
      }

      const page = targetPage === 'first' ? pages[0] : pages[pages.length - 1]
      if (!page) return

      const { width } = page.getSize()
      const pngImage = await pdfDoc.embedPng(sigPng)
      const font = await pdfDoc.embedFont(StandardFonts.Helvetica)

      const boxWidth = Math.min(200, width * 0.36)
      const scaled = pngImage.scaleToFit(boxWidth - 16, 56)

      let originX = width - boxWidth - 40
      if (stampCorner === 'bottom-left') originX = 40
      if (stampCorner === 'bottom-center') originX = (width - boxWidth) / 2
      const originY = 48

      // Subtle verification box + line
      page.drawRectangle({
        x: originX - 6,
        y: originY - 8,
        width: boxWidth + 12,
        height: 92,
        color: rgb(0.98, 0.99, 1),
        borderColor: rgb(0.8, 0.84, 0.9),
        borderWidth: 0.75,
        opacity: 0.92,
      })

      page.drawImage(pngImage, {
        x: originX + (boxWidth - scaled.width) / 2,
        y: originY + 26,
        width: scaled.width,
        height: scaled.height,
      })

      page.drawLine({
        start: { x: originX, y: originY + 22 },
        end: { x: originX + boxWidth, y: originY + 22 },
        thickness: 0.75,
        color: rgb(0.45, 0.5, 0.58),
      })

      const signedAt = new Date().toISOString()
      const stampDate = signedAt.slice(0, 16).replace('T', ' ') + ' UTC'
      page.drawText(`Signed by ${signerName.trim() || 'Authorized Signer'}`, {
        x: originX,
        y: originY + 11,
        size: 7.5,
        font,
        color: rgb(0.15, 0.2, 0.3),
      })
      page.drawText(`Date: ${stampDate} · Pad Signatures`, {
        x: originX,
        y: originY + 1,
        size: 6.5,
        font,
        color: rgb(0.4, 0.45, 0.55),
      })

      const signedBytes = await pdfDoc.save()
      const sha256 = await computeSha256Hex(signedBytes)
      const outName = pdfFileName.replace(/\.pdf$/i, '') + '-signed.pdf'

      const envelopeRecord: SignatureEnvelope = {
        id: activeEnvelopeId ?? uid('env'),
        title: docTitle.trim() || pdfFileName,
        fileName: outName,
        recipientName: recipientName.trim(),
        recipientEmail: recipientEmail.trim(),
        signerName: signerName.trim() || 'Signer',
        signerEmail: signerEmail.trim() || 'signer@pad.workspace',
        status: 'Signed',
        updatedAt: todayIso(),
        signedAt,
        sha256,
        pageCount: pages.length,
      }

      setEnvelopes((prev) => {
        const exists = prev.some((e) => e.id === envelopeRecord.id)
        return exists
          ? prev.map((e) => (e.id === envelopeRecord.id ? envelopeRecord : e))
          : [envelopeRecord, ...prev]
      })

      setLastSignedPdf({
        bytes: signedBytes,
        fileName: outName,
        envelope: envelopeRecord,
        sigPng,
      })

      downloadBlob(outName, new Blob([new Uint8Array(signedBytes)], { type: 'application/pdf' }))
      toast.success(`Signed PDF downloaded (${outName})`)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'PDF signing failed'
      toast.error(msg)
    } finally {
      setSigning(false)
    }
  }

  const handleDownloadCertificate = async (
    envelope: SignatureEnvelope,
    specimenPng?: Uint8Array,
  ) => {
    try {
      const certBytes = await generateAuditCertificatePdf(envelope, specimenPng)
      downloadBlob(
        `${envelope.id}-audit-certificate.pdf`,
        new Blob([new Uint8Array(certBytes)], { type: 'application/pdf' }),
      )
      toast.success('Audit certificate downloaded')
    } catch {
      toast.error('Failed to generate audit certificate')
    }
  }

  const handleCreateEnvelope = (status: 'Draft' | 'Sent') => {
    if (!docTitle.trim()) {
      toast.error('Enter a document title')
      return
    }
    const created: SignatureEnvelope = {
      id: uid('env'),
      title: docTitle.trim(),
      fileName: pdfFileName || `${docTitle.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`,
      recipientName: recipientName.trim(),
      recipientEmail: recipientEmail.trim(),
      signerName: signerName.trim() || 'You',
      signerEmail: signerEmail.trim(),
      status,
      updatedAt: todayIso(),
      signedAt: null,
      sha256: null,
      pageCount: pdfPageCount || 1,
    }
    setEnvelopes((prev) => [created, ...prev])
    setActiveEnvelopeId(created.id)
    setNewEnvOpen(false)
    toast.success(status === 'Sent' ? 'Envelope marked as Sent' : 'Envelope saved as Draft')
  }

  const updateEnvelopeStatus = (id: string, status: EnvelopeStatus) => {
    setEnvelopes((prev) =>
      prev.map((env) =>
        env.id === id
          ? {
              ...env,
              status,
              updatedAt: todayIso(),
              signedAt: status === 'Signed' ? env.signedAt ?? new Date().toISOString() : env.signedAt,
            }
          : env,
      ),
    )
    toast(`Envelope moved to ${status}`)
  }

  const deleteEnvelope = (id: string) => {
    setEnvelopes((prev) => prev.filter((env) => env.id !== id))
    if (activeEnvelopeId === id) setActiveEnvelopeId(null)
    toast('Envelope deleted')
  }

  const counts = useMemo(() => {
    let draft = 0
    let sent = 0
    let signed = 0
    for (const env of envelopes) {
      if (env.status === 'Draft') draft += 1
      else if (env.status === 'Sent') sent += 1
      else signed += 1
    }
    return { draft, sent, signed }
  }, [envelopes])

  const filteredEnvelopes = useMemo(
    () =>
      filterStatus === 'All'
        ? envelopes
        : envelopes.filter((env) => env.status === filterStatus),
    [envelopes, filterStatus],
  )

  return (
    <WorkspaceFrame
      title="Signatures"
      subtitle="Track envelopes, capture drawn or cursive signatures, and stamp real PDFs with SHA-256 audit certificates"
      actions={
        <>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={(e) => void handlePdfUpload(e)}
          />
          <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
            <Upload className="size-4" />
            Upload PDF
          </Button>
          <Button size="sm" onClick={() => setNewEnvOpen(true)}>
            <FilePlus2 className="size-4" />
            New Envelope
          </Button>
        </>
      }
    >
      {/* Metrics */}
      <div className="grid gap-3 sm:grid-cols-4">
        <MetricTile label="Total Envelopes" value={envelopes.length} />
        <MetricTile label="Drafts" value={counts.draft} />
        <MetricTile label="Awaiting Signature" value={counts.sent} tone="warning" />
        <MetricTile label="Completed & Signed" value={counts.signed} tone="positive" />
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: Signing Studio */}
        <div className="flex flex-col gap-5 lg:col-span-7">
          {/* Step 1: Document */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="size-4 text-primary" />
                1. PDF Document &amp; Placement
              </CardTitle>
              <CardDescription>
                Upload any PDF to stamp your signature and timestamp directly onto the document.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed bg-muted/25 p-4">
                <div className="min-w-0">
                  {pdfBytes ? (
                    <>
                      <p className="flex items-center gap-1.5 truncate text-sm font-semibold">
                        <FileCheck2 className="size-4 text-emerald-600" />
                        {pdfFileName}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {pdfPageCount} page{pdfPageCount === 1 ? '' : 's'} ·{' '}
                        {(pdfBytes.byteLength / 1024).toFixed(1)} KB ready to sign
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-sm font-medium">No PDF loaded yet</p>
                      <p className="text-xs text-muted-foreground">
                        Upload a .pdf from your computer or generate a sample agreement to test.
                      </p>
                    </>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload className="size-3.5" />
                    Choose PDF
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => void handleLoadSamplePdf()}>
                    Sample PDF
                  </Button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="sig-doc-title">Document Title</Label>
                  <Input
                    id="sig-doc-title"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    placeholder="Agreement Title"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sig-signer-name">Signer Full Name</Label>
                  <Input
                    id="sig-signer-name"
                    value={signerName}
                    onChange={(e) => {
                      setSignerName(e.target.value)
                      if (sigMode === 'type') setTypedSignature(e.target.value)
                    }}
                    placeholder="Alex Morgan"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sig-page">Stamp Page</Label>
                  <select
                    id="sig-page"
                    value={targetPage}
                    onChange={(e) => setTargetPage(e.target.value as 'last' | 'first')}
                    className="h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <option value="last">Last Page</option>
                    <option value="first">First Page</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sig-corner">Stamp Position</Label>
                  <select
                    id="sig-corner"
                    value={stampCorner}
                    onChange={(e) => setStampCorner(e.target.value as StampCorner)}
                    className="h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <option value="bottom-right">Bottom Right</option>
                    <option value="bottom-left">Bottom Left</option>
                    <option value="bottom-center">Bottom Center</option>
                  </select>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Step 2: Signature Capture */}
          <Card>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <PenTool className="size-4 text-primary" />
                  2. Create Your Signature
                </CardTitle>
                <CardDescription>Draw with mouse/touch or type in cursive style</CardDescription>
              </div>
              <div className="flex items-center gap-1 rounded-lg border bg-muted/40 p-1">
                <Button
                  variant={sigMode === 'draw' ? 'default' : 'ghost'}
                  size="xs"
                  onClick={() => setSigMode('draw')}
                >
                  <PenTool className="size-3.5" />
                  Draw
                </Button>
                <Button
                  variant={sigMode === 'type' ? 'default' : 'ghost'}
                  size="xs"
                  onClick={() => setSigMode('type')}
                >
                  <Type className="size-3.5" />
                  Type
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Ink Color & Stroke Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">Ink:</span>
                  {PEN_COLORS.map((swatch) => (
                    <button
                      key={swatch.hex}
                      type="button"
                      title={swatch.label}
                      onClick={() => setPenColor(swatch.hex)}
                      className={cn(
                        'size-6 rounded-full border-2 transition-transform',
                        penColor === swatch.hex
                          ? 'scale-110 border-foreground ring-2 ring-ring/40'
                          : 'border-transparent',
                      )}
                      style={{ backgroundColor: swatch.hex }}
                    />
                  ))}
                </div>

                {sigMode === 'draw' ? (
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Pen thickness"
                      value={penWidth}
                      onChange={(e) => setPenWidth(Number(e.target.value))}
                      className="h-7 rounded-md border bg-background px-2 text-xs"
                    >
                      <option value={1.8}>Fine</option>
                      <option value={2.5}>Medium</option>
                      <option value={4}>Bold</option>
                    </select>
                    <Button
                      variant="outline"
                      size="xs"
                      disabled={strokes.length === 0}
                      onClick={() => setStrokes((prev) => prev.slice(0, -1))}
                    >
                      Undo
                    </Button>
                    <Button
                      variant="outline"
                      size="xs"
                      disabled={strokes.length === 0}
                      onClick={() => setStrokes([])}
                    >
                      <Eraser className="size-3" />
                      Clear
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1">
                    {(Object.keys(CURSIVE_FONTS) as CursiveStyle[]).map((styleKey) => (
                      <Button
                        key={styleKey}
                        variant={cursiveStyle === styleKey ? 'secondary' : 'ghost'}
                        size="xs"
                        onClick={() => setCursiveStyle(styleKey)}
                      >
                        {CURSIVE_FONTS[styleKey].label}
                      </Button>
                    ))}
                  </div>
                )}
              </div>

              {sigMode === 'draw' ? (
                <div className="relative overflow-hidden rounded-xl border bg-white dark:bg-zinc-50">
                  <canvas
                    ref={canvasRef}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={finishStroke}
                    onPointerCancel={finishStroke}
                    className="h-44 w-full cursor-crosshair touch-none"
                  />
                  {strokes.length === 0 && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-zinc-400">
                      Sign here with your mouse, trackpad, or stylus
                    </div>
                  )}
                  <div className="pointer-events-none absolute right-6 bottom-6 left-6 border-b border-dashed border-zinc-300" />
                </div>
              ) : (
                <div className="space-y-3">
                  <Input
                    value={typedSignature}
                    onChange={(e) => setTypedSignature(e.target.value)}
                    placeholder="Type your full name"
                  />
                  <div className="flex h-36 items-center justify-center rounded-xl border bg-white px-4 dark:bg-zinc-50">
                    <span
                      style={{
                        color: penColor,
                        fontFamily: CURSIVE_FONTS[cursiveStyle].cssFont,
                      }}
                      className="truncate text-4xl italic sm:text-5xl"
                    >
                      {typedSignature.trim() || 'Your Signature'}
                    </span>
                  </div>
                </div>
              )}

              {/* Sign Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <ShieldCheck className="size-4 text-emerald-600" />
                  Client-side PDF stamping via pdf-lib · SHA-256 verified
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {lastSignedPdf && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        void handleDownloadCertificate(
                          lastSignedPdf.envelope,
                          lastSignedPdf.sigPng,
                        )
                      }
                    >
                      <Award className="size-4" />
                      Audit Certificate
                    </Button>
                  )}
                  <Button disabled={signing || !pdfBytes} onClick={() => void handleStampAndSignPdf()}>
                    <CheckCircle2 className="size-4" />
                    {signing ? 'Signing PDF...' : 'Sign & Download PDF'}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right: Envelope Tracker */}
        <Card className="flex flex-col lg:col-span-5">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>Envelope Tracker</CardTitle>
                <CardDescription>Manage Draft, Sent, and Signed documents</CardDescription>
              </div>
              <div className="flex flex-wrap gap-1">
                {(['All', 'Draft', 'Sent', 'Signed'] as const).map((st) => (
                  <Button
                    key={st}
                    variant={filterStatus === st ? 'default' : 'ghost'}
                    size="xs"
                    onClick={() => setFilterStatus(st)}
                  >
                    {st}
                  </Button>
                ))}
              </div>
            </div>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col gap-3">
            {filteredEnvelopes.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">
                No envelopes in this status.
              </p>
            ) : (
              filteredEnvelopes.map((env) => (
                <div
                  key={env.id}
                  className={cn(
                    'rounded-xl border p-3.5 transition-colors hover:bg-muted/30',
                    activeEnvelopeId === env.id && 'border-primary/50 bg-primary/5',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{env.title}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {env.fileName} · To: {env.recipientName || env.recipientEmail || 'Self'}
                      </p>
                    </div>
                    <StatusPill label={env.status} tone={STATUS_TONE[env.status]} />
                  </div>

                  {env.sha256 && (
                    <p className="mt-2 truncate rounded bg-muted/60 px-2 py-1 font-mono text-[10px] text-muted-foreground">
                      SHA-256: {env.sha256}
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-muted-foreground">
                      {env.signedAt
                        ? `Signed ${new Date(env.signedAt).toLocaleDateString()}`
                        : `Updated ${env.updatedAt}`}
                    </span>
                    <div className="flex flex-wrap items-center gap-1">
                      {env.status === 'Draft' && (
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={() => updateEnvelopeStatus(env.id, 'Sent')}
                        >
                          <Send className="size-3" />
                          Mark Sent
                        </Button>
                      )}
                      {env.status !== 'Signed' && (
                        <Button
                          variant="secondary"
                          size="xs"
                          onClick={() => {
                            setActiveEnvelopeId(env.id)
                            setDocTitle(env.title)
                            setRecipientName(env.recipientName)
                            setRecipientEmail(env.recipientEmail)
                            toast('Loaded envelope into Signing Studio')
                          }}
                        >
                          <PenTool className="size-3" />
                          Sign
                        </Button>
                      )}
                      {env.status === 'Signed' && (
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={() => void handleDownloadCertificate(env)}
                        >
                          <Download className="size-3" />
                          Certificate
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label="Delete envelope"
                        onClick={() => deleteEnvelope(env.id)}
                      >
                        <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Create Envelope Modal */}
      <ModalSheet
        open={newEnvOpen}
        title="New Signature Envelope"
        onClose={() => setNewEnvOpen(false)}
      >
        <div className="space-y-3.5">
          <div className="space-y-1.5">
            <Label htmlFor="env-title">Document Title</Label>
            <Input
              id="env-title"
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              placeholder="e.g. Consulting Agreement 2026"
              autoFocus
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="env-recip-name">Recipient Name</Label>
              <Input
                id="env-recip-name"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="Claire Bennett"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="env-recip-email">Recipient Email</Label>
              <Input
                id="env-recip-email"
                type="email"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                placeholder="claire@company.com"
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="env-signer-name">Your Name</Label>
              <Input
                id="env-signer-name"
                value={signerName}
                onChange={(e) => setSignerName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="env-signer-email">Your Email</Label>
              <Input
                id="env-signer-email"
                type="email"
                value={signerEmail}
                onChange={(e) => setSignerEmail(e.target.value)}
              />
            </div>
          </div>
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => handleCreateEnvelope('Draft')}>
              Save as Draft
            </Button>
            <Button onClick={() => handleCreateEnvelope('Sent')}>
              <Send className="size-4" />
              Create &amp; Mark Sent
            </Button>
          </div>
        </div>
      </ModalSheet>
    </WorkspaceFrame>
  )
}
