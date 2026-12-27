import { useMemo, useRef, useState } from 'react'
import {
  Briefcase,
  Building2,
  Cake,
  Copy,
  Download,
  Edit3,
  Heart,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  Star,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { ModalSheet, StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { downloadTextFile, todayIso, uid } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState } from '@/lib/use-app-state'
import { cn } from '@/lib/utils'

type ContactGroup = 'Work' | 'Clients' | 'Personal'
type FilterGroup = 'All' | 'Favorites' | ContactGroup

interface Contact {
  id: string
  firstName: string
  lastName: string
  email: string
  phone: string
  company: string
  role: string
  group: ContactGroup
  favorite: boolean
  birthday: string
  address: string
  notes: string
  createdAt: string
}

type ContactDraft = Omit<Contact, 'id' | 'createdAt'>

const EMPTY_DRAFT: ContactDraft = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  company: '',
  role: '',
  group: 'Work',
  favorite: false,
  birthday: '',
  address: '',
  notes: '',
}

const INITIAL_CONTACTS: Contact[] = [
  {
    id: 'cnt_1',
    firstName: 'Maya',
    lastName: 'Lin',
    email: 'maya@northstar.studio',
    phone: '+1 (415) 555-0142',
    company: 'Northstar Studio',
    role: 'Principal Product Designer',
    group: 'Work',
    favorite: true,
    birthday: '1991-04-18',
    address: '548 Market St, San Francisco, CA',
    notes: 'Leads design systems and accessibility reviews.',
    createdAt: todayIso(),
  },
  {
    id: 'cnt_2',
    firstName: 'Claire',
    lastName: 'Bennett',
    email: 'claire@acme-ventures.io',
    phone: '+1 (212) 555-0198',
    company: 'Acme Ventures',
    role: 'VP of Operations',
    group: 'Clients',
    favorite: true,
    birthday: '1986-09-03',
    address: '350 Fifth Ave, New York, NY',
    notes: 'Primary sponsor for Q3 60-seat enterprise expansion.',
    createdAt: todayIso(),
  },
  {
    id: 'cnt_3',
    firstName: 'Devon',
    lastName: 'Brooks',
    email: 'devon@northstar.studio',
    phone: '+1 (206) 555-0174',
    company: 'Northstar Studio',
    role: 'Staff Infrastructure Engineer',
    group: 'Work',
    favorite: false,
    birthday: '1989-11-22',
    address: '400 Pine St, Seattle, WA',
    notes: 'Owns NeonDB migrations, edge workers, and observability.',
    createdAt: todayIso(),
  },
  {
    id: 'cnt_4',
    firstName: 'Jordan',
    lastName: 'Patel',
    email: 'jordan@brightlabs.co',
    phone: '+1 (512) 555-0163',
    company: 'BrightLabs',
    role: 'Co-Founder & CTO',
    group: 'Clients',
    favorite: false,
    birthday: '1990-07-12',
    address: '600 Congress Ave, Austin, TX',
    notes: 'Signed NDA in March; evaluating workspace API integration.',
    createdAt: todayIso(),
  },
  {
    id: 'cnt_5',
    firstName: 'Elena',
    lastName: 'Vance',
    email: 'elena.vance@example.com',
    phone: '+1 (310) 555-0129',
    company: 'Independent',
    role: 'Photographer',
    group: 'Personal',
    favorite: true,
    birthday: '1993-02-27',
    address: '1240 Abbot Kinney Blvd, Venice, CA',
    notes: 'Met at Design Week; loves pour-over coffee and trail running.',
    createdAt: todayIso(),
  },
]

const GROUP_FILTERS: ReadonlyArray<{
  id: FilterGroup
  label: string
  icon: typeof Users
}> = [
  { id: 'All', label: 'All Contacts', icon: Users },
  { id: 'Favorites', label: 'Favorites', icon: Star },
  { id: 'Work', label: 'Work', icon: Briefcase },
  { id: 'Clients', label: 'Clients', icon: Building2 },
  { id: 'Personal', label: 'Personal', icon: Heart },
]

