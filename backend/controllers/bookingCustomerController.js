import pool from '../config/db.js'
import { HttpError } from '../utils/httpError.js'
import { logActivity } from '../utils/activityLog.js'
import { getHourRateInfo, parseCourtSessions } from './bookingController.js'

const DATE = /^\d{4}-\d{2}-\d{2}$/
const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
const endMin = (t) => {
  const m = toMin(t)
  return m === 23 * 60 + 59 ? 24 * 60 : m
}
const toTime = (m) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const toDbTime = (t) => (t === '24:00' ? '23:59:59' : t)
const round = (n) => Math.round(n * 100) / 100
const todayStr = () => new Date().toLocaleDateString('en-CA')

const getPolicyRules = async (db) => {
  const [rows] = await db.query(
    `SELECT setting_key, setting_value FROM settings
     WHERE setting_key IN (
       'reschedule_enabled',
       'reschedule_deadline_hours',
       'reschedule_after_approval_hours',
       'max_reschedules_per_booking'
     )`
  )
  const m = Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value]))
  return {
    rescheduleEnabled:
      m.reschedule_enabled === undefined || m.reschedule_enabled === ''
        ? true
        : !['0', 'false', 'off'].includes(String(m.reschedule_enabled).trim().toLowerCase()),
    deadlineHours: Math.max(0, parseInt(m.reschedule_deadline_hours, 10) || 24),
    afterApprovalHours: Math.max(0, parseInt(m.reschedule_after_approval_hours, 10) || 0),
    maxReschedules: Math.max(0, parseInt(m.max_reschedules_per_booking, 10) ?? 1),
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
            b.admin_adjusted_at, b.cancelled_at, b.cancelled_by, b.admin_note, b.created_at,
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

  const [slots] = await pool.query(
    `SELECT bs.id, bs.booking_id, bs.court_id, c.name AS court_name,
            TIME_FORMAT(bs.start_time, '%H:%i') AS start_time,
            TIME_FORMAT(bs.end_time, '%H:%i') AS end_time,
            bs.rate_amount
     FROM booking_slots bs
     JOIN courts c ON c.id = bs.court_id
     WHERE bs.booking_id IN (?)
     ORDER BY bs.start_time ASC, bs.court_id ASC`,
    [ids]
  )

  const [rentals] = await pool.query(
    `SELECT id, booking_id, item_name, quantity, pricing_type, amount,
            borrow_status, released_at, returned_quantity, return_condition, returned_at, return_note
     FROM booking_rentals WHERE booking_id IN (?) ORDER BY id`,
    [ids]
  )

  const [reschedules] = await pool.query(
    `SELECT r.id, r.booking_id, r.initiated_by, r.old_court_id, r.new_court_id,
            DATE_FORMAT(r.old_booking_date, '%Y-%m-%d') AS old_booking_date,
            TIME_FORMAT(r.old_start_time, '%H:%i') AS old_start_time,
            TIME_FORMAT(r.old_end_time, '%H:%i') AS old_end_time,
            r.old_slots_json,
            DATE_FORMAT(r.new_booking_date, '%Y-%m-%d') AS new_booking_date,
            TIME_FORMAT(r.new_start_time, '%H:%i') AS new_start_time,
            TIME_FORMAT(r.new_end_time, '%H:%i') AS new_end_time,
            r.new_slots_json,
            r.reason, r.status, r.admin_note, r.reviewed_at, r.created_at,
            oc.name AS old_court_name, nc.name AS new_court_name
     FROM booking_reschedules r
     JOIN courts oc ON oc.id = r.old_court_id
     JOIN courts nc ON nc.id = r.new_court_id
     WHERE r.booking_id IN (?)
     ORDER BY r.created_at DESC, r.id DESC`,
    [ids]
  )

  const slotsByBooking = new Map()
  slots.forEach((s) => {
    if (!slotsByBooking.has(s.booking_id)) slotsByBooking.set(s.booking_id, [])
    slotsByBooking.get(s.booking_id).push(s)
  })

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
      slots:
        slotsByBooking.get(b.id) || [
          {
            court_id: b.court_id,
            court_name: b.court_name,
            start_time: b.start_time,
            end_time: b.end_time,
          },
        ],
      rentals: rentalsByBooking.get(b.id) || [],
      reschedules: reschedByBooking.get(b.id) || [],
    }))
  )
}

