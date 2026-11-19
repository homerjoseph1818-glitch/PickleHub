import { useEffect, useState } from 'react'
import { X, Search, Eye, ChevronLeft, ChevronRight } from 'lucide-react'
import api from '../../services/api'
import { useSearchParams } from 'react-router-dom'

const PAGE_SIZE = 10

const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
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

const STATUS_BADGE = {
  pending: 'bg-yellow-400 text-green-950',
  approved: 'bg-green-500 text-green-950',
  completed: 'bg-green-300 text-green-950',
  rejected: 'bg-red-500 text-white',
  cancelled: 'bg-gray-400 text-green-950',
}
const PAY_LABEL = { unpaid: 'Unpaid', pending: 'To verify', verified: 'Paid', rejected: 'Rejected' }
const PAY_BADGE = {
  unpaid: 'bg-gray-400 text-green-950',
  pending: 'bg-yellow-400 text-green-950',
  verified: 'bg-green-500 text-green-950',
  rejected: 'bg-red-500 text-white',
}
const TABS = ['all', 'pending', 'approved', 'completed', 'rejected', 'cancelled']

const SORTERS = {
  newest: (a, b) => new Date(b.created_at) - new Date(a.created_at) || b.id - a.id,
  oldest: (a, b) => new Date(a.created_at) - new Date(b.created_at) || a.id - b.id,
  play: (a, b) =>
    a.booking_date.localeCompare(b.booking_date) || a.start_time.localeCompare(b.start_time),
}

const selectClass =
  'h-[42px] rounded-xl px-3 text-sm bg-green-950 text-white border border-green-800/80 focus:outline-none focus:border-green-400 cursor-pointer transition'

function Row({ label, children }) {
  return (
    <div className="flex justify-between gap-4 text-sm">
      <span className="text-green-300 shrink-0">{label}</span>
      <span className="text-right min-w-0 break-words">{children}</span>
    </div>
  )
}

