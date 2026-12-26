import { updateConnectors } from '@/lib/whiteboard/connectors'
import { inferParents } from '@/lib/whiteboard/geometry'
import { boardUid, createBoardItem } from '@/lib/whiteboard/model'
import { NOTE_COLORS, type BoardItem, type TaskStatus } from '@/lib/whiteboard/types'

export type TemplateCategory =
  | 'agile'
  | 'product'
  | 'project'
  | 'ux'
  | 'service'
  | 'strategy'
  | 'analysis'
  | 'workshops'
  | 'diagramming'

export interface TemplateDef {
  id: string
  name: string
  category: TemplateCategory
  description: string
  keywords: string[]
  statusSync?: boolean
  build: () => BoardItem[]
}

export const TEMPLATE_CATEGORIES: { id: TemplateCategory; name: string }[] = [
  { id: 'agile', name: 'Agile' },
  { id: 'product', name: 'Product' },
  { id: 'project', name: 'Project' },
  { id: 'ux', name: 'UX / UI' },
  { id: 'service', name: 'Service' },
  { id: 'strategy', name: 'Strategy' },
  { id: 'analysis', name: 'Analysis' },
  { id: 'workshops', name: 'Workshops' },
  { id: 'diagramming', name: 'Diagramming' },
]

function finalize(items: BoardItem[]): BoardItem[] {
  return updateConnectors(inferParents(items))
}

function heading(x: number, y: number, text: string, w = 540): BoardItem {
  return createBoardItem('text', x, y, { text, w, h: 48, fontSize: 28, bold: true })
}

function columnsTemplate(
  title: string,
  cols: { name: string; color: string; cards: string[]; status?: TaskStatus }[],
  colW = 260,
  colH = 440,
): BoardItem[] {
  const items: BoardItem[] = [heading(40, 20, title)]
  cols.forEach((col, i) => {
    const fx = 40 + i * (colW + 24)
    const fy = 90
    items.push(createBoardItem('frame', fx, fy, { w: colW, h: colH, text: col.name, color: '#ffffff' }))
    col.cards.forEach((card, ci) => {
      items.push(
        createBoardItem('note', fx + 20, fy + 24 + ci * 126, {
          w: colW - 40,
          h: 108,
          text: card,
          color: col.color,
          ...(col.status ? { task: { status: col.status } } : {}),
        }),
      )
    })
  })
  return finalize(items)
}

