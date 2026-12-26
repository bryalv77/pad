import type { Editor } from '@tiptap/react'
import { useEditorState } from '@tiptap/react'
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Code,
  Download,
  Highlighter,
  ImagePlus,
  Italic,
  Link as LinkIcon,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Palette,
  Printer,
  Quote,
  Redo2,
  Search,
  Strikethrough,
  Subscript as SubscriptIcon,
  Superscript as SuperscriptIcon,
  Table as TableIcon,
  Underline,
  Undo2,
  Upload,
} from 'lucide-react'
import { useRef, useState } from 'react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Separator } from '@/components/ui/separator'
import { Toggle } from '@/components/ui/toggle'
import { exportDocumentDocx, exportDocumentHtml, exportDocumentMarkdown } from '@/lib/doc-io'

const TEXT_COLORS = ['#111827', '#dc2626', '#ea580c', '#ca8a04', '#16a34a', '#2563eb', '#7c3aed', '#db2777']
const HIGHLIGHT_COLORS = ['#fef08a', '#bbf7d0', '#bfdbfe', '#fbcfe8', '#fed7aa', '#e9d5ff']
const FONT_SIZES = ['', '12px', '14px', '16px', '18px', '20px', '24px', '32px']

function Tool({
  label,
  active,
  disabled,
  onClick,
  children,
}: {
  label: string
  active?: boolean
  disabled?: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <Toggle
      size="sm"
      aria-label={label}
      title={label}
      pressed={!!active}
      disabled={disabled}
      onPressedChange={onClick}
      onMouseDown={(e) => e.preventDefault()}
    >
      {children}
    </Toggle>
  )
}

const Sep = () => <Separator orientation="vertical" className="mx-1 h-5" />

