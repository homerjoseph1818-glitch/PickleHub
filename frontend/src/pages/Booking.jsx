import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Check, ChevronLeft, ChevronRight, Minus, Plus } from 'lucide-react'
import api from '../services/api'

const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
const toTime = (m) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const fmt12 = (t) => {
  const h = Number(t.slice(0, 2))
  return `${h % 12 || 12}:${t.slice(3, 5)} ${h >= 12 ? 'PM' : 'AM'}`
}
const money = (n) => `₱${Number(n).toFixed(2)}`
const fmtDate = (s) =>
  new Date(`${s}T00:00:00`).toLocaleDateString(undefined, {
    weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
  })

const STEPS = ['Date & time', 'Rentals', 'Review & pay']

const card = 'bg-green-900 text-white border border-green-800 rounded-2xl p-4 sm:p-6'
const inputClass =
  'rounded-lg p-2.5 text-base bg-green-950 text-white placeholder-green-300 border border-green-700 focus:outline-none focus:border-green-400 [color-scheme:dark]'
const primaryBtn =
  'bg-green-500 hover:bg-green-400 text-green-950 font-semibold rounded-lg px-6 py-2.5 disabled:opacity-50 disabled:cursor-not-allowed transition'
const ghostBtn =
  'border border-green-700 text-green-100 hover:bg-green-800 rounded-lg px-6 py-2.5 transition'
const stepBtn =
  'h-9 w-9 rounded-lg border border-green-600 flex items-center justify-center hover:bg-green-800 disabled:opacity-30 disabled:cursor-not-allowed transition'
const arrowBtn =
  'h-10 w-10 shrink-0 rounded-full border border-green-600 flex items-center justify-center text-green-100 hover:bg-green-800 transition'

