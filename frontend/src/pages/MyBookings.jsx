import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  CalendarClock,
  CalendarX,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  Hash,
  History,
  Info,
  MapPin,
  MessageCircle,
  Package,
  RotateCcw,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react'
import api from '../services/api'
import { downloadBookingReceipt } from '../utils/downloadReceipt'
import { getImageUrl } from '../utils/imageUrl' // o '../../utils/imageUrl' depende sa folder depth

const PAGE_SIZE = 5

const MODES = {
  active: {
    eyebrow: 'Reservations',
    title: 'My Reservations',
    subtitle: 'Track and manage your pending and upcoming court bookings',
    phases: ['pending', 'approved'],
    empty: 'You have no active reservations yet.',
  },
  history: {
    eyebrow: 'Archive',
    title: 'Booking History',
    subtitle: 'Review your ongoing, completed, rejected, and cancelled bookings',
    phases: ['ongoing', 'completed', 'rejected', 'cancelled'],
    empty: 'No past or ongoing bookings found.',
  },
}

const STATUS_BADGE = {
  pending: 'bg-yellow-400 text-green-950 shadow-sm',
  approved: 'bg-green-500 text-green-950 shadow-sm',
  ongoing: 'bg-sky-400 text-green-950 shadow-sm',
  completed: 'bg-green-300 text-green-950 shadow-sm',
  rejected: 'bg-red-500 text-white shadow-sm',
  cancelled: 'bg-stone-300 text-green-950 shadow-sm',
}

const RESCHED_BADGE = {
  pending: 'bg-amber-400 text-green-950',
  approved: 'bg-green-400 text-green-950',
  rejected: 'bg-red-500 text-white',
}

const BORROW_BADGE = {
  not_issued: 'bg-stone-700/80 text-stone-200',
  borrowed: 'bg-amber-400 text-green-950',
  overdue: 'bg-red-500 text-white',
  returned: 'bg-emerald-400 text-green-950',
  partial: 'bg-orange-400 text-green-950',
  damaged: 'bg-red-500 text-white',
  missing: 'bg-red-600 text-white',
}

const BORROW_LABEL = {
  not_issued: 'To Issue',
  borrowed: 'Borrowed',
  overdue: 'Overdue',
  returned: 'Returned',
  partial: 'Partial Return',
  damaged: 'Damaged',
  missing: 'Missing',
}

const CARD_ACCENT = {
  pending: 'border-l-4 border-l-yellow-400',
  approved: 'border-l-4 border-l-green-400',
  ongoing: 'border-l-4 border-l-sky-400',
  completed: 'border-l-4 border-l-emerald-300',
  rejected: 'border-l-4 border-l-red-500',
  cancelled: 'border-l-4 border-l-stone-400',
}

const PAY_LABEL = { unpaid: 'Unpaid', pending: 'Verifying', verified: 'Paid', rejected: 'Not accepted' }
const PAY_BADGE = {
  unpaid: 'bg-stone-300 text-green-950',
  pending: 'bg-yellow-400 text-green-950',
  verified: 'bg-green-500 text-green-950',
  rejected: 'bg-red-500 text-white',
}

const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
const endMin = (t) => {
  const m = toMin(t)
  return m === 23 * 60 + 59 ? 24 * 60 : m
}
const fmt12 = (t) => {
  if (!t) return ''
  const h = Number(t.slice(0, 2)) % 24
  return `${h % 12 || 12}:${t.slice(3, 5)} ${h >= 12 ? 'PM' : 'AM'}`
}
const money = (n) => `₱${Number(n).toFixed(2)}`
const fmtDate = (s) =>
  new Date(`${s}T00:00:00`).toLocaleDateString(undefined, {
    weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
  })
const fmtDateTime = (s) =>
  new Date(s).toLocaleString(undefined, {
    month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
  })
const shiftDate = (s, delta) => {
  const d = new Date(`${s}T00:00:00`)
  d.setDate(d.getDate() + delta)
  return d.toLocaleDateString('en-CA')
}

const SORTERS = {
  newest: (a, b) => new Date(b.created_at) - new Date(a.created_at) || b.id - a.id,
  play: (a, b) =>
    a.booking_date.localeCompare(b.booking_date) || a.start_time.localeCompare(b.start_time),
}

const phaseOf = (b, now) =>
  b.status === 'approved' && new Date(`${b.booking_date}T${b.start_time}:00`) <= now
    ? 'ongoing'
    : b.status

const effectiveBorrowStatus = (rental, booking, now) => {
  if (!['borrowed', 'partial'].includes(rental.borrow_status)) return rental.borrow_status
  const endDt = new Date(`${booking.booking_date}T${booking.end_time}:00`)
  return now > endDt ? 'overdue' : rental.borrow_status
}

const hintFor = (b, now) => {
  if (b.phase === 'pending') {
    return b.payment_method === 'cash'
      ? 'Waiting for the admin to approve your booking. You will pay at the venue.'
      : 'Waiting for the admin to verify your payment and approve your booking.'
  }
  if (b.phase === 'approved') {
    return b.payment_method === 'cash' && b.payment_status === 'unpaid'
      ? `Confirmed! Please pay ${money(b.total_amount)} at the venue.`
      : 'Confirmed! Show your QR code or reference number at the venue.'
  }
  if (b.phase === 'ongoing') {
    return now >= new Date(`${b.booking_date}T${b.end_time}:00`)
      ? 'Your session has ended. It will move to Completed once the admin marks it as done.'
      : 'Your game is in progress. It will move to Completed once the admin marks it as done.'
  }
  return ''
}

const isRescheduleFeatureEnabled = (rules) =>
  rules.reschedule_enabled !== false && (rules.max_reschedules_per_booking ?? 1) > 0

const getRescheduleEligibility = (b, rules, now) => {
  if (b.phase !== 'approved') return { allowed: false, reason: '' }
  if (!isRescheduleFeatureEnabled(rules)) return { allowed: false, reason: '' }

  const pendingReq = (b.reschedules || []).find((r) => r.status === 'pending')
  if (pendingReq) {
    return { allowed: false, reason: 'Reschedule request pending admin approval' }
  }

  const maxResched = rules.max_reschedules_per_booking ?? 1
  const used = Number(b.reschedule_count || 0)
  if (used >= maxResched) {
    return { allowed: false, reason: `Maximum reschedules reached (${used}/${maxResched})` }
  }

  const playStart = new Date(`${b.booking_date}T${b.start_time}:00`)
  const hoursUntilPlay = (playStart - now) / (1000 * 60 * 60)
  const deadlineHrs = rules.reschedule_deadline_hours ?? 24
  if (hoursUntilPlay < deadlineHrs) {
    return {
      allowed: false,
      reason: `Reschedule closed (must request at least ${deadlineHrs}h before play)`,
    }
  }

  const afterApprovalHrs = rules.reschedule_after_approval_hours ?? 0
  if (afterApprovalHrs > 0 && b.approved_at) {
    const hoursSinceApproval = (now - new Date(b.approved_at)) / (1000 * 60 * 60)
    if (hoursSinceApproval > afterApprovalHrs) {
      return {
        allowed: false,
        reason: `Post-approval window expired (${afterApprovalHrs}h after approval)`,
      }
    }
  }

  return { allowed: true, reason: `${maxResched - used} reschedule(s) left` }
}

