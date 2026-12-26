export type SlideAspect = '16:9' | '16:10' | '4:3'

export const SLIDE_DIMENSIONS: Record<SlideAspect, { w: number; h: number; label: string }> = {
  '16:9': { w: 960, h: 540, label: 'Widescreen (16:9)' },
  '16:10': { w: 960, h: 600, label: 'Widescreen (16:10)' },
  '4:3': { w: 960, h: 720, label: 'Standard (4:3)' },
}

export type SlideFontFamily =
  | 'Geist'
  | 'Inter'
  | 'Arial'
  | 'Helvetica'
  | 'Verdana'
  | 'Trebuchet MS'
  | 'Georgia'
  | 'Times New Roman'
  | 'Garamond'
  | 'Palatino'
  | 'Courier New'
  | 'Menlo'
  | 'Impact'
  | 'Comic Sans MS'
  | 'Tahoma'

export const SLIDE_FONTS: { id: SlideFontFamily; label: string; stack: string }[] = [
  { id: 'Geist', label: 'Geist Sans', stack: "'Geist Variable', system-ui, -apple-system, sans-serif" },
  { id: 'Inter', label: 'Inter / System', stack: "Inter, system-ui, -apple-system, BlinkMacSystemFont, sans-serif" },
  { id: 'Arial', label: 'Arial', stack: 'Arial, Helvetica, sans-serif' },
  { id: 'Helvetica', label: 'Helvetica', stack: "'Helvetica Neue', Helvetica, Arial, sans-serif" },
  { id: 'Verdana', label: 'Verdana', stack: 'Verdana, Geneva, sans-serif' },
  { id: 'Tahoma', label: 'Tahoma', stack: 'Tahoma, Geneva, sans-serif' },
  { id: 'Trebuchet MS', label: 'Trebuchet MS', stack: "'Trebuchet MS', Helvetica, sans-serif" },
  { id: 'Georgia', label: 'Georgia', stack: "Georgia, 'Times New Roman', serif" },
  { id: 'Times New Roman', label: 'Times New Roman', stack: "'Times New Roman', Times, serif" },
  { id: 'Garamond', label: 'Garamond', stack: "Garamond, 'Baskerville', Georgia, serif" },
  { id: 'Palatino', label: 'Palatino', stack: "'Palatino Linotype', 'Book Antiqua', Palatino, serif" },
  { id: 'Courier New', label: 'Courier New', stack: "'Courier New', Courier, monospace" },
  { id: 'Menlo', label: 'Menlo / Mono', stack: "ui-monospace, Menlo, Monaco, Consolas, monospace" },
  { id: 'Impact', label: 'Impact', stack: "Impact, Haettenschweiler, 'Arial Narrow Bold', sans-serif" },
  { id: 'Comic Sans MS', label: 'Handwritten', stack: "'Comic Sans MS', 'Bradley Hand', cursive" },
]

export function slideFontStack(font?: string): string {
  const found = SLIDE_FONTS.find((f) => f.id === font)
  return found ? found.stack : SLIDE_FONTS[0].stack
}

export type SlideLayoutId =
  | 'title'
  | 'titleContent'
  | 'section'
  | 'twoContent'
  | 'comparison'
  | 'titleOnly'
  | 'blank'
  | 'captionContent'
  | 'pictureCaption'
  | 'bigNumber'
  | 'quote'

export type PlaceholderRole = 'title' | 'subtitle' | 'body' | 'body2' | 'header1' | 'header2' | 'caption' | 'metric'

export type SlideElementType =
  | 'text'
  | 'shape'
  | 'line'
  | 'image'
  | 'table'
  | 'chart'
  | 'smartart'
  | 'ink'
  | 'equation'
  | 'action'

export type ShapePreset =
  | 'rect'
  | 'roundRect'
  | 'ellipse'
  | 'triangle'
  | 'rightTriangle'
  | 'diamond'
  | 'pentagon'
  | 'hexagon'
  | 'octagon'
  | 'star5'
  | 'star8'
  | 'heart'
  | 'cloud'
  | 'callout'
  | 'arrowRight'
  | 'arrowLeft'
  | 'arrowUp'
  | 'arrowDown'
  | 'chevron'
  | 'plus'
  | 'parallelogram'
  | 'cylinder'