export default function Booking() {
  const { courtId } = useParams()
  const navigate = useNavigate()
  const today = new Date().toLocaleDateString('en-CA')
  const touchX = useRef(null)

  const [courts, setCourts] = useState([])
  const [courtsLoaded, setCourtsLoaded] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [step, setStep] = useState(1)

  // step 1
  const [date, setDate] = useState(today)
  const [avail, setAvail] = useState(null)
  const [availLoading, setAvailLoading] = useState(false)
  const [start, setStart] = useState('')
  const [hours, setHours] = useState(1)
  const [slotHint, setSlotHint] = useState('')

  // step 2
  const [rentalItems, setRentalItems] = useState([])
  const [qty, setQty] = useState({})

  // step 3
  const [promoInput, setPromoInput] = useState('')
  const [promoCode, setPromoCode] = useState('')
  const [promoError, setPromoError] = useState('')
  const [quote, setQuote] = useState(null)
  const [quoteError, setQuoteError] = useState('')
  const [pay, setPay] = useState({
    gcash_name: '', gcash_number: '', gcash_qr: '', cash_enabled: true,
  })
  const [method, setMethod] = useState('gcash')
  const [copied, setCopied] = useState(false)
  const [receipt, setReceipt] = useState(null)
  const [receiptPreview, setReceiptPreview] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [done, setDone] = useState(null)

  const court = courts.find((c) => String(c.id) === String(courtId))
  const slots = avail?.slots || []
  const maxH = avail?.max_hours || 4
  const end = start ? toTime(toMin(start) + hours * 60) : ''

  // ilang magkakasunod na bakanteng oras mula sa isang simula
  const consecutiveFrom = (startTime) => {
    const idx = slots.findIndex((x) => x.start === startTime)
    let n = 0
    while (idx >= 0 && n < maxH && slots[idx + n]?.available) n++
    return n
  }

  const hourOptions = Array.from(
    { length: Math.max(1, start ? consecutiveFrom(start) : maxH) },
    (_, i) => i + 1
  )

  // para sa arrows ng court card (available lang)
  const usable = courts.filter((c) => c.status === 'available')
  const courtIdx = usable.findIndex((c) => String(c.id) === String(courtId))
  const canSwitch = usable.length > 1 || (usable.length === 1 && courtIdx === -1)

  const rentalsPayload = Object.entries(qty)
    .filter(([, q]) => q > 0)
    .map(([id, q]) => ({ item_id: Number(id), quantity: q }))

  // mga paraan ng bayad na pwedeng piliin ng customer
  const gcashReady = !!(pay.gcash_qr || pay.gcash_number)
  const methods = [
    ...(gcashReady ? [{ key: 'gcash', label: 'GCash' }] : []),
    ...(pay.cash_enabled ? [{ key: 'cash', label: 'Cash' }] : []),
  ]

  const copyNumber = async () => {
    try {
      await navigator.clipboard.writeText(pay.gcash_number)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      /* hindi supported sa ibang browser */
    }
  }

  const resetChoices = () => {
    setQty({})
    setPromoCode('')
    setPromoInput('')
    setPromoError('')
  }

  // kunin ang payment settings (at ayusin ang napiling method kung hindi na valid)
  const loadPayment = () =>
    api
      .get('/settings/payment')
      .then(({ data }) => {
        setPay(data)
        const g = !!(data.gcash_qr || data.gcash_number)
        setMethod((cur) => {
          if (cur === 'gcash' && g) return cur
          if (cur === 'cash' && data.cash_enabled) return cur
          return g ? 'gcash' : data.cash_enabled ? 'cash' : ''
        })
      })
      .catch(() => {})

  // courts at payment details
  useEffect(() => {
    api
      .get('/courts')
      .then(({ data }) => setCourts(data))
      .catch((err) => setLoadError(err.response?.data?.message || 'Failed to load courts'))
      .finally(() => setCourtsLoaded(true))

    loadPayment()
  }, [])

  // bakanteng oras tuwing magpapalit ng court o petsa
  useEffect(() => {
    if (!date) return
    setAvailLoading(true)
    setAvail(null)
    setStart('')
    setSlotHint('')
    resetChoices()
    api
      .get('/bookings/availability', { params: { court_id: courtId, date } })
      .then(({ data }) => setAvail(data))
      .catch((err) =>
        setAvail({
          open: false,
          reason: err.response?.data?.message || 'Failed to load times',
          slots: [],
        })
      )
      .finally(() => setAvailLoading(false))
  }, [courtId, date])

  // rentals pagpasok sa step 2
  useEffect(() => {
    if (step !== 2) return
    api
      .get('/bookings/rentals', { params: { date, start, end } })
      .then(({ data }) => setRentalItems(data))
      .catch(() => setRentalItems([]))
  }, [step])

  const bookingBody = (code) => ({
    court_id: Number(courtId),
    booking_date: date,
    start_time: start,
    end_time: end,
    rentals: rentalsPayload,
    promo_code: code,
  })

  // presyo at payment settings pagpasok sa step 3
  useEffect(() => {
    if (step !== 3) return
    loadPayment()
  }, [step])

  useEffect(() => {
    if (step !== 3) return
    setQuoteError('')
    api
      .post('/bookings/quote', bookingBody(promoCode))
      .then(({ data }) => setQuote(data))
      .catch((err) => {
        setQuote(null)
        setQuoteError(err.response?.data?.message || 'Failed to compute price')
      })
  }, [step, promoCode])

  /* ---------- lipat ng court (arrows / swipe) ---------- */
  const goCourt = (dir) => {
    if (usable.length === 0) return
    const next =
      courtIdx === -1
        ? dir > 0
          ? usable[0]
          : usable[usable.length - 1]
        : usable[(courtIdx + dir + usable.length) % usable.length]
    if (String(next.id) !== String(courtId)) {
      navigate(`/book/${next.id}`, { replace: true })
    }
  }

  const onTouchStart = (e) => {
    touchX.current = e.touches[0].clientX
  }
  const onTouchEnd = (e) => {
    if (touchX.current === null) return
    const dx = e.changedTouches[0].clientX - touchX.current
    touchX.current = null
    if (Math.abs(dx) > 50) goCourt(dx < 0 ? 1 : -1) // swipe pakaliwa = susunod
  }

  /* ---------- oras ---------- */
  const setRange = (s, h) => {
    setStart(s)
    setHours(h)
    resetChoices()
  }

  // bagong simula: gagamitin ang napiling Hours
  const startRange = (slot) => {
    const free = consecutiveFrom(slot.start)
    const h = Math.max(1, Math.min(hours, free))
    if (hours > free) {
      setSlotHint(`Only ${free} hour${free > 1 ? 's' : ''} available from this time.`)
    }
    setRange(slot.start, h)
  }

  const changeHours = (h) => {
    setSlotHint('')
    if (!start) {
      setHours(h)
      return
    }
    setRange(start, Math.max(1, Math.min(h, consecutiveFrom(start))))
  }

  const toggleSlot = (slot) => {
    setSlotHint('')
    const m = toMin(slot.start)

    if (!start) return startRange(slot)

    const startM = toMin(start)
    const endM = startM + hours * 60

    // naka-select na: tanggalin
    if (m >= startM && m < endM) {
      if (hours === 1) return setRange('', 1)
      if (m === startM) return setRange(toTime(startM + 60), hours - 1)
      return setRange(start, (m - startM) / 60) // gitna o dulo: alisin ito at ang kasunod
    }

    // katabi: dagdagan
    if (m === endM || m === startM - 60) {
      if (hours + 1 > maxH) {
        setSlotHint(`Maximum of ${maxH} hours per booking.`)
        return
      }
      return setRange(m === endM ? start : slot.start, hours + 1)
    }

    // malayo: bagong pili
    startRange(slot)
  }

  const changeQty = (item, delta) =>
    setQty((q) => ({
      ...q,
      [item.id]: Math.max(0, Math.min(item.available, (q[item.id] || 0) + delta)),
    }))

  const applyPromo = async () => {
    const code = promoInput.trim().toUpperCase()
    if (!code) return
    setPromoError('')
    try {
      await api.post('/bookings/quote', bookingBody(code))
      setPromoCode(code)
    } catch (err) {
      setPromoError(err.response?.data?.message || 'Invalid promo code')
    }
  }

  const removePromo = () => {
    setPromoCode('')
    setPromoInput('')
    setPromoError('')
  }

  const handleReceipt = (e) => {
    const f = e.target.files[0]
    if (!f) return
    if (f.size > 5 * 1024 * 1024) {
      setSubmitError('Screenshot must be 5MB or less')
      return
    }
    setSubmitError('')
    setReceipt(f)
    setReceiptPreview(URL.createObjectURL(f))
  }

  const submit = async () => {
    setSubmitError('')
    if (!method) {
      setSubmitError('No payment method is available right now')
      return
    }
    if (method === 'gcash' && !receipt) {
      setSubmitError('Please upload your GCash payment screenshot')
      return
    }
    setSubmitting(true)

    const body = new FormData()
    body.append('court_id', courtId)
    body.append('booking_date', date)
    body.append('start_time', start)
    body.append('end_time', end)
    body.append('payment_method', method)
    body.append('promo_code', promoCode)
    body.append('rentals', JSON.stringify(rentalsPayload))
    if (method === 'gcash' && receipt) body.append('receipt', receipt)

    try {
      const { data } = await api.post('/bookings', body)
      setDone(data)
    } catch (err) {
      setSubmitError(err.response?.data?.message || 'Cannot connect to server')
      loadPayment() // baka nagbago ang payment settings
    } finally {
      setSubmitting(false)
    }
  }

  if (loadError || (courtsLoaded && !court)) {
    return (
      <div className="max-w-3xl mx-auto">
        <p className="bg-red-100 text-red-700 border border-red-300 p-3 rounded-lg mb-4">
          {loadError || 'Court not found'}
        </p>
        <Link to="/book" className="text-green-900 hover:underline">← Back to courts</Link>
      </div>
    )
  }
  if (!courtsLoaded) return <p className="text-green-900">Loading...</p>

  /* ---------- tapos na ---------- */
  if (done) {
    return (
      <div className={`${card} max-w-md mx-auto text-center space-y-3`}>
        <div className="mx-auto h-14 w-14 rounded-full bg-green-500 text-green-950 flex items-center justify-center">
          <Check size={30} />
        </div>
        <h1 className="text-2xl font-bold">Booking submitted!</h1>
        <p className="text-green-200 text-sm">Your reference number</p>
        <p className="text-2xl font-mono font-bold text-green-300">{done.reference_no}</p>
        <p className="text-sm text-green-100">
          Total: {money(done.total_amount)}. Your booking is pending until an admin{' '}
          {method === 'gcash' ? 'verifies your payment' : 'confirms it'}.
        </p>
        <Link to="/reservations" className={`block ${primaryBtn}`}>
          View my reservations
        </Link>
        <Link to="/book" className={`block ${ghostBtn}`}>
          Back to courts
        </Link>
      </div>
    )
  }

  const showArrows = step === 1 && canSwitch

  return (
    <div className="max-w-3xl mx-auto">
      <Link to="/book" className="text-sm text-green-900 hover:underline">
        ← Back to courts
      </Link>

      {/* court card (may arrows at swipe sa step 1) */}
      <div
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        className={`${card} mt-3 mb-5 flex items-center gap-2 sm:gap-4`}
      >
        {showArrows && (
          <button type="button" onClick={() => goCourt(-1)} aria-label="Previous court" className={arrowBtn}>
            <ChevronLeft size={20} />
          </button>
        )}

        <div className="flex flex-1 min-w-0 items-center gap-4">
          {court.image ? (
            <img src={`/uploads/${court.image}`} alt={court.name} className="h-20 w-28 rounded-lg object-cover shrink-0" />
          ) : (
            <div className="h-20 w-28 rounded-lg bg-green-800 shrink-0" />
          )}
          <div className="min-w-0">
            <h1 className="text-xl font-bold truncate">{court.name}</h1>
            {court.category && <p className="text-sm text-green-300">{court.category}</p>}
            <p className="font-semibold text-green-300">
              {money(court.hourly_rate)} <span className="text-sm font-normal text-green-200">/ hour</span>
            </p>
            {showArrows && courtIdx >= 0 && (
              <p className="text-xs text-green-300 mt-0.5">
                Court {courtIdx + 1} of {usable.length} · use the arrows or swipe
              </p>
            )}
          </div>
        </div>

        {showArrows && (
          <button type="button" onClick={() => goCourt(1)} aria-label="Next court" className={arrowBtn}>
            <ChevronRight size={20} />
          </button>
        )}
      </div>

      {/* steps */}
      <div className="flex gap-2 mb-5">
        {STEPS.map((label, i) => (
          <div
            key={label}
            className={`flex-1 text-center text-xs sm:text-sm rounded-lg py-2 font-medium ${
              step === i + 1
                ? 'bg-green-900 text-white'
                : step > i + 1
                ? 'bg-green-500 text-green-950'
                : 'bg-white/70 text-green-900'
            }`}
          >
            {i + 1}. {label}
          </div>
        ))}
      </div>

      {/* ---------- STEP 1 ---------- */}
      {step === 1 && (
        <section className={card}>
          <div className="flex flex-wrap items-end gap-4">
            <label className="block text-xs text-green-200">
              Date
              <input
                type="date"
                min={today}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={`${inputClass} mt-1 block`}
              />
            </label>

            <label className="block text-xs text-green-200">
              Hours
              <select
                value={hours}
                onChange={(e) => changeHours(Number(e.target.value))}
                className={`${inputClass} mt-1 block`}
              >
                {hourOptions.map((h) => (
                  <option key={h} value={h}>
                    {h} hour{h > 1 ? 's' : ''}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="mt-5">
            {availLoading && <p className="text-green-200 text-sm">Loading times...</p>}

            {!availLoading && avail && !avail.open && (
              <p className="bg-yellow-400/20 text-yellow-200 border border-yellow-400/40 rounded-lg p-3 text-sm">
                {avail.reason}
              </p>
            )}

            {!availLoading && avail?.open && slots.length === 0 && (
              <p className="text-green-200 text-sm">No time slots for this date.</p>
            )}

            {!availLoading && avail?.open && slots.length > 0 && (
              <>
                <p className="text-xs text-green-200 mb-2">Pick your start time</p>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                  {slots.map((s) => {
                    const inRange =
                      start &&
                      toMin(s.start) >= toMin(start) &&
                      toMin(s.start) < toMin(start) + hours * 60
                    return (
                      <button
                        key={s.start}
                        type="button"
                        disabled={!s.available}
                        onClick={() => toggleSlot(s)}
                        className={`rounded-lg py-2.5 text-sm font-medium border transition ${
                          inRange
                            ? 'bg-green-500 text-green-950 border-green-500'
                            : s.available
                            ? 'bg-green-950 border-green-700 hover:border-green-400'
                            : 'bg-red-500/15 border-red-500/50 text-red-300 line-through cursor-not-allowed'
                        }`}
                      >
                        {fmt12(s.start)}
                      </button>
                    )
                  })}
                </div>

                {slotHint && <p className="text-sm text-yellow-200 mt-2">{slotHint}</p>}

                <div className="flex flex-wrap gap-4 mt-3 text-xs text-green-200">
                  <span className="flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded bg-green-950 border border-green-700" /> Available
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded bg-green-500" /> Selected
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded bg-red-500/15 border border-red-500/50" /> Taken
                  </span>
                </div>
                <p className="text-xs text-green-200 mt-2">
                  Choose the hours, then tap your start time. You can also tap neighboring times to add
                  more, or tap a selected time to remove it (up to {maxH} hours).
                </p>
              </>
            )}
          </div>

          {start && (
            <div className="mt-5 bg-green-950 border border-green-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm">
                <span className="font-semibold">
                  {fmt12(start)} - {fmt12(end)}
                </span>{' '}
                <span className="text-green-200">
                  · {hours} hour{hours > 1 ? 's' : ''}
                </span>
              </p>
              <div className="flex items-center gap-3">
                <span className="text-sm text-green-100">
                  Court fee{' '}
                  <span className="font-semibold text-green-300">
                    {money(Number(court.hourly_rate) * hours)}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setRange('', hours)}
                  className="text-sm text-red-300 hover:underline"
                >
                  Clear
                </button>
              </div>
            </div>
          )}

          <div className="flex justify-end mt-6">
            <button disabled={!start} onClick={() => setStep(2)} className={primaryBtn}>
              Next
            </button>
          </div>
        </section>
      )}

      {/* ---------- STEP 2 ---------- */}
      {step === 2 && (
        <section className={card}>
          <h2 className="text-lg font-bold text-green-300">Rentals (optional)</h2>
          <p className="text-xs text-green-200 mb-3">
            {fmtDate(date)} · {fmt12(start)} - {fmt12(end)}
          </p>

          {rentalItems.length === 0 ? (
            <p className="text-sm text-green-200">No rental items available.</p>
          ) : (
            <div>
              {rentalItems.map((i) => (
                <div
                  key={i.id}
                  className="flex items-center justify-between gap-3 py-3 border-t border-green-800 first:border-t-0"
                >
                  <div className="min-w-0">
                    <p className="font-medium">{i.name}</p>
                    <p className="text-xs text-green-200">
                      {money(i.price)} / {i.pricing_type === 'per_hour' ? 'hour' : 'booking'} ·{' '}
                      {i.available} available
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => changeQty(i, -1)}
                      disabled={!(qty[i.id] > 0)}
                      className={stepBtn}
                    >
                      <Minus size={16} />
                    </button>
                    <span className="w-6 text-center font-semibold">{qty[i.id] || 0}</span>
                    <button
                      type="button"
                      onClick={() => changeQty(i, 1)}
                      disabled={(qty[i.id] || 0) >= i.available}
                      className={stepBtn}
                    >
                      <Plus size={16} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex justify-between mt-6">
            <button onClick={() => setStep(1)} className={ghostBtn}>Back</button>
            <button onClick={() => setStep(3)} className={primaryBtn}>Next</button>
          </div>
        </section>
      )}

      {/* ---------- STEP 3 ---------- */}
      {step === 3 && (
        <section className={`${card} space-y-5`}>
          <div>
            <h2 className="text-lg font-bold text-green-300">Summary</h2>
            <p className="text-sm text-green-200">
              {court.name} · {fmtDate(date)} · {fmt12(start)} - {fmt12(end)}
            </p>
          </div>

          {quoteError && (
            <p className="bg-red-500/20 text-red-200 border border-red-400/40 text-sm p-3 rounded-lg">
              {quoteError}
            </p>
          )}
          {!quote && !quoteError && <p className="text-sm text-green-200">Computing price...</p>}

          {quote && (
            <div className="bg-green-950 border border-green-800 rounded-xl p-4 text-sm space-y-2">
              <div className="flex justify-between gap-3">
                <span>
                  Court · {quote.hours} hr × {money(court.hourly_rate)}
                </span>
                <span>{money(quote.court_amount)}</span>
              </div>
              {quote.rentals.map((r) => (
                <div key={r.item_id} className="flex justify-between gap-3">
                  <span>
                    {r.name} × {r.quantity}
                    {r.pricing_type === 'per_hour' ? ` × ${quote.hours} hr` : ''}
                  </span>
                  <span>{money(r.amount)}</span>
                </div>
              ))}
              <div className="flex justify-between gap-3 border-t border-green-800 pt-2">
                <span>Subtotal</span>
                <span>{money(quote.subtotal)}</span>
              </div>
              {quote.promo && (
                <div className="flex justify-between gap-3 text-green-300">
                  <span>Promo ({quote.promo.code})</span>
                  <span>- {money(quote.discount)}</span>
                </div>
              )}
              <div className="flex justify-between gap-3 border-t border-green-800 pt-2 text-lg font-bold text-green-300">
                <span>Total</span>
                <span>{money(quote.total)}</span>
              </div>
            </div>
          )}

          {/* promo */}
          <div>
            <p className="text-xs text-green-200 mb-1">Promo code</p>
            {promoCode ? (
              <div className="flex items-center justify-between gap-3 bg-green-500/20 border border-green-400/40 rounded-lg px-3 py-2 text-sm">
                <span>
                  <span className="font-mono font-semibold">{promoCode}</span> applied
                </span>
                <button onClick={removePromo} className="text-red-300 hover:underline">
                  Remove
                </button>
              </div>
            ) : (
              <div className="flex gap-2">
                <input
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                  placeholder="Enter code"
                  className={`${inputClass} flex-1 min-w-0`}
                />
                <button type="button" onClick={applyPromo} className={ghostBtn}>
                  Apply
                </button>
              </div>
            )}
            {promoError && <p className="text-sm text-red-300 mt-1">{promoError}</p>}
          </div>

          {/* payment */}
          <div>
            <p className="text-xs text-green-200 mb-2">Payment method</p>

            {methods.length === 0 ? (
              <p className="bg-yellow-400/20 text-yellow-200 border border-yellow-400/40 rounded-lg p-3 text-sm">
                No payment method is available right now. Please contact the club.
              </p>
            ) : (
              <div className={`grid gap-2 ${methods.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                {methods.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setMethod(m.key)}
                    className={`rounded-lg py-3 font-medium border transition ${
                      method === m.key
                        ? 'bg-green-500 text-green-950 border-green-500'
                        : 'bg-green-950 border-green-700 hover:border-green-400'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            )}

            {method === 'gcash' && gcashReady && (
              <div className="mt-4 bg-green-950 border border-green-800 rounded-xl p-4 space-y-4">
                <div className="flex flex-col sm:flex-row gap-5">
                  {pay.gcash_qr && (
                    <div className="shrink-0 self-center sm:self-start">
                      <img
                        src={`/uploads/${pay.gcash_qr}`}
                        alt="GCash QR"
                        className="max-h-52 w-auto max-w-full rounded-lg bg-white p-2"
                      />
                    </div>
                  )}

                  <div className="flex-1 min-w-0 space-y-3">
                    <div>
                      <p className="text-xs text-green-300">Amount to send</p>
                      <p className="text-2xl font-bold text-green-300">
                        {quote ? money(quote.total) : '...'}
                      </p>
                    </div>

                    {pay.gcash_name && (
                      <div>
                        <p className="text-xs text-green-300">Account name</p>
                        <p className="font-semibold">{pay.gcash_name}</p>
                      </div>
                    )}

                    {pay.gcash_number && (
                      <div>
                        <p className="text-xs text-green-300">GCash number</p>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold">{pay.gcash_number}</p>
                          <button
                            type="button"
                            onClick={copyNumber}
                            className="text-xs rounded border border-green-600 px-2 py-0.5 text-green-100 hover:bg-green-800"
                          >
                            {copied ? 'Copied!' : 'Copy'}
                          </button>
                        </div>
                      </div>
                    )}

                    <p className="text-xs text-green-200">
                      Scan the QR or send to the number, then upload your screenshot below.
                    </p>
                  </div>
                </div>

                <div className="border-t border-green-800 pt-4">
                  <label className="block cursor-pointer">
                    <span className="text-xs text-green-200">Payment screenshot</span>
                    <div className="mt-1 relative h-44 border-2 border-dashed border-green-700 hover:border-green-400 rounded-xl overflow-hidden bg-green-900/50 flex items-center justify-center text-center transition">
                      {receiptPreview ? (
                        <>
                          <img src={receiptPreview} alt="Receipt" className="absolute inset-0 w-full h-full object-contain" />
                          <span className="absolute bottom-2 bg-green-950/80 text-white text-xs px-3 py-1 rounded-full">
                            Click to change
                          </span>
                        </>
                      ) : (
                        <div className="px-4">
                          <div className="text-3xl mb-1">🧾</div>
                          <p className="font-medium text-green-100">Click to upload screenshot</p>
                          <p className="text-xs text-green-300">JPG, PNG or WEBP · max 5MB</p>
                        </div>
                      )}
                    </div>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleReceipt}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            )}

            {method === 'cash' && (
              <p className="mt-4 text-sm text-green-100 bg-green-950 border border-green-800 rounded-xl p-4">
                Pay at the venue. Your booking stays pending until an admin confirms it.
              </p>
            )}
          </div>

          {submitError && (
            <p className="bg-red-500/20 text-red-200 border border-red-400/40 text-sm p-3 rounded-lg">
              {submitError}
            </p>
          )}

          <div className="flex justify-between">
            <button onClick={() => setStep(2)} className={ghostBtn}>Back</button>
            <button disabled={!quote || !method || submitting} onClick={submit} className={primaryBtn}>
              {submitting ? 'Submitting...' : 'Submit booking'}
            </button>
          </div>
        </section>
      )}
    </div>
  )
}