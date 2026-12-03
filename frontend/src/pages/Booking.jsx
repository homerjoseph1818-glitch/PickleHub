import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  Check,
  Clock,
  Download,
  Flame,
  MapPin,
  Minus,
  Plus,
  ShieldAlert,
  Trash2,
} from 'lucide-react'
import api from '../services/api'
import { downloadBookingReceipt } from '../utils/downloadReceipt'
import { getImageUrl } from '../utils/imageUrl'

const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
const toTime = (m) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const fmt12 = (t) => {
  if (!t) return ''
  const h = Number(t.slice(0, 2)) % 24
  return `${h % 12 || 12}:${t.slice(3, 5)} ${h >= 12 ? 'PM' : 'AM'}`
}
const money = (n) => `₱${Number(n).toFixed(2)}`
const moneyShort = (n) => `₱${Number(n).toLocaleString(undefined, { maximumFractionDigits: 0 })}`
const fmtDate = (s) =>
  new Date(`${s}T00:00:00`).toLocaleDateString(undefined, {
    weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
  })
const fmtCountdown = (sec) => {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

const groupSelectionsToSessions = (selections) => {
  const byCourt = new Map()
  for (const item of selections) {
    const cid = Number(item.court_id)
    if (!byCourt.has(cid)) byCourt.set(cid, [])
    byCourt.get(cid).push(item)
  }

  const sessions = []
  for (const [court_id, items] of byCourt.entries()) {
    const sorted = [...items].sort((a, b) => toMin(a.start) - toMin(b.start))
    for (const s of sorted) {
      const m = toMin(s.start)
      const last = sessions[sessions.length - 1]
      if (last && last.court_id === court_id && toMin(last.end) === m) {
        last.end = toTime(m + 60)
      } else {
        sessions.push({
          court_id,
          court_name: s.court_name,
          start: s.start,
          end: toTime(m + 60),
        })
      }
    }
  }
  return sessions.sort((a, b) => toMin(a.start) - toMin(b.start) || a.court_id - b.court_id)
}

const STEPS = ['Date & time', 'Rentals', 'Review & pay']

const card = 'bg-green-900 text-white border border-green-500/30 rounded-2xl p-5 sm:p-6 shadow-xl'
const inputClass =
  'rounded-xl p-2.5 text-base bg-green-950 text-white placeholder-green-300/60 border border-green-500/30 focus:outline-none focus:border-green-400 [color-scheme:dark]'
const primaryBtn =
  'bg-green-500 hover:bg-green-400 text-green-950 font-bold rounded-xl px-6 py-2.5 disabled:opacity-50 disabled:cursor-not-allowed transition shadow-sm cursor-pointer'
const ghostBtn =
  'border border-green-500/40 text-green-100 hover:bg-green-800 rounded-xl px-6 py-2.5 font-semibold transition cursor-pointer'
const stepBtn =
  'h-9 w-9 rounded-lg border border-green-500/40 flex items-center justify-center hover:bg-green-800 disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer'

export default function Booking() {
  const { courtId } = useParams()
  const navigate = useNavigate()
  const today = new Date().toLocaleDateString('en-CA')

  const [courts, setCourts] = useState([])
  const [courtsLoaded, setCourtsLoaded] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [venue, setVenue] = useState(null)
  const [rules, setRules] = useState({
    reschedule_enabled: true,
    reschedule_deadline_hours: 24,
    reschedule_after_approval_hours: 0,
    max_reschedules_per_booking: 1,
  })
  const [step, setStep] = useState(1)

  // 10-minute slot lock state
  const [lockIds, setLockIds] = useState([])
  const [lockExpiresAt, setLockExpiresAt] = useState(null)
  const [secondsLeft, setSecondsLeft] = useState(0)
  const [locking, setLocking] = useState(false)

  // Ref to prevent late availability poll responses from clearing self-locked slots
  const isSelfLockedRef = useRef(false)

  // step 1
  const [date, setDate] = useState(today)
  const [avail, setAvail] = useState(null)
  const [availLoading, setAvailLoading] = useState(false)
  const [selectedItems, setSelectedItems] = useState([])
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
  const [paymentMethods, setPaymentMethods] = useState([])
  const [method, setMethod] = useState('')
  const [copied, setCopied] = useState(false)
  const [receipt, setReceipt] = useState(null)
  const [receiptPreview, setReceiptPreview] = useState(null)
  const [policyAccepted, setPolicyAccepted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [done, setDone] = useState(null)

  const court = courts.find((c) => String(c.id) === String(courtId))
  const usableCourts = courts.filter((c) => c.status === 'available')
  const slots = avail?.slots || []
  const maxH = avail?.max_hours ?? 4

  const sessions = groupSelectionsToSessions(selectedItems)
  const totalHours = selectedItems.length
  const selectedPeakCount = selectedItems.filter((s) => s.is_peak).length
  const estimatedCourtFee = selectedItems.reduce((sum, s) => sum + Number(s.rate ?? 0), 0)

  const distinctCourtNames = [...new Set(sessions.map((s) => s.court_name))]
  const sessionsSummaryText = sessions
    .map((s) => `${s.court_name}: ${fmt12(s.start)} – ${fmt12(s.end)}`)
    .join(' · ')

  const rentalsPayload = Object.entries(qty)
    .filter(([, q]) => q > 0)
    .map(([id, q]) => ({ item_id: Number(id), quantity: q }))

  const gcashReady = !!(pay.gcash_qr || pay.gcash_number)
  const methods =
    paymentMethods.length > 0
      ? paymentMethods.map((pm) => ({
          key: pm.code,
          label: pm.label,
          accountName: pm.account_name || '',
          accountNumber: pm.account_number || '',
          instructions: pm.instructions || '',
          qrImage: pm.qr_image || '',
          requiresReceipt: !!pm.requires_receipt,
        }))
      : [
          ...(gcashReady
            ? [
                {
                  key: 'gcash',
                  label: 'GCash',
                  accountName: pay.gcash_name || '',
                  accountNumber: pay.gcash_number || '',
                  instructions: '',
                  qrImage: pay.gcash_qr || '',
                  requiresReceipt: true,
                },
              ]
            : []),
          ...(pay.cash_enabled
            ? [
                {
                  key: 'cash',
                  label: 'Cash',
                  accountName: '',
                  accountNumber: '',
                  instructions: '',
                  qrImage: '',
                  requiresReceipt: false,
                },
              ]
            : []),
        ]

  const selectedMethodObj = methods.find((m) => m.key === method) || null

  const clearLock = async (idsToRelease = lockIds) => {
    isSelfLockedRef.current = false
    setLockIds([])
    setLockExpiresAt(null)
    setSecondsLeft(0)
    if (idsToRelease && idsToRelease.length > 0) {
      api.delete(`/bookings/lock/${idsToRelease.join(',')}`).catch(() => {})
    }
  }

  const fetchAvailability = (targetDate = date, silent = false) => {
    if (!silent) {
      setAvailLoading(true)
      setAvail(null)
    }
    api
      .get('/bookings/availability', { params: { court_id: courtId, date: targetDate } })
      .then(({ data }) => {
        setAvail(data)
        if (silent && data?.slots && !isSelfLockedRef.current && !locking && lockIds.length === 0) {
          const unavailableSet = new Set(
            data.slots.filter((s) => !s.available).map((s) => s.start)
          )
          const takenOnActiveCourt = selectedItems.filter(
            (item) => String(item.court_id) === String(courtId) && unavailableSet.has(item.start)
          )
          if (takenOnActiveCourt.length > 0) {
            setSelectedItems((prev) =>
              prev.filter(
                (item) => !(String(item.court_id) === String(courtId) && unavailableSet.has(item.start))
              )
            )
            setSlotHint('One of your selected slots was just reserved by another customer.')
          }
        }
      })
      .catch((err) => {
        if (!silent) {
          setAvail({
            open: false,
            reason: err.response?.data?.message || 'Failed to load times',
            slots: [],
          })
        }
      })
      .finally(() => {
        if (!silent) setAvailLoading(false)
      })
  }

  const copyNumber = async (numToCopy) => {
    if (!numToCopy) return
    try {
      await navigator.clipboard.writeText(numToCopy)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      /* ignore */
    }
  }

  const resetChoices = () => {
    setQty({})
    setPromoCode('')
    setPromoInput('')
    setPromoError('')
    setPolicyAccepted(false)
  }

  const loadPayment = () =>
    Promise.all([
      api.get('/settings/payment').catch(() => ({ data: pay })),
      api.get('/settings/payment-methods').catch(() => ({ data: [] })),
    ]).then(([payRes, listRes]) => {
      const pData = payRes.data || {}
      const listData = Array.isArray(listRes.data) ? listRes.data : []
      setPay(pData)
      setPaymentMethods(listData)

      const availableList =
        listData.length > 0
          ? listData.map((pm) => pm.code)
          : [
              ...(pData.gcash_qr || pData.gcash_number ? ['gcash'] : []),
              ...(pData.cash_enabled !== false ? ['cash'] : []),
            ]

      setMethod((cur) => (availableList.includes(cur) ? cur : availableList[0] || ''))
    })

  useEffect(() => {
    api
      .get('/courts')
      .then(({ data }) => setCourts(data))
      .catch((err) => setLoadError(err.response?.data?.message || 'Failed to load courts'))
      .finally(() => setCourtsLoaded(true))

    api
      .get('/settings/location')
      .then(({ data }) => setVenue(data))
      .catch(() => {})

    api
      .get('/settings/rules')
      .then(({ data }) => setRules((prev) => ({ ...prev, ...data })))
      .catch(() => {})

    loadPayment()
  }, [])

  useEffect(() => {
    return () => {
      if (lockIds.length && !done) {
        api.delete(`/bookings/lock/${lockIds.join(',')}`).catch(() => {})
      }
    }
  }, [lockIds, done])

  useEffect(() => {
    if (step !== 1 || !date || !courtId || done) return
    const poll = setInterval(() => {
      if (!isSelfLockedRef.current && !locking) {
        fetchAvailability(date, true)
      }
    }, 2000)

    const onFocus = () => {
      if (!isSelfLockedRef.current && !locking) {
        fetchAvailability(date, true)
      }
    }
    window.addEventListener('focus', onFocus)

    return () => {
      clearInterval(poll)
      window.removeEventListener('focus', onFocus)
    }
  }, [step, courtId, date, selectedItems, done, locking])

  useEffect(() => {
    if (!lockExpiresAt || done) return
    const tick = () => {
      const diff = Math.max(0, Math.ceil((lockExpiresAt - Date.now()) / 1000))
      setSecondsLeft(diff)
      if (diff === 0) {
        clearLock()
        setSelectedItems([])
        setStep(1)
        setSlotHint('Your 10-minute slot reservation expired. Please select your time slots again.')
        fetchAvailability(date)
      }
    }
    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [lockExpiresAt, done])

  useEffect(() => {
    if (!date) return
    clearLock()
    setSelectedItems([])
    setSlotHint('')
    resetChoices()
  }, [date])

  useEffect(() => {
    if (!date || !courtId) return
    setSlotHint('')
    fetchAvailability(date)
  }, [courtId, date])

  useEffect(() => {
    if (step !== 2) return
    api
      .get('/bookings/rentals', {
        params: { date, slots: JSON.stringify(sessions) },
      })
      .then(({ data }) => setRentalItems(data))
      .catch(() => setRentalItems([]))
  }, [step])

  const bookingBody = (code) => ({
    booking_date: date,
    slots: sessions,
    rentals: rentalsPayload,
    promo_code: code,
    lock_ids: lockIds,
  })

  useEffect(() => {
    if (step !== 3) return
    loadPayment()
  }, [step])

  useEffect(() => {
    if (step !== 3) return
    if (sessions.length === 0) {
      setQuote(null)
      setQuoteError('Choose at least one valid time slot')
      return
    }
    setQuoteError('')
    api
      .post('/bookings/quote', bookingBody(promoCode))
      .then(({ data }) => setQuote(data))
      .catch((err) => {
        setQuote(null)
        setQuoteError(err.response?.data?.message || 'Failed to compute price')
      })
  }, [step, promoCode, sessions.length])

  const toggleSlot = (slot) => {
    if (!court) return
    setSlotHint('')
    const cid = Number(court.id)
    const exists = selectedItems.some((item) => item.court_id === cid && item.start === slot.start)

    if (exists) {
      setSelectedItems((prev) =>
        prev.filter((item) => !(item.court_id === cid && item.start === slot.start))
      )
      resetChoices()
      return
    }

    if (selectedItems.length >= maxH) {
      setSlotHint(`Maximum of ${maxH} total hour${maxH > 1 ? 's' : ''} per booking.`)
      return
    }

    const rate = Number(slot.rate ?? court.hourly_rate)
    setSelectedItems((prev) => [
      ...prev,
      {
        court_id: cid,
        court_name: court.name,
        start: slot.start,
        rate,
        is_peak: !!slot.is_peak,
      },
    ])
    resetChoices()
  }

  const removeSession = (sessionToRemove) => {
    setSelectedItems((prev) =>
      prev.filter(
        (item) =>
          !(
            item.court_id === sessionToRemove.court_id &&
            toMin(item.start) >= toMin(sessionToRemove.start) &&
            toMin(item.start) < toMin(sessionToRemove.end)
          )
      )
    )
    resetChoices()
  }

  const handleProceedToRentals = async () => {
    if (sessions.length === 0) {
      setSlotHint('Please select at least one time slot before proceeding.')
      return
    }
    setSlotHint('')
    setLocking(true)
    isSelfLockedRef.current = true
    try {
      const { data } = await api.post('/bookings/lock', {
        booking_date: date,
        slots: sessions,
      })
      setLockIds(data.lock_ids || (data.lock_id ? [data.lock_id] : []))
      setLockExpiresAt(Date.now() + (data.expires_in_seconds || 600) * 1000)
      setSecondsLeft(data.expires_in_seconds || 600)
      setStep(2)
    } catch (err) {
      isSelfLockedRef.current = false
      setSlotHint(err.response?.data?.message || 'Could not hold selected slots. Please try again.')
      fetchAvailability(date)
    } finally {
      setLocking(false)
    }
  }

  const handleBackToStep1 = async () => {
    await clearLock()
    setStep(1)
    fetchAvailability(date)
  }

  const changeQty = (item, delta) =>
    setQty((q) => ({
      ...q,
      [item.id]: Math.max(0, Math.min(item.available, (q[item.id] || 0) + delta)),
    }))

  const applyPromo = async () => {
    const code = promoInput.trim().toUpperCase()
    if (!code) return
    if (sessions.length === 0) {
      setPromoError('Choose at least one valid time slot first')
      return
    }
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
    if (sessions.length === 0) {
      setSubmitError('Please select at least one valid time slot')
      return
    }
    if (!method || !selectedMethodObj) {
      setSubmitError('No payment method is available right now')
      return
    }
    if (selectedMethodObj.requiresReceipt && !receipt) {
      setSubmitError(`Please upload your ${selectedMethodObj.label} payment screenshot`)
      return
    }
    if (!policyAccepted) {
      setSubmitError('Please check the box confirming that you agree to the No-Refund and Rescheduling Policy')
      return
    }
    setSubmitting(true)

    const body = new FormData()
    body.append('booking_date', date)
    body.append('slots', JSON.stringify(sessions))
    body.append('payment_method', method)
    body.append('promo_code', promoCode)
    body.append('rentals', JSON.stringify(rentalsPayload))
    body.append('policy_accepted', 'true')
    if (lockIds.length) body.append('lock_ids', JSON.stringify(lockIds))
    if (selectedMethodObj.requiresReceipt && receipt) body.append('receipt', receipt)

    try {
      const { data } = await api.post('/bookings', body)
      isSelfLockedRef.current = false
      setLockIds([])
      setLockExpiresAt(null)
      setDone(data)
    } catch (err) {
      setSubmitError(err.response?.data?.message || 'Cannot connect to server')
      loadPayment()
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

  const hasPeak = court.peak_hourly_rate !== null && court.peak_hourly_rate !== undefined
  const deadlineHrs = rules.reschedule_deadline_hours ?? 24
  const afterApprovalHrs = rules.reschedule_after_approval_hours ?? 0
  const maxResched = rules.max_reschedules_per_booking ?? 1
  const canCustomerReschedule = rules.reschedule_enabled !== false && maxResched > 0

  if (done) {
    const firstSession = sessions[0] || { court_name: court.name, start: '00:00', end: '00:00' }
    const lastSession = sessions[sessions.length - 1] || firstSession
    const wasReceiptRequired = !!selectedMethodObj?.requiresReceipt
    const receiptData = {
      reference_no: done.reference_no,
      court_name: distinctCourtNames.join(', ') || court.name,
      booking_date: date,
      start_time: firstSession.start,
      end_time: lastSession.end,
      payment_method: method,
      payment_status: wasReceiptRequired ? 'pending' : 'unpaid',
      status: 'pending',
      rentals: quote?.rentals || [],
      discount_amount: quote?.discount || 0,
      total_amount: done.total_amount,
    }

    return (
      <div className={`${card} max-w-lg mx-auto text-center space-y-4`}>
        <div className="mx-auto h-14 w-14 rounded-full bg-green-500 text-green-950 flex items-center justify-center">
          <Check size={30} />
        </div>
        <h1 className="text-2xl font-bold">Booking submitted!</h1>
        <p className="text-green-200 text-sm">
          {done.bookings?.length > 1 ? 'Your reference numbers' : 'Your reference number'}
        </p>
        <p className="text-xl sm:text-2xl font-mono font-bold text-green-300 break-words">
          {done.reference_no}
        </p>
        <p className="text-xs text-green-200">{sessionsSummaryText}</p>
        <p className="text-sm text-green-100">
          Total: {money(done.total_amount)}. Your booking is pending until an admin{' '}
          {wasReceiptRequired ? 'verifies your payment' : 'confirms it'}.
        </p>

        {(venue?.name || venue?.address) && (
          <div className="bg-green-950 border border-green-500/25 rounded-xl p-4 text-left space-y-1">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-green-300">
              <MapPin size={13} className="text-green-400" /> Venue Location
            </p>
            <p className="font-bold text-white">{venue.name || 'PickleHub'}</p>
            {venue.address && <p className="text-xs text-green-100">{venue.address}</p>}
            {venue.note && <p className="text-xs text-green-300">{venue.note}</p>}
          </div>
        )}

        <button
          type="button"
          onClick={() => downloadBookingReceipt(receiptData, venue)}
          className={`w-full inline-flex items-center justify-center gap-2 ${primaryBtn}`}
        >
          <Download size={18} />
          Download Receipt (PNG)
        </button>

        <Link to="/reservations" className={`block ${ghostBtn}`}>
          View my reservations
        </Link>
        <Link to="/book" className="block text-sm text-green-300 hover:underline pt-1">
          Back to courts
        </Link>
      </div>
    )
  }

  return (
    <div className="max-w-3xl mx-auto">
      <Link to="/book" className="text-sm font-semibold text-green-950 hover:underline">
        ← Back to courts
      </Link>

      {/* Active Court Info Card */}
      <div className={`${card} mt-3 mb-5 space-y-4`}>
        <div className="flex items-center gap-3.5 sm:gap-4">
          {court.image ? (
            <img
              src={getImageUrl(court.image)}
              alt={court.name}
              className="h-20 w-24 sm:w-28 rounded-xl object-cover shrink-0 border border-green-500/20"
            />
          ) : (
            <div className="h-20 w-24 sm:w-28 rounded-xl bg-green-950 shrink-0" />
          )}
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold truncate">{court.name}</h1>
            {court.category && <p className="text-xs sm:text-sm text-green-300">{court.category}</p>}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-0.5">
              <p className="font-semibold text-green-300 text-sm sm:text-base">
                {money(court.hourly_rate)}{' '}
                <span className="text-xs sm:text-sm font-normal text-green-200">/ hr</span>
              </p>
              {hasPeak && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300 bg-amber-400/15 border border-amber-400/35 px-2 py-0.5 rounded-full">
                  <Flame size={11} />
                  Peak: {moneyShort(court.peak_hourly_rate)}/hr ({fmt12(court.peak_start_time)}–{fmt12(court.peak_end_time)})
                </span>
              )}
            </div>
          </div>
        </div>

        {step === 1 && usableCourts.length > 1 && (
          <div className="pt-3 border-t border-green-500/20 space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-green-300/80">
              Switch Court (You can select slots across multiple courts)
            </p>
            <div className="flex flex-wrap gap-2">
              {usableCourts.map((c) => {
                const isActive = String(c.id) === String(courtId)
                const countForCourt = selectedItems.filter((item) => item.court_id === Number(c.id)).length
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => navigate(`/book/${c.id}`, { replace: true })}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition cursor-pointer ${
                      isActive
                        ? 'bg-green-500 text-green-950 border-green-400 font-bold shadow-sm'
                        : 'bg-green-950/90 text-green-100 border-green-500/30 hover:border-green-400'
                    }`}
                  >
                    <span>{c.name}</span>
                    {countForCourt > 0 && (
                      <span
                        className={`text-[11px] px-1.5 py-0.2 rounded-full font-bold ${
                          isActive
                            ? 'bg-green-950 text-green-300'
                            : 'bg-green-500 text-green-950'
                        }`}
                      >
                        {countForCourt} hr
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {/* Step Indicator */}
      <div className="flex gap-2 mb-5">
        {STEPS.map((label, i) => (
          <div
            key={label}
            className={`flex-1 text-center text-xs sm:text-sm rounded-xl py-2.5 font-semibold border transition-colors ${
              step === i + 1
                ? 'bg-green-900 text-white border-green-500/40 shadow-sm'
                : step > i + 1
                ? 'bg-green-500 text-green-950 border-green-500'
                : 'bg-green-900/15 text-green-950 border-green-950/15'
            }`}
          >
            {i + 1}. {label}
          </div>
        ))}
      </div>

      {/* ---------- STEP 1 ---------- */}
      {step === 1 && (
        <section className={`${card} min-h-[380px] flex flex-col justify-between`}>
          <div>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <label className="block text-xs font-bold uppercase tracking-wider text-green-300">
                Date
                <input
                  type="date"
                  min={today}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className={`${inputClass} mt-1.5 block font-normal`}
                />
              </label>

              <div className="text-xs text-green-200 bg-green-950/80 border border-green-500/25 rounded-xl px-3.5 py-2.5">
                Total Selected:{' '}
                <span className="font-bold text-green-300">
                  {totalHours} / {maxH} hr{maxH > 1 ? 's' : ''}
                </span>
              </div>
            </div>

            <div className="mt-5">
              {availLoading && <p className="text-green-200 text-sm">Loading times...</p>}

              {!availLoading && avail && !avail.open && (
                <p className="bg-yellow-400/20 text-yellow-200 border border-yellow-400/40 rounded-xl p-3.5 text-sm">
                  {avail.reason}
                </p>
              )}

              {!availLoading && avail?.open && slots.length === 0 && (
                <p className="text-green-200 text-sm">No time slots for this date.</p>
              )}

              {!availLoading && avail?.open && slots.length > 0 && (
                <>
                  <p className="text-xs font-semibold uppercase tracking-wider text-green-300 mb-2">
                    Tap slots on {court.name} (supports non-consecutive hours & multiple courts)
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {slots.map((s) => {
                      const isSelected = selectedItems.some(
                        (item) => item.court_id === Number(court.id) && item.start === s.start
                      )
                      const slotRate = Number(s.rate ?? court.hourly_rate)
                      return (
                        <button
                          key={s.start}
                          type="button"
                          disabled={!s.available}
                          onClick={() => toggleSlot(s)}
                          className={`rounded-xl py-2.5 px-2.5 text-xs sm:text-sm font-semibold border transition-colors flex flex-col items-center justify-center gap-0.5 ${
                            isSelected
                              ? 'bg-green-500 text-green-950 border-green-500 cursor-pointer'
                              : s.available
                              ? s.is_peak
                                ? 'bg-green-950 border-amber-400/45 hover:border-amber-300 cursor-pointer'
                                : 'bg-green-950 border-green-500/30 hover:border-green-400 cursor-pointer'
                              : s.locked
                              ? 'bg-yellow-400/20 border-yellow-400/60 text-yellow-200 cursor-not-allowed'
                              : 'bg-red-500/15 border-red-500/50 text-red-300 line-through cursor-not-allowed'
                          }`}
                        >
                          <span>
                            {fmt12(s.start)} – {fmt12(s.end)}
                          </span>
                          {s.available && (
                            <span
                              className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                                isSelected
                                  ? 'text-green-950/85'
                                  : s.is_peak
                                  ? 'text-amber-300'
                                  : 'text-green-300/80'
                              }`}
                            >
                              {s.is_peak && <Flame size={10} />}
                              {s.is_peak ? `Peak · ${moneyShort(slotRate)}` : moneyShort(slotRate)}
                            </span>
                          )}
                        </button>
                      )
                    })}
                  </div>

                  {slotHint && <p className="text-sm text-yellow-200 mt-2.5">{slotHint}</p>}

                  <div className="flex flex-wrap gap-4 mt-3.5 text-xs text-green-200">
                    <span className="flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded bg-green-950 border border-green-500/30" /> Regular
                    </span>
                    {hasPeak && (
                      <span className="flex items-center gap-1.5">
                        <span className="h-3 w-3 rounded bg-green-950 border border-amber-400/60" /> Peak hour
                      </span>
                    )}
                    <span className="flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded bg-green-500" /> Selected
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded bg-yellow-400/25 border border-yellow-400/70" /> Held (10m)
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded bg-red-500/15 border border-red-500/50" /> Taken
                    </span>
                  </div>
                </>
              )}
            </div>

            {totalHours > 0 && (
              <div className="mt-5 bg-green-950 border border-green-500/25 rounded-xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-green-300">
                    Selected Schedule ({totalHours} hr{totalHours > 1 ? 's' : ''}
                    {selectedPeakCount > 0 ? ` · ${selectedPeakCount} peak` : ''})
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedItems([])
                      setSlotHint('')
                      resetChoices()
                    }}
                    className="text-xs text-red-300 hover:underline cursor-pointer"
                  >
                    Clear all
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  {sessions.map((sess, idx) => (
                    <div
                      key={`${sess.court_id}-${sess.start}-${idx}`}
                      className="inline-flex items-center gap-2 bg-green-900/90 border border-green-500/35 rounded-lg px-2.5 py-1.5 text-xs"
                    >
                      <span className="font-bold text-green-300">{sess.court_name}:</span>
                      <span className="text-white font-medium">
                        {fmt12(sess.start)} – {fmt12(sess.end)}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeSession(sess)}
                        aria-label="Remove session"
                        className="text-red-300 hover:text-red-200 cursor-pointer"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-green-500/20 text-sm">
                  <span className="text-green-200">Estimated Court Fee</span>
                  <span className="font-bold text-green-300">{money(estimatedCourtFee)}</span>
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end mt-6">
            <button
              disabled={totalHours === 0 || locking}
              onClick={handleProceedToRentals}
              className={primaryBtn}
            >
              {locking ? 'Reserving slots...' : 'Next'}
            </button>
          </div>
        </section>
      )}

      {/* ---------- STEP 2 ---------- */}
      {step === 2 && (
        <section className={`${card} min-h-[380px] flex flex-col justify-between`}>
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-lg font-bold text-green-300">Rentals (optional)</h2>
                <p className="text-xs text-green-200">
                  {fmtDate(date)} · {sessionsSummaryText}
                </p>
              </div>

              {lockIds.length > 0 && (
                <div
                  className={`inline-flex items-center gap-2 rounded-xl px-3 py-1.5 border text-xs font-semibold ${
                    secondsLeft <= 60
                      ? 'bg-red-950/90 text-red-200 border-red-400/50'
                      : 'bg-green-950 text-green-200 border-green-500/30'
                  }`}
                >
                  <Clock size={14} className={secondsLeft <= 60 ? 'text-red-400 animate-pulse' : 'text-green-400'} />
                  <span>Held for</span>
                  <span className="font-mono font-bold text-green-300">{fmtCountdown(secondsLeft)}</span>
                </div>
              )}
            </div>

            {rentalItems.length === 0 ? (
              <p className="text-sm text-green-200 py-6">No rental items available.</p>
            ) : (
              <div>
                {rentalItems.map((i) => (
                  <div
                    key={i.id}
                    className="flex items-center justify-between gap-3 py-3 border-t border-green-500/20 first:border-t-0"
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
          </div>

          <div className="flex justify-between mt-6 pt-4 border-t border-green-500/20">
            <button onClick={handleBackToStep1} className={ghostBtn}>Back</button>
            <button onClick={() => setStep(3)} className={primaryBtn}>Next</button>
          </div>
        </section>
      )}

      {/* ---------- STEP 3 ---------- */}
      {step === 3 && (
        <section className={`${card} min-h-[380px] space-y-5`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-green-300">Summary</h2>
              <p className="text-sm text-green-200">
                {fmtDate(date)} · {sessionsSummaryText}
              </p>
            </div>

            {lockIds.length > 0 && (
              <div
                className={`inline-flex items-center gap-2 rounded-xl px-3 py-1.5 border text-xs font-semibold ${
                  secondsLeft <= 60
                    ? 'bg-red-950/90 text-red-200 border-red-400/50'
                    : 'bg-green-950 text-green-200 border-green-500/30'
                }`}
              >
                <Clock size={14} className={secondsLeft <= 60 ? 'text-red-400 animate-pulse' : 'text-green-400'} />
                <span>Held for</span>
                <span className="font-mono font-bold text-green-300">{fmtCountdown(secondsLeft)}</span>
              </div>
            )}
          </div>

          {quoteError && (
            <p className="bg-red-500/20 text-red-200 border border-red-400/40 text-sm p-3 rounded-xl">
              {quoteError}
            </p>
          )}
          {!quote && !quoteError && <p className="text-sm text-green-200">Computing price...</p>}

          {quote && (
            <div className="bg-green-950 border border-green-500/25 rounded-xl p-4 text-sm space-y-2">
              {quote.peak_hours > 0 ? (
                <>
                  {quote.regular_hours > 0 && (
                    <div className="flex justify-between gap-3">
                      <span>Court (Regular) · {quote.regular_hours} hr</span>
                      <span>{money(quote.regular_amount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between gap-3 text-amber-200">
                    <span className="inline-flex items-center gap-1.5">
                      <Flame size={13} className="text-amber-300" />
                      Court (Peak) · {quote.peak_hours} hr
                    </span>
                    <span>{money(quote.peak_amount)}</span>
                  </div>
                </>
              ) : (
                <div className="flex justify-between gap-3">
                  <span>Court · {quote.hours} hr</span>
                  <span>{money(quote.court_amount)}</span>
                </div>
              )}

              {quote.rentals.map((r) => (
                <div key={r.item_id} className="flex justify-between gap-3">
                  <span>
                    {r.name} × {r.quantity}
                    {r.pricing_type === 'per_hour' ? ` × ${quote.hours} hr` : ''}
                  </span>
                  <span>{money(r.amount)}</span>
                </div>
              ))}
              <div className="flex justify-between gap-3 border-t border-green-500/25 pt-2">
                <span>Subtotal</span>
                <span>{money(quote.subtotal)}</span>
              </div>
              {quote.promo && (
                <div className="flex justify-between gap-3 text-green-300">
                  <span>Promo ({quote.promo.code})</span>
                  <span>- {money(quote.discount)}</span>
                </div>
              )}
              <div className="flex justify-between gap-3 border-t border-green-500/25 pt-2 text-lg font-bold text-green-300">
                <span>Total</span>
                <span>{money(quote.total)}</span>
              </div>
            </div>
          )}

          {/* promo */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-green-300 mb-1.5">
              Promo code
            </p>
            {promoCode ? (
              <div className="flex items-center justify-between gap-3 bg-green-500/20 border border-green-400/40 rounded-xl px-3.5 py-2.5 text-sm">
                <span>
                  <span className="font-mono font-semibold">{promoCode}</span> applied
                </span>
                <button onClick={removePromo} className="text-red-300 hover:underline cursor-pointer">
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

          {/* dynamic multi-payment */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-green-300 mb-2">
              Payment method
            </p>

            {methods.length === 0 ? (
              <p className="bg-yellow-400/20 text-yellow-200 border border-yellow-400/40 rounded-xl p-3 text-sm">
                No payment method is available right now. Please contact the club.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {methods.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setMethod(m.key)}
                    className={`rounded-xl py-3 px-3 font-semibold border transition-colors cursor-pointer ${
                      method === m.key
                        ? 'bg-green-500 text-green-950 border-green-500 font-bold'
                        : 'bg-green-950 border-green-500/30 hover:border-green-400'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            )}

            {selectedMethodObj && selectedMethodObj.requiresReceipt && (
              <div className="mt-4 bg-green-950 border border-green-500/25 rounded-xl p-4 space-y-4">
                <div className="flex flex-col sm:flex-row gap-5">
                  {selectedMethodObj.qrImage && (
                    <div className="shrink-0 self-center sm:self-start">
                      <img
                        src={getImageUrl(selectedMethodObj.qrImage)}
                        alt={`${selectedMethodObj.label} QR`}
                        className="max-h-52 w-auto max-w-full rounded-xl bg-white p-2"
                      />
                    </div>
                  )}

                  <div className="flex-1 min-w-0 space-y-3">
                    <div>
                      <p className="text-xs text-green-300">Amount to send ({selectedMethodObj.label})</p>
                      <p className="text-2xl font-bold text-green-300">
                        {quote ? money(quote.total) : '...'}
                      </p>
                    </div>

                    {selectedMethodObj.accountName && (
                      <div>
                        <p className="text-xs text-green-300">Account name</p>
                        <p className="font-semibold">{selectedMethodObj.accountName}</p>
                      </div>
                    )}

                    {selectedMethodObj.accountNumber && (
                      <div>
                        <p className="text-xs text-green-300">{selectedMethodObj.label} number / account</p>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold">{selectedMethodObj.accountNumber}</p>
                          <button
                            type="button"
                            onClick={() => copyNumber(selectedMethodObj.accountNumber)}
                            className="text-xs rounded-lg border border-green-500/40 px-2.5 py-0.5 text-green-100 hover:bg-green-800 cursor-pointer"
                          >
                            {copied ? 'Copied!' : 'Copy'}
                          </button>
                        </div>
                      </div>
                    )}

                    <p className="text-xs text-green-200">
                      {selectedMethodObj.instructions ||
                        'Scan the QR or send to the account details, then upload your payment screenshot below.'}
                    </p>
                  </div>
                </div>

                <div className="border-t border-green-500/20 pt-4">
                  <label className="block cursor-pointer">
                    <span className="text-xs text-green-200">Payment screenshot</span>
                    <div className="mt-1 relative h-44 border-2 border-dashed border-green-500/40 hover:border-green-400 rounded-xl overflow-hidden bg-green-900/50 flex items-center justify-center text-center transition">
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

            {selectedMethodObj && !selectedMethodObj.requiresReceipt && (
              <p className="mt-4 text-sm text-green-100 bg-green-950 border border-green-500/25 rounded-xl p-4">
                {selectedMethodObj.instructions ||
                  'Pay at the venue. Your booking stays pending until an admin confirms it.'}
              </p>
            )}
          </div>

          {/* Strict No-Refund & Rescheduling Policy Notice */}
          <div className="bg-amber-950/80 border-2 border-amber-400/50 rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-start gap-3">
              <div className="h-9 w-9 rounded-xl bg-amber-400/20 border border-amber-400/40 text-amber-300 flex items-center justify-center shrink-0 mt-0.5">
                <ShieldAlert size={19} />
              </div>
              <div className="space-y-1.5 text-xs sm:text-sm text-amber-100 leading-relaxed">
                <p className="font-bold uppercase tracking-wider text-amber-300 text-xs flex items-center gap-1.5">
                  <AlertTriangle size={13} />
                  Strict No-Refund & Rescheduling Policy
                </p>
                <p>
                  Please be advised that <strong className="text-white">all payments are strictly non-refundable</strong> once submitted, regardless of when a booking is cancelled.
                </p>
                <p>
                  {canCustomerReschedule ? (
                    <>
                      Approved bookings may be rescheduled up to{' '}
                      <strong className="text-white">{maxResched} time{maxResched > 1 ? 's' : ''}</strong>, provided the request is submitted at least{' '}
                      <strong className="text-white">{deadlineHrs} hour{deadlineHrs !== 1 ? 's' : ''}</strong> before the scheduled play time
                      {afterApprovalHrs > 0
                        ? ` and within ${afterApprovalHrs} hour${afterApprovalHrs !== 1 ? 's' : ''} after booking approval`
                        : ''}
                      . All rescheduling requests are subject to <strong className="text-white">admin approval and court availability</strong>. Requests beyond the allowed deadline will not be accepted.
                    </>
                  ) : (
                    <>
                      Rescheduling is <strong className="text-white">not allowed</strong> under the club&apos;s booking policy. Please double-check your selected date and schedule before confirming.
                    </>
                  )}
                </p>
              </div>
            </div>

            <label className="flex items-start gap-3 pt-3 border-t border-amber-400/25 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={policyAccepted}
                onChange={(e) => setPolicyAccepted(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded accent-amber-400 cursor-pointer shrink-0"
              />
              <span className="text-xs sm:text-sm font-semibold text-white">
                I have read and agree to the Strict No-Refund and Rescheduling Policy.
              </span>
            </label>
          </div>

          {submitError && (
            <p className="bg-red-500/20 text-red-200 border border-red-400/40 text-sm p-3 rounded-xl">
              {submitError}
            </p>
          )}

          <div className="flex justify-between pt-2 border-t border-green-500/20">
            <button onClick={() => setStep(2)} className={ghostBtn}>Back</button>
            <button
              disabled={!quote || !method || !policyAccepted || submitting}
              onClick={submit}
              className={primaryBtn}
            >
              {submitting ? 'Submitting...' : 'Submit booking'}
            </button>
          </div>
        </section>
      )}
    </div>
  )
}