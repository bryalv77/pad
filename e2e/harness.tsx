import { useEditor } from '@tiptap/react'
import { createRoot } from 'react-dom/client'
import { useRef, useState } from 'react'
import { PadEditorSurface } from '@/components/pad-editor-surface'
import { importDocumentFile } from '@/lib/doc-io'
import { padExtensions } from '@/lib/editor-extensions'
import type { FontId } from '@/lib/fonts'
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
import '@/index.css'

/** Same editor UI as production, with in-memory persistence so e2e needs no Firebase. */
function Harness() {
  const [draft, setDraft] = useState<PadDraft>(() =>
    draftFromPad({ content: '<h1>Hello</h1><p>World</p>' }),
  )
  const [saved, setSaved] = useState(draft)
  const fileInput = useRef<HTMLInputElement>(null)

  const editor = useEditor({
    extensions: padExtensions(),
    content: draft.content,
  })

  if (!editor) return null

  const commit = (partial: Partial<PadDraft>) => {
    const next = { ...draft, ...partial }
    setDraft(next)
    setSaved(next)
  }

  const toggleMode = () => {
    const next = draft.markdownMode ? toRichMode(draft) : toMarkdownMode(draft)
    commit(next)
    if (!next.markdownMode) editor.commands.setContent(next.content, { emitUpdate: false })
    else editor.commands.setContent('', { emitUpdate: false })
  }

  const switchKind = (target: PadKind) => {
    const resolved: PadKind = target === draft.kind && target !== 'pad' ? 'pad' : target
    const next =
      resolved === 'sheet'
        ? toSheetMode(draft)
        : resolved === 'whiteboard'
          ? toWhiteboardMode(draft)
          : resolved === 'slides'
            ? toSlidesMode(draft)
            : resolved === 'pdf'
              ? toPdfMode(draft)
              : toPadMode(draft)
    commit(next)
    if (next.kind === 'pad') editor.commands.setContent(next.content, { emitUpdate: false })
  }

  const importDoc = async (file: File) => {
    const html = await importDocumentFile(file)
    editor.commands.setContent(html, { emitUpdate: false })
    commit({ content: editor.getHTML(), markdown: '', markdownMode: false })
  }

  return (
    <div
      className="flex min-h-svh flex-col"
      data-font={draft.font}
      data-mode={draft.markdownMode ? 'markdown' : 'rich'}
      data-kind={draft.kind}
    >
      <PadEditorSurface
        draft={draft}
        editor={editor}
        fileInput={fileInput}
        onFontChange={(font: FontId) => commit({ font })}
        onToggleMode={toggleMode}
        onMarkdownChange={(markdown) => commit({ markdown, content: markdownToHtml(markdown), markdownMode: true })}
        onSwitchKind={switchKind}
        onSheetChange={(sheet) => commit({ sheet, kind: 'sheet' })}
        onBoardChange={(board) => commit({ board, kind: 'whiteboard' })}
        onSlidesChange={(slides) => commit({ slides, kind: 'slides' })}
        onPdfChange={(pdf) => commit({ pdf, kind: 'pdf' })}
        onPickImage={() => fileInput.current?.click()}
        onFiles={() => {}}
        onImportDocument={(file) => void importDoc(file)}
      />
      <output data-testid="saved" data-saved={JSON.stringify(saved)} />
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<Harness />)
