import { useEffect, useState } from 'react'
import {
  X,
  Search,
  Eye,
  ChevronLeft,
  ChevronRight,
  Check,
  Copy,
  Banknote,
  RotateCcw,
  SlidersHorizontal,
  User,
  CalendarDays,
  Receipt,
  CreditCard,
  Settings,
  CalendarClock,
  AlertTriangle,
  CheckCircle2,
  History,
  Pencil,
} from 'lucide-react'
import api from '../../services/api'
import { useSearchParams } from 'react-router-dom'

const PAGE_SIZE = 10

const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
const fmt12 = (t) => {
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

const STATUS_BADGE = {
  pending: 'bg-yellow-400 text-green-950',
  approved: 'bg-green-500 text-green-950',
  completed: 'bg-green-300 text-green-950',
  rejected: 'bg-red-500 text-white',
  cancelled: 'bg-gray-400 text-green-950',
}
const RESCHED_BADGE = {
  pending: 'bg-amber-400 text-green-950',
  approved: 'bg-green-400 text-green-950',
  rejected: 'bg-red-500 text-white',
}
const PAY_LABEL = { unpaid: 'Unpaid', pending: 'To verify', verified: 'Paid', rejected: 'Rejected' }
const PAY_BADGE = {
  unpaid: 'bg-gray-400 text-green-950',
  pending: 'bg-yellow-400 text-green-950',
  verified: 'bg-green-500 text-green-950',
  rejected: 'bg-red-500 text-white',
}
const TABS = ['all', 'pending', 'reschedules', 'approved', 'completed', 'rejected', 'cancelled']
const TAB_LABELS = {
  all: 'All',
  pending: 'Pending',
  reschedules: 'Reschedule Requests',
  approved: 'Approved',
  completed: 'Completed',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
}

const SORTERS = {
  newest: (a, b) => new Date(b.created_at) - new Date(a.created_at) || b.id - a.id,
  oldest: (a, b) => new Date(a.created_at) - new Date(b.created_at) || a.id - b.id,
  play: (a, b) =>
    a.booking_date.localeCompare(b.booking_date) || a.start_time.localeCompare(b.start_time),
}

const controlClass =
  'h-10 rounded-xl px-3 text-sm bg-green-950 text-white border border-green-900/20 hover:border-green-700 focus:outline-none focus:border-green-500 transition [color-scheme:dark]'

function Row({ label, children }) {
  return (
    <div className="flex justify-between gap-4 text-sm">
      <span className="text-green-300/85 shrink-0">{label}</span>
      <span className="text-right font-medium text-white min-w-0 break-words">{children}</span>
    </div>
  )
}

export default function Bookings() {
  const [bookings, setBookings] = useState([])
  const [allCourts, setAllCourts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [copiedRef, setCopiedRef] = useState('')
  const [quickBusyId, setQuickBusyId] = useState(null)

  // filters & pagination
  const [params] = useSearchParams()
  const [tab, setTab] = useState(TABS.includes(params.get('tab')) ? params.get('tab') : 'all')
  const [search, setSearch] = useState('')
  const [courtFilter, setCourtFilter] = useState('all')
  const [payFilter, setPayFilter] = useState('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [sort, setSort] = useState('newest')
  const [page, setPage] = useState(1)

  // Policy Settings Modal
  const [policyOpen, setPolicyOpen] = useState(false)
  const [policyForm, setPolicyForm] = useState({
    reschedule_deadline_hours: 24,
    reschedule_after_approval_hours: 0,
    max_reschedules_per_booking: 1,
  })
  const [policySaving, setPolicySaving] = useState(false)
  const [policyMsg, setPolicyMsg] = useState('')
  const [policyError, setPolicyError] = useState('')

  // details
  const [detail, setDetail] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [actionMode, setActionMode] = useState(null)
  const [note, setNote] = useState('')
  const [actionBusy, setActionBusy] = useState(false)
  const [actionError, setActionError] = useState('')

  // Reschedule review & admin edit state inside modal
  const [reschedEditMode, setReschedEditMode] = useState(false)
  const [reschedEditForm, setReschedEditForm] = useState({
    new_court_id: '',
    new_booking_date: '',
    new_start_time: '',
    new_end_time: '',
  })
  const [reschedRejectMode, setReschedRejectMode] = useState(false)
  const [reschedNote, setReschedNote] = useState('')
  const [reschedBusy, setReschedBusy] = useState(false)
  const [reschedError, setReschedError] = useState('')

  const load = async () => {
    try {
      const [bRes, cRes] = await Promise.all([
        api.get('/bookings/admin'),
        api.get('/courts').catch(() => ({ data: [] })),
      ])
      setBookings(bRes.data)
      setAllCourts(cRes.data)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load bookings')
    } finally {
      setLoading(false)
    }
  }

  const loadPolicy = async () => {
    try {
      const { data } = await api.get('/settings/rules')
      setPolicyForm({
        reschedule_deadline_hours: data.reschedule_deadline_hours ?? 24,
        reschedule_after_approval_hours: data.reschedule_after_approval_hours ?? 0,
        max_reschedules_per_booking: data.max_reschedules_per_booking ?? 1,
      })
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    load()
    loadPolicy()
  }, [])

  useEffect(() => {
    setPage(1)
  }, [tab, search, courtFilter, payFilter, from, to, sort])

  const openPolicyModal = () => {
    setPolicyMsg('')
    setPolicyError('')
    loadPolicy()
    setPolicyOpen(true)
  }

  const savePolicy = async (e) => {
    e.preventDefault()
    setPolicySaving(true)
    setPolicyMsg('')
    setPolicyError('')
    try {
      const { data } = await api.put('/settings/rules', {
        reschedule_deadline_hours: Number(policyForm.reschedule_deadline_hours),
        reschedule_after_approval_hours: Number(policyForm.reschedule_after_approval_hours),
        max_reschedules_per_booking: Number(policyForm.max_reschedules_per_booking),
      })
      setPolicyMsg(data.message || 'Policy settings saved')
      setTimeout(() => setPolicyOpen(false), 900)
    } catch (err) {
      setPolicyError(err.response?.data?.message || 'Failed to save policy settings')
    } finally {
      setPolicySaving(false)
    }
  }

  const copyRef = (ref) => {
    navigator.clipboard.writeText(ref)
    setCopiedRef(ref)
    setTimeout(() => setCopiedRef(''), 1500)
  }

  const fetchDetail = async (id) => {
    const { data } = await api.get(`/bookings/admin/${id}`)
    setDetail(data)
    const p = data?.reschedules?.find((r) => r.status === 'pending')
    if (p) {
      setReschedEditForm({
        new_court_id: String(p.new_court_id),
        new_booking_date: p.new_booking_date,
        new_start_time: p.new_start_time,
        new_end_time: p.new_end_time,
      })
    }
  }

  const openDetail = async (b) => {
    setDetail(null)
    setActionMode(null)
    setNote('')
    setActionError('')
    setReschedEditMode(false)
    setReschedRejectMode(false)
    setReschedNote('')
    setReschedError('')
    setDetailLoading(true)
    try {
      await fetchDetail(b.id)
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to load booking')
      setDetailLoading(false)
      return
    }
    setDetailLoading(false)
  }

  const closeDetail = () => {
    setDetail(null)
    setDetailLoading(false)
    setActionMode(null)
    setReschedEditMode(false)
    setReschedRejectMode(false)
  }

  const runQuickAction = async (b, action, confirmText) => {
    if (!window.confirm(confirmText)) return
    setQuickBusyId(b.id)
    try {
      await api.patch(`/bookings/admin/${b.id}/status`, { action, note: '' })
      await load()
    } catch (err) {
      alert(err.response?.data?.message || 'Action failed')
    } finally {
      setQuickBusyId(null)
    }
  }

  const runAction = async (action, { confirmText, needNote } = {}) => {
    setActionError('')
    if (needNote && note.trim().length < 3) {
      setActionError('Please give a reason')
      return
    }
    if (confirmText && !window.confirm(confirmText)) return

    setActionBusy(true)
    try {
      await api.patch(`/bookings/admin/${detail.id}/status`, { action, note })
      setActionMode(null)
      setNote('')
      await Promise.all([load(), fetchDetail(detail.id)])
    } catch (err) {
      setActionError(err.response?.data?.message || 'Action failed')
    } finally {
      setActionBusy(false)
    }
  }

  const handleReviewReschedule = async (reqId, decision) => {
    setReschedError('')
    if (decision === 'reject' && reschedNote.trim().length < 3) {
      setReschedError('Please enter a reason for rejecting this reschedule request')
      return
    }
    if (
      decision === 'approve' &&
      !window.confirm(
        reschedEditMode
          ? 'Approve with your edited schedule? The old time slot will be released and your edited schedule will take effect immediately.'
          : 'Approve this reschedule? The old time slot will be released and the new schedule will take effect immediately.'
      )
    ) {
      return
    }

    setReschedBusy(true)
    try {
      const payload = {
        decision,
        note: reschedNote,
        ...(decision === 'approve' && reschedEditMode ? reschedEditForm : {}),
      }
      await api.patch(`/bookings/admin/reschedules/${reqId}`, payload)
      setReschedEditMode(false)
      setReschedRejectMode(false)
      setReschedNote('')
      await Promise.all([load(), fetchDetail(detail.id)])
    } catch (err) {
      setReschedError(err.response?.data?.message || 'Failed to process reschedule request')
    } finally {
      setReschedBusy(false)
    }
  }

  const count = (key) => {
    if (key === 'all') return bookings.length
    if (key === 'reschedules') return bookings.filter((b) => !!b.pending_reschedule_id).length
    return bookings.filter((b) => b.status === key).length
  }

  const courts = Array.from(new Map(bookings.map((b) => [b.court_id, b.court_name])))

  const q = search.trim().toLowerCase()
  const filtered = bookings
    .filter((b) => {
      if (tab === 'reschedules') {
        if (!b.pending_reschedule_id) return false
      } else if (tab !== 'all' && b.status !== tab) {
        return false
      }
      if (
        q &&
        !(
          b.reference_no.toLowerCase().includes(q) ||
          b.customer_name.toLowerCase().includes(q) ||
          b.customer_email.toLowerCase().includes(q)
        )
      ) {
        return false
      }
      if (courtFilter !== 'all' && String(b.court_id) !== courtFilter) return false
      if (payFilter !== 'all' && b.payment_status !== payFilter) return false
      if (from && b.booking_date < from) return false
      if (to && b.booking_date > to) return false
      return true
    })
    .sort(SORTERS[sort])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const paginated = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  const hasFilters =
    tab !== 'all' || q || courtFilter !== 'all' || payFilter !== 'all' || from || to || sort !== 'newest'

  const clearFilters = () => {
    setTab('all')
    setSearch('')
    setCourtFilter('all')
    setPayFilter('all')
    setFrom('')
    setTo('')
    setSort('newest')
    setPage(1)
  }

  const btnSolid =
    'rounded-xl bg-green-500 hover:bg-green-400 text-green-950 font-semibold px-4 py-2.5 disabled:opacity-50 transition cursor-pointer'
  const btnDanger =
    'rounded-xl border border-red-400/70 text-red-300 hover:bg-red-500/20 font-medium px-4 py-2.5 disabled:opacity-50 transition cursor-pointer'

  const pendingResched = detail?.reschedules?.find((r) => r.status === 'pending')
  const editedCourtObj = allCourts.find((c) => String(c.id) === String(reschedEditForm.new_court_id))

  return (
    <div className="space-y-5">
      {/* Header + Policy Settings Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-green-950">Booking Management</h1>
          <p className="text-green-950/75 text-sm">
            Review payments, approve customer bookings, and manage reschedule requests
          </p>
        </div>

        <button
          type="button"
          onClick={openPolicyModal}
          className="inline-flex items-center gap-2 self-start sm:self-auto bg-green-900 hover:bg-green-800 text-white border border-green-700 font-semibold text-sm rounded-xl px-4 py-2.5 shadow-sm transition cursor-pointer"
        >
          <Settings size={16} className="text-green-400" />
          Policy Settings
        </button>
      </div>

      {/* Segmented Status Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto bg-white/90 border border-green-300 rounded-2xl p-1.5 shadow-2xs [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {TABS.map((t) => {
          const c = count(t)
          const active = tab === t
          const hasAlert = (t === 'pending' || t === 'reschedules') && c > 0
          return (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`shrink-0 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                active
                  ? 'bg-green-900 text-white shadow-sm'
                  : 'text-green-950/75 hover:text-green-950 hover:bg-green-900/10'
              }`}
            >
              {hasAlert && (
                <span
                  className={`h-2 w-2 rounded-full animate-pulse ${
                    t === 'reschedules' ? 'bg-sky-400' : 'bg-yellow-400'
                  }`}
                />
              )}
              <span>{TAB_LABELS[t]}</span>
              <span
                className={`text-xs px-2 py-0.5 rounded-full ${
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

      {/* Light Frosted Filter Bar */}
      <div
        style={{ backgroundColor: 'rgba(148, 197, 143, 0.49)' }}
        className="backdrop-blur-md border border-green-950/15 rounded-2xl p-4 shadow-sm space-y-3"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end">
          <div className="sm:col-span-2 lg:col-span-4">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-green-950/75 mb-1">
              Search
            </span>
            <div className="relative">
              <Search
                size={15}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-green-300 pointer-events-none"
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Reference, customer name or email..."
                className={`${controlClass} w-full pl-9 pr-9 placeholder-green-300/60`}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-green-300 hover:text-white cursor-pointer"
                >
                  <X size={15} />
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-2">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-green-950/75 mb-1">
              Court
            </span>
            <select
              value={courtFilter}
              onChange={(e) => setCourtFilter(e.target.value)}
              className={`${controlClass} w-full cursor-pointer`}
            >
              <option value="all">All courts</option>
              {courts.map(([id, name]) => (
                <option key={id} value={String(id)}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-green-950/75 mb-1">
              Payment
            </span>
            <select
              value={payFilter}
              onChange={(e) => setPayFilter(e.target.value)}
              className={`${controlClass} w-full cursor-pointer`}
            >
              <option value="all">All payments</option>
              <option value="pending">To verify</option>
              <option value="verified">Paid</option>
              <option value="unpaid">Unpaid</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-green-950/75 mb-1">
              From date
            </span>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className={`${controlClass} w-full`}
            />
          </div>

          <div className="lg:col-span-2">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-green-950/75 mb-1">
              To date
            </span>
            <input
              type="date"
              min={from}
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className={`${controlClass} w-full`}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-green-950/10 text-xs sm:text-sm">
          <div className="flex items-center gap-3 text-green-950/80">
            <span className="inline-flex items-center gap-1.5">
              <SlidersHorizontal size={14} className="text-green-800" />
              Showing <strong className="text-green-950">{filtered.length}</strong> of{' '}
              <strong className="text-green-950">{bookings.length}</strong> booking(s)
            </span>
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 text-green-900 hover:text-green-950 font-bold underline underline-offset-2 cursor-pointer"
              >
                <RotateCcw size={12} />
                Reset filters
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-green-950/75">Sort by:</span>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="h-8 rounded-lg px-2.5 text-xs bg-green-950 text-white border border-green-900/20 focus:outline-none focus:border-green-500 cursor-pointer"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="play">Play date (soonest)</option>
            </select>
          </div>
        </div>
      </div>

      {error && (
        <p className="bg-red-100 text-red-700 border border-red-300 p-3 rounded-xl text-sm">{error}</p>
      )}
      {loading && <p className="text-green-950 font-medium text-sm">Loading...</p>}

      {!loading && !error && filtered.length === 0 && (
        <div className="bg-green-900 text-white border border-green-800 rounded-2xl p-10 text-center space-y-2 shadow-lg">
          <p className="text-base font-bold text-white">
            {bookings.length === 0 ? 'No bookings yet' : 'No bookings match your filters'}
          </p>
          <p className="text-xs text-green-300">
            {bookings.length === 0
              ? 'Customer reservations will appear here once booked.'
              : 'Try clearing or adjusting your active filters.'}
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="mt-2 inline-flex items-center gap-1.5 bg-green-500 hover:bg-green-400 text-green-950 font-semibold text-xs rounded-xl px-4 py-2 transition cursor-pointer"
            >
              <RotateCcw size={13} />
              Reset filters
            </button>
          )}
        </div>
      )}

      {filtered.length > 0 && (
        <div className="bg-green-900 text-white border border-green-800 rounded-2xl overflow-hidden shadow-lg">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-left text-sm">
              <thead className="bg-green-950 text-green-300 text-xs uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3.5">Reference</th>
                  <th className="px-4 py-3.5">Customer</th>
                  <th className="px-4 py-3.5">Court</th>
                  <th className="px-4 py-3.5">Play date</th>
                  <th className="px-4 py-3.5">Total</th>
                  <th className="px-4 py-3.5 text-center">Payment</th>
                  <th className="px-4 py-3.5 text-center">Status</th>
                  <th className="px-4 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-green-800/80">
                {paginated.map((b) => (
                  <tr
                    key={b.id}
                    className={`align-middle transition-colors ${
                      b.pending_reschedule_id
                        ? 'bg-sky-950/35 hover:bg-sky-900/35'
                        : 'hover:bg-green-800/40'
                    }`}
                  >
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs font-semibold text-green-200">
                          {b.reference_no}
                        </span>
                        <button
                          type="button"
                          onClick={() => copyRef(b.reference_no)}
                          title="Copy reference"
                          className="text-green-400/70 hover:text-green-300 transition cursor-pointer"
                        >
                          {copiedRef === b.reference_no ? (
                            <Check size={12} className="text-green-400" />
                          ) : (
                            <Copy size={12} />
                          )}
                        </button>
                      </div>
                      <p className="text-xs text-green-300/80 mt-0.5">{fmtDateTime(b.created_at)}</p>
                    </td>

                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-white">{b.customer_name}</p>
                      <p className="text-xs text-green-300/80">{b.customer_email}</p>
                    </td>

                    <td className="px-4 py-3.5 font-medium">{b.court_name}</td>

                    <td className="px-4 py-3.5">
                      <p className="font-medium">{fmtDate(b.booking_date)}</p>
                      <p className="text-xs text-green-300/80">
                        {fmt12(b.start_time)} - {fmt12(b.end_time)}
                      </p>
                    </td>

                    <td className="px-4 py-3.5">
                      <p className="font-bold text-green-300">{money(b.total_amount)}</p>
                      {Number(b.rental_qty) > 0 && (
                        <p className="text-xs text-green-300/80">+ {b.rental_qty} rental item(s)</p>
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-center">
                      <div className="inline-flex flex-col items-center gap-1">
                        <span className="text-[11px] font-bold uppercase tracking-wide text-green-300">
                          {b.payment_method}
                        </span>
                        <span
                          className={`inline-block text-xs px-2.5 py-0.5 rounded-full font-semibold ${PAY_BADGE[b.payment_status]}`}
                        >
                          {PAY_LABEL[b.payment_status]}
                        </span>
                      </div>
                    </td>

                    <td className="px-4 py-3.5 text-center">
                      <div className="inline-flex flex-col items-center gap-1">
                        <span
                          className={`inline-block text-xs px-3 py-1 rounded-full font-semibold capitalize ${STATUS_BADGE[b.status]}`}
                        >
                          {b.status}
                        </span>
                        {b.pending_reschedule_id && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-400 text-green-950">
                            <CalendarClock size={10} /> Reschedule Req
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {b.status === 'pending' && (
                          <button
                            type="button"
                            disabled={quickBusyId === b.id}
                            onClick={() =>
                              runQuickAction(
                                b,
                                'approve',
                                b.payment_method === 'gcash'
                                  ? 'Approve this booking and confirm the GCash payment?'
                                  : 'Approve this booking?'
                              )
                            }
                            title="Quick approve"
                            className="inline-flex items-center gap-1 bg-green-500 hover:bg-green-400 text-green-950 font-semibold rounded-lg px-2.5 py-1.5 text-xs transition disabled:opacity-50 cursor-pointer"
                          >
                            <Check size={14} strokeWidth={2.5} />
                            Approve
                          </button>
                        )}

                        {b.payment_method === 'cash' &&
                          b.payment_status === 'unpaid' &&
                          ['approved', 'completed'].includes(b.status) && (
                            <button
                              type="button"
                              disabled={quickBusyId === b.id}
                              onClick={() =>
                                runQuickAction(b, 'mark_paid', 'Mark this cash payment as received?')
                              }
                              title="Mark cash as paid"
                              className="inline-flex items-center gap-1 border border-yellow-400/70 text-yellow-300 hover:bg-yellow-400 hover:text-green-950 font-semibold rounded-lg px-2.5 py-1.5 text-xs transition disabled:opacity-50 cursor-pointer"
                            >
                              <Banknote size={14} />
                              Paid
                            </button>
                          )}

                        <button
                          onClick={() => openDetail(b)}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                            b.pending_reschedule_id
                              ? 'bg-sky-400 hover:bg-sky-300 text-green-950 font-bold'
                              : 'border border-green-500 text-green-50 hover:bg-green-300 hover:text-green-950 hover:border-green-300'
                          }`}
                        >
                          <Eye size={14} />
                          {b.pending_reschedule_id ? 'Review' : 'View'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-green-950/70 border-t border-green-800 text-sm">
            <span className="text-green-200">
              Showing{' '}
              <span className="font-semibold text-white">
                {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtered.length)}
              </span>{' '}
              of <span className="font-semibold text-white">{filtered.length}</span> bookings
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-green-800 bg-green-950 hover:bg-green-900 px-3.5 py-1.5 text-green-100 disabled:opacity-40 disabled:pointer-events-none transition cursor-pointer"
              >
                <ChevronLeft size={16} />
                Prev
              </button>
              <span className="px-2 text-green-200">
                Page <span className="font-semibold text-white">{safePage}</span> of {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-green-800 bg-green-950 hover:bg-green-900 px-3.5 py-1.5 text-green-100 disabled:opacity-40 disabled:pointer-events-none transition cursor-pointer"
              >
                Next
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= POLICY SETTINGS MODAL ================= */}
      {policyOpen && (
        <div
          onClick={() => setPolicyOpen(false)}
          className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 z-50"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={savePolicy}
            className="bg-green-950 border border-green-800 text-white rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Settings size={18} className="text-green-400" />
                <h2 className="text-lg font-bold text-green-300">Cancellation & Reschedule Policy</h2>
              </div>
              <button
                type="button"
                onClick={() => setPolicyOpen(false)}
                className="p-1.5 rounded-lg text-green-300 hover:bg-green-900 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-xs text-green-200/85 bg-green-900/50 border border-green-800 rounded-xl p-3">
              All GCash payments are strictly non-refundable. Configure below when and how many times customers can request a schedule change.
            </p>

            {policyError && (
              <p className="bg-red-500/20 text-red-200 border border-red-400/40 text-xs p-2.5 rounded-xl">
                {policyError}
              </p>
            )}
            {policyMsg && (
              <p className="bg-green-500/20 text-green-200 border border-green-400/40 text-xs p-2.5 rounded-xl">
                {policyMsg}
              </p>
            )}

            <div className="space-y-3">
              <label className="block text-xs text-green-200">
                Reschedule Deadline (Hours before scheduled play)
                <input
                  type="number"
                  min="0"
                  max="720"
                  required
                  value={policyForm.reschedule_deadline_hours}
                  onChange={(e) =>
                    setPolicyForm({ ...policyForm, reschedule_deadline_hours: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl p-2.5 text-sm bg-green-900 text-white border border-green-700 focus:outline-none focus:border-green-400"
                />
                <span className="block text-[11px] text-green-300/75 mt-1">
                  e.g. 24 means requests must be submitted at least 24 hours before play time.
                </span>
              </label>

              <label className="block text-xs text-green-200">
                Post-Approval Window (Hours after booking approval · 0 = no limit)
                <input
                  type="number"
                  min="0"
                  max="720"
                  required
                  value={policyForm.reschedule_after_approval_hours}
                  onChange={(e) =>
                    setPolicyForm({
                      ...policyForm,
                      reschedule_after_approval_hours: e.target.value,
                    })
                  }
                  className="mt-1 w-full rounded-xl p-2.5 text-sm bg-green-900 text-white border border-green-700 focus:outline-none focus:border-green-400"
                />
                <span className="block text-[11px] text-green-300/75 mt-1">
                  Limits how many hours after admin approval a customer can request a reschedule.
                </span>
              </label>

              <label className="block text-xs text-green-200">
                Max Reschedules per Booking (0 = disable rescheduling)
                <input
                  type="number"
                  min="0"
                  max="10"
                  required
                  value={policyForm.max_reschedules_per_booking}
                  onChange={(e) =>
                    setPolicyForm({
                      ...policyForm,
                      max_reschedules_per_booking: e.target.value,
                    })
                  }
                  className="mt-1 w-full rounded-xl p-2.5 text-sm bg-green-900 text-white border border-green-700 focus:outline-none focus:border-green-400"
                />
              </label>
            </div>

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setPolicyOpen(false)}
                className="flex-1 border border-green-700 text-green-100 hover:bg-green-900 rounded-xl py-2.5 text-sm font-semibold transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={policySaving}
                className="flex-1 bg-green-500 hover:bg-green-400 text-green-950 font-bold rounded-xl py-2.5 text-sm disabled:opacity-50 transition cursor-pointer"
              >
                {policySaving ? 'Saving...' : 'Save Policy'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= BOOKING DETAILS & RESCHEDULE REVIEW MODAL ================= */}
      {(detail || detailLoading) && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-green-950 border border-green-800 text-white rounded-2xl w-full max-w-lg max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4 shadow-2xl">
            {detailLoading && !detail && <p className="text-green-300">Loading...</p>}

            {detail && (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-lg font-bold text-green-400">{detail.reference_no}</p>
                    <p className="text-xs text-green-300">Booked {fmtDateTime(detail.created_at)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-xs px-3 py-1 rounded-full font-semibold capitalize ${STATUS_BADGE[detail.status]}`}>
                      {detail.status}
                    </span>
                    <button
                      type="button"
                      onClick={closeDetail}
                      aria-label="Close modal"
                      className="p-1.5 rounded-lg text-green-300 hover:bg-green-900 hover:text-white transition cursor-pointer"
                    >
                      <X size={18} />
                    </button>
                  </div>
                </div>

                {/* PENDING RESCHEDULE REQUEST REVIEW CARD (WITH ADMIN EDIT) */}
                {pendingResched && (
                  <section className="bg-sky-950/90 border-2 border-sky-400/60 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-300">
                        <CalendarClock size={14} />
                        Pending Reschedule Request
                      </h3>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-semibold text-sky-200">
                          Used: {detail.reschedule_count}/{policyForm.max_reschedules_per_booking}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setReschedEditMode((v) => !v)
                            setReschedRejectMode(false)
                            setReschedError('')
                          }}
                          className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg border transition cursor-pointer ${
                            reschedEditMode
                              ? 'bg-amber-400 text-green-950 border-amber-300'
                              : 'bg-sky-900/80 text-sky-200 border-sky-400/40 hover:bg-sky-800'
                          }`}
                        >
                          <Pencil size={11} />
                          {reschedEditMode ? 'Editing' : 'Edit Schedule'}
                        </button>
                      </div>
                    </div>

                    {/* Side-by-side Schedule Comparison */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                      <div className="bg-green-950/80 border border-green-800 rounded-xl p-3 space-y-0.5">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-green-400">
                          Current Schedule
                        </p>
                        <p className="font-bold text-white">{pendingResched.old_court_name}</p>
                        <p className="text-green-200">{fmtDate(pendingResched.old_booking_date)}</p>
                        <p className="text-green-200">
                          {fmt12(pendingResched.old_start_time)} – {fmt12(pendingResched.old_end_time)}
                        </p>
                      </div>

                      <div className="bg-sky-900/50 border border-sky-400/50 rounded-xl p-3 space-y-0.5">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                          {reschedEditMode ? 'Adjusted Target Schedule' : 'Requested New Schedule'}
                        </p>
                        <p className="font-bold text-white">
                          {reschedEditMode
                            ? editedCourtObj?.name || pendingResched.new_court_name
                            : pendingResched.new_court_name}
                        </p>
                        <p className="text-sky-100">
                          {fmtDate(
                            reschedEditMode
                              ? reschedEditForm.new_booking_date
                              : pendingResched.new_booking_date
                          )}
                        </p>
                        <p className="text-sky-100">
                          {fmt12(
                            reschedEditMode
                              ? reschedEditForm.new_start_time
                              : pendingResched.new_start_time
                          )}{' '}
                          –{' '}
                          {fmt12(
                            reschedEditMode
                              ? reschedEditForm.new_end_time
                              : pendingResched.new_end_time
                          )}
                        </p>
                      </div>
                    </div>

                    {/* Admin Inline Schedule Editor */}
                    {reschedEditMode && (
                      <div className="bg-green-950/90 border border-amber-400/40 rounded-xl p-3 space-y-2.5 text-xs">
                        <p className="font-bold text-amber-300">
                          Admin Schedule Override (checked for conflicts on approve)
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <label className="block text-green-200">
                            Court
                            <select
                              value={reschedEditForm.new_court_id}
                              onChange={(e) =>
                                setReschedEditForm({
                                  ...reschedEditForm,
                                  new_court_id: e.target.value,
                                })
                              }
                              className="mt-1 w-full rounded-lg p-2 bg-green-900 text-white border border-green-700"
                            >
                              {allCourts.map((c) => (
                                <option key={c.id} value={String(c.id)}>
                                  {c.name}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="block text-green-200">
                            Date
                            <input
                              type="date"
                              value={reschedEditForm.new_booking_date}
                              onChange={(e) =>
                                setReschedEditForm({
                                  ...reschedEditForm,
                                  new_booking_date: e.target.value,
                                })
                              }
                              className="mt-1 w-full rounded-lg p-2 bg-green-900 text-white border border-green-700 [color-scheme:dark]"
                            />
                          </label>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <label className="block text-green-200">
                            Start Time
                            <input
                              type="time"
                              value={reschedEditForm.new_start_time}
                              onChange={(e) =>
                                setReschedEditForm({
                                  ...reschedEditForm,
                                  new_start_time: e.target.value,
                                })
                              }
                              className="mt-1 w-full rounded-lg p-2 bg-green-900 text-white border border-green-700 [color-scheme:dark]"
                            />
                          </label>
                          <label className="block text-green-200">
                            End Time
                            <input
                              type="time"
                              value={reschedEditForm.new_end_time}
                              onChange={(e) =>
                                setReschedEditForm({
                                  ...reschedEditForm,
                                  new_end_time: e.target.value,
                                })
                              }
                              className="mt-1 w-full rounded-lg p-2 bg-green-900 text-white border border-green-700 [color-scheme:dark]"
                            />
                          </label>
                        </div>
                      </div>
                    )}

                    <p className="text-xs text-sky-100">
                      <strong className="text-sky-300">Customer Reason:</strong> {pendingResched.reason}
                    </p>

                    {/* Live Availability Indicator (when using customer's requested slot) */}
                    {!reschedEditMode &&
                      (Number(pendingResched.conflict_count) > 0 ? (
                        <div className="flex items-center gap-2 text-xs font-semibold text-red-200 bg-red-500/20 border border-red-400/40 rounded-lg px-3 py-2">
                          <AlertTriangle size={14} className="text-red-400 shrink-0" />
                          <span>
                            Conflict detected! Click <strong>Edit Schedule</strong> to assign another slot, or reject.
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 text-xs font-semibold text-green-200 bg-green-500/20 border border-green-400/40 rounded-lg px-3 py-2">
                          <CheckCircle2 size={14} className="text-green-400 shrink-0" />
                          <span>Court availability verified — slot is currently open.</span>
                        </div>
                      ))}

                    {reschedError && (
                      <p className="bg-red-500/20 text-red-200 border border-red-400/40 text-xs p-2.5 rounded-lg">
                        {reschedError}
                      </p>
                    )}

                    {reschedRejectMode ? (
                      <div className="space-y-2 pt-1">
                        <textarea
                          rows="2"
                          value={reschedNote}
                          onChange={(e) => setReschedNote(e.target.value)}
                          placeholder="Reason for rejecting reschedule request..."
                          className="w-full rounded-xl p-2.5 text-xs bg-green-950 text-white placeholder-green-300/60 border border-sky-400/40 focus:outline-none"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setReschedRejectMode(false)
                              setReschedNote('')
                              setReschedError('')
                            }}
                            className="flex-1 rounded-xl border border-green-700 text-xs py-2 font-semibold hover:bg-green-900 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={reschedBusy}
                            onClick={() => handleReviewReschedule(pendingResched.id, 'reject')}
                            className="flex-1 rounded-xl bg-red-500 hover:bg-red-600 text-white text-xs font-bold py-2 disabled:opacity-50 cursor-pointer"
                          >
                            {reschedBusy ? 'Rejecting...' : 'Confirm Reject'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          disabled={
                            reschedBusy ||
                            (!reschedEditMode && Number(pendingResched.conflict_count) > 0)
                          }
                          onClick={() => handleReviewReschedule(pendingResched.id, 'approve')}
                          className="flex-1 rounded-xl bg-sky-400 hover:bg-sky-300 text-green-950 font-bold text-xs py-2.5 disabled:opacity-40 transition cursor-pointer"
                        >
                          {reschedBusy
                            ? 'Updating...'
                            : reschedEditMode
                            ? 'Approve Edited Schedule'
                            : 'Approve & Update Schedule'}
                        </button>
                        <button
                          type="button"
                          disabled={reschedBusy}
                          onClick={() => {
                            setReschedRejectMode(true)
                            setReschedEditMode(false)
                          }}
                          className="flex-1 rounded-xl border border-red-400/70 text-red-200 hover:bg-red-500/20 font-semibold text-xs py-2.5 transition cursor-pointer"
                        >
                          Reject Request
                        </button>
                      </div>
                    )}
                  </section>
                )}

                {/* Customer Card */}
                <section className="bg-green-900/60 border border-green-800/80 rounded-xl p-4 space-y-2">
                  <h3 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-green-400">
                    <User size={13} />
                    Customer
                  </h3>
                  <Row label="Name">{detail.customer_name}</Row>
                  <Row label="Email">{detail.customer_email}</Row>
                  <Row label="Contact">{detail.customer_contact || '-'}</Row>
                </section>

                {/* Booking Card */}
                <section className="bg-green-900/60 border border-green-800/80 rounded-xl p-4 space-y-2">
                  <h3 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-green-400">
                    <CalendarDays size={13} />
                    Booking Schedule
                  </h3>
                  <Row label="Court">{detail.court_name}</Row>
                  <Row label="Date">{fmtDate(detail.booking_date)}</Row>
                  <Row label="Time">
                    {fmt12(detail.start_time)} - {fmt12(detail.end_time)} (
                    {(toMin(detail.end_time) - toMin(detail.start_time)) / 60} hr)
                  </Row>
                  <Row label="Reschedules Used">
                    {detail.reschedule_count} of {policyForm.max_reschedules_per_booking}
                  </Row>
                  {detail.policy_accepted_at && (
                    <Row label="Policy Agreed">{fmtDateTime(detail.policy_accepted_at)}</Row>
                  )}
                </section>

                {/* Price Card */}
                <section className="bg-green-900/60 border border-green-800/80 rounded-xl p-4 space-y-2">
                  <h3 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-green-400">
                    <Receipt size={13} />
                    Price Breakdown
                  </h3>
                  <Row label="Court">{money(detail.court_amount)}</Row>
                  {detail.rentals.map((r, i) => (
                    <Row
                      key={i}
                      label={`${r.item_name} × ${r.quantity}${r.pricing_type === 'per_hour' ? ' (per hour)' : ''}`}
                    >
                      {money(r.amount)}
                    </Row>
                  ))}
                  {Number(detail.discount_amount) > 0 && (
                    <Row label={`Promo ${detail.promo_code ? `(${detail.promo_code})` : ''}`}>
                      - {money(detail.discount_amount)}
                    </Row>
                  )}
                  <div className="flex justify-between border-t border-green-800 pt-2 text-base font-bold text-green-300">
                    <span>Total</span>
                    <span>{money(detail.total_amount)}</span>
                  </div>
                </section>

                {/* Payment Card */}
                <section className="bg-green-900/60 border border-green-800/80 rounded-xl p-4 space-y-2.5">
                  <h3 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-green-400">
                    <CreditCard size={13} />
                    Payment
                  </h3>
                  <Row label="Method">
                    <span className="uppercase">{detail.payment_method}</span>
                  </Row>
                  <Row label="Status">
                    <span className={`text-xs px-2.5 py-0.5 rounded-full font-semibold ${PAY_BADGE[detail.payment_status]}`}>
                      {PAY_LABEL[detail.payment_status]}
                    </span>
                  </Row>
                  {detail.payment_receipt ? (
                    <a href={`/uploads/${detail.payment_receipt}`} target="_blank" rel="noreferrer" className="block pt-1">
                      <img
                        src={`/uploads/${detail.payment_receipt}`}
                        alt="Payment screenshot"
                        className="max-h-72 w-full object-contain rounded-lg border border-green-800 bg-green-950"
                      />
                      <span className="text-xs text-green-300 inline-block mt-1">Click to open full size</span>
                    </a>
                  ) : (
                    detail.payment_method === 'cash' && (
                      <p className="text-xs text-green-200/80">Pay at the venue (no screenshot).</p>
                    )
                  )}
                </section>

                {/* Reschedule Audit History */}
                {detail.reschedules?.length > 0 && (
                  <section className="bg-green-900/60 border border-green-800/80 rounded-xl p-4 space-y-2.5">
                    <h3 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-green-400">
                      <History size={13} />
                      Reschedule History ({detail.reschedules.length})
                    </h3>
                    <div className="space-y-2">
                      {detail.reschedules.map((r) => (
                        <div
                          key={r.id}
                          className="bg-green-950/80 border border-green-800 rounded-xl p-3 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-green-300">{fmtDateTime(r.created_at)}</span>
                            <span className={`px-2 py-0.5 rounded-full font-bold capitalize ${RESCHED_BADGE[r.status]}`}>
                              {r.status}
                            </span>
                          </div>
                          <p className="text-white">
                            {r.old_court_name} ({fmtDate(r.old_booking_date)} {fmt12(r.old_start_time)}–{fmt12(r.old_end_time)}) →{' '}
                            <strong>
                              {r.new_court_name} ({fmtDate(r.new_booking_date)} {fmt12(r.new_start_time)}–{fmt12(r.new_end_time)})
                            </strong>
                          </p>
                          <p className="text-green-200/85">Reason: {r.reason}</p>
                          {r.admin_note && <p className="text-amber-200">Note: {r.admin_note}</p>}
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {detail.admin_note && (
                  <section className="bg-yellow-400/10 border border-yellow-400/30 rounded-xl p-3.5 space-y-1">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-yellow-300">
                      {detail.status === 'cancelled' ? 'Cancellation Details' : 'Admin Note'}
                    </h3>
                    <p className="text-sm text-yellow-100">{detail.admin_note}</p>
                    {detail.status === 'cancelled' && (
                      <p className="text-xs text-amber-200/80">
                        Cancelled by {detail.cancelled_by || 'user'}
                        {detail.cancelled_at ? ` on ${fmtDateTime(detail.cancelled_at)}` : ''} · Strict No-Refund Policy applied.
                      </p>
                    )}
                  </section>
                )}

                {/* actions */}
                <section className="pt-1 space-y-3">
                  {actionError && (
                    <p className="bg-red-500/20 text-red-200 border border-red-400/40 text-sm p-2.5 rounded-xl">
                      {actionError}
                    </p>
                  )}

                  {actionMode ? (
                    <div className="space-y-2">
                      <label className="block text-xs text-green-200">
                        Reason (shown to the customer)
                        <textarea
                          rows="2"
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          placeholder={
                            actionMode === 'reject'
                              ? 'e.g. Payment screenshot is unclear'
                              : 'e.g. Court needs emergency repair'
                          }
                          className="mt-1 w-full rounded-xl p-2.5 text-base bg-green-900 text-white placeholder-green-300 border border-green-700 focus:outline-none focus:border-green-400"
                        />
                      </label>
                      <div className="flex gap-2">
                        <button
                          onClick={() => {
                            setActionMode(null)
                            setNote('')
                            setActionError('')
                          }}
                          className="flex-1 rounded-xl border border-green-700 text-green-100 hover:bg-green-900 py-2.5 transition cursor-pointer"
                        >
                          Back
                        </button>
                        <button
                          disabled={actionBusy}
                          onClick={() => runAction(actionMode, { needNote: true })}
                          className="flex-1 rounded-xl bg-red-500 hover:bg-red-600 text-white font-semibold py-2.5 disabled:opacity-50 transition cursor-pointer"
                        >
                          {actionMode === 'reject' ? 'Reject booking' : 'Cancel booking'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {detail.status === 'pending' && (
                        <>
                          <button
                            disabled={actionBusy}
                            onClick={() =>
                              runAction('approve', {
                                confirmText:
                                  detail.payment_method === 'gcash'
                                    ? 'Approve this booking and confirm the GCash payment?'
                                    : 'Approve this booking?',
                              })
                            }
                            className={`flex-1 ${btnSolid}`}
                          >
                            Approve
                          </button>
                          <button
                            disabled={actionBusy}
                            onClick={() => setActionMode('reject')}
                            className={`flex-1 ${btnDanger}`}
                          >
                            Reject
                          </button>
                        </>
                      )}

                      {detail.status === 'approved' && (
                        <>
                          <button
                            disabled={actionBusy}
                            onClick={() =>
                              runAction('complete', { confirmText: 'Mark this booking as completed?' })
                            }
                            className={`flex-1 ${btnSolid}`}
                          >
                            Mark completed
                          </button>
                          <button
                            disabled={actionBusy}
                            onClick={() => setActionMode('cancel')}
                            className={`flex-1 ${btnDanger}`}
                          >
                            Cancel booking
                          </button>
                        </>
                      )}

                      {detail.payment_method === 'cash' &&
                        detail.payment_status === 'unpaid' &&
                        ['approved', 'completed'].includes(detail.status) && (
                          <button
                            disabled={actionBusy}
                            onClick={() =>
                              runAction('mark_paid', { confirmText: 'Mark this cash payment as received?' })
                            }
                            className="w-full border border-green-500 text-green-50 hover:bg-green-800 rounded-xl px-4 py-2.5 transition disabled:opacity-50 cursor-pointer"
                          >
                            Mark as paid (cash received)
                          </button>
                        )}

                      {['rejected', 'cancelled'].includes(detail.status) && (
                        <p className="text-sm text-green-300">No further actions for this booking.</p>
                      )}
                    </div>
                  )}
                </section>

                <button
                  onClick={closeDetail}
                  className="w-full border border-green-700 text-green-100 hover:bg-green-900 rounded-xl py-2.5 transition cursor-pointer"
                >
                  Close
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}