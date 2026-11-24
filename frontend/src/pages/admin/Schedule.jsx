import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Clock,
  CalendarOff,
  Copy,
  Check,
  Trash2,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Layers,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Flame,
  Lock,
  Plus,
  X,
  Pencil,
  Package,
  User,
  Receipt,
  CreditCard,
  Eye,
} from 'lucide-react'
import api from '../../services/api'
import BookingRules from '../../components/BookingRules'

const DAYS = [
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
  { value: 0, label: 'Sunday' },
]

const defaultWeek = () =>
  DAYS.map((d) => ({
    day_of_week: d.value,
    is_open: true,
    opening_time: '08:00',
    closing_time: '22:00',
  }))

const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
const endMin = (t) => {
  const m = toMin(t)
  return m === 23 * 60 + 59 ? 24 * 60 : m
}
const toTime = (m) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const fmt12 = (t) => {
  if (!t) return ''
  const h = Number(t.slice(0, 2)) % 24
  return `${h % 12 || 12}:${t.slice(3, 5)} ${h >= 12 ? 'PM' : 'AM'}`
}
const money = (n) => `₱${Number(n).toFixed(2)}`

const ROW_H = 74

const inputClass =
  'min-w-0 rounded-xl px-3 py-2 text-sm bg-green-950 text-white border border-green-700 hover:border-green-500 focus:outline-none focus:border-green-400 transition [color-scheme:dark]'

const formatDate = (s) =>
  new Date(`${s}T00:00:00`).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })

const fmtDateTime = (s) =>
  new Date(s).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })

const shiftDate = (s, delta) => {
  const d = new Date(`${s}T00:00:00`)
  d.setDate(d.getDate() + delta)
  return d.toLocaleDateString('en-CA')
}

const groupBlocks = (list) => {
  const groups = []
  for (const b of list) {
    const g = groups.find(
      (x) =>
        x.start_time === b.start_time &&
        x.end_time === b.end_time &&
        (x.reason || '') === (b.reason || '') &&
        shiftDate(x.to, 1) === b.block_date
    )
    if (g) {
      g.to = b.block_date
      g.ids.push(b.id)
    } else {
      groups.push({
        from: b.block_date,
        to: b.block_date,
        start_time: b.start_time,
        end_time: b.end_time,
        reason: b.reason,
        ids: [b.id],
      })
    }
  }
  return groups
}

const emptyBlock = {
  block_date: '',
  end_date: '',
  all_day: false,
  all_courts: false,
  start_time: '08:00',
  end_time: '09:00',
  reason: '',
}

const STATUS_PILL = {
  approved: 'bg-emerald-400 text-green-950',
  pending: 'bg-yellow-400 text-green-950',
  completed: 'bg-sky-300 text-green-950',
}

const PAY_LABEL = { unpaid: 'Unpaid', pending: 'To verify', verified: 'Paid', rejected: 'Rejected' }
const PAY_BADGE = {
  unpaid: 'bg-gray-400 text-green-950',
  pending: 'bg-yellow-400 text-green-950',
  verified: 'bg-green-500 text-green-950',
  rejected: 'bg-red-500 text-white',
}

function DetailRow({ label, children }) {
  return (
    <div className="flex justify-between gap-4 text-sm">
      <span className="text-green-300/85 shrink-0">{label}</span>
      <span className="text-right font-medium text-white min-w-0 break-words">{children}</span>
    </div>
  )
}

