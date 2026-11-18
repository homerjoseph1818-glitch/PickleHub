import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { X } from 'lucide-react'
import api from '../services/api'

const MODES = {
  active: {
    title: 'My Reservations',
    subtitle: 'Your pending and upcoming bookings',
    phases: ['pending', 'approved'],
    empty: 'You have no active reservations.',
  },
  history: {
    title: 'Booking History',
    subtitle: 'Your ongoing, completed, rejected and cancelled bookings',
    phases: ['ongoing', 'completed', 'rejected', 'cancelled'],
    empty: 'No bookings here yet.',
  },
}

const STATUS_BADGE = {
  pending: 'bg-yellow-400 text-green-950',
  approved: 'bg-green-500 text-green-950',
  ongoing: 'bg-sky-300 text-green-950',
  completed: 'bg-green-300 text-green-950',
  rejected: 'bg-red-500 text-white',
  cancelled: 'bg-gray-400 text-green-950',
}

const PAY_LABEL = { unpaid: 'Unpaid', pending: 'Verifying', verified: 'Paid', rejected: 'Not accepted' }
const PAY_BADGE = {
  unpaid: 'bg-gray-400 text-green-950',
  pending: 'bg-yellow-400 text-green-950',
  verified: 'bg-green-500 text-green-950',
  rejected: 'bg-red-500 text-white',
}

