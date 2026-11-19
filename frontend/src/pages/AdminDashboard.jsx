import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  CalendarDays,
  Clock,
  Wallet,
  Users,
  ChevronRight,
  ArrowUpRight,
  TrendingUp,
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
const ymd = (d) => d.toLocaleDateString('en-CA')

const STATUS_BADGE = {
  pending: 'bg-yellow-400 text-green-950',
  approved: 'bg-green-500 text-green-950',
  completed: 'bg-green-300 text-green-950',
  rejected: 'bg-red-500 text-white',
  cancelled: 'bg-gray-400 text-green-950',
}
const PAY_LABEL = { unpaid: 'Unpaid', pending: 'To verify', verified: 'Paid', rejected: 'Rejected' }

const card =
  'bg-green-900 bg-gradient-to-b from-green-950/40 via-green-950/70 to-black/40 text-white border border-green-800/70 shadow-md rounded-2xl p-4 sm:p-5'

function StatCard({ icon: Icon, label, value, hint, to, alert, delay = 0 }) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-green-300">{label}</p>
        <span
          className={`h-8 w-8 rounded-xl flex items-center justify-center border transition-transform duration-200 group-hover:scale-105 ${
            alert
              ? 'bg-yellow-400 text-green-950 border-yellow-300'
              : 'bg-green-950/80 text-green-300 border-green-800/80'
          }`}
        >
          <Icon size={15} className={alert ? 'animate-pulse' : ''} />
        </span>
      </div>

      <p className="text-2xl sm:text-[26px] font-bold mt-2 text-white leading-tight break-words">
        {value}
      </p>

      <div className="mt-2.5 flex items-center justify-between gap-2">
        <span
          className={`inline-block text-[11px] px-2.5 py-0.5 rounded-full ${
            alert
              ? 'bg-yellow-400/20 text-yellow-200 border border-yellow-400/30 font-medium'
              : 'bg-green-950/70 text-green-200 border border-green-800/60'
          }`}
        >
          {hint}
        </span>
        {to && (
          <ArrowUpRight
            size={14}
            className="text-green-400/70 group-hover:text-green-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform duration-200"
          />
        )}
      </div>
    </>
  )

  const cls = `${card} dash-rise group block transition-all duration-200 ${
    alert ? 'border-yellow-400/60' : ''
  }`

  return to ? (
    <Link
      to={to}
      style={{ animationDelay: `${delay}ms` }}
      className={`${cls} hover:border-green-400/70 hover:-translate-y-0.5 cursor-pointer`}
    >
      {body}
    </Link>
  ) : (
    <div style={{ animationDelay: `${delay}ms` }} className={cls}>
      {body}
    </div>
  )
}

function BookingRow({ b, showDate }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5 border-t border-green-800/80 first:border-t-0 hover:bg-green-800/35 -mx-2 px-2 rounded-xl transition-colors duration-150">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="h-8 w-8 rounded-lg bg-green-950 border border-green-800 text-green-300 font-bold text-xs flex items-center justify-center shrink-0">
          {b.customer_name?.charAt(0).toUpperCase() || '?'}
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-white truncate">{b.customer_name}</p>
          <p className="text-xs text-green-300/90 truncate">
            {b.court_name} · {showDate ? `${fmtDay(b.booking_date)}, ` : ''}
            {fmt12(b.start_time)} – {fmt12(b.end_time)}
          </p>
        </div>
      </div>

      <div className="text-right shrink-0">
        <span
          className={`inline-block text-[11px] px-2.5 py-0.5 rounded-full font-semibold capitalize ${STATUS_BADGE[b.status]}`}
        >
          {b.status}
        </span>
        <p className="text-xs text-green-200 mt-1">
          <span className="font-semibold text-white">{money(b.total_amount)}</span> ·{' '}
          {b.payment_method === 'gcash' ? 'GCash' : 'Cash'}
          {b.payment_status === 'pending' ? ` (${PAY_LABEL.pending.toLowerCase()})` : ''}
        </p>
      </div>
    </div>
  )
}

function ListCard({ title, link, linkLabel = 'View all', empty, children, isEmpty, delay = 0 }) {
  return (
    <section style={{ animationDelay: `${delay}ms` }} className={`${card} dash-rise`}>
      <div className="flex items-center justify-between gap-3 mb-2.5">
        <h2 className="text-sm font-bold text-green-300">{title}</h2>
        {link && (
          <Link
            to={link}
            className="group inline-flex items-center gap-1 text-xs font-medium text-green-200 hover:text-white transition"
          >
            {linkLabel}
            <ArrowUpRight
              size={13}
              className="group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform"
            />
          </Link>
        )}
      </div>
      {isEmpty ? <p className="text-xs text-green-200/80 py-4 text-center">{empty}</p> : children}
    </section>
  )
}

