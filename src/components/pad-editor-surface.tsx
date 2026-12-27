import type { Editor } from '@tiptap/react'
import { EditorContent } from '@tiptap/react'
import { FileSpreadsheet, FileText, FileType, Loader2, PenTool, Presentation } from 'lucide-react'
import { lazy, Suspense, useEffect, useState, type RefObject } from 'react'
import { DocFindBar } from '@/components/doc-find-bar'
import { FontPicker } from '@/components/font-picker'
import { MarkdownEditor } from '@/components/markdown-editor'
import type { SaveStatus } from '@/components/pad-editor'
import { Sheet } from '@/components/sheet'
import { Toolbar } from '@/components/toolbar'
import { fontStack, type FontId } from '@/lib/fonts'
import { IMAGE_ACCEPT } from '@/lib/image'
import type { PadDraft, PadKind } from '@/lib/pad-format'
import type { PdfPadData } from '@/lib/pdf-pad'
import type { SheetData } from '@/lib/sheet'
import type { SlidesData } from '@/lib/slides/types'
import type { WhiteboardData } from '@/lib/whiteboard/types'

const Whiteboard = lazy(() => import('@/components/whiteboard/whiteboard'))
const Slides = lazy(() => import('@/components/slides/slides'))
const PdfWorkspace = lazy(() => import('@/components/pdf/pdf-workspace'))

interface Props {
  draft: PadDraft
  editor: Editor
  fileInput: RefObject<HTMLInputElement | null>
  padName?: string
  onFontChange: (font: FontId) => void
  onToggleMode: () => void
  onMarkdownChange: (markdown: string) => void
  onSwitchKind: (kind: PadKind) => void
  onSheetChange: (sheet: SheetData) => void
  onBoardChange: (board: WhiteboardData) => void
  onSlidesChange: (slides: SlidesData) => void
  onPdfChange?: (pdf: PdfPadData) => void
  onPdfStatus?: (status: SaveStatus) => void
  getPdfAuthToken?: () => Promise<string | null>
  onPickImage: () => void
  onFiles: (files: FileList | null) => void
  onImportDocument?: (file: File) => void
}

