import { useEffect, useState } from 'react'
import { Check, X } from 'lucide-react'
import api from '../../services/api'

const inputClass =
  'w-full rounded-lg p-2.5 text-base bg-green-950 text-white placeholder-green-300 border border-green-700 focus:outline-none focus:border-green-400'

export default function PaymentSettings() {
  const [form, setForm] = useState({ gcash_name: '', gcash_number: '' })
  const [cashEnabled, setCashEnabled] = useState(true)
  const [currentQr, setCurrentQr] = useState('')
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [removeQr, setRemoveQr] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')

  const load = async () => {
    try {
      const { data } = await api.get('/settings/payment')
      setForm({ gcash_name: data.gcash_name, gcash_number: data.gcash_number })
      setCashEnabled(data.cash_enabled)
      setCurrentQr(data.gcash_qr)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load settings')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const handleFile = (e) => {
    const f = e.target.files[0]
    if (!f) return
    if (f.size > 2 * 1024 * 1024) {
      setError('Image must be 2MB or less')
      return
    }
    setError('')
    setFile(f)
    setPreview(URL.createObjectURL(f))
    setRemoveQr(false)
  }

  const clearQr = () => {
    setFile(null)
    setPreview(null)
    setRemoveQr(true)
  }

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setMsg('')
    setSaving(true)

    const body = new FormData()
    body.append('gcash_name', form.gcash_name)
    body.append('gcash_number', form.gcash_number)
    body.append('cash_enabled', String(cashEnabled))
    body.append('remove_qr', String(removeQr))
    if (file) body.append('qr', file)

    try {
      const { data } = await api.put('/settings/payment', body)
      setMsg(data.message)
      setTimeout(() => setMsg(''), 3000)
      setFile(null)
      setPreview(null)
      setRemoveQr(false)
      await load()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  const shownQr = preview || (!removeQr && currentQr ? `/uploads/${currentQr}` : null)
  const gcashSet = !!(form.gcash_number.trim() || shownQr)

  const checks = [
    { label: 'Account name', ok: !!form.gcash_name.trim() },
    { label: 'GCash number', ok: !!form.gcash_number.trim() },
    { label: 'QR code', ok: !!shownQr },
  ]
  const ready = checks.every((c) => c.ok)

  return (
    <div>
      {/* header */}
      <div className="mb-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl sm:text-3xl font-bold text-green-950">Payment Settings</h1>
          {!loading && (
            <span
              title={ready ? 'Name, number and QR are all set' : 'Complete the checklist below'}
              className={`text-xs font-semibold px-3 py-1 rounded-full ${
                ready ? 'bg-green-500 text-green-950' : 'bg-yellow-400 text-green-950'
              }`}
            >
              {ready ? 'Ready' : 'Incomplete'}
            </span>
          )}
        </div>
        <p className="text-gray-900 text-sm">Choose how customers can pay for their bookings</p>
      </div>

      {loading && <p className="text-gray-900">Loading...</p>}

      {!loading && (
        <>
          {/* checklist */}
          <div className="mb-5">
            <div className="flex flex-wrap gap-2">
              {checks.map((c) => (
                <span
                  key={c.label}
                  className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm ${
                    c.ok
                      ? 'bg-green-900 text-white'
                      : 'bg-white/70 text-green-900 border border-green-300'
                  }`}
                >
                  <span
                    className={`h-4 w-4 rounded-full flex items-center justify-center ${
                      c.ok ? 'bg-green-500 text-green-950' : 'bg-green-200 text-green-800'
                    }`}
                  >
                    {c.ok ? <Check size={10} strokeWidth={3} /> : <X size={10} strokeWidth={3} />}
                  </span>
                  {c.label}
                </span>
              ))}
            </div>
            <p className="text-s text-gray-900 mt-2">
              Customers can choose GCash once a QR or number is saved.
            </p>
          </div>

          <form onSubmit={submit} className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
            {/* form card */}
            <section className="bg-green-900 text-white border border-green-800 rounded-2xl flex flex-col overflow-hidden">
              <div className="p-5 sm:p-6 space-y-6 flex-1">
                {error && (
                  <p className="bg-red-500/20 text-red-200 border border-red-400/40 text-sm p-2 rounded-lg">
                    {error}
                  </p>
                )}

                {/* account details */}
                <div>
                  <h2 className="font-bold text-green-300">Account details</h2>
                  <p className="text-xs text-green-200 mb-3">Shown to customers beside the QR</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block text-xs text-green-200">
                      Account name
                      <input
                        placeholder="e.g. Juan Dela Cruz"
                        value={form.gcash_name}
                        onChange={(e) => setForm({ ...form, gcash_name: e.target.value })}
                        className={`${inputClass} mt-1`}
                      />
                    </label>
                    <label className="block text-xs text-green-200">
                      GCash number
                      <input
                        placeholder="e.g. 09123456789"
                        value={form.gcash_number}
                        onChange={(e) => setForm({ ...form, gcash_number: e.target.value })}
                        className={`${inputClass} mt-1`}
                      />
                    </label>
                  </div>
                </div>

                {/* cash */}
                <div className="border-t border-green-800 pt-6">
                  <h2 className="font-bold text-green-300">Cash payments</h2>
                  <p className="text-xs text-green-200 mb-3">
                    Turn off to require GCash, so customers cannot reserve without paying
                  </p>

                  <div className="flex items-center justify-between gap-4 rounded-xl border border-green-800 bg-green-950/40 p-4">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">
                        {cashEnabled ? 'Cash is accepted' : 'Cash is turned off'}
                      </p>
                      <p className="text-xs text-green-300">
                        {cashEnabled
                          ? 'Customers can reserve now and pay at the venue.'
                          : 'Customers must pay through GCash and upload a screenshot.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={cashEnabled}
                      onClick={() => setCashEnabled((v) => !v)}
                      className={`relative h-7 w-12 shrink-0 rounded-full transition ${
                        cashEnabled ? 'bg-green-500' : 'bg-green-950 border border-green-700'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 h-6 w-6 rounded-full bg-white transition-all ${
                          cashEnabled ? 'left-[22px]' : 'left-0.5'
                        }`}
                      />
                    </button>
                  </div>

                  {!cashEnabled && !gcashSet && (
                    <p className="mt-2 text-xs text-yellow-200">
                      Customers cannot book until GCash is set up or cash is turned on.
                    </p>
                  )}
                </div>

                {/* QR */}
                <div className="border-t border-green-800 pt-6">
                  <h2 className="font-bold text-green-300">QR code</h2>
                  <p className="text-xs text-green-200 mb-3">Customers scan this when paying</p>

                  <input
                    id="qr-input"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleFile}
                    className="hidden"
                  />

                  <div className="flex flex-col sm:flex-row gap-5">
                    <label
                      htmlFor="qr-input"
                      className="relative mx-auto sm:mx-0 h-56 w-56 shrink-0 cursor-pointer overflow-hidden rounded-xl border-2 border-dashed border-green-700 bg-green-950/60 flex items-center justify-center text-center transition hover:border-green-400"
                    >
                      {shownQr ? (
                        <img
                          src={shownQr}
                          alt="GCash QR"
                          className="absolute inset-0 h-full w-full object-contain bg-white"
                        />
                      ) : (
                        <span className="px-2">
                          <span className="block text-3xl mb-1">📱</span>
                          <span className="text-sm text-green-100">No QR yet</span>
                        </span>
                      )}
                    </label>

                    <div className="flex-1 flex flex-col justify-center gap-3 rounded-xl border border-green-800 bg-green-950/40 p-4">
                      <p className="text-sm text-green-100">
                        {shownQr
                          ? 'Tip: use a clear, uncropped QR so it scans easily.'
                          : 'Upload your GCash QR so customers can pay.'}
                      </p>
                      <label
                        htmlFor="qr-input"
                        className="block cursor-pointer rounded-lg border border-green-500 px-4 py-2.5 text-center text-sm font-medium text-green-50 transition hover:bg-green-800"
                      >
                        {shownQr ? 'Change image' : 'Choose image'}
                      </label>
                      {shownQr && (
                        <button
                          type="button"
                          onClick={clearQr}
                          className="rounded-lg border border-red-400/60 px-4 py-2.5 text-sm text-red-300 transition hover:bg-red-500/20"
                        >
                          Remove
                        </button>
                      )}
                      <p className="text-xs text-green-300">JPG, PNG or WEBP · max 2MB</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* footer */}
              <div className="flex items-center justify-between gap-3 border-t border-green-800 bg-green-950/40 px-5 sm:px-6 py-4">
                <span className={`text-sm ${msg ? 'text-green-300' : 'text-green-200/70'}`}>
                  {msg || 'Changes apply right after saving.'}
                </span>
                <button
                  disabled={saving}
                  className="shrink-0 rounded-lg bg-green-500 px-6 py-2.5 font-semibold text-green-950 transition hover:bg-green-400 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save changes'}
                </button>
              </div>
            </section>

            {/* preview card */}
            <aside className="bg-green-950 border border-green-800 text-white rounded-2xl p-5 sm:p-6 flex flex-col">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-bold text-green-300">Customer preview</h2>
                <span className="text-xs text-green-300/80">Live</span>
              </div>

              <div className="flex-1 flex items-center justify-center">
                <div className="w-full max-w-md bg-green-900 border border-green-800 rounded-2xl p-6 sm:p-7 space-y-5 text-center shadow-lg">
                  <div className="flex items-center justify-center gap-2">
                    <span className="inline-block text-xs font-semibold bg-green-500 text-green-950 rounded-full px-3.5 py-1">
                      GCash
                    </span>
                    {cashEnabled && (
                      <span className="inline-block text-xs font-semibold border border-green-500 text-green-200 rounded-full px-3.5 py-1">
                        Cash
                      </span>
                    )}
                  </div>
                  <p className="text-base text-green-100">
                    Scan and pay exactly <span className="font-bold text-green-300">₱XXX.00</span>
                  </p>
                  <div className="mx-auto h-72 w-72 sm:h-80 sm:w-80 rounded-xl bg-white p-2 overflow-hidden flex items-center justify-center shadow-inner">
                    {shownQr ? (
                      <img src={shownQr} alt="QR preview" className="h-full w-full object-contain" />
                    ) : (
                      <span className="text-sm text-gray-400">No QR yet</span>
                    )}
                  </div>
                  <div className="text-base space-y-0.5">
                    <p className={form.gcash_name ? 'font-bold text-white' : 'text-green-400/60'}>
                      {form.gcash_name || 'Account name'}
                    </p>
                    <p className={form.gcash_number ? 'text-green-200 font-medium' : 'text-green-400/60'}>
                      {form.gcash_number || '09XX XXX XXXX'}
                    </p>
                  </div>
                </div>
              </div>

              <p className="text-xs text-green-300 mt-4 text-center">
                This is how it appears at checkout. The amount shown is a sample.
              </p>
            </aside>
          </form>
        </>
      )}
    </div>
  )
}