const getOriginalCourtCost = (b) => {
  const rentalsTotal = (b.rentals || []).reduce((s, r) => s + Number(r.amount), 0)
  return Math.round((Number(b.total_amount) + Number(b.discount_amount) - rentalsTotal) * 100) / 100
}

const getBookingSlots = (b) =>
  b.slots && b.slots.length > 0
    ? b.slots
    : [
        {
          court_id: b.court_id,
          court_name: b.court_name,
          start_time: b.start_time,
          end_time: b.end_time,
        },
      ]

const getBookingTotalHours = (b) =>
  getBookingSlots(b).reduce(
    (sum, s) => sum + (endMin(s.end_time) - toMin(s.start_time)) / 60,
    0
  )

const formatSlotsSummary = (slotList) =>
  slotList
    .map((s) => `${s.court_name}: ${fmt12(s.start_time || s.start)}–${fmt12(s.end_time || s.end)}`)
    .join(' · ')

export default function MyBookings({ mode = 'active' }) {
  const cfg = MODES[mode]
  const [params] = useSearchParams()
  const today = new Date().toLocaleDateString('en-CA')

  const initialTab = cfg.phases.includes(params.get('tab')) ? params.get('tab') : 'all'

  const [bookings, setBookings] = useState([])
  const [courts, setCourts] = useState([])
  const [venue, setVenue] = useState(null)
  const [rules, setRules] = useState({
    reschedule_enabled: true,
    reschedule_deadline_hours: 24,
    reschedule_after_approval_hours: 0,
    max_reschedules_per_booking: 1,
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tab, setTab] = useState(initialTab)
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState('newest')
  const [page, setPage] = useState(1)
  const [openId, setOpenId] = useState(null)
  const [copiedRef, setCopiedRef] = useState('')

  // Cancel modal state
  const [cancelTarget, setCancelTarget] = useState(null)
  const [cancelReason, setCancelReason] = useState('')
  const [cancelBusy, setCancelBusy] = useState(false)
  const [cancelError, setCancelError] = useState('')

  // Reschedule modal state
  const [reschedTarget, setReschedTarget] = useState(null)
  const [newCourtId, setNewCourtId] = useState('')
  const [newDate, setNewDate] = useState('')
  const [selectedReschedItems, setSelectedReschedItems] = useState([])
  const [reschedReason, setReschedReason] = useState('')
  const [availSlots, setAvailSlots] = useState([])
  const [availClosedReason, setAvailClosedReason] = useState('')
  const [availLoading, setAvailLoading] = useState(false)
  const [reschedBusy, setReschedBusy] = useState(false)
  const [reschedError, setReschedError] = useState('')

  const load = async () => {
    try {
      const [bRes, vRes, cRes, rRes] = await Promise.all([
        api.get('/bookings/mine'),
        api.get('/settings/location').catch(() => ({ data: null })),
        api.get('/courts').catch(() => ({ data: [] })),
        api.get('/settings/rules').catch(() => ({ data: null })),
      ])
      setBookings(bRes.data)
      setVenue(vRes.data)
      setCourts(cRes.data)
      if (rRes.data) setRules((prev) => ({ ...prev, ...rRes.data }))
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load bookings')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  useEffect(() => {
    const qTab = params.get('tab')
    setTab(cfg.phases.includes(qTab) ? qTab : 'all')
    setPage(1)
  }, [mode, params])

  useEffect(() => {
    setPage(1)
  }, [tab, search, sort])

  const copyRef = (ref) => {
    navigator.clipboard.writeText(ref)
    setCopiedRef(ref)
    setTimeout(() => setCopiedRef(''), 1500)
  }

  const openCancelModal = (b) => {
    setCancelTarget(b)
    setCancelReason('')
    setCancelError('')
  }

  const submitCancel = async (e) => {
    e.preventDefault()
    if (!cancelTarget) return
    setCancelBusy(true)
    setCancelError('')
    try {
      await api.patch(`/bookings/${cancelTarget.id}/cancel`, { reason: cancelReason })
      setCancelTarget(null)
      await load()
    } catch (err) {
      setCancelError(err.response?.data?.message || 'Failed to cancel booking')
    } finally {
      setCancelBusy(false)
    }
  }

  const openRescheduleModal = (b) => {
    if (!isRescheduleFeatureEnabled(rules)) return
    setReschedTarget(b)
    setNewCourtId(String(b.court_id))
    setNewDate(b.booking_date >= today ? b.booking_date : today)
    setSelectedReschedItems([])
    setReschedReason('')
    setReschedError('')
  }

  useEffect(() => {
    setSelectedReschedItems([])
    setReschedError('')
  }, [newDate])

  useEffect(() => {
    if (!reschedTarget || !newCourtId || !newDate) return
    setAvailLoading(true)
    setAvailClosedReason('')
    api
      .get('/bookings/availability', { params: { court_id: newCourtId, date: newDate } })
      .then(({ data }) => {
        if (data?.open) {
          setAvailSlots(data.slots || [])
        } else {
          setAvailSlots([])
          setAvailClosedReason(data?.reason || 'Court is closed on this date')
        }
      })
      .catch(() => {
        setAvailSlots([])
        setAvailClosedReason('Failed to load schedule')
      })
      .finally(() => setAvailLoading(false))
  }, [reschedTarget, newCourtId, newDate])

  const reqDurationHours = reschedTarget ? getBookingTotalHours(reschedTarget) : 0
  const reqTargetCost = reschedTarget ? getOriginalCourtCost(reschedTarget) : 0

  const selectedReschedCost =
    Math.round(selectedReschedItems.reduce((sum, s) => sum + Number(s.rate ?? 0), 0) * 100) / 100
  const remainingBudget = Math.round((reqTargetCost - selectedReschedCost) * 100) / 100
  const remainingHours = reqDurationHours - selectedReschedItems.length

  const isReschedSelectionComplete =
    selectedReschedItems.length === reqDurationHours &&
    Math.abs(selectedReschedCost - reqTargetCost) < 0.01

  const toggleReschedSlot = (slot) => {
    setReschedError('')
    const cid = Number(newCourtId)
    const courtObj = courts.find((c) => Number(c.id) === cid)
    const exists = selectedReschedItems.some((item) => item.court_id === cid && item.start === slot.start)

    if (exists) {
      setSelectedReschedItems((prev) =>
        prev.filter((item) => !(item.court_id === cid && item.start === slot.start))
      )
      return
    }

    if (selectedReschedItems.length >= reqDurationHours) {
      setReschedError(
        `You already selected ${reqDurationHours} hour(s). Unselect a slot first to swap it.`
      )
      return
    }

    const rate = Number(slot.rate ?? 0)
    if (rate > remainingBudget + 0.01) {
      setReschedError(
        `That slot (${money(rate)}) exceeds your remaining rate budget (${money(remainingBudget)}).`
      )
      return
    }

    setSelectedReschedItems((prev) => [
      ...prev,
      {
        court_id: cid,
        court_name: courtObj?.name || '',
        start: slot.start,
        end: slot.end,
        rate,
        is_peak: !!slot.is_peak,
      },
    ])
  }

  const submitReschedule = async (e) => {
    e.preventDefault()
    if (!reschedTarget || !isReschedSelectionComplete || !isRescheduleFeatureEnabled(rules)) return

    const sorted = [...selectedReschedItems].sort(
      (a, b) => toMin(a.start) - toMin(b.start) || a.court_id - b.court_id
    )

    setReschedBusy(true)
    setReschedError('')
    try {
      await api.post(`/bookings/${reschedTarget.id}/reschedule`, {
        new_court_id: sorted[0].court_id,
        new_booking_date: newDate,
        new_start_time: sorted[0].start,
        new_end_time: sorted[sorted.length - 1].end,
        new_slots: sorted.map((s) => ({
          court_id: s.court_id,
          start: s.start,
          end: s.end,
        })),
        reason: reschedReason,
      })
      setReschedTarget(null)
      await load()
    } catch (err) {
      setReschedError(err.response?.data?.message || 'Failed to submit reschedule request')
    } finally {
      setReschedBusy(false)
    }
  }

  const now = new Date()
  const mine = bookings
    .map((b) => ({ ...b, phase: phaseOf(b, now) }))
    .filter((b) => cfg.phases.includes(b.phase))

  const tabs = ['all', ...cfg.phases]
  const count = (t) => (t === 'all' ? mine.length : mine.filter((b) => b.phase === t).length)

  const q = search.trim().toLowerCase()
  const shown = mine
    .filter((b) => {
      if (tab !== 'all' && b.phase !== tab) return false
      if (!q) return true
      const slotNames = getBookingSlots(b)
        .map((s) => s.court_name.toLowerCase())
        .join(' ')
      return b.reference_no.toLowerCase().includes(q) || slotNames.includes(q)
    })
    .sort(SORTERS[sort])

  const totalPages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const paginated = shown.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  const hasFilters = tab !== 'all' || q || sort !== 'newest'

  const resetFilters = () => {
    setTab('all')
    setSearch('')
    setSort('newest')
    setPage(1)
  }

  const goToPage = (nextPage) => {
    setPage(nextPage)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const mapQuery =
    venue?.lat != null && venue?.lng != null ? `${venue.lat},${venue.lng}` : venue?.address || ''
  const mapUrl = mapQuery
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`
    : ''

  const usableCourts = courts.filter((c) => c.status === 'available')
  const rescheduleEnabled = isRescheduleFeatureEnabled(rules)

  return (
    <div className="max-w-6xl mx-auto min-w-0 space-y-5 pb-8">
      {/* Unified Header + Segmented Status Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 min-w-0">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-widest text-green-950/75 mb-1">
            {cfg.eyebrow}
          </p>
          <h1 className="text-2xl sm:text-4xl font-bold text-green-950 tracking-tight break-words">
            {cfg.title}
          </h1>
          <p className="text-green-950/80 text-sm sm:text-base mt-1">{cfg.subtitle}</p>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto max-w-full self-start lg:self-auto bg-white/90 border border-green-300 rounded-2xl p-1.5 shadow-2xs [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {tabs.map((t) => {
            const c = count(t)
            const active = tab === t
            return (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-xs sm:text-sm font-semibold capitalize transition cursor-pointer ${
                  active
                    ? 'bg-green-900 text-white shadow-sm'
                    : 'text-green-950/75 hover:text-green-950 hover:bg-green-900/10'
                }`}
              >
                <span>{t}</span>
                <span
                  className={`text-[11px] sm:text-xs px-1.5 sm:px-2 py-0.5 rounded-full ${
                    active
                      ? 'bg-green-500 text-green-950 font-bold'
                      : 'bg-green-950/10 text-green-950'
                  }`}
                >
                  {c}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Olive Frosted Search & Sort Toolbar */}
      <div
        style={{ backgroundColor: 'rgba(132, 196, 118, 0.35)' }}
        className="backdrop-blur-md border border-green-950/15 rounded-2xl p-3.5 sm:p-4 shadow-sm space-y-3 min-w-0"
      >
        <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3 min-w-0">
          <div className="relative flex-1 min-w-0">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-green-300 pointer-events-none"
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search reference number or court name..."
              className="h-11 w-full min-w-0 rounded-xl pl-10 pr-9 text-sm bg-green-950 text-white placeholder-green-300/60 border border-green-900/20 hover:border-green-700 focus:outline-none focus:border-green-400 transition"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-green-300 hover:text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            )}
          </div>

          <div className="relative sm:w-56 min-w-0">
            <SlidersHorizontal
              size={15}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-green-300 pointer-events-none"
            />
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="h-11 w-full min-w-0 rounded-xl pl-9 pr-8 text-sm bg-green-950 text-white border border-green-900/20 hover:border-green-700 focus:outline-none focus:border-green-400 transition cursor-pointer"
            >
              <option value="newest">Newest booked</option>
              <option value="play">Play date (soonest)</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-green-950/15 text-xs sm:text-sm text-green-950/85">
          <span>
            Showing <strong className="text-green-950">{shown.length}</strong> of{' '}
            <strong className="text-green-950">{mine.length}</strong> reservation(s)
          </span>
          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-green-950 hover:opacity-75 font-bold underline underline-offset-2 cursor-pointer"
            >
              <RotateCcw size={12} />
              Reset filters
            </button>
          )}
        </div>
      </div>

      {error && (
        <p className="bg-red-100 text-red-700 border border-red-300 p-4 rounded-xl text-base">
          {error}
        </p>
      )}
      {loading && <p className="text-green-950 font-medium text-base">Loading...</p>}

      {!loading && !error && shown.length === 0 && (
        <div className="bg-green-900 text-white border border-green-500/30 rounded-2xl p-10 sm:p-12 text-center shadow-xl">
          <div className="mx-auto h-14 w-14 rounded-2xl bg-green-950 border border-green-500/30 text-green-400 flex items-center justify-center mb-4">
            <CalendarX size={28} />
          </div>
          <p className="text-lg sm:text-xl font-bold text-white">
            {mine.length === 0 ? cfg.empty : 'No bookings match your filters.'}
          </p>
          <p className="text-sm sm:text-base text-green-200/80 mt-1.5 max-w-md mx-auto">
            {mine.length === 0
              ? mode === 'active'
                ? 'Ready to hit the court? Browse available schedules and lock in your next game.'
                : 'Your completed and past reservations will appear here automatically.'
              : 'Try clearing your search filter or switching to another status tab.'}
          </p>
          {mine.length === 0 && mode === 'active' ? (
            <Link
              to="/book"
              className="inline-flex items-center gap-2 mt-6 rounded-xl bg-green-500 hover:bg-green-400 text-green-950 font-bold text-base px-6 py-3 transition shadow-sm"
            >
              Book a court
              <ArrowUpRight size={18} />
            </Link>
          ) : (
            hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 mt-5 rounded-xl bg-green-500 hover:bg-green-400 text-green-950 font-bold text-sm px-5 py-2.5 transition cursor-pointer"
              >
                <RotateCcw size={15} />
                Reset filters
              </button>
            )
          )}
        </div>
      )}

      {/* Bookings List */}
      <div className="space-y-4 min-w-0">
        {paginated.map((b) => {
          const courtAmount = getOriginalCourtCost(b)
          const hint = hintFor(b, now)
          const open = openId === b.id
          const latestResched = (b.reschedules || [])[0]
          const elig = getRescheduleEligibility(b, rules, now)
          const bSlots = getBookingSlots(b)
          const distinctCourts = [...new Set(bSlots.map((s) => s.court_name))]
          const canCancel =
            ['pending', 'approved'].includes(b.phase) &&
            new Date(`${b.booking_date}T${b.start_time}:00`) > now

          return (
            <article
              key={b.id}
              className={`bg-green-900 text-white border border-green-500/30 hover:border-green-400/60 rounded-2xl p-4 sm:p-6 space-y-4 shadow-xl transition min-w-0 ${CARD_ACCENT[b.phase] || ''}`}
            >
              {/* Top Row */}
              <div className="flex flex-wrap items-start justify-between gap-2.5 min-w-0">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg sm:text-2xl font-bold text-white tracking-tight break-words">
                      {distinctCourts.join(' & ')}
                    </h2>
                    <button
                      type="button"
                      onClick={() => copyRef(b.reference_no)}
                      title="Click to copy reference number"
                      className="inline-flex items-center gap-1.5 font-mono text-xs bg-green-950/90 hover:bg-green-950 border border-green-500/30 text-green-300 rounded-lg px-2.5 py-1 transition cursor-pointer max-w-full"
                    >
                      <Hash size={12} className="text-green-400 shrink-0" />
                      <span className="truncate">{b.reference_no}</span>
                      {copiedRef === b.reference_no ? (
                        <Check size={12} className="text-green-400 shrink-0" />
                      ) : (
                        <Copy size={12} className="text-green-400/75 shrink-0" />
                      )}
                    </button>
                    {rescheduleEnabled && Number(b.reschedule_count) > 0 && (
                      <span className="text-xs font-semibold bg-sky-400/20 border border-sky-400/40 text-sky-200 px-2.5 py-0.5 rounded-full">
                        Rescheduled ({b.reschedule_count}/{rules.max_reschedules_per_booking})
                      </span>
                    )}
                    {b.admin_adjusted_at && (
                      <span className="text-xs font-semibold bg-purple-400/20 border border-purple-400/40 text-purple-200 px-2.5 py-0.5 rounded-full">
                        Updated by Admin
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-green-300/75 mt-1">
                    Booked {fmtDateTime(b.created_at)}
                  </p>
                </div>

                <span
                  className={`shrink-0 text-xs font-bold px-3 py-1 rounded-full capitalize ${STATUS_BADGE[b.phase]}`}
                >
                  {b.phase}
                </span>
              </div>

              {/* Core Info Grid: 1 col on small mobile, 2 cols on sm, 4 cols on lg */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-green-950/75 border border-green-500/20 rounded-xl p-3.5 sm:p-4 text-sm min-w-0">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-xs uppercase tracking-wider text-green-300/80 mb-1">
                    <Calendar size={13} className="text-green-400 shrink-0" /> Date
                  </p>
                  <p className="font-semibold text-white break-words">{fmtDate(b.booking_date)}</p>
                </div>

                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-xs uppercase tracking-wider text-green-300/80 mb-1">
                    <Clock size={13} className="text-green-400 shrink-0" /> Schedule
                  </p>
                  {bSlots.length === 1 ? (
                    <p className="font-semibold text-white break-words">
                      {fmt12(bSlots[0].start_time)} – {fmt12(bSlots[0].end_time)}
                    </p>
                  ) : (
                    <div className="space-y-0.5 text-xs sm:text-sm font-semibold text-white break-words">
                      {bSlots.map((s, idx) => (
                        <p key={idx}>
                          {distinctCourts.length > 1 ? `${s.court_name}: ` : ''}
                          {fmt12(s.start_time)} – {fmt12(s.end_time)}
                        </p>
                      ))}
                    </div>
                  )}
                </div>

                <div className="min-w-0">
                  <p className="text-xs uppercase tracking-wider text-green-300/80 mb-1">
                    Total Amount
                  </p>
                  <p className="font-bold text-green-300 text-base sm:text-lg">
                    {money(b.total_amount)}
                  </p>
                </div>

                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-xs uppercase tracking-wider text-green-300/80 mb-1">
                    <CreditCard size={13} className="text-green-400 shrink-0" /> {b.payment_method}
                  </p>
                  <span
                    className={`inline-block text-xs px-2.5 py-0.5 rounded-full font-bold ${PAY_BADGE[b.payment_status]}`}
                  >
                    {PAY_LABEL[b.payment_status]}
                  </span>
                </div>
              </div>

              {/* Latest Reschedule / Admin Schedule Change Banner */}
              {latestResched && (
                <div
                  className={`rounded-xl p-3.5 border text-xs sm:text-sm space-y-1.5 ${
                    latestResched.status === 'pending'
                      ? 'bg-amber-950/80 border-amber-400/50 text-amber-100'
                      : latestResched.status === 'approved'
                      ? 'bg-green-950/90 border-green-400/40 text-green-100'
                      : 'bg-red-950/75 border-red-400/45 text-red-100'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold flex items-center gap-1.5">
                      <CalendarClock size={15} className="shrink-0" />
                      {latestResched.initiated_by === 'admin'
                        ? 'Schedule Updated by Admin'
                        : 'Reschedule Request'}
                    </span>
                    <span
                      className={`text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full ${RESCHED_BADGE[latestResched.status]}`}
                    >
                      {latestResched.status === 'pending' ? 'Pending Admin Approval' : latestResched.status}
                    </span>
                  </div>
                  <p className="break-words">
                    {latestResched.initiated_by === 'admin' ? 'New Schedule:' : 'Requested:'}{' '}
                    <strong>{fmtDate(latestResched.new_booking_date)}</strong> ·{' '}
                    <strong>
                      {latestResched.new_slots_json
                        ? formatSlotsSummary(
                            typeof latestResched.new_slots_json === 'string'
                              ? JSON.parse(latestResched.new_slots_json)
                              : latestResched.new_slots_json
                          )
                        : `${latestResched.new_court_name} (${fmt12(latestResched.new_start_time)} – ${fmt12(latestResched.new_end_time)})`}
                    </strong>
                  </p>
                  {latestResched.status === 'pending' && (
                    <p className="text-xs text-amber-200/90">
                      Your original schedule remains active until approved. Please message us on our social media for faster approval!
                    </p>
                  )}
                  {latestResched.admin_note && (
                    <p className="text-xs opacity-90">{latestResched.admin_note}</p>
                  )}
                </div>
              )}

              {/* Borrowed Equipment & Return Status Pills */}
              {b.rentals.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                  <span className="inline-flex items-center gap-1 font-semibold text-green-300">
                    <Package size={14} /> Equipment:
                  </span>
                  {b.rentals.map((r, idx) => {
                    const eff = effectiveBorrowStatus(r, b, now)
                    return (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1.5 bg-green-950/90 border border-green-500/25 text-green-100 rounded-lg px-2.5 py-1 text-xs font-medium"
                      >
                        <span>
                          {r.item_name} × {r.quantity}
                        </span>
                        <span
                          className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                            BORROW_BADGE[eff] || 'bg-stone-700 text-white'
                          }`}
                        >
                          {BORROW_LABEL[eff] || eff}
                        </span>
                      </span>
                    )
                  })}
                </div>
              )}

              {hint && (
                <div className="flex items-start gap-2.5 text-xs sm:text-sm bg-green-950/90 border border-green-500/25 rounded-xl p-3.5 text-green-100">
                  <Info size={17} className="text-green-400 shrink-0 mt-0.5" />
                  <p>{hint}</p>
                </div>
              )}

              {rescheduleEnabled && b.phase === 'approved' && !elig.allowed && elig.reason && (
                <div className="flex items-center gap-2 text-xs text-green-200/85 bg-green-950/70 border border-green-500/20 rounded-xl px-3.5 py-2.5">
                  <AlertTriangle size={14} className="text-amber-300 shrink-0" />
                  <span>{elig.reason}</span>
                </div>
              )}

              {['rejected', 'cancelled'].includes(b.phase) && (
                <div className="text-xs sm:text-sm bg-red-500/15 border border-red-400/40 text-red-100 rounded-xl p-3.5 space-y-1">
                  <p>
                    {b.admin_note?.startsWith('Cancelled by customer')
                      ? b.admin_note
                      : `Reason: ${b.admin_note || 'No reason given'}`}
                  </p>
                  {b.phase === 'cancelled' && b.payment_status === 'verified' && (
                    <p className="text-xs text-amber-200 font-semibold">
                      Strict No-Refund Policy applied — no refund issued.
                    </p>
                  )}
                </div>
              )}

              {/* Expandable Details */}
              {open && (
                <div className="bg-green-950/85 border border-green-500/25 rounded-xl p-4 sm:p-5 space-y-4 text-sm">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-green-400 mb-2">
                      Price Breakdown
                    </p>
                    <div className="space-y-2">
                      <div className="flex justify-between gap-3">
                        <span className="text-green-200">
                          Court Fee ({getBookingTotalHours(b)} hr)
                        </span>
                        <span className="font-medium">{money(courtAmount)}</span>
                      </div>
                      {b.rentals.map((r, i) => (
                        <div key={i} className="flex justify-between gap-3">
                          <span className="text-green-200">
                            {r.item_name} × {r.quantity}
                            {r.pricing_type === 'per_hour' ? ' (per hour)' : ''}
                          </span>
                          <span className="font-medium">{money(r.amount)}</span>
                        </div>
                      ))}
                      {Number(b.discount_amount) > 0 && (
                        <div className="flex justify-between gap-3 text-green-300">
                          <span>Promo {b.promo_code ? `(${b.promo_code})` : ''}</span>
                          <span>- {money(b.discount_amount)}</span>
                        </div>
                      )}
                      <div className="flex justify-between gap-3 border-t border-green-500/25 pt-2.5 text-base sm:text-lg font-bold text-green-300">
                        <span>Total Paid / Due</span>
                        <span>{money(b.total_amount)}</span>
                      </div>
                    </div>
                  </div>

                  {b.rentals.length > 0 && (
                    <div className="border-t border-green-500/25 pt-3.5 space-y-2">
                      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-green-400">
                        <Package size={13} /> Equipment Return Status
                      </p>
                      <div className="space-y-2">
                        {b.rentals.map((r, i) => {
                          const eff = effectiveBorrowStatus(r, b, now)
                          return (
                            <div
                              key={i}
                              className="bg-green-900/60 border border-green-800 rounded-xl p-3 text-xs flex flex-wrap items-center justify-between gap-2"
                            >
                              <div>
                                <p className="font-bold text-white">
                                  {r.item_name} × {r.quantity}
                                </p>
                                {r.returned_at ? (
                                  <p className="text-emerald-300">
                                    Verified on {fmtDateTime(r.returned_at)}
                                  </p>
                                ) : r.released_at ? (
                                  <p className="text-amber-200">
                                    Issued on {fmtDateTime(r.released_at)} — please return to admin desk after play
                                  </p>
                                ) : (
                                  <p className="text-green-300/75">
                                    Claim at admin desk before your session
                                  </p>
                                )}
                                {r.return_note && (
                                  <p className="text-amber-200 mt-0.5">Breakdown: {r.return_note}</p>
                                )}
                              </div>
                              <span
                                className={`text-[10px] font-bold uppercase px-2.5 py-1 rounded-full ${
                                  BORROW_BADGE[eff] || 'bg-stone-700 text-white'
                                }`}
                              >
                                {BORROW_LABEL[eff] || eff}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  {(b.reschedules || []).length > 0 && (
                    <div className="border-t border-green-500/25 pt-3.5 space-y-2">
                      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-green-400">
                        <History size={13} /> Schedule Change History
                      </p>
                      <div className="space-y-2">
                        {b.reschedules.map((r) => (
                          <div
                            key={r.id}
                            className="bg-green-900/60 border border-green-800 rounded-xl p-3 text-xs space-y-1"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-green-300">{fmtDateTime(r.created_at)}</span>
                              <div className="flex items-center gap-1.5">
                                {r.initiated_by === 'admin' && (
                                  <span className="px-2 py-0.5 rounded-full font-bold bg-purple-400/25 border border-purple-400/40 text-purple-200">
                                    Admin Adjustment
                                  </span>
                                )}
                                <span className={`px-2 py-0.5 rounded-full font-bold capitalize ${RESCHED_BADGE[r.status]}`}>
                                  {r.status}
                                </span>
                              </div>
                            </div>
                            <p className="text-green-100">
                              {fmtDate(r.old_booking_date)} ({r.old_court_name} {fmt12(r.old_start_time)}–{fmt12(r.old_end_time)}) →{' '}
                              <strong>
                                {fmtDate(r.new_booking_date)} (
                                {r.new_slots_json
                                  ? formatSlotsSummary(
                                      typeof r.new_slots_json === 'string'
                                        ? JSON.parse(r.new_slots_json)
                                        : r.new_slots_json
                                    )
                                  : `${r.new_court_name} ${fmt12(r.new_start_time)}–${fmt12(r.new_end_time)}`}
                                )
                              </strong>
                            </p>
                            <p className="text-green-200/80">Reason: {r.reason}</p>
                            {r.admin_note && <p className="text-amber-200">{r.admin_note}</p>}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {(venue?.name || venue?.address) && (
                    <div className="bg-green-900/70 border border-green-500/25 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-green-300">
                          <MapPin size={13} className="text-green-400" /> Venue Location
                        </p>
                        <p className="font-semibold text-white">{venue.name || 'PickleHub'}</p>
                        {venue.address && (
                          <p className="text-xs sm:text-sm text-green-100/90">{venue.address}</p>
                        )}
                        {venue.note && <p className="text-xs text-green-300">{venue.note}</p>}
                      </div>
                      {mapUrl && (
                        <a
                          href={mapUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-green-500/40 px-3.5 py-2 text-xs font-semibold text-green-100 hover:bg-green-800 shrink-0 transition"
                        >
                          Open in Maps
                          <ExternalLink size={13} />
                        </a>
                      )}
                    </div>
                  )}

                  {b.payment_receipt && (
                    <a
                      href={getImageUrl(b.payment_receipt)}
                      target="_blank"
                      rel="noreferrer"
                      className="block pt-1"
                    >
                      <img
                        src={getImageUrl(b.payment_receipt)}
                        alt="Payment screenshot"
                        className="max-h-64 w-full object-contain rounded-xl border border-green-500/30 bg-green-950 p-2"
                      />
                      <span className="inline-block text-xs text-green-300 hover:underline mt-1.5">
                        Your payment screenshot · click to open full size
                      </span>
                    </a>
                  )}
                </div>
              )}

              {/* Card Action Footer */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-green-500/20">
                <button
                  type="button"
                  onClick={() => downloadBookingReceipt(b, venue)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-green-500 hover:bg-green-400 text-green-950 font-bold text-xs sm:text-sm px-4 py-2.5 transition shadow-sm cursor-pointer"
                >
                  <Download size={15} />
                  Download Receipt
                </button>

                <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
                  {rescheduleEnabled && b.phase === 'approved' && (
                    <button
                      type="button"
                      disabled={!elig.allowed}
                      onClick={() => openRescheduleModal(b)}
                      title={elig.reason}
                      className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-400/60 text-sky-200 font-semibold text-xs sm:text-sm hover:bg-sky-500/20 px-3.5 py-2.5 transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <CalendarClock size={15} />
                      Request Reschedule
                    </button>
                  )}

                  {canCancel && (
                    <button
                      type="button"
                      onClick={() => openCancelModal(b)}
                      className="flex-1 sm:flex-initial rounded-xl border border-red-400/60 text-red-200 font-semibold text-xs sm:text-sm hover:bg-red-500/20 px-3.5 py-2.5 transition cursor-pointer"
                    >
                      Cancel booking
                    </button>
                  )}

                  <button
                    onClick={() => setOpenId(open ? null : b.id)}
                    className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-xl border border-green-500/40 text-green-50 font-semibold text-xs sm:text-sm hover:bg-green-800 px-3.5 py-2.5 transition cursor-pointer"
                  >
                    <span>{open ? 'Hide details' : 'View details'}</span>
                    {open ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                  </button>
                </div>
              </div>
            </article>
          )
        })}
      </div>

      {/* Pagination Controls */}
      {!loading && !error && shown.length > 0 && (
        <div className="bg-green-900 text-white border border-green-500/30 rounded-2xl px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-lg">
          <p className="text-xs sm:text-sm text-green-200">
            Showing{' '}
            <span className="font-bold text-white">
              {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, shown.length)}
            </span>{' '}
            of <span className="font-bold text-white">{shown.length}</span> bookings
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => goToPage(safePage - 1)}
              className="inline-flex items-center gap-1 rounded-xl border border-green-500/40 px-3 py-1.5 text-xs sm:text-sm font-semibold text-green-100 hover:bg-green-800 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
            >
              <ChevronLeft size={16} />
              Prev
            </button>

            <span className="text-xs sm:text-sm font-semibold text-green-200 px-1.5">
              Page {safePage} of {totalPages}
            </span>

            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => goToPage(safePage + 1)}
              className="inline-flex items-center gap-1 rounded-xl border border-green-500/40 px-3 py-1.5 text-xs sm:text-sm font-semibold text-green-100 hover:bg-green-800 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
            >
              Next
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Terms & Conditions / Club Policy Footer */}
      {!loading && !error && (
        <section className="bg-green-950/90 text-green-100 border border-green-800 rounded-2xl p-4 sm:p-6 shadow-lg space-y-2.5 text-xs sm:text-sm">
          <div className="flex items-center gap-2 text-green-300 font-bold uppercase tracking-wider text-xs">
            <FileText size={14} className="text-green-400 shrink-0" />
            <span>Terms & Conditions / Club Policy</span>
          </div>
          <ul className="space-y-1.5 text-green-200/90 list-disc pl-5">
            <li>
              <strong className="text-white">No-Refund Policy:</strong> All submitted or confirmed payments are strictly non-refundable.
            </li>
            <li>
              <strong className="text-white">Rescheduling:</strong>{' '}
              {rescheduleEnabled
                ? "Subject to admin approval, court availability, and the club's advance cutoff rules."
                : 'Rescheduling is not allowed under the club\u2019s booking policy.'}
            </li>
            <li>
              <strong className="text-white">Equipment & Check-In:</strong> Present your approval QR pass or reference number at the counter and return borrowed rentals on time in good condition.
            </li>
          </ul>
        </section>
      )}

      {/* ================= CANCEL MODAL ================= */}
      {cancelTarget && (
        <div
          onClick={() => setCancelTarget(null)}
          className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 z-50"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={submitCancel}
            className="bg-green-950 border border-green-800 text-white rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-red-300">Cancel Reservation</h2>
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="p-1.5 rounded-lg text-green-300 hover:bg-green-900 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="bg-green-900/60 border border-green-800 rounded-xl p-3.5 text-xs space-y-1">
              <p className="font-mono font-bold text-green-300">{cancelTarget.reference_no}</p>
              <p className="text-white font-semibold">{fmtDate(cancelTarget.booking_date)}</p>
              <p className="text-green-200">{formatSlotsSummary(getBookingSlots(cancelTarget))}</p>
            </div>

            <div className="bg-red-950/80 border-2 border-red-400/50 rounded-xl p-3.5 flex items-start gap-3 text-xs text-red-100 leading-relaxed">
              <ShieldAlert size={18} className="text-red-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold uppercase tracking-wider text-red-300">
                  Strict No-Refund Policy
                </p>
                <p>
                  Cancelling this booking will <strong>NOT trigger a refund</strong> of your{' '}
                  <strong>{money(cancelTarget.total_amount)}</strong> payment, regardless of when you cancel.
                </p>
                {rescheduleEnabled && cancelTarget.phase === 'approved' && (
                  <p className="text-amber-200">
                    Tip: If you still plan to play on another day, consider clicking <strong>Request Reschedule</strong> instead.
                  </p>
                )}
              </div>
            </div>

            {cancelError && (
              <p className="bg-red-500/20 text-red-200 border border-red-400/40 text-xs p-2.5 rounded-xl">
                {cancelError}
              </p>
            )}

            <label className="block text-xs text-green-200">
              Reason for cancellation (optional)
              <textarea
                rows="2"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g. Change of plans"
                className="mt-1 w-full rounded-xl p-2.5 text-sm bg-green-900 text-white placeholder-green-300/60 border border-green-700 focus:outline-none focus:border-green-400"
              />
            </label>

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="flex-1 border border-green-700 text-green-100 hover:bg-green-900 rounded-xl py-2.5 text-sm font-semibold transition cursor-pointer"
              >
                Keep Booking
              </button>
              <button
                type="submit"
                disabled={cancelBusy}
                className="flex-1 bg-red-500 hover:bg-red-600 text-white font-bold rounded-xl py-2.5 text-sm disabled:opacity-50 transition cursor-pointer"
              >
                {cancelBusy ? 'Cancelling...' : 'Confirm Cancel (No Refund)'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= VISUAL TIMETABLE RESCHEDULE MODAL ================= */}
      {rescheduleEnabled && reschedTarget && (
        <div
          onClick={() => setReschedTarget(null)}
          className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 z-50"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={submitReschedule}
            className="bg-green-950 border border-green-800 text-white rounded-2xl w-full max-w-2xl max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-sky-300">Request Reschedule</h2>
                <p className="text-xs text-green-300 font-mono">{reschedTarget.reference_no}</p>
              </div>
              <button
                type="button"
                onClick={() => setReschedTarget(null)}
                className="p-1.5 rounded-lg text-green-300 hover:bg-green-900 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="bg-sky-950/90 border border-sky-400/50 rounded-xl p-3.5 text-xs text-sky-100 space-y-1.5">
              <p className="font-bold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                <Info size={14} /> Reschedule Rules & Rate-Match Policy
              </p>
              <p>
                You may select <strong>non-consecutive hours or different courts</strong> on your chosen date, provided your new schedule matches your original duration (<strong>{reqDurationHours} hr</strong>) and exact court fee (<strong>{money(reqTargetCost)}</strong>). Slots that exceed your remaining rate budget are automatically disabled.
              </p>
              <p className="text-amber-200 font-semibold flex items-center gap-1.5">
                <MessageCircle size={13} className="shrink-0" />
                After submitting your reschedule request, please message us on our social media page for faster approval!
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="bg-green-900/60 border border-green-800 rounded-xl p-3.5 space-y-1">
                <p className="uppercase tracking-wider font-bold text-green-400">Original Schedule</p>
                <p className="text-white font-semibold">{fmtDate(reschedTarget.booking_date)}</p>
                <p className="text-green-200">{formatSlotsSummary(getBookingSlots(reschedTarget))}</p>
                <p className="text-green-300 font-bold">
                  {reqDurationHours} hr · {money(reqTargetCost)}
                </p>
              </div>

              <div
                className={`rounded-xl p-3.5 border space-y-1 ${
                  isReschedSelectionComplete
                    ? 'bg-sky-900/45 border-sky-400/60'
                    : 'bg-green-900/30 border-dashed border-green-700'
                }`}
              >
                <div className="flex items-center justify-between">
                  <p className="uppercase tracking-wider font-bold text-sky-300">
                    New Selection ({selectedReschedItems.length}/{reqDurationHours} hr)
                  </p>
                  {selectedReschedItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedReschedItems([])}
                      className="text-[11px] text-red-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 size={11} /> Clear
                    </button>
                  )}
                </div>
                {selectedReschedItems.length > 0 ? (
                  <>
                    <p className="text-white font-semibold">{fmtDate(newDate)}</p>
                    <p className="text-sky-100">
                      {formatSlotsSummary(
                        [...selectedReschedItems].sort(
                          (a, b) => toMin(a.start) - toMin(b.start) || a.court_id - b.court_id
                        )
                      )}
                    </p>
                    <p className="text-sky-200 font-bold">
                      Selected: {money(selectedReschedCost)} / {money(reqTargetCost)}
                    </p>
                  </>
                ) : (
                  <p className="text-green-300/75 pt-1">
                    Tap {reqDurationHours} slot{reqDurationHours > 1 ? 's' : ''} below matching {money(reqTargetCost)} total.
                  </p>
                )}
              </div>
            </div>

            {reschedError && (
              <p className="bg-red-500/20 text-red-200 border border-red-400/40 text-xs p-2.5 rounded-xl">
                {reschedError}
              </p>
            )}

            <div className="space-y-2.5 bg-green-900/45 border border-green-800 rounded-xl p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-green-300">
                  1. Choose Court & Date
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={newDate <= today}
                    onClick={() => setNewDate((d) => shiftDate(d, -1))}
                    className="h-8 w-8 rounded-lg bg-green-950 border border-green-700 flex items-center justify-center text-green-200 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft size={15} />
                  </button>
                  <input
                    type="date"
                    min={today}
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    className="h-8 rounded-lg px-2.5 text-xs bg-green-950 text-white border border-green-700 [color-scheme:dark]"
                  />
                  <button
                    type="button"
                    onClick={() => setNewDate((d) => shiftDate(d, 1))}
                    className="h-8 w-8 rounded-lg bg-green-950 border border-green-700 flex items-center justify-center text-green-200 cursor-pointer"
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {usableCourts.map((c) => {
                  const active = String(c.id) === String(newCourtId)
                  const countOnCourt = selectedReschedItems.filter(
                    (i) => Number(i.court_id) === Number(c.id)
                  ).length
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setNewCourtId(String(c.id))}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        active
                          ? 'bg-sky-400 text-green-950 border-sky-300'
                          : 'bg-green-950 text-green-100 border-green-700 hover:border-sky-400'
                      }`}
                    >
                      <span>
                        {c.name} (₱{Number(c.hourly_rate).toFixed(0)}/hr)
                      </span>
                      {countOnCourt > 0 && (
                        <span
                          className={`px-1.5 rounded-full text-[10px] ${
                            active ? 'bg-green-950 text-sky-300' : 'bg-sky-400 text-green-950'
                          }`}
                        >
                          {countOnCourt}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-green-300">
                  2. Tap Slots (Remaining: {remainingHours} hr · {money(Math.max(0, remainingBudget))})
                </span>
                <div className="flex items-center gap-3 text-[11px] text-green-200">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-xs bg-sky-400" /> Selected
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-xs bg-green-900 border border-sky-400/60" /> Eligible
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-xs bg-red-500/25 border border-red-500/50" /> Taken / Over rate
                  </span>
                </div>
              </div>

              {availLoading ? (
                <p className="text-xs text-green-300 py-4 text-center">Loading court timetable...</p>
              ) : availSlots.length === 0 ? (
                <div className="bg-yellow-400/15 border border-yellow-400/35 text-yellow-200 rounded-xl p-3.5 text-xs">
                  {availClosedReason || 'No time slots available for this court and date.'}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-52 overflow-y-auto pr-1">
                  {availSlots.map((slot) => {
                    const cid = Number(newCourtId)
                    const isSelected = selectedReschedItems.some(
                      (item) => item.court_id === cid && item.start === slot.start
                    )
                    const isSameOriginal =
                      reschedTarget.booking_date === newDate &&
                      getBookingSlots(reschedTarget).some(
                        (os) =>
                          Number(os.court_id) === cid &&
                          toMin(slot.start) >= toMin(os.start_time) &&
                          toMin(slot.start) < endMin(os.end_time)
                      )

                    const slotRate = Number(slot.rate ?? 0)
                    const exceedsBudget = !isSelected && slotRate > remainingBudget + 0.01
                    const maxReached = !isSelected && remainingHours <= 0
                    const disabled = !slot.available || isSameOriginal || exceedsBudget || maxReached

                    return (
                      <button
                        key={slot.start}
                        type="button"
                        disabled={disabled}
                        onClick={() => toggleReschedSlot(slot)}
                        className={`rounded-xl py-2 px-2.5 text-xs border transition flex flex-col items-center justify-center gap-0.5 ${
                          isSelected
                            ? 'bg-sky-400 text-green-950 border-sky-300 font-bold cursor-pointer'
                            : !disabled
                            ? 'bg-green-900/90 hover:border-sky-400 border-sky-400/45 text-white font-semibold cursor-pointer'
                            : 'bg-red-500/10 border-red-500/35 text-red-300/65 cursor-not-allowed'
                        }`}
                      >
                        <span className={!slot.available ? 'line-through' : ''}>
                          {fmt12(slot.start)} – {fmt12(slot.end)}
                        </span>
                        <span className="text-[10px] opacity-85 inline-flex items-center gap-1">
                          {isSelected
                            ? `Selected · ₱${slotRate.toFixed(0)}`
                            : isSameOriginal
                            ? 'Current slot'
                            : !slot.available
                            ? slot.locked
                              ? 'Held'
                              : 'Unavailable'
                            : exceedsBudget
                            ? `₱${slotRate.toFixed(0)} (Over budget)`
                            : `${slot.is_peak ? 'Peak · ' : ''}₱${slotRate.toFixed(0)}`}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            <label className="block text-xs text-green-200">
              Reason for rescheduling <span className="text-red-300">*</span>
              <textarea
                rows="2"
                required
                value={reschedReason}
                onChange={(e) => setReschedReason(e.target.value)}
                placeholder="e.g. Work schedule conflict"
                className="mt-1 w-full rounded-xl p-2.5 text-sm bg-green-900 text-white placeholder-green-300/60 border border-green-700 focus:outline-none focus:border-green-400"
              />
            </label>

            <p className="text-[11px] text-green-300/90 bg-green-900/50 border border-green-800 rounded-xl p-3">
              Note: Your original schedule remains active until an admin approves this request. <strong>Message us on our social media page</strong> once submitted so we can review and approve your reschedule faster!
            </p>

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setReschedTarget(null)}
                className="flex-1 border border-green-700 text-green-100 hover:bg-green-900 rounded-xl py-2.5 text-sm font-semibold transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!isReschedSelectionComplete || reschedReason.trim().length < 3 || reschedBusy}
                className="flex-1 bg-sky-400 hover:bg-sky-300 text-green-950 font-bold rounded-xl py-2.5 text-sm disabled:opacity-50 transition cursor-pointer"
              >
                {reschedBusy ? 'Submitting...' : 'Submit Request'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}