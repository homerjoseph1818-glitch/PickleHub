import { useEffect, useState } from 'react'
import api from '../../services/api'
import { Link } from 'react-router-dom'
import { Flame, Clock, Sparkles, Plus, Pencil, Calendar, Trash2, X } from 'lucide-react'

const STATUS = {
  available: { label: 'Available', cls: 'bg-green-500 text-green-950' },
  unavailable: { label: 'Unavailable', cls: 'bg-red-500 text-white' },
  maintenance: { label: 'Under Maintenance', cls: 'bg-yellow-400 text-green-950' },
}

const DAY_PILLS = [
  { v: 1, label: 'Mon' },
  { v: 2, label: 'Tue' },
  { v: 3, label: 'Wed' },
  { v: 4, label: 'Thu' },
  { v: 5, label: 'Fri' },
  { v: 6, label: 'Sat' },
  { v: 0, label: 'Sun' },
]

const fmt12 = (t) => {
  if (!t) return ''
  const h = Number(t.slice(0, 2)) % 24
  return `${h % 12 || 12}:${t.slice(3, 5)} ${h >= 12 ? 'PM' : 'AM'}`
}

const API_ORIGIN = (import.meta.env.VITE_API_URL || 'https://picklehub-q91s.onrender.com')
  .replace(/\/api\/?$/, '')
  .replace(/\/+$/, '')

const getCourtImageUrl = (image) => {
  if (!image) return ''
  if (
    image.startsWith('http://') ||
    image.startsWith('https://') ||
    image.startsWith('blob:') ||
    image.startsWith('data:')
  ) {
    return image
  }
  const cleanPath = image.replace(/^\/+/, '')
  return cleanPath.startsWith('uploads/')
    ? `${API_ORIGIN}/${cleanPath}`
    : `${API_ORIGIN}/uploads/${cleanPath}`
}

const emptyForm = {
  name: '',
  description: '',
  category: 'Indoor',
  amenities: '',
  hourly_rate: '',
  has_peak: false,
  peak_hourly_rate: '',
  peak_start_time: '17:00',
  peak_end_time: '22:00',
  peak_days: [0, 1, 2, 3, 4, 5, 6],
  status: 'available',
}

const inputClass =
  'w-full rounded-xl p-2.5 text-sm bg-green-900 text-white placeholder-green-300/60 border border-green-700 focus:outline-none focus:border-green-400 transition [color-scheme:dark]'

