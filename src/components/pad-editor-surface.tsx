import type { Editor } from '@tiptap/react'
import { EditorContent } from '@tiptap/react'
import { FileSpreadsheet, FileText } from 'lucide-react'
import { useEffect, useState, type RefObject } from 'react'
import { DocFindBar } from '@/components/doc-find-bar'
import { FontPicker } from '@/components/font-picker'
import { MarkdownEditor } from '@/components/markdown-editor'
import { Sheet } from '@/components/sheet'
import { Toolbar } from '@/components/toolbar'
import { fontStack, type FontId } from '@/lib/fonts'
import { IMAGE_ACCEPT } from '@/lib/image'
import type { PadDraft } from '@/lib/pad-format'
import type { SheetData } from '@/lib/sheet'

interface Props {
  draft: PadDraft
  editor: Editor
  fileInput: RefObject<HTMLInputElement | null>
  padName?: string
  onFontChange: (font: FontId) => void
  onToggleMode: () => void
  onMarkdownChange: (markdown: string) => void
  onToggleKind: () => void
  onSheetChange: (sheet: SheetData) => void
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
  onToggleKind,
  onSheetChange,
  onPickImage,
  onFiles,
  onImportDocument,
}: Props) {
  const [findState, setFindState] = useState<{ open: boolean; replace: boolean }>({ open: false, replace: false })
  const isRichDoc = draft.kind === 'pad' && !draft.markdownMode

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
    <div className={`mx-auto flex w-full flex-1 flex-col ${draft.kind === 'sheet' ? '' : 'max-w-4xl sm:p-4 print:max-w-none print:p-0'}`}>
      <div className={`flex flex-1 flex-col overflow-hidden bg-card ${draft.kind === 'sheet' ? '' : 'border shadow-sm sm:rounded-xl print:border-none print:shadow-none'}`}>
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
          <FontPicker value={draft.font} onChange={onFontChange} />
          <div className="mx-1 h-5 w-px bg-border" />
          <button
            type="button"
            aria-label="Sheet mode"
            aria-pressed={draft.kind === 'sheet'}
            onClick={onToggleKind}
            data-active={draft.kind === 'sheet'}
            className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium data-[active=true]:bg-muted"
          >
            <FileSpreadsheet className="size-3.5" /> Sheet
          </button>
          {draft.kind === 'pad' && (
            <button
              type="button"
              aria-label="Markdown mode"
              aria-pressed={draft.markdownMode}
              onClick={onToggleMode}
              data-active={draft.markdownMode}
              className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium data-[active=true]:bg-muted"
            >
              <FileText className="size-3.5" /> Markdown
            </button>
          )}
        </div>
        {draft.kind === 'sheet' && draft.sheet ? (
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
