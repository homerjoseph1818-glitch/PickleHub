import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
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
  ExternalLink,
  X,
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
  const h = Number(t.slice(0, 2)) % 24
  return `${h % 12 || 12}:${t.slice(3, 5)} ${h >= 12 ? 'PM' : 'AM'}`
}

const inputClass =
  'min-w-0 rounded-xl px-3 py-2 text-sm bg-green-950 text-white border border-green-700 hover:border-green-500 focus:outline-none focus:border-green-400 transition [color-scheme:dark]'

const formatDate = (s) =>
  new Date(`${s}T00:00:00`).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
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
  const [allBookings, setAllBookings] = useState([])
  const [allSchedules, setAllSchedules] = useState({})
  const [calLoading, setCalLoading] = useState(false)
  const [cellFilter, setCellFilter] = useState('all') // 'all' | 'booked' | 'peak' | 'open'
  const [inspectedBooking, setInspectedBooking] = useState(null)
  const [copiedRef, setCopiedRef] = useState('')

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
        setCourtId((cur) =>
          data.some((c) => String(c.id) === cur) ? cur : String(data[0]?.id ?? '')
        )
        loadTimetableData(data)
      })
      .catch((err) => setError(err.response?.data?.message || 'Failed to load courts'))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    setInspectedBooking(null)
  }, [calDate])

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

  const scrollTabs = (dir) => {
    if (!tabsRef.current) return
    tabsRef.current.scrollBy({ left: dir * 220, behavior: 'smooth' })
  }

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

  /* ---------- Daily Timetable Matrix Calculation ---------- */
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

  const getCellState = (court, slot) => {
    const schedData = allSchedules[court.id]
    const dayRule = schedData?.weekly?.find((d) => d.day_of_week === calDow)

    if (court.status !== 'available') {
      return { type: 'closed', label: court.status === 'maintenance' ? 'Maintenance' : 'Unavailable' }
    }
    if (dayRule && !dayRule.is_open) {
      return { type: 'closed', label: 'Closed' }
    }
    if (dayRule) {
      const oM = toMin(dayRule.opening_time)
      const cM = endMin(dayRule.closing_time)
      if (slot.startM < oM || slot.startM + 60 > cM) {
        return { type: 'closed', label: 'Closed' }
      }
    }

    const blk = (schedData?.blocked || []).find(
      (b) =>
        b.block_date === calDate &&
        toMin(b.start_time) < slot.startM + 60 &&
        endMin(b.end_time) > slot.startM
    )
    if (blk) {
      return { type: 'blocked', label: blk.reason || 'Blocked' }
    }

    const booking = allBookings.find(
      (b) =>
        String(b.court_id) === String(court.id) &&
        b.booking_date === calDate &&
        ['pending', 'approved', 'completed'].includes(b.status) &&
        toMin(b.start_time) < slot.startM + 60 &&
        endMin(b.end_time) > slot.startM
    )
    if (booking) {
      return {
        type: booking.status === 'pending' ? 'pending' : 'booked',
        label: booking.customer_name,
        sub: booking.reference_no,
        booking,
      }
    }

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

    return {
      type: isPeak ? 'peak' : 'open',
      label: isPeak
        ? `₱${Number(court.peak_hourly_rate).toFixed(0)}/hr`
        : `₱${Number(court.hourly_rate).toFixed(0)}/hr`,
    }
  }

  // Compute day stats across all visible cells
  let bookedCount = 0
  let peakCount = 0
  let openCount = 0
  hoursGrid.forEach((slot) => {
    courts.forEach((c) => {
      const st = getCellState(c, slot)
      if (st.type === 'booked' || st.type === 'pending') bookedCount += 1
      else if (st.type === 'peak') peakCount += 1
      else if (st.type === 'open') openCount += 1
    })
  })

  const groups = groupBlocks(blocked)

  return (
    <div className="w-full space-y-5 pb-12">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-green-950">Schedule Management</h1>
        <p className="text-gray-900 text-sm">
          Inspect daily court occupancy, configure weekly hours, and block time slots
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
          {/* ================= POLISHED DAILY COURT TIMETABLE ================= */}
          <section className="bg-green-900 text-white border border-green-800 rounded-2xl shadow-xl overflow-hidden">
            {/* Top Bar: Title + Date Switcher + Quick Counters */}
            <div className="p-5 sm:p-6 border-b border-green-800 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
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
                      Click a booked slot to inspect details, or an open slot to quick-fill Block Slot
                    </p>
                  </div>
                </div>

                {/* Date Switcher Controls */}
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

              {/* Filter & Summary Pills */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-green-800/80">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  {[
                    { key: 'all', label: 'All Slots', badge: bookedCount + peakCount + openCount },
                    { key: 'booked', label: 'Booked / Pending', badge: bookedCount },
                    { key: 'peak', label: 'Peak Open', badge: peakCount },
                    { key: 'open', label: 'Regular Open', badge: openCount },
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
                          className={`text-[11px] px-1.5 py-0.2 rounded-full ${
                            active ? 'bg-green-950/20 text-green-950 font-bold' : 'bg-green-900 text-green-300'
                          }`}
                        >
                          {f.badge}
                        </span>
                      </button>
                    )
                  })}
                </div>

                {/* Color Legend */}
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-green-200/90">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-emerald-400" /> Approved
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-yellow-400" /> Pending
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

            {/* Inspected Booking Bar (when admin clicks a booked/pending slot) */}
            {inspectedBooking && (
              <div className="px-5 py-3 bg-emerald-950/90 border-b border-emerald-500/35 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-bold text-emerald-300 uppercase tracking-wider text-[11px]">
                    Selected Slot
                  </span>
                  <span className="font-bold text-white">{inspectedBooking.customer_name}</span>
                  <span className="text-emerald-200">
                    {inspectedBooking.court_name} · {fmt12(inspectedBooking.start_time)} –{' '}
                    {fmt12(inspectedBooking.end_time)}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyRef(inspectedBooking.reference_no)}
                    className="inline-flex items-center gap-1 font-mono bg-green-950 border border-emerald-500/40 text-emerald-300 px-2 py-0.5 rounded-md cursor-pointer"
                  >
                    {inspectedBooking.reference_no}
                    {copiedRef === inspectedBooking.reference_no ? <Check size={11} /> : <Copy size={11} />}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <Link
                    to="/admin/bookings"
                    className="inline-flex items-center gap-1 bg-emerald-500 hover:bg-emerald-400 text-green-950 font-bold px-3 py-1 rounded-lg transition"
                  >
                    Manage in Bookings <ExternalLink size={12} />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setInspectedBooking(null)}
                    aria-label="Dismiss slot info"
                    className="p-1 text-emerald-300 hover:text-white cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>
            )}

            {/* Timetable Grid with Sticky Left Time Axis */}
            <div className="overflow-auto max-h-[420px]">
              {calLoading ? (
                <div className="p-8 flex items-center justify-center gap-2 text-xs text-green-300">
                  <Loader2 size={15} className="animate-spin" />
                  <span>Loading daily court timetable...</span>
                </div>
              ) : (
                <table className="w-full min-w-[720px] text-left text-xs border-collapse">
                  <thead className="sticky top-0 z-20 bg-green-950 text-green-300 uppercase tracking-wider border-b border-green-800">
                    <tr>
                      <th className="sticky left-0 z-30 bg-green-950 px-4 py-3 w-36 border-r border-green-800">
                        Time Slot
                      </th>
                      {courts.map((c) => (
                        <th
                          key={c.id}
                          className="px-3 py-3 border-r border-green-800/80 last:border-r-0 min-w-[145px]"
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
                    {hoursGrid.map((slot) => (
                      <tr key={slot.start} className="group hover:bg-green-800/15">
                        <td className="sticky left-0 z-10 bg-green-950/95 group-hover:bg-green-950 px-4 py-2 font-mono text-[11px] font-semibold text-green-200 whitespace-nowrap border-r border-green-800">
                          {fmt12(slot.start)} – {fmt12(slot.end)}
                        </td>
                        {courts.map((c) => {
                          const cell = getCellState(c, slot)
                          const dimmed =
                            cellFilter !== 'all' &&
                            !(
                              (cellFilter === 'booked' &&
                                (cell.type === 'booked' || cell.type === 'pending')) ||
                              cell.type === cellFilter
                            )

                          const isOpenClick = cell.type === 'open' || cell.type === 'peak'
                          const isBookingClick = cell.type === 'booked' || cell.type === 'pending'

                          return (
                            <td
                              key={c.id}
                              onClick={() => {
                                if (isBookingClick && cell.booking) {
                                  setInspectedBooking(cell.booking)
                                } else if (isOpenClick) {
                                  quickFillBlock(c.id, slot.start, slot.end)
                                }
                              }}
                              title={
                                isBookingClick
                                  ? `${cell.label} (${cell.sub}) — Click to inspect`
                                  : isOpenClick
                                  ? `${cell.label} — Click to block slot`
                                  : cell.label
                              }
                              className={`p-1.5 border-r border-green-800/50 last:border-r-0 transition-opacity ${
                                dimmed ? 'opacity-25' : 'opacity-100'
                              } ${isOpenClick || isBookingClick ? 'cursor-pointer' : ''}`}
                            >
                              {cell.type === 'booked' && (
                                <div className="h-11 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 px-2.5 py-1 flex flex-col justify-center transition">
                                  <p className="font-bold text-emerald-100 truncate leading-tight">
                                    {cell.label}
                                  </p>
                                  <p className="text-[10px] font-mono text-emerald-300/90 truncate">
                                    {cell.sub}
                                  </p>
                                </div>
                              )}

                              {cell.type === 'pending' && (
                                <div className="h-11 rounded-lg bg-yellow-400/20 hover:bg-yellow-400/30 border border-yellow-400/55 px-2.5 py-1 flex flex-col justify-center transition">
                                  <p className="font-bold text-yellow-100 truncate leading-tight">
                                    {cell.label}
                                  </p>
                                  <p className="text-[10px] font-semibold text-yellow-300 truncate">
                                    Pending · {cell.sub}
                                  </p>
                                </div>
                              )}

                              {cell.type === 'blocked' && (
                                <div className="h-11 rounded-lg bg-red-500/15 border border-red-400/45 px-2.5 py-1 flex items-center gap-1.5 text-red-200">
                                  <Lock size={12} className="shrink-0 text-red-300" />
                                  <span className="truncate font-medium">{cell.label}</span>
                                </div>
                              )}

                              {cell.type === 'peak' && (
                                <div className="h-11 rounded-lg bg-amber-400/10 hover:bg-amber-400/20 border border-amber-400/35 px-2.5 py-1 flex items-center justify-between gap-1 text-amber-200 transition">
                                  <span className="inline-flex items-center gap-1 truncate font-semibold">
                                    <Flame size={11} className="shrink-0 text-amber-300" />
                                    {cell.label}
                                  </span>
                                  <Plus size={12} className="shrink-0 opacity-60" />
                                </div>
                              )}

                              {cell.type === 'open' && (
                                <div className="h-11 rounded-lg bg-green-950/55 hover:bg-green-950 border border-green-800/80 hover:border-green-500/60 px-2.5 py-1 flex items-center justify-between gap-1 text-green-300/85 transition">
                                  <span className="truncate font-medium">{cell.label}</span>
                                  <Plus size={12} className="shrink-0 opacity-50" />
                                </div>
                              )}

                              {cell.type === 'closed' && (
                                <div className="h-11 rounded-lg bg-black/20 px-2.5 py-1 flex items-center text-green-300/35 italic">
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
              )}
            </div>
          </section>

          {/* Scrollable Segmented Court Tabs Bar */}
          <div className="flex items-center gap-1.5 sm:gap-2 bg-white/90 border border-green-300 rounded-2xl p-2 shadow-2xs">
            {courts.length > 1 && (
              <button
                type="button"
                onClick={() => scrollTabs(-1)}
                aria-label="Scroll courts left"
                className="h-9 w-9 shrink-0 rounded-xl bg-green-950/5 border border-green-300 text-green-950 flex items-center justify-center active:scale-95 cursor-pointer"
              >
                <ChevronLeft size={18} />
              </button>
            )}

            <div
              ref={tabsRef}
              role="tablist"
              aria-label="Select court"
              className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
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
                    className={`shrink-0 whitespace-nowrap inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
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

            {courts.length > 1 && (
              <button
                type="button"
                onClick={() => scrollTabs(1)}
                aria-label="Scroll courts right"
                className="h-9 w-9 shrink-0 rounded-xl bg-green-950/5 border border-green-300 text-green-950 flex items-center justify-center active:scale-95 cursor-pointer"
              >
                <ChevronRight size={18} />
              </button>
            )}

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
    </div>
  )
}