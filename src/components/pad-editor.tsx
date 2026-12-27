import * as Sentry from '@sentry/react'
import { useEditor, type Editor } from '@tiptap/react'
import { onValue } from 'firebase/database'
import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { PadEditorSurface } from '@/components/pad-editor-surface'
import { importDocumentFile } from '@/lib/doc-io'
import { padExtensions } from '@/lib/editor-extensions'
import { auth } from '@/lib/firebase'
import type { FontId } from '@/lib/fonts'
import { ImageError, imageToDataUrl } from '@/lib/image'
import { markdownToHtml } from '@/lib/markdown'
import {
  draftFromPad,
  toMarkdownMode,
  toPadMode,
  toPdfMode,
  toRichMode,
  toSheetMode,
  toSlidesMode,
  toWhiteboardMode,
  type PadDraft,
  type PadKind,
} from '@/lib/pad-format'
import { isExpired, MAX_CONTENT, padRef, savePad, type Pad } from '@/lib/pads'
import type { PdfPadData } from '@/lib/pdf-pad'
import type { SheetData } from '@/lib/sheet'
import type { SlidesData } from '@/lib/slides/types'
import type { WhiteboardData } from '@/lib/whiteboard/types'

export type SaveStatus = 'saved' | 'saving' | 'error'

interface Props {
  id: string
  initialContent: string
  initialMarkdown?: string
  initialFont?: FontId
  initialMarkdownMode?: boolean
  initialKind?: PadKind
  initialSheet?: SheetData | null
  initialBoard?: WhiteboardData | string | null
  initialSlides?: SlidesData | string | null
  initialPdf?: PdfPadData | string | null
  onStatus: (status: SaveStatus) => void
  onGone: () => void
}

async function insertImages(editor: Editor, files: File[]) {
  for (const file of files) {
    try {
      const src = await imageToDataUrl(file)
      if (editor.getHTML().length + src.length > MAX_CONTENT) {
        Sentry.logger.warn('Image rejected: pad size limit reached')
        toast.error('This pad is full. Remove some content or images first.')
        return
      }
      editor.chain().focus().setImage({ src }).run()
    } catch (e) {
      if (e instanceof ImageError) {
        Sentry.logger.warn('Image rejected', { reason: e.message })
      } else {
        Sentry.logger.error('Unexpected error inserting image')
        Sentry.captureException(e, { tags: { action: 'insert_image' } })
      }
      toast.error(e instanceof ImageError ? e.message : 'Could not add that image.')
    }
  }
}

const imageFiles = (list?: FileList | null) =>
  Array.from(list ?? []).filter((f) => f.type.startsWith('image/'))

const SAVE_DELAY = 1500 // the database rules allow one write per second per pad

