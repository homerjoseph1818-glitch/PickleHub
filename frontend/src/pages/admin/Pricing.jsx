import { useEffect, useState } from 'react'
import {
  Plus,
  Package,
  Tag,
  Pencil,
  Trash2,
  Layers,
  Calendar,
  Copy,
  Check,
  Percent,
  Banknote,
  AlertCircle,
} from 'lucide-react'
import api from '../../services/api'

const inputClass =
  'w-full rounded-lg p-2.5 text-base bg-green-900 text-white placeholder-green-300/60 border border-green-700 focus:outline-none focus:border-green-400 transition [color-scheme:dark]'

const solidBtn =
  'inline-flex items-center gap-2 bg-green-500 hover:bg-green-400 text-green-950 font-semibold rounded-xl px-4 py-2.5 whitespace-nowrap shadow-sm transition cursor-pointer'

const money = (n) => `₱${Number(n).toFixed(2)}`

function Modal({ title, onClose, onSubmit, saving, error, children }) {
  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <form
        onSubmit={onSubmit}
        className="bg-green-950 border border-green-800 text-white rounded-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto p-6 space-y-4 shadow-2xl"
      >
        <h2 className="text-xl font-bold text-green-400">{title}</h2>
        {error && (
          <div className="flex items-center gap-2 bg-red-500/20 text-red-200 border border-red-400/40 text-sm p-2.5 rounded-lg">
            <AlertCircle size={16} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}
        <div className="space-y-3">{children}</div>
        <div className="flex gap-2 pt-2 border-t border-green-800/80">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 border border-green-700 text-green-100 hover:bg-green-900 rounded-xl py-2.5 font-medium transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            disabled={saving}
            className="flex-1 bg-green-500 hover:bg-green-400 text-green-950 font-semibold rounded-xl py-2.5 disabled:opacity-50 transition cursor-pointer"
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
    <label className="block text-xs font-medium text-green-200">
      {label}
      <div className="mt-1 text-base text-white">{children}</div>
    </label>
  )
}

/* ================= RENTALS ================= */

const emptyRental = { name: '', price: '', pricing_type: 'per_booking', stock: '', is_active: true }

