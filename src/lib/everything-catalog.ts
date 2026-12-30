import {
  Activity,
  AudioWaveform,
  Baby,
  BookOpen,
  Box,
  Boxes,
  Briefcase,
  Building,
  Building2,
  Calendar,
  CalendarClock,
  CheckSquare,
  ClipboardList,
  Clock,
  Compass,
  Contact,
  Cpu,
  Crown,
  Database,
  Dices,
  FileCheck2,
  FileSignature,
  FileType,
  Film,
  Grid3x3,
  Headphones,
  Image,
  Kanban,
  Landmark,
  Laptop,
  LifeBuoy,
  Mail,
  MessageSquare,
  Music,
  Notebook,
  PenTool,
  PieChart,
  Receipt,
  Scale,
  ShoppingCart,
  Spade,
  SquareStack,
  Truck,
  UserPlus,
  Video,
  Wallet,
  Wrench,
  type LucideIcon,
} from 'lucide-react'

export type AppCategoryId =
  | 'office'
  | 'collaboration'
  | 'creative'
  | 'engineering'
  | 'productivity'
  | 'finance'
  | 'business'
  | 'developer'
  | 'games'

export interface AppCategory {
  id: AppCategoryId
  label: string
  description: string
}

export interface SuiteApp {
  slug: string
  name: string
  category: AppCategoryId
  alternativeTo: string
  description: string
  icon: LucideIcon
  accent: string
}

export const APP_CATEGORIES: readonly AppCategory[] = [
  { id: 'office', label: 'Office', description: 'PDFs, notebooks and relational databases' },
  { id: 'collaboration', label: 'Collaboration', description: 'Meetings, chat, email, contacts, calendar & e-signatures' },
  { id: 'creative', label: 'Creative Tools', description: 'Photo, video, vector, audio, music & 3D studios' },
  { id: 'engineering', label: 'Engineering', description: 'CAD, parametric modeling, PCB circuits & architecture' },
  { id: 'productivity', label: 'Productivity', description: 'Tasks, projects, wikis, time tracking & surveys' },
  { id: 'finance', label: 'Finance', description: 'Accounting, invoicing, expenses & cap tables' },
  { id: 'business', label: 'Business', description: 'CRM, help desk, POS, inventory, HR, legal & operations' },
  { id: 'developer', label: 'Developer Tools', description: 'HTTP & API testing studio' },
  { id: 'games', label: 'Games', description: 'Classic strategy & puzzle games' },
] as const