/** Rich-text or Markdown editor kept in sync with a Realtime Database pad (last write wins). */
export function PadEditor({
  id,
  initialContent,
  initialMarkdown,
  initialFont,
  initialMarkdownMode,
  initialKind,
  initialSheet,
  initialBoard,
  initialSlides,
  initialPdf,
  onStatus,
  onGone,
}: Props) {
  const [draft, setDraft] = useState<PadDraft>(() =>
    draftFromPad({
      content: initialContent,
      markdown: initialMarkdown,
      font: initialFont,
      markdownMode: initialMarkdownMode,
      kind: initialKind,
      sheet: initialSheet,
      board: initialBoard,
      slides: initialSlides,
      pdf: initialPdf,
    }),
  )
  const draftRef = useRef(draft)
  const dirty = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const fileInput = useRef<HTMLInputElement>(null)
  const editorRef = useRef<Editor | null>(null)

  const commit = useCallback(
    (partial: Partial<PadDraft>) => {
      const next = { ...draftRef.current, ...partial }
      draftRef.current = next
      setDraft(next)
      dirty.current = true
      onStatus('saving')
      clearTimeout(timer.current)
      timer.current = setTimeout(async () => {
        try {
          await savePad(id, draftRef.current)
          dirty.current = false
          onStatus('saved')
        } catch (e) {
          const code = (e as { code?: string })?.code ?? 'unknown'
          Sentry.logger.error('Failed to save pad', {
            padId: id,
            kind: draftRef.current.kind,
            contentLength: draftRef.current.content.length,
            code,
          })
          Sentry.captureException(e, { tags: { action: 'save_pad', kind: draftRef.current.kind } })
          onStatus('error')
        }
      }, SAVE_DELAY)
    },
    [id, onStatus],
  )
  const commitRef = useRef(commit)
  useEffect(() => {
    commitRef.current = commit
  }, [commit])

  const editor = useEditor({
    extensions: padExtensions(),
    content: initialContent,
    editorProps: {
      attributes: { class: 'pad-prose', spellcheck: 'true' },
      handlePaste: (_view, event) => {
        const files = imageFiles(event.clipboardData?.files)
        if (!files.length || !editorRef.current) return false
        void insertImages(editorRef.current, files)
        return true
      },
      handleDrop: (_view, event) => {
        const files = imageFiles(event.dataTransfer?.files)
        if (!files.length || !editorRef.current) return false
        void insertImages(editorRef.current, files)
        return true
      },
    },
    onUpdate: ({ editor: e }) => commitRef.current({ content: e.getHTML(), markdownMode: false }),
  })

  function toggleMode() {
    const next = draftRef.current.markdownMode ? toRichMode(draftRef.current) : toMarkdownMode(draftRef.current)
    commit(next)
    if (!next.markdownMode) editor?.commands.setContent(next.content, { emitUpdate: false })
  }

  function changeFont(font: FontId) {
    commit({ font })
  }

  function changeMarkdown(markdown: string) {
    commit({ markdown, content: markdownToHtml(markdown), markdownMode: true })
  }

  function switchKind(target: PadKind) {
    const current = draftRef.current
    const resolved: PadKind = target === current.kind && target !== 'pad' ? 'pad' : target
    const next =
      resolved === 'sheet'
        ? toSheetMode(current)
        : resolved === 'whiteboard'
          ? toWhiteboardMode(current)
          : resolved === 'slides'
            ? toSlidesMode(current)
            : resolved === 'pdf'
              ? toPdfMode(current)
              : toPadMode(current)
    commit(next)
    if (next.kind === 'pad') editor?.commands.setContent(next.content, { emitUpdate: false })
  }

  function changeSheet(sheet: SheetData) {
    commit({ sheet, kind: 'sheet' })
  }

  function changeBoard(board: WhiteboardData) {
    commit({ board, kind: 'whiteboard' })
  }

  function changeSlides(slides: SlidesData) {
    commit({ slides, kind: 'slides' })
  }

  function changePdf(pdf: PdfPadData) {
    commit({ pdf, kind: 'pdf' })
  }

  const getAuthToken = useCallback(async () => {
    try {
      return (await auth.currentUser?.getIdToken()) ?? null
    } catch {
      return null
    }
  }, [])

  async function importDoc(file: File) {
    if (!editor) return
    try {
      const html = await importDocumentFile(file)
      if (html.length > MAX_CONTENT) {
        toast.error('Imported file exceeds the 1 MB pad limit.')
        return
      }
      editor.commands.setContent(html, { emitUpdate: false })
      commit({ content: editor.getHTML(), markdown: '', markdownMode: false })
      toast.success(`Imported ${file.name}`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not import that file.')
    }
  }

  // Live updates from other people editing the same pad.
  useEffect(() => {
    if (!editor) return
    return onValue(padRef(id), (snap) => {
      const pad = snap.val() as Pad | null
      if (!pad || isExpired(pad)) return onGone()
      if (dirty.current) return
      const next = draftFromPad(pad)
      draftRef.current = next
      setDraft(next)
      if (!next.markdownMode) editor.commands.setContent(next.content, { emitUpdate: false })
    })
  }, [editor, id, onGone])

  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => {
    editorRef.current = editor
  }, [editor])

  if (!editor) return null

  return (
    <PadEditorSurface
      draft={draft}
      editor={editor}
      fileInput={fileInput}
      padName={id}
      onFontChange={changeFont}
      onToggleMode={toggleMode}
      onMarkdownChange={changeMarkdown}
      onSwitchKind={switchKind}
      onSheetChange={changeSheet}
      onBoardChange={changeBoard}
      onSlidesChange={changeSlides}
      onPdfChange={changePdf}
      onPdfStatus={onStatus}
      getPdfAuthToken={getAuthToken}
      onPickImage={() => fileInput.current?.click()}
      onFiles={(files) => void insertImages(editor, imageFiles(files))}
      onImportDocument={(file) => void importDoc(file)}
    />
  )
}
