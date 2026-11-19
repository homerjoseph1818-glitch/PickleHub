import { useEffect, useState } from 'react'
import api from '../../services/api'
import { Link } from 'react-router-dom'

const STATUS = {
  available: { label: 'Available', cls: 'bg-green-500 text-green-950' },
  unavailable: { label: 'Unavailable', cls: 'bg-red-500 text-white' },
  maintenance: { label: 'Under Maintenance', cls: 'bg-yellow-400 text-green-950' },
}

const emptyForm = {
  name: '', description: '', category: 'Indoor', amenities: '',
  hourly_rate: '', status: 'available',
}

const inputClass =
  'w-full rounded-lg p-2.5 text-base bg-green-900 text-white placeholder-green-300 border border-green-700 focus:outline-none focus:border-green-400'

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
    setEditing(court)
    setForm({
      name: court.name,
      description: court.description || '',
      category: court.category || 'Indoor',
      amenities: court.amenities || '',
      hourly_rate: court.hourly_rate,
      status: court.status,
    })
    setFile(null)
    setPreview(court.image ? `/uploads/${court.image}` : null)
    setFormError('')
    setModalOpen(true)
  }

  const handleChange = (e) =>
    setForm({ ...form, [e.target.name]: e.target.value })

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
    Object.entries(form).forEach(([k, v]) => body.append(k, v))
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
    <div>
      <div className="flex items-center justify-between gap-3 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-green-950">Court Management</h1>
          <p className="text-gray-900 text-sm">{courts.length} court(s)</p>
        </div>
        <button
          onClick={openAdd}
          className="bg-green-500 hover:bg-green-600 text-green-950 font-semibold rounded-lg px-4 py-2.5 whitespace-nowrap transition"
        >
          + Add Court
        </button>
      </div>

      {error && (
        <p className="bg-red-100 text-red-700 border border-red-300 p-3 rounded-lg mb-4">
          {error}
        </p>
      )}
      {loading && <p className="text-gray-900">Loading...</p>}
      {!loading && !error && courts.length === 0 && (
        <p className="text-green-900">No courts yet. Click "Add Court" to create one.</p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
        {courts.map((c) => (
          <div
            key={c.id}
            className="bg-green-900 text-white border border-green-800 hover:border-green-400 rounded-2xl overflow-hidden flex flex-col shadow-lg transition"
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
                className={`absolute top-3 right-3 text-xs font-semibold px-2.5 py-1 rounded-full ${STATUS[c.status].cls}`}
              >
                {STATUS[c.status].label}
              </span>
            </div>

            <div className="p-4 flex-1 flex flex-col gap-1.5">
              <h2 className="text-lg font-bold">{c.name}</h2>
              {c.category && <p className="text-sm text-green-300">{c.category}</p>}
              {c.description && <p className="text-sm text-green-50">{c.description}</p>}
              {c.amenities && <p className="text-xs text-green-200">Amenities: {c.amenities}</p>}
              <p className="text-xl font-bold text-green-300 mt-auto pt-3">
                ₱{Number(c.hourly_rate).toFixed(2)}
                <span className="text-sm font-normal text-green-200"> / hour</span>
              </p>

              <div className="flex gap-2 pt-3">
                <button
                  onClick={() => openEdit(c)}
                  className="flex-1 border border-green-500 text-green-50 hover:bg-green-800 rounded-lg py-2 transition"
                >
                  Edit
                </button>
                <Link
                  to={`/admin/schedule?court=${c.id}`}
                  className="flex-1 text-center border border-green-500 text-green-50 hover:bg-green-800 rounded-lg py-2 transition"
                >
                  Schedule
                </Link>
                <button
                  onClick={() => handleDelete(c)}
                  className="flex-1 border border-red-400/70 text-red-300 hover:bg-red-500/20 rounded-lg py-2 transition"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleSubmit}
            className="bg-green-950 border border-green-800 text-white rounded-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto p-6 space-y-3 shadow-2xl"
          >
            <h2 className="text-xl font-bold text-green-400">
              {editing ? 'Edit Court' : 'Add Court'}
            </h2>

            {formError && (
              <p className="bg-red-500/20 text-red-200 border border-red-400/40 text-sm p-2 rounded-lg">
                {formError}
              </p>
            )}

            <input
              name="name"
              placeholder="Court name"
              required
              value={form.name}
              onChange={handleChange}
              className={inputClass}
            />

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

            <textarea
              name="description"
              placeholder="Description"
              rows="2"
              value={form.description}
              onChange={handleChange}
              className={inputClass}
            />
            <input
              name="amenities"
              placeholder="Amenities (e.g. Lights, Parking, Water)"
              value={form.amenities}
              onChange={handleChange}
              className={inputClass}
            />

            <div className="grid grid-cols-2 gap-3">
              <input
                name="hourly_rate"
                type="number"
                min="0"
                step="50"
                placeholder="Rate / hour (₱)"
                required
                value={form.hourly_rate}
                onChange={handleChange}
                className={inputClass}
              />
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

            {/* clickable upload box */}
            <label className="block cursor-pointer">
              <span className="text-sm text-green-200">Court photo</span>
              <div className="mt-1 relative h-40 border-2 border-dashed border-green-700 hover:border-green-400 rounded-xl overflow-hidden bg-green-900/50 flex items-center justify-center text-center transition">
                {preview ? (
                  <>
                    <img src={preview} alt="Preview" className="absolute inset-0 w-full h-full object-cover" />
                    <span className="relative bg-green-950/80 text-white text-sm px-3 py-1 rounded-full">
                      Click to change photo
                    </span>
                  </>
                ) : (
                  <div className="px-4">
                    <div className="text-3xl mb-1">📷</div>
                    <p className="font-medium text-green-100">Click to upload photo</p>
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
                className="flex-1 border border-green-700 text-green-100 hover:bg-green-900 rounded-lg py-2.5 transition"
              >
                Cancel
              </button>
              <button
                disabled={saving}
                className="flex-1 bg-green-500 hover:bg-green-400 text-green-950 font-semibold rounded-lg py-2.5 disabled:opacity-50 transition"
              >
                {saving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}