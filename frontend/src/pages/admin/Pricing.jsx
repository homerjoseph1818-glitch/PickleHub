import { useEffect, useState } from 'react'
import api from '../../services/api'

const inputClass =
  'w-full rounded-lg p-2.5 text-base bg-green-900 text-white placeholder-green-300 border border-green-700 focus:outline-none focus:border-green-400 [color-scheme:dark]'

const solidBtn =
  'bg-green-500 hover:bg-green-400 text-green-950 font-semibold rounded-lg px-4 py-2.5 whitespace-nowrap transition'

const money = (n) => `₱${Number(n).toFixed(2)}`

function Modal({ title, onClose, onSubmit, saving, error, children }) {
  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <form
        onSubmit={onSubmit}
        className="bg-green-950 border border-green-800 text-white rounded-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto p-6 space-y-3 shadow-2xl"
      >
        <h2 className="text-xl font-bold text-green-400">{title}</h2>
        {error && (
          <p className="bg-red-500/20 text-red-200 border border-red-400/40 text-sm p-2 rounded-lg">
            {error}
          </p>
        )}
        {children}
        <div className="flex gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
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
  )
}

function Field({ label, children }) {
  return (
    <label className="block text-xs text-green-200">
      {label}
      <div className="mt-1 text-base text-white">{children}</div>
    </label>
  )
}

/* ================= RENTALS ================= */

const emptyRental = { name: '', price: '', pricing_type: 'per_booking', stock: '', is_active: true }