export const cancelMine = async (req, res) => {
  const reason = (req.body.reason || '').trim()

  const [rows] = await pool.query(
    `SELECT id, reference_no, status, payment_method, payment_status, total_amount,
            DATE_FORMAT(booking_date, '%Y-%m-%d') AS date_str,
            TIME_FORMAT(start_time, '%H:%i') AS start_str
     FROM bookings WHERE id = ? AND user_id = ?`,
    [req.params.id, req.user.id]
  )
  const b = rows[0]
  if (!b) throw new HttpError(404, 'Booking not found')

  if (!['pending', 'approved'].includes(b.status)) {
    throw new HttpError(409, 'Only pending or approved bookings can be cancelled')
  }

  const playStart = new Date(`${b.date_str}T${b.start_str}:00`)
  if (playStart <= new Date()) {
    throw new HttpError(409, 'You cannot cancel a booking that has already started or passed')
  }

  const note = reason
    ? `Cancelled by customer: ${reason}`
    : 'Cancelled by customer (No-Refund Policy acknowledged)'

  const [result] = await pool.query(
    `UPDATE bookings
     SET status = 'cancelled', admin_note = ?, cancelled_at = NOW(), cancelled_by = 'customer'
     WHERE id = ? AND user_id = ? AND status IN ('pending', 'approved')`,
    [note, b.id, req.user.id]
  )
  if (!result.affectedRows) throw new HttpError(409, 'This booking was already updated')

  await pool.query(
    `UPDATE booking_reschedules
     SET status = 'rejected', admin_note = 'Booking cancelled by customer', reviewed_at = NOW()
     WHERE booking_id = ? AND status = 'pending'`,
    [b.id]
  )

  await logActivity({
    userId: req.user.id,
    action: 'Booking cancelled',
    description: `${b.reference_no} cancelled by customer (Strict No-Refund Policy)${reason ? `: ${reason}` : ''}`,
    previous: { status: b.status },
    next: { status: 'cancelled', cancelled_by: 'customer' },
  })

  res.json({
    message: 'Booking cancelled. Per our Strict No-Refund Policy, no refund will be issued.',
  })
}

