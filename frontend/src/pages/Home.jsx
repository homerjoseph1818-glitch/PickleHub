import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../services/api'
import { useAuth } from '../context/AuthContext'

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
  pending: 'bg-yellow-400 text-green-950',
  approved: 'bg-green-500 text-green-950',
}

export default function Home() {
  const { user } = useAuth()
  const [bookings, setBookings] = useState([])
  const [courts, setCourts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const today = new Date().toLocaleDateString('en-CA')
  const firstName = user.full_name.split(' ')[0]

  useEffect(() => {
    Promise.all([api.get('/bookings/mine'), api.get('/courts')])
      .then(([b, c]) => {
        setBookings(b.data)
        setCourts(c.data)
      })
      .catch((err) => setError(err.response?.data?.message || 'Failed to load'))
      .finally(() => setLoading(false))
  }, [])

  const upcoming = bookings
    .filter((b) => ['pending', 'approved'].includes(b.status) && b.booking_date >= today)
    .sort(
      (a, b) =>
        a.booking_date.localeCompare(b.booking_date) || a.start_time.localeCompare(b.start_time)
    )
  const next = upcoming[0]

  const stats = [
    { label: 'Pending', value: bookings.filter((b) => b.status === 'pending').length },
    {
      label: 'Upcoming',
      value: bookings.filter((b) => b.status === 'approved' && b.booking_date >= today).length,
    },
    { label: 'Completed', value: bookings.filter((b) => b.status === 'completed').length },
  ]

  const availableCourts = courts.filter((c) => c.status === 'available').slice(0, 3)

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* welcome */}
      <section className="bg-green-900 text-white rounded-2xl p-6 sm:p-8 shadow-lg flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold">Hi, {firstName}!</h1>
          <p className="text-green-200 mt-1">Ready for your next game?</p>
        </div>
        <Link
          to="/book"
          className="text-center rounded-lg bg-green-500 hover:bg-green-400 text-green-950 font-semibold px-6 py-3 transition"
        >
          Book a court
        </Link>
      </section>

      {error && (
        <p className="bg-red-100 text-red-700 border border-red-300 p-3 rounded-lg">{error}</p>
      )}
      {loading && <p className="text-green-900">Loading...</p>}

      {!loading && !error && (
        <>
          {/* stats */}
          <section className="grid grid-cols-3 gap-3 sm:gap-4">
            {stats.map((s) => (
              <div
                key={s.label}
                className="bg-green-900 text-white border border-green-800 rounded-2xl p-4 text-center"
              >
                <p className="text-3xl font-bold text-green-300">{s.value}</p>
                <p className="text-xs sm:text-sm text-green-200">{s.label}</p>
              </div>
            ))}
          </section>

          {/* next reservation */}
          <section className="bg-green-900 text-white border border-green-800 rounded-2xl p-4 sm:p-6">
            <div className="flex items-center justify-between gap-3 mb-3">
              <h2 className="text-lg font-bold text-green-300">Your next reservation</h2>
              <Link to="/reservations" className="text-sm text-green-200 hover:underline">
                View all
              </Link>
            </div>

            {next ? (
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xl font-bold">{next.court_name}</p>
                  <p className="text-green-100">
                    {fmtDate(next.booking_date)} · {fmt12(next.start_time)} - {fmt12(next.end_time)}
                  </p>
                  <p className="font-mono text-xs text-green-300">{next.reference_no}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-semibold text-green-300">{money(next.total_amount)}</span>
                  <span
                    className={`text-xs px-3 py-1 rounded-full font-semibold capitalize ${STATUS_BADGE[next.status]}`}
                  >
                    {next.status}
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-green-200 text-sm">
                You have no upcoming reservations.{' '}
                <Link to="/book" className="text-green-300 underline">
                  Book a court
                </Link>
              </p>
            )}
          </section>

          {/* courts preview */}
          {availableCourts.length > 0 && (
            <section>
              <div className="flex items-center justify-between gap-3 mb-3">
                <h2 className="text-lg font-bold text-green-950">Available courts</h2>
                <Link to="/book" className="text-sm text-green-900 hover:underline">
                  See all courts
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {availableCourts.map((c) => (
                  <div
                    key={c.id}
                    className="bg-green-900 text-white border border-green-800 rounded-2xl overflow-hidden flex flex-col"
                  >
                    {c.image ? (
                      <img src={`/uploads/${c.image}`} alt={c.name} className="h-36 w-full object-cover" />
                    ) : (
                      <div className="h-36 bg-green-800 flex items-center justify-center text-green-300">
                        No image
                      </div>
                    )}
                    <div className="p-4 flex-1 flex flex-col gap-1">
                      <h3 className="font-bold">{c.name}</h3>
                      {c.category && <p className="text-sm text-green-300">{c.category}</p>}
                      <p className="font-bold text-green-300 mt-auto pt-2">
                        {money(c.hourly_rate)}
                        <span className="text-sm font-normal text-green-200"> / hour</span>
                      </p>
                      <Link
                        to={`/book/${c.id}`}
                        className="mt-2 block text-center bg-green-500 hover:bg-green-400 text-green-950 font-semibold rounded-lg py-2 transition"
                      >
                        Book Now
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  )
}