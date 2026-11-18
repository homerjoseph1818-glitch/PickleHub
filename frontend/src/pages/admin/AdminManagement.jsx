import { useEffect, useState } from 'react'
import api from '../../services/api'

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
  'bg-green-500 hover:bg-green-400 text-green-950 font-semibold rounded-lg px-4 py-2 transition disabled:opacity-50'
const danger =
  'border border-red-400/70 text-red-300 hover:bg-red-500/20 rounded-lg px-4 py-2 transition disabled:opacity-50'

export default function AdminManagement() {
  const [admins, setAdmins] = useState([])
  const [tab, setTab] = useState('pending')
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
  const shown = admins.filter((a) => a.status === tab)

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold text-green-950">Admin Management</h1>
        <p className="text-gray-600 text-sm">Approve requests and manage admin accounts</p>
      </div>

      {/* tabs */}
      <div className="flex flex-wrap gap-2 mb-6">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
              tab === t.key
                ? 'bg-green-900 text-white'
                : 'bg-white/70 text-green-950 hover:bg-white'
            }`}
          >
            {t.label} ({count(t.key)})
          </button>
        ))}
      </div>

      {error && (
        <p className="bg-red-100 text-red-700 border border-red-300 p-3 rounded-lg mb-4">
          {error}
        </p>
      )}
      {loading && <p className="text-gray-600">Loading...</p>}
      {!loading && !error && shown.length === 0 && (
        <p className="text-green-800">No {tab} admins.</p>
      )}

      <div className="space-y-3">
        {shown.map((a) => (
          <div
            key={a.id}
            className="bg-green-900 text-white border border-green-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center gap-3"
          >
            <div className="h-11 w-11 shrink-0 rounded-full bg-green-500 text-green-950 font-bold flex items-center justify-center">
              {a.full_name.charAt(0).toUpperCase()}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="font-semibold">{a.full_name}</p>
                {a.is_default_admin ? (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-green-300 text-green-950 font-semibold">
                    Default
                  </span>
                ) : null}
                <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${BADGE[a.status]}`}>
                  {a.status}
                </span>
              </div>
              <p className="text-sm text-green-200 truncate">{a.email}</p>
              <p className="text-xs text-green-300">
                {a.contact_number || 'No contact number'} · Requested{' '}
                {new Date(a.created_at).toLocaleDateString()}
              </p>
            </div>

            {!a.is_default_admin && (
              <div className="flex gap-2">
                {(a.status === 'pending' || a.status === 'rejected') && (
                  <button disabled={busyId === a.id} onClick={() => act(a, 'approve')} className={solid}>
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
                  <button disabled={busyId === a.id} onClick={() => act(a, 'activate')} className={solid}>
                    Reactivate
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}