const fmt12 = (t) => {
  const h = Number(t.slice(0, 2))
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

const SORTERS = {
  newest: (a, b) => new Date(b.created_at) - new Date(a.created_at) || b.id - a.id,
  play: (a, b) =>
    a.booking_date.localeCompare(b.booking_date) || a.start_time.localeCompare(b.start_time),
}

// approved na nagsimula na = ongoing (hanggang i-mark na completed ng admin)
const phaseOf = (b, now) =>
  b.status === 'approved' && new Date(`${b.booking_date}T${b.start_time}:00`) <= now
    ? 'ongoing'
    : b.status

const hintFor = (b, now) => {
  if (b.phase === 'pending') {
    return b.payment_method === 'gcash'
      ? 'Waiting for the admin to verify your payment and approve your booking.'
      : 'Waiting for the admin to approve your booking. You will pay at the venue.'
  }
  if (b.phase === 'approved') {
    return b.payment_method === 'cash' && b.payment_status === 'unpaid'
      ? `Confirmed! Please pay ${money(b.total_amount)} at the venue.`
      : 'Confirmed! Show your reference number at the venue.'
  }
  if (b.phase === 'ongoing') {
    return now >= new Date(`${b.booking_date}T${b.end_time}:00`)
      ? 'Your session has ended. It will move to Completed once the admin marks it as done.'
      : 'Your game is in progress. It will move to Completed once the admin marks it as done.'
  }
  return ''
}

const selectClass =
  'rounded-lg p-2.5 text-sm bg-white border border-green-300 focus:outline-none focus:border-green-600'

export default function MyBookings({ mode = 'active' }) {
  const cfg = MODES[mode]

  const [bookings, setBookings] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('all')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState('newest')
  const [openId, setOpenId] = useState(null)
  const [busyId, setBusyId] = useState(null)

  const load = async () => {
    try {
      const { data } = await api.get('/bookings/mine')
      setBookings(data)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load bookings')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const cancel = async (b) => {
    if (!window.confirm(`Cancel booking ${b.reference_no}?`)) return
    setBusyId(b.id)
    try {
      await api.patch(`/bookings/${b.id}/cancel`)
      await load()
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to cancel')
      await load()
    } finally {
      setBusyId(null)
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
    .filter(
      (b) =>
        (tab === 'all' || b.phase === tab) &&
        (!q || b.reference_no.toLowerCase().includes(q) || b.court_name.toLowerCase().includes(q))
    )
    .sort(SORTERS[sort])

  return (
    <div className="max-w-3xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold text-green-950">{cfg.title}</h1>
        <p className="text-gray-600 text-sm">{cfg.subtitle}</p>
      </div>

      {/* tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1 mb-4">
        {tabs.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-medium capitalize transition ${
              tab === t ? 'bg-green-900 text-white' : 'bg-white/70 text-green-950 hover:bg-white'
            }`}
          >
            {t} ({count(t)})
          </button>
        ))}
      </div>

      {/* search + sort */}
      <div className="flex flex-col sm:flex-row gap-2 mb-5">
        <div className="relative flex-1">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search reference or court"
            className="w-full rounded-lg p-2.5 pr-10 text-base bg-white border border-green-300 focus:outline-none focus:border-green-600"
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-500 hover:text-green-950"
            >
              <X size={18} />
            </button>
          )}
        </div>
        <select value={sort} onChange={(e) => setSort(e.target.value)} className={selectClass}>
          <option value="newest">Newest booked</option>
          <option value="play">Play date (soonest)</option>
        </select>
      </div>

      {error && <p className="bg-red-100 text-red-700 border border-red-300 p-3 rounded-lg mb-4">{error}</p>}
      {loading && <p className="text-green-900">Loading...</p>}

      {!loading && !error && shown.length === 0 && (
        <div className="bg-green-900 text-white rounded-2xl p-6 text-center">
          <p className="text-green-100">
            {mine.length === 0 ? cfg.empty : 'No bookings match your search.'}
          </p>
          {mode === 'active' && mine.length === 0 && (
            <Link
              to="/book"
              className="inline-block mt-4 rounded-lg bg-green-500 hover:bg-green-400 text-green-950 font-semibold px-6 py-2.5 transition"
            >
              Book a court
            </Link>
          )}
        </div>
      )}

      <div className="space-y-4">
        {shown.map((b) => {
          const rentalsTotal = b.rentals.reduce((s, r) => s + Number(r.amount), 0)
          const courtAmount = Number(b.total_amount) + Number(b.discount_amount) - rentalsTotal
          const hint = hintFor(b, now)
          const open = openId === b.id

          return (
            <article
              key={b.id}
              className="bg-green-900 text-white border border-green-800 rounded-2xl p-4 sm:p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-lg font-bold">{b.court_name}</h2>
                  <p className="font-mono text-xs text-green-300">{b.reference_no}</p>
                </div>
                <span
                  className={`shrink-0 text-xs px-3 py-1 rounded-full font-semibold capitalize ${STATUS_BADGE[b.phase]}`}
                >
                  {b.phase}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-xs text-green-300">Date</p>
                  <p>{fmtDate(b.booking_date)}</p>
                </div>
                <div>
                  <p className="text-xs text-green-300">Time</p>
                  <p>
                    {fmt12(b.start_time)} - {fmt12(b.end_time)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-green-300">Total</p>
                  <p className="font-semibold text-green-300">{money(b.total_amount)}</p>
                </div>
                <div>
                  <p className="text-xs text-green-300 uppercase">{b.payment_method}</p>
                  <span
                    className={`inline-block text-xs px-2 py-0.5 rounded-full font-semibold ${PAY_BADGE[b.payment_status]}`}
                  >
                    {PAY_LABEL[b.payment_status]}
                  </span>
                </div>
              </div>

              {b.rentals.length > 0 && (
                <p className="text-sm text-green-100">
                  Rentals: {b.rentals.map((r) => `${r.item_name} × ${r.quantity}`).join(', ')}
                </p>
              )}

              {hint && (
                <p className="text-sm bg-green-950 border border-green-800 rounded-lg p-3 text-green-100">
                  {hint}
                </p>
              )}

              {['rejected', 'cancelled'].includes(b.phase) && (
                <p className="text-sm bg-red-500/15 border border-red-400/40 text-red-100 rounded-lg p-3">
                  {b.admin_note === 'Cancelled by customer'
                    ? 'You cancelled this booking.'
                    : `Reason: ${b.admin_note || 'No reason given'}`}
                </p>
              )}

              {open && (
                <div className="border-t border-green-800 pt-3 space-y-2 text-sm">
                  <div className="flex justify-between gap-3">
                    <span className="text-green-200">Court</span>
                    <span>{money(courtAmount)}</span>
                  </div>
                  {b.rentals.map((r, i) => (
                    <div key={i} className="flex justify-between gap-3">
                      <span className="text-green-200">
                        {r.item_name} × {r.quantity}
                        {r.pricing_type === 'per_hour' ? ' (per hour)' : ''}
                      </span>
                      <span>{money(r.amount)}</span>
                    </div>
                  ))}
                  {Number(b.discount_amount) > 0 && (
                    <div className="flex justify-between gap-3 text-green-300">
                      <span>Promo {b.promo_code ? `(${b.promo_code})` : ''}</span>
                      <span>- {money(b.discount_amount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between gap-3 border-t border-green-800 pt-2 font-bold text-green-300">
                    <span>Total</span>
                    <span>{money(b.total_amount)}</span>
                  </div>
                  <p className="text-xs text-green-300">Booked {fmtDateTime(b.created_at)}</p>

                  {b.payment_receipt && (
                    <a href={`/uploads/${b.payment_receipt}`} target="_blank" rel="noreferrer" className="block">
                      <img
                        src={`/uploads/${b.payment_receipt}`}
                        alt="Payment screenshot"
                        className="max-h-60 w-full object-contain rounded-lg border border-green-800 bg-green-950"
                      />
                      <span className="text-xs text-green-300">Your payment screenshot · click to open</span>
                    </a>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  onClick={() => setOpenId(open ? null : b.id)}
                  className="flex-1 min-w-[8rem] rounded-lg border border-green-500 text-green-50 hover:bg-green-800 py-2 transition"
                >
                  {open ? 'Hide details' : 'View details'}
                </button>
                {b.status === 'pending' && (
                  <button
                    disabled={busyId === b.id}
                    onClick={() => cancel(b)}
                    className="flex-1 min-w-[8rem] rounded-lg border border-red-400/70 text-red-300 hover:bg-red-500/20 py-2 transition disabled:opacity-50"
                  >
                    Cancel booking
                  </button>
                )}
              </div>
            </article>
          )
        })}
      </div>
    </div>
  )
}