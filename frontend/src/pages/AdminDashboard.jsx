import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  CalendarDays,
  Clock,
  Wallet,
  Users,
  ChevronRight,
  ArrowUpRight,
} from 'lucide-react'
import api from '../services/api'
import { useAuth } from '../context/AuthContext'

const money = (n) =>
  `₱${Number(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const moneyShort = (n) => `₱${Number(n).toLocaleString(undefined, { maximumFractionDigits: 0 })}`

const fmt12 = (t) => {
  const h = Number(t.slice(0, 2))
  return `${h % 12 || 12}:${t.slice(3, 5)} ${h >= 12 ? 'PM' : 'AM'}`
}
const fmtDay = (s) =>
  new Date(`${s}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

const STATUS_BADGE = {
  pending: 'bg-yellow-400 text-green-950',
  approved: 'bg-green-500 text-green-950',
  completed: 'bg-green-300 text-green-950',
  rejected: 'bg-red-500 text-white',
  cancelled: 'bg-gray-400 text-green-950',
}
const PAY_LABEL = { unpaid: 'Unpaid', pending: 'To verify', verified: 'Paid', rejected: 'Rejected' }

// Exact original bg-green-900 color, compact padding, with subtle border & shadow
const card =
  'bg-green-900 bg-gradient-to-b from-green-950/40 via-green-950/70 to-black/40 text-white border border-green-800/70 shadow-[inset_0_1px_0_0_rgba(134,239,172,0.14),0_4px_12px_rgba(2,24,11,0.35)] rounded-2xl p-4'
function StatCard({ icon: Icon, label, value, hint, to, alert }) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-green-300">{label}</p>
        <span
          className={`h-8 w-8 rounded-lg flex items-center justify-center border ${
            alert
              ? 'bg-yellow-400 text-green-950 border-yellow-300'
              : 'bg-green-800/90 text-green-300 border-green-700/70'
          }`}
        >
          <Icon size={15} />
        </span>
      </div>

      <p className="text-2xl sm:text-[26px] font-bold mt-1.5 text-green-300 leading-tight break-words">
        {value}
      </p>

      <div className="mt-2">
        <span
          className={`inline-block text-[11px] px-2 py-0.5 rounded-full ${
            alert
              ? 'bg-yellow-400/20 text-yellow-200 border border-yellow-400/30'
              : 'bg-green-800/80 text-green-200 border border-green-700/50'
          }`}
        >
          {hint}
        </span>
      </div>
    </>
  )

  const cls = `${card} block transition-all duration-150 ${
    alert ? 'border-yellow-400/60' : ''
  }`

  return to ? (
    <Link to={to} className={`${cls} hover:border-green-400 hover:-translate-y-0.5`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  )
}

function BookingRow({ b, showDate }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5 border-t border-green-800 first:border-t-0 hover:bg-green-800/40 -mx-2 px-2 rounded-lg transition-colors">
      <div className="min-w-0">
        <p className="text-sm font-medium truncate">{b.customer_name}</p>
        <p className="text-xs text-green-300 truncate">
          {b.court_name} · {showDate ? `${fmtDay(b.booking_date)}, ` : ''}
          {fmt12(b.start_time)} - {fmt12(b.end_time)}
        </p>
      </div>
      <div className="text-right shrink-0">
        <span
          className={`text-[11px] px-2 py-0.5 rounded-full font-semibold capitalize ${STATUS_BADGE[b.status]}`}
        >
          {b.status}
        </span>
        <p className="text-xs text-green-200 mt-1">
          {money(b.total_amount)} · {b.payment_method === 'gcash' ? 'GCash' : 'Cash'}{' '}
          {b.payment_status === 'pending' ? `(${PAY_LABEL.pending.toLowerCase()})` : ''}
        </p>
      </div>
    </div>
  )
}

function ListCard({ title, link, linkLabel = 'View all', empty, children, isEmpty }) {
  return (
    <section className={card}>
      <div className="flex items-center justify-between gap-3 mb-2">
        <h2 className="text-sm font-bold text-green-300">{title}</h2>
        {link && (
          <Link
            to={link}
            className="inline-flex items-center gap-1 text-xs text-green-200 hover:text-white transition"
          >
            {linkLabel}
            <ArrowUpRight size={13} />
          </Link>
        )}
      </div>
      {isEmpty ? <p className="text-xs text-green-200 py-3">{empty}</p> : children}
    </section>
  )
}

