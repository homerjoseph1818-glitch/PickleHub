import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react'
import api from '../../services/api'

const PAGE_SIZE = 10

const TABS = [
  { key: 'pending', label: 'Pending' },
  { key: 'active', label: 'Active' },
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
  'bg-green-500 hover:bg-green-400 text-green-950 font-semibold rounded-lg px-3.5 py-1.5 text-xs sm:text-sm transition disabled:opacity-50 cursor-pointer'
const danger =
  'border border-red-400/70 text-red-300 hover:bg-red-500/20 rounded-lg px-3.5 py-1.5 text-xs sm:text-sm transition disabled:opacity-50 cursor-pointer'

export default function AdminManagement() {
  const [admins, setAdmins] = useState([])
  const [tab, setTab] = useState('pending')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)

  const load = async () => {
    try {
      const { data } = await api.get('/admins')
      setAdmins(data)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load admins')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  useEffect(() => {
    setPage(1)
  }, [tab, search])

  const act = async (admin, action, confirmText) => {
    if (confirmText && !window.confirm(confirmText)) return
    setBusyId(admin.id)
    try {
      await api.patch(`/admins/${admin.id}/${action}`)
      await load()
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

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold text-green-950">Admin Management</h1>
        <p className="text-gray-600 text-sm">Approve requests and manage admin accounts</p>
      </div>

      {/* tabs & search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div className="flex flex-wrap gap-2">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`rounded-full px-4 py-1.5 text-sm font-medium transition cursor-pointer ${
                tab === t.key
                  ? 'bg-green-900 text-white'
                  : 'bg-white/70 text-green-950 hover:bg-white'
              }`}
            >
              {t.label} ({count(t.key)})
            </button>
          ))}
        </div>

        <div className="relative sm:w-72">
          <Search
            size={15}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-green-300 pointer-events-none"
          />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search admin name or email..."
            className="w-full rounded-xl pl-9 pr-8 py-2 text-sm bg-green-950 text-white placeholder-green-300/60 border border-green-800/80 focus:outline-none focus:border-green-400 transition"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-green-300 hover:text-white"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {error && (
        <p className="bg-red-100 text-red-700 border border-red-300 p-3 rounded-lg mb-4">
          {error}
        </p>
      )}
      {loading && <p className="text-gray-600">Loading...</p>}
      {!loading && !error && shown.length === 0 && (
        <p className="text-green-800">No {tab} admins{q ? ' matching your search' : ''}.</p>
      )}

      {!loading && shown.length > 0 && (
        <div className="bg-green-900 text-white border border-green-800 rounded-2xl overflow-hidden shadow-lg">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-left text-sm">
              <thead className="bg-green-950 text-green-300 border-b border-green-800">
                <tr>
                  <th className="px-4 py-3 font-semibold">Admin</th>
                  <th className="px-4 py-3 font-semibold">Email</th>
                  <th className="px-4 py-3 font-semibold">Contact</th>
                  <th className="px-4 py-3 font-semibold">Requested</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-green-800">
                {paginated.map((a) => (
                  <tr key={a.id} className="hover:bg-green-800/40 transition-colors">
                    <td className="px-4 py-3 font-medium">
                      <div className="flex items-center gap-2.5">
                        <div className="h-8 w-8 shrink-0 rounded-lg bg-green-500 text-green-950 font-bold text-xs flex items-center justify-center">
                          {a.full_name.charAt(0).toUpperCase()}
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span>{a.full_name}</span>
                          {a.is_default_admin ? (
                            <span className="text-[11px] px-2 py-0.5 rounded-full bg-green-300 text-green-950 font-semibold">
                              Default
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-green-100">{a.email}</td>
                    <td className="px-4 py-3 text-green-100">{a.contact_number || '—'}</td>
                    <td className="px-4 py-3 text-green-200 text-xs">
                      {new Date(a.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs px-2.5 py-0.5 rounded-full font-semibold capitalize ${BADGE[a.status]}`}
                      >
                        {a.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {!a.is_default_admin ? (
                        <div className="inline-flex gap-2">
                          {(a.status === 'pending' || a.status === 'rejected') && (
                            <button
                              disabled={busyId === a.id}
                              onClick={() => act(a, 'approve')}
                              className={solid}
                            >
                              Approve
                            </button>
                          )}
                          {a.status === 'pending' && (
                            <button
                              disabled={busyId === a.id}
                              onClick={() => act(a, 'reject', `Reject ${a.full_name}'s request?`)}
                              className={danger}
                            >
                              Reject
                            </button>
                          )}
                          {a.status === 'active' && (
                            <button
                              disabled={busyId === a.id}
                              onClick={() => act(a, 'deactivate', `Deactivate ${a.full_name}?`)}
                              className={danger}
                            >
                              Deactivate
                            </button>
                          )}
                          {a.status === 'inactive' && (
                            <button
                              disabled={busyId === a.id}
                              onClick={() => act(a, 'activate')}
                              className={solid}
                            >
                              Reactivate
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-green-300/70">Protected</span>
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