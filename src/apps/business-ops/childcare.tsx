import {
  Baby,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Download,
  LogIn,
  LogOut,
  Moon,
  Phone,
  Plus,
  Search,
  Trash2,
  Utensils,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { MetricTile, ModalSheet, StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { downloadCsv, formatMoney, todayIso, uid } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState } from '@/lib/use-app-state'

const CLASSROOMS = ['Infants', 'Toddlers', 'Preschool'] as const
type Classroom = (typeof CLASSROOMS)[number]

const TUITION_STATUSES = ['Paid', 'Pending', 'Overdue'] as const
type TuitionStatus = (typeof TUITION_STATUSES)[number]

const ACTIVITY_TYPES = ['Meal', 'Nap', 'Learning', 'Note'] as const
type ActivityType = (typeof ACTIVITY_TYPES)[number]

interface Student {
  id: string
  name: string
  classroom: Classroom
  guardianName: string
  guardianPhone: string
  allergies: string
  monthlyTuition: number
  tuitionStatus: TuitionStatus
  checkedIn: boolean
  lastCheckIn: string
  lastCheckOut: string
}

interface ActivityEntry {
  id: string
  studentId: string
  studentName: string
  classroom: Classroom
  type: ActivityType
  details: string
  timestamp: string
}

const INITIAL_STUDENTS: Student[] = [
  {
    id: 'ch_1',
    name: 'Mia Morales',
    classroom: 'Infants',
    guardianName: 'Sofia Morales',
    guardianPhone: '(555) 210-4481',
    allergies: 'None',
    monthlyTuition: 1450,
    tuitionStatus: 'Paid',
    checkedIn: true,
    lastCheckIn: '08:15 AM',
    lastCheckOut: '',
  },
  {
    id: 'ch_2',
    name: 'Liam Carter',
    classroom: 'Toddlers',
    guardianName: 'David Carter',
    guardianPhone: '(555) 391-8820',
    allergies: 'Peanuts',
    monthlyTuition: 1250,
    tuitionStatus: 'Paid',
    checkedIn: true,
    lastCheckIn: '08:32 AM',
    lastCheckOut: '',
  },
  {
    id: 'ch_3',
    name: 'Noah Patel',
    classroom: 'Preschool',
    guardianName: 'Ananya Patel',
    guardianPhone: '(555) 602-7745',
    allergies: 'Dairy sensitive',
    monthlyTuition: 1120,
    tuitionStatus: 'Pending',
    checkedIn: false,
    lastCheckIn: '08:05 AM',
    lastCheckOut: '03:45 PM',
  },
  {
    id: 'ch_4',
    name: 'Chloe Kim',
    classroom: 'Preschool',
    guardianName: 'Grace Kim',
    guardianPhone: '(555) 748-1903',
    allergies: 'None',
    monthlyTuition: 1120,
    tuitionStatus: 'Overdue',
    checkedIn: true,
    lastCheckIn: '08:40 AM',
    lastCheckOut: '',
  },
]

const INITIAL_ACTIVITIES: ActivityEntry[] = [
  {
    id: 'act_1',
    studentId: 'ch_1',
    studentName: 'Mia Morales',
    classroom: 'Infants',
    type: 'Meal',
    details: 'Finished 6oz bottle and mashed banana.',
    timestamp: '09:30 AM',
  },
  {
    id: 'act_2',
    studentId: 'ch_2',
    studentName: 'Liam Carter',
    classroom: 'Toddlers',
    type: 'Learning',
    details: 'Color sorting blocks and story circle.',
    timestamp: '10:15 AM',
  },
  {
    id: 'act_3',
    studentId: 'ch_4',
    studentName: 'Chloe Kim',
    classroom: 'Preschool',
    type: 'Nap',
    details: 'Rested comfortably for 1h 15m.',
    timestamp: '01:05 PM',
  },
]

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function tuitionTone(status: TuitionStatus): 'success' | 'warning' | 'danger' {
  if (status === 'Paid') return 'success'
  if (status === 'Pending') return 'warning'
  return 'danger'
}

function activityTone(type: ActivityType): 'info' | 'success' | 'warning' | 'neutral' {
  if (type === 'Meal') return 'success'
  if (type === 'Nap') return 'info'
  if (type === 'Learning') return 'warning'
  return 'neutral'
}

export default function ChildcareApp() {
  const [students, setStudents] = useAppState<Student[]>('childcare', 'students', INITIAL_STUDENTS)
  const [activities, setActivities] = useAppState<ActivityEntry[]>('childcare', 'activities', INITIAL_ACTIVITIES)

  const [classroomFilter, setClassroomFilter] = useState<'All' | Classroom>('All')
  const [search, setSearch] = useState('')
  const [activityStudentId, setActivityStudentId] = useState<string>('')
  const [activityType, setActivityType] = useState<ActivityType>('Meal')
  const [activityDetails, setActivityDetails] = useState('')

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Student | null>(null)
  const [form, setForm] = useState({
    name: '',
    classroom: 'Toddlers' as Classroom,
    guardianName: '',
    guardianPhone: '',
    allergies: 'None',
    monthlyTuition: '1250',
    tuitionStatus: 'Paid' as TuitionStatus,
  })

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase()
    return students.filter((s) => {
      if (classroomFilter !== 'All' && s.classroom !== classroomFilter) return false
      if (!q) return true
      return (
        s.name.toLowerCase().includes(q) ||
        s.guardianName.toLowerCase().includes(q) ||
        s.allergies.toLowerCase().includes(q)
      )
    })
  }, [classroomFilter, search, students])

  const filteredActivities = useMemo(() => {
    if (classroomFilter === 'All') return activities
    return activities.filter((a) => a.classroom === classroomFilter)
  }, [activities, classroomFilter])

  const metrics = useMemo(() => {
    const present = students.filter((s) => s.checkedIn).length
    const collected = students
      .filter((s) => s.tuitionStatus === 'Paid')
      .reduce((sum, s) => sum + s.monthlyTuition, 0)
    const overdue = students.filter((s) => s.tuitionStatus === 'Overdue').length
    return { present, total: students.length, collected, overdue }
  }, [students])

  function toggleAttendance(id: string) {
    const ts = nowTimeLabel()
    setStudents((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s
        const nextCheckedIn = !s.checkedIn
        toast.success(`${s.name} ${nextCheckedIn ? 'checked in' : 'checked out'} at ${ts}`)
        return {
          ...s,
          checkedIn: nextCheckedIn,
          lastCheckIn: nextCheckedIn ? ts : s.lastCheckIn,
          lastCheckOut: nextCheckedIn ? s.lastCheckOut : ts,
        }
      }),
    )
  }

  function cycleTuition(id: string) {
    setStudents((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s
        const idx = TUITION_STATUSES.indexOf(s.tuitionStatus)
        const next = TUITION_STATUSES[(idx + 1) % TUITION_STATUSES.length]
        return { ...s, tuitionStatus: next }
      }),
    )
  }

  function logActivity(e: React.FormEvent) {
    e.preventDefault()
    const targetId = activityStudentId || filteredStudents[0]?.id || students[0]?.id
    const student = students.find((s) => s.id === targetId)
    if (!student || !activityDetails.trim()) return

    const entry: ActivityEntry = {
      id: uid('act'),
      studentId: student.id,
      studentName: student.name,
      classroom: student.classroom,
      type: activityType,
      details: activityDetails.trim(),
      timestamp: nowTimeLabel(),
    }
    setActivities((prev) => [entry, ...prev])
    setActivityDetails('')
    toast.success(`Logged ${activityType} for ${student.name}`)
  }

  function openNewStudent() {
    setEditing(null)
    setForm({
      name: '',
      classroom: classroomFilter === 'All' ? 'Toddlers' : classroomFilter,
      guardianName: '',
      guardianPhone: '',
      allergies: 'None',
      monthlyTuition: '1250',
      tuitionStatus: 'Paid',
    })
    setModalOpen(true)
  }

  function openEditStudent(s: Student) {
    setEditing(s)
    setForm({
      name: s.name,
      classroom: s.classroom,
      guardianName: s.guardianName,
      guardianPhone: s.guardianPhone,
      allergies: s.allergies,
      monthlyTuition: String(s.monthlyTuition),
      tuitionStatus: s.tuitionStatus,
    })
    setModalOpen(true)
  }

  function saveStudent(e: React.FormEvent) {
    e.preventDefault()
    if (!form.name.trim()) return
    const tuition = Math.max(0, Number(form.monthlyTuition) || 0)

    if (editing) {
      setStudents((prev) =>
        prev.map((s) =>
          s.id === editing.id
            ? {
                ...s,
                name: form.name.trim(),
                classroom: form.classroom,
                guardianName: form.guardianName.trim(),
                guardianPhone: form.guardianPhone.trim(),
                allergies: form.allergies.trim() || 'None',
                monthlyTuition: tuition,
                tuitionStatus: form.tuitionStatus,
              }
            : s,
        ),
      )
      toast.success('Student updated')
    } else {
      const next: Student = {
        id: uid('child'),
        name: form.name.trim(),
        classroom: form.classroom,
        guardianName: form.guardianName.trim(),
        guardianPhone: form.guardianPhone.trim(),
        allergies: form.allergies.trim() || 'None',
        monthlyTuition: tuition,
        tuitionStatus: form.tuitionStatus,
        checkedIn: false,
        lastCheckIn: '',
        lastCheckOut: '',
      }
      setStudents((prev) => [next, ...prev])
      toast.success(`Enrolled ${next.name}`)
    }
    setModalOpen(false)
  }

  function exportCsv() {
    downloadCsv(
      `childcare-roster-${todayIso()}.csv`,
      [
        'name',
        'classroom',
        'checkedIn',
        'lastCheckIn',
        'lastCheckOut',
        'guardianName',
        'guardianPhone',
        'allergies',
        'monthlyTuition',
        'tuitionStatus',
      ],
      filteredStudents.map((s) => ({ ...s })),
    )
  }

  const selectedStudentId = activityStudentId || filteredStudents[0]?.id || students[0]?.id || ''

  return (
    <WorkspaceFrame
      title="Childcare Center"
      subtitle="Attendance check-in/out, classroom rosters, daily activity feed, and monthly tuition tracking."
      actions={
        <>
          <Button type="button" variant="outline" size="sm" onClick={exportCsv} className="gap-1.5">
            <Download className="size-3.5" /> Export Roster
          </Button>
          <Button type="button" size="sm" onClick={openNewStudent} className="gap-1.5">
            <Plus className="size-3.5" /> Enroll Student
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricTile
          label="Checked In Today"
          value={`${metrics.present} / ${metrics.total}`}
          sub="Live classroom attendance"
          tone="positive"
        />
        <MetricTile label="Daily Activity Logs" value={activities.length} sub="Meals, naps & milestones" />
        <MetricTile
          label="Monthly Tuition Collected"
          value={formatMoney(metrics.collected)}
          sub="Paid accounts"
          tone="positive"
        />
        <MetricTile
          label="Overdue Accounts"
          value={metrics.overdue}
          sub="Click status badge to update"
          tone={metrics.overdue > 0 ? 'danger' : 'default'}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search student, guardian, or allergy..."
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap gap-1">
          {(['All', ...CLASSROOMS] as const).map((room) => (
            <Button
              key={room}
              type="button"
              size="sm"
              variant={classroomFilter === room ? 'default' : 'outline'}
              onClick={() => setClassroomFilter(room)}
            >
              {room}
            </Button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="flex flex-col gap-3 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <Baby className="size-4 text-primary" /> Student Roster ({filteredStudents.length})
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {filteredStudents.map((s) => (
              <div key={s.id} className="flex flex-col justify-between gap-3 rounded-xl border bg-card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <button
                      type="button"
                      onClick={() => openEditStudent(s)}
                      className="text-left font-semibold hover:text-primary hover:underline"
                    >
                      {s.name}
                    </button>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <StatusPill label={s.classroom} tone="info" />
                      <StatusPill label={s.checkedIn ? 'Checked In' : 'Checked Out'} tone={s.checkedIn ? 'success' : 'neutral'} />
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant={s.checkedIn ? 'outline' : 'default'}
                    onClick={() => toggleAttendance(s.id)}
                    className="gap-1"
                  >
                    {s.checkedIn ? (
                      <>
                        <LogOut className="size-3.5" /> Out
                      </>
                    ) : (
                      <>
                        <LogIn className="size-3.5" /> In
                      </>
                    )}
                  </Button>
                </div>

                <div className="space-y-1 text-xs text-muted-foreground">
                  <div className="flex items-center gap-1.5">
                    <Phone className="size-3" />
                    <span className="text-foreground">{s.guardianName}</span> · {s.guardianPhone}
                  </div>
                  <div>
                    Allergies: <span className="font-medium text-foreground">{s.allergies}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    {s.lastCheckIn && <span>In: {s.lastCheckIn}</span>}
                    {s.lastCheckOut && <span>Out: {s.lastCheckOut}</span>}
                  </div>
                </div>

                <div className="flex items-center justify-between border-t pt-2.5">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-medium">{formatMoney(s.monthlyTuition)}/mo</span>
                    <button
                      type="button"
                      onClick={() => cycleTuition(s.id)}
                      title="Click to cycle tuition status"
                    >
                      <StatusPill label={s.tuitionStatus} tone={tuitionTone(s.tuitionStatus)} />
                    </button>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove ${s.name}`}
                    onClick={() => setStudents((prev) => prev.filter((item) => item.id !== s.id))}
                  >
                    <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" />
                  </Button>
                </div>
              </div>
            ))}
            {filteredStudents.length === 0 && (
              <div className="col-span-full rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
                No students match this filter.
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-4 rounded-xl border bg-card p-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <ClipboardList className="size-4 text-primary" /> Daily Activity Log
          </h2>

          <form onSubmit={logActivity} className="flex flex-col gap-2.5 border-b pb-4">
            <div className="flex flex-col gap-1">
              <Label htmlFor="act-student" className="text-xs">
                Student
              </Label>
              <select
                id="act-student"
                value={selectedStudentId}
                onChange={(e) => setActivityStudentId(e.target.value)}
                className="h-9 rounded-md border bg-background px-2.5 text-sm"
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.classroom})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-4 gap-1">
              {ACTIVITY_TYPES.map((t) => (
                <Button
                  key={t}
                  type="button"
                  size="xs"
                  variant={activityType === t ? 'default' : 'outline'}
                  onClick={() => setActivityType(t)}
                  className="gap-1"
                >
                  {t === 'Meal' && <Utensils className="size-3" />}
                  {t === 'Nap' && <Moon className="size-3" />}
                  {t === 'Learning' && <BookOpen className="size-3" />}
                  {t === 'Note' && <CheckCircle2 className="size-3" />}
                  {t}
                </Button>
              ))}
            </div>

            <Input
              value={activityDetails}
              onChange={(e) => setActivityDetails(e.target.value)}
              placeholder={`Describe ${activityType.toLowerCase()} update...`}
              required
            />
            <Button type="submit" size="sm" disabled={students.length === 0}>
              Post Activity
            </Button>
          </form>

          <div className="flex max-h-96 flex-col gap-2 overflow-y-auto pr-1">
            {filteredActivities.map((act) => (
              <div key={act.id} className="rounded-lg border bg-muted/20 p-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <StatusPill label={act.type} tone={activityTone(act.type)} />
                    <span className="font-medium text-foreground">{act.studentName}</span>
                  </div>
                  <div className="flex items-center gap-1 text-muted-foreground">
                    <span>{act.timestamp}</span>
                    <button
                      type="button"
                      aria-label="Delete activity"
                      onClick={() => setActivities((prev) => prev.filter((a) => a.id !== act.id))}
                      className="rounded p-0.5 hover:text-destructive"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </div>
                </div>
                <p className="mt-1.5 text-muted-foreground">{act.details}</p>
              </div>
            ))}
            {filteredActivities.length === 0 && (
              <p className="py-6 text-center text-xs text-muted-foreground">No activities logged yet.</p>
            )}
          </div>
        </div>
      </div>

      <ModalSheet
        open={modalOpen}
        title={editing ? 'Edit Student' : 'Enroll Student'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={saveStudent} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="st-name">Student Name</Label>
            <Input
              id="st-name"
              required
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="st-room">Classroom</Label>
              <select
                id="st-room"
                value={form.classroom}
                onChange={(e) => setForm((f) => ({ ...f, classroom: e.target.value as Classroom }))}
                className="h-9 rounded-md border bg-background px-3 text-sm"
              >
                {CLASSROOMS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="st-tuition-status">Tuition Status</Label>
              <select
                id="st-tuition-status"
                value={form.tuitionStatus}
                onChange={(e) => setForm((f) => ({ ...f, tuitionStatus: e.target.value as TuitionStatus }))}
                className="h-9 rounded-md border bg-background px-3 text-sm"
              >
                {TUITION_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="st-guardian">Guardian Name</Label>
              <Input
                id="st-guardian"
                required
                value={form.guardianName}
                onChange={(e) => setForm((f) => ({ ...f, guardianName: e.target.value }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="st-phone">Guardian Phone</Label>
              <Input
                id="st-phone"
                required
                value={form.guardianPhone}
                onChange={(e) => setForm((f) => ({ ...f, guardianPhone: e.target.value }))}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="st-allergies">Allergies / Notes</Label>
              <Input
                id="st-allergies"
                value={form.allergies}
                onChange={(e) => setForm((f) => ({ ...f, allergies: e.target.value }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="st-tuition">Monthly Tuition (USD)</Label>
              <Input
                id="st-tuition"
                type="number"
                min="0"
                step="10"
                required
                value={form.monthlyTuition}
                onChange={(e) => setForm((f) => ({ ...f, monthlyTuition: e.target.value }))}
              />
            </div>
          </div>
          <div className="mt-2 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editing ? 'Save Changes' : 'Enroll Student'}</Button>
          </div>
        </form>
      </ModalSheet>
    </WorkspaceFrame>
  )
}