function RentalsTab({ items, loading, error, reload }) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyRental)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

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
      reload()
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
      reload()
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete')
    }
  }

  return (
    <div className="space-y-5">
      {/* Sub-bar inside content */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-green-950/75 backdrop-blur-xs border border-green-800/80 rounded-2xl px-4 py-3 text-white shadow-sm">
        <div className="flex items-center gap-2.5 text-sm text-green-100">
          <Package size={17} className="text-green-400 shrink-0" />
          <span>Equipment customers can rent when booking ({items.length} item{items.length === 1 ? '' : 's'})</span>
        </div>
        <button onClick={openAdd} className={solidBtn}>
          <Plus size={17} strokeWidth={2.5} />
          Add Item
        </button>
      </div>

      {error && (
        <p className="bg-red-100 text-red-700 border border-red-300 p-3 rounded-xl text-sm">{error}</p>
      )}
      {loading && <p className="text-green-950 font-medium text-sm">Loading...</p>}

      {!loading && !error && items.length === 0 && (
        <div className="bg-green-900 text-white border border-green-800 rounded-2xl p-10 text-center space-y-3 shadow-lg">
          <div className="h-12 w-12 rounded-2xl bg-green-950 border border-green-800 text-green-400 flex items-center justify-center mx-auto">
            <Package size={22} />
          </div>
          <div>
            <p className="text-base font-bold text-white">No rental items yet</p>
            <p className="text-xs text-green-300 mt-0.5">
              Add paddles, balls, or gear that players can include during checkout.
            </p>
          </div>
          <button onClick={openAdd} className={solidBtn}>
            <Plus size={16} />
            Add First Item
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
        {items.map((i) => {
          const lowStock = Number(i.stock) <= 5
          return (
            <div
              key={i.id}
              className="bg-green-900 text-white border border-green-800 hover:border-green-400/70 rounded-2xl overflow-hidden flex flex-col justify-between shadow-lg transition"
            >
              <div className="p-5 space-y-4">
                {/* Top Row: Icon + Title + Status */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-10 w-10 rounded-xl bg-green-950 border border-green-800 text-green-400 flex items-center justify-center shrink-0">
                      <Package size={18} />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-lg font-bold text-white truncate">{i.name}</h2>
                      <p className="text-xs text-green-300">
                        {i.pricing_type === 'per_hour' ? 'Hourly rental' : 'Flat per booking'}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`shrink-0 text-xs font-bold px-3 py-1 rounded-full ${
                      i.is_active
                        ? 'bg-green-500 text-green-950'
                        : 'bg-green-950 text-green-300/70 border border-green-800'
                    }`}
                  >
                    {i.is_active ? 'Active' : 'Inactive'}
                  </span>
                </div>

                {/* Price + Stock Pill */}
                <div className="flex items-end justify-between gap-3 pt-1">
                  <div>
                    <p className="text-2xl font-bold text-green-300 leading-none">
                      {money(i.price)}
                      <span className="text-xs font-normal text-green-200">
                        {' '}/ {i.pricing_type === 'per_hour' ? 'hr' : 'booking'}
                      </span>
                    </p>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full border ${
                      lowStock
                        ? 'bg-yellow-400/15 text-yellow-200 border-yellow-400/40'
                        : 'bg-green-950/80 text-green-200 border-green-800'
                    }`}
                  >
                    <Layers size={12} className={lowStock ? 'text-yellow-300' : 'text-green-400'} />
                    {i.stock} in stock
                  </span>
                </div>
              </div>

              {/* Card Footer Actions */}
              <div className="flex gap-2 px-5 py-3.5 bg-green-950/50 border-t border-green-800/80">
                <button
                  onClick={() => openEdit(i)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 border border-green-600 text-green-50 hover:bg-green-800 rounded-xl py-2 text-sm font-medium transition cursor-pointer"
                >
                  <Pencil size={14} />
                  Edit
                </button>
                <button
                  onClick={() => remove(i)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 border border-red-400/60 text-red-300 hover:bg-red-500/20 rounded-xl py-2 text-sm font-medium transition cursor-pointer"
                >
                  <Trash2 size={14} />
                  Delete
                </button>
              </div>
            </div>
          )
        })}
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
            <input
              required
              placeholder="e.g. Paddle"
              value={form.name}
              onChange={(e) => setField('name', e.target.value)}
              className={inputClass}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Price (₱)">
              <input
                required
                type="number"
                min="0"
                step="5"
                placeholder="100"
                value={form.price}
                onChange={(e) => setField('price', e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Charged">
              <select
                value={form.pricing_type}
                onChange={(e) => setField('pricing_type', e.target.value)}
                className={inputClass}
              >
                <option value="per_booking">Per booking</option>
                <option value="per_hour">Per hour</option>
              </select>
            </Field>
          </div>
          <Field label="Stock (total available)">
            <input
              required
              type="number"
              min="0"
              step="1"
              placeholder="50"
              value={form.stock}
              onChange={(e) => setField('stock', e.target.value)}
              className={inputClass}
            />
          </Field>

          <label className="flex items-center justify-between gap-3 rounded-xl border border-green-800 bg-green-900/60 p-3 cursor-pointer select-none">
            <div>
              <p className="text-sm font-medium text-white">Active</p>
              <p className="text-xs text-green-300">Customers can rent this item at checkout</p>
            </div>
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setField('is_active', e.target.checked)}
              className="sr-only peer"
            />
            <span className="relative w-10 h-5 bg-green-950 border border-green-700 rounded-full transition peer-checked:bg-green-500 peer-checked:border-green-400 after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:after:translate-x-5 shrink-0" />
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
  if (!p.is_active) return { label: 'Inactive', cls: 'bg-green-950 text-green-300/70 border border-green-800' }
  if (today < p.start_date) return { label: 'Upcoming', cls: 'bg-yellow-400 text-green-950' }
  if (today > p.end_date) return { label: 'Expired', cls: 'bg-red-500 text-white' }
  return { label: 'Running', cls: 'bg-green-500 text-green-950' }
}

const fmtDate = (s) =>
  new Date(`${s}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })

function PromosTab({ promos, loading, error, reload }) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyPromo)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [copiedId, setCopiedId] = useState(null)

  const today = new Date().toLocaleDateString('en-CA')

  const copyCode = (id, code) => {
    navigator.clipboard.writeText(code)
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 1600)
  }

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
      reload()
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
      reload()
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete')
    }
  }

  return (
    <div className="space-y-5">
      {/* Sub-bar inside content */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-green-950/75 backdrop-blur-xs border border-green-800/80 rounded-2xl px-4 py-3 text-white shadow-sm">
        <div className="flex items-center gap-2.5 text-sm text-green-100">
          <Tag size={17} className="text-green-400 shrink-0" />
          <span>Discount codes & seasonal offers ({promos.length} promo{promos.length === 1 ? '' : 's'})</span>
        </div>
        <button onClick={openAdd} className={solidBtn}>
          <Plus size={17} strokeWidth={2.5} />
          Add Promo
        </button>
      </div>

      {error && (
        <p className="bg-red-100 text-red-700 border border-red-300 p-3 rounded-xl text-sm">{error}</p>
      )}
      {loading && <p className="text-green-950 font-medium text-sm">Loading...</p>}

      {!loading && !error && promos.length === 0 && (
        <div className="bg-green-900 text-white border border-green-800 rounded-2xl p-10 text-center space-y-3 shadow-lg">
          <div className="h-12 w-12 rounded-2xl bg-green-950 border border-green-800 text-green-400 flex items-center justify-center mx-auto">
            <Tag size={22} />
          </div>
          <div>
            <p className="text-base font-bold text-white">No promos yet</p>
            <p className="text-xs text-green-300 mt-0.5">
              Create discount codes or date-based promos for your players.
            </p>
          </div>
          <button onClick={openAdd} className={solidBtn}>
            <Plus size={16} />
            Create First Promo
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
        {promos.map((p) => {
          const st = promoStatus(p, today)
          const isPct = p.discount_type === 'percentage'
          return (
            <div
              key={p.id}
              className="bg-green-900 text-white border border-green-800 hover:border-green-400/70 rounded-2xl overflow-hidden flex flex-col justify-between shadow-lg transition"
            >
              <div className="p-5 space-y-3.5">
                {/* Top Row: Icon + Name + Status */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-10 w-10 rounded-xl bg-green-950 border border-green-800 text-green-400 flex items-center justify-center shrink-0">
                      {isPct ? <Percent size={18} /> : <Banknote size={18} />}
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-lg font-bold text-white truncate">{p.name}</h2>
                      <p className="text-xs text-green-300">
                        {isPct ? 'Percentage discount' : 'Fixed amount off'}
                      </p>
                    </div>
                  </div>
                  <span className={`shrink-0 text-xs font-bold px-3 py-1 rounded-full ${st.cls}`}>
                    {st.label}
                  </span>
                </div>

                {/* Big Discount + Click-to-Copy Code Badge */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <p className="text-2xl font-bold text-green-300 leading-none">
                    {isPct ? `${Number(p.discount_value)}% OFF` : `${money(p.discount_value)} OFF`}
                  </p>

                  {p.code && (
                    <button
                      type="button"
                      onClick={() => copyCode(p.id, p.code)}
                      title="Click to copy code"
                      className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold bg-green-950 hover:bg-green-800 border border-dashed border-green-500/70 text-green-200 rounded-lg px-2.5 py-1 transition cursor-pointer"
                    >
                      <span>{p.code}</span>
                      {copiedId === p.id ? (
                        <Check size={12} className="text-green-400" />
                      ) : (
                        <Copy size={12} className="text-green-400/80" />
                      )}
                    </button>
                  )}
                </div>

                {p.description && (
                  <p className="text-sm text-green-100/90 line-clamp-2">{p.description}</p>
                )}

                <div className="flex items-center gap-1.5 text-xs text-green-200/85 pt-0.5">
                  <Calendar size={13} className="text-green-400 shrink-0" />
                  <span>
                    {fmtDate(p.start_date)} – {fmtDate(p.end_date)}
                  </span>
                </div>
              </div>

              {/* Card Footer Actions */}
              <div className="flex gap-2 px-5 py-3.5 bg-green-950/50 border-t border-green-800/80">
                <button
                  onClick={() => openEdit(p)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 border border-green-600 text-green-50 hover:bg-green-800 rounded-xl py-2 text-sm font-medium transition cursor-pointer"
                >
                  <Pencil size={14} />
                  Edit
                </button>
                <button
                  onClick={() => remove(p)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 border border-red-400/60 text-red-300 hover:bg-red-500/20 rounded-xl py-2 text-sm font-medium transition cursor-pointer"
                >
                  <Trash2 size={14} />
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
            <input
              required
              placeholder="e.g. Weekday Discount"
              value={form.name}
              onChange={(e) => setField('name', e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Promo code (optional)">
            <input
              placeholder="e.g. WEEKDAY10"
              value={form.code}
              onChange={(e) => setField('code', e.target.value.toUpperCase())}
              className={`${inputClass} font-mono uppercase`}
            />
          </Field>
          <Field label="Description (optional)">
            <textarea
              rows="2"
              placeholder="Short note about this promo..."
              value={form.description}
              onChange={(e) => setField('description', e.target.value)}
              className={inputClass}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Discount type">
              <select
                value={form.discount_type}
                onChange={(e) => setField('discount_type', e.target.value)}
                className={inputClass}
              >
                <option value="percentage">Percentage (%)</option>
                <option value="fixed">Fixed amount (₱)</option>
              </select>
            </Field>
            <Field label="Value">
              <input
                required
                type="number"
                min="0"
                step="any"
                placeholder={form.discount_type === 'percentage' ? '10' : '100'}
                value={form.discount_value}
                onChange={(e) => setField('discount_value', e.target.value)}
                className={inputClass}
              />
            </Field>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Start date">
              <input
                required
                type="date"
                value={form.start_date}
                onChange={(e) => setField('start_date', e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="End date">
              <input
                required
                type="date"
                min={form.start_date}
                value={form.end_date}
                onChange={(e) => setField('end_date', e.target.value)}
                className={inputClass}
              />
            </Field>
          </div>

          <label className="flex items-center justify-between gap-3 rounded-xl border border-green-800 bg-green-900/60 p-3 cursor-pointer select-none">
            <div>
              <p className="text-sm font-medium text-white">Active</p>
              <p className="text-xs text-green-300">Allow customers to apply this promo</p>
            </div>
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setField('is_active', e.target.checked)}
              className="sr-only peer"
            />
            <span className="relative w-10 h-5 bg-green-950 border border-green-700 rounded-full transition peer-checked:bg-green-500 peer-checked:border-green-400 after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:after:translate-x-5 shrink-0" />
          </label>
        </Modal>
      )}
    </div>
  )
}

/* ================= PAGE ================= */

export default function Pricing() {
  const [tab, setTab] = useState('rentals')
  const [rentals, setRentals] = useState([])
  const [promos, setPromos] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadAll = async () => {
    try {
      const [rRes, pRes] = await Promise.all([
        api.get('/pricing/rentals'),
        api.get('/pricing/promos'),
      ])
      setRentals(rRes.data)
      setPromos(pRes.data)
      setError('')
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load pricing data')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadAll()
  }, [])

  const tabs = [
    { key: 'rentals', label: 'Rentals', count: rentals.length, icon: Package },
    { key: 'promos', label: 'Promos', count: promos.length, icon: Tag },
  ]

  return (
    <div className="space-y-5">
      {/* Unified Page Header + Segmented Tab Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-green-950">Pricing & Promos</h1>
          <p className="text-green-950/75 text-sm">
            Manage rental equipment rates and promotional discount codes
          </p>
        </div>

        <div className="inline-flex self-start sm:self-auto bg-white/85 border border-green-300 rounded-2xl p-1.5 shadow-2xs">
          {tabs.map(({ key, label, count, icon: Icon }) => {
            const active = tab === key
            return (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-green-900 text-white shadow-sm'
                    : 'text-green-950/75 hover:text-green-950 hover:bg-green-900/10'
                }`}
              >
                <Icon size={15} className={active ? 'text-green-400' : 'text-green-800'} />
                <span>{label}</span>
                <span
                  className={`text-xs px-2 py-0.5 rounded-full ${
                    active ? 'bg-green-500 text-green-950 font-bold' : 'bg-green-950/10 text-green-950'
                  }`}
                >
                  {count}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {tab === 'rentals' ? (
        <RentalsTab items={rentals} loading={loading} error={error} reload={loadAll} />
      ) : (
        <PromosTab promos={promos} loading={loading} error={error} reload={loadAll} />
      )}
    </div>
  )
}