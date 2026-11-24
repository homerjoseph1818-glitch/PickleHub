import { useEffect, useState } from 'react'
import {
  Download,
  X,
  Search,
  Activity,
  Clock,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Eye,
} from 'lucide-react'
import api from '../../services/api'
import { useAuth } from '../../context/AuthContext'

const PAGE_SIZE = 20

const MODULES = [
  'Authentication',
  'Court Management',
  'Booking Management',
  'Customer Management',
  'Schedule Management',
  'Pricing and Promo Management',
  'Admin Management',
  'System Settings',
]
const TYPES = [
  'login',
  'logout',
  'create',
  'update',
  'delete',
  'approve',
  'reject',
  'cancel',
  'archive',
]

const ROLE_LABEL = { super_admin: 'Default Admin', admin: 'Admin', customer: 'Customer' }
const ROLE_BADGE = {
  super_admin: 'bg-green-300 text-green-950 whitespace-nowrap',
  admin: 'bg-green-500 text-green-950 whitespace-nowrap',
  customer: 'bg-sky-300 text-green-950 whitespace-nowrap',
}

const GREEN = 'bg-green-500/20 text-green-200 border-green-400/40'
const RED = 'bg-red-500/20 text-red-200 border-red-400/40'
const TYPE_BADGE = {
  create: GREEN,
  approve: GREEN,
  update: 'bg-yellow-400/15 text-yellow-100 border-yellow-300/30',
  delete: RED,
  reject: RED,
  cancel: RED,
  archive: RED,
  login: 'bg-sky-400/20 text-sky-100 border-sky-300/40',
  logout: 'bg-sky-400/20 text-sky-100 border-sky-300/40',
  failed_login: RED,
  failed: RED,
}

const getActionBadgeClass = (actionType, actionText = '') => {
  const lower = actionText.toLowerCase()
  if (lower.includes('fail') || lower.includes('wrong') || lower.includes('error')) {
    return RED
  }
  return TYPE_BADGE[actionType] || 'bg-green-800/60 text-green-200 border-green-700'
}

const FIELD_LABEL = {
  name: 'Name',
  category: 'Category',
  description: 'Description',
  amenities: 'Amenities',
  hourly_rate: 'Hourly rate',
  status: 'Status',
  photo: 'Photo',
  price: 'Price',
  pricing_type: 'Charged',
  stock: 'Stock',
  is_active: 'Active',
  code: 'Promo code',
  discount_type: 'Discount type',
  discount_value: 'Discount value',
  start_date: 'Start date',
  end_date: 'End date',
  cash_enabled: 'Cash payments',
  max_hours_per_booking: 'Max hours per booking',
  max_hours_per_day: 'Max hours per customer per day',
  reschedule_enabled: 'Customer rescheduling policy',
  reschedule_deadline_hours: 'Reschedule deadline (hours before play)',
  reschedule_after_approval_hours: 'Post-approval reschedule window (hours)',
  max_reschedules_per_booking: 'Max reschedules per booking',
  payment_status: 'Payment status',
  full_name: 'Full name',
  contact_number: 'Contact number',
  reference_no: 'Reference',
  total: 'Total',
  payment_method: 'Payment method',
}

const isTruthySetting = (v) => v === true || v === 1 || v === '1' || String(v).toLowerCase() === 'true'

const formatValue = (key, v) => {
  if (v === null || v === undefined || v === '') return '—'
  if (key === 'hourly_rate') return `₱${Number(v).toFixed(2)}/hour`
  if (key === 'price' || key === 'total') return `₱${Number(v).toFixed(2)}`
  if (key === 'is_active') return Number(v) ? 'Active' : 'Inactive'
  if (key === 'cash_enabled') return isTruthySetting(v) ? 'On' : 'Off'
  if (key === 'reschedule_enabled') {
    return isTruthySetting(v)
      ? 'Allowed (customers can request)'
      : 'Not allowed (prohibited by policy)'
  }
  if (key === 'reschedule_deadline_hours') return `${Number(v)} hr(s) before play`
  if (key === 'reschedule_after_approval_hours')
    return Number(v) === 0 ? 'No limit' : `${Number(v)} hr(s) after approval`
  if (key === 'max_reschedules_per_booking') return `${Number(v)} per booking`
  if (key === 'pricing_type') return v === 'per_hour' ? 'Per hour' : 'Per booking'
  if (key === 'max_hours_per_day' && Number(v) === 0) return 'No limit'
  return String(v)
}

