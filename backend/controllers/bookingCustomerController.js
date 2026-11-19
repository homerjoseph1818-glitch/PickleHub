import pool from '../config/db.js'
import { HttpError } from '../utils/httpError.js'
import { logActivity } from '../utils/activityLog.js'

const TIME = /^(([01]\d|2[0-3]):[0-5]\d|24:00)$/
const DATE = /^\d{4}-\d{2}-\d{2}$/

const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
const endMin = (t) => {
  const m = toMin(t)
  return m === 23 * 60 + 59 ? 24 * 60 : m
}
const toDbTime = (t) => (t === '24:00' ? '23:59:59' : t)
const round = (n) => Math.round(n * 100) / 100
const todayStr = () => new Date().toLocaleDateString('en-CA')

const getHourRate = (court, dow, startMin) => {
  const reg = Number(court.hourly_rate)
  const peak =
    court.peak_hourly_rate !== null && court.peak_hourly_rate !== undefined
      ? Number(court.peak_hourly_rate)
      : null
  if (peak === null || !court.peak_start_time || !court.peak_end_time) return reg
  const days = String(court.peak_days || '0,1,2,3,4,5,6')
    .split(',')
    .map((x) => Number(x.trim()))
  if (!days.includes(dow)) return reg
  const pStart = toMin(String(court.peak_start_time).slice(0, 5))
  const pEnd = endMin(String(court.peak_end_time).slice(0, 5))
  return startMin >= pStart && startMin + 60 <= pEnd ? peak : reg
}

const calcSlotCourtCost = (court, date, startStr, endStr) => {
  const dow = new Date(`${date}T00:00:00`).getDay()
  const sM = toMin(startStr)
  const eM = endMin(endStr)
  let total = 0
  for (let m = sM; m < eM; m += 60) {
    total = round(total + getHourRate(court, dow, m))
  }
  return total
}

const readPolicyRules = async (db) => {
  const [rows] = await db.query(
    `SELECT setting_key, setting_value FROM settings
     WHERE setting_key IN ('reschedule_deadline_hours', 'reschedule_after_approval_hours', 'max_reschedules_per_booking')`
  )
  const m = Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value]))
  return {
    deadlineHours:
      m.reschedule_deadline_hours !== undefined ? Math.max(0, parseInt(m.reschedule_deadline_hours, 10) || 0) : 24,
    afterApprovalHours:
      m.reschedule_after_approval_hours !== undefined ? Math.max(0, parseInt(m.reschedule_after_approval_hours, 10) || 0) : 0,
    maxReschedules:
      m.max_reschedules_per_booking !== undefined ? Math.max(0, parseInt(m.max_reschedules_per_booking, 10) || 0) : 1,
  }
}

export const listMine = async (req, res) => {
  const [bookings] = await pool.query(
    `SELECT b.id, b.reference_no, b.court_id,
            DATE_FORMAT(b.booking_date, '%Y-%m-%d') AS booking_date,
            TIME_FORMAT(b.start_time, '%H:%i') AS start_time,
            TIME_FORMAT(b.end_time, '%H:%i') AS end_time,
            b.total_amount, b.discount_amount, b.payment_method, b.payment_receipt,
            b.payment_status, b.status, b.reschedule_count, b.approved_at,
            b.cancelled_at, b.cancelled_by, b.admin_note, b.created_at,
            c.name AS court_name, c.hourly_rate, c.peak_hourly_rate,
            p.code AS promo_code
     FROM bookings b
     JOIN courts c ON c.id = b.court_id
     LEFT JOIN promos p ON p.id = b.promo_id
     WHERE b.user_id = ? AND b.status <> 'locked'
     ORDER BY b.created_at DESC, b.id DESC`,
    [req.user.id]
  )
  if (!bookings.length) return res.json([])

  const ids = bookings.map((b) => b.id)

  const [rentals] = await pool.query(
    `SELECT booking_id, item_name, quantity, pricing_type, amount
     FROM booking_rentals WHERE booking_id IN (?) ORDER BY id`,
    [ids]
  )

  const [reschedules] = await pool.query(
    `SELECT r.id, r.booking_id, r.old_court_id, r.new_court_id,
            DATE_FORMAT(r.old_booking_date, '%Y-%m-%d') AS old_booking_date,
            TIME_FORMAT(r.old_start_time, '%H:%i') AS old_start_time,
            TIME_FORMAT(r.old_end_time, '%H:%i') AS old_end_time,
            DATE_FORMAT(r.new_booking_date, '%Y-%m-%d') AS new_booking_date,
            TIME_FORMAT(r.new_start_time, '%H:%i') AS new_start_time,
            TIME_FORMAT(r.new_end_time, '%H:%i') AS new_end_time,
            r.reason, r.status, r.admin_note, r.reviewed_at, r.created_at,
            oc.name AS old_court_name, nc.name AS new_court_name
     FROM booking_reschedules r
     JOIN courts oc ON oc.id = r.old_court_id
     JOIN courts nc ON nc.id = r.new_court_id
     WHERE r.booking_id IN (?)
     ORDER BY r.created_at DESC, r.id DESC`,
    [ids]
  )

  const rentalsByBooking = new Map()
  rentals.forEach((r) => {
    if (!rentalsByBooking.has(r.booking_id)) rentalsByBooking.set(r.booking_id, [])
    rentalsByBooking.get(r.booking_id).push(r)
  })

  const reschedByBooking = new Map()
  reschedules.forEach((r) => {
    if (!reschedByBooking.has(r.booking_id)) reschedByBooking.set(r.booking_id, [])
    reschedByBooking.get(r.booking_id).push(r)
  })

  res.json(
    bookings.map((b) => ({
      ...b,
      rentals: rentalsByBooking.get(b.id) || [],
      reschedules: reschedByBooking.get(b.id) || [],
    }))
  )
}

