export type BoardItemType =
  | 'note'
  | 'text'
  | 'rect'
  | 'ellipse'
  | 'shape'
  | 'arrow'
  | 'pen'
  | 'frame'
  | 'image'
  | 'table'
  | 'link'
  | 'embed'
  | 'mind'

export type BoardFontFamily = 'sans' | 'serif' | 'mono' | 'hand'
export type TextAlign = 'left' | 'center' | 'right'
export type VerticalAlign = 'top' | 'middle' | 'bottom'
export type StrokeStyle = 'solid' | 'dashed' | 'dotted'
export type LineRouteType = 'straight' | 'elbow' | 'curved'
export type GridStyle = 'dots' | 'lines' | 'none'

export type CapKind =
  | 'none'
  | 'arrow'
  | 'triangle'
  | 'triangle-open'
  | 'diamond'
  | 'diamond-open'
  | 'circle'
  | 'circle-open'
  | 'bar'
  | 'crowfoot'

export type TaskStatus = 'todo' | 'in_progress' | 'blocked' | 'done'
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent'

export interface TaskMeta {
  status: TaskStatus
  assignee?: string
  startDate?: string
  dueDate?: string
  priority?: TaskPriority
}

export type MindDirection = 'right' | 'left' | 'both'
export type MindLineStyle = 'curved' | 'straight'

export interface MindNodeMeta {
  parent: string | null
  direction: MindDirection
  line: MindLineStyle
  collapsed?: boolean
  order?: number
}

export interface ImageCrop {
  /** Normalized 0..1 crop bounds relative to natural image dimensions. */
  x: number
  y: number
  w: number
  h: number
  oval?: boolean
}

export type ReactionKey = 'up' | 'heart' | 'laugh' | 'party' | 'idea' | 'question' | 'plus1' | 'eyes'

export const REACTIONS: { key: ReactionKey; emoji: string; label: string }[] = [
  { key: 'up', emoji: '👍', label: 'Thumbs up' },
  { key: 'heart', emoji: '❤️', label: 'Heart' },
  { key: 'laugh', emoji: '😄', label: 'Laugh' },
  { key: 'party', emoji: '🎉', label: 'Celebrate' },
  { key: 'idea', emoji: '💡', label: 'Idea' },
  { key: 'question', emoji: '❓', label: 'Question' },
  { key: 'plus1', emoji: '+1', label: 'Plus one' },
  { key: 'eyes', emoji: '👀', label: 'Eyes' },
]

export interface BoardTag {
  id: string
  label: string
  color: string
}

export interface BoardCommentReply {
  id: string
  author: string
  text: string
  createdAt: number
}

export interface BoardComment {
  id: string
  x: number
  y: number
  itemId?: string
  author: string
  text: string
  createdAt: number
  resolved?: boolean
  replies?: BoardCommentReply[]
}

export interface BoardTimer {
  durationSec: number
  remainingSec: number
  running: boolean
  startedAt?: number
  chime?: boolean
}

export interface VotingSession {
  active: boolean
  revealed: boolean
  title: string
  votesPerPerson: number
  anonymous: boolean
  votes: Record<string, number>
}

export interface BoardPollOption {
  id: string
  label: string
  votes: number
}

export interface BoardPoll {
  id: string
  question: string
  multiple: boolean
  anonymous: boolean
  closed: boolean
  options: BoardPollOption[]
}

export interface BoardPlanning {
  statusSync?: boolean
}

export interface FrameFormat {
  id: string
  name: string
  w: number
  h: number
}

export const FRAME_FORMATS: FrameFormat[] = [
  { id: 'custom', name: 'Custom', w: 480, h: 340 },
  { id: '16:9', name: 'Slide 16:9', w: 1280, h: 720 },
  { id: '4:3', name: 'Slide 4:3', w: 1024, h: 768 },
  { id: '1:1', name: 'Square 1:1', w: 800, h: 800 },
  { id: 'a4', name: 'A4 Page', w: 794, h: 1123 },
  { id: 'letter', name: 'Letter', w: 816, h: 1056 },
  { id: 'phone', name: 'Phone', w: 390, h: 844 },
  { id: 'tablet', name: 'Tablet', w: 820, h: 1180 },
  { id: 'desktop', name: 'Desktop', w: 1440, h: 900 },
]