function ColorMenu({
  label,
  colors,
  cols,
  active,
  icon,
  resetLabel,
  onPick,
  onReset,
}: {
  label: string
  colors: string[]
  cols: 3 | 4
  active?: boolean
  icon: React.ReactNode
  resetLabel: string
  onPick: (color: string) => void
  onReset: () => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        aria-label={label}
        title={label}
        className={`inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-muted ${active ? 'bg-muted' : ''}`}
        onMouseDown={(e) => e.preventDefault()}
      >
        {icon}
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-auto p-2">
        <div className={cols === 3 ? 'grid grid-cols-3 gap-1.5' : 'grid grid-cols-4 gap-1.5'}>
          {colors.map((color) => (
            <button
              key={color}
              type="button"
              aria-label={`${label} ${color}`}
              onClick={() => {
                onPick(color)
                setOpen(false)
              }}
              className="size-5 rounded border border-border"
              style={{ backgroundColor: color }}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            onReset()
            setOpen(false)
          }}
          className="mt-2 w-full rounded px-2 py-1 text-left text-xs hover:bg-muted"
        >
          {resetLabel}
        </button>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

interface Props {
  editor: Editor
  onPickImage: () => void
  onToggleFind: () => void
  findOpen: boolean
  onImportDocument?: (file: File) => void
  documentName?: string
  fontFamily?: string
}

export function Toolbar({
  editor,
  onPickImage,
  onToggleFind,
  findOpen,
  onImportDocument,
  documentName = 'document',
  fontFamily,
}: Props) {
  const importRef = useRef<HTMLInputElement>(null)
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      h1: e.isActive('heading', { level: 1 }),
      h2: e.isActive('heading', { level: 2 }),
      h3: e.isActive('heading', { level: 3 }),
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      underline: e.isActive('underline'),
      strike: e.isActive('strike'),
      sub: e.isActive('subscript'),
      sup: e.isActive('superscript'),
      code: e.isActive('code'),
      link: e.isActive('link'),
      highlight: e.isActive('highlight'),
      color: (e.getAttributes('textStyle').color as string | undefined) ?? '',
      fontSize: (e.getAttributes('textStyle').fontSize as string | undefined) ?? '',
      bullet: e.isActive('bulletList'),
      ordered: e.isActive('orderedList'),
      task: e.isActive('taskList'),
      quote: e.isActive('blockquote'),
      inTable: e.isActive('table'),
      left: e.isActive({ textAlign: 'left' }),
      center: e.isActive({ textAlign: 'center' }),
      right: e.isActive({ textAlign: 'right' }),
      justify: e.isActive({ textAlign: 'justify' }),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  })
  const run = () => editor.chain().focus()

  function setLink() {
    const prev = editor.getAttributes('link').href as string | undefined
    const url = window.prompt('Link URL (leave empty to remove)', prev ?? 'https://')
    if (url === null) return
    if (url.trim() === '') run().unsetLink().run()
    else run().extendMarkRange('link').setLink({ href: url.trim() }).run()
  }

  return (
    <div className="flex flex-wrap items-center gap-0.5 border-b bg-card px-2 py-1.5 print:hidden">
      <input
        ref={importRef}
        type="file"
        accept=".txt,.md,.markdown,.html,.htm,.docx"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file && onImportDocument) onImportDocument(file)
          e.target.value = ''
        }}
      />
      <Tool label="Undo" disabled={!s.canUndo} onClick={() => run().undo().run()}><Undo2 /></Tool>
      <Tool label="Redo" disabled={!s.canRedo} onClick={() => run().redo().run()}><Redo2 /></Tool>
      <Sep />
      <Tool label="Heading 1" active={s.h1} onClick={() => run().toggleHeading({ level: 1 }).run()}>
        <span className="text-xs font-bold">H1</span>
      </Tool>
      <Tool label="Heading 2" active={s.h2} onClick={() => run().toggleHeading({ level: 2 }).run()}>
        <span className="text-xs font-bold">H2</span>
      </Tool>
      <Tool label="Heading 3" active={s.h3} onClick={() => run().toggleHeading({ level: 3 }).run()}>
        <span className="text-xs font-bold">H3</span>
      </Tool>
      <select
        aria-label="Text size"
        value={s.fontSize}
        onChange={(e) => {
          const value = e.target.value
          if (value) run().setFontSize(value).run()
          else run().unsetFontSize().run()
        }}
        className="mx-0.5 h-7 rounded-md border border-input bg-transparent px-1.5 text-xs outline-none focus-visible:border-ring"
      >
        {FONT_SIZES.map((size) => (
          <option key={size || 'default'} value={size}>
            {size ? size.replace('px', '') : 'Size'}
          </option>
        ))}
      </select>
      <Sep />
      <Tool label="Bold" active={s.bold} onClick={() => run().toggleBold().run()}><Bold /></Tool>
      <Tool label="Italic" active={s.italic} onClick={() => run().toggleItalic().run()}><Italic /></Tool>
      <Tool label="Underline" active={s.underline} onClick={() => run().toggleUnderline().run()}><Underline /></Tool>
      <Tool label="Strikethrough" active={s.strike} onClick={() => run().toggleStrike().run()}><Strikethrough /></Tool>
      <Tool label="Subscript" active={s.sub} onClick={() => run().toggleSubscript().run()}><SubscriptIcon /></Tool>
      <Tool label="Superscript" active={s.sup} onClick={() => run().toggleSuperscript().run()}><SuperscriptIcon /></Tool>
      <Tool label="Code" active={s.code} onClick={() => run().toggleCode().run()}><Code /></Tool>
      <Tool label="Link" active={s.link} onClick={setLink}><LinkIcon /></Tool>

      <ColorMenu
        label="Text color"
        colors={TEXT_COLORS}
        cols={4}
        icon={<Palette className="size-4" style={s.color ? { color: s.color } : undefined} />}
        resetLabel="Reset color"
        onPick={(color) => run().setColor(color).run()}
        onReset={() => run().unsetColor().run()}
      />

      <ColorMenu
        label="Highlight color"
        colors={HIGHLIGHT_COLORS}
        cols={3}
        active={s.highlight}
        icon={<Highlighter className="size-4" />}
        resetLabel="Remove highlight"
        onPick={(color) => run().toggleHighlight({ color }).run()}
        onReset={() => run().unsetHighlight().run()}
      />

      <Sep />
      <Tool label="Align left" active={s.left} onClick={() => run().setTextAlign('left').run()}><AlignLeft /></Tool>
      <Tool label="Align center" active={s.center} onClick={() => run().setTextAlign('center').run()}><AlignCenter /></Tool>
      <Tool label="Align right" active={s.right} onClick={() => run().setTextAlign('right').run()}><AlignRight /></Tool>
      <Tool label="Justify" active={s.justify} onClick={() => run().setTextAlign('justify').run()}><AlignJustify /></Tool>
      <Sep />
      <Tool label="Bullet list" active={s.bullet} onClick={() => run().toggleBulletList().run()}><List /></Tool>
      <Tool label="Numbered list" active={s.ordered} onClick={() => run().toggleOrderedList().run()}><ListOrdered /></Tool>
      <Tool label="Checklist" active={s.task} onClick={() => run().toggleTaskList().run()}><ListChecks /></Tool>
      <Tool label="Quote" active={s.quote} onClick={() => run().toggleBlockquote().run()}><Quote /></Tool>

      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="Table"
          title="Table"
          className={`inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-muted ${s.inTable ? 'bg-muted' : ''}`}
          onMouseDown={(e) => e.preventDefault()}
        >
          <TableIcon className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onClick={() => run().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}>
            Insert 3×3 table
          </DropdownMenuItem>
          {s.inTable && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => run().addRowAfter().run()}>Add row below</DropdownMenuItem>
              <DropdownMenuItem onClick={() => run().addColumnAfter().run()}>Add column right</DropdownMenuItem>
              <DropdownMenuItem onClick={() => run().deleteRow().run()}>Delete row</DropdownMenuItem>
              <DropdownMenuItem onClick={() => run().deleteColumn().run()}>Delete column</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => run().deleteTable().run()}>Delete table</DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Tool label="Insert image" onClick={onPickImage}><ImagePlus /></Tool>
      <Tool label="Divider" onClick={() => run().setHorizontalRule().run()}><Minus /></Tool>
      <Sep />
      <Tool label="Find and replace" active={findOpen} onClick={onToggleFind}><Search /></Tool>

      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="Import and export"
          title="Import / Export"
          className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs hover:bg-muted"
          onMouseDown={(e) => e.preventDefault()}
        >
          <Download className="size-3.5" /> File
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          {onImportDocument && (
            <>
              <DropdownMenuItem onClick={() => importRef.current?.click()}>
                <Upload className="size-3.5" /> Import (.docx, .md, .html, .txt)
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuItem onClick={() => exportDocumentDocx(editor.getHTML(), documentName)}>
            Export .docx
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => exportDocumentMarkdown(editor.getHTML(), documentName)}>
            Export .md
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => exportDocumentHtml(editor.getHTML(), documentName, fontFamily)}>
            Export .html
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => window.print()}>
            <Printer className="size-3.5" /> Print / Save PDF
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
