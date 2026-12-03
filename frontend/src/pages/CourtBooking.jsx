import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Search, SlidersHorizontal, ArrowUpRight, Flame } from 'lucide-react'
import api from '../services/api'
import { getImageUrl } from '../utils/imageUrl' // o '../../utils/imageUrl' depende sa folder depth

const STATUS = {
  available: { label: 'Available', cls: 'bg-green-500 text-green-950 shadow-sm' },
  unavailable: { label: 'Unavailable', cls: 'bg-red-500 text-white shadow-sm' },
  maintenance: { label: 'Under Maintenance', cls: 'bg-yellow-400 text-green-950 shadow-sm' },
}

const fmt12 = (t) => {
  if (!t) return ''
  const h = Number(t.slice(0, 2)) % 24
  return `${h % 12 || 12}:${t.slice(3, 5)} ${h >= 12 ? 'PM' : 'AM'}`
}

export default function CourtBooking() {
  const [courts, setCourts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [onlyAvailable, setOnlyAvailable] = useState(false)

  useEffect(() => {
    api
      .get('/courts')
      .then(({ data }) => setCourts(data))
      .catch((err) => setError(err.response?.data?.message || 'Failed to load courts'))
      .finally(() => setLoading(false))
  }, [])

  const q = search.toLowerCase()
  const filtered = courts.filter((c) => {
    if (onlyAvailable && c.status !== 'available') return false
    return (
      c.name.toLowerCase().includes(q) ||
      (c.category || '').toLowerCase().includes(q) ||
      (c.amenities || '').toLowerCase().includes(q)
    )
  })

  return (
    <div className="max-w-7xl mx-auto">
      {/* Header & Search/Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 mb-8">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-green-950/75 mb-1">
            Reservations
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold text-green-950 tracking-tight">
            Court Booking
          </h1>
          <p className="text-green-950/100 text-base mt-1">
            Choose an available pickleball court to view live time slots
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 sm:w-72">
            <Search
              size={18}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-green-300"
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search courts or amenities..."
              className="w-full rounded-xl pl-11 pr-4 py-3 text-base bg-green-900 text-white placeholder-green-300/70 border border-green-500/30 shadow-sm focus:outline-none focus:border-green-400 transition"
            />
          </div>

          <label className="inline-flex items-center gap-2.5 bg-green-900 text-white border border-green-500/30 px-5 py-3 rounded-xl shadow-sm cursor-pointer select-none hover:bg-green-800/90 transition">
            <input
              type="checkbox"
              checked={onlyAvailable}
              onChange={(e) => setOnlyAvailable(e.target.checked)}
              className="h-4 w-4 rounded accent-green-500 cursor-pointer"
            />
            <span className="text-base font-medium text-green-100 flex items-center gap-2">
              <SlidersHorizontal size={16} className="text-green-400" />
              Available only
            </span>
          </label>
        </div>
      </div>

      {error && (
        <p className="bg-red-100 text-red-700 border border-red-300 p-4 rounded-xl mb-5 text-base">
          {error}
        </p>
      )}
      {loading && <p className="text-green-950 font-medium text-base">Loading...</p>}
      {!loading && !error && filtered.length === 0 && (
        <div className="bg-green-900 text-white border border-green-500/30 rounded-2xl p-10 text-center shadow-md">
          <p className="text-lg font-semibold text-green-100">No courts found.</p>
          <p className="text-sm text-green-300/80 mt-1">
            Try adjusting your search or unchecking "Available only".
          </p>
        </div>
      )}

      {/* Courts Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filtered.map((c) => {
          const st = STATUS[c.status] || STATUS.available
          const hasPeak = c.peak_hourly_rate !== null && c.peak_hourly_rate !== undefined
          const amenityTags = c.amenities
            ? c.amenities.split(',').map((item) => item.trim()).filter(Boolean)
            : []

          return (
            <div
              key={c.id}
              className="bg-green-900 text-white border border-green-500/30 hover:border-green-400/70 rounded-2xl overflow-hidden flex flex-col shadow-xl transition"
            >
              {/* Full-Bleed Image */}
              <div className="relative h-56 bg-green-950 border-b border-green-500/20">
                {c.image ? (
                  <img
                    src={getImageUrl(c.image)}
                    alt={c.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="h-full flex items-center justify-center text-green-300/60 text-base">
                    No image
                  </div>
                )}
                <span
                  className={`absolute top-3.5 right-3.5 text-xs font-bold px-3.5 py-1.5 rounded-full ${st.cls}`}
                >
                  {st.label}
                </span>
              </div>

              {/* Spacious Card Body */}
              <div className="p-6 flex-1 flex flex-col">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                    {c.name}
                  </h2>
                  {c.category && (
                    <span className="text-xs font-semibold px-3 py-1 rounded-full bg-green-950 text-green-200 border border-green-500/30 shrink-0">
                      {c.category}
                    </span>
                  )}
                </div>

                {c.description && (
                  <p className="text-base text-green-100/85 line-clamp-2 mt-2.5 leading-relaxed">
                    {c.description}
                  </p>
                )}

                {amenityTags.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-4">
                    {amenityTags.map((tag, index) => (
                      <span
                        key={index}
                        className="text-xs sm:text-sm font-medium bg-green-950/90 text-green-200 border border-green-500/30 px-3 py-1 rounded-full"
                      >
                        <span className="text-green-400 mr-1">#</span>
                        {tag}
                      </span>
                    ))}
                  </div>
                )}

                {hasPeak && (
                  <div className="mt-4 inline-flex items-center gap-1.5 self-start bg-amber-400/15 border border-amber-400/35 text-amber-200 rounded-xl px-3 py-1.5 text-xs font-medium">
                    <Flame size={13} className="text-amber-300 shrink-0" />
                    <span>
                      Peak: <strong className="text-amber-300">₱{Number(c.peak_hourly_rate).toFixed(2)}/hr</strong> ({fmt12(c.peak_start_time)} – {fmt12(c.peak_end_time)})
                    </span>
                  </div>
                )}

                {/* Bottom Price & Action Bar */}
                <div className="mt-auto pt-5 border-t border-green-500/25 flex items-center justify-between gap-4">
                  <div>
                    <span className="text-xl sm:text-2xl font-bold text-white">
                      ₱{Number(c.hourly_rate).toFixed(2)}
                    </span>
                    <span className="text-sm text-green-200/80"> / hour</span>
                  </div>

                  {c.status === 'available' ? (
                    <Link
                      to={`/book/${c.id}`}
                      className="inline-flex items-center gap-1.5 bg-green-500 hover:bg-green-400 text-green-950 font-bold text-base rounded-xl px-5 py-2.5 transition shadow-sm"
                    >
                      Book Now
                      <ArrowUpRight size={18} />
                    </Link>
                  ) : (
                    <div className="border border-green-500/30 text-green-300/70 text-sm font-semibold rounded-xl px-4 py-2.5 cursor-not-allowed">
                      {c.status === 'maintenance' ? 'Under maintenance' : 'Not available'}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}