const hasRecordedChanges = (r) => {
  const prevObj = r && typeof r.previous_value === 'object' && r.previous_value ? r.previous_value : null
  const nextObj = r && typeof r.new_value === 'object' && r.new_value ? r.new_value : null
  return Object.keys(prevObj || {}).length > 0 || Object.keys(nextObj || {}).length > 0
}

const dayStr = (offset) => {
  const d = new Date()
  d.setDate(d.getDate() - offset)
  return d.toLocaleDateString('en-CA')
}

const fmtDateTime = (s) =>
  new Date(s).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })

const activityId = (id) => `ACT-${String(id).padStart(6, '0')}`

const card =
  'bg-green-900 bg-gradient-to-b from-green-950/40 via-green-950/70 to-black/40 text-white border border-green-800/70 shadow-[inset_0_1px_0_0_rgba(134,239,172,0.14),0_4px_12px_rgba(2,24,11,0.35)] rounded-2xl'

const selectClass =
  'appearance-none h-[42px] rounded-xl pl-3.5 pr-9 text-sm bg-green-950 hover:bg-green-900 text-white border border-green-800/80 focus:outline-none focus:border-green-400 cursor-pointer transition'

function Row({ label, children }) {
  return (
    <div className="flex justify-between gap-4 text-sm">
      <span className="text-green-300 shrink-0">{label}</span>
      <span className="text-right min-w-0 break-words">{children}</span>
    </div>
  )
}

