import { useEffect, useState } from 'react'
import {
  Search,
  X,
  Users,
  Mail,
  Phone,
  Calendar,
  Eye,
  UserCheck,
  UserX,
  RotateCcw,
  CalendarCheck,
  CreditCard,
  Hash,
  AlertCircle,
  Loader2,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
} from 'lucide-react'
import api from '../../services/api'

const PAGE_SIZE = 10

const fmt12 = (t) => {
  const h = Number(t.slice(0, 2))
  return `${h % 12 || 12}:${t.slice(3, 5)} ${h >= 12 ? 'PM' : 'AM'}`
}
const fmtDate = (s) =>
  new Date(`${s}T00:00:00`).toLocaleDateString(undefined, {
    month: 'short', day: 'numeric', year: 'numeric',
  })

const BADGE = {
  active: 'bg-green-500 text-green-950',
  inactive: 'bg-gray-400 text-green-950',
}

const BOOKING_BADGE = {
  pending: 'bg-yellow-400 text-green-950',
  approved: 'bg-green-500 text-green-950',
  completed: 'bg-green-300 text-green-950',
  rejected: 'bg-red-500 text-white',
  cancelled: 'bg-gray-400 text-green-950',
}

const TABS = ['all', 'active', 'inactive']

const SORTERS = {
  newest: (a, b) => new Date(b.created_at) - new Date(a.created_at),
  oldest: (a, b) => new Date(a.created_at) - new Date(b.created_at),
  name: (a, b) => a.full_name.localeCompare(b.full_name),
  bookings: (a, b) => Number(b.total_bookings) - Number(a.total_bookings),
}

const controlClass =
  'h-10 rounded-xl px-3 text-sm bg-green-950 text-white border border-green-900/20 hover:border-green-700 focus:outline-none focus:border-green-500 transition cursor-pointer'