/** Pure editor UI, shared by the live pad and the browser-test harness. */
export function PadEditorSurface({
  draft,
  editor,
  fileInput,
  padName = 'document',
  onFontChange,
  onToggleMode,
  onMarkdownChange,
  onSwitchKind,
  onSheetChange,
  onBoardChange,
  onSlidesChange,
  onPdfChange,
  onPdfStatus,
  getPdfAuthToken,
  onPickImage,
  onFiles,
  onImportDocument,
}: Props) {
  const [findState, setFindState] = useState<{ open: boolean; replace: boolean }>({ open: false, replace: false })
  const isRichDoc = draft.kind === 'pad' && !draft.markdownMode
  const isFullWidth =
    draft.kind === 'sheet' || draft.kind === 'whiteboard' || draft.kind === 'slides' || draft.kind === 'pdf'

  useEffect(() => {
    if (!isRichDoc) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return
      const key = event.key.toLowerCase()
      if (key === 'f') {
        event.preventDefault()
        setFindState({ open: true, replace: false })
      } else if (key === 'h') {
        event.preventDefault()
        setFindState({ open: true, replace: true })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isRichDoc])

  return (
    <div className={`mx-auto flex w-full flex-1 flex-col ${isFullWidth ? '' : 'max-w-4xl sm:p-4 print:max-w-none print:p-0'}`}>
      <div className={`flex flex-1 flex-col overflow-hidden bg-card ${isFullWidth ? '' : 'border shadow-sm sm:rounded-xl print:border-none print:shadow-none'}`}>
        <input
          ref={fileInput}
          type="file"
          accept={IMAGE_ACCEPT}
          multiple
          hidden
          onChange={(e) => {
            onFiles(e.target.files)
            e.target.value = ''
          }}
        />
        <div className="flex flex-wrap items-center gap-2 border-b bg-card px-2 py-1.5 print:hidden">
          {draft.kind !== 'whiteboard' && draft.kind !== 'slides' && draft.kind !== 'pdf' && (
            <>
              <FontPicker value={draft.font} onChange={onFontChange} />
              <div className="mx-1 h-5 w-px bg-border" />
            </>
          )}
          <div className="flex items-center gap-1" role="group" aria-label="Editor mode">
            <button
              type="button"
              aria-label="Pad mode"
              aria-pressed={draft.kind === 'pad'}
              onClick={() => onSwitchKind('pad')}
              data-active={draft.kind === 'pad'}
              className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium hover:bg-muted/70 data-[active=true]:bg-muted"
            >
              <FileText className="size-3.5" /> Pad
            </button>
            <button
              type="button"
              aria-label="Sheet mode"
              aria-pressed={draft.kind === 'sheet'}
              onClick={() => onSwitchKind('sheet')}
              data-active={draft.kind === 'sheet'}
              className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium hover:bg-muted/70 data-[active=true]:bg-muted"
            >
              <FileSpreadsheet className="size-3.5" /> Sheet
            </button>
            <button
              type="button"
              aria-label="Whiteboard mode"
              aria-pressed={draft.kind === 'whiteboard'}
              onClick={() => onSwitchKind('whiteboard')}
              data-active={draft.kind === 'whiteboard'}
              className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium hover:bg-muted/70 data-[active=true]:bg-muted"
            >
              <PenTool className="size-3.5" /> Whiteboard
            </button>
            <button
              type="button"
              aria-label="Slides mode"
              aria-pressed={draft.kind === 'slides'}
              onClick={() => onSwitchKind('slides')}
              data-active={draft.kind === 'slides'}
              className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium hover:bg-muted/70 data-[active=true]:bg-muted"
            >
              <Presentation className="size-3.5" /> Slides
            </button>
            <button
              type="button"
              aria-label="PDF mode"
              aria-pressed={draft.kind === 'pdf'}
              onClick={() => onSwitchKind('pdf')}
              data-active={draft.kind === 'pdf'}
              className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium hover:bg-muted/70 data-[active=true]:bg-muted"
            >
              <FileType className="size-3.5" /> PDF
            </button>
          </div>
          {draft.kind === 'pad' && (
            <>
              <div className="mx-1 h-5 w-px bg-border" />
              <button
                type="button"
                aria-label="Markdown mode"
                aria-pressed={draft.markdownMode}
                onClick={onToggleMode}
                data-active={draft.markdownMode}
                className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium hover:bg-muted/70 data-[active=true]:bg-muted"
              >
                <FileText className="size-3.5" /> Markdown
              </button>
            </>
          )}
        </div>
        {draft.kind === 'pdf' && draft.pdf ? (
          <Suspense
            fallback={
              <div className="flex flex-1 items-center justify-center p-8 text-muted-foreground">
                <Loader2 className="size-5 animate-spin" />
              </div>
            }
          >
            <PdfWorkspace
              padId={padName}
              pdf={draft.pdf}
              onChange={(pdf) => onPdfChange?.(pdf)}
              onStatus={onPdfStatus}
              getAuthToken={getPdfAuthToken}
            />
          </Suspense>
        ) : draft.kind === 'slides' && draft.slides ? (
          <Suspense
            fallback={
              <div className="flex flex-1 items-center justify-center p-8 text-muted-foreground">
                <Loader2 className="size-5 animate-spin" />
              </div>
            }
          >
            <Slides slides={draft.slides} deckName={padName} onChange={onSlidesChange} />
          </Suspense>
        ) : draft.kind === 'whiteboard' && draft.board ? (
          <Suspense
            fallback={
              <div className="flex flex-1 items-center justify-center p-8 text-muted-foreground">
                <Loader2 className="size-5 animate-spin" />
              </div>
            }
          >
            <Whiteboard board={draft.board} boardName={padName} onChange={onBoardChange} />
          </Suspense>
        ) : draft.kind === 'sheet' && draft.sheet ? (
          <div style={{ fontFamily: fontStack(draft.font) }} className="flex flex-1 flex-col">
            <Sheet sheet={draft.sheet} sheetName={padName} onChange={onSheetChange} />
          </div>
        ) : draft.markdownMode ? (
          <MarkdownEditor value={draft.markdown} onChange={onMarkdownChange} font={draft.font} />
        ) : (
          <>
            <Toolbar
              editor={editor}
              onPickImage={onPickImage}
              findOpen={findState.open}
              onToggleFind={() => setFindState((s) => ({ open: !s.open, replace: false }))}
              onImportDocument={onImportDocument}
              documentName={padName}
              fontFamily={fontStack(draft.font)}
            />
            {findState.open && (
              <DocFindBar
                editor={editor}
                showReplace={findState.replace}
                onClose={() => setFindState({ open: false, replace: false })}
              />
            )}
            <EditorContent
              editor={editor}
              style={{ fontFamily: fontStack(draft.font) }}
              className="pad-prose flex flex-1 cursor-text flex-col"
              onClick={() => editor.commands.focus()}
            />
          </>
        )}
      </div>
    </div>
  )
}