function fullNameOf(c: Pick<Contact, 'firstName' | 'lastName'>): string {
  return `${c.firstName} ${c.lastName}`.trim() || 'Unnamed Contact'
}

function initialsOf(c: Pick<Contact, 'firstName' | 'lastName'>): string {
  const a = c.firstName.trim()[0] ?? ''
  const b = c.lastName.trim()[0] ?? ''
  return (a + b || a || '?').toUpperCase()
}

function escapeVcard(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;')
}

function unescapeVcard(value: string): string {
  return value
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
}

function contactToVcard(c: Contact): string {
  const lines: string[] = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${escapeVcard(c.lastName)};${escapeVcard(c.firstName)};;;`,
    `FN:${escapeVcard(fullNameOf(c))}`,
  ]
  if (c.company) lines.push(`ORG:${escapeVcard(c.company)}`)
  if (c.role) lines.push(`TITLE:${escapeVcard(c.role)}`)
  if (c.phone) lines.push(`TEL;TYPE=CELL:${escapeVcard(c.phone)}`)
  if (c.email) lines.push(`EMAIL;TYPE=INTERNET:${escapeVcard(c.email)}`)
  if (c.birthday) lines.push(`BDAY:${escapeVcard(c.birthday)}`)
  if (c.address) lines.push(`ADR;TYPE=HOME:;;${escapeVcard(c.address)};;;;`)
  lines.push(`CATEGORIES:${escapeVcard(c.group)}`)
  if (c.notes) lines.push(`NOTE:${escapeVcard(c.notes)}`)
  lines.push('END:VCARD')
  return lines.join('\r\n')
}

function parseVcards(raw: string): Contact[] {
  // Unfold RFC 6350 folded lines (CRLF/LF followed by space or tab)
  const unfolded = raw.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '')
  const blocks = unfolded.split(/BEGIN:VCARD/i).slice(1)
  const imported: Contact[] = []

  for (const block of blocks) {
    const endIdx = block.search(/END:VCARD/i)
    const body = endIdx >= 0 ? block.slice(0, endIdx) : block
    const lines = body.split(/\r?\n/).filter((l) => l.trim().length > 0)

    let firstName = ''
    let lastName = ''
    let fn = ''
    let email = ''
    let phone = ''
    let company = ''
    let role = ''
    let birthday = ''
    let address = ''
    let notes = ''
    let group: ContactGroup = 'Personal'

    for (const line of lines) {
      const colonIdx = line.indexOf(':')
      if (colonIdx === -1) continue
      const rawKey = line.slice(0, colonIdx).trim()
      const rawVal = line.slice(colonIdx + 1).trim()
      // Strip group prefix like ITEM1.EMAIL and parameters like ;TYPE=WORK
      const baseKey = (rawKey.split(';')[0] ?? '').split('.').pop()?.toUpperCase() ?? ''

      switch (baseKey) {
        case 'FN':
          fn = unescapeVcard(rawVal)
          break
        case 'N': {
          const parts = rawVal.split(';')
          lastName = unescapeVcard(parts[0] ?? '').trim()
          firstName = unescapeVcard(parts[1] ?? '').trim()
          break
        }
        case 'EMAIL':
          if (!email) email = unescapeVcard(rawVal)
          break
        case 'TEL':
          if (!phone) phone = unescapeVcard(rawVal)
          break
        case 'ORG':
          company = unescapeVcard(rawVal.split(';')[0] ?? '')
          break
        case 'TITLE':
          role = unescapeVcard(rawVal)
          break
        case 'BDAY': {
          const clean = rawVal.replace(/[^0-9-]/g, '')
          if (/^\d{8}$/.test(clean)) {
            birthday = `${clean.slice(0, 4)}-${clean.slice(4, 6)}-${clean.slice(6, 8)}`
          } else {
            birthday = clean.slice(0, 10)
          }
          break
        }
        case 'ADR': {
          const adrParts = rawVal
            .split(';')
            .map((p) => unescapeVcard(p).trim())
            .filter(Boolean)
          if (!address && adrParts.length > 0) address = adrParts.join(', ')
          break
        }
        case 'NOTE':
          notes = unescapeVcard(rawVal)
          break
        case 'CATEGORIES': {
          const lower = rawVal.toLowerCase()
          if (lower.includes('client')) group = 'Clients'
          else if (lower.includes('work')) group = 'Work'
          else group = 'Personal'
          break
        }
        default:
          break
      }
    }

    if (!firstName && !lastName && fn) {
      const bits = fn.trim().split(/\s+/)
      firstName = bits[0] ?? ''
      lastName = bits.slice(1).join(' ')
    }

    if (firstName || lastName || email || phone) {
      imported.push({
        id: uid('cnt'),
        firstName: firstName || email.split('@')[0] || 'Contact',
        lastName,
        email,
        phone,
        company,
        role,
        group,
        favorite: false,
        birthday,
        address,
        notes,
        createdAt: todayIso(),
      })
    }
  }

  return imported
}

export default function ContactsApp() {
  const [contacts, setContacts] = useAppState<Contact[]>(
    'contacts',
    'directory',
    INITIAL_CONTACTS,
  )
  const [activeGroup, setActiveGroup] = useState<FilterGroup>('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>('cnt_1')
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState<ContactDraft>(EMPTY_DRAFT)

  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const groupCounts = useMemo(() => {
    const counts: Record<FilterGroup, number> = {
      All: contacts.length,
      Favorites: 0,
      Work: 0,
      Clients: 0,
      Personal: 0,
    }
    for (const c of contacts) {
      if (c.favorite) counts.Favorites += 1
      counts[c.group] += 1
    }
    return counts
  }, [contacts])

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return contacts
      .filter((c) => {
        if (activeGroup === 'Favorites' && !c.favorite) return false
        if (activeGroup !== 'All' && activeGroup !== 'Favorites' && c.group !== activeGroup) {
          return false
        }
        if (!q) return true
        return (
          fullNameOf(c).toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          c.company.toLowerCase().includes(q) ||
          c.role.toLowerCase().includes(q) ||
          c.notes.toLowerCase().includes(q)
        )
      })
      .sort((a, b) => fullNameOf(a).localeCompare(fullNameOf(b)))
  }, [contacts, activeGroup, searchQuery])

  const selectedContact = useMemo(
    () => contacts.find((c) => c.id === selectedId) ?? filteredContacts[0] ?? null,
    [contacts, selectedId, filteredContacts],
  )

  const openAddModal = () => {
    setEditingId(null)
    setDraft({
      ...EMPTY_DRAFT,
      group:
        activeGroup === 'Work' || activeGroup === 'Clients' || activeGroup === 'Personal'
          ? activeGroup
          : 'Work',
    })
    setModalOpen(true)
  }

  const openEditModal = (contact: Contact) => {
    setEditingId(contact.id)
    setDraft({
      firstName: contact.firstName,
      lastName: contact.lastName,
      email: contact.email,
      phone: contact.phone,
      company: contact.company,
      role: contact.role,
      group: contact.group,
      favorite: contact.favorite,
      birthday: contact.birthday,
      address: contact.address,
      notes: contact.notes,
    })
    setModalOpen(true)
  }

  const handleSaveContact = (e: React.FormEvent) => {
    e.preventDefault()
    if (!draft.firstName.trim() && !draft.lastName.trim()) {
      toast.error('Please enter at least a first or last name')
      return
    }

    if (editingId) {
      setContacts((prev) =>
        prev.map((c) =>
          c.id === editingId
            ? {
                ...c,
                ...draft,
                firstName: draft.firstName.trim(),
                lastName: draft.lastName.trim(),
              }
            : c,
        ),
      )
      toast.success('Contact updated')
    } else {
      const created: Contact = {
        id: uid('cnt'),
        ...draft,
        firstName: draft.firstName.trim(),
        lastName: draft.lastName.trim(),
        createdAt: todayIso(),
      }
      setContacts((prev) => [created, ...prev])
      setSelectedId(created.id)
      toast.success(`Added ${fullNameOf(created)}`)
    }

    setModalOpen(false)
    setEditingId(null)
  }

  const toggleFavorite = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation()
    setContacts((prev) => prev.map((c) => (c.id === id ? { ...c, favorite: !c.favorite } : c)))
  }

  const handleDeleteContact = (contact: Contact) => {
    setContacts((prev) => prev.filter((c) => c.id !== contact.id))
    if (selectedId === contact.id) setSelectedId(null)
    toast(`Deleted ${fullNameOf(contact)}`)
  }

  const handleExportAllVcf = () => {
    const list = filteredContacts.length > 0 ? filteredContacts : contacts
    if (list.length === 0) {
      toast.error('No contacts to export')
      return
    }
    const vcf = list.map(contactToVcard).join('\r\n')
    downloadTextFile(`pad-contacts-${todayIso()}.vcf`, vcf, 'text/vcard;charset=utf-8')
    toast.success(`Exported ${list.length} contact${list.length === 1 ? '' : 's'} as .vcf`)
  }

  const handleExportSingleVcf = (contact: Contact) => {
    const slug = fullNameOf(contact).toLowerCase().replace(/[^a-z0-9]+/g, '-')
    downloadTextFile(`${slug || 'contact'}.vcf`, contactToVcard(contact), 'text/vcard;charset=utf-8')
    toast.success(`Exported ${fullNameOf(contact)}.vcf`)
  }

  const handleImportVcfFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    try {
      const text = await file.text()
      const parsed = parseVcards(text)
      if (parsed.length === 0) {
        toast.error('No valid vCard entries found in that file')
        return
      }
      setContacts((prev) => [...parsed, ...prev])
      setSelectedId(parsed[0]?.id ?? null)
      toast.success(`Imported ${parsed.length} contact${parsed.length === 1 ? '' : 's'} from vCard`)
    } catch {
      toast.error('Failed to read vCard file')
    }
  }

  const copyField = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      toast.success(`Copied ${label}`)
    } catch {
      toast.error('Clipboard unavailable')
    }
  }

  return (
    <WorkspaceFrame
      title="Contacts"
      subtitle="Directory with groups, favorites, and standard vCard (.vcf) import & export"
      actions={
        <>
          <input
            ref={fileInputRef}
            type="file"
            accept=".vcf,text/vcard"
            className="hidden"
            onChange={(e) => void handleImportVcfFile(e)}
          />
          <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
            <Upload className="size-4" />
            Import .vcf
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportAllVcf}>
            <Download className="size-4" />
            Export .vcf
          </Button>
          <Button size="sm" onClick={openAddModal}>
            <UserPlus className="size-4" />
            Add Contact
          </Button>
        </>
      }
    >
      <div className="grid min-h-[580px] flex-1 overflow-hidden rounded-xl border bg-card lg:grid-cols-12">
        {/* Group Filter Sidebar */}
        <aside className="flex flex-col gap-1 border-b bg-muted/20 p-3 lg:col-span-2 lg:border-r lg:border-b-0">
          {GROUP_FILTERS.map(({ id, label, icon: Icon }) => {
            const active = activeGroup === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveGroup(id)}
                className={cn(
                  'flex items-center justify-between rounded-lg px-2.5 py-2 text-sm transition-colors',
                  active
                    ? 'bg-primary text-primary-foreground font-medium'
                    : 'text-foreground/80 hover:bg-muted',
                )}
              >
                <span className="flex items-center gap-2 truncate">
                  <Icon className="size-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </span>
                <span
                  className={cn(
                    'text-xs',
                    active ? 'text-primary-foreground/80' : 'text-muted-foreground',
                  )}
                >
                  {groupCounts[id]}
                </span>
              </button>
            )
          })}
        </aside>

        {/* Contact List */}
        <section className="flex flex-col border-b lg:col-span-4 lg:border-r lg:border-b-0">
          <div className="border-b p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, company, email..."
                className="pl-8"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery('')}
                  className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 divide-y overflow-y-auto">
            {filteredContacts.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-4 py-16 text-center text-sm text-muted-foreground">
                <Users className="mb-2 size-8 opacity-40" />
                No contacts found
                <Button variant="outline" size="sm" className="mt-3" onClick={openAddModal}>
                  <Plus className="size-3.5" />
                  Add Contact
                </Button>
              </div>
            ) : (
              filteredContacts.map((contact) => {
                const selected = selectedContact?.id === contact.id
                return (
                  <div
                    key={contact.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedId(contact.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        setSelectedId(contact.id)
                      }
                    }}
                    className={cn(
                      'flex cursor-pointer items-center justify-between gap-3 p-3 transition-colors hover:bg-muted/40',
                      selected && 'bg-primary/5',
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                        {initialsOf(contact)}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{fullNameOf(contact)}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {[contact.role, contact.company].filter(Boolean).join(' · ') ||
                            contact.email ||
                            contact.phone}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => toggleFavorite(contact.id, e)}
                      className="rounded p-1 hover:bg-muted"
                      title={contact.favorite ? 'Remove from favorites' : 'Add to favorites'}
                    >
                      <Star
                        className={cn(
                          'size-4',
                          contact.favorite
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-muted-foreground/50',
                        )}
                      />
                    </button>
                  </div>
                )
              })
            )}
          </div>
        </section>

        {/* Detailed Profile Panel */}
        <section className="flex flex-col overflow-y-auto p-5 lg:col-span-6">
          {!selectedContact ? (
            <div className="flex flex-1 flex-col items-center justify-center text-center text-muted-foreground">
              <Users className="mb-3 size-10 opacity-35" />
              <p className="text-sm font-medium text-foreground">No contact selected</p>
              <p className="mt-1 text-xs">Choose a contact from the list or import a .vcf file.</p>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Profile Header */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-5">
                <div className="flex items-center gap-4">
                  <div className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-xl font-semibold text-primary">
                    {initialsOf(selectedContact)}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xl font-semibold">{fullNameOf(selectedContact)}</h2>
                      <StatusPill label={selectedContact.group} tone="info" />
                    </div>
                    {(selectedContact.role || selectedContact.company) && (
                      <p className="mt-0.5 text-sm text-muted-foreground">
                        {[selectedContact.role, selectedContact.company].filter(Boolean).join(' at ')}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => toggleFavorite(selectedContact.id)}
                  >
                    <Star
                      className={cn(
                        'size-4',
                        selectedContact.favorite && 'fill-amber-400 text-amber-400',
                      )}
                    />
                    {selectedContact.favorite ? 'Favorited' : 'Favorite'}
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => openEditModal(selectedContact)}>
                    <Edit3 className="size-3.5" />
                    Edit
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleExportSingleVcf(selectedContact)}
                  >
                    <Download className="size-3.5" />
                    .vcf
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => handleDeleteContact(selectedContact)}
                  >
                    <Trash2 className="size-3.5" />
                    Delete
                  </Button>
                </div>
              </div>

              {/* Details Grid */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border bg-background p-3.5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="flex items-center gap-1.5">
                      <Mail className="size-3.5" />
                      Email
                    </span>
                    {selectedContact.email && (
                      <button
                        type="button"
                        onClick={() => void copyField('email', selectedContact.email)}
                        className="rounded p-0.5 hover:bg-muted hover:text-foreground"
                        title="Copy email"
                      >
                        <Copy className="size-3" />
                      </button>
                    )}
                  </div>
                  {selectedContact.email ? (
                    <a
                      href={`mailto:${selectedContact.email}`}
                      className="mt-1 block truncate text-sm font-medium text-primary hover:underline"
                    >
                      {selectedContact.email}
                    </a>
                  ) : (
                    <p className="mt-1 text-sm text-muted-foreground">—</p>
                  )}
                </div>

                <div className="rounded-xl border bg-background p-3.5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="flex items-center gap-1.5">
                      <Phone className="size-3.5" />
                      Phone
                    </span>
                    {selectedContact.phone && (
                      <button
                        type="button"
                        onClick={() => void copyField('phone', selectedContact.phone)}
                        className="rounded p-0.5 hover:bg-muted hover:text-foreground"
                        title="Copy phone"
                      >
                        <Copy className="size-3" />
                      </button>
                    )}
                  </div>
                  {selectedContact.phone ? (
                    <a
                      href={`tel:${selectedContact.phone}`}
                      className="mt-1 block truncate text-sm font-medium text-primary hover:underline"
                    >
                      {selectedContact.phone}
                    </a>
                  ) : (
                    <p className="mt-1 text-sm text-muted-foreground">—</p>
                  )}
                </div>

                <div className="rounded-xl border bg-background p-3.5">
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Building2 className="size-3.5" />
                    Company &amp; Role
                  </p>
                  <p className="mt-1 text-sm font-medium">
                    {selectedContact.company || '—'}
                    {selectedContact.role ? ` · ${selectedContact.role}` : ''}
                  </p>
                </div>

                <div className="rounded-xl border bg-background p-3.5">
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Cake className="size-3.5" />
                    Birthday
                  </p>
                  <p className="mt-1 text-sm font-medium">{selectedContact.birthday || '—'}</p>
                </div>

                <div className="rounded-xl border bg-background p-3.5 sm:col-span-2">
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <MapPin className="size-3.5" />
                    Address
                  </p>
                  <p className="mt-1 text-sm font-medium">{selectedContact.address || '—'}</p>
                </div>

                <div className="rounded-xl border bg-background p-3.5 sm:col-span-2">
                  <p className="text-xs text-muted-foreground">Notes</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">
                    {selectedContact.notes || 'No notes yet.'}
                  </p>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Add / Edit Contact Modal */}
      <ModalSheet
        open={modalOpen}
        title={editingId ? 'Edit Contact' : 'New Contact'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSaveContact} className="space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cnt-first">First Name</Label>
              <Input
                id="cnt-first"
                value={draft.firstName}
                onChange={(e) => setDraft((p) => ({ ...p, firstName: e.target.value }))}
                placeholder="Maya"
                autoFocus
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cnt-last">Last Name</Label>
              <Input
                id="cnt-last"
                value={draft.lastName}
                onChange={(e) => setDraft((p) => ({ ...p, lastName: e.target.value }))}
                placeholder="Lin"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cnt-email">Email</Label>
              <Input
                id="cnt-email"
                type="email"
                value={draft.email}
                onChange={(e) => setDraft((p) => ({ ...p, email: e.target.value }))}
                placeholder="maya@company.com"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cnt-phone">Phone</Label>
              <Input
                id="cnt-phone"
                value={draft.phone}
                onChange={(e) => setDraft((p) => ({ ...p, phone: e.target.value }))}
                placeholder="+1 (415) 555-0100"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cnt-company">Company</Label>
              <Input
                id="cnt-company"
                value={draft.company}
                onChange={(e) => setDraft((p) => ({ ...p, company: e.target.value }))}
                placeholder="Northstar Studio"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cnt-role">Role / Title</Label>
              <Input
                id="cnt-role"
                value={draft.role}
                onChange={(e) => setDraft((p) => ({ ...p, role: e.target.value }))}
                placeholder="Product Designer"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cnt-group">Group</Label>
              <select
                id="cnt-group"
                value={draft.group}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, group: e.target.value as ContactGroup }))
                }
                className="h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <option value="Work">Work</option>
                <option value="Clients">Clients</option>
                <option value="Personal">Personal</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cnt-bday">Birthday</Label>
              <Input
                id="cnt-bday"
                type="date"
                value={draft.birthday}
                onChange={(e) => setDraft((p) => ({ ...p, birthday: e.target.value }))}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cnt-address">Address</Label>
            <Input
              id="cnt-address"
              value={draft.address}
              onChange={(e) => setDraft((p) => ({ ...p, address: e.target.value }))}
              placeholder="548 Market St, San Francisco, CA"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cnt-notes">Notes</Label>
            <textarea
              id="cnt-notes"
              rows={3}
              value={draft.notes}
              onChange={(e) => setDraft((p) => ({ ...p, notes: e.target.value }))}
              placeholder="Context, preferences, or follow-up notes..."
              className="w-full resize-y rounded-lg border bg-background p-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={draft.favorite}
              onChange={(e) => setDraft((p) => ({ ...p, favorite: e.target.checked }))}
              className="size-4 rounded border"
            />
            Mark as Favorite
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editingId ? 'Save Changes' : 'Create Contact'}</Button>
          </div>
        </form>
      </ModalSheet>
    </WorkspaceFrame>
  )
}