export type TextAlign = 'left' | 'center' | 'right' | 'justify'
export type VerticalAlign = 'top' | 'middle' | 'bottom'
export type ListStyle = 'none' | 'bullet' | 'number'
export type BorderStyle = 'solid' | 'dashed' | 'dotted'
export type ArrowHead = 'none' | 'arrow' | 'circle' | 'diamond'

export type ChartKind = 'column' | 'bar' | 'line' | 'area' | 'pie' | 'donut' | 'scatter'

export interface ChartSeries {
  name: string
  values: number[]
  color?: string
}

export interface ChartSpec {
  kind: ChartKind
  title?: string
  categories: string[]
  series: ChartSeries[]
  showLegend?: boolean
  showValues?: boolean
}

export type SmartArtLayout =
  | 'list'
  | 'process'
  | 'chevron'
  | 'cycle'
  | 'hierarchy'
  | 'pyramid'
  | 'matrix'
  | 'timeline'

export interface SmartArtSpec {
  layout: SmartArtLayout
  items: { id: string; title: string; detail?: string }[]
}

export interface TableSpec {
  cells: string[][]
  headerRow?: boolean
  bandedRows?: boolean
  cellFills?: Record<string, string>
  cellAligns?: Record<string, TextAlign>
}

export interface ImageFilters {
  brightness?: number // 50..150, default 100
  contrast?: number // 50..150, default 100
  grayscale?: number // 0..100, default 0
  blur?: number // 0..10, default 0
}

export interface ImageCropPct {
  top: number
  right: number
  bottom: number
  left: number
}

export interface ElementLink {
  kind: 'url' | 'slide' | 'action'
  url?: string
  slideIndex?: number
  action?: 'next' | 'prev' | 'first' | 'last' | 'end'
}

export interface GradientFill {
  type: 'linear' | 'radial'
  angle: number
  from: string
  to: string
}

export type AnimationCategory = 'entrance' | 'emphasis' | 'exit'
export type AnimationEffect =
  | 'appear'
  | 'fadeIn'
  | 'flyIn'
  | 'floatIn'
  | 'zoomIn'
  | 'wipeIn'
  | 'bounceIn'
  | 'pulse'
  | 'grow'
  | 'spin'
  | 'shake'
  | 'fadeOut'
  | 'flyOut'
  | 'zoomOut'
  | 'disappear'

export type AnimationTrigger = 'onClick' | 'withPrevious' | 'afterPrevious'

export interface SlideAnimation {
  id: string
  elementId: string
  category: AnimationCategory
  effect: AnimationEffect
  trigger: AnimationTrigger
  durationMs: number
  delayMs: number
  direction?: 'left' | 'right' | 'up' | 'down'
}

export interface SlideElement {
  id: string
  type: SlideElementType
  name?: string
  x: number
  y: number
  w: number
  h: number
  rotation?: number
  opacity?: number
  locked?: boolean
  hidden?: boolean
  groupId?: string
  flipH?: boolean
  flipV?: boolean
  shadow?: boolean
  link?: ElementLink
  altText?: string
  placeholder?: PlaceholderRole
  /** Text content (for text, shape, action, equation). */
  text?: string
  fontFamily?: SlideFontFamily
  fontSize?: number
  bold?: boolean
  italic?: boolean
  underline?: boolean
  strike?: boolean
  textColor?: string
  highlightColor?: string
  textAlign?: TextAlign
  verticalAlign?: VerticalAlign
  listStyle?: ListStyle
  lineHeight?: number
  paragraphSpacing?: number
  padding?: number
  /** Shape & container styling. */
  shape?: ShapePreset
  fill?: string
  gradient?: GradientFill
  strokeColor?: string
  strokeWidth?: number
  strokeStyle?: BorderStyle
  cornerRadius?: number
  /** Line/connector properties. */
  startHead?: ArrowHead
  endHead?: ArrowHead
  /** Image properties. */
  src?: string
  crop?: ImageCropPct
  filters?: ImageFilters
  /** Table properties. */
  table?: TableSpec
  /** Chart properties. */
  chart?: ChartSpec
  /** SmartArt properties. */
  smartart?: SmartArtSpec
  /** Ink properties (freehand points relative to x, y). */
  points?: [number, number][]
  inkMode?: 'pen' | 'highlighter' | 'pencil'
  /** Equation LaTeX-like source. */
  formula?: string
}