export const WHITEBOARD_TEMPLATES: TemplateDef[] = [
  {
    id: 'kanban',
    name: 'Kanban Board',
    category: 'agile',
    description: 'Track work across To do, In progress, Blocked, and Done with auto status sync.',
    keywords: ['agile', 'tasks', 'sprint', 'scrum', 'columns'],
    statusSync: true,
    build: () =>
      columnsTemplate('Kanban Board', [
        { name: 'To do', color: NOTE_COLORS[0], cards: ['Define scope & acceptance criteria', 'Prepare user interviews'], status: 'todo' },
        { name: 'In progress', color: NOTE_COLORS[2], cards: ['Build whiteboard canvas'], status: 'in_progress' },
        { name: 'Blocked', color: NOTE_COLORS[4], cards: ['Waiting on API credentials'], status: 'blocked' },
        { name: 'Done', color: NOTE_COLORS[1], cards: ['Project kickoff completed'], status: 'done' },
      ]),
  },
  {
    id: 'retro-start-stop',
    name: 'Start / Stop / Continue',
    category: 'agile',
    description: 'Classic sprint retrospective to align on team habits and improvements.',
    keywords: ['retrospective', 'sprint', 'feedback', 'team'],
    build: () =>
      columnsTemplate('Sprint Retrospective', [
        { name: 'Start doing', color: NOTE_COLORS[1], cards: ['Pair on complex PRs', 'Write release notes early'] },
        { name: 'Stop doing', color: NOTE_COLORS[4], cards: ['Late-day scope changes'] },
        { name: 'Continue doing', color: NOTE_COLORS[2], cards: ['Short daily stand-ups', 'Automated E2E checks'] },
      ]),
  },
  {
    id: 'sailboat',
    name: 'Sailboat Retrospective',
    category: 'agile',
    description: 'Explore tailwinds (strengths), anchors (blockers), islands (goals), and rocks (risks).',
    keywords: ['retro', 'risks', 'goals', 'wind', 'anchor'],
    build: () =>
      columnsTemplate('Sailboat Retrospective', [
        { name: 'Wind (Helps us)', color: NOTE_COLORS[1], cards: ['Fast CI feedback', 'Clear product goals'] },
        { name: 'Anchors (Slows us)', color: NOTE_COLORS[4], cards: ['Flaky staging data'] },
        { name: 'Rocks (Risks)', color: NOTE_COLORS[0], cards: ['Holiday capacity dip'] },
        { name: 'Island (Goal)', color: NOTE_COLORS[2], cards: ['Launch v2 smoothly'] },
      ]),
  },
  {
    id: 'user-story-map',
    name: 'User Story Map',
    category: 'agile',
    description: 'Map backbone activities across the top and prioritize releases underneath.',
    keywords: ['backlog', 'release', 'stories', 'mvp'],
    build: () => {
      const items: BoardItem[] = [heading(40, 20, 'User Story Map')]
      const steps = ['Discover', 'Sign Up', 'Create Board', 'Collaborate']
      steps.forEach((step, i) => {
        const x = 40 + i * 240
        items.push(createBoardItem('rect', x, 90, { w: 210, h: 64, text: step, color: '#dce5f7', bold: true }))
        items.push(createBoardItem('note', x, 180, { w: 210, h: 110, text: `MVP: Core ${step.toLowerCase()}`, color: NOTE_COLORS[0] }))
        items.push(createBoardItem('note', x, 310, { w: 210, h: 110, text: `Release 2: Enhance ${step.toLowerCase()}`, color: NOTE_COLORS[3] }))
      })
      return finalize(items)
    },
  },
  {
    id: 'roadmap-nnl',
    name: 'Now / Next / Later Roadmap',
    category: 'product',
    description: 'Outcome-focused product roadmap grouped by time horizon.',
    keywords: ['strategy', 'planning', 'quarters', 'product'],
    build: () =>
      columnsTemplate('Product Roadmap', [
        { name: 'Now', color: NOTE_COLORS[1], cards: ['Whiteboard mode', 'Export to SVG & PNG'] },
        { name: 'Next', color: NOTE_COLORS[2], cards: ['Template packs', 'Keyboard navigation polish'] },
        { name: 'Later', color: NOTE_COLORS[3], cards: ['Real-time cursors', 'Mobile touch gestures'] },
      ], 290, 420),
  },
  {
    id: 'impact-effort',
    name: 'Impact / Effort Matrix',
    category: 'product',
    description: '2x2 prioritization matrix to spot quick wins and big bets.',
    keywords: ['prioritization', '2x2', 'matrix', 'quadrant'],
    build: () => {
      const items: BoardItem[] = [
        heading(40, 20, 'Impact vs. Effort Matrix'),
        createBoardItem('frame', 40, 90, { w: 360, h: 270, text: 'Quick Wins (High Impact, Low Effort)', color: '#f0fdf4' }),
        createBoardItem('frame', 420, 90, { w: 360, h: 270, text: 'Big Bets (High Impact, High Effort)', color: '#eff6ff' }),
        createBoardItem('frame', 40, 380, { w: 360, h: 270, text: 'Fill-ins (Low Impact, Low Effort)', color: '#fefce8' }),
        createBoardItem('frame', 420, 380, { w: 360, h: 270, text: 'Avoid / Reconsider', color: '#fef2f2' }),
        createBoardItem('note', 70, 140, { w: 170, h: 120, text: 'Keyboard shortcut cheat sheet', color: NOTE_COLORS[1] }),
        createBoardItem('note', 450, 140, { w: 170, h: 120, text: 'Offline sync engine', color: NOTE_COLORS[2] }),
      ]
      return finalize(items)
    },
  },
  {
    id: 'gantt-timeline',
    name: 'Project Timeline',
    category: 'project',
    description: 'Milestone & task timeline with start/due dates and dependency connectors.',
    keywords: ['gantt', 'schedule', 'milestones', 'dates', 'dependencies'],
    build: () => {
      const today = new Date()
      const iso = (days: number) => {
        const d = new Date(today.getTime() + days * 86400_000)
        return d.toISOString().slice(0, 10)
      }
      const t1 = createBoardItem('rect', 80, 130, {
        w: 220,
        h: 72,
        text: 'Discovery & Spec',
        color: '#dce5f7',
        task: { status: 'done', assignee: 'Alex', startDate: iso(-5), dueDate: iso(0), priority: 'high' },
      })
      const t2 = createBoardItem('rect', 340, 220, {
        w: 260,
        h: 72,
        text: 'Core Implementation',
        color: '#f6e7a4',
        task: { status: 'in_progress', assignee: 'Sam', startDate: iso(1), dueDate: iso(8), priority: 'urgent' },
      })
      const t3 = createBoardItem('rect', 640, 310, {
        w: 220,
        h: 72,
        text: 'QA & Launch',
        color: '#d9e9d2',
        task: { status: 'todo', assignee: 'Pat', startDate: iso(9), dueDate: iso(14), priority: 'high' },
      })
      const c1 = createBoardItem('arrow', 0, 0, { startId: t1.id, endId: t2.id, lineType: 'elbow', dependency: 'blocks' })
      const c2 = createBoardItem('arrow', 0, 0, { startId: t2.id, endId: t3.id, lineType: 'elbow', dependency: 'blocks' })
      return finalize([
        createBoardItem('frame', 40, 80, { w: 880, h: 360, text: 'Release Timeline', color: '#ffffff' }),
        t1,
        t2,
        t3,
        c1,
        c2,
      ])
    },
  },
  {
    id: 'raci-table',
    name: 'RACI Matrix',
    category: 'project',
    description: 'Clarify Responsible, Accountable, Consulted, and Informed roles.',
    keywords: ['roles', 'table', 'responsibility', 'governance'],
    build: () =>
      finalize([
        heading(40, 20, 'RACI Matrix'),
        createBoardItem('table', 40, 90, {
          w: 640,
          h: 220,
          cells: [
            ['Deliverable', 'PM', 'Design', 'Engineering', 'QA'],
            ['Product Spec', 'A / R', 'C', 'C', 'I'],
            ['UI Prototype', 'A', 'R', 'C', 'I'],
            ['Implementation', 'I', 'C', 'A / R', 'C'],
            ['Release Sign-off', 'A', 'C', 'C', 'R'],
          ],
        }),
      ]),
  },
  {
    id: 'empathy-map',
    name: 'Empathy Map',
    category: 'ux',
    description: 'Capture what users Say, Think, Do, and Feel around a core persona.',
    keywords: ['ux', 'research', 'persona', 'interviews'],
    build: () => {
      const items: BoardItem[] = [
        heading(40, 20, 'User Empathy Map'),
        createBoardItem('frame', 40, 90, { w: 340, h: 250, text: 'Says', color: '#ffffff' }),
        createBoardItem('frame', 400, 90, { w: 340, h: 250, text: 'Thinks', color: '#ffffff' }),
        createBoardItem('frame', 40, 360, { w: 340, h: 250, text: 'Does', color: '#ffffff' }),
        createBoardItem('frame', 400, 360, { w: 340, h: 250, text: 'Feels', color: '#ffffff' }),
        createBoardItem('ellipse', 320, 290, { w: 140, h: 110, text: 'Persona', color: '#eadcf0', bold: true }),
        createBoardItem('note', 70, 140, { w: 180, h: 110, text: '"I just want to share a quick diagram"', color: NOTE_COLORS[0] }),
        createBoardItem('note', 460, 140, { w: 180, h: 110, text: 'Wants zero setup friction', color: NOTE_COLORS[2] }),
      ]
      return finalize(items)
    },
  },
  {
    id: 'wireframe-web',
    name: 'Desktop Wireframe',
    category: 'ux',
    description: 'Low-fidelity landing page wireframe ready for rapid UI sketching.',
    keywords: ['ui', 'mockup', 'layout', 'web', 'screen'],
    build: () => {
      const frame = createBoardItem('frame', 40, 60, { w: 860, h: 560, text: 'Desktop Page Wireframe', color: '#ffffff' })
      return finalize([
        frame,
        createBoardItem('shape', 70, 90, { shapeKind: 'browser', w: 800, h: 490, color: '#f8fafc', strokeColor: '#64748b' }),
        createBoardItem('text', 110, 150, { w: 420, h: 48, text: 'Hero Headline Goes Here', fontSize: 28, bold: true }),
        createBoardItem('shape', 110, 220, { shapeKind: 'wf-button', w: 160, h: 44, text: 'Get Started', color: '#dce5f7', strokeColor: '#2563eb' }),
        createBoardItem('shape', 520, 140, { shapeKind: 'wf-image', w: 310, h: 180, text: 'Hero Illustration', color: '#e2e8f0' }),
        createBoardItem('shape', 110, 360, { shapeKind: 'wf-card', w: 220, h: 170, text: 'Feature 1', color: '#ffffff' }),
        createBoardItem('shape', 355, 360, { shapeKind: 'wf-card', w: 220, h: 170, text: 'Feature 2', color: '#ffffff' }),
        createBoardItem('shape', 600, 360, { shapeKind: 'wf-card', w: 220, h: 170, text: 'Feature 3', color: '#ffffff' }),
      ])
    },
  },
  {
    id: 'customer-journey',
    name: 'Customer Journey Map',
    category: 'service',
    description: 'Map customer stages, touchpoints, emotions, and pain points.',
    keywords: ['service', 'blueprint', 'experience', 'stages'],
    build: () =>
      columnsTemplate('Customer Journey Map', [
        { name: '1. Awareness', color: NOTE_COLORS[2], cards: ['Discovers link from colleague', 'Pain point: unclear value prop'] },
        { name: '2. Onboarding', color: NOTE_COLORS[0], cards: ['Creates first board in 10s', 'Tries a starter template'] },
        { name: '3. Active Use', color: NOTE_COLORS[1], cards: ['Runs team workshop', 'Exports PNG & SVG'] },
      ], 270, 400),
  },
  {
    id: 'swot',
    name: 'SWOT Analysis',
    category: 'strategy',
    description: 'Evaluate Strengths, Weaknesses, Opportunities, and Threats.',
    keywords: ['strategy', 'planning', 'business', 'quadrant'],
    build: () => {
      const items: BoardItem[] = [
        heading(40, 20, 'SWOT Analysis'),
        createBoardItem('frame', 40, 90, { w: 350, h: 250, text: 'Strengths', color: '#f0fdf4' }),
        createBoardItem('frame', 410, 90, { w: 350, h: 250, text: 'Weaknesses', color: '#fef2f2' }),
        createBoardItem('frame', 40, 360, { w: 350, h: 250, text: 'Opportunities', color: '#eff6ff' }),
        createBoardItem('frame', 410, 360, { w: 350, h: 250, text: 'Threats', color: '#fefce8' }),
        createBoardItem('note', 70, 140, { w: 180, h: 110, text: 'Zero-login friction', color: NOTE_COLORS[1] }),
        createBoardItem('note', 440, 140, { w: 180, h: 110, text: '1 MB board cap', color: NOTE_COLORS[4] }),
        createBoardItem('note', 70, 410, { w: 180, h: 110, text: 'Unified docs + sheets + board', color: NOTE_COLORS[2] }),
        createBoardItem('note', 440, 410, { w: 180, h: 110, text: 'Crowded whiteboard market', color: NOTE_COLORS[0] }),
      ]
      return finalize(items)
    },
  },
  {
    id: 'bmc',
    name: 'Business Model Canvas',
    category: 'strategy',
    description: 'All nine strategic building blocks laid out on a single visual canvas.',
    keywords: ['lean', 'startup', 'value proposition', 'revenue'],
    build: () => {
      const blocks: [string, number, number, number, number][] = [
        ['Key Partners', 40, 90, 210, 320],
        ['Key Activities', 260, 90, 210, 155],
        ['Key Resources', 260, 255, 210, 155],
        ['Value Propositions', 480, 90, 220, 320],
        ['Customer Relationships', 710, 90, 210, 155],
        ['Channels', 710, 255, 210, 155],
        ['Customer Segments', 930, 90, 210, 320],
        ['Cost Structure', 40, 425, 545, 160],
        ['Revenue Streams', 595, 425, 545, 160],
      ]
      return finalize([
        heading(40, 20, 'Business Model Canvas'),
        ...blocks.map(([text, x, y, w, h]) => createBoardItem('frame', x, y, { w, h, text, color: '#ffffff' })),
      ])
    },
  },
  {
    id: 'five-whys',
    name: '5 Whys Root Cause',
    category: 'analysis',
    description: 'Trace a problem down to its root cause in five connected steps.',
    keywords: ['root cause', 'incident', 'postmortem', 'analysis'],
    build: () => {
      const items: BoardItem[] = [heading(40, 20, '5 Whys Analysis')]
      const labels = ['Problem Statement', 'Why #1', 'Why #2', 'Why #3', 'Why #4', 'Root Cause (Why #5)']
      const boxes: BoardItem[] = labels.map((label, i) =>
        createBoardItem('rect', 40 + i * 215, 140, {
          w: 180,
          h: 110,
          text: label,
          color: i === 0 ? NOTE_COLORS[4] : i === 5 ? NOTE_COLORS[1] : NOTE_COLORS[0],
        }),
      )
      items.push(...boxes)
      for (let i = 0; i < boxes.length - 1; i++) {
        items.push(createBoardItem('arrow', 0, 0, { startId: boxes[i].id, endId: boxes[i + 1].id, endCap: 'arrow' }))
      }
      return finalize(items)
    },
  },
  {
    id: 'brainstorm',
    name: 'Brainstorming Session',
    category: 'workshops',
    description: 'Open ideation wall with prompts, sticky notes, and a dot-voting area.',
    keywords: ['ideation', 'workshop', 'sticky notes', 'facilitation'],
    build: () =>
      finalize([
        heading(60, 40, 'Brainstorming Session'),
        createBoardItem('text', 60, 96, { w: 560, h: 36, text: 'Add one idea per sticky note, cluster themes, then vote.', fontSize: 15 }),
        createBoardItem('note', 60, 160, { text: 'What if we simplified onboarding to 1 click?', color: NOTE_COLORS[0] }),
        createBoardItem('note', 284, 160, { text: 'Add keyboard-first mind maps', color: NOTE_COLORS[1] }),
        createBoardItem('note', 508, 160, { text: 'Export clean SVG for docs', color: NOTE_COLORS[2] }),
        createBoardItem('note', 732, 160, { text: 'Built-in workshop timer & dot voting', color: NOTE_COLORS[3] }),
      ]),
  },
  {
    id: 'pitch-deck',
    name: 'Presentation Deck (16:9)',
    category: 'workshops',
    description: 'Three 16:9 slides ready for Frame Presentation Mode.',
    keywords: ['slides', 'presentation', 'deck', '16:9'],
    build: () =>
      finalize([
        createBoardItem('frame', 40, 40, { w: 960, h: 540, text: 'Slide 1: Cover', frameFormat: '16:9', agendaMinutes: 2 }),
        createBoardItem('text', 120, 220, { w: 720, h: 72, text: 'Project Vision & Strategy', fontSize: 42, bold: true }),
        createBoardItem('text', 120, 300, { w: 620, h: 42, text: 'Press Present in the Frames panel to walk through slides.', fontSize: 18 }),
        createBoardItem('frame', 1080, 40, { w: 960, h: 540, text: 'Slide 2: Problem & Opportunity', frameFormat: '16:9', agendaMinutes: 5 }),
        createBoardItem('text', 1140, 100, { w: 640, h: 54, text: 'Problem & Opportunity', fontSize: 32, bold: true }),
        createBoardItem('note', 1140, 200, { w: 260, h: 180, text: 'Key insight #1', color: NOTE_COLORS[0] }),
        createBoardItem('note', 1430, 200, { w: 260, h: 180, text: 'Key insight #2', color: NOTE_COLORS[2] }),
        createBoardItem('frame', 2120, 40, { w: 960, h: 540, text: 'Slide 3: Next Steps', frameFormat: '16:9', agendaMinutes: 3 }),
        createBoardItem('text', 2180, 100, { w: 640, h: 54, text: 'Next Steps & Owners', fontSize: 32, bold: true }),
      ]),
  },
  {
    id: 'mind-map',
    name: 'Mind Map',
    category: 'diagramming',
    description: 'Hierarchical mind map with curved branches and auto-layout.',
    keywords: ['tree', 'hierarchy', 'ideas', 'branches'],
    build: () => {
      const root = createBoardItem('mind', 120, 220, {
        w: 210,
        h: 72,
        text: 'Central Topic',
        color: NOTE_COLORS[1],
        bold: true,
        fontSize: 20,
        mind: { parent: null, direction: 'right', line: 'curved', order: 0 },
      })
      const branches = ['Research', 'Architecture', 'Design', 'Launch']
      const kids = branches.map((text, i) =>
        createBoardItem('mind', 410, 80 + i * 100, {
          w: 180,
          h: 58,
          text,
          color: NOTE_COLORS[i % (NOTE_COLORS.length - 1)],
          mind: { parent: root.id, direction: 'right', line: 'curved', order: i + 1 },
        }),
      )
      return [root, ...kids]
    },
  },
  {
    id: 'system-arch',
    name: 'System Architecture',
    category: 'diagramming',
    description: 'Web client, cloud gateway, backend services, queue, and database.',
    keywords: ['cloud', 'architecture', 'backend', 'api', 'database', 'diagram'],
    build: () => {
      const client = createBoardItem('shape', 60, 180, { shapeKind: 'browser', w: 190, h: 130, text: 'Web App', color: '#dce5f7', strokeColor: '#2563eb' })
      const cloud = createBoardItem('shape', 330, 185, { shapeKind: 'cloud', w: 180, h: 120, text: 'API Gateway', color: '#f8fafc', strokeColor: '#475569' })
      const server = createBoardItem('shape', 590, 110, { shapeKind: 'server', w: 160, h: 120, text: 'App Service', color: '#d9e9d2', strokeColor: '#16a34a' })
      const queue = createBoardItem('shape', 590, 280, { shapeKind: 'queue', w: 170, h: 80, text: 'Event Queue', color: '#f6e7a4', strokeColor: '#d97706' })
      const db = createBoardItem('shape', 830, 175, { shapeKind: 'database', w: 140, h: 130, text: 'Primary DB', color: '#eadcf0', strokeColor: '#7c3aed' })
      return finalize([
        heading(60, 30, 'System Architecture'),
        client,
        cloud,
        server,
        queue,
        db,
        createBoardItem('arrow', 0, 0, { startId: client.id, endId: cloud.id, lineType: 'elbow', text: 'HTTPS' }),
        createBoardItem('arrow', 0, 0, { startId: cloud.id, endId: server.id, lineType: 'elbow' }),
        createBoardItem('arrow', 0, 0, { startId: cloud.id, endId: queue.id, lineType: 'elbow', strokeStyle: 'dashed' }),
        createBoardItem('arrow', 0, 0, { startId: server.id, endId: db.id, lineType: 'elbow', endCap: 'crowfoot' }),
      ])
    },
  },
  {
    id: 'bpmn-flow',
    name: 'BPMN Process Flow',
    category: 'diagramming',
    description: 'Start event, tasks, exclusive gateway, and end event using BPMN notation.',
    keywords: ['process', 'workflow', 'bpmn', 'flowchart', 'gateway'],
    build: () => {
      const start = createBoardItem('shape', 60, 195, { shapeKind: 'bpmn-start', w: 68, h: 68, text: 'Start', color: '#d9e9d2', strokeColor: '#16a34a' })
      const review = createBoardItem('shape', 200, 180, { shapeKind: 'rounded-rect', w: 170, h: 96, text: 'Review Request', color: '#dce5f7', strokeColor: '#2563eb' })
      const gw = createBoardItem('shape', 440, 180, { shapeKind: 'bpmn-gateway-xor', w: 96, h: 96, text: 'Approved?', color: '#f6e7a4', strokeColor: '#d97706' })
      const ship = createBoardItem('shape', 610, 110, { shapeKind: 'rounded-rect', w: 170, h: 86, text: 'Fulfill Order', color: '#d9e9d2', strokeColor: '#16a34a' })
      const reject = createBoardItem('shape', 610, 260, { shapeKind: 'rounded-rect', w: 170, h: 86, text: 'Notify Requester', color: '#f3d6c8', strokeColor: '#dc2626' })
      const end = createBoardItem('shape', 860, 195, { shapeKind: 'bpmn-end', w: 68, h: 68, text: 'End', color: '#f3d6c8', strokeColor: '#dc2626' })
      return finalize([
        heading(60, 30, 'BPMN Process Flow'),
        start,
        review,
        gw,
        ship,
        reject,
        end,
        createBoardItem('arrow', 0, 0, { startId: start.id, endId: review.id, endCap: 'triangle' }),
        createBoardItem('arrow', 0, 0, { startId: review.id, endId: gw.id, endCap: 'triangle' }),
        createBoardItem('arrow', 0, 0, { startId: gw.id, endId: ship.id, lineType: 'elbow', text: 'Yes', endCap: 'triangle' }),
        createBoardItem('arrow', 0, 0, { startId: gw.id, endId: reject.id, lineType: 'elbow', text: 'No', endCap: 'triangle' }),
        createBoardItem('arrow', 0, 0, { startId: ship.id, endId: end.id, lineType: 'elbow', endCap: 'triangle' }),
        createBoardItem('arrow', 0, 0, { startId: reject.id, endId: end.id, lineType: 'elbow', endCap: 'triangle' }),
      ])
    },
  },
]