export const cancelMine = async (req, res) => {
  const note = String(req.body?.reason || '').trim()
  const [rows] = await pool.query(
    `SELECT id, reference_no, status, payment_status,
            DATE_FORMAT(booking_date, '%Y-%m-%d') AS booking_date,
            TIME_FORMAT(start_time, '%H:%i') AS start_time
     FROM bookings WHERE id = ? AND user_id = ?`,
    [req.params.id, req.user.id]
  )
  const b = rows[0]
  if (!b) throw new HttpError(404, 'Booking not found')

  if (!['pending', 'approved'].includes(b.status)) {
    throw new HttpError(409, 'This booking can no longer be cancelled')
  }

  const startDt = new Date(`${b.booking_date}T${b.start_time}:00`)
  if (startDt <= new Date()) {
    throw new HttpError(409, 'You cannot cancel a booking that has already started')
  }

  const finalNote = note ? `Cancelled by customer: ${note}` : 'Cancelled by customer'

  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()
    const [result] = await conn.query(
      `UPDATE bookings
       SET status = 'cancelled',
           cancelled_at = NOW(),
           cancelled_by = 'customer',
           admin_note = ?
       WHERE id = ? AND user_id = ? AND status IN ('pending', 'approved')`,
      [finalNote, b.id, req.user.id]
    )
    if (!result.affectedRows) {
      throw new HttpError(409, 'This booking could not be cancelled')
    }

    // Auto-reject any pending reschedule request on this cancelled booking
    await conn.query(
      `UPDATE booking_reschedules
       SET status = 'rejected', admin_note = 'Booking cancelled by customer', reviewed_at = NOW()
       WHERE booking_id = ? AND status = 'pending'`,
      [b.id]
    )

    await conn.commit()
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }

  await logActivity({
    userId: req.user.id,
    action: 'Booking cancelled',
    description: `Customer cancelled booking ${b.reference_no} (No refund policy applied)`,
    previous: { status: b.status },
    next: { status: 'cancelled', cancelled_by: 'customer' },
  })
  res.json({ message: 'Booking cancelled (Strict No-Refund Policy applied)' })
}

