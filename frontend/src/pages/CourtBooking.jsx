import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../services/api'

const STATUS = {
  available: { label: 'Available', cls: 'bg-green-500 text-green-950' },
  unavailable: { label: 'Unavailable', cls: 'bg-red-500 text-white' },
  maintenance: { label: 'Under Maintenance', cls: 'bg-yellow-400 text-green-950' },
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
    return c.name.toLowerCase().includes(q) || (c.category || '').toLowerCase().includes(q)
  })

  return (
    <div className="max-w-6xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold text-green-950">Court Booking</h1>
        <p className="text-gray-600 text-sm">Choose a court to reserve</p>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-6">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search courts"
          className="w-full sm:max-w-xs rounded-lg p-2.5 text-base bg-white border border-green-300 focus:outline-none focus:border-green-600"
        />
        <label className="flex items-center gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={onlyAvailable}
            onChange={(e) => setOnlyAvailable(e.target.checked)}
            className="h-5 w-5 accent-green-600"
          />
          <span className="text-sm">Available only</span>
        </label>
      </div>

      {error && (
        <p className="bg-red-100 text-red-700 border border-red-300 p-3 rounded-lg mb-4">{error}</p>
      )}
      {loading && <p className="text-green-900">Loading...</p>}
      {!loading && !error && filtered.length === 0 && (
        <p className="text-green-900">No courts found.</p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {filtered.map((c) => {
          const st = STATUS[c.status]
          return (
            <div
              key={c.id}
              className="bg-green-900 text-white border border-green-800 rounded-2xl overflow-hidden flex flex-col shadow-lg"
            >
              <div className="relative">
                {c.image ? (
                  <img src={`/uploads/${c.image}`} alt={c.name} className="h-44 w-full object-cover" />
                ) : (
                  <div className="h-44 bg-green-800 flex items-center justify-center text-green-300">
                    No image
                  </div>
                )}
                <span
                  className={`absolute top-3 right-3 text-xs font-semibold px-2.5 py-1 rounded-full ${st.cls}`}
                >
                  {st.label}
                </span>
              </div>

              <div className="p-4 flex-1 flex flex-col gap-1.5">
                <h2 className="text-lg font-bold">{c.name}</h2>
                {c.category && <p className="text-sm text-green-300">{c.category}</p>}
                {c.description && (
                  <p className="text-sm text-green-50 line-clamp-2">{c.description}</p>
                )}
                {c.amenities && <p className="text-xs text-green-200">Amenities: {c.amenities}</p>}
                <p className="text-xl font-bold text-green-300 mt-auto pt-3">
                  ₱{Number(c.hourly_rate).toFixed(2)}
                  <span className="text-sm font-normal text-green-200"> / hour</span>
                </p>

                {c.status === 'available' ? (
                  <Link
                    to={`/book/${c.id}`}
                    className="mt-3 block text-center bg-green-500 hover:bg-green-400 text-green-950 font-semibold rounded-lg py-2.5 transition"
                  >
                    Book Now
                  </Link>
                ) : (
                  <div className="mt-3 text-center border border-green-700 text-green-300 rounded-lg py-2.5 cursor-not-allowed">
                    {c.status === 'maintenance' ? 'Under maintenance' : 'Not available'}
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}