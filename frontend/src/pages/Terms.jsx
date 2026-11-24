import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowUpRight,
  CalendarClock,
  Info,
  PackageCheck,
  QrCode,
  ShieldAlert,
} from 'lucide-react'
import api from '../services/api'

export default function Terms() {
  const [rules, setRules] = useState({
    reschedule_enabled: true,
    max_hours_per_booking: 4,
    max_hours_per_day: 0,
    reschedule_deadline_hours: 24,
    reschedule_after_approval_hours: 0,
    max_reschedules_per_booking: 1,
  })

  useEffect(() => {
    api
      .get('/settings/rules')
      .then(({ data }) => {
        if (data) setRules((prev) => ({ ...prev, ...data }))
      })
      .catch(() => {})
  }, [])

  const deadlineHrs = rules.reschedule_deadline_hours ?? 24
  const afterApprovalHrs = rules.reschedule_after_approval_hours ?? 0
  const maxResched = rules.max_reschedules_per_booking ?? 1
  const canCustomerReschedule = rules.reschedule_enabled !== false && maxResched > 0
  const maxPerBooking = rules.max_hours_per_booking ?? 4
  const maxPerDay = rules.max_hours_per_day ?? 0

  return (
    <div className="max-w-6xl mx-auto space-y-5 pb-8">
      {/* Page Header directly over CustomerLayout #B8C49A background */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-green-950/75 mb-1">
            Club Policies
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold text-green-950 tracking-tight">
            Terms & Conditions
          </h1>
          <p className="text-green-950/80 text-sm sm:text-base mt-1">
            Review our court booking, payment, rescheduling, and equipment rules
          </p>
        </div>

        <Link
          to="/book"
          className="inline-flex items-center justify-center gap-2 self-start sm:self-auto rounded-xl bg-green-500 hover:bg-green-400 text-green-950 font-bold text-sm sm:text-base px-5 py-3 transition shadow-sm shrink-0"
        >
          Book a court
          <ArrowUpRight size={17} />
        </Link>
      </div>

      {/* Olive Frosted Notice Strip (matches MyBookings toolbar) */}
      <div
        style={{ backgroundColor: 'rgba(132, 196, 118, 0.35)' }}
        className="backdrop-blur-md border border-green-950/15 rounded-2xl p-4 shadow-sm flex items-center gap-2.5 text-xs sm:text-sm text-green-950 font-medium"
      >
        <Info size={16} className="text-green-950 shrink-0" />
        <span>
          By submitting a court reservation on PickleHub, you agree to abide by all club policies listed below.
        </span>
      </div>

      {/* Policy Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* 1. No-Refund Policy */}
        <section className="bg-green-900 text-white border border-green-500/30 border-l-4 border-l-amber-400 rounded-2xl p-5 sm:p-6 shadow-xl flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-green-300/80">
                Policy 01
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-bold px-3 py-1 rounded-full bg-amber-400 text-green-950">
                <ShieldAlert size={13} /> Strict No-Refund
              </span>
            </div>
            <h2 className="text-xl font-bold text-white tracking-tight">
              Payment & Cancellation Policy
            </h2>
            <p className="text-sm text-green-100/90 leading-relaxed">
              All payments submitted through GCash, Maya, or other online payment methods are{' '}
              <strong className="text-white">strictly non-refundable</strong> once submitted, regardless of when a reservation is cancelled.
            </p>
          </div>

          <div className="bg-green-950/75 border border-green-500/20 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-green-200">
            <Info size={15} className="text-amber-300 shrink-0 mt-0.5" />
            <span>
              Please double-check your selected court, date, and schedule before submitting payment.
            </span>
          </div>
        </section>

        {/* 2. Rescheduling Policy */}
        <section className="bg-green-900 text-white border border-green-500/30 border-l-4 border-l-sky-400 rounded-2xl p-5 sm:p-6 shadow-xl flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-green-300/80">
                Policy 02
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-bold px-3 py-1 rounded-full bg-sky-400 text-green-950">
                <CalendarClock size={13} /> Rescheduling
              </span>
            </div>
            <h2 className="text-xl font-bold text-white tracking-tight">
              Schedule Change Rules
            </h2>
            <p className="text-sm text-green-100/90 leading-relaxed">
              {canCustomerReschedule ? (
                <>
                  Approved bookings may be rescheduled up to{' '}
                  <strong className="text-white">
                    {maxResched} time{maxResched > 1 ? 's' : ''}
                  </strong>
                  , provided the request is submitted at least{' '}
                  <strong className="text-white">
                    {deadlineHrs} hour{deadlineHrs !== 1 ? 's' : ''}
                  </strong>{' '}
                  before play time
                  {afterApprovalHrs > 0
                    ? ` and within ${afterApprovalHrs} hour${afterApprovalHrs !== 1 ? 's' : ''} after booking approval`
                    : ''}
                  .
                </>
              ) : (
                <>
                  Rescheduling is <strong className="text-white">not allowed</strong> under the club&apos;s booking policy. All confirmed reservations are final.
                </>
              )}
            </p>
          </div>

          <div className="bg-green-950/75 border border-green-500/20 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-green-200">
            <Info size={15} className="text-sky-300 shrink-0 mt-0.5" />
            <span>
              {canCustomerReschedule
                ? 'Requests are subject to admin approval and must match the original duration and court rate.'
                : 'Please verify your chosen court, date, and time slot before submitting your booking.'}
            </span>
          </div>
        </section>

        {/* 3. Check-In & Booking Limits */}
        <section className="bg-green-900 text-white border border-green-500/30 border-l-4 border-l-green-400 rounded-2xl p-5 sm:p-6 shadow-xl flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-green-300/80">
                Policy 03
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-bold px-3 py-1 rounded-full bg-green-500 text-green-950">
                <QrCode size={13} /> Check-In & Limits
              </span>
            </div>
            <h2 className="text-xl font-bold text-white tracking-tight">
              Arrival & Booking Limits
            </h2>
            <p className="text-sm text-green-100/90 leading-relaxed">
              Once approved, a check-in <strong className="text-white">QR pass</strong> is sent to your email. Present your QR code or reference number at the counter at least 10 minutes before your session.
            </p>
          </div>

          <div className="bg-green-950/75 border border-green-500/20 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-green-200">
            <Info size={15} className="text-green-400 shrink-0 mt-0.5" />
            <span>
              Players may book up to <strong>{maxPerBooking} hour(s)</strong> per reservation
              {maxPerDay > 0 ? ` and ${maxPerDay} hour(s) per day` : ''}.
            </span>
          </div>
        </section>

        {/* 4. Court & Equipment Care */}
        <section className="bg-green-900 text-white border border-green-500/30 border-l-4 border-l-emerald-300 rounded-2xl p-5 sm:p-6 shadow-xl flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-green-300/80">
                Policy 04
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-bold px-3 py-1 rounded-full bg-emerald-300 text-green-950">
                <PackageCheck size={13} /> Facility & Rentals
              </span>
            </div>
            <h2 className="text-xl font-bold text-white tracking-tight">
              Court & Equipment Guidelines
            </h2>
            <p className="text-sm text-green-100/90 leading-relaxed">
              Proper court attire and non-marking shoes are required. Borrowed paddles, balls, and other rental equipment must be returned to the admin desk immediately after play in good condition.
            </p>
          </div>

          <div className="bg-green-950/75 border border-green-500/20 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-green-200">
            <Info size={15} className="text-emerald-300 shrink-0 mt-0.5" />
            <span>
              Any damaged or missing rental items will be verified and logged upon return inspection.
            </span>
          </div>
        </section>
      </div>
    </div>
  )
}