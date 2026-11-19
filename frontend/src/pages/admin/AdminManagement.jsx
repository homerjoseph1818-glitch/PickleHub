import { useEffect, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Search,
  X,
  ShieldCheck,
  UserCheck,
  Clock,
  UserX,
  Users,
  Check,
  Ban,
  RotateCcw,
} from 'lucide-react'
import api from '../../services/api'

const PAGE_SIZE = 10

const TABS = [
  { key: 'active', label: 'Active' },
  { key: 'pending', label: 'Pending' },
  { key: 'inactive', label: 'Inactive' },
  { key: 'rejected', label: 'Rejected' },
]

const BADGE = {
  pending: 'bg-yellow-400 text-green-950',
  active: 'bg-green-500 text-green-950',
  inactive: 'bg-gray-400 text-green-950',
  rejected: 'bg-red-500 text-white',
}

const solid =
  'inline-flex items-center gap-1 bg-green-500 hover:bg-green-400 text-green-950 font-semibold rounded-lg px-3 py-1.5 text-xs transition disabled:opacity-50 cursor-pointer'
const danger =
  'inline-flex items-center gap-1 border border-red-400/70 text-red-300 hover:bg-red-500/20 font-medium rounded-lg px-3 py-1.5 text-xs transition disabled:opacity-50 cursor-pointer'