export interface BoardItem {
  id: string
  type: BoardItemType
  x: number
  y: number
  w: number
  h: number
  rotation?: number
  text?: string
  color: string
  strokeColor?: string
  strokeStyle?: StrokeStyle
  strokeWidth?: number
  opacity?: number
  fontSize?: number
  fontFamily?: BoardFontFamily
  textColor?: string
  textAlign?: TextAlign
  verticalAlign?: VerticalAlign
  bold?: boolean
  italic?: boolean
  underline?: boolean
  strike?: boolean
  autoFontSize?: boolean
  autoHeight?: boolean
  locked?: boolean
  groupId?: string
  parentId?: string
  order?: number
  /** Custom shape identifier from the shape library (when type === 'shape'). */
  shapeKind?: string
  /** Connector properties (when type === 'arrow'). */
  lineType?: LineRouteType
  startCap?: CapKind
  endCap?: CapKind
  startId?: string
  endId?: string
  dependency?: 'blocks' | 'depends'
  /** Freehand stroke points relative to (x, y) (when type === 'pen'). */
  points?: [number, number][]
  /** Image properties (when type === 'image'). */
  src?: string
  alt?: string
  crop?: ImageCrop
  /** Table cell grid (when type === 'table'). */
  cells?: string[][]
  /** Link / embed properties (when type === 'link' or 'embed'). */
  url?: string
  provider?: string
  /** Mind map hierarchy (when type === 'mind'). */
  mind?: MindNodeMeta
  /** Frame workshop / presentation metadata (when type === 'frame'). */
  frameFormat?: string
  staged?: boolean
  agendaMinutes?: number
  agendaNotes?: string
  /** Productivity & facilitation metadata. */
  author?: string
  tagIds?: string[]
  objectLink?: string
  task?: TaskMeta
  reactions?: Partial<Record<ReactionKey, number>>
  hidden?: boolean
}

export interface WhiteboardData {
  version: 1
  items: BoardItem[]
  tags?: BoardTag[]
  comments?: BoardComment[]
  timer?: BoardTimer
  voting?: VotingSession
  polls?: BoardPoll[]
  planning?: BoardPlanning
  grid?: GridStyle
  snapToGrid?: boolean
  privateMode?: boolean
  showAuthors?: boolean
}

export interface Camera {
  x: number
  y: number
  zoom: number
}

export interface Point {
  x: number
  y: number
}

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export type ToolKind =
  | 'select'
  | 'hand'
  | 'note'
  | 'text'
  | 'rect'
  | 'ellipse'
  | 'shape'
  | 'arrow'
  | 'pen'
  | 'eraser'
  | 'frame'
  | 'mind'
  | 'table'

export const NOTE_COLORS = [
  '#f6e7a4',
  '#d9e9d2',
  '#dce5f7',
  '#eadcf0',
  '#f3d6c8',
  '#fce7f3',
  '#ffffff',
] as const

export const SHAPE_COLORS = [
  '#ffffff',
  '#f6e7a4',
  '#d9e9d2',
  '#dce5f7',
  '#eadcf0',
  '#f3d6c8',
  '#e2e8f0',
  '#1e293b',
] as const

export const PEN_COLORS = [
  '#334155',
  '#dc2626',
  '#2563eb',
  '#16a34a',
  '#d97706',
  '#7c3aed',
  '#db2777',
  '#0891b2',
] as const

export const TAG_COLORS = [
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#8b5cf6',
  '#ec4899',
  '#06b6d4',
  '#64748b',
] as const

export const BOARD_FONTS: Record<BoardFontFamily, { label: string; stack: string }> = {
  sans: { label: 'Sans', stack: "'Geist Variable', system-ui, -apple-system, sans-serif" },
  serif: { label: 'Serif', stack: "Georgia, 'Times New Roman', serif" },
  mono: { label: 'Mono', stack: "ui-monospace, 'SFMono-Regular', Menlo, monospace" },
  hand: { label: 'Hand', stack: "'Bradley Hand', 'Segoe Print', 'Comic Sans MS', cursive" },
}