export default function AdminDashboard() {
  const { user } = useAuth()
  const [data, setData] = useState(null)
  const [days, setDays] = useState(7)
  const [metric, setMetric] = useState('revenue')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = () =>
    api
      .get('/dashboard', { params: { days } })
      .then(({ data }) => {
        setData(data)
        setError('')
      })
      .catch((err) => setError(err.response?.data?.message || 'Failed to load dashboard'))
      .finally(() => setLoading(false))

  useEffect(() => {
    load()
    const t = setInterval(load, 60000)
    return () => clearInterval(t)
  }, [days])

  const todayLabel = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
  const today = new Date().toLocaleDateString('en-CA')

  const c = data?.cards
  const pct =
    c && c.revenue_last_month > 0
      ? Math.round(((c.revenue_month - c.revenue_last_month) / c.revenue_last_month) * 100)
      : null

  const trend = data?.trend || []
  const max = Math.max(1, ...trend.map((t) => t[metric]))
  const totalRevenue = trend.reduce((s, t) => s + t.revenue, 0)
  const totalBookings = trend.reduce((s, t) => s + t.bookings, 0)

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-green-950">
          Welcome back, {user.full_name.split(' ')[0]}!
        </h1>
        <p className="text-gray-600 text-sm">{todayLabel}</p>
      </div>

      {error && (
        <p className="bg-red-100 text-red-700 border border-red-300 p-3 rounded-lg text-sm">{error}</p>
      )}
      {loading && <p className="text-gray-600 text-sm">Loading...</p>}

      {data && (
        <>
          {/* Stat Cards */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <StatCard
              icon={CalendarDays}
              label="Today's bookings"
              value={c.today_bookings}
              hint="Pending, approved and completed"
              to="/admin/bookings"
            />
            <StatCard
              icon={Clock}
              label="Pending approvals"
              value={c.pending_approvals}
              hint={c.pending_approvals > 0 ? 'Waiting for your review' : 'All caught up'}
              to="/admin/bookings?tab=pending"
              alert={c.pending_approvals > 0}
            />
            <StatCard
              icon={Wallet}
              label="Revenue this month"
              value={money(c.revenue_month)}
              hint={
                pct === null
                  ? 'Paid bookings by play date'
                  : `${pct >= 0 ? '▲' : '▼'} ${Math.abs(pct)}% vs last month`
              }
            />
            <StatCard
              icon={Users}
              label="Active customers"
              value={c.customers}
              hint="Registered accounts"
              to="/admin/customers"
            />
          </section>

          {/* Chart + Side Cards */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className={`${card} lg:col-span-2 flex flex-col justify-between`}>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="text-sm font-bold text-green-300">Last {days} days</h2>
                  <p className="text-xs text-green-200">
                    {metric === 'revenue' ? 'Paid bookings by play date' : 'Bookings by play date'}
                  </p>
                </div>

                {/* Compact Pill Toggles */}
                <div className="flex flex-wrap gap-2">
                  <div className="flex rounded-full bg-green-950/50 border border-green-700 p-0.5 text-xs">
                    {[
                      ['revenue', 'Revenue'],
                      ['bookings', 'Bookings'],
                    ].map(([k, l]) => (
                      <button
                        key={k}
                        onClick={() => setMetric(k)}
                        className={`px-3 py-1 rounded-full transition ${
                          metric === k
                            ? 'bg-white text-green-950 font-semibold'
                            : 'text-green-200 hover:text-white'
                        }`}
                      >
                        {l}
                      </button>
                    ))}
                  </div>
                  <div className="flex rounded-full bg-green-950/50 border border-green-700 p-0.5 text-xs">
                    {[7, 30].map((d) => (
                      <button
                        key={d}
                        onClick={() => setDays(d)}
                        className={`px-2.5 py-1 rounded-full transition ${
                          days === d
                            ? 'bg-green-400 text-green-950 font-semibold'
                            : 'text-green-200 hover:text-white'
                        }`}
                      >
                        {d}D
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Compact Bar Chart */}
              <div className="relative flex items-end gap-1 h-40 border-b border-green-700 pt-3">
                <div className="absolute inset-0 flex flex-col justify-between pointer-events-none pb-5">
                  <div className="border-b border-green-800/60 w-full" />
                  <div className="border-b border-green-800/60 w-full" />
                  <div className="border-b border-green-800/60 w-full" />
                </div>

                {trend.map((t) => {
                  const v = t[metric]
                  return (
                    <div
                      key={t.date}
                      title={`${fmtDay(t.date)}: ${money(t.revenue)} · ${t.bookings} booking(s)`}
                      className="relative z-10 flex-1 min-w-0 h-full flex flex-col justify-end items-center gap-1"
                    >
                      {days === 7 && v > 0 && (
                        <span className="text-[10px] text-green-200 truncate max-w-full">
                          {metric === 'revenue' ? moneyShort(v) : v}
                        </span>
                      )}
                      <div
                        className={`w-full max-w-[28px] rounded-t-md transition-all ${
                          v === 0
                            ? 'bg-green-800'
                            : t.date === today
                            ? 'bg-gradient-to-t from-green-400 to-green-200'
                            : 'bg-gradient-to-t from-green-600 to-green-400'
                        }`}
                        style={{ height: v === 0 ? 2 : `${Math.max(3, (v / max) * 80)}%` }}
                      />
                    </div>
                  )
                })}
              </div>

              <div className="flex gap-1 mt-1.5">
                {trend.map((t, i) => (
                  <span
                    key={t.date}
                    className="flex-1 min-w-0 text-center text-[10px] text-green-200 truncate"
                  >
                    {days === 7
                      ? new Date(`${t.date}T00:00:00`).toLocaleDateString(undefined, {
                          weekday: 'short',
                        })
                      : i % 5 === 0 || i === trend.length - 1
                      ? fmtDay(t.date)
                      : ''}
                  </span>
                ))}
              </div>

              <div className="flex flex-wrap gap-x-6 gap-y-1 mt-3 pt-2.5 border-t border-green-800 text-xs">
                <p>
                  <span className="text-green-300">Revenue: </span>
                  <span className="font-semibold">{money(totalRevenue)}</span>
                </p>
                <p>
                  <span className="text-green-300">Bookings: </span>
                  <span className="font-semibold">{totalBookings}</span>
                </p>
              </div>
            </div>

            {/* Right Column: Courts + Quick Actions */}
            <div className="space-y-4">
              <section className={card}>
                <h2 className="text-sm font-bold text-green-300 mb-2.5">Courts</h2>
                <div className="space-y-1.5 text-xs">
                  {[
                    ['available', 'Available', 'bg-green-400'],
                    ['unavailable', 'Unavailable', 'bg-red-500'],
                    ['maintenance', 'Under maintenance', 'bg-yellow-400'],
                  ].map(([k, l, dot]) => (
                    <div
                      key={k}
                      className="flex items-center justify-between py-1 px-2.5 rounded-lg bg-green-800/50 border border-green-800"
                    >
                      <span className="flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full ${dot}`} />
                        {l}
                      </span>
                      <span className="font-semibold bg-green-800 text-green-200 px-2 py-0.5 rounded-full text-[11px]">
                        {data.courts[k]}
                      </span>
                    </div>
                  ))}
                </div>
              </section>

              <section className={card}>
                <h2 className="text-sm font-bold text-green-300 mb-2.5">Quick actions</h2>
                <div className="grid gap-1.5 text-xs">
                  <Link
                    to="/admin/bookings?tab=pending"
                    className="group flex items-center justify-between rounded-lg bg-green-800/40 border border-green-700 px-3 py-2 hover:bg-green-300 hover:text-green-950 hover:border-green-300 transition"
                  >
                    <span>Review pending bookings</span>
                    <ChevronRight size={14} className="text-green-300 group-hover:text-green-950" />
                  </Link>
                  <Link
                    to="/admin/courts"
                    className="group flex items-center justify-between rounded-lg bg-green-800/40 border border-green-700 px-3 py-2 hover:bg-green-300 hover:text-green-950 hover:border-green-300 transition"
                  >
                    <span>Manage courts</span>
                    <ChevronRight size={14} className="text-green-300 group-hover:text-green-950" />
                  </Link>
                  <Link
                    to="/admin/schedule"
                    className="group flex items-center justify-between rounded-lg bg-green-800/40 border border-green-700 px-3 py-2 hover:bg-green-300 hover:text-green-950 hover:border-green-300 transition"
                  >
                    <span>Edit schedule</span>
                    <ChevronRight size={14} className="text-green-300 group-hover:text-green-950" />
                  </Link>
                  {c.pending_admins > 0 && (
                    <Link
                      to="/admin/admins"
                      className="group flex items-center justify-between rounded-lg border border-yellow-400/70 text-yellow-200 px-3 py-2 hover:bg-yellow-400 hover:text-green-950 transition"
                    >
                      <span>Admin requests ({c.pending_admins})</span>
                      <ChevronRight size={14} />
                    </Link>
                  )}
                </div>
              </section>
            </div>
          </section>

          {/* Bottom Lists */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <ListCard
              title="Today's bookings"
              link="/admin/bookings"
              isEmpty={data.today.length === 0}
              empty="No bookings for today."
            >
              {data.today.map((b) => (
                <BookingRow key={b.id} b={b} />
              ))}
            </ListCard>

            <ListCard
              title="Needs your attention"
              link="/admin/bookings?tab=pending"
              linkLabel="Review"
              isEmpty={data.pending.length === 0}
              empty="No pending bookings. You are all caught up!"
            >
              {data.pending.map((b) => (
                <BookingRow key={b.id} b={b} showDate />
              ))}
            </ListCard>
          </section>

          <ListCard
            title="Recent bookings"
            link="/admin/bookings"
            isEmpty={data.recent.length === 0}
            empty="No bookings yet."
          >
            {data.recent.map((b) => (
              <BookingRow key={b.id} b={b} showDate />
            ))}
          </ListCard>
        </>
      )}
    </div>
  )
}