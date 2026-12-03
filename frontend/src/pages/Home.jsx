import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowUpRight,
  Calendar,
  CalendarCheck2,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Hash,
  Hourglass,
  Info,
  Sparkles,
  Tag,
} from 'lucide-react'
import api from '../services/api'
import { useAuth } from '../context/AuthContext'
import LocationMap from '../components/LocationMap'
import { getImageUrl } from '../utils/imageUrl' // o '../../utils/imageUrl' depende sa folder depth

const fmt12 = (t) => {
  const h = Number(t.slice(0, 2))
  return `${h % 12 || 12}:${t.slice(3, 5)} ${h >= 12 ? 'PM' : 'AM'}`
}
const fmtDate = (s) =>
  new Date(`${s}T00:00:00`).toLocaleDateString(undefined, {
    weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
  })
const money = (n) => `₱${Number(n).toFixed(2)}`

const STATUS_BADGE = {
  pending: 'bg-yellow-400 text-green-950 shadow-sm',
  approved: 'bg-green-500 text-green-950 shadow-sm',
  ongoing: 'bg-sky-400 text-green-950 shadow-sm',
}

export default function Home() {
  const { user } = useAuth()
  const [bookings, setBookings] = useState([])
  const [courts, setCourts] = useState([])
  const [promos, setPromos] = useState([])
  const [promoIndex, setPromoIndex] = useState(0)
  const [promoPaused, setPromoPaused] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [venue, setVenue] = useState(null)
  const [copiedRef, setCopiedRef] = useState(false)
  const [copiedPromo, setCopiedPromo] = useState('')

  const now = new Date()
  const firstName = user.full_name.split(' ')[0]

  useEffect(() => {
    Promise.all([
      api.get('/bookings/mine'),
      api.get('/courts'),
      api.get('/settings/location').catch(() => ({ data: null })),
      api.get('/pricing/promos/active').catch(() => ({ data: [] })),
    ])
      .then(([b, c, v, p]) => {
        setBookings(b.data)
        setCourts(c.data)
        setVenue(v.data)
        const list = Array.isArray(p.data) ? p.data : []
        setPromos(list)
        setPromoIndex(0)
      })
      .catch((err) => setError(err.response?.data?.message || 'Failed to load'))
      .finally(() => setLoading(false))
  }, [])

  // Auto-swipe / auto-slide promos every 4 seconds
  useEffect(() => {
    if (promos.length <= 1 || promoPaused) return
    const timer = setInterval(() => {
      setPromoIndex((prev) => (prev + 1) % promos.length)
    }, 4000)
    return () => clearInterval(timer)
  }, [promos.length, promoPaused])

  const copyRef = (e, ref) => {
    e.preventDefault()
    e.stopPropagation()
    navigator.clipboard.writeText(ref)
    setCopiedRef(true)
    setTimeout(() => setCopiedRef(false), 1500)
  }

  const copyPromoCode = (code) => {
    if (!code) return
    navigator.clipboard?.writeText(code).catch(() => {})
    setCopiedPromo(code)
    setTimeout(() => setCopiedPromo(''), 1500)
  }

  const isNotStarted = (b) => new Date(`${b.booking_date}T${b.start_time}:00`) > now
  const isOngoing = (b) =>
    b.status === 'approved' &&
    new Date(`${b.booking_date}T${b.start_time}:00`) <= now &&
    new Date(`${b.booking_date}T${b.end_time}:00`) > now

  const upcomingApproved = bookings.filter((b) => b.status === 'approved' && isNotStarted(b))
  const pendingCount = bookings.filter((b) => b.status === 'pending').length
  const completedCount = bookings.filter((b) => b.status === 'completed').length

  const next = bookings
    .filter(
      (b) =>
        b.status === 'pending' ||
        isOngoing(b) ||
        (b.status === 'approved' && isNotStarted(b))
    )
    .sort(
      (a, b) =>
        a.booking_date.localeCompare(b.booking_date) || a.start_time.localeCompare(b.start_time)
    )[0]

  const nextPhase = next ? (isOngoing(next) ? 'ongoing' : next.status) : null

  const nextHint = () => {
    if (!next) return ''
    if (nextPhase === 'ongoing') {
      return 'Your session is currently in progress. Have a great game!'
    }
    if (nextPhase === 'pending') {
      return next.payment_method === 'cash'
        ? 'Waiting for admin approval. You will pay at the venue upon arrival.'
        : 'Waiting for admin to verify your payment and approve your slot.'
    }
    return next.payment_method === 'cash' && next.payment_status === 'unpaid'
      ? `Confirmed! Please prepare ${money(next.total_amount)} for cash payment at the venue.`
      : 'Confirmed! Present your QR pass or reference number at the front desk when you arrive.'
  }

  const stats = [
    {
      label: 'Pending',
      sub: 'Awaiting approval',
      value: pendingCount,
      icon: Hourglass,
      pulse: pendingCount > 0,
      cardCls: 'bg-green-900 hover:bg-green-800/95 border-green-500/30 hover:border-green-400/70',
      labelCls: 'text-green-300/80',
      subCls: 'text-green-200/75',
      iconBoxCls: 'bg-green-950 border-green-500/30 group-hover:border-green-400/60',
      accent: 'text-yellow-400',
      to: '/reservations?tab=pending',
    },
    {
      label: 'Upcoming',
      sub: 'Confirmed sessions',
      value: upcomingApproved.length,
      icon: CalendarCheck2,
      pulse: false,
      cardCls: 'bg-green-900 hover:bg-green-800/95 border-green-500/30 hover:border-green-400/70',
      labelCls: 'text-green-300/80',
      subCls: 'text-green-200/75',
      iconBoxCls: 'bg-green-950 border-green-500/30 group-hover:border-green-400/60',
      accent: 'text-green-400',
      to: '/reservations?tab=approved',
    },
    {
      label: 'Completed',
      sub: 'Past games played',
      value: completedCount,
      icon: CheckCircle2,
      pulse: false,
      cardCls: 'bg-green-900 hover:bg-green-800/95 border-green-500/30 hover:border-green-400/70',
      labelCls: 'text-green-300/80',
      subCls: 'text-green-200/75',
      iconBoxCls: 'bg-green-950 border-green-500/30 group-hover:border-green-400/60',
      accent: 'text-emerald-300',
      to: '/history?tab=completed',
    },
  ]

  const availableCourts = courts.filter((c) => c.status === 'available').slice(0, 3)

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-8">
      {/* Welcome Banner */}
      <section className="bg-green-900 text-white border border-green-500/30 rounded-2xl p-6 sm:p-8 shadow-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-green-300 mb-1">
            Player Dashboard
          </p>
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight">Hi, {firstName}!</h1>
          <p className="text-green-100/85 text-sm sm:text-base mt-1">
            Ready for your next pickleball session? Check your schedule or reserve a court below.
          </p>
        </div>
        <Link
          to="/book"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-green-500 hover:bg-green-400 text-green-950 font-bold text-base px-6 py-3.5 transition shadow-sm shrink-0"
        >
          Book a court
          <ArrowUpRight size={18} />
        </Link>
      </section>

      {error && (
        <p className="bg-red-100 text-red-700 border border-red-300 p-4 rounded-xl text-base">
          {error}
        </p>
      )}

      {/* Loading Skeletons */}
      {loading && (
        <div className="space-y-6 animate-pulse">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-28 bg-green-900/80 border border-green-800 rounded-2xl" />
            ))}
          </div>
          <div className="h-44 bg-green-900/80 border border-green-800 rounded-2xl" />
          <div className="h-80 bg-green-900/80 border border-green-800 rounded-2xl" />
        </div>
      )}

      {!loading && !error && (
        <>
          {/* Clickable Stats Strip */}
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {stats.map((s) => {
              const Icon = s.icon
              return (
                <Link
                  key={s.label}
                  to={s.to}
                  className={`group text-white border rounded-2xl p-5 sm:p-6 flex items-center justify-between shadow-lg hover:-translate-y-0.5 transition cursor-pointer ${s.cardCls}`}
                >
                  <div>
                    <p className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 ${s.labelCls}`}>
                      {s.pulse && (
                        <span className="h-2 w-2 rounded-full bg-yellow-300 animate-pulse" />
                      )}
                      {s.label}
                      <ArrowUpRight
                        size={13}
                        className="opacity-0 group-hover:opacity-100 transition-opacity"
                      />
                    </p>
                    <p className="text-3xl sm:text-4xl font-bold text-white mt-1">{s.value}</p>
                    <p className={`text-xs mt-1 ${s.subCls}`}>{s.sub}</p>
                  </div>
                  <div className={`h-12 w-12 rounded-2xl border flex items-center justify-center transition ${s.iconBoxCls}`}>
                    <Icon size={24} className={s.accent} />
                  </div>
                </Link>
              )
            })}
          </section>

          {/* Auto-Swiping Active Promo Carousel */}
          {promos.length > 0 && (
            <section
              onMouseEnter={() => setPromoPaused(true)}
              onMouseLeave={() => setPromoPaused(false)}
              className="bg-green-900 text-white border border-green-500/30 rounded-2xl p-5 sm:p-6 shadow-xl space-y-4 overflow-hidden"
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                    Special Offers
                  </p>
                  <h2 className="text-xl font-bold text-white tracking-tight">
                    Active Promos
                  </h2>
                </div>

                {promos.length > 1 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setPromoIndex((prev) => (prev - 1 + promos.length) % promos.length)
                      }
                      aria-label="Previous promo"
                      className="h-8 w-8 rounded-xl bg-green-950 border border-green-700 hover:border-green-400 flex items-center justify-center text-green-200 transition cursor-pointer"
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPromoIndex((prev) => (prev + 1) % promos.length)}
                      aria-label="Next promo"
                      className="h-8 w-8 rounded-xl bg-green-950 border border-green-700 hover:border-green-400 flex items-center justify-center text-green-200 transition cursor-pointer"
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                )}
              </div>

              {/* Sliding Track */}
              <div className="overflow-hidden rounded-2xl">
                <div
                  className="flex transition-transform duration-500 ease-out"
                  style={{ transform: `translateX(-${promoIndex * 100}%)` }}
                >
                  {promos.map((p) => {
                    const discountText =
                      p.discount_type === 'percentage'
                        ? `${Number(p.discount_value)}% OFF`
                        : `${money(p.discount_value)} OFF`
                    const isCopied = copiedPromo === p.code

                    return (
                      <div key={p.id || p.code} className="w-full shrink-0 px-0.5">
                        <div className="bg-gradient-to-r from-green-950 via-green-950/95 to-emerald-950 border border-amber-400/40 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div className="space-y-2 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold bg-amber-400 text-green-950 px-3 py-1 rounded-full">
                                <Tag size={12} /> {discountText}
                              </span>
                              {p.end_date && (
                                <span className="text-xs text-green-300/85">
                                  Valid until {fmtDate(p.end_date)}
                                </span>
                              )}
                            </div>

                            <h3 className="text-lg sm:text-2xl font-bold text-white truncate">
                              {p.name || p.code}
                            </h3>
                            <p className="text-xs sm:text-sm text-green-200/85">
                              Apply promo code{' '}
                              <span className="font-mono font-bold text-green-300">{p.code}</span>{' '}
                              at checkout to claim this discount.
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => copyPromoCode(p.code)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-green-500/50 bg-green-900 hover:bg-green-800 text-green-100 text-xs sm:text-sm font-semibold px-4 py-2.5 transition cursor-pointer"
                            >
                              {isCopied ? (
                                <>
                                  <Check size={14} className="text-green-400" />
                                  Copied!
                                </>
                              ) : (
                                <>
                                  <Copy size={14} />
                                  {p.code}
                                </>
                              )}
                            </button>

                            <Link
                              to="/book"
                              className="inline-flex items-center gap-1.5 rounded-xl bg-green-500 hover:bg-green-400 text-green-950 text-xs sm:text-sm font-bold px-4 py-2.5 transition shadow-sm"
                            >
                              Book Now
                              <ArrowUpRight size={15} />
                            </Link>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Dots Indicator */}
              {promos.length > 1 && (
                <div className="flex items-center justify-center gap-1.5 pt-1">
                  {promos.map((p, idx) => (
                    <button
                      key={p.id || idx}
                      type="button"
                      onClick={() => setPromoIndex(idx)}
                      aria-label={`Slide ${idx + 1}`}
                      className={`h-2 rounded-full transition-all cursor-pointer ${
                        idx === promoIndex
                          ? 'w-6 bg-amber-400'
                          : 'w-2 bg-green-700 hover:bg-green-500'
                      }`}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Current / Next Reservation Card */}
          <section className="bg-green-900 text-white border border-green-500/30 rounded-2xl p-5 sm:p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-green-300/80">
                  {nextPhase === 'ongoing'
                    ? 'Happening Now'
                    : nextPhase === 'pending'
                    ? 'Awaiting Approval'
                    : 'Up Next'}
                </p>
                <h2 className="text-xl font-bold text-white tracking-tight">
                  {nextPhase === 'ongoing'
                    ? 'Your current session'
                    : nextPhase === 'pending'
                    ? 'Your pending reservation'
                    : 'Your next reservation'}
                </h2>
              </div>
              <Link
                to={nextPhase === 'ongoing' ? '/history?tab=ongoing' : '/reservations'}
                className="inline-flex items-center gap-1 text-sm font-semibold text-green-300 hover:text-white transition"
              >
                View all
                <ArrowUpRight size={15} />
              </Link>
            </div>

            {next ? (
              <Link
                to={nextPhase === 'ongoing' ? '/history?tab=ongoing' : '/reservations'}
                className="group block bg-green-950/75 hover:bg-green-950 border border-green-500/20 hover:border-green-400/60 rounded-xl p-4 sm:p-5 transition cursor-pointer space-y-3.5"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <p className="text-xl font-bold text-white group-hover:text-green-300 transition">
                        {next.court_name}
                      </p>
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs px-3 py-1 rounded-full font-bold capitalize ${STATUS_BADGE[nextPhase]}`}
                      >
                        {nextPhase === 'ongoing' && (
                          <span className="h-1.5 w-1.5 rounded-full bg-green-950 animate-ping" />
                        )}
                        {nextPhase}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-green-100">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar size={14} className="text-green-400" />
                        {fmtDate(next.booking_date)}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Clock size={14} className="text-green-400" />
                        {fmt12(next.start_time)} – {fmt12(next.end_time)}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => copyRef(e, next.reference_no)}
                        title="Copy reference number"
                        className="inline-flex items-center gap-1 font-mono text-xs bg-green-900/90 hover:bg-green-800 border border-green-500/30 text-green-300 rounded-md px-2 py-0.5 transition cursor-pointer"
                      >
                        <Hash size={12} className="text-green-400" />
                        <span>{next.reference_no}</span>
                        {copiedRef ? (
                          <Check size={12} className="text-green-400" />
                        ) : (
                          <Copy size={11} className="text-green-400/75" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between md:justify-end gap-4 pt-3 md:pt-0 border-t md:border-t-0 border-green-500/20">
                    <div className="md:text-right">
                      <p className="text-xs uppercase tracking-wider text-green-300/75">Total</p>
                      <p className="text-xl font-bold text-green-300">{money(next.total_amount)}</p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-xl border border-green-500/40 group-hover:bg-green-800 text-green-50 text-sm font-semibold px-4 py-2.5 transition">
                      Details
                      <ArrowUpRight size={15} />
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-xs text-green-200/90 bg-green-900/60 border border-green-500/20 rounded-lg px-3 py-2">
                  <Info size={14} className="text-green-400 shrink-0" />
                  <span>{nextHint()}</span>
                </div>
              </Link>
            ) : (
              <Link
                to="/book"
                className="group bg-green-950/60 hover:bg-green-950 border border-green-500/20 hover:border-green-400/60 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition cursor-pointer"
              >
                <p className="text-green-100/85 text-sm sm:text-base">
                  You have no upcoming reservations scheduled.
                </p>
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-green-300 group-hover:text-green-200 shrink-0">
                  Reserve a court now
                  <ArrowUpRight size={16} />
                </span>
              </Link>
            )}
          </section>

          {/* Clickable Available Courts Preview */}
          {availableCourts.length > 0 && (
            <section className="bg-green-900 text-white border border-green-500/30 rounded-2xl p-5 sm:p-6 shadow-xl space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-green-300/80">
                    Quick Reserve
                  </p>
                  <h2 className="text-xl font-bold text-white tracking-tight">
                    Available courts
                  </h2>
                </div>
                <Link
                  to="/book"
                  className="inline-flex items-center gap-1 text-sm font-semibold text-green-300 hover:text-white transition"
                >
                  See all courts
                  <ArrowUpRight size={15} />
                </Link>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {availableCourts.map((c) => {
                  const amenityList = c.amenities
                    ? c.amenities.split(',').map((item) => item.trim()).filter(Boolean)
                    : []
                  return (
                    <Link
                      key={c.id}
                      to={`/book/${c.id}`}
                      className="group bg-green-950/75 hover:bg-green-950 text-white border border-green-500/20 hover:border-green-400/70 rounded-xl overflow-hidden flex flex-col hover:-translate-y-0.5 transition cursor-pointer"
                    >
                      <div className="relative h-48 bg-green-950 border-b border-green-500/20 overflow-hidden">
                        {c.image ? (
                          <img
                            src={getImageUrl(c.image)}
                            alt={c.name}
                            className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div className="h-full flex items-center justify-center text-green-300/60 text-sm">
                            No image
                          </div>
                        )}
                        <span className="absolute top-3 right-3 text-xs font-bold px-3 py-1 rounded-full bg-green-500 text-green-950 shadow-sm">
                          Available
                        </span>
                      </div>

                      <div className="p-5 flex-1 flex flex-col">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-xl font-bold text-white group-hover:text-green-300 tracking-tight transition">
                            {c.name}
                          </h3>
                          {c.category && (
                            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-green-900 text-green-200 border border-green-500/30 shrink-0">
                              {c.category}
                            </span>
                          )}
                        </div>

                        {amenityList.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                            {amenityList.slice(0, 2).map((item, idx) => (
                              <span
                                key={idx}
                                className="inline-flex items-center gap-1 text-[11px] bg-green-900/80 border border-green-500/25 text-green-200 rounded-md px-2 py-0.5"
                              >
                                <Sparkles size={10} className="text-green-400 shrink-0" />
                                {item}
                              </span>
                            ))}
                            {amenityList.length > 2 && (
                              <span className="text-[11px] text-green-300/80 font-medium px-1">
                                +{amenityList.length - 2} more
                              </span>
                            )}
                          </div>
                        )}

                        <div className="mt-auto pt-4 border-t border-green-500/25 flex items-center justify-between gap-3">
                          <div>
                            <span className="text-xl font-bold text-white">
                              {money(c.hourly_rate)}
                            </span>
                            <span className="text-xs text-green-200/80"> / hour</span>
                          </div>
                          <span className="inline-flex items-center gap-1.5 bg-green-500 group-hover:bg-green-400 text-green-950 font-bold text-sm rounded-xl px-4 py-2.5 transition shadow-sm">
                            Book Now
                            <ArrowUpRight size={16} />
                          </span>
                        </div>
                      </div>
                    </Link>
                  )
                })}
              </div>
            </section>
          )}

          {/* Venue Location & Google Maps */}
          <LocationMap location={venue} />
        </>
      )}
    </div>
  )
}