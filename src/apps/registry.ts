import { lazy, type ComponentType, type LazyExoticComponent } from 'react'

type LazyApp = LazyExoticComponent<ComponentType>

export const APP_REGISTRY: Readonly<Record<string, LazyApp>> = {
  // Office & Productivity
  pdf: lazy(() => import('@/apps/productivity/pdf')),
  notes: lazy(() => import('@/apps/productivity/notes')),
  records: lazy(() => import('@/apps/productivity/records')),
  tasks: lazy(() => import('@/apps/productivity/tasks')),
  projects: lazy(() => import('@/apps/productivity/projects')),
  wiki: lazy(() => import('@/apps/productivity/wiki')),
  'time-tracking': lazy(() => import('@/apps/productivity/time-tracking')),
  survey: lazy(() => import('@/apps/productivity/survey')),

  // Collaboration
  meetings: lazy(() => import('@/apps/collaboration/meetings')),
  teamchat: lazy(() => import('@/apps/collaboration/teamchat')),
  email: lazy(() => import('@/apps/collaboration/email')),
  contacts: lazy(() => import('@/apps/collaboration/contacts')),
  calendar: lazy(() => import('@/apps/collaboration/calendar')),
  signatures: lazy(() => import('@/apps/collaboration/signatures')),

  // Creative Tools
  'photo-studio': lazy(() => import('@/apps/creative/photo-studio')),
  'video-studio': lazy(() => import('@/apps/creative/video-studio')),
  'vector-studio': lazy(() => import('@/apps/creative/vector-studio')),
  'audio-studio': lazy(() => import('@/apps/creative/audio-studio')),
  'music-studio': lazy(() => import('@/apps/creative/music-studio')),
  '3d': lazy(() => import('@/apps/creative/studio-3d')),

  // Engineering
  cad: lazy(() => import('@/apps/engineering/cad')),
  parametric: lazy(() => import('@/apps/engineering/parametric')),
  circuits: lazy(() => import('@/apps/engineering/circuits')),
  'building-design': lazy(() => import('@/apps/engineering/building-design')),

  // Finance
  accounting: lazy(() => import('@/apps/finance/accounting')),
  invoicing: lazy(() => import('@/apps/finance/invoicing')),
  expense: lazy(() => import('@/apps/finance/expense')),
  'cap-table': lazy(() => import('@/apps/finance/cap-table')),

  // Business Core
  crm: lazy(() => import('@/apps/business/crm')),
  'help-desk': lazy(() => import('@/apps/business/help-desk')),
  contracts: lazy(() => import('@/apps/business/contracts')),
  pos: lazy(() => import('@/apps/business/pos')),
  inventory: lazy(() => import('@/apps/business/inventory')),
  assets: lazy(() => import('@/apps/business/assets')),
  hiring: lazy(() => import('@/apps/business/hiring')),

  // Business Ops
  shifts: lazy(() => import('@/apps/business-ops/shifts')),
  childcare: lazy(() => import('@/apps/business-ops/childcare')),
  'field-service': lazy(() => import('@/apps/business-ops/field-service')),
  legal: lazy(() => import('@/apps/business-ops/legal')),
  fleet: lazy(() => import('@/apps/business-ops/fleet')),
  'property-management': lazy(() => import('@/apps/business-ops/property-management')),

  // Developer Tools
  'api-client': lazy(() => import('@/apps/developer/api-client')),

  // Games
  chess: lazy(() => import('@/apps/games/chess')),
  backgammon: lazy(() => import('@/apps/games/backgammon')),
  checkers: lazy(() => import('@/apps/games/checkers')),
  solitaire: lazy(() => import('@/apps/games/solitaire')),
  sudoku: lazy(() => import('@/apps/games/sudoku')),
}