export default function ActivityLogs() {
  const { user } = useAuth()
  const isSuper = !!user.is_default_admin

  const [summary, setSummary] = useState(null)
  const [rows, setRows] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [role, setRole] = useState('')
  const [type, setType] = useState('')
  const [moduleFilter, setModuleFilter] = useState('')
  const [preset, setPreset] = useState('all')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')

  const [selected, setSelected] = useState(null)
  const [exporting, setExporting] = useState(false)

  let from = ''
  let to = ''
  if (preset === 'today') {
    from = to = dayStr(0)
  } else if (preset === '7') {
    from = dayStr(6)
    to = dayStr(0)
  } else if (preset === '30') {
    from = dayStr(29)
    to = dayStr(0)
  } else if (preset === 'custom') {
    from = customFrom
    to = customTo
  }

  const filters = { search: debounced, role, action_type: type, module: moduleFilter, from, to }

  useEffect(() => {
    api
      .get('/logs/summary')
      .then(({ data }) => setSummary(data))
      .catch(() => {})
  }, [])

  useEffect(() => {
    const t = setTimeout(() => {
      setDebounced(search.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(t)
  }, [search])

  useEffect(() => {
    setLoading(true)
    api
      .get('/logs', { params: { ...filters, page, limit: PAGE_SIZE } })
      .then(({ data }) => {
        setRows(data.rows)
        setTotal(data.total)
        setError('')
      })
      .catch((err) => setError(err.response?.data?.message || 'Failed to load logs'))
      .finally(() => setLoading(false))
  }, [page, debounced, role, type, moduleFilter, from, to])

  const pick = (setter) => (e) => {
    setter(e.target.value)
    setPage(1)
  }

  const hasFilters = search || role || type || moduleFilter || preset !== 'all'
  const clearFilters = () => {
    setSearch('')
    setDebounced('')
    setRole('')
    setType('')
    setModuleFilter('')
    setPreset('all')
    setCustomFrom('')
    setCustomTo('')
    setPage(1)
  }

  const exportCsv = async () => {
    setExporting(true)
    try {
      const res = await api.get('/logs/export', { params: filters, responseType: 'blob' })
      const url = URL.createObjectURL(res.data)
      const a = document.createElement('a')
      a.href = url
      a.download = `activity-logs-${new Date().toLocaleDateString('en-CA')}.csv`
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      alert('Failed to export logs')
    } finally {
      setExporting(false)
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const rangeStart = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1
  const rangeEnd = Math.min(page * PAGE_SIZE, total)

  const roleOptions = isSuper
    ? [
        ['', 'All users'],
        ['super_admin', 'Super Admin'],
        ['admin', 'Admin'],
        ['customer', 'Customer'],
      ]
    : [
        ['', 'All '],
        ['admin', 'Admin (me)'],
        ['customer', 'Customer bookings'],
      ]

  const cards = [
    {
      icon: Activity,
      label: 'Total activities',
      value: summary?.total,
      hint: isSuper ? 'All recorded activity' : 'Yours and customer bookings',
    },
    {
      icon: Clock,
      label: "Today's activities",
      value: summary?.today,
      hint: 'Since midnight',
    },
    {
      icon: ShieldCheck,
      label: 'Active admins',
      value: summary?.active_admins,
      hint: 'With activity in the last 7 days',
    },
  ]

  const prev = selected && typeof selected.previous_value === 'object' ? selected.previous_value : null
  const next = selected && typeof selected.new_value === 'object' ? selected.new_value : null
  const changeKeys = Array.from(new Set([...Object.keys(prev || {}), ...Object.keys(next || {})]))

  return (
    <div>
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-green-950">Activity Logs</h1>
          <p className="text-gray-900 text-sm">
            {isSuper
              ? 'A read-only audit trail of everything that happens in the system'
              : 'A read-only record of your activity and customer bookings'}
          </p>
        </div>
        <button
          onClick={exportCsv}
          disabled={exporting}
          className="inline-flex items-center gap-2 rounded-lg bg-green-500 hover:bg-green-400 text-green-950 font-semibold px-4 py-2.5 disabled:opacity-50 transition cursor-pointer"
        >
          <Download size={18} />
          {exporting ? 'Exporting...' : 'Export CSV'}
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        {cards.map(({ icon: Icon, label, value, hint }) => (
          <div key={label} className={`${card} p-4`}>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-green-300">{label}</p>
              <span className="h-8 w-8 rounded-lg flex items-center justify-center bg-green-950/80 text-green-300 border border-green-800/80">
                <Icon size={16} />
              </span>
            </div>
            <p className="text-3xl font-bold text-green-300 mt-1">{value ?? '—'}</p>
            <div className="mt-1.5">
              <span className="inline-block text-xs px-2.5 py-0.5 rounded-full bg-green-950/70 text-green-200 border border-green-800/60">
                {hint}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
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
              placeholder="Search user, description, module or activity ID"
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

          <div className="relative inline-flex items-center">
            <select value={role} onChange={pick(setRole)} className={selectClass}>
              {roleOptions.map(([v, l]) => (
                <option key={v} value={v} className="bg-green-950 text-white">
                  {l}
                </option>
              ))}
            </select>
            <ChevronDown size={15} className="absolute right-3 text-green-300 pointer-events-none" />
          </div>

          <div className="relative inline-flex items-center">
            <select value={type} onChange={pick(setType)} className={`${selectClass} capitalize`}>
              <option value="" className="bg-green-950 text-white">
                All actions
              </option>
              {TYPES.map((t) => (
                <option key={t} value={t} className="bg-green-950 text-white">
                  {t}
                </option>
              ))}
            </select>
            <ChevronDown size={15} className="absolute right-3 text-green-300 pointer-events-none" />
          </div>

          <div className="relative inline-flex items-center">
            <select value={moduleFilter} onChange={pick(setModuleFilter)} className={selectClass}>
              <option value="" className="bg-green-950 text-white">
                All modules
              </option>
              {MODULES.map((m) => (
                <option key={m} value={m} className="bg-green-950 text-white">
                  {m}
                </option>
              ))}
            </select>
            <ChevronDown size={15} className="absolute right-3 text-green-300 pointer-events-none" />
          </div>

          <div className="relative inline-flex items-center">
            <select value={preset} onChange={pick(setPreset)} className={selectClass}>
              <option value="all" className="bg-green-950 text-white">
                Any date
              </option>
              <option value="today" className="bg-green-950 text-white">
                Today
              </option>
              <option value="7" className="bg-green-950 text-white">
                Last 7 days
              </option>
              <option value="30" className="bg-green-950 text-white">
                Last 30 days
              </option>
              <option value="custom" className="bg-green-950 text-white">
                Custom range
              </option>
            </select>
            <ChevronDown size={15} className="absolute right-3 text-green-300 pointer-events-none" />
          </div>

          {preset === 'custom' && (
            <>
              <label className="text-xs text-green-950 font-medium">
                From
                <input
                  type="date"
                  value={customFrom}
                  onChange={pick(setCustomFrom)}
                  className="h-[42px] rounded-xl px-3 text-sm bg-green-950 text-white border border-green-800/80 focus:outline-none focus:border-green-400 block w-full mt-1 [color-scheme:dark]"
                />
              </label>
              <label className="text-xs text-green-950 font-medium">
                To
                <input
                  type="date"
                  min={customFrom}
                  value={customTo}
                  onChange={pick(setCustomTo)}
                  className="h-[42px] rounded-xl px-3 text-sm bg-green-950 text-white border border-green-800/80 focus:outline-none focus:border-green-400 block w-full mt-1 [color-scheme:dark]"
                />
              </label>
            </>
          )}
        </div>

        <div className="flex items-center gap-3 text-sm text-gray-700">
          <span>
            {total} entr{total === 1 ? 'y' : 'ies'}
          </span>
          {hasFilters && (
            <button
              onClick={clearFilters}
              className="text-green-900 font-semibold hover:underline cursor-pointer"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {error && (
        <p className="bg-red-100 text-red-700 border border-red-300 p-3 rounded-lg mb-4">{error}</p>
      )}
      {loading && rows.length === 0 && <p className="text-gray-900">Loading...</p>}
      {!loading && !error && rows.length === 0 && (
        <p className="text-green-800">
          {hasFilters ? 'No activity matches your filters.' : 'No activity recorded yet.'}
        </p>
      )}

      {/* Logs Table + Integrated Bottom Pagination */}
      {rows.length > 0 && (
        <div className={`${card} overflow-hidden shadow-lg`}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead className="bg-green-950 text-green-300">
                <tr>
                  <th className="px-4 py-3">Activity ID</th>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Module</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3">Date and time</th>
                  <th className="px-4 py-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className={loading ? 'opacity-60 transition' : 'transition'}>
                {rows.map((r) => (
                  <tr
                    key={r.id}
                    className="border-t border-green-800/80 align-top hover:bg-green-900/40 transition-colors"
                  >
                    <td className="px-4 py-3 font-mono text-xs whitespace-nowrap">
                      {activityId(r.id)}
                    </td>
                    <td className="px-4 py-3 font-medium">{r.user_name}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {r.user_role ? (
                        <span
                          className={`inline-block text-xs px-2.5 py-0.5 rounded-full font-semibold ${
                            ROLE_BADGE[r.user_role] || 'bg-gray-400 text-green-950'
                          }`}
                        >
                          {ROLE_LABEL[r.user_role] || r.user_role}
                        </span>
                      ) : (
                        <span className="text-green-300">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-block text-xs font-semibold px-2.5 py-1 rounded-full border ${getActionBadgeClass(
                          r.action_type,
                          r.action
                        )}`}
                      >
                        {r.action}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-green-100">{r.module}</td>
                    <td className="px-4 py-3 text-green-100 max-w-xs break-words">
                      <p>{r.description || '—'}</p>
                      {hasRecordedChanges(r) && (
                        <span className="inline-block mt-1 text-[11px] font-medium text-green-300/90">
                          Includes before/after values
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-green-100 whitespace-nowrap">
                      {fmtDateTime(r.created_at)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        onClick={() => setSelected(r)}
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

          {/* Integrated Footer Pagination */}
          {total > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-green-950/70 border-t border-green-800 text-sm">
              <span className="text-green-200">
                Showing <span className="font-semibold text-white">{rangeStart}</span>–
                <span className="font-semibold text-white">{rangeEnd}</span> of{' '}
                <span className="font-semibold text-white">{total}</span> entries
              </span>

              <div className="flex items-center gap-2">
                <button
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((p) => p - 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-green-800 bg-green-950 hover:bg-green-900 px-3.5 py-1.5 text-green-100 disabled:opacity-40 disabled:pointer-events-none transition cursor-pointer"
                >
                  <ChevronLeft size={16} />
                  Previous
                </button>
                <span className="px-2 text-green-200">
                  Page <span className="font-semibold text-white">{page}</span> of {totalPages}
                </span>
                <button
                  disabled={page >= totalPages || loading}
                  onClick={() => setPage((p) => p + 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-green-800 bg-green-950 hover:bg-green-900 px-3.5 py-1.5 text-green-100 disabled:opacity-40 disabled:pointer-events-none transition cursor-pointer"
                >
                  Next
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Details Modal */}
      {selected && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-green-950 border border-green-800 text-white rounded-2xl w-full max-w-lg max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-lg font-bold text-green-400">{activityId(selected.id)}</p>
                <p className="text-xs text-green-300">{fmtDateTime(selected.created_at)}</p>
              </div>
              <span
                className={`text-xs px-3 py-1 rounded-full border font-semibold capitalize ${getActionBadgeClass(
                  selected.action_type,
                  selected.action
                )}`}
              >
                {selected.action_type || selected.action}
              </span>
            </div>

            <section className="space-y-1.5">
              <Row label="Action">{selected.action}</Row>
              <Row label="Module">{selected.module}</Row>
              <Row label="Performed by">{selected.user_name}</Row>
              <Row label="Role">{selected.user_role ? ROLE_LABEL[selected.user_role] : '—'}</Row>
              <Row label="IP address">{selected.ip_address || 'Not available'}</Row>
            </section>

            <section className="border-t border-green-800 pt-4">
              <h3 className="font-semibold text-green-300 mb-1">Description</h3>
              <p className="text-sm break-words">{selected.description || '—'}</p>
            </section>

            {changeKeys.length > 0 && (
              <section className="border-t border-green-800 pt-4">
                <h3 className="font-semibold text-green-300 mb-2">Changes</h3>
                <div className="overflow-x-auto rounded-lg border border-green-800">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-green-900 text-green-300">
                      <tr>
                        <th className="px-3 py-2">Field</th>
                        <th className="px-3 py-2">Previous value</th>
                        <th className="px-3 py-2">New value</th>
                      </tr>
                    </thead>
                    <tbody>
                      {changeKeys.map((k) => (
                        <tr key={k} className="border-t border-green-800">
                          <td className="px-3 py-2 text-green-200">{FIELD_LABEL[k] || k}</td>
                          <td className="px-3 py-2 text-red-200">{formatValue(k, prev?.[k])}</td>
                          <td className="px-3 py-2 text-green-200">{formatValue(k, next?.[k])}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            <button
              onClick={() => setSelected(null)}
              className="w-full border border-green-700 text-green-100 hover:bg-green-900 rounded-lg py-2.5 transition cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  )
}