export default function Bookings() {
  const [bookings, setBookings] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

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

  // details
  const [detail, setDetail] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [actionMode, setActionMode] = useState(null)
  const [note, setNote] = useState('')
  const [actionBusy, setActionBusy] = useState(false)
  const [actionError, setActionError] = useState('')

  const load = async () => {
    try {
      const { data } = await api.get('/bookings/admin')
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

  useEffect(() => {
    setPage(1)
  }, [tab, search, courtFilter, payFilter, from, to, sort])

  const fetchDetail = async (id) => {
    const { data } = await api.get(`/bookings/admin/${id}`)
    setDetail(data)
  }

  const openDetail = async (b) => {
    setDetail(null)
    setActionMode(null)
    setNote('')
    setActionError('')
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

  const count = (key) =>
    key === 'all' ? bookings.length : bookings.filter((b) => b.status === key).length

  const courts = Array.from(new Map(bookings.map((b) => [b.court_id, b.court_name])))

  const q = search.trim().toLowerCase()
  const filtered = bookings
    .filter((b) => {
      if (tab !== 'all' && b.status !== tab) return false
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
    'rounded-lg bg-green-500 hover:bg-green-400 text-green-950 font-semibold px-4 py-2.5 disabled:opacity-50 transition'
  const btnDanger =
    'rounded-lg border border-red-400/70 text-red-300 hover:bg-red-500/20 px-4 py-2.5 disabled:opacity-50 transition'

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold text-green-950">Booking Management</h1>
        <p className="text-gray-600 text-sm">Review payments and approve customer bookings</p>
      </div>

      {/* status tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1 mb-4">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-medium capitalize transition ${
              tab === t ? 'bg-green-950 text-white' : 'bg-green-950/20 text-green-950 hover:bg-green-950/30'
            }`}
          >
            {t} ({count(t)})
          </button>
        ))}
      </div>

      {/* filters */}
      <div className="space-y-3 mb-5">
        <div className="flex flex-wrap items-end gap-2">
          <div className="relative flex-1 min-w-[260px]">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-green-300 pointer-events-none"
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search reference, customer name or email"
              className="h-[42px] w-full rounded-xl pl-10 pr-10 text-sm bg-green-950 text-white placeholder-green-300/60 border border-green-800/80 focus:outline-none focus:border-green-400 transition"
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-green-300 hover:text-white"
              >
                <X size={16} />
              </button>
            )}
          </div>

          <select value={courtFilter} onChange={(e) => setCourtFilter(e.target.value)} className={selectClass}>
            <option value="all">All courts</option>
            {courts.map(([id, name]) => (
              <option key={id} value={String(id)}>{name}</option>
            ))}
          </select>

          <select value={payFilter} onChange={(e) => setPayFilter(e.target.value)} className={selectClass}>
            <option value="all">All payments</option>
            <option value="pending">To verify</option>
            <option value="verified">Paid</option>
            <option value="unpaid">Unpaid</option>
            <option value="rejected">Rejected</option>
          </select>

          <label className="text-xs text-green-950 font-medium">
            Play date from
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="h-[42px] rounded-xl px-3 text-sm bg-green-950 text-white border border-green-800/80 focus:outline-none focus:border-green-400 block w-full mt-1 [color-scheme:dark]"
            />
          </label>
          <label className="text-xs text-green-950 font-medium">
            Play date to
            <input
              type="date"
              min={from}
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="h-[42px] rounded-xl px-3 text-sm bg-green-950 text-white border border-green-800/80 focus:outline-none focus:border-green-400 block w-full mt-1 [color-scheme:dark]"
            />
          </label>

          <select value={sort} onChange={(e) => setSort(e.target.value)} className={selectClass}>
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="play">Play date (soonest)</option>
          </select>
        </div>

        <div className="flex items-center gap-3 text-sm text-gray-600">
          <span>
            Showing {filtered.length} of {bookings.length} booking(s)
          </span>
          {hasFilters && (
            <button onClick={clearFilters} className="text-green-900 font-semibold hover:underline">
              Clear filters
            </button>
          )}
        </div>
      </div>

      {error && <p className="bg-red-100 text-red-700 border border-red-300 p-3 rounded-lg mb-4">{error}</p>}
      {loading && <p className="text-gray-600">Loading...</p>}
      {!loading && !error && filtered.length === 0 && (
        <p className="text-green-800">
          {bookings.length === 0 ? 'No bookings yet.' : 'No bookings match your filters.'}
        </p>
      )}

      {filtered.length > 0 && (
        <div className="bg-green-900 text-white border border-green-800 rounded-2xl overflow-hidden shadow-lg">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-green-950 text-green-300">
                <tr>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Court</th>
                  <th className="px-4 py-3">Play date</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {paginated.map((b) => (
                  <tr key={b.id} className="border-t border-green-800/80 align-top hover:bg-green-900/40 transition-colors">
                    <td className="px-4 py-3">
                      <p className="font-mono text-xs">{b.reference_no}</p>
                      <p className="text-xs text-green-300">{fmtDateTime(b.created_at)}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{b.customer_name}</p>
                      <p className="text-xs text-green-300">{b.customer_email}</p>
                    </td>
                    <td className="px-4 py-3">{b.court_name}</td>
                    <td className="px-4 py-3">
                      <p>{fmtDate(b.booking_date)}</p>
                      <p className="text-xs text-green-300">
                        {fmt12(b.start_time)} - {fmt12(b.end_time)}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold">{money(b.total_amount)}</p>
                      {Number(b.rental_qty) > 0 && (
                        <p className="text-xs text-green-300">+ {b.rental_qty} rental item(s)</p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs uppercase text-green-300 mb-1">{b.payment_method}</p>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${PAY_BADGE[b.payment_status]}`}>
                        {PAY_LABEL[b.payment_status]}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`text-xs px-2 py-0.5 rounded-full font-semibold capitalize ${STATUS_BADGE[b.status]}`}>
                        {b.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => openDetail(b)}
                        className="inline-flex items-center gap-1.5 border border-green-500 text-green-50 hover:bg-green-300 hover:text-green-950 hover:border-green-300 rounded-lg px-3 py-1.5 transition cursor-pointer"
                      >
                        <Eye size={14} />
                        View
                      </button>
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

      {/* details modal */}
      {(detail || detailLoading) && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-green-950 border border-green-800 text-white rounded-2xl w-full max-w-lg max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-5 shadow-2xl">
            {detailLoading && !detail && <p className="text-green-300">Loading...</p>}

            {detail && (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-lg font-bold text-green-400">{detail.reference_no}</p>
                    <p className="text-xs text-green-300">Booked {fmtDateTime(detail.created_at)}</p>
                  </div>
                  <span className={`text-xs px-3 py-1 rounded-full font-semibold capitalize ${STATUS_BADGE[detail.status]}`}>
                    {detail.status}
                  </span>
                </div>

                <section className="space-y-1.5">
                  <h3 className="font-semibold text-green-300">Customer</h3>
                  <Row label="Name">{detail.customer_name}</Row>
                  <Row label="Email">{detail.customer_email}</Row>
                  <Row label="Contact">{detail.customer_contact || '-'}</Row>
                </section>

                <section className="space-y-1.5 border-t border-green-800 pt-4">
                  <h3 className="font-semibold text-green-300">Booking</h3>
                  <Row label="Court">{detail.court_name}</Row>
                  <Row label="Date">{fmtDate(detail.booking_date)}</Row>
                  <Row label="Time">
                    {fmt12(detail.start_time)} - {fmt12(detail.end_time)} (
                    {(toMin(detail.end_time) - toMin(detail.start_time)) / 60} hr)
                  </Row>
                </section>

                <section className="space-y-1.5 border-t border-green-800 pt-4">
                  <h3 className="font-semibold text-green-300">Price</h3>
                  <Row label="Court">{money(detail.court_amount)}</Row>
                  {detail.rentals.map((r, i) => (
                    <Row key={i} label={`${r.item_name} × ${r.quantity}${r.pricing_type === 'per_hour' ? ' (per hour)' : ''}`}>
                      {money(r.amount)}
                    </Row>
                  ))}
                  {Number(detail.discount_amount) > 0 && (
                    <Row label={`Promo ${detail.promo_code ? `(${detail.promo_code})` : ''}`}>
                      - {money(detail.discount_amount)}
                    </Row>
                  )}
                  <div className="flex justify-between border-t border-green-800 pt-2 text-lg font-bold text-green-300">
                    <span>Total</span>
                    <span>{money(detail.total_amount)}</span>
                  </div>
                </section>

                <section className="space-y-2 border-t border-green-800 pt-4">
                  <h3 className="font-semibold text-green-300">Payment</h3>
                  <Row label="Method"><span className="uppercase">{detail.payment_method}</span></Row>
                  <Row label="Status">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${PAY_BADGE[detail.payment_status]}`}>
                      {PAY_LABEL[detail.payment_status]}
                    </span>
                  </Row>
                  {detail.payment_receipt ? (
                    <a href={`/uploads/${detail.payment_receipt}`} target="_blank" rel="noreferrer" className="block">
                      <img
                        src={`/uploads/${detail.payment_receipt}`}
                        alt="Payment screenshot"
                        className="max-h-72 w-full object-contain rounded-lg border border-green-800 bg-green-900"
                      />
                      <span className="text-xs text-green-300">Click to open full size</span>
                    </a>
                  ) : (
                    detail.payment_method === 'cash' && (
                      <p className="text-sm text-green-200">Pay at the venue (no screenshot).</p>
                    )
                  )}
                </section>

                {detail.admin_note && (
                  <section className="border-t border-green-800 pt-4">
                    <h3 className="font-semibold text-green-300 mb-1">Note</h3>
                    <p className="text-sm">{detail.admin_note}</p>
                  </section>
                )}

                {/* actions */}
                <section className="border-t border-green-800 pt-4 space-y-3">
                  {actionError && (
                    <p className="bg-red-500/20 text-red-200 border border-red-400/40 text-sm p-2 rounded-lg">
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
                          className="mt-1 w-full rounded-lg p-2.5 text-base bg-green-900 text-white placeholder-green-300 border border-green-700 focus:outline-none focus:border-green-400"
                        />
                      </label>
                      <div className="flex gap-2">
                        <button
                          onClick={() => {
                            setActionMode(null)
                            setNote('')
                            setActionError('')
                          }}
                          className="flex-1 rounded-lg border border-green-700 text-green-100 hover:bg-green-900 py-2.5 transition"
                        >
                          Back
                        </button>
                        <button
                          disabled={actionBusy}
                          onClick={() => runAction(actionMode, { needNote: true })}
                          className="flex-1 rounded-lg bg-red-500 hover:bg-red-600 text-white font-semibold py-2.5 disabled:opacity-50 transition"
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
                            className="w-full border border-green-500 text-green-50 hover:bg-green-800 rounded-lg px-4 py-2.5 transition disabled:opacity-50"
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
                  className="w-full border border-green-700 text-green-100 hover:bg-green-900 rounded-lg py-2.5 transition"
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