export const requestReschedule = async (req, res) => {
  const newCourtId = Number(req.body.new_court_id)
  const newDate = String(req.body.new_booking_date || '')
  const newStart = String(req.body.new_start_time || '')
  const newEnd = String(req.body.new_end_time || '')
  const reason = String(req.body.reason || '').trim()

  if (!Number.isInteger(newCourtId) || newCourtId < 1) {
    throw new HttpError(400, 'Please select a target court')
  }
  if (!DATE.test(newDate) || newDate < todayStr()) {
    throw new HttpError(400, 'Please select a valid future date')
  }
  if (!TIME.test(newStart) || !TIME.test(newEnd) || toMin(newStart) >= endMin(newEnd)) {
    throw new HttpError(400, 'Please select a valid time slot')
  }
  if (reason.length < 3) {
    throw new HttpError(400, 'Please enter a reason for rescheduling')
  }

  const [rows] = await pool.query(
    `SELECT b.*,
            DATE_FORMAT(b.booking_date, '%Y-%m-%d') AS date_str,
            TIME_FORMAT(b.start_time, '%H:%i') AS start_str,
            TIME_FORMAT(b.end_time, '%H:%i') AS end_str
     FROM bookings b
     WHERE b.id = ? AND b.user_id = ?`,
    [req.params.id, req.user.id]
  )
  const b = rows[0]
  if (!b) throw new HttpError(404, 'Booking not found')

  if (b.status !== 'approved') {
    throw new HttpError(409, 'Only approved bookings can be rescheduled')
  }

  const rules = await readPolicyRules(pool)

  if (rules.maxReschedules <= 0 || b.reschedule_count >= rules.maxReschedules) {
    throw new HttpError(
      409,
      `Maximum reschedule limit reached (${b.reschedule_count}/${rules.maxReschedules})`
    )
  }

  const now = new Date()
  const playStart = new Date(`${b.date_str}T${b.start_str}:00`)
  if (playStart <= now) {
    throw new HttpError(409, 'Cannot reschedule a booking that has already started')
  }

  const hoursBeforePlay = (playStart - now) / (1000 * 60 * 60)
  if (hoursBeforePlay < rules.deadlineHours) {
    throw new HttpError(
      409,
      `Rescheduling must be requested at least ${rules.deadlineHours} hour(s) before the scheduled booking`
    )
  }

  if (rules.afterApprovalHours > 0 && b.approved_at) {
    const hoursSinceApproval = (now - new Date(b.approved_at)) / (1000 * 60 * 60)
    if (hoursSinceApproval > rules.afterApprovalHours) {
      throw new HttpError(
        409,
        `Rescheduling is only allowed within ${rules.afterApprovalHours} hour(s) after booking approval`
      )
    }
  }

  // Check if there is already a pending reschedule request
  const [pendingReqs] = await pool.query(
    `SELECT id FROM booking_reschedules WHERE booking_id = ? AND status = 'pending'`,
    [b.id]
  )
  if (pendingReqs.length) {
    throw new HttpError(409, 'You already have a pending reschedule request for this booking')
  }

  // Must not be the exact same schedule
  if (
    b.court_id === newCourtId &&
    b.date_str === newDate &&
    b.start_str === newStart &&
    b.end_str === newEnd
  ) {
    throw new HttpError(400, 'Please choose a different court, date, or time slot')
  }

  // Verify same duration and same court rate (Strict No-Refund / No Price Mismatch)
  const oldDurationMins = endMin(b.end_str) - toMin(b.start_str)
  const newDurationMins = endMin(newEnd) - toMin(newStart)
  if (oldDurationMins !== newDurationMins) {
    throw new HttpError(
      400,
      `New schedule must have the same duration (${oldDurationMins / 60} hour(s))`
    )
  }

  const [[oldCourt]] = await pool.query('SELECT * FROM courts WHERE id = ?', [b.court_id])
  const [[newCourt]] = await pool.query('SELECT * FROM courts WHERE id = ?', [newCourtId])
  if (!newCourt || newCourt.status !== 'available') {
    throw new HttpError(409, 'Selected court is not available')
  }

  const oldCourtCost = calcSlotCourtCost(oldCourt, b.date_str, b.start_str, b.end_str)
  const newCourtCost = calcSlotCourtCost(newCourt, newDate, newStart, newEnd)
  if (oldCourtCost !== newCourtCost) {
    throw new HttpError(
      400,
      `Selected slot has a different rate (₱${newCourtCost.toFixed(2)} vs ₱${oldCourtCost.toFixed(2)}). Please pick a slot with the same rate.`
    )
  }

  // Check target schedule, blocked slots, and conflicts (without locking the slot yet)
  const dow = new Date(`${newDate}T00:00:00`).getDay()
  const [sched] = await pool.query(
    `SELECT TIME_FORMAT(opening_time, '%H:%i') AS open_t,
            TIME_FORMAT(closing_time, '%H:%i') AS close_t, is_open
     FROM schedules WHERE court_id = ? AND day_of_week = ?`,
    [newCourtId, dow]
  )
  if (!sched.length || !sched[0].is_open) {
    throw new HttpError(409, 'Selected court is closed on this date')
  }
  if (toMin(newStart) < toMin(sched[0].open_t) || endMin(newEnd) > endMin(sched[0].close_t)) {
    throw new HttpError(409, 'Selected time is outside court operating hours')
  }

  const dbNewEnd = toDbTime(newEnd)

  const [blocked] = await pool.query(
    `SELECT id FROM blocked_slots
     WHERE court_id = ? AND block_date = ? AND start_time < ? AND end_time > ?`,
    [newCourtId, newDate, dbNewEnd, newStart]
  )
  if (blocked.length) {
    throw new HttpError(409, 'Selected time slot is blocked')
  }

  const [conflicts] = await pool.query(
    `SELECT id FROM bookings
     WHERE court_id = ? AND booking_date = ? AND id <> ?
       AND (status IN ('pending', 'approved') OR (status = 'locked' AND locked_until > NOW()))
       AND start_time < ? AND end_time > ?`,
    [newCourtId, newDate, b.id, dbNewEnd, newStart]
  )
  if (conflicts.length) {
    throw new HttpError(409, 'Selected time slot is already booked')
  }

  await pool.query(
    `INSERT INTO booking_reschedules
       (booking_id, old_court_id, old_booking_date, old_start_time, old_end_time,
        new_court_id, new_booking_date, new_start_time, new_end_time, reason, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
    [
      b.id,
      b.court_id,
      b.date_str,
      b.start_str,
      toDbTime(b.end_str),
      newCourtId,
      newDate,
      newStart,
      dbNewEnd,
      reason,
    ]
  )

  await logActivity({
    userId: req.user.id,
    action: 'Reschedule requested',
    description: `Customer requested reschedule for ${b.reference_no} to ${newCourt.name} on ${newDate} (${newStart}-${newEnd})`,
    next: { booking_id: b.id, new_court_id: newCourtId, new_date: newDate, new_time: `${newStart}-${newEnd}` },
  })

  res.status(201).json({
    message: 'Reschedule request submitted. Your original schedule remains active until admin approval.',
  })
}