export default function Schedule() {
  const [params, setParams] = useSearchParams()
  const today = new Date().toLocaleDateString('en-CA')

  const [courts, setCourts] = useState([])
  const [courtId, setCourtId] = useState(params.get('court') || '')
  const [week, setWeek] = useState(defaultWeek())
  const [hasSaved, setHasSaved] = useState(true)
  const [blocked, setBlocked] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')
  const [applyAll, setApplyAll] = useState(false)
  const [copiedMon, setCopiedMon] = useState(false)

  // Daily Timetable state
  const [calDate, setCalDate] = useState(today)
  const [mobileCalCourtId, setMobileCalCourtId] = useState('')
  const [allBookings, setAllBookings] = useState([])
  const [allSchedules, setAllSchedules] = useState({})
  const [calLoading, setCalLoading] = useState(false)
  const [cellFilter, setCellFilter] = useState('all') // 'all' | 'booked' | 'peak' | 'open'
  const [copiedRef, setCopiedRef] = useState('')

  // Booking Details + Inline Edit Modal (stays in Schedule)
  const [selectedBooking, setSelectedBooking] = useState(null)
  const [selectedDetail, setSelectedDetail] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [isEditingSched, setIsEditingSched] = useState(false)
  const [editForm, setEditForm] = useState({
    slot_id: null,
    court_id: '',
    booking_date: '',
    start_time: '',
    end_time: '',
    reason: '',
  })
  const [editBusy, setEditBusy] = useState(false)
  const [editError, setEditError] = useState('')
  const [editMsg, setEditMsg] = useState('')

  const [blockForm, setBlockForm] = useState(emptyBlock)
  const [blockError, setBlockError] = useState('')
  const [blockMsg, setBlockMsg] = useState('')
  const [adding, setAdding] = useState(false)

  const tabsRef = useRef(null)
  const tabItemRefs = useRef({})
  const blockFormRef = useRef(null)

  const loadTimetableData = async (courtList = courts) => {
    if (!courtList.length) return
    setCalLoading(true)
    try {
      const [bookRes, ...schedResList] = await Promise.all([
        api.get('/bookings/admin'),
        ...courtList.map((c) => api.get(`/schedules/${c.id}`)),
      ])
      setAllBookings(bookRes.data || [])
      const map = {}
      courtList.forEach((c, i) => {
        map[c.id] = schedResList[i]?.data || { weekly: [], blocked: [] }
      })
      setAllSchedules(map)
    } catch {
      /* ignore */
    } finally {
      setCalLoading(false)
    }
  }

  useEffect(() => {
    api
      .get('/courts')
      .then(({ data }) => {
        setCourts(data)
        const defaultId = data.some((c) => String(c.id) === params.get('court'))
          ? params.get('court')
          : String(data[0]?.id ?? '')
        setCourtId(defaultId)
        setMobileCalCourtId(defaultId)
        loadTimetableData(data)
      })
      .catch((err) => setError(err.response?.data?.message || 'Failed to load courts'))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    const activeEl = tabItemRefs.current[courtId]
    if (activeEl) {
      activeEl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
    }
  }, [courtId, courts])

  useEffect(() => {
    if (!courtId) return
    setParams({ court: courtId }, { replace: true })
    setApplyAll(false)
    setError('')
    setMsg('')
    api
      .get(`/schedules/${courtId}`)
      .then(({ data }) => {
        setBlocked(data.blocked)
        setHasSaved(data.weekly.length > 0)
        setWeek(
          data.weekly.length
            ? DAYS.map((d) => {
                const r = data.weekly.find((w) => w.day_of_week === d.value)
                return r
                  ? {
                      day_of_week: r.day_of_week,
                      is_open: !!r.is_open,
                      opening_time: r.opening_time,
                      closing_time: r.closing_time,
                    }
                  : { day_of_week: d.value, is_open: false, opening_time: '08:00', closing_time: '22:00' }
              })
            : defaultWeek()
        )
      })
      .catch((err) => setError(err.response?.data?.message || 'Failed to load schedule'))
  }, [courtId])

  const refreshBlocked = async () => {
    const { data } = await api.get(`/schedules/${courtId}`)
    setBlocked(data.blocked)
    await loadTimetableData()
  }

  const updateDay = (dow, field, value) =>
    setWeek((w) => w.map((d) => (d.day_of_week === dow ? { ...d, [field]: value } : d)))

  const applyPresetToWeek = (opening_time, closing_time) => {
    setWeek((w) =>
      w.map((d) => ({
        ...d,
        is_open: true,
        opening_time,
        closing_time,
      }))
    )
  }

  const applyMondayToAll = () => {
    const mon = week.find((d) => d.day_of_week === 1)
    setWeek((w) =>
      w.map((d) => ({
        ...d,
        is_open: mon.is_open,
        opening_time: mon.opening_time,
        closing_time: mon.closing_time,
      }))
    )
    setCopiedMon(true)
    setTimeout(() => setCopiedMon(false), 1800)
  }

  const saveWeek = async () => {
    if (
      applyAll &&
      !window.confirm(`This will replace the weekly hours of all ${courts.length} courts. Continue?`)
    ) {
      return
    }
    setSaving(true)
    setMsg('')
    setError('')
    try {
      const { data } = await api.put(`/schedules/${courtId}`, {
        days: week,
        all_courts: applyAll,
      })
      setHasSaved(true)
      setMsg(data.message)
      setApplyAll(false)
      await loadTimetableData()
      setTimeout(() => setMsg(''), 2500)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save schedule')
    } finally {
      setSaving(false)
    }
  }

  const setBlockField = (field, value) =>
    setBlockForm((f) => ({ ...f, [field]: value }))

  const quickFillBlock = (targetCourtId, hourStart, hourEnd) => {
    setCourtId(String(targetCourtId))
    setBlockForm({
      ...emptyBlock,
      block_date: calDate,
      start_time: hourStart,
      end_time: hourEnd,
    })
    setBlockError('')
    setBlockMsg(`Ready to block ${fmt12(hourStart)}–${fmt12(hourEnd)} on ${formatDate(calDate)}`)
    blockFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }

  const copyRef = (ref) => {
    navigator.clipboard.writeText(ref)
    setCopiedRef(ref)
    setTimeout(() => setCopiedRef(''), 1500)
  }

  /* ---------- Open Booking Details Modal (Click Whole Box -> See Details -> Edit Inside) ---------- */
  const openBookingDetailModal = async (b) => {
    if (!b) return
    setSelectedBooking(b)
    setSelectedDetail(null)
    setIsEditingSched(false)
    setEditError('')
    setEditMsg('')
    setEditForm({
      slot_id: b.slot_id || null,
      court_id: String(b.slot_court_id || b.court_id),
      booking_date: b.booking_date,
      start_time: b.slot_start || b.start_time,
      end_time: b.slot_end || b.end_time,
      reason: '',
    })
    setDetailLoading(true)
    try {
      const { data } = await api.get(`/bookings/admin/${b.id}`)
      setSelectedDetail(data)
    } catch {
      /* fallback to timetable summary */
    } finally {
      setDetailLoading(false)
    }
  }

  const closeBookingModal = () => {
    setSelectedBooking(null)
    setSelectedDetail(null)
    setIsEditingSched(false)
    setEditError('')
    setEditMsg('')
  }

  const submitDirectEdit = async (e) => {
    e.preventDefault()
    if (!selectedBooking) return
    setEditBusy(true)
    setEditError('')
    setEditMsg('')
    try {
      await api.patch(`/bookings/admin/${selectedBooking.id}/schedule`, {
        slot_id: editForm.slot_id,
        court_id: Number(editForm.court_id),
        booking_date: editForm.booking_date,
        start_time: editForm.start_time,
        end_time: editForm.end_time,
        reason: editForm.reason,
      })
      const { data: updatedDetail } = await api.get(`/bookings/admin/${selectedBooking.id}`)
      setSelectedDetail(updatedDetail)
      setSelectedBooking((prev) =>
        prev
          ? {
              ...prev,
              court_id: Number(editForm.court_id),
              slot_court_id: Number(editForm.court_id),
              booking_date: editForm.booking_date,
              slot_start: editForm.start_time,
              slot_end: editForm.end_time,
            }
          : prev
      )
      setIsEditingSched(false)
      setEditMsg('Schedule updated successfully!')
      await loadTimetableData()
    } catch (err) {
      setEditError(err.response?.data?.message || 'Failed to update schedule')
    } finally {
      setEditBusy(false)
    }
  }

  const addBlock = async (e) => {
    e.preventDefault()
    setBlockError('')
    setBlockMsg('')
    setAdding(true)
    try {
      const { data } = await api.post(`/schedules/${courtId}/blocked`, blockForm)
      setBlockMsg(data.message)
      setTimeout(() => setBlockMsg(''), 3000)
      setBlockForm((f) => ({ ...f, end_date: '', reason: '', all_courts: false }))
      await refreshBlocked()
    } catch (err) {
      setBlockError(err.response?.data?.message || 'Failed to block slot')
    } finally {
      setAdding(false)
    }
  }

  const removeGroup = async (g) => {
    const label = g.ids.length > 1 ? 'this blocked period' : 'this blocked slot'
    if (!window.confirm(`Remove ${label}?`)) return
    try {
      await Promise.all(g.ids.map((id) => api.delete(`/schedules/blocked/${id}`)))
      await refreshBlocked()
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to remove')
      await refreshBlocked()
    }
  }

  /* ---------- Continuous Multi-Hour Timetable Builder ---------- */
  const calDow = new Date(`${calDate}T00:00:00`).getDay()
  let minOpen = 6 * 60
  let maxClose = 22 * 60

  courts.forEach((c) => {
    const w = allSchedules[c.id]?.weekly?.find((d) => d.day_of_week === calDow)
    if (w && w.is_open) {
      minOpen = Math.min(minOpen, toMin(w.opening_time))
      maxClose = Math.max(maxClose, endMin(w.closing_time))
    }
  })

  const hoursGrid = []
  for (let m = minOpen; m + 60 <= maxClose; m += 60) {
    hoursGrid.push({ start: toTime(m), end: toTime(m + 60), startM: m })
  }

  const buildCourtTimeline = (court) => {
    const schedData = allSchedules[court.id]
    const dayRule = schedData?.weekly?.find((d) => d.day_of_week === calDow)

    const courtSlotEntries = []
    allBookings.forEach((b) => {
      if (b.booking_date !== calDate || !['pending', 'approved', 'completed'].includes(b.status)) {
        return
      }
      const bSlots =
        b.slots && b.slots.length > 0
          ? b.slots
          : [{ court_id: b.court_id, court_name: b.court_name, start_time: b.start_time, end_time: b.end_time }]
      bSlots.forEach((s) => {
        if (String(s.court_id) === String(court.id)) {
          courtSlotEntries.push({
            ...b,
            slot_id: s.id || null,
            slot_court_id: s.court_id,
            slot_court_name: s.court_name || court.name,
            slot_start: s.start_time,
            slot_end: s.end_time,
          })
        }
      })
    })

    const courtBlocks = (schedData?.blocked || []).filter((b) => b.block_date === calDate)

    const items = []
    let idx = 0

    while (idx < hoursGrid.length) {
      const slot = hoursGrid[idx]

      // 1. Booking slot
      const booking = courtSlotEntries.find(
        (b) => toMin(b.slot_start) <= slot.startM && endMin(b.slot_end) > slot.startM
      )
      if (booking) {
        let span = 1
        while (
          idx + span < hoursGrid.length &&
          endMin(booking.slot_end) > hoursGrid[idx + span].startM
        ) {
          span += 1
        }
        items.push({
          rowIndex: idx,
          span,
          type:
            booking.status === 'pending'
              ? 'pending'
              : booking.status === 'completed'
              ? 'completed'
              : 'booked',
          label: booking.customer_name,
          timeRange: `${fmt12(booking.slot_start)} – ${fmt12(booking.slot_end)}`,
          statusLabel: booking.status,
          sub: booking.reference_no,
          booking,
        })
        idx += span
        continue
      }

      // 2. Blocked slot
      const blk = courtBlocks.find(
        (b) => toMin(b.start_time) <= slot.startM && endMin(b.end_time) > slot.startM
      )
      if (blk) {
        let span = 1
        while (
          idx + span < hoursGrid.length &&
          endMin(blk.end_time) > hoursGrid[idx + span].startM &&
          !courtSlotEntries.some(
            (bk) =>
              toMin(bk.slot_start) <= hoursGrid[idx + span].startM &&
              endMin(bk.slot_end) > hoursGrid[idx + span].startM
          )
        ) {
          span += 1
        }
        items.push({
          rowIndex: idx,
          span,
          type: 'blocked',
          label: blk.reason || 'Blocked',
          timeRange: `${fmt12(slot.start)} – ${fmt12(hoursGrid[idx + span - 1].end)}`,
        })
        idx += span
        continue
      }

      // 3. Closed / maintenance
      let isClosed = false
      let closedLabel = 'Closed'
      if (court.status !== 'available') {
        isClosed = true
        closedLabel = court.status === 'maintenance' ? 'Maintenance' : 'Unavailable'
      } else if (dayRule && !dayRule.is_open) {
        isClosed = true
      } else if (dayRule) {
        const oM = toMin(dayRule.opening_time)
        const cM = endMin(dayRule.closing_time)
        if (slot.startM < oM || slot.startM + 60 > cM) {
          isClosed = true
        }
      }

      if (isClosed) {
        items.push({
          rowIndex: idx,
          span: 1,
          type: 'closed',
          label: closedLabel,
          timeRange: `${fmt12(slot.start)} – ${fmt12(slot.end)}`,
        })
        idx += 1
        continue
      }

      // 4. Open slot (Regular or Peak)
      const hasPeak = court.peak_hourly_rate !== null && court.peak_hourly_rate !== undefined
      let isPeak = false
      if (hasPeak && court.peak_start_time && court.peak_end_time) {
        const pDays = String(court.peak_days || '0,1,2,3,4,5,6')
          .split(',')
          .map((x) => Number(x.trim()))
        const pStart = toMin(court.peak_start_time)
        const pEnd = endMin(court.peak_end_time)
        isPeak = pDays.includes(calDow) && slot.startM >= pStart && slot.startM + 60 <= pEnd
      }

      items.push({
        rowIndex: idx,
        span: 1,
        type: isPeak ? 'peak' : 'open',
        label: isPeak
          ? `₱${Number(court.peak_hourly_rate).toFixed(0)}/hr`
          : `₱${Number(court.hourly_rate).toFixed(0)}/hr`,
        timeRange: `${fmt12(slot.start)} – ${fmt12(slot.end)}`,
        slotStart: slot.start,
        slotEnd: slot.end,
      })
      idx += 1
    }

    return items
  }

  const courtTimelines = {}
  let bookedHoursCount = 0
  let peakHoursCount = 0
  let openHoursCount = 0

  courts.forEach((c) => {
    const timeline = buildCourtTimeline(c)
    courtTimelines[c.id] = timeline
    timeline.forEach((item) => {
      if (['booked', 'pending', 'completed'].includes(item.type)) bookedHoursCount += item.span
      else if (item.type === 'peak') peakHoursCount += item.span
      else if (item.type === 'open') openHoursCount += item.span
    })
  })

  const desktopCellMap = {}
  courts.forEach((c) => {
    desktopCellMap[c.id] = {}
    ;(courtTimelines[c.id] || []).forEach((item) => {
      desktopCellMap[c.id][item.rowIndex] = item
      for (let s = 1; s < item.span; s++) {
        desktopCellMap[c.id][item.rowIndex + s] = 'covered'
      }
    })
  })

  const mobileActiveCourt =
    courts.find((c) => String(c.id) === String(mobileCalCourtId)) || courts[0]
  const mobileTimeline = mobileActiveCourt ? courtTimelines[mobileActiveCourt.id] || [] : []

  const groups = groupBlocks(blocked)

  // Modal derived display info
  const activeModalData = selectedDetail || selectedBooking
  const canEditActiveModal =
    activeModalData && ['pending', 'approved'].includes(activeModalData.status)
  const isOngoingActiveModal =
    activeModalData &&
    activeModalData.status === 'approved' &&
    new Date(`${activeModalData.booking_date}T${selectedBooking?.slot_start || activeModalData.start_time}:00`) <=
      new Date()

  return (
    <div className="w-full space-y-5 pb-12">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-green-950">Schedule Management</h1>
        <p className="text-gray-900 text-sm">
          Inspect daily court occupancy, view booking details, adjust schedules, and block time slots
        </p>
      </div>

      {/* Global Booking Rules */}
      <BookingRules />

      {loading && <p className="text-gray-900 text-sm">Loading...</p>}

      {!loading && courts.length === 0 && (
        <div className="bg-green-900 text-white border border-green-800 rounded-2xl p-6 text-sm shadow-lg">
          No courts yet. Add a court in the Courts page first.
        </div>
      )}

      {courts.length > 0 && (
        <div className="space-y-5">
          {/* ================= DAILY COURT TIMETABLE ================= */}
          <section className="bg-green-900 text-white border border-green-800 rounded-2xl shadow-xl overflow-hidden">
            {/* Top Bar */}
            <div className="p-4 sm:p-6 border-b border-green-800 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex items-start sm:items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-green-950 border border-green-700 text-green-400 flex items-center justify-center shrink-0">
                    <CalendarDays size={19} />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base sm:text-lg font-bold text-white">Daily Court Timetable</h2>
                      <span className="text-xs font-medium text-green-300 bg-green-950/80 border border-green-700/70 px-2.5 py-0.5 rounded-full">
                        {formatDate(calDate)}
                      </span>
                    </div>
                    <p className="text-xs text-green-300/85 mt-0.5">
                      Click any booking block to view details or edit its court, date, or time
                    </p>
                  </div>
                </div>

                {/* Date Switcher */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCalDate((d) => shiftDate(d, -1))}
                    aria-label="Previous day"
                    className="h-9 w-9 rounded-xl bg-green-950 border border-green-700 hover:border-green-400 flex items-center justify-center text-green-200 transition cursor-pointer"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <input
                    type="date"
                    value={calDate}
                    onChange={(e) => setCalDate(e.target.value)}
                    className={inputClass}
                  />
                  <button
                    type="button"
                    onClick={() => setCalDate((d) => shiftDate(d, 1))}
                    aria-label="Next day"
                    className="h-9 w-9 rounded-xl bg-green-950 border border-green-700 hover:border-green-400 flex items-center justify-center text-green-200 transition cursor-pointer"
                  >
                    <ChevronRight size={16} />
                  </button>
                  {calDate !== today && (
                    <button
                      type="button"
                      onClick={() => setCalDate(today)}
                      className="h-9 text-xs font-bold bg-green-500 hover:bg-green-400 text-green-950 rounded-xl px-3.5 transition cursor-pointer"
                    >
                      Today
                    </button>
                  )}
                </div>
              </div>

              {/* Filter & Legend */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-green-800/80">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  {[
                    { key: 'all', label: 'All', badge: bookedHoursCount + peakHoursCount + openHoursCount },
                    { key: 'booked', label: 'Booked', badge: bookedHoursCount },
                    { key: 'peak', label: 'Peak Open', badge: peakHoursCount },
                    { key: 'open', label: 'Open', badge: openHoursCount },
                  ].map((f) => {
                    const active = cellFilter === f.key
                    return (
                      <button
                        key={f.key}
                        type="button"
                        onClick={() => setCellFilter(f.key)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold border transition cursor-pointer ${
                          active
                            ? 'bg-green-500 text-green-950 border-green-400'
                            : 'bg-green-950/75 text-green-200 border-green-800 hover:border-green-600'
                        }`}
                      >
                        <span>{f.label}</span>
                        <span
                          className={`text-[11px] px-1.5 rounded-full ${
                            active ? 'bg-green-950/20 text-green-950 font-bold' : 'bg-green-900 text-green-300'
                          }`}
                        >
                          {f.badge}
                        </span>
                      </button>
                    )
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[11px] text-green-200/90">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-emerald-400" /> Approved
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-yellow-400" /> Pending
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-sky-300" /> Completed
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-red-400" /> Blocked
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-amber-400" /> Peak
                  </span>
                </div>
              </div>
            </div>

            {calLoading ? (
              <div className="p-8 flex items-center justify-center gap-2 text-xs text-green-300">
                <Loader2 size={15} className="animate-spin" />
                <span>Loading daily court timetable...</span>
              </div>
            ) : (
              <>
                {/* ================= MOBILE VIEW (< lg) ================= */}
                <div className="lg:hidden p-4 space-y-3">
                  <div className="flex flex-wrap gap-1.5">
                    {courts.map((c) => {
                      const active = String(c.id) === String(mobileActiveCourt?.id)
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setMobileCalCourtId(String(c.id))}
                          className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                            active
                              ? 'bg-green-500 text-green-950 border-green-400'
                              : 'bg-green-950/80 text-green-200 border-green-800'
                          }`}
                        >
                          {c.name}
                        </button>
                      )
                    })}
                  </div>

                  <div className="space-y-2">
                    {mobileTimeline
                      .filter((item) => {
                        if (cellFilter === 'all') return true
                        if (cellFilter === 'booked') {
                          return ['booked', 'pending', 'completed'].includes(item.type)
                        }
                        return item.type === cellFilter
                      })
                      .map((item) => {
                        const isBooking = ['booked', 'pending', 'completed'].includes(item.type)
                        const isOpenClick = item.type === 'open' || item.type === 'peak'

                        if (isBooking) {
                          const isPending = item.type === 'pending'
                          const isCompleted = item.type === 'completed'
                          return (
                            <div
                              key={`${item.rowIndex}-${item.sub}`}
                              onClick={() => openBookingDetailModal(item.booking)}
                              className={`rounded-xl p-3 border-2 transition cursor-pointer active:scale-[0.99] ${
                                isPending
                                  ? 'bg-yellow-400/15 border-yellow-400/60 text-yellow-100'
                                  : isCompleted
                                  ? 'bg-sky-400/15 border-sky-400/50 text-sky-100'
                                  : 'bg-emerald-500/20 border-emerald-400/60 text-emerald-100'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <p className="font-bold text-sm text-white truncate">{item.label}</p>
                                <span
                                  className={`shrink-0 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                                    STATUS_PILL[item.statusLabel] || 'bg-green-400 text-green-950'
                                  }`}
                                >
                                  {item.statusLabel}
                                </span>
                              </div>
                              <p className="text-xs font-semibold opacity-90 mt-1">
                                {item.timeRange} ({item.span} hr{item.span > 1 ? 's' : ''})
                              </p>
                              <div className="flex items-center justify-between gap-2 mt-1.5 text-[11px]">
                                <span className="font-mono opacity-85">{item.sub}</span>
                                <span className="inline-flex items-center gap-1 font-bold text-white">
                                  <Eye size={11} /> Details
                                </span>
                              </div>
                            </div>
                          )
                        }

                        if (item.type === 'blocked') {
                          return (
                            <div
                              key={`blk-${item.rowIndex}`}
                              className="rounded-xl bg-red-500/15 border border-red-400/45 p-3 flex items-center justify-between gap-2 text-xs text-red-200"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <Lock size={14} className="shrink-0 text-red-300" />
                                <div className="min-w-0">
                                  <p className="font-bold truncate">{item.label}</p>
                                  <p className="text-[11px] opacity-80">{item.timeRange}</p>
                                </div>
                              </div>
                              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-red-500/30">
                                Blocked
                              </span>
                            </div>
                          )
                        }

                        return (
                          <div
                            key={`slot-${item.rowIndex}`}
                            onClick={() =>
                              isOpenClick &&
                              quickFillBlock(mobileActiveCourt.id, item.slotStart, item.slotEnd)
                            }
                            className={`rounded-xl px-3.5 py-2.5 border flex items-center justify-between gap-2 text-xs ${
                              item.type === 'peak'
                                ? 'bg-amber-400/10 border-amber-400/35 text-amber-200 cursor-pointer'
                                : item.type === 'open'
                                ? 'bg-green-950/60 border-green-800 text-green-200 cursor-pointer'
                                : 'bg-black/20 border-green-900/50 text-green-300/40 italic'
                            }`}
                          >
                            <span className="font-mono font-semibold">{item.timeRange}</span>
                            <span className="inline-flex items-center gap-1 font-semibold">
                              {item.type === 'peak' && <Flame size={12} className="text-amber-300" />}
                              {item.label}
                            </span>
                          </div>
                        )
                      })}
                  </div>
                </div>

                {/* ================= DESKTOP VIEW (lg:) ================= */}
                <div className="hidden lg:block overflow-auto max-h-[540px]">
                  <table className="w-full text-left text-xs border-collapse table-fixed">
                    <thead className="sticky top-0 z-20 bg-green-950 text-green-300 uppercase tracking-wider border-b border-green-800">
                      <tr>
                        <th className="sticky left-0 z-30 bg-green-950 px-4 py-3 w-36 border-r border-green-800">
                          Time
                        </th>
                        {courts.map((c) => (
                          <th
                            key={c.id}
                            className="px-3 py-3 border-r border-green-800/80 last:border-r-0"
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="truncate text-white font-bold">{c.name}</span>
                              {c.peak_hourly_rate != null && (
                                <span className="shrink-0 inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-300 bg-amber-400/15 border border-amber-400/30 px-1.5 py-0.5 rounded-full">
                                  <Flame size={9} /> Peak
                                </span>
                              )}
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-green-800/60">
                      {hoursGrid.map((slot, rowIdx) => (
                        <tr key={slot.start} style={{ height: `${ROW_H}px` }}>
                          <td className="sticky left-0 z-10 bg-green-950 px-4 py-2 font-mono text-[11px] font-semibold text-green-200 whitespace-nowrap border-r border-green-800 align-top">
                            {fmt12(slot.start)}
                            <span className="block text-[10px] text-green-400/70">
                              to {fmt12(slot.end)}
                            </span>
                          </td>

                          {courts.map((c) => {
                            const cell = desktopCellMap[c.id]?.[rowIdx]
                            if (cell === 'covered' || !cell) return null

                            const dimmed =
                              cellFilter !== 'all' &&
                              !(
                                (cellFilter === 'booked' &&
                                  ['booked', 'pending', 'completed'].includes(cell.type)) ||
                                cell.type === cellFilter
                              )

                            const isBooking = ['booked', 'pending', 'completed'].includes(cell.type)
                            const isOpenClick = cell.type === 'open' || cell.type === 'peak'
                            const blockHeightPx = cell.span * ROW_H - 10

                            return (
                              <td
                                key={c.id}
                                rowSpan={cell.span}
                                onClick={() => {
                                  if (isBooking) openBookingDetailModal(cell.booking)
                                  else if (isOpenClick)
                                    quickFillBlock(c.id, cell.slotStart, cell.slotEnd)
                                }}
                                title={
                                  isBooking
                                    ? `${cell.label} (${cell.timeRange}) — Click to see booking details`
                                    : isOpenClick
                                    ? `${cell.label} — Click to quick-block`
                                    : cell.label
                                }
                                className={`p-1 border-r border-green-800/50 last:border-r-0 align-top transition-opacity ${
                                  dimmed ? 'opacity-25' : 'opacity-100'
                                } ${isBooking || isOpenClick ? 'cursor-pointer' : ''}`}
                              >
                                {isBooking && (
                                  <div
                                    style={{ height: `${blockHeightPx}px` }}
                                    className={`w-full overflow-hidden rounded-xl border-2 flex flex-col justify-between transition ${
                                      cell.span === 1 ? 'px-2.5 py-1.5' : 'p-3'
                                    } ${
                                      cell.type === 'pending'
                                        ? 'bg-yellow-400/20 hover:bg-yellow-400/30 border-yellow-400/65 text-yellow-100'
                                        : cell.type === 'completed'
                                        ? 'bg-sky-400/15 hover:bg-sky-400/25 border-sky-400/50 text-sky-100'
                                        : 'bg-emerald-500/25 hover:bg-emerald-500/35 border-emerald-400/65 text-emerald-100'
                                    }`}
                                  >
                                    <div className="min-w-0">
                                      <div className="flex items-center justify-between gap-1.5">
                                        <p className="font-bold text-xs sm:text-sm text-white truncate">
                                          {cell.label}
                                        </p>
                                        <span
                                          className={`shrink-0 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full ${
                                            STATUS_PILL[cell.statusLabel] || 'bg-emerald-400 text-green-950'
                                          }`}
                                        >
                                          {cell.statusLabel}
                                        </span>
                                      </div>
                                      {cell.span > 1 && (
                                        <p className="text-xs font-semibold opacity-95 mt-1">
                                          {cell.timeRange} ({cell.span} hrs)
                                        </p>
                                      )}
                                    </div>

                                    <div
                                      className={`flex items-center justify-between gap-1 text-[10px] ${
                                        cell.span > 1 ? 'pt-2 border-t border-white/15' : ''
                                      }`}
                                    >
                                      <span className="font-mono opacity-85 truncate">{cell.sub}</span>
                                      <div className="flex items-center gap-1 shrink-0">
                                        {Number(cell.booking?.borrowed_qty) > 0 && (
                                          <span className="inline-flex items-center gap-0.5 bg-amber-400/25 text-amber-200 px-1.5 py-0.5 rounded font-semibold">
                                            <Package size={9} /> {cell.booking.borrowed_qty}
                                          </span>
                                        )}
                                        <span className="inline-flex items-center gap-0.5 font-bold text-white bg-black/25 px-1.5 py-0.5 rounded">
                                          <Eye size={9} /> View
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                )}

                                {cell.type === 'blocked' && (
                                  <div
                                    style={{ height: `${blockHeightPx}px` }}
                                    className="w-full overflow-hidden rounded-xl bg-red-500/15 border border-red-400/45 p-2.5 flex flex-col justify-between text-red-200"
                                  >
                                    <div className="flex items-center gap-1.5">
                                      <Lock size={12} className="shrink-0 text-red-300" />
                                      <span className="font-bold truncate">{cell.label}</span>
                                    </div>
                                    {cell.span > 1 && (
                                      <span className="text-[11px] opacity-80">{cell.timeRange}</span>
                                    )}
                                  </div>
                                )}

                                {cell.type === 'peak' && (
                                  <div
                                    style={{ height: `${blockHeightPx}px` }}
                                    className="w-full rounded-xl bg-amber-400/10 hover:bg-amber-400/20 border border-amber-400/35 px-2.5 py-1.5 flex items-center justify-between gap-1 text-amber-200 transition"
                                  >
                                    <span className="inline-flex items-center gap-1 truncate font-semibold">
                                      <Flame size={11} className="shrink-0 text-amber-300" />
                                      {cell.label}
                                    </span>
                                    <Plus size={12} className="shrink-0 opacity-60" />
                                  </div>
                                )}

                                {cell.type === 'open' && (
                                  <div
                                    style={{ height: `${blockHeightPx}px` }}
                                    className="w-full rounded-xl bg-green-950/55 hover:bg-green-950 border border-green-800/80 hover:border-green-500/60 px-2.5 py-1.5 flex items-center justify-between gap-1 text-green-300/85 transition"
                                  >
                                    <span className="truncate font-medium">{cell.label}</span>
                                    <Plus size={12} className="shrink-0 opacity-50" />
                                  </div>
                                )}

                                {cell.type === 'closed' && (
                                  <div
                                    style={{ height: `${blockHeightPx}px` }}
                                    className="w-full rounded-xl bg-black/20 px-2.5 py-1.5 flex items-center text-green-300/35 italic"
                                  >
                                    {cell.label}
                                  </div>
                                )}
                              </td>
                            )
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          {/* Clickable Court Tabs Bar (No Swipe Left/Right) */}
          <div className="flex flex-wrap items-center gap-1.5 bg-white/90 border border-green-300 rounded-2xl p-2 shadow-2xs">
            <div
              ref={tabsRef}
              role="tablist"
              aria-label="Select court"
              className="flex-1 min-w-0 flex flex-wrap items-center gap-1.5"
            >
              {courts.map((c) => {
                const active = String(c.id) === String(courtId)
                return (
                  <button
                    key={c.id}
                    ref={(el) => {
                      tabItemRefs.current[String(c.id)] = el
                    }}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setCourtId(String(c.id))}
                    className={`whitespace-nowrap inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-green-900 text-white shadow-sm'
                        : 'text-green-950/75 hover:text-green-950 hover:bg-green-900/10'
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        active ? 'bg-green-400' : 'bg-green-700/35'
                      }`}
                    />
                    {c.name}
                  </button>
                )
              })}
            </div>

            <div className="hidden md:flex items-center gap-1.5 text-xs text-green-900/80 pl-2 pr-2.5 border-l border-green-200 shrink-0">
              <Layers size={14} className="text-green-700" />
              <span>{courts.length} court(s)</span>
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 bg-red-100 text-red-700 border border-red-300 p-3 rounded-lg text-sm">
              <AlertCircle size={16} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Equal-Height 2-Column Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Weekly Hours Card (7 cols) */}
            <section className="lg:col-span-7 min-w-0 bg-green-900 text-white border border-green-800 rounded-2xl shadow-lg flex flex-col justify-between overflow-hidden">
              <div className="p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-green-800 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="h-9 w-9 rounded-xl bg-green-950/80 border border-green-700 text-green-400 flex items-center justify-center shrink-0">
                      <Clock size={18} />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-white">Weekly hours</h2>
                      <p className="text-xs text-green-300">Configure daily opening and closing times</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => applyPresetToWeek('06:00', '22:00')}
                      className="text-xs bg-green-950/70 hover:bg-green-800 border border-green-700 text-green-200 rounded-lg px-2.5 py-1.5 transition cursor-pointer"
                    >
                      6 AM – 10 PM
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPresetToWeek('00:00', '23:59')}
                      className="text-xs bg-green-950/70 hover:bg-green-800 border border-green-700 text-green-200 rounded-lg px-2.5 py-1.5 transition cursor-pointer"
                    >
                      24 Hours
                    </button>
                    <button
                      type="button"
                      onClick={applyMondayToAll}
                      className="inline-flex items-center gap-1.5 text-xs border border-green-500 text-green-100 hover:bg-green-800 rounded-lg px-3 py-1.5 transition cursor-pointer"
                    >
                      {copiedMon ? <Check size={13} className="text-green-400" /> : <Copy size={13} />}
                      {copiedMon ? 'Copied!' : 'Copy Monday to all'}
                    </button>
                  </div>
                </div>

                {!hasSaved && (
                  <p className="text-xs bg-yellow-400/20 text-yellow-200 border border-yellow-400/40 rounded-lg p-2.5">
                    No schedule saved yet. Adjust the hours below, then click Save schedule.
                  </p>
                )}

                <div className="divide-y divide-green-800/80">
                  {week.map((d) => {
                    const label = DAYS.find((x) => x.value === d.day_of_week).label
                    return (
                      <div
                        key={d.day_of_week}
                        className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <label className="flex items-center gap-3 cursor-pointer sm:w-40 shrink-0 select-none">
                          <input
                            type="checkbox"
                            checked={d.is_open}
                            onChange={(e) => updateDay(d.day_of_week, 'is_open', e.target.checked)}
                            className="sr-only peer"
                          />
                          <span className="relative w-10 h-5 bg-green-950 border border-green-700 rounded-full transition peer-checked:bg-green-500 peer-checked:border-green-400 after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:after:translate-x-5" />
                          <span className={`font-medium text-sm ${d.is_open ? 'text-white' : 'text-green-300/60'}`}>
                            {label}
                          </span>
                        </label>

                        {d.is_open ? (
                          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:flex">
                            <input
                              type="time"
                              value={d.opening_time}
                              onChange={(e) => updateDay(d.day_of_week, 'opening_time', e.target.value)}
                              className={`${inputClass} w-full sm:w-auto`}
                            />
                            <span className="text-green-300 text-xs text-center">to</span>
                            <input
                              type="time"
                              value={d.closing_time}
                              onChange={(e) => updateDay(d.day_of_week, 'closing_time', e.target.value)}
                              className={`${inputClass} w-full sm:w-auto`}
                            />
                          </div>
                        ) : (
                          <span className="inline-flex items-center self-start sm:self-auto px-3 py-1 rounded-full text-xs font-medium bg-green-950/70 border border-green-800 text-green-300">
                            Closed
                          </span>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-green-800 bg-green-950/60 px-5 sm:px-6 py-4 mt-auto">
                <div>
                  {courts.length > 1 ? (
                    <label className="flex items-center gap-2.5 cursor-pointer text-sm text-green-100">
                      <input
                        type="checkbox"
                        checked={applyAll}
                        onChange={(e) => setApplyAll(e.target.checked)}
                        className="h-4 w-4 accent-green-500 rounded"
                      />
                      <span>Apply to all {courts.length} courts</span>
                    </label>
                  ) : (
                    <span className="text-xs text-green-300/75">Applies to selected court</span>
                  )}
                </div>

                <div className="flex items-center gap-3 ml-auto">
                  {msg && (
                    <span className="inline-flex items-center gap-1 text-green-300 text-xs font-medium">
                      <CheckCircle2 size={14} />
                      {msg}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={saveWeek}
                    disabled={saving}
                    className="inline-flex items-center gap-2 bg-green-500 hover:bg-green-400 text-green-950 font-semibold rounded-lg px-5 py-2 text-sm disabled:opacity-50 transition cursor-pointer"
                  >
                    {saving && <Loader2 size={14} className="animate-spin" />}
                    {saving ? 'Saving...' : 'Save schedule'}
                  </button>
                </div>
              </div>
            </section>

            {/* Blocked Slots Card (5 cols) */}
            <section
              ref={blockFormRef}
              className="lg:col-span-5 min-w-0 bg-green-900 text-white border border-green-800 rounded-2xl shadow-lg flex flex-col justify-between overflow-hidden"
            >
              <div className="p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-3 border-b border-green-800 pb-4">
                  <div className="h-9 w-9 rounded-xl bg-green-950/80 border border-green-700 text-green-400 flex items-center justify-center shrink-0">
                    <CalendarOff size={18} />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-white">Blocked slots</h2>
                    <p className="text-xs text-green-300">
                      Block maintenance, holidays, or private events
                    </p>
                  </div>
                </div>

                <form
                  onSubmit={addBlock}
                  className="bg-green-950/50 border border-green-800 rounded-xl p-4 space-y-3"
                >
                  {blockError && (
                    <div className="flex items-center gap-2 bg-red-500/20 text-red-200 border border-red-400/40 text-xs p-2.5 rounded-lg">
                      <AlertCircle size={14} className="shrink-0" />
                      <span>{blockError}</span>
                    </div>
                  )}
                  {blockMsg && (
                    <div className="flex items-center gap-2 bg-green-500/20 text-green-200 border border-green-400/40 text-xs p-2.5 rounded-lg">
                      <CheckCircle2 size={14} className="shrink-0" />
                      <span>{blockMsg}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="block text-xs text-green-200">
                      From
                      <input
                        type="date"
                        required
                        min={today}
                        value={blockForm.block_date}
                        onChange={(e) => setBlockField('block_date', e.target.value)}
                        className={`${inputClass} w-full mt-1`}
                      />
                    </label>
                    <label className="block text-xs text-green-200">
                      Until (optional)
                      <input
                        type="date"
                        min={blockForm.block_date || today}
                        value={blockForm.end_date}
                        onChange={(e) => setBlockField('end_date', e.target.value)}
                        className={`${inputClass} w-full mt-1`}
                      />
                    </label>
                  </div>

                  <label className="flex items-center gap-2.5 cursor-pointer select-none pt-0.5">
                    <input
                      type="checkbox"
                      checked={blockForm.all_day}
                      onChange={(e) => setBlockField('all_day', e.target.checked)}
                      className="sr-only peer"
                    />
                    <span className="relative w-9 h-5 bg-green-950 border border-green-700 rounded-full transition peer-checked:bg-green-500 peer-checked:border-green-400 after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:after:translate-x-4" />
                    <span className="text-sm text-green-100">All day</span>
                  </label>

                  {!blockForm.all_day && (
                    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                      <input
                        type="time"
                        required
                        value={blockForm.start_time}
                        onChange={(e) => setBlockField('start_time', e.target.value)}
                        className={`${inputClass} w-full`}
                      />
                      <span className="text-green-300 text-xs">to</span>
                      <input
                        type="time"
                        required
                        value={blockForm.end_time}
                        onChange={(e) => setBlockField('end_time', e.target.value)}
                        className={`${inputClass} w-full`}
                      />
                    </div>
                  )}

                  <div>
                    <input
                      placeholder="Reason (e.g. Maintenance, Holiday)"
                      value={blockForm.reason}
                      onChange={(e) => setBlockField('reason', e.target.value)}
                      className={`${inputClass} w-full placeholder-green-300/60`}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    {courts.length > 1 ? (
                      <label className="flex items-center gap-2 cursor-pointer text-xs text-green-200">
                        <input
                          type="checkbox"
                          checked={blockForm.all_courts}
                          onChange={(e) => setBlockField('all_courts', e.target.checked)}
                          className="h-4 w-4 accent-green-500 rounded"
                        />
                        <span>Apply to all {courts.length} courts</span>
                      </label>
                    ) : (
                      <span />
                    )}

                    <button
                      disabled={adding}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 bg-green-500 hover:bg-green-400 text-green-950 font-semibold rounded-lg px-4 py-2 text-sm disabled:opacity-50 transition cursor-pointer"
                    >
                      {adding && <Loader2 size={14} className="animate-spin" />}
                      {adding ? 'Blocking...' : 'Block slot'}
                    </button>
                  </div>
                </form>

                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-green-200">
                      Upcoming blocked slots
                    </h3>
                    <span className="text-xs text-green-300/75">{groups.length} active</span>
                  </div>

                  {groups.length === 0 ? (
                    <div className="border border-dashed border-green-700/80 bg-green-950/35 rounded-xl p-5 text-center">
                      <p className="text-green-300 text-sm">
                        No upcoming blocked slots for this court.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-0.5">
                      {groups.map((g) => (
                        <div
                          key={g.ids[0]}
                          className="flex items-center justify-between gap-3 bg-green-950 border border-green-800 rounded-xl p-3"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-sm text-white">
                              {g.from === g.to
                                ? formatDate(g.from)
                                : `${formatDate(g.from)} - ${formatDate(g.to)}`}
                            </p>
                            <p className="text-xs text-green-200 mt-0.5">
                              {g.start_time === '00:00' && g.end_time === '23:59'
                                ? 'All day'
                                : `${g.start_time} - ${g.end_time}`}
                            </p>
                            <p className="text-xs text-green-300 truncate mt-0.5">
                              {g.reason || 'No reason given'}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeGroup(g)}
                            className="shrink-0 inline-flex items-center gap-1 border border-red-400/70 text-red-300 hover:bg-red-500/20 rounded-lg px-2.5 py-1.5 text-xs transition cursor-pointer"
                          >
                            <Trash2 size={13} />
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ================= BOOKING DETAILS + INLINE SCHEDULE EDIT MODAL (STAYS ON SCHEDULE) ================= */}
      {selectedBooking && (
        <div
          onClick={closeBookingModal}
          className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 z-50"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-green-950 border border-green-800 text-white rounded-2xl w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl"
          >
            {/* STICKY TOP HEADER */}
            <div className="shrink-0 bg-green-950/95 backdrop-blur-md border-b border-green-800 px-5 sm:px-6 py-4 flex items-center justify-between gap-3 z-20">
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-mono text-lg font-bold text-green-400">
                    {selectedBooking.reference_no}
                  </p>
                  <button
                    type="button"
                    onClick={() => copyRef(selectedBooking.reference_no)}
                    title="Copy reference"
                    className="text-green-400/80 hover:text-white cursor-pointer"
                  >
                    {copiedRef === selectedBooking.reference_no ? (
                      <Check size={14} />
                    ) : (
                      <Copy size={14} />
                    )}
                  </button>
                </div>
                <p className="text-xs text-green-300">
                  {selectedBooking.created_at
                    ? `Booked ${fmtDateTime(selectedBooking.created_at)}`
                    : formatDate(selectedBooking.booking_date)}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span
                  className={`text-xs px-3 py-1 rounded-full font-bold capitalize ${
                    STATUS_PILL[selectedBooking.status] || 'bg-green-400 text-green-950'
                  }`}
                >
                  {isOngoingActiveModal ? 'Ongoing' : selectedBooking.status}
                </span>
                <button
                  type="button"
                  onClick={closeBookingModal}
                  aria-label="Close modal"
                  className="p-2 rounded-xl bg-green-900/80 border border-green-700/80 text-green-200 hover:bg-red-500/20 hover:border-red-400/60 hover:text-white transition cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* SCROLLABLE CONTENT BODY */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
              {editMsg && (
                <div className="flex items-center gap-2 bg-green-500/20 text-green-200 border border-green-400/40 text-xs p-3 rounded-xl">
                  <CheckCircle2 size={15} className="shrink-0 text-green-400" />
                  <span>{editMsg}</span>
                </div>
              )}

              {editError && (
                <div className="flex items-center gap-2 bg-red-500/20 text-red-200 border border-red-400/40 text-xs p-3 rounded-xl">
                  <AlertCircle size={15} className="shrink-0 text-red-400" />
                  <span>{editError}</span>
                </div>
              )}

              {/* Customer Details */}
              <section className="bg-green-900/60 border border-green-800/80 rounded-xl p-4 space-y-2">
                <h3 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-green-400">
                  <User size={13} />
                  Customer
                </h3>
                <DetailRow label="Name">
                  {selectedDetail?.customer_name || selectedBooking.customer_name}
                </DetailRow>
                <DetailRow label="Email">
                  {selectedDetail?.customer_email || selectedBooking.customer_email || '-'}
                </DetailRow>
                {selectedDetail?.customer_contact && (
                  <DetailRow label="Contact">{selectedDetail.customer_contact}</DetailRow>
                )}
              </section>

              {/* Schedule Details + Edit Button Inside Details */}
              <section className="bg-green-900/60 border border-green-800/80 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-green-400">
                    <CalendarDays size={13} />
                    Court & Schedule
                  </h3>

                  {canEditActiveModal && !isEditingSched && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsEditingSched(true)
                        setEditError('')
                        setEditMsg('')
                      }}
                      className="inline-flex items-center gap-1.5 bg-green-500 hover:bg-green-400 text-green-950 font-bold text-xs px-3 py-1.5 rounded-lg transition cursor-pointer"
                    >
                      <Pencil size={12} />
                      Edit Schedule
                    </button>
                  )}
                </div>

                {!isEditingSched ? (
                  <div className="space-y-2">
                    <DetailRow label="Date">
                      {formatDate(selectedDetail?.booking_date || selectedBooking.booking_date)}
                    </DetailRow>
                    {selectedDetail?.slots?.length > 0 ? (
                      <DetailRow label="Slot(s)">
                        {selectedDetail.slots
                          .map(
                            (s) =>
                              `${s.court_name}: ${fmt12(s.start_time)} – ${fmt12(s.end_time)}`
                          )
                          .join(' · ')}
                      </DetailRow>
                    ) : (
                      <>
                        <DetailRow label="Court">
                          {selectedBooking.slot_court_name || selectedBooking.court_name}
                        </DetailRow>
                        <DetailRow label="Time">
                          {fmt12(selectedBooking.slot_start || selectedBooking.start_time)} –{' '}
                          {fmt12(selectedBooking.slot_end || selectedBooking.end_time)}
                        </DetailRow>
                      </>
                    )}
                    {!canEditActiveModal && (
                      <p className="text-[11px] text-sky-300/85 pt-1">
                        Completed bookings can no longer have their schedule modified.
                      </p>
                    )}
                  </div>
                ) : (
                  <form onSubmit={submitDirectEdit} className="space-y-3 pt-1 border-t border-green-800">
                    <p className="text-xs text-amber-200">
                      Adjust court, date, or time (allowed for pending, approved, and ongoing sessions):
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <label className="block text-xs text-green-200">
                        Court
                        <select
                          value={editForm.court_id}
                          onChange={(e) => setEditForm({ ...editForm, court_id: e.target.value })}
                          className="mt-1 w-full rounded-xl p-2 text-sm bg-green-950 text-white border border-green-700"
                        >
                          {courts.map((c) => (
                            <option key={c.id} value={String(c.id)}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="block text-xs text-green-200">
                        Date
                        <input
                          type="date"
                          required
                          value={editForm.booking_date}
                          onChange={(e) => setEditForm({ ...editForm, booking_date: e.target.value })}
                          className="mt-1 w-full rounded-xl p-2 text-sm bg-green-950 text-white border border-green-700 [color-scheme:dark]"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="block text-xs text-green-200">
                        Start Time
                        <input
                          type="time"
                          required
                          value={editForm.start_time}
                          onChange={(e) => setEditForm({ ...editForm, start_time: e.target.value })}
                          className="mt-1 w-full rounded-xl p-2 text-sm bg-green-950 text-white border border-green-700 [color-scheme:dark]"
                        />
                      </label>

                      <label className="block text-xs text-green-200">
                        End Time
                        <input
                          type="time"
                          required
                          value={editForm.end_time}
                          onChange={(e) => setEditForm({ ...editForm, end_time: e.target.value })}
                          className="mt-1 w-full rounded-xl p-2 text-sm bg-green-950 text-white border border-green-700 [color-scheme:dark]"
                        />
                      </label>
                    </div>

                    <label className="block text-xs text-green-200">
                      Reason for adjustment (logged & emailed to customer){' '}
                      <span className="text-red-300">*</span>
                      <textarea
                        rows="2"
                        required
                        value={editForm.reason}
                        onChange={(e) => setEditForm({ ...editForm, reason: e.target.value })}
                        placeholder="e.g. Court maintenance — moved to adjacent court"
                        className="mt-1 w-full rounded-xl p-2 text-sm bg-green-950 text-white placeholder-green-300/60 border border-green-700 focus:outline-none focus:border-green-400"
                      />
                    </label>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setIsEditingSched(false)
                          setEditError('')
                        }}
                        className="flex-1 border border-green-700 text-green-100 hover:bg-green-950 rounded-xl py-2 text-xs font-semibold cursor-pointer"
                      >
                        Cancel Edit
                      </button>
                      <button
                        type="submit"
                        disabled={editBusy}
                        className="flex-1 bg-green-500 hover:bg-green-400 text-green-950 font-bold rounded-xl py-2 text-xs disabled:opacity-50 cursor-pointer"
                      >
                        {editBusy ? 'Saving...' : 'Save Schedule Change'}
                      </button>
                    </div>
                  </form>
                )}
              </section>

              {/* Rentals & Payment Summary */}
              {detailLoading ? (
                <p className="text-xs text-green-300 text-center py-2">Loading full details...</p>
              ) : (
                <>
                  {selectedDetail?.rentals?.length > 0 && (
                    <section className="bg-green-900/60 border border-green-800/80 rounded-xl p-4 space-y-2">
                      <h3 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-green-400">
                        <Package size={13} />
                        Equipment Rentals
                      </h3>
                      {selectedDetail.rentals.map((r) => (
                        <DetailRow key={r.id} label={`${r.item_name} × ${r.quantity}`}>
                          <span className="capitalize">{r.borrow_status.replace('_', ' ')}</span>
                        </DetailRow>
                      ))}
                    </section>
                  )}

                  <section className="bg-green-900/60 border border-green-800/80 rounded-xl p-4 space-y-2">
                    <h3 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-green-400">
                      <CreditCard size={13} />
                      Payment Summary
                    </h3>
                    <DetailRow label="Method">
                      <span className="uppercase">{selectedBooking.payment_method}</span>
                    </DetailRow>
                    <DetailRow label="Payment Status">
                      <span
                        className={`text-xs px-2.5 py-0.5 rounded-full font-semibold ${
                          PAY_BADGE[selectedBooking.payment_status]
                        }`}
                      >
                        {PAY_LABEL[selectedBooking.payment_status]}
                      </span>
                    </DetailRow>
                    <DetailRow label="Total Amount">
                      <span className="text-green-300 font-bold">
                        {money(selectedBooking.total_amount)}
                      </span>
                    </DetailRow>
                  </section>
                </>
              )}
            </div>

            {/* STICKY BOTTOM CLOSE FOOTER */}
            <div className="shrink-0 bg-green-950/95 backdrop-blur-md border-t border-green-800 px-5 sm:px-6 py-3.5 z-20">
              <button
                type="button"
                onClick={closeBookingModal}
                className="w-full border border-green-700 bg-green-900/60 text-green-100 hover:bg-green-900 hover:text-white font-semibold rounded-xl py-2.5 transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}