export default function AdminManagement() {
  const [admins, setAdmins] = useState([])
  const [tab, setTab] = useState('active')
  const [initializedTab, setInitializedTab] = useState(false)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)

  const load = async (autoPickTab = false) => {
    try {
      const { data } = await api.get('/admins')
      setAdmins(data)
      if (autoPickTab && !initializedTab) {
        const hasPending = data.some((a) => a.status === 'pending')
        setTab(hasPending ? 'pending' : 'active')
        setInitializedTab(true)
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load admins')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load(true)
  }, [])

  useEffect(() => {
    setPage(1)
  }, [tab, search])

  const act = async (admin, action, confirmText) => {
    if (confirmText && !window.confirm(confirmText)) return
    setBusyId(admin.id)
    try {
      await api.patch(`/admins/${admin.id}/${action}`)
      await load(false)
    } catch (err) {
      alert(err.response?.data?.message || 'Action failed')
    } finally {
      setBusyId(null)
    }
  }

  const count = (key) => admins.filter((a) => a.status === key).length
  const q = search.trim().toLowerCase()
  const shown = admins.filter(
    (a) =>
      a.status === tab &&
      (!q ||
        a.full_name.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        (a.contact_number || '').toLowerCase().includes(q))
  )

  const totalPages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const paginated = shown.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  const summaryCards = [
    {
      key: 'active',
      label: 'Active Admins',
      value: count('active'),
      hint: 'Can manage system',
      icon: UserCheck,
      accent: 'text-green-400',
    },
    {
      key: 'pending',
      label: 'Pending Requests',
      value: count('pending'),
      hint: 'Awaiting approval',
      icon: Clock,
      accent: 'text-yellow-400',
    },
    {
      key: 'inactive',
      label: 'Inactive',
      value: count('inactive'),
      hint: 'Suspended access',
      icon: UserX,
      accent: 'text-gray-300',
    },
    {
      key: 'all',
      label: 'Total Accounts',
      value: admins.length,
      hint: 'All admin records',
      icon: Users,
      accent: 'text-sky-400',
    },
  ]

  return (
    <div className="space-y-5">
      {/* Header + Segmented Status Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-green-950">Admin Management</h1>
          <p className="text-green-950/75 text-sm">
            Approve registration requests and manage staff admin access
          </p>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto bg-white/90 border border-green-300 rounded-2xl p-1.5 shadow-2xs [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {TABS.map((t) => {
            const c = count(t.key)
            const active = tab === t.key
            const hasPendingAlert = t.key === 'pending' && c > 0
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`shrink-0 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-green-900 text-white shadow-sm'
                    : 'text-green-950/75 hover:text-green-950 hover:bg-green-900/10'
                }`}
              >
                {hasPendingAlert && (
                  <span className="h-2 w-2 rounded-full bg-yellow-400 animate-pulse" />
                )}
                <span>{t.label}</span>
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

      {/* Compact Overview Strip */}
      {!loading && !error && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {summaryCards.map((card) => {
            const Icon = card.icon
            const clickable = card.key !== 'all'
            const isSelected = tab === card.key
            return (
              <button
                key={card.key}
                type="button"
                disabled={!clickable}
                onClick={() => clickable && setTab(card.key)}
                className={`text-left bg-green-900 text-white border rounded-2xl p-4 flex items-center justify-between shadow-md transition ${
                  clickable ? 'cursor-pointer hover:bg-green-800/95' : 'cursor-default'
                } ${
                  isSelected
                    ? 'border-green-400 ring-1 ring-green-400/50'
                    : 'border-green-800'
                }`}
              >
                <div>
                  <p className="text-xs font-semibold text-green-300">{card.label}</p>
                  <p className="text-2xl font-bold text-white mt-0.5">{card.value}</p>
                  <p className="text-[11px] text-green-200/75 mt-0.5">{card.hint}</p>
                </div>
                <div className="h-10 w-10 rounded-xl bg-green-950 border border-green-800 flex items-center justify-center shrink-0">
                  <Icon size={18} className={card.accent} />
                </div>
              </button>
            )
          })}
        </div>
      )}

      {/* Olive Frosted Search Bar */}
      <div
        style={{ backgroundColor: 'rgba(184, 196, 154, 0.35)' }}
        className="backdrop-blur-md border border-green-950/15 rounded-2xl p-3.5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="relative flex-1 max-w-md">
          <Search
            size={15}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-green-300 pointer-events-none"
          />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search admin name, email or contact..."
            className="h-10 w-full rounded-xl pl-9 pr-9 text-sm bg-green-950 text-white placeholder-green-300/60 border border-green-900/20 hover:border-green-700 focus:outline-none focus:border-green-500 transition"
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

        <div className="flex items-center gap-3 text-xs sm:text-sm text-green-950/85">
          <span>
            Showing <strong className="text-green-950">{shown.length}</strong>{' '}
            <span className="capitalize">{tab}</span> admin(s)
          </span>
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="inline-flex items-center gap-1 text-green-950 hover:opacity-75 font-bold underline underline-offset-2 cursor-pointer"
            >
              <RotateCcw size={12} />
              Clear
            </button>
          )}
        </div>
      </div>

      {error && (
        <p className="bg-red-100 text-red-700 border border-red-300 p-3 rounded-xl text-sm">
          {error}
        </p>
      )}
      {loading && <p className="text-green-950 font-medium text-sm">Loading...</p>}

      {/* Structured Empty State Card */}
      {!loading && !error && shown.length === 0 && (
        <div className="bg-green-900 text-white border border-green-800 rounded-2xl p-10 text-center space-y-2.5 shadow-lg">
          <div className="h-12 w-12 rounded-2xl bg-green-950 border border-green-800 text-green-400 flex items-center justify-center mx-auto">
            <ShieldCheck size={22} />
          </div>
          <p className="text-base font-bold text-white capitalize">
            No {tab} admin accounts{q ? ' matching your search' : ''}
          </p>
          <p className="text-xs text-green-300 max-w-md mx-auto">
            {tab === 'pending'
              ? 'New admin sign-up requests will appear here for your approval.'
              : `There are currently no admin accounts marked as ${tab}.`}
          </p>
          {q ? (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-green-500 px-4 py-2 text-xs font-semibold text-green-950 hover:bg-green-400 transition cursor-pointer"
            >
              <RotateCcw size={13} />
              Clear search
            </button>
          ) : (
            tab !== 'active' &&
            count('active') > 0 && (
              <button
                type="button"
                onClick={() => setTab('active')}
                className="mt-2 inline-flex items-center gap-1.5 rounded-xl border border-green-500 text-green-100 hover:bg-green-800 px-4 py-2 text-xs font-semibold transition cursor-pointer"
              >
                View active admins ({count('active')})
              </button>
            )
          )}
        </div>
      )}

      {/* Admin Table */}
      {!loading && shown.length > 0 && (
        <div className="bg-green-900 text-white border border-green-800 rounded-2xl overflow-hidden shadow-lg">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-green-950 text-green-300 text-xs uppercase tracking-wider border-b border-green-800">
                <tr>
                  <th className="px-4 py-3.5">Admin</th>
                  <th className="px-4 py-3.5">Contact</th>
                  <th className="px-4 py-3.5">Joined / Requested</th>
                  <th className="px-4 py-3.5 text-center">Status</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-green-800/80">
                {paginated.map((a) => (
                  <tr key={a.id} className="align-middle hover:bg-green-800/40 transition-colors">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="h-9 w-9 shrink-0 rounded-xl bg-green-950 border border-green-700 text-green-300 font-bold text-sm flex items-center justify-center">
                          {a.full_name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-white">{a.full_name}</span>
                            {a.is_default_admin ? (
                              <span className="inline-flex items-center gap-1 text-[11px] px-2.5 py-0.5 rounded-full bg-green-300 text-green-950 font-bold">
                                <ShieldCheck size={11} />
                                Default
                              </span>
                            ) : null}
                          </div>
                          <p className="text-xs text-green-300/80 truncate">{a.email}</p>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-3.5 text-green-100">{a.contact_number || '—'}</td>

                    <td className="px-4 py-3.5 text-green-200/85 text-xs">
                      {new Date(a.created_at).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </td>

                    <td className="px-4 py-3.5 text-center">
                      <span
                        className={`inline-block text-xs px-3 py-1 rounded-full font-semibold capitalize ${BADGE[a.status]}`}
                      >
                        {a.status}
                      </span>
                    </td>

                    <td className="px-4 py-3.5 text-right">
                      {!a.is_default_admin ? (
                        <div className="inline-flex gap-1.5">
                          {(a.status === 'pending' || a.status === 'rejected') && (
                            <button
                              disabled={busyId === a.id}
                              onClick={() => act(a, 'approve')}
                              className={solid}
                            >
                              <Check size={13} strokeWidth={2.5} />
                              Approve
                            </button>
                          )}
                          {a.status === 'pending' && (
                            <button
                              disabled={busyId === a.id}
                              onClick={() => act(a, 'reject', `Reject ${a.full_name}'s request?`)}
                              className={danger}
                            >
                              <Ban size={13} />
                              Reject
                            </button>
                          )}
                          {a.status === 'active' && (
                            <button
                              disabled={busyId === a.id}
                              onClick={() => act(a, 'deactivate', `Deactivate ${a.full_name}?`)}
                              className={danger}
                            >
                              <UserX size={13} />
                              Deactivate
                            </button>
                          )}
                          {a.status === 'inactive' && (
                            <button
                              disabled={busyId === a.id}
                              onClick={() => act(a, 'activate')}
                              className={solid}
                            >
                              <UserCheck size={13} />
                              Reactivate
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-green-300/75 bg-green-950/60 border border-green-800/80 px-2.5 py-1 rounded-lg">
                          <ShieldCheck size={12} className="text-green-400" />
                          Protected
                        </span>
                      )}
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
                {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, shown.length)}
              </span>{' '}
              of <span className="font-semibold text-white">{shown.length}</span> admin(s)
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
    </div>
  )
}