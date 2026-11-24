import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  Calendar,
  Check,
  Clock,
  Copy,
  CreditCard,
  Hash,
  MapPin,
  ShieldCheck,
} from 'lucide-react'
import api from '../services/api'

const fmt12 = (t) => {
  if (!t) return ''
  const h = Number(t.slice(0, 2)) % 24
  return `${h % 12 || 12}:${t.slice(3, 5)} ${h >= 12 ? 'PM' : 'AM'}`
}

const fmtDate = (s) => {
  if (!s) return ''
  const clean = String(s).slice(0, 10)
  return new Date(`${clean}T00:00:00`).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

const money = (n) => `₱${Number(n || 0).toFixed(2)}`

const STATUS_STYLE = {
  approved: 'bg-green-500 text-green-950',
  completed: 'bg-emerald-300 text-green-950',
  pending: 'bg-yellow-400 text-green-950',
  rejected: 'bg-red-500 text-white',
  cancelled: 'bg-stone-300 text-green-950',
}

const PAY_STYLE = {
  verified: 'bg-green-500 text-green-950',
  pending: 'bg-yellow-400 text-green-950',
  unpaid: 'bg-stone-300 text-green-950',
  rejected: 'bg-red-500 text-white',
}

export default function BookingPass() {
  const { referenceNo } = useParams()
  const [pass, setPass] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!referenceNo) return
    setLoading(true)
    setError('')
    api
      .get(`/bookings/pass/${encodeURIComponent(referenceNo)}`)
      .then(({ data }) => setPass(data))
      .catch((err) => setError(err.response?.data?.message || 'Booking pass not found'))
      .finally(() => setLoading(false))
  }, [referenceNo])

  const copyRef = () => {
    if (!pass?.reference_no) return
    navigator.clipboard?.writeText(pass.reference_no).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  const slots = Array.isArray(pass?.slots) ? pass.slots : []
  const distinctCourts =
    slots.length > 0
      ? [...new Set(slots.map((s) => s.court_name).filter(Boolean))]
      : [pass?.court_name || 'Court']

  return (
    <div className="min-h-dvh bg-[#B8C49A] text-green-950 p-4 sm:p-8 flex items-center justify-center">
      <div className="w-full max-w-lg space-y-4">
        {loading && (
          <div className="bg-green-900 text-white border border-green-700 rounded-2xl p-8 text-center shadow-xl">
            <p className="text-sm font-medium text-green-200">Loading booking pass...</p>
          </div>
        )}

        {!loading && error && (
          <div className="bg-green-900 text-white border border-red-400/50 rounded-2xl p-6 sm:p-8 text-center shadow-xl space-y-4">
            <h1 className="text-xl font-bold text-red-300">Pass Unavailable</h1>
            <p className="text-sm text-green-100/85">{error}</p>
            <Link
              to="/home"
              className="inline-block rounded-xl bg-green-500 hover:bg-green-400 text-green-950 font-bold text-sm px-5 py-2.5 transition"
            >
              Go to PickleHub
            </Link>
          </div>
        )}

        {!loading && !error && pass && (
          <article className="bg-green-900 text-white border border-green-500/35 rounded-2xl overflow-hidden shadow-2xl">
            {/* Top Pass Header */}
            <div className="bg-green-950 border-b border-green-800 px-5 sm:px-6 py-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-green-400">
                  PickleHub Digital Pass
                </p>
                <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight mt-0.5">
                  {distinctCourts.join(' & ')}
                </h1>
              </div>

              <span
                className={`text-xs font-extrabold uppercase px-3 py-1 rounded-full shrink-0 ${
                  STATUS_STYLE[pass.status] || 'bg-green-500 text-green-950'
                }`}
              >
                {pass.status}
              </span>
            </div>

            {/* Pass Body */}
            <div className="p-5 sm:p-6 space-y-4">
              {/* Reference Strip */}
              <div className="bg-green-950/90 border border-green-500/25 rounded-xl p-3.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] uppercase tracking-wider text-green-300/80 flex items-center gap-1">
                    <Hash size={12} className="text-green-400" /> Reference Number
                  </p>
                  <p className="font-mono font-bold text-base sm:text-lg text-green-300 truncate">
                    {pass.reference_no}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={copyRef}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-green-900 hover:bg-green-800 border border-green-500/35 text-green-100 text-xs font-semibold px-3 py-2 shrink-0 transition cursor-pointer"
                >
                  {copied ? <Check size={13} className="text-green-400" /> : <Copy size={13} />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>

              {/* Date, Schedule, Payment & Total */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-green-950/75 border border-green-500/20 rounded-xl p-4 text-sm">
                <div>
                  <p className="text-xs uppercase tracking-wider text-green-300/80 flex items-center gap-1.5 mb-1">
                    <Calendar size={13} className="text-green-400" /> Date
                  </p>
                  <p className="font-semibold text-white">{fmtDate(pass.booking_date)}</p>
                </div>

                <div>
                  <p className="text-xs uppercase tracking-wider text-green-300/80 flex items-center gap-1.5 mb-1">
                    <Clock size={13} className="text-green-400" /> Schedule
                  </p>
                  {slots.length > 1 ? (
                    <div className="space-y-0.5 text-xs sm:text-sm font-semibold text-white">
                      {slots.map((s, idx) => (
                        <p key={idx}>
                          {distinctCourts.length > 1 ? `${s.court_name}: ` : ''}
                          {fmt12(s.start_time)} – {fmt12(s.end_time)}
                        </p>
                      ))}
                    </div>
                  ) : (
                    <p className="font-semibold text-white">
                      {fmt12(pass.start_time)} – {fmt12(pass.end_time)}
                    </p>
                  )}
                </div>

                <div>
                  <p className="text-xs uppercase tracking-wider text-green-300/80 flex items-center gap-1.5 mb-1">
                    <CreditCard size={13} className="text-green-400" /> Payment
                  </p>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="uppercase font-bold text-xs text-white">
                      {pass.payment_method}
                    </span>
                    <span
                      className={`text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full ${
                        PAY_STYLE[pass.payment_status] || 'bg-stone-300 text-green-950'
                      }`}
                    >
                      {pass.payment_status}
                    </span>
                  </div>
                </div>

                <div>
                  <p className="text-xs uppercase tracking-wider text-green-300/80 mb-1">
                    Total Amount
                  </p>
                  <p className="text-lg font-extrabold text-green-300">
                    {money(pass.total_amount)}
                  </p>
                </div>
              </div>

              {/* Venue Info */}
              {(pass.venue?.name || pass.venue?.address) && (
                <div className="bg-green-950/75 border border-green-500/20 rounded-xl p-4 text-xs sm:text-sm space-y-1">
                  <p className="text-xs font-bold uppercase tracking-wider text-green-300 flex items-center gap-1.5">
                    <MapPin size={13} className="text-green-400" /> Venue
                  </p>
                  <p className="font-bold text-white">{pass.venue.name}</p>
                  {pass.venue.address && <p className="text-green-100/85">{pass.venue.address}</p>}
                  {pass.venue.note && <p className="text-green-300/80 text-xs">{pass.venue.note}</p>}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-green-800 text-xs text-green-200/80">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck size={14} className="text-green-400" />
                  Present this pass at check-in
                </span>
                <Link to="/home" className="text-green-300 hover:underline font-semibold">
                  Open App →
                </Link>
              </div>
            </div>
          </article>
        )}
      </div>
    </div>
  )
}