export interface ComponentBlockDef {
  id: string
  name: string
  category: 'Facilitation' | 'Diagram' | 'Wireframe'
  build: () => BoardItem[]
}

export const COMPONENT_BLOCKS: ComponentBlockDef[] = [
  {
    id: 'parking-lot',
    name: 'Parking Lot',
    category: 'Facilitation',
    build: () => {
      const gid = boardUid()
      return finalize([
        createBoardItem('frame', 0, 0, { w: 320, h: 280, text: 'Parking Lot', color: '#fefce8', groupId: gid }),
        createBoardItem('note', 24, 32, { w: 260, h: 96, text: 'Topics to revisit after the session', color: NOTE_COLORS[0], groupId: gid }),
      ])
    },
  },
  {
    id: 'hmw-pack',
    name: 'How Might We? Cluster',
    category: 'Facilitation',
    build: () => {
      const gid = boardUid()
      return [
        createBoardItem('text', 0, 0, { w: 340, h: 36, text: 'How might we…', fontSize: 22, bold: true, groupId: gid }),
        createBoardItem('note', 0, 48, { w: 180, h: 140, text: 'HMW reduce friction?', color: NOTE_COLORS[0], groupId: gid }),
        createBoardItem('note', 200, 48, { w: 180, h: 140, text: 'HMW delight teams?', color: NOTE_COLORS[2], groupId: gid }),
      ]
    },
  },
  {
    id: 'decision-branch',
    name: 'Decision Branch',
    category: 'Diagram',
    build: () => {
      const d = createBoardItem('shape', 0, 60, { shapeKind: 'diamond', w: 140, h: 110, text: 'Condition?', color: NOTE_COLORS[0] })
      const yes = createBoardItem('rect', 220, 0, { w: 160, h: 80, text: 'Path A', color: NOTE_COLORS[1] })
      const no = createBoardItem('rect', 220, 140, { w: 160, h: 80, text: 'Path B', color: NOTE_COLORS[4] })
      return finalize([
        d,
        yes,
        no,
        createBoardItem('arrow', 0, 0, { startId: d.id, endId: yes.id, lineType: 'elbow', text: 'Yes' }),
        createBoardItem('arrow', 0, 0, { startId: d.id, endId: no.id, lineType: 'elbow', text: 'No' }),
      ])
    },
  },
  {
    id: 'uml-class-block',
    name: 'UML Entity Card',
    category: 'Diagram',
    build: () => [
      createBoardItem('shape', 0, 0, {
        shapeKind: 'uml-class',
        w: 210,
        h: 150,
        text: 'User\n+ id: string\n+ email: string\n+ save()',
        color: '#ffffff',
        strokeColor: '#334155',
        verticalAlign: 'top',
        textAlign: 'left',
        fontFamily: 'mono',
        fontSize: 13,
      }),
    ],
  },
  {
    id: 'login-form',
    name: 'Login Form Wireframe',
    category: 'Wireframe',
    build: () => {
      const gid = boardUid()
      return [
        createBoardItem('shape', 0, 0, { shapeKind: 'wf-card', w: 280, h: 250, text: 'Sign In', color: '#ffffff', strokeColor: '#64748b', verticalAlign: 'top', groupId: gid }),
        createBoardItem('shape', 24, 64, { shapeKind: 'wf-input', w: 232, h: 40, text: 'Email address', color: '#f8fafc', strokeColor: '#94a3b8', textAlign: 'left', groupId: gid }),
        createBoardItem('shape', 24, 118, { shapeKind: 'wf-input', w: 232, h: 40, text: 'Password', color: '#f8fafc', strokeColor: '#94a3b8', textAlign: 'left', groupId: gid }),
        createBoardItem('shape', 24, 178, { shapeKind: 'wf-button', w: 232, h: 42, text: 'Continue', color: '#dce5f7', strokeColor: '#2563eb', bold: true, groupId: gid }),
      ]
    },
  },
]