export type BackgroundPattern =
  | 'dots'
  | 'grid'
  | 'diagonal'
  | 'cross'
  | 'waves'
  | 'diamonds'
  | 'stripes'
  | 'hex'

export interface SlideBackground {
  kind: 'inherit' | 'solid' | 'gradient' | 'pattern' | 'image'
  color?: string
  gradient?: GradientFill
  pattern?: BackgroundPattern
  patternColor?: string
  imageSrc?: string
  opacity?: number
}

export type TransitionType =
  | 'none'
  | 'fade'
  | 'push'
  | 'wipe'
  | 'split'
  | 'reveal'
  | 'cut'
  | 'zoom'
  | 'flip'
  | 'cube'
  | 'dissolve'
  | 'blinds'
  | 'uncover'
  | 'cover'
  | 'morph'

export interface SlideTransition {
  type: TransitionType
  durationMs: number
  direction?: 'left' | 'right' | 'up' | 'down'
  autoAdvanceSec?: number
}

export interface SlideCommentReply {
  id: string
  author: string
  text: string
  createdAt: number
}

export interface SlideComment {
  id: string
  author: string
  text: string
  createdAt: number
  resolved?: boolean
  x?: number
  y?: number
  replies?: SlideCommentReply[]
}

export interface Slide {
  id: string
  layout: SlideLayoutId
  hidden?: boolean
  hideMasterGraphics?: boolean
  background?: SlideBackground
  transition?: SlideTransition
  notes?: string
  elements: SlideElement[]
  animations?: SlideAnimation[]
  comments?: SlideComment[]
}

export interface SlideSection {
  id: string
  name: string
  startSlideId: string
  collapsed?: boolean
}

export interface SlideMasterConfig {
  showSlideNumber: boolean
  showDate: boolean
  dateText?: string
  showFooter: boolean
  footerText?: string
  hideOnTitleSlide: boolean
  showGraphics: boolean
  accentBar?: 'top' | 'left' | 'bottom' | 'corner' | 'none'
}

export interface CustomThemeOverrides {
  name?: string
  bg?: string
  surface?: string
  text?: string
  muted?: string
  accents?: string[]
  headingFont?: SlideFontFamily
  bodyFont?: SlideFontFamily
}

export interface CustomShow {
  id: string
  name: string
  slideIds: string[]
}

export interface SlideShowSettings {
  loop?: boolean
  useTimings?: boolean
  showSubtitles?: boolean
  mode?: 'speaker' | 'window' | 'kiosk'
  penColor?: string
  laserColor?: string
  activeCustomShowId?: string
}

export interface SlideGridSettings {
  visible: boolean
  snap: boolean
  guides: boolean
  rulers: boolean
  size: number
}

export interface SlidesData {
  version: 1
  aspect: SlideAspect
  themeId: string
  variantIdx: number
  customTheme?: CustomThemeOverrides
  master: SlideMasterConfig
  sections: SlideSection[]
  slides: Slide[]
  customShows?: CustomShow[]
  showSettings?: SlideShowSettings
  grid?: SlideGridSettings
}

export interface SlideThemeVariant {
  name: string
  bg: string
  bgGradient?: GradientFill
  surface: string
  text: string
  muted: string
  accents: [string, string, string, string, string, string]
}

export interface SlideTheme {
  id: string
  name: string
  category: 'clean' | 'editorial' | 'dark' | 'vibrant'
  headingFont: SlideFontFamily
  bodyFont: SlideFontFamily
  accentBar: 'top' | 'left' | 'bottom' | 'corner' | 'none'
  variants: [SlideThemeVariant, SlideThemeVariant, SlideThemeVariant, SlideThemeVariant]
}

export interface ResolvedTheme {
  id: string
  name: string
  bg: string
  bgGradient?: GradientFill
  surface: string
  text: string
  muted: string
  accents: string[]
  headingFont: SlideFontFamily
  bodyFont: SlideFontFamily
  accentBar: 'top' | 'left' | 'bottom' | 'corner' | 'none'
}

export type SlidesViewMode = 'normal' | 'outline' | 'sorter' | 'notes' | 'master'
export type SlidesRibbonTab =
  | 'home'
  | 'insert'
  | 'design'
  | 'transitions'
  | 'animations'
  | 'draw'
  | 'slideshow'
  | 'review'
  | 'view'
