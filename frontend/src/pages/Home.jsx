import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowUpRight, Calendar, CalendarCheck2, CheckCircle2, Clock,
  Hash, Hourglass, Sparkles,
} from 'lucide-react'
import api from '../services/api'
import { useAuth } from '../context/AuthContext'
import LocationMap from '../components/LocationMap'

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
}

export default function Home() {
  const { user } = useAuth()
  const [bookings, setBookings] = useState([])
  const [courts, setCourts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [venue, setVenue] = useState(null)

  const now = new Date()
  const firstName = user.full_name.split(' ')[0]

  useEffect(() => {
    Promise.all([
      api.get('/bookings/mine'),
      api.get('/courts'),
      api.get('/settings/location').catch(() => ({ data: null })),
    ])
      .then(([b, c, v]) => {
        setBookings(b.data)
        setCourts(c.data)
        setVenue(v.data)
      })
      .catch((err) => setError(err.response?.data?.message || 'Failed to load'))
      .finally(() => setLoading(false))
  }, [])

  // Tugma sa My Reservations: hindi pa nag-i-start ang oras (para hindi maisama ang ongoing sa Booking History)
  const isNotStarted = (b) => new Date(`${b.booking_date}T${b.start_time}:00`) > now

  const upcomingApproved = bookings.filter((b) => b.status === 'approved' && isNotStarted(b))

  const next = bookings
    .filter(
      (b) =>
        b.status === 'pending' ||
        (b.status === 'approved' && isNotStarted(b))
    )
    .sort(
      (a, b) =>
        a.booking_date.localeCompare(b.booking_date) || a.start_time.localeCompare(b.start_time)
    )[0]

  const stats = [
    {
      label: 'Pending',
      value: bookings.filter((b) => b.status === 'pending').length,
      icon: Hourglass,
      accent: 'text-yellow-400',
      to: '/reservations?tab=pending',
    },
    {
      label: 'Upcoming',
      value: upcomingApproved.length,
      icon: CalendarCheck2,
      accent: 'text-green-400',
      to: '/reservations?tab=approved',
    },
    {
      label: 'Completed',
      value: bookings.filter((b) => b.status === 'completed').length,
      icon: CheckCircle2,
      accent: 'text-emerald-300',
      to: '/history?tab=completed',
    },
  ]

  const availableCourts = courts.filter((c) => c.status === 'available').slice(0, 3)

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Welcome Banner */}
      <section className="bg-green-900 text-white border border-green-500/30 rounded-2xl p-6 sm:p-8 shadow-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-green-300 mb-1">
            Dashboard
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
      {loading && <p className="text-green-950 font-medium text-base">Loading...</p>}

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
                  className="group bg-green-900 hover:bg-green-800/95 text-white border border-green-500/30 hover:border-green-400/70 rounded-2xl p-5 sm:p-6 flex items-center justify-between shadow-lg transition cursor-pointer"
                >
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-green-300/80 flex items-center gap-1">
                      {s.label}
                      <ArrowUpRight
                        size={13}
                        className="opacity-0 group-hover:opacity-100 transition-opacity text-green-300"
                      />
                    </p>
                    <p className="text-3xl sm:text-4xl font-bold text-white mt-1">{s.value}</p>
                  </div>
                  <div className="h-12 w-12 rounded-2xl bg-green-950 border border-green-500/30 group-hover:border-green-400/60 flex items-center justify-center transition">
                    <Icon size={24} className={s.accent} />
                  </div>
                </Link>
              )
            })}
          </section>

          {/* Next Reservation Card */}
          <section className="bg-green-900 text-white border border-green-500/30 rounded-2xl p-5 sm:p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-green-300/80">
                  Up Next
                </p>
                <h2 className="text-xl font-bold text-white tracking-tight">
                  Your next reservation
                </h2>
              </div>
              <Link
                to="/reservations"
                className="inline-flex items-center gap-1 text-sm font-semibold text-green-300 hover:text-white transition"
              >
                View all
                <ArrowUpRight size={15} />
              </Link>
            </div>

            {next ? (
              <Link
                to="/reservations"
                className="group block bg-green-950/75 hover:bg-green-950 border border-green-500/20 hover:border-green-400/60 rounded-xl p-4 sm:p-5 transition cursor-pointer"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <p className="text-xl font-bold text-white group-hover:text-green-300 transition">
                        {next.court_name}
                      </p>
                      <span
                        className={`text-xs px-3 py-1 rounded-full font-bold capitalize ${STATUS_BADGE[next.status]}`}
                      >
                        {next.status}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-green-100">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar size={14} className="text-green-400" />
                        {fmtDate(next.booking_date)}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Clock size={14} className="text-green-400" />
                        {fmt12(next.start_time)} – {fmt12(next.end_time)}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-xs text-green-300">
                        <Hash size={13} className="text-green-400" />
                        {next.reference_no}
                      </span>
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
            <section className="space-y-4">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-green-950/75">
                    Quick Reserve
                  </p>
                  <h2 className="text-2xl font-bold text-green-950 tracking-tight">
                    Available courts
                  </h2>
                </div>
                <Link
                  to="/book"
                  className="inline-flex items-center gap-1 text-sm font-bold text-green-950 hover:underline"
                >
                  See all courts
                  <ArrowUpRight size={16} />
                </Link>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {availableCourts.map((c) => (
                  <Link
                    key={c.id}
                    to={`/book/${c.id}`}
                    className="group bg-green-900 text-white border border-green-500/30 hover:border-green-400/80 rounded-2xl overflow-hidden flex flex-col shadow-xl hover:-translate-y-0.5 transition cursor-pointer"
                  >
                    <div className="relative h-48 bg-green-950 border-b border-green-500/20 overflow-hidden">
                      {c.image ? (
                        <img
                          src={`/uploads/${c.image}`}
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
                          <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-green-950 text-green-200 border border-green-500/30 shrink-0">
                            {c.category}
                          </span>
                        )}
                      </div>

                      {c.amenities && (
                        <p className="inline-flex items-center gap-1.5 text-xs text-green-200/80 mt-2 truncate">
                          <Sparkles size={12} className="text-green-400 shrink-0" />
                          {c.amenities}
                        </p>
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
                ))}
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