export const STICKERS: { id: string; emoji: string; label: string }[] = [
  { id: 'thumbs-up', emoji: '👍', label: 'Thumbs up' },
  { id: 'heart', emoji: '❤️', label: 'Love' },
  { id: 'star', emoji: '⭐', label: 'Star' },
  { id: 'idea', emoji: '💡', label: 'Idea' },
  { id: 'check', emoji: '✅', label: 'Done' },
  { id: 'warning', emoji: '⚠️', label: 'Warning' },
  { id: 'question', emoji: '❓', label: 'Question' },
  { id: 'rocket', emoji: '🚀', label: 'Launch' },
  { id: 'fire', emoji: '🔥', label: 'Hot' },
  { id: 'target', emoji: '🎯', label: 'Goal' },
  { id: 'pin', emoji: '📌', label: 'Pin' },
  { id: 'trophy', emoji: '🏆', label: 'Win' },
]

export function searchTemplates(query: string, category: TemplateCategory | '' = ''): TemplateDef[] {
  const q = query.trim().toLowerCase()
  return WHITEBOARD_TEMPLATES.filter((t) => {
    if (category && t.category !== category) return false
    if (!q) return true
    return (
      t.name.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q) ||
      t.keywords.some((k) => k.toLowerCase().includes(q))
    )
  })
}
