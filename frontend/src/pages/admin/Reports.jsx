import { useEffect, useState } from 'react'
import {
  Download,
  CalendarDays,
  ChevronDown,
  Wallet,
  CalendarCheck,
  Clock,
  TrendingUp,
  Percent,
  Banknote,
  Ban,
  Users,
  BarChart3,
  Sparkles,
  Flame,
} from 'lucide-react'
import api from '../../services/api'

const money = (n) =>
  `₱${Number(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const moneyShort = (n) => `₱${Number(n).toLocaleString(undefined, { maximumFractionDigits: 0 })}`
const fmtHour = (h) => `${h % 12 || 12}:00 ${h >= 12 ? 'PM' : 'AM'}`
const ymd = (d) => d.toLocaleDateString('en-CA')
const fmtDay = (s) =>
  new Date(`${s}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
const fmtLong = (s) =>
  new Date(`${s}T00:00:00`).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
const monthLabel = (k) =>
  new Date(`${k}-01T00:00:00`).toLocaleDateString(undefined, { month: 'short', year: '2-digit' })

const PRESETS = [
  ['month', 'This month'],
  ['last_month', 'Last month'],
  ['7', 'Last 7 days'],
  ['30', 'Last 30 days'],
  ['year', 'This year'],
  ['custom', 'Custom range'],
]

const getRange = (preset, customFrom, customTo) => {
  const now = new Date()
  const y = now.getFullYear()
  const m = now.getMonth()
  if (preset === 'month') return [ymd(new Date(y, m, 1)), ymd(new Date(y, m + 1, 0))]
  if (preset === 'last_month') return [ymd(new Date(y, m - 1, 1)), ymd(new Date(y, m, 0))]
  if (preset === '7' || preset === '30') {
    const start = new Date(now)
    start.setDate(start.getDate() - (Number(preset) - 1))
    return [ymd(start), ymd(now)]
  }
  if (preset === 'year') return [ymd(new Date(y, 0, 1)), ymd(new Date(y, 11, 31))]
  return [customFrom, customTo]
}

const STATUS_BADGE = {
  pending: 'bg-yellow-400 text-green-950',
  approved: 'bg-green-500 text-green-950',
  completed: 'bg-green-300 text-green-950',
  rejected: 'bg-red-500 text-white',
  cancelled: 'bg-gray-400 text-green-950',
}

const PIE_COLORS = [
  '#4ade80',
  '#38bdf8',
  '#facc15',
  '#34d399',
  '#a3e635',
  '#2dd4bf',
  '#fb923c',
  '#818cf8',
]

const card =
  'bg-green-900 bg-gradient-to-b from-green-950/40 via-green-950/70 to-black/40 text-white border border-green-800/70 shadow-md rounded-2xl p-4'

const dateInputClass =
  'rounded-lg px-2.5 py-1.5 text-xs bg-green-950 text-white border border-green-800 focus:outline-none focus:border-green-400 [color-scheme:dark]'

function Stat({ icon: Icon, label, value, hint, delay = 0 }) {
  return (
    <div style={{ animationDelay: `${delay}ms` }} className={`${card} rep-rise`}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-green-300">{label}</p>
        {Icon && (
          <span className="h-8 w-8 rounded-lg flex items-center justify-center bg-green-950/80 text-green-300 border border-green-800/80 shrink-0">
            <Icon size={15} />
          </span>
        )}
      </div>
      <p className="text-2xl sm:text-[26px] font-bold text-green-300 mt-1.5 leading-tight break-words">
        {value}
      </p>
      <div className="mt-2">
        <span className="inline-block text-[11px] px-2 py-0.5 rounded-full bg-green-950/70 text-green-200 border border-green-800/60">
          {hint}
        </span>
      </div>
    </div>
  )
}