export default function Courts() {
  const [courts, setCourts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const load = async () => {
    try {
      const { data } = await api.get('/courts')
      setCourts(data)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load courts')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const openAdd = () => {
    setEditing(null)
    setForm(emptyForm)
    setFile(null)
    setPreview(null)
    setFormError('')
    setModalOpen(true)
  }

  const openEdit = (court) => {
    const hasPeak = court.peak_hourly_rate !== null && court.peak_hourly_rate !== undefined
    const parsedDays = court.peak_days
      ? String(court.peak_days).split(',').map((n) => Number(n.trim()))
      : [0, 1, 2, 3, 4, 5, 6]

    setEditing(court)
    setForm({
      name: court.name,
      description: court.description || '',
      category: court.category || 'Indoor',
      amenities: court.amenities || '',
      hourly_rate: court.hourly_rate,
      has_peak: hasPeak,
      peak_hourly_rate: hasPeak ? court.peak_hourly_rate : '',
      peak_start_time: court.peak_start_time || '17:00',
      peak_end_time: court.peak_end_time || '22:00',
      peak_days: parsedDays,
      status: court.status,
    })
    setFile(null)
    setPreview(court.image ? getCourtImageUrl(court.image) : null)
    setFormError('')
    setModalOpen(true)
  }

  const handleChange = (e) =>
    setForm({ ...form, [e.target.name]: e.target.value })

  const togglePeakDay = (dayVal) => {
    setForm((prev) => {
      const exists = prev.peak_days.includes(dayVal)
      const next = exists
        ? prev.peak_days.filter((d) => d !== dayVal)
        : [...prev.peak_days, dayVal]
      return { ...prev, peak_days: next.length ? next : prev.peak_days }
    })
  }

  const handleFile = (e) => {
    const f = e.target.files[0]
    if (!f) return
    if (f.size > 2 * 1024 * 1024) {
      setFormError('Image must be 2MB or less')
      return
    }
    setFormError('')
    setFile(f)
    setPreview(URL.createObjectURL(f))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setFormError('')
    setSaving(true)

    const body = new FormData()
    body.append('name', form.name)
    body.append('description', form.description)
    body.append('category', form.category)
    body.append('amenities', form.amenities)
    body.append('hourly_rate', form.hourly_rate)
    body.append('status', form.status)

    if (form.has_peak) {
      body.append('peak_hourly_rate', form.peak_hourly_rate)
      body.append('peak_start_time', form.peak_start_time)
      body.append('peak_end_time', form.peak_end_time)
      body.append('peak_days', form.peak_days.join(','))
    } else {
      body.append('peak_hourly_rate', '')
    }

    if (file) body.append('image', file)

    try {
      if (editing) await api.put(`/courts/${editing.id}`, body)
      else await api.post('/courts', body)
      setModalOpen(false)
      load()
    } catch (err) {
      setFormError(err.response?.data?.message || 'Cannot connect to server')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (court) => {
    if (!window.confirm(`Delete "${court.name}"?`)) return
    try {
      await api.delete(`/courts/${court.id}`)
      load()
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete')
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-green-950">Court Management</h1>
          <p className="text-green-950/75 text-sm">{courts.length} court(s) configured</p>
        </div>
        <button
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 bg-green-500 hover:bg-green-400 text-green-950 font-bold text-sm rounded-xl px-4 py-2.5 whitespace-nowrap shadow-sm transition cursor-pointer"
        >
          <Plus size={17} />
          Add Court
        </button>
      </div>

      {error && (
        <p className="bg-red-100 text-red-700 border border-red-300 p-3 rounded-xl text-sm">
          {error}
        </p>
      )}
      {loading && <p className="text-green-950 font-medium text-sm">Loading...</p>}
      {!loading && !error && courts.length === 0 && (
        <p className="text-green-950 text-sm">No courts yet. Click "Add Court" to create one.</p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
        {courts.map((c) => {
          const hasPeak = c.peak_hourly_rate !== null && c.peak_hourly_rate !== undefined
          return (
            <div
              key={c.id}
              className="bg-green-900 text-white border border-green-800 hover:border-green-400/70 rounded-2xl overflow-hidden flex flex-col shadow-lg transition"
            >
              <div className="relative">
                {c.image ? (
                  <img
                    src={getCourtImageUrl(c.image)}
                    alt={c.name}
                    className="h-44 w-full object-cover"
                  />
                ) : (
                  <div className="h-44 bg-green-950 flex items-center justify-center text-green-300/70 text-sm">
                    No image
                  </div>
                )}
                <span
                  className={`absolute top-3 right-3 text-xs font-bold px-3 py-1 rounded-full shadow-sm ${STATUS[c.status].cls}`}
                >
                  {STATUS[c.status].label}
                </span>
                {c.category && (
                  <span className="absolute top-3 left-3 text-xs font-semibold px-2.5 py-1 rounded-full bg-green-950/85 text-green-200 border border-green-700">
                    {c.category}
                  </span>
                )}
              </div>

              <div className="p-4 flex-1 flex flex-col gap-2">
                <h2 className="text-lg font-bold text-white">{c.name}</h2>
                {c.description && <p className="text-xs text-green-100/85 line-clamp-2">{c.description}</p>}
                {c.amenities && (
                  <p className="inline-flex items-center gap-1.5 text-xs text-green-200/85">
                    <Sparkles size={12} className="text-green-400 shrink-0" />
                    <span className="truncate">{c.amenities}</span>
                  </p>
                )}

                {/* Rate Box */}
                <div className="mt-auto pt-3 space-y-1.5">
                  <div className="flex items-baseline justify-between bg-green-950/70 border border-green-800 rounded-xl px-3 py-2">
                    <span className="text-xs text-green-300">Regular Rate</span>
                    <p className="text-lg font-bold text-green-300">
                      ₱{Number(c.hourly_rate).toFixed(2)}
                      <span className="text-xs font-normal text-green-200"> / hr</span>
                    </p>
                  </div>

                  {hasPeak && (
                    <div className="flex items-center justify-between gap-2 bg-amber-500/15 border border-amber-400/35 rounded-xl px-3 py-2">
                      <div className="min-w-0">
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-300">
                          <Flame size={12} /> Peak Rate
                        </span>
                        <p className="text-[11px] text-amber-200/85 truncate">
                          {fmt12(c.peak_start_time)} – {fmt12(c.peak_end_time)}
                        </p>
                      </div>
                      <p className="text-sm font-bold text-amber-300 shrink-0">
                        ₱{Number(c.peak_hourly_rate).toFixed(2)}
                        <span className="text-[11px] font-normal"> / hr</span>
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    onClick={() => openEdit(c)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 border border-green-500 text-green-50 hover:bg-green-800 rounded-xl py-2 text-xs font-semibold transition cursor-pointer"
                  >
                    <Pencil size={13} />
                    Edit
                  </button>
                  <Link
                    to={`/admin/schedule?court=${c.id}`}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 border border-green-500 text-green-50 hover:bg-green-800 rounded-xl py-2 text-xs font-semibold transition"
                  >
                    <Calendar size={13} />
                    Schedule
                  </Link>
                  <button
                    onClick={() => handleDelete(c)}
                    className="inline-flex items-center justify-center border border-red-400/70 text-red-300 hover:bg-red-500/20 rounded-xl px-3 py-2 text-xs transition cursor-pointer"
                    aria-label="Delete court"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {modalOpen && (
        <div
          onClick={() => setModalOpen(false)}
          className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmit}
            className="bg-green-950 border border-green-800 text-white rounded-2xl w-full max-w-lg max-h-[90dvh] overflow-y-auto p-6 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-green-400">
                {editing ? 'Edit Court' : 'Add Court'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-green-300 hover:text-white hover:bg-green-900 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {formError && (
              <p className="bg-red-500/20 text-red-200 border border-red-400/40 text-xs p-2.5 rounded-xl">
                {formError}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs text-green-200 mb-1">Court Name</label>
                <input
                  name="name"
                  placeholder="e.g. Court 1 (Matte Court)"
                  required
                  value={form.name}
                  onChange={handleChange}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs text-green-200 mb-1">Type</label>
                <select
                  name="category"
                  value={form.category}
                  onChange={handleChange}
                  required
                  className={inputClass}
                >
                  <option value="Indoor">Indoor</option>
                  <option value="Outdoor">Outdoor</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-green-200 mb-1">Description</label>
              <textarea
                name="description"
                placeholder="Surface details, lighting, etc."
                rows="2"
                value={form.description}
                onChange={handleChange}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs text-green-200 mb-1">Amenities</label>
              <input
                name="amenities"
                placeholder="e.g. Pro Cushion Flooring, LED Lights, Parking"
                value={form.amenities}
                onChange={handleChange}
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-green-200 mb-1">Regular Rate / hr (₱)</label>
                <input
                  name="hourly_rate"
                  type="number"
                  min="0"
                  step="50"
                  placeholder="650"
                  required
                  value={form.hourly_rate}
                  onChange={handleChange}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs text-green-200 mb-1">Status</label>
                <select
                  name="status"
                  value={form.status}
                  onChange={handleChange}
                  className={inputClass}
                >
                  <option value="available">Available</option>
                  <option value="unavailable">Unavailable</option>
                  <option value="maintenance">Maintenance</option>
                </select>
              </div>
            </div>

            {/* Peak Hour Pricing Section */}
            <div className="bg-green-900/60 border border-green-800 rounded-xl p-3.5 space-y-3">
              <label className="flex items-center justify-between cursor-pointer select-none">
                <div className="flex items-center gap-2">
                  <Flame size={16} className="text-amber-400" />
                  <div>
                    <span className="text-sm font-semibold text-white">Peak Hour Pricing</span>
                    <p className="text-[11px] text-green-300">
                      Charge a higher hourly rate during prime hours
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={form.has_peak}
                  onChange={(e) => setForm({ ...form, has_peak: e.target.checked })}
                  className="sr-only peer"
                />
                <span className="relative w-10 h-5 bg-green-950 border border-green-700 rounded-full transition peer-checked:bg-amber-400 peer-checked:border-amber-300 after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:after:translate-x-5" />
              </label>

              {form.has_peak && (
                <div className="space-y-3 pt-2 border-t border-green-800">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-amber-200 mb-1">
                        Peak Rate / hr (₱)
                      </label>
                      <input
                        name="peak_hourly_rate"
                        type="number"
                        min="0"
                        step="50"
                        required={form.has_peak}
                        placeholder="850"
                        value={form.peak_hourly_rate}
                        onChange={handleChange}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-amber-200 mb-1">Start Time</label>
                      <input
                        name="peak_start_time"
                        type="time"
                        required={form.has_peak}
                        value={form.peak_start_time}
                        onChange={handleChange}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-amber-200 mb-1">End Time</label>
                      <input
                        name="peak_end_time"
                        type="time"
                        required={form.has_peak}
                        value={form.peak_end_time}
                        onChange={handleChange}
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[11px] text-amber-200 flex items-center gap-1">
                        <Clock size={11} /> Applicable Days
                      </span>
                      <div className="flex gap-2 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setForm({ ...form, peak_days: [0, 1, 2, 3, 4, 5, 6] })}
                          className="text-green-300 hover:underline cursor-pointer"
                        >
                          Every day
                        </button>
                        <button
                          type="button"
                          onClick={() => setForm({ ...form, peak_days: [5, 6, 0] })}
                          className="text-amber-300 hover:underline cursor-pointer"
                        >
                          Fri–Sun
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-7 gap-1">
                      {DAY_PILLS.map((d) => {
                        const active = form.peak_days.includes(d.v)
                        return (
                          <button
                            key={d.v}
                            type="button"
                            onClick={() => togglePeakDay(d.v)}
                            className={`py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                              active
                                ? 'bg-amber-400 text-green-950'
                                : 'bg-green-950 text-green-300/70 border border-green-800 hover:text-white'
                            }`}
                          >
                            {d.label}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Clickable upload box */}
            <label className="block cursor-pointer">
              <span className="text-xs text-green-200">Court photo</span>
              <div className="mt-1 relative h-36 border-2 border-dashed border-green-700 hover:border-green-400 rounded-xl overflow-hidden bg-green-900/50 flex items-center justify-center text-center transition">
                {preview ? (
                  <>
                    <img src={preview} alt="Preview" className="absolute inset-0 w-full h-full object-cover" />
                    <span className="relative bg-green-950/80 text-white text-xs px-3 py-1 rounded-full">
                      Click to change photo
                    </span>
                  </>
                ) : (
                  <div className="px-4">
                    <p className="font-medium text-sm text-green-100">Click to upload photo</p>
                    <p className="text-xs text-green-300">JPG, PNG or WEBP · max 2MB</p>
                  </div>
                )}
              </div>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFile}
                className="hidden"
              />
            </label>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex-1 border border-green-700 text-green-100 hover:bg-green-900 rounded-xl py-2.5 text-sm font-medium transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                disabled={saving}
                className="flex-1 bg-green-500 hover:bg-green-400 text-green-950 font-bold rounded-xl py-2.5 text-sm disabled:opacity-50 transition cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Court'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}