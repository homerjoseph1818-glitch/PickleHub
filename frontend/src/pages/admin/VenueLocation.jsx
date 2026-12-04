import { useEffect, useState } from 'react'
import { MapPin, Building2, Navigation, FileText, CheckCircle2, HelpCircle } from 'lucide-react'
import api from '../../services/api'
import LocationMap from '../../components/LocationMap'

const inputClass =
  'w-full rounded-xl p-3 text-sm sm:text-base bg-green-950 text-white placeholder-green-300/60 border border-green-500/30 focus:outline-none focus:border-green-400 transition'

const parseCoords = (text) => {
  const s = String(text || '').trim()
  if (!s) return { empty: true }

  const m =
    s.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/) ||
    s.match(/[?&](?:q|query|ll|center)=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/) ||
    s.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/) ||
    s.match(/^(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)$/)

  if (!m) {
    return {
      error: 'Use format: 14.6507, 120.9472 or paste a Google Maps URL with coordinates',
    }
  }

  const lat = Number(m[1])
  const lng = Number(m[2])
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return { error: 'Those coordinates are out of range' }
  }
  return { lat, lng }
}

export default function VenueLocation() {
  const [form, setForm] = useState({ name: '', address: '', note: '', coords: '' })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')

  useEffect(() => {
    api
      .get('/settings/location')
      .then(({ data }) =>
        setForm({
          name: data.name,
          address: data.address,
          note: data.note,
          coords: data.lat != null && data.lng != null ? `${data.lat}, ${data.lng}` : '',
        })
      )
      .catch((err) => setError(err.response?.data?.message || 'Failed to load location'))
      .finally(() => setLoading(false))
  }, [])

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })

  const coords = parseCoords(form.coords)
  const preview = {
    name: form.name.trim(),
    address: form.address.trim(),
    note: form.note.trim(),
    lat: coords.lat ?? null,
    lng: coords.lng ?? null,
  }

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setMsg('')
    if (coords.error) {
      setError(coords.error)
      return
    }
    setSaving(true)
    try {
      const { data } = await api.put('/settings/location', {
        name: form.name,
        address: form.address,
        note: form.note,
        lat: coords.lat ?? '',
        lng: coords.lng ?? '',
      })
      setMsg(data.message)
      setTimeout(() => setMsg(''), 3000)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-green-950/75 mb-1">
          System Settings
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold text-green-950 tracking-tight">
          Venue Location
        </h1>
        <p className="text-green-950/80 text-base mt-1">
          Configure your club address and pin location displayed on the customer Home page
        </p>
      </div>

      {loading && <p className="text-green-950 font-medium text-base">Loading...</p>}

      {!loading && (
        <div className="space-y-6">
          {/* Admin Form Card */}
          <form
            onSubmit={submit}
            className="bg-green-900 text-white border border-green-500/30 rounded-2xl overflow-hidden shadow-xl"
          >
            <div className="p-6 sm:p-8 space-y-5">
              {error && (
                <p className="bg-red-500/20 text-red-100 border border-red-400/40 text-sm p-3.5 rounded-xl">
                  {error}
                </p>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <label className="block">
                  <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-green-300 mb-2">
                    <Building2 size={14} className="text-green-400" /> Venue Name
                  </span>
                  <input
                    placeholder="e.g. PickleHub Sports Center"
                    maxLength={100}
                    value={form.name}
                    onChange={set('name')}
                    className={inputClass}
                  />
                </label>

                <label className="block">
                  <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-green-300 mb-2">
                    <Navigation size={14} className="text-green-400" /> Google Maps Coordinates / URL
                  </span>
                  <input
                    placeholder="14.6507, 120.9472"
                    value={form.coords}
                    onChange={set('coords')}
                    className={inputClass}
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <label className="block">
                  <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-green-300 mb-2">
                    <MapPin size={14} className="text-green-400" /> Complete Address
                  </span>
                  <input
                    placeholder="Street, barangay, city"
                    maxLength={255}
                    value={form.address}
                    onChange={set('address')}
                    className={inputClass}
                  />
                </label>

                <label className="block">
                  <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-green-300 mb-2">
                    <FileText size={14} className="text-green-400" /> Landmark / Directions Note (Optional)
                  </span>
                  <input
                    placeholder="e.g. Beside the barangay hall, parking at the back"
                    maxLength={255}
                    value={form.note}
                    onChange={set('note')}
                    className={inputClass}
                  />
                </label>
              </div>

              {/* Helper Tip Box */}
              <div className="flex items-start gap-3 bg-green-950/75 border border-green-500/20 rounded-xl p-4 text-xs sm:text-sm text-green-200">
                <HelpCircle size={18} className="text-green-400 shrink-0 mt-0.5" />
                <p>
                  <span className="font-semibold text-white">How to get exact coordinates:</span>{' '}
                  Open Google Maps, right-click directly on your court building, and click the numbers at the top (e.g.,{' '}
                  <span className="font-mono text-green-300">14.6507, 120.9472</span>) to copy them—or paste the full Google Maps link directly.
                </p>
              </div>
            </div>

            {/* Footer Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-green-500/20 bg-green-950/50 px-6 sm:px-8 py-4">
              {msg ? (
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-green-300">
                  <CheckCircle2 size={17} /> {msg}
                </span>
              ) : (
                <span className="text-xs sm:text-sm text-green-200/75">
                  Leave all fields empty if you want to hide the map from customers.
                </span>
              )}

              <button
                disabled={saving}
                className="shrink-0 rounded-xl bg-green-500 px-6 py-2.5 text-sm sm:text-base font-bold text-green-950 transition hover:bg-green-400 disabled:opacity-50 shadow-sm"
              >
                {saving ? 'Saving...' : 'Save Location'}
              </button>
            </div>
          </form>

          {/* Live Customer Preview Section */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold uppercase tracking-wider text-green-950">
                Live Customer Preview
              </p>
              <span className="text-xs text-green-950/70">
                This is how it appears on the customer Home page
              </span>
            </div>

            {preview.lat != null || preview.address ? (
              <LocationMap location={preview} mapClass="h-80 lg:h-full min-h-[320px]" />
            ) : (
              <div className="bg-green-900 text-green-200 border border-green-500/30 text-sm rounded-2xl p-10 text-center shadow-lg">
                Enter an address or coordinates above to preview the customer map card.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}