function Section({ title, sub, action, children, className = '', delay = 0 }) {
  return (
    <section
      style={{ animationDelay: `${delay}ms` }}
      className={`${card} rep-rise ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
        <div>
          <h2 className="text-sm font-bold text-green-300">{title}</h2>
          {sub && <p className="text-xs text-green-200">{sub}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

const Empty = ({ children }) => <p className="text-xs text-green-200 py-2">{children}</p>

/* ---------- Animated SVG Line & Area Chart ---------- */
function ReportLineChart({ trend, metric, max, keyLabel, showValues }) {
  const [hoverIdx, setHoverIdx] = useState(null)

  const W = 640
  const H = 160
  const padX = 24
  const padTop = 24
  const padBottom = 12
  const usableW = W - padX * 2
  const usableH = H - padTop - padBottom

  const points = trend.map((t, idx) => {
    const val = Number(t[metric] || 0)
    const x = trend.length <= 1 ? W / 2 : padX + (idx / (trend.length - 1)) * usableW
    const y = padTop + usableH - (val / max) * usableH
    return { ...t, val, x, y, idx }
  })

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ')

  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(H - padBottom).toFixed(1)} L ${points[0].x.toFixed(1)} ${(H - padBottom).toFixed(1)} Z`
      : ''

  const hovered = hoverIdx !== null ? points[hoverIdx] : null

  return (
    <div className="relative h-40 border-b border-green-800 pt-2 select-none">
      {hovered && (
        <div
          style={{
            left: `${Math.min(82, Math.max(18, (hovered.x / W) * 100))}%`,
          }}
          className="pointer-events-none absolute -top-2 z-20 -translate-x-1/2 rounded-xl bg-green-950 border border-green-500/50 px-2.5 py-1.5 text-[11px] shadow-lg whitespace-nowrap"
        >
          <p className="font-bold text-white">{keyLabel(hovered.key)}</p>
          <p className="text-green-300">
            {money(hovered.revenue)} · {hovered.bookings} booking(s)
          </p>
        </div>
      )}

      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="w-full h-full overflow-visible"
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id="repAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4ade80" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#4ade80" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {[0.25, 0.5, 0.75, 1].map((ratio) => {
          const gy = padTop + usableH * (1 - ratio)
          return (
            <line
              key={ratio}
              x1={padX}
              x2={W - padX}
              y1={gy}
              y2={gy}
              stroke="rgba(22, 101, 52, 0.55)"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
          )
        })}

        {areaPath && <path d={areaPath} fill="url(#repAreaGrad)" className="rep-area-fade" />}

        {linePath && (
          <path
            d={linePath}
            pathLength="100"
            fill="none"
            stroke="#4ade80"
            strokeWidth="2.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="rep-line-draw"
          />
        )}

        {hovered && (
          <line
            x1={hovered.x}
            x2={hovered.x}
            y1={padTop}
            y2={H - padBottom}
            stroke="rgba(134, 239, 172, 0.45)"
            strokeWidth="1"
            strokeDasharray="2 2"
          />
        )}

        {points.map((p) => {
          const isHovered = hoverIdx === p.idx
          const colW = trend.length > 1 ? usableW / (trend.length - 1) : usableW
          const dotDelay = Math.round((p.idx / Math.max(1, trend.length - 1)) * 500)

          return (
            <g key={p.key} onMouseEnter={() => setHoverIdx(p.idx)} className="cursor-pointer">
              <rect x={p.x - colW / 2} y={0} width={colW} height={H} fill="transparent" />

              {showValues && p.val > 0 && (
                <text
                  x={p.x}
                  y={Math.max(12, p.y - 8)}
                  textAnchor="middle"
                  fill={isHovered ? '#ffffff' : '#bbf7d0'}
                  fontSize="10"
                  fontWeight="600"
                  style={{ animationDelay: `${dotDelay + 120}ms` }}
                  className="rep-dot-pop"
                >
                  {metric === 'revenue' ? moneyShort(p.val) : p.val}
                </text>
              )}

              <circle
                cx={p.x}
                cy={p.y}
                r={isHovered ? 5.5 : showValues ? 4 : 2.8}
                fill="#4ade80"
                stroke="#052e16"
                strokeWidth="2"
                style={{
                  transformOrigin: `${p.x}px ${p.y}px`,
                  animationDelay: `${dotDelay}ms`,
                }}
                className="rep-dot-pop"
              />
            </g>
          )
        })}
      </svg>
    </div>
  )
}

