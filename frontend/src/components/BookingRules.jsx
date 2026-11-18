import { useEffect, useState } from 'react'
import { SlidersHorizontal, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react'
import api from '../services/api'

const inputClass =
  'w-full rounded-lg pl-3 pr-10 py-2 text-sm font-semibold bg-green-950 text-white border border-green-700 hover:border-green-500 focus:outline-none focus:border-green-400 transition'

export default function BookingRules() {
  const [form, setForm] = useState({ max_hours_per_booking: '4', max_hours_per_day: '0' })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')

  useEffect(() => {
    api
      .get('/settings/rules')
      .then(({ data }) =>
        setForm({
          max_hours_per_booking: String(data.max_hours_per_booking),
          max_hours_per_day: String(data.max_hours_per_day),
        })
      )
      .catch((err) => setError(err.response?.data?.message || 'Failed to load rules'))
      .finally(() => setLoading(false))
  }, [])

  const save = async (e) => {
    e.preventDefault()
    setError('')
    setMsg('')
    setSaving(true)
    try {
      const { data } = await api.put('/settings/rules', form)
      setMsg(data.message)
      setTimeout(() => setMsg(''), 3000)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return null

  return (
    <form
      onSubmit={save}
      className="bg-green-900 text-white border border-green-800 rounded-2xl p-4 sm:p-5 shadow-lg space-y-3"
    >
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        {/* Title & Subtitle */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="h-9 w-9 rounded-xl bg-green-950/80 border border-green-700 text-green-400 flex items-center justify-center shrink-0">
            <SlidersHorizontal size={17} />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">Booking rules</h2>
            <p className="text-xs text-green-300">Applies to all courts</p>
          </div>
        </div>

        {/* Compact Number Inputs + Save Button */}
        <div className="flex flex-col sm:flex-row sm:items-end flex-wrap gap-3 xl:ml-auto">
          <div className="bg-green-950/50 border border-green-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between sm:justify-start gap-3">
            <div>
              <label
                htmlFor="max-per-booking"
                className="block text-xs font-medium text-green-100"
              >
                Max per booking
              </label>
              <span className="block text-[11px] text-green-300/80">1 to 12 hours</span>
            </div>
            <div className="relative w-24 shrink-0">
              <input
                id="max-per-booking"
                type="number"
                min="1"
                max="12"
                required
                value={form.max_hours_per_booking}
                onChange={(e) => setForm({ ...form, max_hours_per_booking: e.target.value })}
                className={inputClass}
              />
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-green-400">
                hrs
              </span>
            </div>
          </div>

          <div className="bg-green-950/50 border border-green-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between sm:justify-start gap-3">
            <div>
              <label htmlFor="max-per-day" className="block text-xs font-medium text-green-100">
                Max per customer / day
              </label>
              <span className="block text-[11px] text-green-300/80">0 = no limit</span>
            </div>
            <div className="relative w-24 shrink-0">
              <input
                id="max-per-day"
                type="number"
                min="0"
                max="24"
                required
                value={form.max_hours_per_day}
                onChange={(e) => setForm({ ...form, max_hours_per_day: e.target.value })}
                className={inputClass}
              />
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-green-400">
                hrs
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 self-stretch sm:self-center">
            {msg && (
              <span className="inline-flex items-center gap-1 text-xs text-green-300 font-medium">
                <CheckCircle2 size={14} />
                {msg}
              </span>
            )}
            <button
              disabled={saving}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 bg-green-500 hover:bg-green-400 text-green-950 font-semibold rounded-lg px-5 py-2.5 text-sm disabled:opacity-50 transition shrink-0"
            >
              {saving && <Loader2 size={14} className="animate-spin" />}
              {saving ? 'Saving...' : 'Save rules'}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 bg-red-500/20 text-red-200 border border-red-400/40 text-xs p-2.5 rounded-lg">
          <AlertCircle size={14} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </form>
  )
}