import { useEffect, useState } from 'react'
import {
  Plus,
  Trash2,
  QrCode,
  Banknote,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ShieldAlert,
  X,
  CreditCard,
} from 'lucide-react'
import api from '../../services/api'
import { useAuth } from '../../context/AuthContext'
import { getImageUrl } from '../../utils/imageUrl'

const inputClass =
  'w-full rounded-xl px-3.5 py-2.5 text-sm bg-green-950 text-white placeholder-green-300/60 border border-green-700 hover:border-green-500 focus:outline-none focus:border-green-400 transition'

const emptyAddForm = {
  label: '',
  account_name: '',
  account_number: '',
  instructions: '',
  requires_receipt: true,
  sort_order: 0,
  qr: null,
  qrPreview: null,
}

export default function PaymentSettings() {
  const { user } = useAuth()
  const isDefaultAdmin =
    user?.role === 'admin' && Boolean(user?.is_default_admin ?? user?.isDefaultAdmin)

  const [methods, setMethods] = useState([])
  const [selectedCode, setSelectedCode] = useState('gcash')

  // Direct inline edit fields for the currently selected payment method
  const [detailForm, setDetailForm] = useState({
    label: '',
    account_name: '',
    account_number: '',
    instructions: '',
    requires_receipt: true,
    remove_qr: false,
    qr: null,
    qrPreview: null,
  })

  // Add new payment method modal (e.g., Maya, Bank Transfer)
  const [addOpen, setAddOpen] = useState(false)
  const [addForm, setAddForm] = useState(emptyAddForm)
  const [adding, setAdding] = useState(false)

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState(null)
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')

  const syncDetailForm = (pm) => {
    if (!pm) return
    setDetailForm({
      label: pm.label || '',
      account_name: pm.account_name || '',
      account_number: pm.account_number || '',
      instructions: pm.instructions || '',
      requires_receipt: Boolean(pm.requires_receipt),
      remove_qr: false,
      qr: null,
      qrPreview: null,
    })
  }

  const loadMethods = async (preferredCode = null) => {
    setLoading(true)
    setError('')
    try {
      const { data } = await api.get('/settings/payment-methods/all')
      const list = Array.isArray(data) ? data : []
      setMethods(list)

      const targetCode =
        preferredCode ||
        (list.some((m) => m.code === selectedCode) ? selectedCode : list[0]?.code || 'gcash')

      setSelectedCode(targetCode)
      const found = list.find((m) => m.code === targetCode) || list[0]
      if (found) syncDetailForm(found)
    } catch (err) {
      setError(
        err.response?.data?.message ||
          'Only the default admin can access and manage payment settings.'
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!isDefaultAdmin) {
      setLoading(false)
      return
    }
    loadMethods()
  }, [isDefaultAdmin])

  if (!isDefaultAdmin) {
    return (
      <div className="max-w-2xl mx-auto">
        <div className="bg-red-950/90 border-2 border-red-400/50 text-red-100 rounded-2xl p-6 shadow-xl space-y-2">
          <div className="flex items-center gap-2 text-red-300 font-bold text-base">
            <ShieldAlert size={20} />
            <span>Default Admin Access Only</span>
          </div>
          <p className="text-sm text-red-100/90">
            Payment settings are restricted exclusively to the default admin account.
          </p>
        </div>
      </div>
    )
  }

  const selectedMethod = methods.find((m) => m.code === selectedCode) || methods[0] || null

  const handleSelectMethod = (pm) => {
    setSelectedCode(pm.code)
    syncDetailForm(pm)
    setError('')
  }

  const handleDetailQrChange = (e) => {
    const f = e.target.files?.[0]
    if (!f) return
    if (f.size > 5 * 1024 * 1024) {
      setError('QR image must be 5MB or less')
      return
    }
    setError('')
    setDetailForm((prev) => ({
      ...prev,
      qr: f,
      qrPreview: URL.createObjectURL(f),
      remove_qr: false,
    }))
  }

  const handleSaveSelectedDetails = async (e) => {
    e.preventDefault()
    if (!selectedMethod) return
    if (!detailForm.label.trim()) {
      setError('Method name is required')
      return
    }

    setSaving(true)
    setError('')
    setMsg('')

    const fd = new FormData()
    fd.append('label', detailForm.label.trim())
    fd.append('account_name', detailForm.account_name.trim())
    fd.append('account_number', detailForm.account_number.trim())
    fd.append('instructions', detailForm.instructions.trim())
    fd.append('requires_receipt', detailForm.requires_receipt ? 'true' : 'false')
    fd.append('remove_qr', detailForm.remove_qr ? 'true' : 'false')
    if (detailForm.qr) fd.append('qr', detailForm.qr)

    try {
      const { data } = await api.put(`/settings/payment-methods/${selectedMethod.id}`, fd)
      setMsg(data.message || `${detailForm.label} details saved`)
      await loadMethods(selectedMethod.code)
      setTimeout(() => setMsg(''), 2500)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save payment details')
    } finally {
      setSaving(false)
    }
  }

  const handleToggleActive = async (pm) => {
    setBusyId(pm.id)
    setError('')
    setMsg('')
    try {
      await api.put(`/settings/payment-methods/${pm.id}`, {
        is_active: !pm.is_active,
      })
      setMsg(`${pm.label} ${!pm.is_active ? 'enabled' : 'disabled'}`)
      await loadMethods(selectedCode)
      setTimeout(() => setMsg(''), 2000)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to toggle status')
    } finally {
      setBusyId(null)
    }
  }

  const handleAddQrChange = (e) => {
    const f = e.target.files?.[0]
    if (!f) return
    if (f.size > 5 * 1024 * 1024) {
      setError('QR image must be 5MB or less')
      return
    }
    setError('')
    setAddForm((prev) => ({
      ...prev,
      qr: f,
      qrPreview: URL.createObjectURL(f),
    }))
  }

  const handleCreateMethod = async (e) => {
    e.preventDefault()
    if (!addForm.label.trim()) {
      setError('Please enter a payment method name (e.g. Maya)')
      return
    }

    setAdding(true)
    setError('')
    setMsg('')

    const fd = new FormData()
    fd.append('label', addForm.label.trim())
    fd.append('account_name', addForm.account_name.trim())
    fd.append('account_number', addForm.account_number.trim())
    fd.append('instructions', addForm.instructions.trim())
    fd.append('requires_receipt', addForm.requires_receipt ? 'true' : 'false')
    fd.append('sort_order', String(Number(addForm.sort_order) || methods.length + 1))
    if (addForm.qr) fd.append('qr', addForm.qr)

    try {
      const { data } = await api.post('/settings/payment-methods', fd)
      const createdCode = addForm.label
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '')
      setMsg(data.message || `${addForm.label} added`)
      setAddForm(emptyAddForm)
      setAddOpen(false)
      await loadMethods(createdCode)
      setTimeout(() => setMsg(''), 2500)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add payment method')
    } finally {
      setAdding(false)
    }
  }

  const handleDelete = async (pm) => {
    if (!window.confirm(`Delete payment method "${pm.label}"?`)) return
    setBusyId(pm.id)
    setError('')
    setMsg('')
    try {
      await api.delete(`/settings/payment-methods/${pm.id}`)
      setMsg(`Removed ${pm.label}`)
      await loadMethods(selectedCode === pm.code ? 'gcash' : selectedCode)
      setTimeout(() => setMsg(''), 2000)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to remove payment method')
    } finally {
      setBusyId(null)
    }
  }

  const activeMethods = methods.filter((m) => m.is_active)
  const shownDetailQr =
    detailForm.qrPreview ||
    (!detailForm.remove_qr && selectedMethod?.qr_image ? getImageUrl(selectedMethod.qr_image) : null)

  const previewMethod =
    activeMethods.find((m) => m.code === selectedCode) || activeMethods[0] || null

  return (
    <div className="max-w-6xl mx-auto space-y-5 pb-10">
      {/* Header + Add Payment Method Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-bold text-green-950">Payment Settings</h1>
            <span className="inline-flex items-center gap-1 text-xs font-bold bg-green-950 text-green-300 border border-green-800 px-2.5 py-1 rounded-full">
              <ShieldAlert size={12} className="text-green-400" />
              Default Admin Only
            </span>
          </div>
          <p className="text-green-950/75 text-sm mt-0.5">
            Manage account details, QR codes, and enable/disable payment modes for checkout
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setAddForm({ ...emptyAddForm, sort_order: methods.length + 1 })
            setAddOpen(true)
            setError('')
          }}
          className="inline-flex items-center justify-center gap-2 self-start sm:self-auto bg-green-500 hover:bg-green-400 text-green-950 font-bold text-sm rounded-xl px-4 py-2.5 shadow-sm transition cursor-pointer"
        >
          <Plus size={17} strokeWidth={2.5} />
          Add Payment Method
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 bg-red-100 text-red-700 border border-red-300 p-3.5 rounded-xl text-sm">
          <AlertCircle size={16} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {msg && (
        <div className="flex items-center gap-2 bg-green-100 text-green-900 border border-green-300 p-3.5 rounded-xl text-sm font-medium">
          <CheckCircle2 size={16} className="shrink-0 text-green-700" />
          <span>{msg}</span>
        </div>
      )}

      {loading ? (
        <p className="text-green-950 font-medium text-sm">Loading payment methods...</p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT: Method Switcher + Direct Account Details Form (7 cols) */}
          <section className="lg:col-span-7 bg-green-900 text-white border border-green-800 rounded-2xl overflow-hidden shadow-lg">
            <div className="p-5 sm:p-6 space-y-5">
              {/* Method List with Enable/Disable Switch */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-green-300 flex items-center gap-1.5">
                    <CreditCard size={14} /> Payment Modes ({activeMethods.length}/{methods.length} active)
                  </h2>
                  <span className="text-xs text-green-300/75">Click a mode to edit details</span>
                </div>

                <div className="space-y-2">
                  {methods.map((pm) => {
                    const isSelected = selectedMethod?.code === pm.code
                    const isBuiltIn = ['gcash', 'cash'].includes(pm.code)
                    return (
                      <div
                        key={pm.id}
                        onClick={() => handleSelectMethod(pm)}
                        className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 transition cursor-pointer ${
                          isSelected
                            ? 'bg-green-950 border-green-400 shadow-sm'
                            : 'bg-green-950/60 border-green-800 hover:border-green-600'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {pm.qr_image ? (
                            <img
                              src={getImageUrl(pm.qr_image)}
                              alt={pm.label}
                              className="h-11 w-11 rounded-lg object-contain bg-white p-0.5 shrink-0"
                            />
                          ) : (
                            <div className="h-11 w-11 rounded-lg bg-green-900 border border-green-800 text-green-300 flex items-center justify-center shrink-0">
                              {pm.requires_receipt ? <QrCode size={18} /> : <Banknote size={18} />}
                            </div>
                          )}

                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-sm text-white">{pm.label}</span>
                              <span
                                className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                                  pm.is_active
                                    ? 'bg-emerald-400 text-green-950'
                                    : 'bg-stone-600 text-stone-200'
                                }`}
                              >
                                {pm.is_active ? 'Enabled' : 'Disabled'}
                              </span>
                            </div>
                            <p className="text-xs text-green-200/85 truncate">
                              {pm.requires_receipt
                                ? `${pm.account_name || 'No account name'} · ${pm.account_number || 'No number'}`
                                : 'Pay at the venue (no screenshot)'}
                            </p>
                          </div>
                        </div>

                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="flex items-center gap-2 shrink-0"
                        >
                          <button
                            type="button"
                            role="switch"
                            aria-checked={Boolean(pm.is_active)}
                            disabled={busyId === pm.id}
                            onClick={() => handleToggleActive(pm)}
                            title={pm.is_active ? 'Disable' : 'Enable'}
                            className={`relative h-7 w-12 rounded-full transition cursor-pointer disabled:opacity-50 ${
                              pm.is_active
                                ? 'bg-green-500'
                                : 'bg-green-950 border border-green-700'
                            }`}
                          >
                            <span
                              className={`absolute top-0.5 h-6 w-6 rounded-full bg-white transition-all ${
                                pm.is_active ? 'left-[22px]' : 'left-0.5'
                              }`}
                            />
                          </button>

                          {!isBuiltIn && (
                            <button
                              type="button"
                              disabled={busyId === pm.id}
                              onClick={() => handleDelete(pm)}
                              title="Delete method"
                              className="p-2 rounded-lg border border-red-400/60 text-red-300 hover:bg-red-500/20 transition cursor-pointer"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Direct Account Name, Number & QR Form for Selected Method */}
              {selectedMethod && (
                <form
                  onSubmit={handleSaveSelectedDetails}
                  className="border-t border-green-800 pt-5 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="font-bold text-green-300">
                        {detailForm.label || selectedMethod.label} Account Details
                      </h2>
                      <p className="text-xs text-green-200">
                        Shown to customers during checkout when {selectedMethod.label} is selected
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block text-xs text-green-200">
                      Method label
                      <input
                        required
                        value={detailForm.label}
                        onChange={(e) => setDetailForm({ ...detailForm, label: e.target.value })}
                        className={`${inputClass} mt-1`}
                      />
                    </label>

                    <label className="flex items-end pb-1">
                      <span className="w-full flex items-center justify-between gap-2 bg-green-950/75 border border-green-800 rounded-xl px-3.5 py-2.5 text-xs text-green-100 cursor-pointer">
                        <span>Require screenshot</span>
                        <input
                          type="checkbox"
                          checked={detailForm.requires_receipt}
                          onChange={(e) =>
                            setDetailForm({ ...detailForm, requires_receipt: e.target.checked })
                          }
                          className="h-4 w-4 accent-green-500 rounded cursor-pointer"
                        />
                      </span>
                    </label>
                  </div>

                  {detailForm.requires_receipt && (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="block text-xs text-green-200">
                          Account name
                          <input
                            placeholder="e.g. Juan Dela Cruz"
                            value={detailForm.account_name}
                            onChange={(e) =>
                              setDetailForm({ ...detailForm, account_name: e.target.value })
                            }
                            className={`${inputClass} mt-1`}
                          />
                        </label>

                        <label className="block text-xs text-green-200">
                          Account / Wallet number
                          <input
                            placeholder="e.g. 09123456789"
                            value={detailForm.account_number}
                            onChange={(e) =>
                              setDetailForm({ ...detailForm, account_number: e.target.value })
                            }
                            className={`${inputClass} mt-1`}
                          />
                        </label>
                      </div>

                      <div className="space-y-2">
                        <span className="block text-xs text-green-200">QR code</span>
                        <input
                          id="detail-qr-input"
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={handleDetailQrChange}
                          className="hidden"
                        />
                        <div className="flex flex-col sm:flex-row items-center gap-4">
                          <label
                            htmlFor="detail-qr-input"
                            className="relative h-44 w-44 shrink-0 cursor-pointer overflow-hidden rounded-xl border-2 border-dashed border-green-700 bg-green-950/60 flex items-center justify-center text-center transition hover:border-green-400"
                          >
                            {shownDetailQr ? (
                              <img
                                src={shownDetailQr}
                                alt="Payment QR"
                                className="h-full w-full object-contain bg-white"
                              />
                            ) : (
                              <span className="text-xs text-green-200 px-2">No QR yet</span>
                            )}
                          </label>

                          <div className="flex-1 w-full flex flex-col gap-2">
                            <label
                              htmlFor="detail-qr-input"
                              className="block cursor-pointer rounded-xl border border-green-500 px-4 py-2 text-center text-xs font-semibold text-green-50 hover:bg-green-800 transition"
                            >
                              {shownDetailQr ? 'Change QR image' : 'Upload QR image'}
                            </label>
                            {shownDetailQr && (
                              <button
                                type="button"
                                onClick={() =>
                                  setDetailForm((prev) => ({
                                    ...prev,
                                    qr: null,
                                    qrPreview: null,
                                    remove_qr: true,
                                  }))
                                }
                                className="rounded-xl border border-red-400/60 px-4 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/20 transition cursor-pointer"
                              >
                                Remove QR
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </>
                  )}

                  <label className="block text-xs text-green-200">
                    Customer instructions (optional)
                    <input
                      placeholder="e.g. Send payment then upload screenshot"
                      value={detailForm.instructions}
                      onChange={(e) =>
                        setDetailForm({ ...detailForm, instructions: e.target.value })
                      }
                      className={`${inputClass} mt-1`}
                    />
                  </label>

                  <div className="pt-2 flex justify-end">
                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex items-center gap-2 rounded-xl bg-green-500 hover:bg-green-400 text-green-950 font-bold px-6 py-2.5 text-sm disabled:opacity-50 transition cursor-pointer"
                    >
                      {saving && <Loader2 size={14} className="animate-spin" />}
                      {saving ? 'Saving...' : 'Save changes'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </section>

          {/* RIGHT: Live Customer Checkout Preview (5 cols) */}
          <aside className="lg:col-span-5 bg-green-950 border border-green-800 text-white rounded-2xl p-5 sm:p-6 flex flex-col shadow-lg">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-bold text-green-300">Customer preview</h2>
              <span className="text-xs text-green-300/80">Live</span>
            </div>

            {activeMethods.length === 0 ? (
              <div className="bg-green-900/50 border border-green-800 rounded-xl p-8 text-center text-xs text-green-300">
                No active payment methods. Toggle a method ON to preview.
              </div>
            ) : (
              <div className="flex-1 flex items-center justify-center">
                <div className="w-full max-w-md bg-green-900 border border-green-800 rounded-2xl p-6 space-y-4 text-center shadow-lg">
                  <div className="flex items-center justify-center gap-2 flex-wrap">
                    {activeMethods.map((m) => (
                      <button
                        key={m.code}
                        type="button"
                        onClick={() => handleSelectMethod(m)}
                        className={`text-xs font-semibold rounded-full px-3.5 py-1 transition cursor-pointer ${
                          previewMethod?.code === m.code
                            ? 'bg-green-500 text-green-950'
                            : 'border border-green-500 text-green-200 hover:bg-green-800'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  {previewMethod && (
                    <>
                      <p className="text-sm text-green-100">
                        {previewMethod.requires_receipt ? (
                          <>
                            Scan ({previewMethod.label}) and pay{' '}
                            <span className="font-bold text-green-300">₱XXX.00</span>
                          </>
                        ) : (
                          <>
                            Pay <span className="font-bold text-green-300">₱XXX.00</span> via{' '}
                            {previewMethod.label}
                          </>
                        )}
                      </p>

                      {previewMethod.requires_receipt && (
                        <div className="mx-auto h-64 w-64 rounded-xl bg-white p-2 overflow-hidden flex items-center justify-center shadow-inner">
                          {(previewMethod.code === selectedCode ? getImageUrl(shownDetailQr) : previewMethod.qr_image ? getImageUrl(previewMethod.qr_image) : null) ? (
                            <img
                              src={
                                previewMethod.code === selectedCode
                                  ? getImageUrl(shownDetailQr)
                                  : getImageUrl(previewMethod.qr_image)
                              }
                              alt="QR preview"
                              className="h-full w-full object-contain"
                            />
                          ) : (
                            <span className="text-sm text-gray-400">No QR yet</span>
                          )}
                        </div>
                      )}

                      <div className="text-sm space-y-0.5">
                        <p className="font-bold text-white">
                          {(previewMethod.code === selectedCode
                            ? detailForm.account_name
                            : previewMethod.account_name) || 'Account name'}
                        </p>
                        <p className="text-green-200 font-medium">
                          {(previewMethod.code === selectedCode
                            ? detailForm.account_number
                            : previewMethod.account_number) || '09XX XXX XXXX'}
                        </p>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            <p className="text-xs text-green-300 mt-4 text-center">
              This is how it appears at checkout. The amount shown is a sample.
            </p>
          </aside>
        </div>
      )}

      {/* ================= ADD PAYMENT METHOD MODAL (e.g. Maya) ================= */}
      {addOpen && (
        <div
          onClick={() => setAddOpen(false)}
          className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 z-50"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateMethod}
            className="bg-green-950 border border-green-800 text-white rounded-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto p-6 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-green-300">Add Payment Method</h2>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="p-1.5 rounded-lg text-green-300 hover:bg-green-900 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <label className="block text-xs text-green-200">
              Method Name <span className="text-red-300">*</span>
              <input
                required
                placeholder="e.g. Maya, Bank Transfer"
                value={addForm.label}
                onChange={(e) => setAddForm({ ...addForm, label: e.target.value })}
                className={`${inputClass} mt-1`}
              />
            </label>

            <label className="flex items-center justify-between gap-3 bg-green-900/60 border border-green-800 rounded-xl px-3.5 py-2.5 cursor-pointer select-none">
              <span className="text-xs font-semibold text-white">Require payment screenshot</span>
              <input
                type="checkbox"
                checked={addForm.requires_receipt}
                onChange={(e) => setAddForm({ ...addForm, requires_receipt: e.target.checked })}
                className="h-4 w-4 accent-green-500 rounded cursor-pointer"
              />
            </label>

            {addForm.requires_receipt && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block text-xs text-green-200">
                    Account Name
                    <input
                      placeholder="e.g. Juan Dela Cruz"
                      value={addForm.account_name}
                      onChange={(e) => setAddForm({ ...addForm, account_name: e.target.value })}
                      className={`${inputClass} mt-1`}
                    />
                  </label>
                  <label className="block text-xs text-green-200">
                    Account Number
                    <input
                      placeholder="e.g. 0918 XXX XXXX"
                      value={addForm.account_number}
                      onChange={(e) => setAddForm({ ...addForm, account_number: e.target.value })}
                      className={`${inputClass} mt-1`}
                    />
                  </label>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs text-green-200">
                    QR Image (optional)
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleAddQrChange}
                      className="mt-1 block w-full text-xs text-green-200 file:mr-3 file:rounded-lg file:border-0 file:bg-green-500 file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-green-950 cursor-pointer"
                    />
                  </label>
                  {addForm.qrPreview && (
                    <img
                      src={addForm.qrPreview}
                      alt="New QR preview"
                      className="h-24 w-24 object-contain rounded-xl bg-white p-1"
                    />
                  )}
                </div>
              </>
            )}

            <label className="block text-xs text-green-200">
              Customer Instructions (optional)
              <input
                placeholder="e.g. Send via Maya and upload receipt"
                value={addForm.instructions}
                onChange={(e) => setAddForm({ ...addForm, instructions: e.target.value })}
                className={`${inputClass} mt-1`}
              />
            </label>

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="flex-1 border border-green-700 text-green-100 hover:bg-green-900 rounded-xl py-2.5 text-sm font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={adding}
                className="flex-1 inline-flex items-center justify-center gap-1.5 bg-green-500 hover:bg-green-400 text-green-950 font-bold rounded-xl py-2.5 text-sm disabled:opacity-50 cursor-pointer"
              >
                {adding && <Loader2 size={14} className="animate-spin" />}
                {adding ? 'Adding...' : 'Add Method'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}