function RentalsTab() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyRental)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const load = async () => {
    try {
      const { data } = await api.get('/pricing/rentals')
      setItems(data)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load rentals')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const openAdd = () => {
    setEditing(null)
    setForm(emptyRental)
    setFormError('')
    setOpen(true)
  }

  const openEdit = (item) => {
    setEditing(item)
    setForm({
      name: item.name,
      price: item.price,
      pricing_type: item.pricing_type,
      stock: item.stock,
      is_active: !!item.is_active,
    })
    setFormError('')
    setOpen(true)
  }

  const setField = (k, v) => setForm((f) => ({ ...f, [k]: v }))

  const submit = async (e) => {
    e.preventDefault()
    setFormError('')
    setSaving(true)
    try {
      if (editing) await api.put(`/pricing/rentals/${editing.id}`, form)
      else await api.post('/pricing/rentals', form)
      setOpen(false)
      load()
    } catch (err) {
      setFormError(err.response?.data?.message || 'Cannot connect to server')
    } finally {
      setSaving(false)
    }
  }

  const remove = async (item) => {
    if (!window.confirm(`Delete "${item.name}"?`)) return
    try {
      await api.delete(`/pricing/rentals/${item.id}`)
      load()
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete')
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-5">
        <p className="text-sm text-gray-600">Equipment customers can rent when booking</p>
        <button onClick={openAdd} className={solidBtn}>+ Add Item</button>
      </div>

      {error && <p className="bg-red-100 text-red-700 border border-red-300 p-3 rounded-lg mb-4">{error}</p>}
      {loading && <p className="text-gray-600">Loading...</p>}
      {!loading && !error && items.length === 0 && <p className="text-green-800">No rental items yet.</p>}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {items.map((i) => (
          <div key={i.id} className="bg-green-900 text-white border border-green-800 rounded-2xl p-4 flex flex-col gap-2">
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-lg font-bold">{i.name}</h2>
              <span
                className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                  i.is_active ? 'bg-green-500 text-green-950' : 'bg-gray-400 text-green-950'
                }`}
              >
                {i.is_active ? 'Active' : 'Inactive'}
              </span>
            </div>
            <p className="text-xl font-bold text-green-300">
              {money(i.price)}
              <span className="text-sm font-normal text-green-200">
                {' '}/ {i.pricing_type === 'per_hour' ? 'hour' : 'booking'}
              </span>
            </p>
            <p className="text-sm text-green-100">Stock: {i.stock}</p>

            <div className="flex gap-2 pt-2">
              <button
                onClick={() => openEdit(i)}
                className="flex-1 border border-green-500 text-green-50 hover:bg-green-800 rounded-lg py-2 transition"
              >
                Edit
              </button>
              <button
                onClick={() => remove(i)}
                className="flex-1 border border-red-400/70 text-red-300 hover:bg-red-500/20 rounded-lg py-2 transition"
              >
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>

      {open && (
        <Modal
          title={editing ? 'Edit Rental Item' : 'Add Rental Item'}
          onClose={() => setOpen(false)}
          onSubmit={submit}
          saving={saving}
          error={formError}
        >
          <Field label="Item name">
            <input required placeholder="e.g. Paddle" value={form.name}
              onChange={(e) => setField('name', e.target.value)} className={inputClass} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Price (₱)">
              <input required type="number" min="0" step="5" value={form.price}
                onChange={(e) => setField('price', e.target.value)} className={inputClass} />
            </Field>
            <Field label="Charged">
              <select value={form.pricing_type}
                onChange={(e) => setField('pricing_type', e.target.value)} className={inputClass}>
                <option value="per_booking">Per booking</option>
                <option value="per_hour">Per hour</option>
              </select>
            </Field>
          </div>
          <Field label="Stock (total available)">
            <input required type="number" min="0" step="1" value={form.stock}
              onChange={(e) => setField('stock', e.target.value)} className={inputClass} />
          </Field>
          <label className="flex items-center gap-3 cursor-pointer pt-1">
            <input type="checkbox" checked={form.is_active}
              onChange={(e) => setField('is_active', e.target.checked)} className="h-5 w-5 accent-green-500" />
            <span className="text-sm">Active (customers can rent this)</span>
          </label>
        </Modal>
      )}
    </div>
  )
}

/* ================= PROMOS ================= */

const emptyPromo = {
  name: '', code: '', description: '', discount_type: 'percentage',
  discount_value: '', start_date: '', end_date: '', is_active: true,
}

const promoStatus = (p, today) => {
  if (!p.is_active) return { label: 'Inactive', cls: 'bg-gray-400 text-green-950' }
  if (today < p.start_date) return { label: 'Upcoming', cls: 'bg-yellow-400 text-green-950' }
  if (today > p.end_date) return { label: 'Expired', cls: 'bg-red-500 text-white' }
  return { label: 'Running', cls: 'bg-green-500 text-green-950' }
}

const fmtDate = (s) =>
  new Date(`${s}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })

function PromosTab() {
  const [promos, setPromos] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyPromo)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const today = new Date().toLocaleDateString('en-CA')

  const load = async () => {
    try {
      const { data } = await api.get('/pricing/promos')
      setPromos(data)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load promos')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const openAdd = () => {
    setEditing(null)
    setForm(emptyPromo)
    setFormError('')
    setOpen(true)
  }

  const openEdit = (p) => {
    setEditing(p)
    setForm({
      name: p.name,
      code: p.code || '',
      description: p.description || '',
      discount_type: p.discount_type,
      discount_value: p.discount_value,
      start_date: p.start_date,
      end_date: p.end_date,
      is_active: !!p.is_active,
    })
    setFormError('')
    setOpen(true)
  }

  const setField = (k, v) => setForm((f) => ({ ...f, [k]: v }))

  const submit = async (e) => {
    e.preventDefault()
    setFormError('')
    setSaving(true)
    try {
      if (editing) await api.put(`/pricing/promos/${editing.id}`, form)
      else await api.post('/pricing/promos', form)
      setOpen(false)
      load()
    } catch (err) {
      setFormError(err.response?.data?.message || 'Cannot connect to server')
    } finally {
      setSaving(false)
    }
  }

  const remove = async (p) => {
    if (!window.confirm(`Delete "${p.name}"?`)) return
    try {
      await api.delete(`/pricing/promos/${p.id}`)
      load()
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete')
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-5">
        <p className="text-sm text-gray-600">Discount codes customers can use when booking</p>
        <button onClick={openAdd} className={solidBtn}>+ Add Promo</button>
      </div>

      {error && <p className="bg-red-100 text-red-700 border border-red-300 p-3 rounded-lg mb-4">{error}</p>}
      {loading && <p className="text-gray-600">Loading...</p>}
      {!loading && !error && promos.length === 0 && <p className="text-green-800">No promos yet.</p>}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {promos.map((p) => {
          const st = promoStatus(p, today)
          return (
            <div key={p.id} className="bg-green-900 text-white border border-green-800 rounded-2xl p-4 flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-lg font-bold">{p.name}</h2>
                <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${st.cls}`}>{st.label}</span>
              </div>
              {p.code && (
                <span className="self-start text-xs font-mono bg-green-950 border border-green-700 text-green-300 rounded px-2 py-1">
                  {p.code}
                </span>
              )}
              <p className="text-xl font-bold text-green-300">
                {p.discount_type === 'percentage'
                  ? `${Number(p.discount_value)}% off`
                  : `${money(p.discount_value)} off`}
              </p>
              {p.description && <p className="text-sm text-green-100">{p.description}</p>}
              <p className="text-xs text-green-200">
                {fmtDate(p.start_date)} - {fmtDate(p.end_date)}
              </p>

              <div className="flex gap-2 pt-2 mt-auto">
                <button
                  onClick={() => openEdit(p)}
                  className="flex-1 border border-green-500 text-green-50 hover:bg-green-800 rounded-lg py-2 transition"
                >
                  Edit
                </button>
                <button
                  onClick={() => remove(p)}
                  className="flex-1 border border-red-400/70 text-red-300 hover:bg-red-500/20 rounded-lg py-2 transition"
                >
                  Delete
                </button>
              </div>
            </div>
          )
        })}
      </div>

      {open && (
        <Modal
          title={editing ? 'Edit Promo' : 'Add Promo'}
          onClose={() => setOpen(false)}
          onSubmit={submit}
          saving={saving}
          error={formError}
        >
          <Field label="Promo name">
            <input required placeholder="e.g. Weekday Discount" value={form.name}
              onChange={(e) => setField('name', e.target.value)} className={inputClass} />
          </Field>
          <Field label="Promo code (optional)">
            <input placeholder="e.g. WEEKDAY10" value={form.code}
              onChange={(e) => setField('code', e.target.value.toUpperCase())} className={inputClass} />
          </Field>
          <Field label="Description (optional)">
            <textarea rows="2" value={form.description}
              onChange={(e) => setField('description', e.target.value)} className={inputClass} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Discount type">
              <select value={form.discount_type}
                onChange={(e) => setField('discount_type', e.target.value)} className={inputClass}>
                <option value="percentage">Percentage (%)</option>
                <option value="fixed">Fixed amount (₱)</option>
              </select>
            </Field>
            <Field label="Value">
              <input required type="number" min="0" step="any" value={form.discount_value}
                onChange={(e) => setField('discount_value', e.target.value)} className={inputClass} />
            </Field>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Start date">
              <input required type="date" value={form.start_date}
                onChange={(e) => setField('start_date', e.target.value)} className={inputClass} />
            </Field>
            <Field label="End date">
              <input required type="date" min={form.start_date} value={form.end_date}
                onChange={(e) => setField('end_date', e.target.value)} className={inputClass} />
            </Field>
          </div>
          <label className="flex items-center gap-3 cursor-pointer pt-1">
            <input type="checkbox" checked={form.is_active}
              onChange={(e) => setField('is_active', e.target.checked)} className="h-5 w-5 accent-green-500" />
            <span className="text-sm">Active</span>
          </label>
        </Modal>
      )}
    </div>
  )
}

/* ================= PAGE ================= */

export default function Pricing() {
  const [tab, setTab] = useState('rentals')

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold text-green-950">Pricing & Promos</h1>
      </div>

      <div className="flex gap-2 mb-6">
        {[
          { key: 'rentals', label: 'Rentals' },
          { key: 'promos', label: 'Promos' },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`rounded-full px-5 py-1.5 text-sm font-medium transition ${
              tab === t.key ? 'bg-green-900 text-white' : 'bg-white/70 text-green-950 hover:bg-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'rentals' ? <RentalsTab /> : <PromosTab />}
    </div>
  )
}