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
} from 'lucide-react'
import api from '../../services/api'
import BookingRules from '../../components/BookingRules'

// Lunes muna (value 0 = Sunday ayon sa database)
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

const inputClass =
  'min-w-0 rounded-lg px-3 py-2 text-sm bg-green-950 text-white border border-green-700 hover:border-green-500 focus:outline-none focus:border-green-400 transition [color-scheme:dark]'

const formatDate = (s) =>
  new Date(`${s}T00:00:00`).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })

const nextDay = (s) => {
  const d = new Date(`${s}T00:00:00`)
  d.setDate(d.getDate() + 1)
  return d.toLocaleDateString('en-CA')
}

// pinagsasama ang magkakasunod na araw na pareho ang oras at reason
const groupBlocks = (list) => {
  const groups = []
  for (const b of list) {
    const g = groups.find(
      (x) =>
        x.start_time === b.start_time &&
        x.end_time === b.end_time &&
        (x.reason || '') === (b.reason || '') &&
        nextDay(x.to) === b.block_date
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

  const [blockForm, setBlockForm] = useState(emptyBlock)
  const [blockError, setBlockError] = useState('')
  const [blockMsg, setBlockMsg] = useState('')
  const [adding, setAdding] = useState(false)

  const tabsRef = useRef(null)
  const tabItemRefs = useRef({})

  const today = new Date().toLocaleDateString('en-CA')

  // 1. kunin ang listahan ng courts
  useEffect(() => {
    api
      .get('/courts')
      .then(({ data }) => {
        setCourts(data)
        setCourtId((cur) =>
          data.some((c) => String(c.id) === cur) ? cur : String(data[0]?.id ?? '')
        )
      })
      .catch((err) => setError(err.response?.data?.message || 'Failed to load courts'))
      .finally(() => setLoading(false))
  }, [])

  // Auto-scroll active court tab into view sa white bar
  useEffect(() => {
    const activeEl = tabItemRefs.current[courtId]
    if (activeEl) {
      activeEl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
    }
  }, [courtId, courts])

  // 2. kunin ang schedule tuwing magpapalit ng court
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
      setTimeout(() => setMsg(''), 2500)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save schedule')
    } finally {
      setSaving(false)
    }
  }

  const setBlockField = (field, value) =>
    setBlockForm((f) => ({ ...f, [field]: value }))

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

  const groups = groupBlocks(blocked)

  return (
    <div className="w-full space-y-5 pb-12">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-green-950">Schedule Management</h1>
        <p className="text-gray-600 text-sm">Set opening hours and block dates for each court</p>
      </div>

      {/* Global Booking Rules */}
      <BookingRules />

      {loading && <p className="text-gray-600 text-sm">Loading...</p>}

      {!loading && courts.length === 0 && (
        <div className="bg-green-900 text-white border border-green-800 rounded-2xl p-6 text-sm shadow-lg">
          No courts yet. Add a court in the Courts page first.
        </div>
      )}

      {courts.length > 0 && (
        <div className="space-y-5">
          {/* Scrollable Segmented Court Tabs Bar with Left/Right Arrows */}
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

                  {/* Quick Presets + Copy Monday */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => applyPresetToWeek('06:00', '22:00')}
                      className="text-xs bg-green-950/70 hover:bg-green-800 border border-green-700 text-green-200 rounded-lg px-2.5 py-1.5 transition"
                    >
                      6 AM – 10 PM
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPresetToWeek('00:00', '23:59')}
                      className="text-xs bg-green-950/70 hover:bg-green-800 border border-green-700 text-green-200 rounded-lg px-2.5 py-1.5 transition"
                    >
                      24 Hours
                    </button>
                    <button
                      type="button"
                      onClick={applyMondayToAll}
                      className="inline-flex items-center gap-1.5 text-xs border border-green-500 text-green-100 hover:bg-green-800 rounded-lg px-3 py-1.5 transition"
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
                        {/* Toggle Switch + Day Name */}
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

                        {/* Time Pickers or Closed Badge */}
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

              {/* Weekly Hours Footer */}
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
                    className="inline-flex items-center gap-2 bg-green-500 hover:bg-green-400 text-green-950 font-semibold rounded-lg px-5 py-2 text-sm disabled:opacity-50 transition"
                  >
                    {saving && <Loader2 size={14} className="animate-spin" />}
                    {saving ? 'Saving...' : 'Save schedule'}
                  </button>
                </div>
              </div>
            </section>

            {/* Blocked Slots Card (5 cols) */}
            <section className="lg:col-span-5 min-w-0 bg-green-900 text-white border border-green-800 rounded-2xl shadow-lg flex flex-col justify-between overflow-hidden">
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

                {/* Inner Form Container */}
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

                  {/* All Day Switch */}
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
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 bg-green-500 hover:bg-green-400 text-green-950 font-semibold rounded-lg px-4 py-2 text-sm disabled:opacity-50 transition"
                    >
                      {adding && <Loader2 size={14} className="animate-spin" />}
                      {adding ? 'Blocking...' : 'Block slot'}
                    </button>
                  </div>
                </form>

                {/* Upcoming Blocked Slots List */}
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
                            className="shrink-0 inline-flex items-center gap-1 border border-red-400/70 text-red-300 hover:bg-red-500/20 rounded-lg px-2.5 py-1.5 text-xs transition"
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