/* ---------- CUSTOMER REQUEST RESCHEDULE (SUPPORTS NON-CONSECUTIVE & MULTI-COURT SLOTS) ---------- */
export const requestReschedule = async (req, res) => {
  const newDate = String(req.body.new_booking_date || '')
  const reason = String(req.body.reason || '').trim()

  if (!DATE.test(newDate)) {
    throw new HttpError(400, 'Please select a valid new date')
  }
  if (newDate < todayStr()) {
    throw new HttpError(400, 'Cannot reschedule to a past date')
  }
  if (reason.length < 3) {
    throw new HttpError(400, 'Please provide a reason for your reschedule request')
  }

  const newSessions = parseCourtSessions({
    slots: req.body.new_slots,
    court_id: req.body.new_court_id,
    start_time: req.body.new_start_time,
    end_time: req.body.new_end_time,
  })

  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()

    const [rows] = await conn.query(
      `SELECT b.*,
              DATE_FORMAT(b.booking_date, '%Y-%m-%d') AS old_date_str,
              TIME_FORMAT(b.start_time, '%H:%i') AS old_start_str,
              TIME_FORMAT(b.end_time, '%H:%i') AS old_end_str
       FROM bookings b
       WHERE b.id = ? AND b.user_id = ? FOR UPDATE`,
      [req.params.id, req.user.id]
    )
    const b = rows[0]
    if (!b) throw new HttpError(404, 'Booking not found')

    if (b.status !== 'approved') {
      throw new HttpError(409, 'Only approved bookings can be requested for rescheduling')
    }

    const playStart = new Date(`${b.old_date_str}T${b.old_start_str}:00`)
    const now = new Date()
    if (playStart <= now) {
      throw new HttpError(409, 'Ongoing or past bookings cannot be rescheduled')
    }

    const [pendingReqs] = await conn.query(
      `SELECT id FROM booking_reschedules WHERE booking_id = ? AND status = 'pending'`,
      [b.id]
    )
    if (pendingReqs.length) {
      throw new HttpError(409, 'You already have a pending reschedule request for this booking')
    }

    const rules = await getPolicyRules(conn)
    if (!rules.rescheduleEnabled || rules.maxReschedules <= 0) {
      throw new HttpError(403, 'Rescheduling is currently disabled by the club administration')
    }
    if (Number(b.reschedule_count) >= rules.maxReschedules) {
      throw new HttpError(
        403,
        `Maximum reschedules reached (${rules.maxReschedules} per booking)`
      )
    }

    const hoursUntilPlay = (playStart - now) / (1000 * 60 * 60)
    if (hoursUntilPlay < rules.deadlineHours) {
      throw new HttpError(
        403,
        `Reschedule requests must be submitted at least ${rules.deadlineHours} hour(s) before your scheduled play time`
      )
    }

    if (rules.afterApprovalHours > 0 && b.approved_at) {
      const hoursSinceApproval = (now - new Date(b.approved_at)) / (1000 * 60 * 60)
      if (hoursSinceApproval > rules.afterApprovalHours) {
        throw new HttpError(
          403,
          `Reschedule window expired (${rules.afterApprovalHours} hour(s) after booking approval)`
        )
      }
    }

    // Load original slots to compare total duration and exact court cost
    const [oldSlotRows] = await conn.query(
      `SELECT bs.court_id, c.name AS court_name,
              TIME_FORMAT(bs.start_time, '%H:%i') AS start,
              TIME_FORMAT(bs.end_time, '%H:%i') AS end
       FROM booking_slots bs
       JOIN courts c ON c.id = bs.court_id
       WHERE bs.booking_id = ?
       ORDER BY bs.start_time ASC`,
      [b.id]
    )
    const oldSlots = oldSlotRows.length
      ? oldSlotRows
      : [{ court_id: b.court_id, court_name: '', start: b.old_start_str, end: b.old_end_str }]

    const oldDurationHrs = oldSlots.reduce(
      (sum, s) => sum + (endMin(s.end) - toMin(s.start)) / 60,
      0
    )
    const newDurationHrs = newSessions.reduce(
      (sum, s) => sum + (endMin(s.end) - toMin(s.start)) / 60,
      0
    )

    if (Math.abs(oldDurationHrs - newDurationHrs) > 0.01) {
      throw new HttpError(
        400,
        `Rescheduled duration (${newDurationHrs} hr) must match your original duration (${oldDurationHrs} hr)`
      )
    }

    const [rentals] = await conn.query(
      'SELECT COALESCE(SUM(amount), 0) AS rental_total FROM booking_rentals WHERE booking_id = ?',
      [b.id]
    )
    const oldCourtCost = round(
      Number(b.total_amount) + Number(b.discount_amount) - Number(rentals[0].rental_total)
    )

    // Verify courts, opening hours, blocked slots, conflicts, and exact court rate
    const courtIds = [...new Set(newSessions.map((s) => s.court_id))]
    const [courtRows] = await conn.query(
      `SELECT * FROM courts WHERE id IN (${courtIds.map(() => '?').join(',')})`,
      courtIds
    )
    const courtMap = new Map(courtRows.map((c) => [c.id, c]))

    const newDow = new Date(`${newDate}T00:00:00`).getDay()
    const isToday = newDate === todayStr()
    const nowM = now.getHours() * 60 + now.getMinutes()
    let newCourtCost = 0

    for (const s of newSessions) {
      const targetCourt = courtMap.get(s.court_id)
      if (!targetCourt || targetCourt.status !== 'available') {
        throw new HttpError(409, 'Selected court is not available')
      }
      s.court_name = targetCourt.name

      const [sched] = await conn.query(
        `SELECT TIME_FORMAT(opening_time, '%H:%i') AS open_t,
                TIME_FORMAT(closing_time, '%H:%i') AS close_t, is_open
         FROM schedules WHERE court_id = ? AND day_of_week = ?`,
        [s.court_id, newDow]
      )
      if (!sched.length || !sched[0].is_open) {
        throw new HttpError(409, `${targetCourt.name} is closed on the selected date`)
      }
      const openM = toMin(sched[0].open_t)
      const closeM = endMin(sched[0].close_t)
      if (toMin(s.start) < openM || endMin(s.end) > closeM) {
        throw new HttpError(409, `Selected time is outside ${targetCourt.name}'s operating hours`)
      }
      if (isToday && toMin(s.start) <= nowM) {
        throw new HttpError(409, 'Selected time has already passed')
      }

      const [blocked] = await conn.query(
        `SELECT id FROM blocked_slots
         WHERE court_id = ? AND block_date = ? AND start_time < ? AND end_time > ?`,
        [s.court_id, newDate, toDbTime(s.end), s.start]
      )
      if (blocked.length) {
        throw new HttpError(409, `The selected time slot on ${targetCourt.name} is blocked`)
      }

      const [conflicts] = await conn.query(
        `SELECT bs.id FROM booking_slots bs
         JOIN bookings bk ON bk.id = bs.booking_id
         WHERE bs.court_id = ? AND bk.booking_date = ? AND bk.id <> ?
           AND (bk.status IN ('pending', 'approved', 'completed') OR (bk.status = 'locked' AND bk.locked_until > NOW()))
           AND bs.start_time < ? AND bs.end_time > ?`,
        [s.court_id, newDate, b.id, toDbTime(s.end), s.start]
      )
      if (conflicts.length) {
        throw new HttpError(409, `That slot on ${targetCourt.name} is already booked or held`)
      }

      let slotCost = 0
      for (let m = toMin(s.start); m < endMin(s.end); m += 60) {
        const info = getHourRateInfo(targetCourt, newDow, m)
        slotCost = round(slotCost + info.rate)
      }
      s.rate_amount = slotCost
      newCourtCost = round(newCourtCost + slotCost)
    }

    if (Math.abs(oldCourtCost - newCourtCost) > 0.01) {
      throw new HttpError(
        400,
        `Reschedule requires matching court rate (₱${oldCourtCost.toFixed(2)}). Selected slots total ₱${newCourtCost.toFixed(2)}.`
      )
    }

    const firstNew = newSessions[0]
    const lastNew = newSessions[newSessions.length - 1]

    const [ins] = await conn.query(
      `INSERT INTO booking_reschedules
         (booking_id, initiated_by, old_court_id, old_booking_date, old_start_time, old_end_time, old_slots_json,
          new_court_id, new_booking_date, new_start_time, new_end_time, new_slots_json, reason, status)
       VALUES (?, 'customer', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [
        b.id,
        b.court_id,
        b.old_date_str,
        b.old_start_str,
        toDbTime(b.old_end_str),
        JSON.stringify(oldSlots),
        firstNew.court_id,
        newDate,
        firstNew.start,
        toDbTime(lastNew.end),
        JSON.stringify(newSessions),
        reason,
      ]
    )

    await conn.commit()

    await logActivity({
      userId: req.user.id,
      action: 'Reschedule requested',
      description: `Customer requested reschedule for ${b.reference_no} to ${newDate} (${newSessions.map((s) => `${s.court_name} ${s.start}-${s.end}`).join(', ')})`,
      booking_id: b.id,
      reschedule_id: ins.insertId,
    })

    res.status(201).json({
      message: 'Reschedule request submitted. Contact us on our social media for faster approval!',
      reschedule_id: ins.insertId,
    })
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
}