function CourtPieChart({ courts, metric, animate }) {
  const [hoveredIdx, setHoveredIdx] = useState(null)

  const items = courts
    .map((c, i) => ({
      id: c.id,
      name: c.name,
      val: Number(c[metric] || 0),
      bookings: c.bookings,
      revenue: c.revenue,
      color: PIE_COLORS[i % PIE_COLORS.length],
    }))
    .filter((x) => x.val > 0)

  const total = items.reduce((sum, x) => sum + x.val, 0)

  if (total === 0) {
    return <Empty>No {metric} data to chart in this period.</Empty>
  }

  const radius = 52
  const circumference = 2 * Math.PI * radius
  let cumulative = 0

  const topCourt = [...items].sort((a, b) => b.val - a.val)[0]
  const activeItem = hoveredIdx !== null ? items[hoveredIdx] : topCourt

  return (
    <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-4 pt-1">
      <div className="relative h-36 w-36 shrink-0 flex items-center justify-center">
        <svg viewBox="0 0 132 132" className="h-full w-full -rotate-90 overflow-visible">
          <circle
            cx="66"
            cy="66"
            r={radius}
            fill="none"
            stroke="rgba(5, 46, 22, 0.85)"
            strokeWidth="18"
          />
          {items.map((item, idx) => {
            const pct = item.val / total
            const segLen = pct * circumference
            const offset = -cumulative * circumference
            cumulative += pct
            const isHovered = hoveredIdx === idx

            return (
              <circle
                key={item.id}
                cx="66"
                cy="66"
                r={radius}
                fill="none"
                stroke={item.color}
                strokeWidth={isHovered ? '21' : '18'}
                strokeDasharray={`${animate ? segLen : 0} ${circumference}`}
                strokeDashoffset={offset}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer transition-[stroke-dasharray,stroke-width] duration-700 ease-out"
              />
            )
          })}
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3 pointer-events-none">
          <span className="text-[10px] uppercase tracking-wider text-green-300/80">
            {hoveredIdx !== null ? 'Selected' : 'Top Court'}
          </span>
          <span className="text-xs font-bold text-white truncate max-w-[82px]">
            {activeItem?.name}
          </span>
          <span className="text-[11px] font-semibold text-green-300">
            {Math.round(((activeItem?.val || 0) / total) * 100)}%
          </span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-1.5 min-w-0">
        {items.map((item, idx) => {
          const pct = Math.round((item.val / total) * 100)
          return (
            <div
              key={item.id}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                hoveredIdx === idx ? 'bg-green-950 border border-green-700' : 'bg-green-950/50'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: item.color }}
                />
                <span className="truncate font-medium text-green-100">{item.name}</span>
              </div>
              <div className="shrink-0 text-right">
                <span className="font-semibold text-white">
                  {metric === 'revenue' ? moneyShort(item.val) : `${item.val} bk`}
                </span>
                <span className="text-green-300/80 ml-1.5">({pct}%)</span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default function Reports() {
  const [preset, setPreset] = useState('month')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')
  const [metric, setMetric] = useState('revenue') // 'revenue' | 'bookings'
  const [chartType, setChartType] = useState('bar') // 'bar' | 'line'
  const [pieMetric, setPieMetric] = useState('bookings')

  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [exporting, setExporting] = useState(false)
  const [readyAnim, setReadyAnim] = useState(false)

  const [from, to] = getRange(preset, customFrom, customTo)
  const valid = !!from && !!to && from <= to

  useEffect(() => {
    if (!valid) return
    setLoading(true)
    setReadyAnim(false)
    api
      .get('/reports', { params: { from, to } })
      .then(({ data }) => {
        setData(data)
        setError('')
      })
      .catch((err) => setError(err.response?.data?.message || 'Failed to load report'))
      .finally(() => setLoading(false))
  }, [from, to])

  useEffect(() => {
    if (!data || loading) return
    const id = requestAnimationFrame(() => setReadyAnim(true))
    return () => cancelAnimationFrame(id)
  }, [data, loading, metric, chartType, pieMetric])

  const exportCsv = async () => {
    setExporting(true)
    try {
      const res = await api.get('/reports/export', { params: { from, to }, responseType: 'blob' })
      const url = URL.createObjectURL(res.data)
      const a = document.createElement('a')
      a.href = url
      a.download = `bookings-report-${from}_to_${to}.csv`
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      alert('Failed to export the report')
    } finally {
      setExporting(false)
    }
  }

  const s = data?.summary
  const trend = data?.trend || []
  const max = Math.max(1, ...trend.map((t) => Number(t[metric] || 0)))
  const stride = Math.ceil(trend.length / 8)
  const showValues = trend.length <= 8
  const byMonth = data?.range?.group === 'month'
  const keyLabel = (k) => (byMonth ? monthLabel(k) : fmtDay(k))

  const courtsList = data?.courts || []
  const busiestList = data?.busiest || []
  const totalCourtRevenue = courtsList.reduce((sum, c) => sum + Number(c.revenue || 0), 0)
  const maxBusy = Math.max(1, ...busiestList.map((b) => Number(b.bookings || 0)))

  const topRevenueCourt = [...courtsList].sort((a, b) => b.revenue - a.revenue)[0]
  const topHourSlot = [...busiestList].sort((a, b) => b.bookings - a.bookings)[0]

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <style>{`
        @keyframes repRise {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes repLineDraw {
          from { stroke-dashoffset: 100; }
          to { stroke-dashoffset: 0; }
        }
        @keyframes repAreaFade {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes repDotPop {
          from { opacity: 0; transform: scale(0.3); }
          to { opacity: 1; transform: scale(1); }
        }
        .rep-rise {
          animation: repRise 0.35s cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .rep-line-draw {
          stroke-dasharray: 100;
          stroke-dashoffset: 100;
          animation: repLineDraw 0.65s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .rep-area-fade {
          animation: repAreaFade 0.65s ease-out 0.15s both;
        }
        .rep-dot-pop {
          animation: repDotPop 0.3s cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        @media (prefers-reduced-motion: reduce) {
          .rep-rise, .rep-line-draw, .rep-area-fade, .rep-dot-pop {
            animation: none !important;
            stroke-dashoffset: 0 !important;
          }
        }
      `}</style>

      {/* Integrated Header + Date Filter + Export Action */}
      <div className="rep-rise flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-green-950">Reports</h1>
          <p className="text-gray-700 text-xs sm:text-sm mt-0.5">
            {valid ? `${fmtLong(from)} - ${fmtLong(to)}` : 'Choose a date range'}
            <span className="text-gray-900/70">
              {' '}
              · Revenue counts paid bookings (approved or completed), grouped by play date.
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative inline-flex items-center">
            <CalendarDays
              size={15}
              className="absolute left-3.5 text-green-300 pointer-events-none"
            />
            <select
              value={preset}
              onChange={(e) => setPreset(e.target.value)}
              className="appearance-none rounded-full bg-green-950 hover:bg-green-900 text-white text-xs sm:text-sm font-medium border border-green-800/80 shadow-sm pl-9 pr-9 py-2 focus:outline-none focus:border-green-400 cursor-pointer transition-colors"
            >
              {PRESETS.map(([v, l]) => (
                <option key={v} value={v} className="bg-green-950 text-white">
                  {l}
                </option>
              ))}
            </select>
            <ChevronDown
              size={15}
              className="absolute right-3 text-green-300 pointer-events-none"
            />
          </div>

          <button
            onClick={exportCsv}
            disabled={!valid || exporting}
            className="inline-flex items-center gap-2 rounded-full bg-green-500 hover:bg-green-400 text-green-950 text-xs sm:text-sm font-semibold px-4 py-2 shadow-sm disabled:opacity-50 transition-colors cursor-pointer"
          >
            <Download size={15} />
            {exporting ? 'Exporting...' : 'Export CSV'}
          </button>
        </div>
      </div>

      {/* Custom Date Range Picker */}
      {preset === 'custom' && (
        <div className="flex flex-wrap items-center gap-3 bg-green-950/10 border border-green-950/20 rounded-xl p-2.5">
          <label className="flex items-center gap-2 text-xs font-medium text-green-950">
            From:
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className={dateInputClass}
            />
          </label>
          <label className="flex items-center gap-2 text-xs font-medium text-green-950">
            To:
            <input
              type="date"
              min={customFrom}
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className={dateInputClass}
            />
          </label>
        </div>
      )}

      {error && (
        <p className="bg-red-100 text-red-700 border border-red-300 p-3 rounded-lg text-sm">{error}</p>
      )}
      {loading && <p className="text-gray-900 text-sm">Loading...</p>}
      {!valid && preset === 'custom' && (
        <p className="text-green-900 text-sm">Pick a start and end date to see the report.</p>
      )}

      {data && valid && (
        <div
          className={`space-y-4 transition-opacity duration-300 ${
            loading ? 'opacity-50' : 'opacity-100'
          }`}
        >
          {/* Quick Period Highlights Strip */}
          {(topRevenueCourt?.revenue > 0 || topHourSlot?.bookings > 0) && (
            <div className="rep-rise flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-green-950/80">
                <Sparkles size={13} className="text-green-800" /> Highlights:
              </span>
              {topRevenueCourt && Number(topRevenueCourt.revenue) > 0 && (
                <span className="inline-flex items-center gap-1.5 bg-green-950 text-green-200 border border-green-800 px-3 py-1 rounded-full">
                  Top Court: <strong className="text-green-300">{topRevenueCourt.name}</strong> ({moneyShort(topRevenueCourt.revenue)})
                </span>
              )}
              {topHourSlot && Number(topHourSlot.bookings) > 0 && (
                <span className="inline-flex items-center gap-1.5 bg-green-950 text-amber-200 border border-green-800 px-3 py-1 rounded-full">
                  <Flame size={12} className="text-amber-400" />
                  Peak Start: <strong className="text-white">{fmtHour(topHourSlot.hour)}</strong> ({topHourSlot.bookings} bk)
                </span>
              )}
            </div>
          )}

          {/* 8 Compact Summary Cards */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <Stat
              icon={Wallet}
              label="Revenue"
              value={money(s.revenue)}
              hint={`${s.paid_count} paid booking(s)`}
              delay={40}
            />
            <Stat
              icon={CalendarCheck}
              label="Bookings"
              value={s.bookings}
              hint="Pending, approved and completed"
              delay={70}
            />
            <Stat
              icon={Clock}
              label="Hours booked"
              value={`${s.hours} hr`}
              hint="Approved and completed"
              delay={100}
            />
            <Stat
              icon={TrendingUp}
              label="Average booking"
              value={money(s.avg_booking)}
              hint="Per paid booking"
              delay={130}
            />
            <Stat
              icon={Percent}
              label="Discounts given"
              value={money(s.discounts)}
              hint={`Gross sales ${money(s.gross)}`}
              delay={160}
            />
            <Stat
              icon={Banknote}
              label="Uncollected cash"
              value={money(s.uncollected)}
              hint="Approved, not yet marked paid"
              delay={190}
            />
            <Stat
              icon={Ban}
              label="Cancellation rate"
              value={`${s.cancel_rate}%`}
              hint="Rejected and cancelled bookings"
              delay={220}
            />
            <Stat
              icon={Users}
              label="Unique customers"
              value={s.customers}
              hint="Who booked in this period"
              delay={250}
            />
          </section>

          {s.total_all === 0 && (
            <p className="bg-white/70 border border-green-300 rounded-xl p-3 text-xs text-green-900">
              There are no bookings in this period.
            </p>
          )}

          {/* Trend Chart Card with Bar / Line Graph Switcher & Animation */}
          <section style={{ animationDelay: '270ms' }} className={`${card} rep-rise`}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-sm font-bold text-green-300">
                  {metric === 'revenue' ? 'Revenue' : 'Bookings'} {byMonth ? 'per month' : 'per day'}
                </h2>
                <p className="text-xs text-green-200">
                  {chartType === 'line'
                    ? 'Hover over points to inspect daily totals'
                    : 'Hover a bar to see the details'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <div className="flex rounded-full bg-green-950/80 border border-green-800 p-0.5 text-xs">
                  {[
                    ['revenue', 'Revenue'],
                    ['bookings', 'Bookings'],
                  ].map(([k, l]) => (
                    <button
                      key={k}
                      onClick={() => setMetric(k)}
                      className={`px-3 py-1 rounded-full transition-colors cursor-pointer ${
                        metric === k
                          ? 'bg-white text-green-950 font-semibold'
                          : 'text-green-200 hover:text-white'
                      }`}
                    >
                      {l}
                    </button>
                  ))}
                </div>

                <div
                  role="group"
                  aria-label="Chart type"
                  className="flex rounded-full bg-green-950/80 border border-green-800 p-0.5 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => setChartType('bar')}
                    title="Bar chart"
                    aria-label="Bar chart"
                    className={`p-1.5 rounded-full transition-all duration-200 cursor-pointer ${
                      chartType === 'bar'
                        ? 'bg-green-500 text-green-950 shadow-xs'
                        : 'text-green-200 hover:text-white'
                    }`}
                  >
                    <BarChart3 size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartType('line')}
                    title="Line graph"
                    aria-label="Line graph"
                    className={`p-1.5 rounded-full transition-all duration-200 cursor-pointer ${
                      chartType === 'line'
                        ? 'bg-green-500 text-green-950 shadow-xs'
                        : 'text-green-200 hover:text-white'
                    }`}
                  >
                    <TrendingUp size={13} />
                  </button>
                </div>
              </div>
            </div>

            {chartType === 'line' ? (
              <ReportLineChart
                key={`line-${from}-${to}-${metric}`}
                trend={trend}
                metric={metric}
                max={max}
                keyLabel={keyLabel}
                showValues={showValues}
              />
            ) : (
              <div
                key={`bar-${from}-${to}-${metric}`}
                className="relative flex items-end gap-1 h-40 border-b border-green-800 pt-3"
              >
                <div className="absolute inset-0 flex flex-col justify-between pointer-events-none pb-5">
                  <div className="border-b border-green-800/50 w-full" />
                  <div className="border-b border-green-800/50 w-full" />
                  <div className="border-b border-green-800/50 w-full" />
                </div>

                {trend.map((t) => {
                  const v = Number(t[metric] || 0)
                  return (
                    <div
                      key={t.key}
                      title={`${keyLabel(t.key)}: ${money(t.revenue)} · ${t.bookings} booking(s)`}
                      className="group relative z-10 flex-1 min-w-0 h-full flex flex-col justify-end items-center gap-1"
                    >
                      {showValues && v > 0 && (
                        <span className="text-[10px] text-green-200 truncate max-w-full">
                          {metric === 'revenue' ? moneyShort(v) : v}
                        </span>
                      )}
                      <div
                        className={`w-full max-w-[28px] rounded-t-md origin-bottom transition-transform duration-500 ease-out will-change-transform ${
                          v === 0
                            ? 'bg-green-900'
                            : 'bg-gradient-to-t from-green-600 to-green-400 group-hover:from-green-500 group-hover:to-green-300'
                        }`}
                        style={{
                          height: v === 0 ? 2 : `${Math.max(4, (v / max) * 80)}%`,
                          transform: readyAnim ? 'scaleY(1)' : 'scaleY(0)',
                        }}
                      />
                    </div>
                  )
                })}
              </div>
            )}

            <div className="flex gap-1 mt-1.5">
              {trend.map((t, i) => (
                <span
                  key={t.key}
                  className="flex-1 min-w-0 text-center text-[10px] text-green-200 truncate"
                >
                  {i % stride === 0 ? keyLabel(t.key) : ''}
                </span>
              ))}
            </div>
          </section>

          {/* Court Pie Chart + Revenue by Court Table */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Section
              title="Court distribution"
              sub="Most booked & highest earning courts"
              className="lg:col-span-5"
              delay={300}
              action={
                <div className="flex rounded-full bg-green-950/80 border border-green-800 p-0.5 text-[11px]">
                  {[
                    ['bookings', 'Bookings'],
                    ['revenue', 'Revenue'],
                  ].map(([k, l]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setPieMetric(k)}
                      className={`px-2.5 py-0.5 rounded-full transition-colors cursor-pointer ${
                        pieMetric === k
                          ? 'bg-white text-green-950 font-semibold'
                          : 'text-green-200 hover:text-white'
                      }`}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              }
            >
              {courtsList.length === 0 ? (
                <Empty>No courts yet.</Empty>
              ) : (
                <CourtPieChart courts={courtsList} metric={pieMetric} animate={readyAnim} />
              )}
            </Section>

            <Section
              title="Revenue by court"
              sub="Paid bookings breakdown"
              className="lg:col-span-7"
              delay={320}
            >
              {courtsList.length === 0 ? (
                <Empty>No courts yet.</Empty>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs sm:text-sm text-left min-w-[460px]">
                    <thead className="text-green-300">
                      <tr>
                        <th className="py-2 pr-3">Court</th>
                        <th className="py-2 pr-3">Bookings</th>
                        <th className="py-2 pr-3">Hours</th>
                        <th className="py-2 pr-3">Revenue</th>
                        <th className="py-2 w-32">Share</th>
                      </tr>
                    </thead>
                    <tbody>
                      {courtsList.map((c) => {
                        const share = totalCourtRevenue ? (c.revenue / totalCourtRevenue) * 100 : 0
                        return (
                          <tr key={c.id} className="border-t border-green-800/80">
                            <td className="py-2 pr-3 font-medium">{c.name}</td>
                            <td className="py-2 pr-3">{c.bookings}</td>
                            <td className="py-2 pr-3">{c.hours}</td>
                            <td className="py-2 pr-3">{money(c.revenue)}</td>
                            <td className="py-2">
                              <div className="flex items-center gap-2">
                                <div className="h-2 flex-1 rounded-full bg-green-950/80 overflow-hidden">
                                  <div
                                    className="h-2 rounded-full bg-green-400 origin-left transition-transform duration-500 ease-out will-change-transform"
                                    style={{
                                      width: `${share}%`,
                                      transform: readyAnim ? 'scaleX(1)' : 'scaleX(0)',
                                    }}
                                  />
                                </div>
                                <span className="text-xs text-green-200 w-9 text-right">
                                  {Math.round(share)}%
                                </span>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Section>
          </section>

          {/* Payment Methods + Booking Status */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Section title="Payment methods" sub="Bookings and money collected" delay={340}>
              {(() => {
                const rawPayments = data?.payments || {}
                const entries = Object.entries(rawPayments)
                const onlineRevenue = entries
                  .filter(([code]) => String(code).toLowerCase() !== 'cash')
                  .reduce((sum, [, p]) => sum + Number(p?.revenue || 0), 0)
                const onlineBookings = entries
                  .filter(([code]) => String(code).toLowerCase() !== 'cash')
                  .reduce((sum, [, p]) => sum + Number(p?.bookings || 0), 0)

                if (entries.length === 0) {
                  return <Empty>No payment data in this period.</Empty>
                }

                return (
                  <div className="space-y-3">
                    {onlineBookings > 0 && (
                      <div className="flex items-center justify-between text-xs bg-green-950/90 border border-green-700/70 rounded-xl px-3 py-2 text-green-200">
                        <span>
                          Online payments subtotal ({onlineBookings} booking(s))
                        </span>
                        <strong className="text-green-300">{money(onlineRevenue)}</strong>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {entries.map(([code, p]) => {
                        const label =
                          p?.label ||
                          (String(code).toLowerCase() === 'gcash'
                            ? 'GCash'
                            : String(code).charAt(0).toUpperCase() + String(code).slice(1))

                        return (
                          <div
                            key={code}
                            className="rounded-xl border border-green-800/80 bg-green-950/60 p-3"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-semibold truncate">{label}</span>
                              <span className="text-[11px] bg-green-900/90 text-green-200 border border-green-800/60 px-2 py-0.5 rounded-full shrink-0">
                                {Number(p?.bookings || 0)} booking(s)
                              </span>
                            </div>
                            <p className="text-lg font-bold text-green-300 mt-1">
                              {money(p?.revenue || 0)}
                            </p>
                            {Number(p?.uncollected || 0) > 0 && (
                              <p className="text-xs text-yellow-200 mt-0.5">
                                {money(p.uncollected)} not yet collected
                              </p>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })()}
            </Section>

            <Section title="Booking status" sub="All bookings by play date in this period" delay={360}>
              <div className="flex flex-wrap gap-2 pt-1">
                {Object.entries(data.statuses).map(([k, n]) => (
                  <span
                    key={k}
                    className={`inline-flex items-center gap-2 text-xs px-3 py-1.5 rounded-full font-semibold capitalize transition-transform duration-300 ${
                      readyAnim ? 'scale-100 opacity-100' : 'scale-90 opacity-0'
                    } ${STATUS_BADGE[k]}`}
                  >
                    {k}
                    <span className="bg-green-950/20 rounded-full px-2 text-[11px]">{n}</span>
                  </span>
                ))}
              </div>
            </Section>
          </section>

          {/* Rentals + Promos */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Section title="Rentals" sub="Paid bookings" delay={380}>
              {data.rentals.length === 0 ? (
                <Empty>No rentals in this period.</Empty>
              ) : (
                <table className="w-full text-xs sm:text-sm text-left">
                  <thead className="text-green-300">
                    <tr>
                      <th className="py-2 pr-3">Item</th>
                      <th className="py-2 pr-3">Quantity</th>
                      <th className="py-2 text-right">Revenue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.rentals.map((r) => (
                      <tr key={r.name} className="border-t border-green-800/80">
                        <td className="py-2 pr-3 font-medium">{r.name}</td>
                        <td className="py-2 pr-3">{r.qty}</td>
                        <td className="py-2 text-right">{money(r.revenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Section>

            <Section title="Promos used" sub="Paid bookings" delay={400}>
              {data.promos.length === 0 ? (
                <Empty>No promos were used in this period.</Empty>
              ) : (
                <table className="w-full text-xs sm:text-sm text-left">
                  <thead className="text-green-300">
                    <tr>
                      <th className="py-2 pr-3">Promo</th>
                      <th className="py-2 pr-3">Uses</th>
                      <th className="py-2 text-right">Discount given</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.promos.map((p) => (
                      <tr key={`${p.code}-${p.name}`} className="border-t border-green-800/80">
                        <td className="py-2 pr-3">
                          <span className="font-medium">{p.name}</span>
                          {p.code && (
                            <span className="ml-2 font-mono text-xs text-green-300">{p.code}</span>
                          )}
                        </td>
                        <td className="py-2 pr-3">{p.uses}</td>
                        <td className="py-2 text-right">{money(p.discount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Section>
          </section>

          {/* Busiest Start Times */}
          <Section
            title="Busiest start times"
            sub="Number of bookings that start at that hour"
            delay={420}
          >
            {busiestList.length === 0 ? (
              <Empty>No bookings in this period.</Empty>
            ) : (
              <div className="space-y-2.5">
                {busiestList.map((b, idx) => (
                  <div key={b.hour} className="flex items-center gap-3 text-xs sm:text-sm">
                    <span className="w-20 shrink-0 text-green-100">{fmtHour(b.hour)}</span>
                    <div className="h-2.5 flex-1 rounded-full bg-green-950/80 overflow-hidden">
                      <div
                        className="h-2.5 rounded-full bg-gradient-to-r from-green-500 to-green-300 origin-left transition-transform duration-500 ease-out will-change-transform"
                        style={{
                          width: `${(b.bookings / maxBusy) * 100}%`,
                          transform: readyAnim ? 'scaleX(1)' : 'scaleX(0)',
                          transitionDelay: `${idx * 40}ms`,
                        }}
                      />
                    </div>
                    <span className="w-8 text-right font-semibold">{b.bookings}</span>
                  </div>
                ))}
              </div>
            )}
          </Section>
        </div>
      )}
    </div>
  )
}