export default function Customers() {
  const [customers, setCustomers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)

  // filters & pagination
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [bookingFilter, setBookingFilter] = useState('all')
  const [joined, setJoined] = useState('all')
  const [sort, setSort] = useState('newest')
  const [page, setPage] = useState(1)

  // details
  const [selected, setSelected] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const load = async () => {
    try {
      const { data } = await api.get('/customers')
      setCustomers(data)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load customers')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  useEffect(() => {
    setPage(1)
  }, [search, status, bookingFilter, joined, sort])

  const view = async (c) => {
    setSelected({ ...c, bookings: [] })
    setDetailLoading(true)
    try {
      const { data } = await api.get(`/customers/${c.id}`)
      setSelected(data)
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to load details')
      setSelected(null)
    } finally {
      setDetailLoading(false)
    }
  }

  const toggleStatus = async (c) => {
    const next = c.status === 'active' ? 'inactive' : 'active'
    if (next === 'inactive' && !window.confirm(`Deactivate ${c.full_name}?`)) return
    setBusyId(c.id)
    try {
      await api.patch(`/customers/${c.id}/status`, { status: next })
      await load()
    } catch (err) {
      alert(err.response?.data?.message || 'Action failed')
    } finally {
      setBusyId(null)
    }
  }

  const count = (key) =>
    key === 'all' ? customers.length : customers.filter((c) => c.status === key).length

  const q = search.trim().toLowerCase()

  const filtered = customers
    .filter((c) => {
      if (
        q &&
        !(
          c.full_name.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q) ||
          (c.contact_number || '').toLowerCase().includes(q)
        )
      ) {
        return false
      }
      if (status !== 'all' && c.status !== status) return false
      if (bookingFilter === 'with' && Number(c.total_bookings) === 0) return false
      if (bookingFilter === 'none' && Number(c.total_bookings) > 0) return false
      if (joined !== 'all') {
        const ageMs = Date.now() - new Date(c.created_at).getTime()
        if (ageMs > Number(joined) * 24 * 60 * 60 * 1000) return false
      }
      return true
    })
    .sort(SORTERS[sort])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const paginated = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  const hasFilters =
    q || status !== 'all' || bookingFilter !== 'all' || joined !== 'all' || sort !== 'newest'

  const clearFilters = () => {
    setSearch('')
    setStatus('all')
    setBookingFilter('all')
    setJoined('all')
    setSort('newest')
    setPage(1)
  }

  return (
    <div className="space-y-5">
      {/* Header + Segmented Status Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-green-950">Customer Management</h1>
          <p className="text-green-950/75 text-sm">Track registered players and their booking history</p>
        </div>

        <div className="inline-flex self-start sm:self-auto bg-white/90 border border-green-300 rounded-2xl p-1.5 shadow-2xs">
          {TABS.map((t) => {
            const c = count(t)
            const active = status === t
            return (
              <button
                key={t}
                type="button"
                onClick={() => setStatus(t)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold capitalize transition cursor-pointer ${
                  active
                    ? 'bg-green-900 text-white shadow-sm'
                    : 'text-green-950/75 hover:text-green-950 hover:bg-green-900/10'
                }`}
              >
                <span>{t}</span>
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
      </div>

      {/* Olive Frosted Glass Filter Bar */}
      <div
        style={{ backgroundColor: 'rgba(144, 197, 137, 0.35)' }}
        className="backdrop-blur-md border border-green-950/15 rounded-2xl p-4 shadow-sm space-y-3"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end">
          {/* Search Bar */}
          <div className="sm:col-span-2 lg:col-span-6">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-green-950/80 mb-1">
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
                placeholder="Search name, email or contact number..."
                className={`${controlClass} w-full pl-9 pr-9 placeholder-green-300/60 cursor-text`}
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

          {/* Booking Activity */}
          <div className="lg:col-span-3">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-green-950/80 mb-1">
              Activity
            </span>
            <select
              value={bookingFilter}
              onChange={(e) => setBookingFilter(e.target.value)}
              className={`${controlClass} w-full`}
            >
              <option value="all">All customers</option>
              <option value="with">With bookings</option>
              <option value="none">No bookings yet</option>
            </select>
          </div>

          {/* Joined Date */}
          <div className="lg:col-span-3">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-green-950/80 mb-1">
              Joined
            </span>
            <select
              value={joined}
              onChange={(e) => setJoined(e.target.value)}
              className={`${controlClass} w-full`}
            >
              <option value="all">Joined any time</option>
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
            </select>
          </div>
        </div>

        {/* Bottom Filter Bar: Count + Sort + Clear */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-green-950/15 text-xs sm:text-sm">
          <div className="flex items-center gap-3 text-green-950/85">
            <span className="inline-flex items-center gap-1.5">
              <SlidersHorizontal size={14} className="text-green-900" />
              Showing <strong className="text-green-950">{filtered.length}</strong> of{' '}
              <strong className="text-green-950">{customers.length}</strong> customer(s)
            </span>
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 text-green-950 hover:opacity-75 font-bold underline underline-offset-2 cursor-pointer"
              >
                <RotateCcw size={12} />
                Reset filters
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-green-950/80">Sort by:</span>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="h-8 rounded-lg px-2.5 text-xs bg-green-950 text-white border border-green-900/20 focus:outline-none focus:border-green-500 cursor-pointer"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="name">Name A–Z</option>
              <option value="bookings">Most bookings</option>
            </select>
          </div>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="flex items-center gap-2 bg-red-100 text-red-700 border border-red-300 p-3 rounded-xl text-sm">
          <AlertCircle size={16} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Loading State */}
      {loading && <p className="text-green-950 font-medium text-sm">Loading...</p>}

      {/* Empty State */}
      {!loading && !error && filtered.length === 0 && (
        <div className="bg-green-900 text-white border border-green-800 rounded-2xl p-10 text-center shadow-lg space-y-2">
          <div className="h-11 w-11 rounded-2xl bg-green-950 border border-green-800 text-green-400 flex items-center justify-center mx-auto mb-2">
            <Users size={20} />
          </div>
          <p className="font-bold text-base">
            {customers.length === 0 ? 'No customers yet' : 'No customers match your filters'}
          </p>
          <p className="text-xs text-green-300">
            {customers.length === 0
              ? 'Registered customer accounts will appear here.'
              : 'Try clearing or adjusting your active filters.'}
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-green-500 px-4 py-2 text-xs font-semibold text-green-950 hover:bg-green-400 transition cursor-pointer"
            >
              <RotateCcw size={13} />
              Reset filters
            </button>
          )}
        </div>
      )}

      {/* Customer Table */}
      {!loading && filtered.length > 0 && (
        <div className="bg-green-900 text-white rounded-2xl border border-green-800 overflow-hidden shadow-lg">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="bg-green-950 text-green-300 text-xs uppercase tracking-wider border-b border-green-800">
                <tr>
                  <th className="px-4 py-3.5">Customer</th>
                  <th className="px-4 py-3.5">Contact</th>
                  <th className="px-4 py-3.5">Joined</th>
                  <th className="px-4 py-3.5 text-center">Bookings</th>
                  <th className="px-4 py-3.5 text-center">Status</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-green-800/80">
                {paginated.map((c) => (
                  <tr key={c.id} className="align-middle hover:bg-green-800/40 transition-colors">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="h-9 w-9 rounded-xl bg-green-950 border border-green-700 text-green-300 font-bold text-sm flex items-center justify-center shrink-0">
                          {c.full_name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-white truncate">{c.full_name}</p>
                          <p className="text-xs text-green-300/80 truncate">{c.email}</p>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-3.5 text-green-100">{c.contact_number || '-'}</td>

                    <td className="px-4 py-3.5 text-xs text-green-200/85">
                      {new Date(c.created_at).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </td>

                    <td className="px-4 py-3.5 text-center">
                      <span className="inline-flex items-center gap-1.5 bg-green-950/75 border border-green-800 px-3 py-1 rounded-full text-xs font-semibold text-green-200">
                        <CalendarCheck size={13} className="text-green-400" />
                        {c.total_bookings}
                      </span>
                    </td>

                    <td className="px-4 py-3.5 text-center">
                      <span
                        className={`inline-block text-xs px-3 py-1 rounded-full font-semibold capitalize ${
                          BADGE[c.status] || BADGE.inactive
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => view(c)}
                          className="inline-flex items-center gap-1.5 border border-green-500 text-green-50 hover:bg-green-300 hover:text-green-950 hover:border-green-300 rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer"
                        >
                          <Eye size={14} />
                          View
                        </button>
                        <button
                          type="button"
                          disabled={busyId === c.id}
                          onClick={() => toggleStatus(c)}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs transition disabled:opacity-50 cursor-pointer ${
                            c.status === 'active'
                              ? 'border border-red-400/70 text-red-300 hover:bg-red-500/20 font-medium'
                              : 'bg-green-500 hover:bg-green-400 text-green-950 font-semibold'
                          }`}
                        >
                          {busyId === c.id ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : c.status === 'active' ? (
                            <UserX size={14} />
                          ) : (
                            <UserCheck size={14} />
                          )}
                          {c.status === 'active' ? 'Deactivate' : 'Reactivate'}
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
              of <span className="font-semibold text-white">{filtered.length}</span> customers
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

      {/* Details + Booking History Modal */}
      {selected && (
        <div
          onClick={() => setSelected(null)}
          className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-green-950 border border-green-800 text-white rounded-2xl w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl"
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-4 p-5 sm:p-6 border-b border-green-800">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-11 w-11 rounded-xl bg-green-900 border border-green-700 text-green-300 font-bold text-base flex items-center justify-center shrink-0">
                  {selected.full_name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-xl font-bold text-green-400 truncate">{selected.full_name}</h2>
                    <span
                      className={`text-xs px-2.5 py-0.5 rounded-full font-semibold capitalize ${
                        BADGE[selected.status] || BADGE.inactive
                      }`}
                    >
                      {selected.status}
                    </span>
                  </div>
                  <p className="text-xs text-green-300 flex items-center gap-1 mt-0.5">
                    <Calendar size={12} />
                    Joined {new Date(selected.created_at).toLocaleDateString()}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-green-300 hover:text-white hover:bg-green-900 transition cursor-pointer shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div className="bg-green-900/60 border border-green-800/80 rounded-xl p-3.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-green-400">Email</p>
                  <p className="text-green-100 mt-1 flex items-center gap-1.5 break-all">
                    <Mail size={13} className="text-green-400 shrink-0" />
                    {selected.email}
                  </p>
                </div>
                <div className="bg-green-900/60 border border-green-800/80 rounded-xl p-3.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-green-400">Contact</p>
                  <p className="text-green-100 mt-1 flex items-center gap-1.5">
                    <Phone size={13} className="text-green-400 shrink-0" />
                    {selected.contact_number || 'No contact number'}
                  </p>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-green-400">
                    Booking History ({selected.bookings.length})
                  </h3>
                </div>
                {detailLoading && <p className="text-green-300 text-sm">Loading...</p>}
                {!detailLoading && selected.bookings.length === 0 && (
                  <p className="bg-green-900/40 border border-green-800/60 rounded-xl p-4 text-center text-green-300 text-sm">
                    No bookings yet.
                  </p>
                )}
                <div className="space-y-2.5">
                  {selected.bookings.map((b) => (
                    <div
                      key={b.id}
                      className="bg-green-900/70 border border-green-800 rounded-xl p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-bold text-white">{b.court_name}</p>
                        <span
                          className={`text-xs px-2.5 py-0.5 rounded-full font-semibold capitalize ${BOOKING_BADGE[b.status]}`}
                        >
                          {b.status}
                        </span>
                      </div>
                      <p className="text-sm text-green-100">
                        {fmtDate(b.booking_date)} · {fmt12(b.start_time)} – {fmt12(b.end_time)}
                      </p>
                      <p className="text-xs text-green-300 flex flex-wrap items-center gap-x-2 pt-0.5">
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Hash size={11} className="text-green-400" />
                          {b.reference_no}
                        </span>
                        <span>·</span>
                        <span className="font-semibold text-green-200">
                          ₱{Number(b.total_amount).toFixed(2)}
                        </span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 capitalize">
                          <CreditCard size={11} className="text-green-400" />
                          {b.payment_status}
                        </span>
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-green-800">
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="w-full border border-green-700 text-green-100 hover:bg-green-900 rounded-xl py-2.5 font-medium transition cursor-pointer"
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