export default function AdminDashboard() {
  const { user } = useAuth()
  const [data, setData] = useState(null)
  const [upcomingTrend, setUpcomingTrend] = useState([])
  const [rangeMode, setRangeMode] = useState('7') // '7' | '30' | 'next7'
  const [metric, setMetric] = useState('revenue')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const buildNext7Trend = (allBookings) => {
    const base = new Date()
    const daysList = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(base)
      d.setDate(d.getDate() + i)
      return ymd(d)
    })

    return daysList.map((dateStr) => {
      const dayItems = allBookings.filter((b) => b.booking_date === dateStr)
      const validBookings = dayItems.filter((b) =>
        ['pending', 'approved', 'completed'].includes(b.status)
      )
      const paidBookings = dayItems.filter(
        (b) => ['approved', 'completed'].includes(b.status) && b.payment_status === 'verified'
      )
      return {
        date: dateStr,
        bookings: validBookings.length,
        revenue: paidBookings.reduce((sum, b) => sum + Number(b.total_amount || 0), 0),
      }
    })
  }

  const load = () => {
    const apiDays = rangeMode === '30' ? 30 : 7
    Promise.all([
      api.get('/dashboard', { params: { days: apiDays } }),
      api.get('/bookings/admin').catch(() => ({ data: [] })),
    ])
      .then(([dashRes, bookRes]) => {
        setData(dashRes.data)
        setUpcomingTrend(buildNext7Trend(bookRes.data || []))
        setError('')
      })
      .catch((err) => setError(err.response?.data?.message || 'Failed to load dashboard'))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
    const t = setInterval(load, 60000)
    return () => clearInterval(t)
  }, [rangeMode])

  const todayLabel = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
  const today = ymd(new Date())

  const c = data?.cards
  const pct =
    c && c.revenue_last_month > 0
      ? Math.round(((c.revenue_month - c.revenue_last_month) / c.revenue_last_month) * 100)
      : null

  const trend = rangeMode === 'next7' ? upcomingTrend : data?.trend || []
  const max = Math.max(1, ...trend.map((t) => t[metric]))
  const totalRevenue = trend.reduce((s, t) => s + t.revenue, 0)
  const totalBookings = trend.reduce((s, t) => s + t.bookings, 0)
  const showBarLabels = rangeMode !== '30'

  const chartTitle =
    rangeMode === 'next7'
      ? 'Next 7 days (Upcoming)'
      : rangeMode === '30'
      ? 'Last 30 days'
      : 'Last 7 days'

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      {/* GPU-accelerated animations */}
      <style>{`
        @keyframes dashRise {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes barGrow {
          from { transform: scaleY(0); opacity: 0.4; }
          to { transform: scaleY(1); opacity: 1; }
        }
        .dash-rise {
          animation: dashRise 0.35s cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .dash-bar {
          transform-origin: bottom;
          animation: barGrow 0.45s cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        @media (prefers-reduced-motion: reduce) {
          .dash-rise, .dash-bar { animation: none !important; }
        }
      `}</style>

      {/* Page Header */}
      <div className="dash-rise flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-green-950">
            Welcome back, {user.full_name.split(' ')[0]}!
          </h1>
          <p className="text-green-950/75 text-sm">{todayLabel}</p>
        </div>
        <Link
          to="/admin/reports"
          className="group inline-flex items-center gap-1.5 self-start sm:self-auto text-xs font-semibold bg-green-950 hover:bg-green-900 text-white px-3.5 py-2 rounded-full transition"
        >
          <TrendingUp size={14} className="text-green-400" />
          Full Reports
          <ArrowUpRight
            size={13}
            className="group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform"
          />
        </Link>
      </div>

      {error && (
        <p className="bg-red-100 text-red-700 border border-red-300 p-3 rounded-xl text-sm">{error}</p>
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div className="space-y-5 animate-pulse">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-28 bg-green-900/80 border border-green-800 rounded-2xl" />
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 h-64 bg-green-900/80 border border-green-800 rounded-2xl" />
            <div className="h-64 bg-green-900/80 border border-green-800 rounded-2xl" />
          </div>
        </div>
      )}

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
              delay={40}
            />
            <StatCard
              icon={Clock}
              label="Pending approvals"
              value={c.pending_approvals}
              hint={c.pending_approvals > 0 ? 'Waiting for your review' : 'All caught up'}
              to="/admin/bookings?tab=pending"
              alert={c.pending_approvals > 0}
              delay={90}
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
              to="/admin/reports"
              delay={140}
            />
            <StatCard
              icon={Users}
              label="Active customers"
              value={c.customers}
              hint="Registered accounts"
              to="/admin/customers"
              delay={190}
            />
          </section>

          {/* Chart + Side Cards */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div
              style={{ animationDelay: '220ms' }}
              className={`${card} dash-rise lg:col-span-2 flex flex-col justify-between`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="text-sm font-bold text-green-300">{chartTitle}</h2>
                  <p className="text-xs text-green-200/85">
                    {metric === 'revenue'
                      ? 'Paid bookings grouped by play date'
                      : 'Active & scheduled bookings by play date'}
                  </p>
                </div>

                {/* Compact Pill Toggles */}
                <div className="flex flex-wrap gap-2">
                  <div className="flex rounded-full bg-green-950/80 border border-green-800 p-0.5 text-xs">
                    {[
                      ['revenue', 'Revenue'],
                      ['bookings', 'Bookings'],
                    ].map(([k, l]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setMetric(k)}
                        className={`px-3 py-1 rounded-full transition-all duration-200 cursor-pointer ${
                          metric === k
                            ? 'bg-white text-green-950 font-semibold shadow-xs'
                            : 'text-green-200 hover:text-white'
                        }`}
                      >
                        {l}
                      </button>
                    ))}
                  </div>
                  <div className="flex rounded-full bg-green-950/80 border border-green-800 p-0.5 text-xs">
                    {[
                      ['7', '7D'],
                      ['30', '30D'],
                      ['next7', 'Next 7D'],
                    ].map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setRangeMode(val)}
                        className={`px-2.5 py-1 rounded-full transition-all duration-200 cursor-pointer ${
                          rangeMode === val
                            ? 'bg-green-400 text-green-950 font-semibold shadow-xs'
                            : 'text-green-200 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Animated Bar Chart (re-animates smoothly on range/metric change) */}
              <div
                key={`${rangeMode}-${metric}`}
                className="relative flex items-end gap-1.5 h-44 border-b border-green-800 pt-4"
              >
                <div className="absolute inset-0 flex flex-col justify-between pointer-events-none pb-5">
                  <div className="border-b border-green-800/50 w-full" />
                  <div className="border-b border-green-800/50 w-full" />
                  <div className="border-b border-green-800/50 w-full" />
                </div>

                {trend.map((t, idx) => {
                  const v = t[metric]
                  const isToday = t.date === today
                  const isFuture = t.date > today
                  return (
                    <div
                      key={t.date}
                      title={`${fmtDay(t.date)}${isToday ? ' (Today)' : ''}: ${money(t.revenue)} · ${t.bookings} booking(s)`}
                      className="group relative z-10 flex-1 min-w-0 h-full flex flex-col justify-end items-center gap-1"
                    >
                      {showBarLabels && v > 0 && (
                        <span
                          style={{ animationDelay: `${idx * 25 + 120}ms` }}
                          className="dash-rise text-[10px] font-medium text-green-200 group-hover:text-white truncate max-w-full transition-colors"
                        >
                          {metric === 'revenue' ? moneyShort(v) : v}
                        </span>
                      )}
                      <div
                        style={{
                          height: v === 0 ? 2 : `${Math.max(4, (v / max) * 80)}%`,
                          animationDelay: `${idx * 25}ms`,
                        }}
                        className={`dash-bar w-full max-w-[30px] rounded-t-md group-hover:brightness-110 transition-[filter] duration-150 ${
                          v === 0
                            ? 'bg-green-900'
                            : isToday
                            ? 'bg-gradient-to-t from-green-400 to-green-200'
                            : isFuture
                            ? 'bg-gradient-to-t from-sky-500 to-sky-300'
                            : 'bg-gradient-to-t from-green-600 to-green-400'
                        }`}
                      />
                    </div>
                  )
                })}
              </div>

              <div className="flex gap-1.5 mt-1.5">
                {trend.map((t, i) => {
                  const isToday = t.date === today
                  return (
                    <span
                      key={t.date}
                      className={`flex-1 min-w-0 text-center text-[10px] truncate ${
                        isToday ? 'font-bold text-green-300' : 'text-green-200/85'
                      }`}
                    >
                      {showBarLabels
                        ? isToday
                          ? 'Today'
                          : fmtDay(t.date)
                        : i % 5 === 0 || i === trend.length - 1
                        ? fmtDay(t.date)
                        : ''}
                    </span>
                  )
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 mt-3 pt-2.5 border-t border-green-800/80 text-xs">
                <div className="flex flex-wrap gap-x-5 gap-y-1">
                  <p>
                    <span className="text-green-300">
                      {rangeMode === 'next7' ? 'Scheduled revenue: ' : 'Revenue: '}
                    </span>
                    <span className="font-bold text-white">{money(totalRevenue)}</span>
                  </p>
                  <p>
                    <span className="text-green-300">Bookings: </span>
                    <span className="font-bold text-white">{totalBookings}</span>
                  </p>
                </div>

                {rangeMode === 'next7' && (
                  <div className="flex items-center gap-3 text-[11px] text-green-200/80">
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full bg-green-300" /> Today
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full bg-sky-400" /> Upcoming
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Courts + Quick Actions */}
            <div style={{ animationDelay: '260ms' }} className="dash-rise space-y-4">
              <section className={card}>
                <div className="flex items-center justify-between mb-2.5">
                  <h2 className="text-sm font-bold text-green-300">Courts</h2>
                  <Link
                    to="/admin/courts"
                    className="group inline-flex items-center gap-1 text-xs text-green-200 hover:text-white transition"
                  >
                    Manage
                    <ArrowUpRight
                      size={13}
                      className="group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform"
                    />
                  </Link>
                </div>
                <div className="space-y-1.5 text-xs">
                  {[
                    ['available', 'Available', 'bg-green-400'],
                    ['unavailable', 'Unavailable', 'bg-red-500'],
                    ['maintenance', 'Under maintenance', 'bg-yellow-400'],
                  ].map(([k, l, dot]) => (
                    <div
                      key={k}
                      className="flex items-center justify-between py-1.5 px-3 rounded-xl bg-green-950/60 border border-green-800/80 hover:border-green-700 transition-colors"
                    >
                      <span className="flex items-center gap-2 text-green-100">
                        <span className={`h-2 w-2 rounded-full ${dot}`} />
                        {l}
                      </span>
                      <span className="font-bold bg-green-900 text-green-200 border border-green-800 px-2.5 py-0.5 rounded-full text-[11px]">
                        {data.courts[k]}
                      </span>
                    </div>
                  ))}
                </div>
              </section>

              <section className={card}>
                <h2 className="text-sm font-bold text-green-300 mb-2.5">Quick actions</h2>
                <div className="grid gap-1.5 text-xs font-medium">
                  <Link
                    to="/admin/bookings?tab=pending"
                    className="group flex items-center justify-between rounded-xl bg-green-950/60 border border-green-800 px-3.5 py-2.5 hover:bg-green-300 hover:text-green-950 hover:border-green-300 transition-colors duration-150"
                  >
                    <span>Review pending bookings</span>
                    <ChevronRight
                      size={14}
                      className="text-green-400 group-hover:text-green-950 group-hover:translate-x-0.5 transition-transform"
                    />
                  </Link>
                  <Link
                    to="/admin/courts"
                    className="group flex items-center justify-between rounded-xl bg-green-950/60 border border-green-800 px-3.5 py-2.5 hover:bg-green-300 hover:text-green-950 hover:border-green-300 transition-colors duration-150"
                  >
                    <span>Manage courts</span>
                    <ChevronRight
                      size={14}
                      className="text-green-400 group-hover:text-green-950 group-hover:translate-x-0.5 transition-transform"
                    />
                  </Link>
                  <Link
                    to="/admin/schedule"
                    className="group flex items-center justify-between rounded-xl bg-green-950/60 border border-green-800 px-3.5 py-2.5 hover:bg-green-300 hover:text-green-950 hover:border-green-300 transition-colors duration-150"
                  >
                    <span>Edit schedule</span>
                    <ChevronRight
                      size={14}
                      className="text-green-400 group-hover:text-green-950 group-hover:translate-x-0.5 transition-transform"
                    />
                  </Link>
                  {c.pending_admins > 0 && (
                    <Link
                      to="/admin/admins"
                      className="group flex items-center justify-between rounded-xl border border-yellow-400/70 bg-yellow-400/10 text-yellow-200 px-3.5 py-2.5 hover:bg-yellow-400 hover:text-green-950 transition-colors duration-150"
                    >
                      <span>Admin requests ({c.pending_admins})</span>
                      <ChevronRight
                        size={14}
                        className="group-hover:translate-x-0.5 transition-transform"
                      />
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
              delay={310}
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
              delay={350}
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
            delay={390}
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