export const SUITE_APPS: readonly SuiteApp[] = [
  // Office
  {
    slug: 'pdf',
    name: 'PDF Editor',
    category: 'office',
    alternativeTo: 'Adobe Acrobat, Foxit',
    description: 'Edit, annotate, sign, OCR, redact, organize and export PDFs with cloud storage.',
    icon: FileType,
    accent: 'text-red-600 bg-red-500/10',
  },
  {
    slug: 'notes',
    name: 'Notes',
    category: 'office',
    alternativeTo: 'OneNote, Evernote, Apple Notes',
    description: 'Notebooks, sections, pages, tags, checklists, and full-text search.',
    icon: Notebook,
    accent: 'text-violet-600 bg-violet-500/10',
  },
  {
    slug: 'records',
    name: 'Records',
    category: 'office',
    alternativeTo: 'Airtable, Baserow, Access',
    description: 'Custom relational tables with Grid, Kanban & Gallery views and CSV export.',
    icon: Database,
    accent: 'text-sky-600 bg-sky-500/10',
  },

  // Collaboration
  {
    slug: 'meetings',
    name: 'Meetings',
    category: 'collaboration',
    alternativeTo: 'Zoom, Google Meet, Teams',
    description: 'Browser video & screen-share meeting rooms with live chat and notes.',
    icon: Video,
    accent: 'text-blue-600 bg-blue-500/10',
  },
  {
    slug: 'teamchat',
    name: 'Teamchat',
    category: 'collaboration',
    alternativeTo: 'Slack, Teams, Google Chat',
    description: 'Team messaging with channels, threads, reactions, and direct messages.',
    icon: MessageSquare,
    accent: 'text-fuchsia-600 bg-fuchsia-500/10',
  },
  {
    slug: 'email',
    name: 'Email',
    category: 'collaboration',
    alternativeTo: 'Gmail, Outlook, Apple Mail',
    description: 'Fast mailbox with folders, labels, thread reader, drafts, and compose.',
    icon: Mail,
    accent: 'text-red-600 bg-red-500/10',
  },
  {
    slug: 'contacts',
    name: 'Contacts',
    category: 'collaboration',
    alternativeTo: 'Google Contacts, Apple Contacts',
    description: 'Address book with groups, favorites, search, and vCard (.vcf) import/export.',
    icon: Contact,
    accent: 'text-cyan-600 bg-cyan-500/10',
  },
  {
    slug: 'calendar',
    name: 'Calendar',
    category: 'collaboration',
    alternativeTo: 'Google Calendar, Outlook Calendar',
    description: 'Month, week, and agenda scheduling with color-coded events and .ics export.',
    icon: Calendar,
    accent: 'text-indigo-600 bg-indigo-500/10',
  },
  {
    slug: 'signatures',
    name: 'Signatures',
    category: 'collaboration',
    alternativeTo: 'DocuSign, Acrobat Sign',
    description: 'Draw or type signatures, stamp PDFs with pdf-lib, and track envelopes.',
    icon: FileSignature,
    accent: 'text-emerald-600 bg-emerald-500/10',
  },

  // Creative Tools
  {
    slug: 'photo-studio',
    name: 'Photo Studio',
    category: 'creative',
    alternativeTo: 'Photoshop, Pixelmator',
    description: 'Canvas layer photo editor with brushes, shapes, filters, rotate/flip & PNG export.',
    icon: Image,
    accent: 'text-blue-600 bg-blue-500/10',
  },
  {
    slug: 'video-studio',
    name: 'Video Studio',
    category: 'creative',
    alternativeTo: 'CapCut, Premiere Pro, DaVinci',
    description: 'Timeline clip trimmer, caption overlays, filters, speed & WebM export.',
    icon: Film,
    accent: 'text-purple-600 bg-purple-500/10',
  },
  {
    slug: 'vector-studio',
    name: 'Vector Studio',
    category: 'creative',
    alternativeTo: 'Illustrator, Affinity Designer',
    description: 'SVG vector editor with shapes, paths, text, fill/stroke inspector & SVG export.',
    icon: PenTool,
    accent: 'text-orange-600 bg-orange-500/10',
  },
  {
    slug: 'audio-studio',
    name: 'Audio Studio',
    category: 'creative',
    alternativeTo: 'Audition, Audacity',
    description: 'Web Audio waveform editor with mic recording, trim, fade, gain & WAV export.',
    icon: AudioWaveform,
    accent: 'text-teal-600 bg-teal-500/10',
  },
  {
    slug: 'music-studio',
    name: 'Music Studio',
    category: 'creative',
    alternativeTo: 'FL Studio, Ableton Live',
    description: '16-step Web Audio drum & synth sequencer with BPM, presets & live keyboard.',
    icon: Music,
    accent: 'text-pink-600 bg-pink-500/10',
  },
  {
    slug: '3d',
    name: '3D Studio',
    category: 'creative',
    alternativeTo: 'Blender, Maya, SketchUp',
    description: 'Interactive 3D viewport with primitives, transform controls, orbit & OBJ export.',
    icon: Box,
    accent: 'text-amber-600 bg-amber-500/10',
  },

  // Engineering
  {
    slug: 'cad',
    name: 'CAD',
    category: 'engineering',
    alternativeTo: 'AutoCAD, DraftSight',
    description: '2D precision drafting with snap grid, layers, dimensions, DXF & SVG export.',
    icon: Compass,
    accent: 'text-slate-600 bg-slate-500/10',
  },
  {
    slug: 'parametric',
    name: 'Parametric',
    category: 'engineering',
    alternativeTo: 'SolidWorks, Fusion 360',
    description: 'Parametric 3D solid builder with live dimensions, feature tree & STL/OBJ export.',
    icon: Boxes,
    accent: 'text-cyan-600 bg-cyan-500/10',
  },
  {
    slug: 'circuits',
    name: 'Circuits',
    category: 'engineering',
    alternativeTo: 'Altium, KiCad, Eagle',
    description: 'Schematic & PCB editor with parts library, wire routing, BOM & circuit calculators.',
    icon: Cpu,
    accent: 'text-emerald-600 bg-emerald-500/10',
  },
  {
    slug: 'building-design',
    name: 'Building Design',
    category: 'engineering',
    alternativeTo: 'Revit, ArchiCAD',
    description: 'Architectural floor plan editor with walls, doors, windows, area calc & 3D iso view.',
    icon: Building,
    accent: 'text-stone-600 bg-stone-500/10',
  },

  // Productivity
  {
    slug: 'tasks',
    name: 'Tasks',
    category: 'productivity',
    alternativeTo: 'Todoist, Microsoft To Do',
    description: 'Task lists with Inbox/Today/Upcoming views, priorities, subtasks & due dates.',
    icon: CheckSquare,
    accent: 'text-rose-600 bg-rose-500/10',
  },
  {
    slug: 'projects',
    name: 'Projects',
    category: 'productivity',
    alternativeTo: 'Trello, Asana, monday.com',
    description: 'Kanban boards, list & timeline views, story points, assignees & milestones.',
    icon: Kanban,
    accent: 'text-blue-600 bg-blue-500/10',
  },
  {
    slug: 'wiki',
    name: 'Wiki',
    category: 'productivity',
    alternativeTo: 'Notion, Confluence, Coda',
    description: 'Nested knowledge base with block editor, callouts, code blocks & templates.',
    icon: BookOpen,
    accent: 'text-zinc-600 bg-zinc-500/10',
  },
  {
    slug: 'time-tracking',
    name: 'Time Tracking',
    category: 'productivity',
    alternativeTo: 'Toggl Track, Clockify, Harvest',
    description: 'Live stopwatch timer, billable project rates, weekly chart & CSV timesheets.',
    icon: Clock,
    accent: 'text-amber-600 bg-amber-500/10',
  },
  {
    slug: 'survey',
    name: 'Surveys',
    category: 'productivity',
    alternativeTo: 'Typeform, Google Forms, SurveyMonkey',
    description: 'Form builder with live respondent mode, response analytics & CSV export.',
    icon: ClipboardList,
    accent: 'text-violet-600 bg-violet-500/10',
  },

  // Finance
  {
    slug: 'accounting',
    name: 'Accounting',
    category: 'finance',
    alternativeTo: 'QuickBooks, Xero, Wave',
    description: 'Double-entry ledger, chart of accounts, balanced journals, P&L & balance sheet.',
    icon: Landmark,
    accent: 'text-emerald-600 bg-emerald-500/10',
  },
  {
    slug: 'invoicing',
    name: 'Invoicing',
    category: 'finance',
    alternativeTo: 'FreshBooks, Zoho Invoice',
    description: 'Line-item invoices with taxes, discounts, payment status & printable preview.',
    icon: Receipt,
    accent: 'text-blue-600 bg-blue-500/10',
  },
  {
    slug: 'expense',
    name: 'Expenses',
    category: 'finance',
    alternativeTo: 'Expensify, SAP Concur',
    description: 'Expense logging, approvals, reimbursements, category breakdown & CSV export.',
    icon: Wallet,
    accent: 'text-orange-600 bg-orange-500/10',
  },
  {
    slug: 'cap-table',
    name: 'Cap Table',
    category: 'finance',
    alternativeTo: 'Carta, Pulley',
    description: 'Equity ownership, share classes, option pools, SAFEs & funding dilution modeler.',
    icon: PieChart,
    accent: 'text-indigo-600 bg-indigo-500/10',
  },

  // Business
  {
    slug: 'crm',
    name: 'CRM',
    category: 'business',
    alternativeTo: 'Salesforce, HubSpot, Pipedrive',
    description: 'Leads, accounts, visual deal pipeline, weighted forecast & activity logs.',
    icon: Briefcase,
    accent: 'text-sky-600 bg-sky-500/10',
  },
  {
    slug: 'help-desk',
    name: 'Help Desk',
    category: 'business',
    alternativeTo: 'Zendesk, Freshdesk, Intercom',
    description: 'Support ticket queue, SLA priority badges, threaded replies & canned macros.',
    icon: LifeBuoy,
    accent: 'text-teal-600 bg-teal-500/10',
  },
  {
    slug: 'contracts',
    name: 'Contracts',
    category: 'business',
    alternativeTo: 'ContractSafe, Juro',
    description: 'Contract repository, renewal countdown alerts, clause library & approvals.',
    icon: FileCheck2,
    accent: 'text-violet-600 bg-violet-500/10',
  },
  {
    slug: 'pos',
    name: 'Point of Sale',
    category: 'business',
    alternativeTo: 'Square POS, Shopify POS',
    description: 'Checkout register with product catalog, cart, discounts, tender & receipts.',
    icon: ShoppingCart,
    accent: 'text-emerald-600 bg-emerald-500/10',
  },
  {
    slug: 'inventory',
    name: 'Inventory',
    category: 'business',
    alternativeTo: 'Zoho Inventory, Sortly, inFlow',
    description: 'SKU stock levels, reorder alerts, stock adjustments, warehouses & valuation.',
    icon: SquareStack,
    accent: 'text-amber-600 bg-amber-500/10',
  },
  {
    slug: 'assets',
    name: 'Assets',
    category: 'business',
    alternativeTo: 'Asset Panda, EZOfficeInventory',
    description: 'Equipment registry, serials, check-out assignments, warranty watch & CSV export.',
    icon: Laptop,
    accent: 'text-slate-600 bg-slate-500/10',
  },
  {
    slug: 'hiring',
    name: 'Hiring',
    category: 'business',
    alternativeTo: 'Greenhouse, Lever, Workable',
    description: 'Job requisitions, candidate pipeline board, interview scorecards & analytics.',
    icon: UserPlus,
    accent: 'text-pink-600 bg-pink-500/10',
  },
  {
    slug: 'shifts',
    name: 'Shifts',
    category: 'business',
    alternativeTo: 'Deputy, When I Work, Homebase',
    description: 'Weekly staff shift grid, templates, labor hours/cost calculator & time-off.',
    icon: CalendarClock,
    accent: 'text-cyan-600 bg-cyan-500/10',
  },
  {
    slug: 'childcare',
    name: 'Childcare',
    category: 'business',
    alternativeTo: 'brightwheel, Procare, HiMama',
    description: 'Classrooms, daily check-in/out attendance, activity logs, contacts & tuition.',
    icon: Baby,
    accent: 'text-rose-600 bg-rose-500/10',
  },
  {
    slug: 'field-service',
    name: 'Field Service',
    category: 'business',
    alternativeTo: 'Jobber, Housecall Pro, ServiceTitan',
    description: 'Work orders, technician dispatch, job checklists, parts & service quotes.',
    icon: Wrench,
    accent: 'text-orange-600 bg-orange-500/10',
  },
  {
    slug: 'legal',
    name: 'Legal',
    category: 'business',
    alternativeTo: 'Clio, MyCase, PracticePanther',
    description: 'Case matters, billable time logs, trust retainers, deadlines & matter notes.',
    icon: Scale,
    accent: 'text-indigo-600 bg-indigo-500/10',
  },
  {
    slug: 'fleet',
    name: 'Fleet',
    category: 'business',
    alternativeTo: 'Fleetio, Samsara',
    description: 'Vehicle registry, odometer, fuel MPG/cost log, inspections & service schedule.',
    icon: Truck,
    accent: 'text-blue-600 bg-blue-500/10',
  },
  {
    slug: 'property-management',
    name: 'Property Management',
    category: 'business',
    alternativeTo: 'Buildium, AppFolio, Rent Manager',
    description: 'Properties, units, leases, rent roll ledger & tenant maintenance tickets.',
    icon: Building2,
    accent: 'text-emerald-600 bg-emerald-500/10',
  },

  // Developer Tools
  {
    slug: 'api-client',
    name: 'API Client',
    category: 'developer',
    alternativeTo: 'Postman, Insomnia, Hoppscotch',
    description: 'HTTP request studio with collections, env variables, CORS proxy & JSON viewer.',
    icon: Activity,
    accent: 'text-orange-600 bg-orange-500/10',
  },

  // Games
  {
    slug: 'chess',
    name: 'Chess',
    category: 'games',
    alternativeTo: 'Classic Strategy Game',
    description: 'Full legal Chess with AI opponent, Pass & Play, clocks & move history.',
    icon: Crown,
    accent: 'text-amber-600 bg-amber-500/10',
  },
  {
    slug: 'backgammon',
    name: 'Backgammon',
    category: 'games',
    alternativeTo: 'Classic Board Game',
    description: 'Backgammon with dice, legal highlights, bar hits, bearing off & AI opponent.',
    icon: Dices,
    accent: 'text-rose-600 bg-rose-500/10',
  },
  {
    slug: 'checkers',
    name: 'Checkers',
    category: 'games',
    alternativeTo: 'Classic Board Game',
    description: 'American Checkers with forced jumps, multi-captures, kings & AI opponent.',
    icon: Headphones,
    accent: 'text-red-600 bg-red-500/10',
  },
  {
    slug: 'solitaire',
    name: 'Solitaire',
    category: 'games',
    alternativeTo: 'Classic Card Game',
    description: 'Klondike Solitaire (Draw 1 or 3) with scoring, undo, timer & auto-complete.',
    icon: Spade,
    accent: 'text-emerald-600 bg-emerald-500/10',
  },
  {
    slug: 'sudoku',
    name: 'Sudoku',
    category: 'games',
    alternativeTo: 'Classic Puzzle Game',
    description: '4 difficulties, daily puzzle, pencil notes, conflict checks & smart hints.',
    icon: Grid3x3,
    accent: 'text-indigo-600 bg-indigo-500/10',
  },
] as const

const AUTH_REQUIRED_CATEGORIES: ReadonlySet<AppCategoryId> = new Set([
  'collaboration',
  'productivity',
  'finance',
  'business',
])

export const appRequiresAuth = (app: Pick<SuiteApp, 'category'>): boolean =>
  AUTH_REQUIRED_CATEGORIES.has(app.category)

// Backward-compatible aliases
export type EverythingApp = SuiteApp
export const EVERYTHING_APPS = SUITE_APPS

export const SUITE_APP_MAP: ReadonlyMap<string, SuiteApp> = new Map(
  SUITE_APPS.map((app) => [app.slug, app]),
)

export function getSuiteApp(slug: string): SuiteApp | undefined {
  return SUITE_APP_MAP.get(slug.toLowerCase())
}

export const getEverythingApp = getSuiteApp
