import pool from '../config/db.js'
import { HttpError } from '../utils/httpError.js'
import { logActivity } from '../utils/activityLog.js'
import { sendBookingEmail } from '../utils/mailer.js'
import { parseCourtSessions } from './bookingController.js'

const TIME = /^(([01]\d|2[0-3]):[0-5]\d|24:00)$/
const DATE = /^\d{4}-\d{2}-\d{2}$/
const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
const endMin = (t) => {
  const m = toMin(t)
  return m === 23 * 60 + 59 ? 24 * 60 : m
}
const toDbTime = (t) => (t === '24:00' ? '23:59:59' : t)
const todayStr = () => new Date().toLocaleDateString('en-CA')

const fmt12 = (t) => {
  if (!t) return ''
  const h = Number(t.slice(0, 2)) % 24
  return `${h % 12 || 12}:${t.slice(3, 5)} ${h >= 12 ? 'PM' : 'AM'}`
}

const logAction = (adminId, action, description, extra = {}) =>
  logActivity({ userId: adminId, action, description, ...extra })

export const listAllBookings = async (req, res) => {
  const [rows] = await pool.query(
    `SELECT b.id, b.reference_no, b.court_id,
            DATE_FORMAT(b.booking_date, '%Y-%m-%d') AS booking_date,
            TIME_FORMAT(b.start_time, '%H:%i') AS start_time,
            TIME_FORMAT(b.end_time, '%H:%i') AS end_time,
            b.total_amount, b.payment_method, b.payment_status, b.status,
            b.reschedule_count, b.admin_adjusted_at, b.cancelled_by, b.cancelled_at, b.created_at,
            u.full_name AS customer_name, u.email AS customer_email,
            c.name AS court_name,
            (SELECT COALESCE(SUM(quantity), 0) FROM booking_rentals WHERE booking_id = b.id) AS rental_qty,
            (SELECT COALESCE(SUM(quantity), 0) FROM booking_rentals WHERE booking_id = b.id AND borrow_status = 'not_issued') AS not_issued_qty,
            (SELECT COALESCE(SUM(quantity), 0) FROM booking_rentals WHERE booking_id = b.id AND borrow_status IN ('borrowed', 'partial')) AS borrowed_qty,
            (SELECT COALESCE(SUM(quantity), 0) FROM booking_rentals WHERE booking_id = b.id AND borrow_status = 'returned') AS returned_qty,
            (SELECT COALESCE(SUM(quantity), 0) FROM booking_rentals WHERE booking_id = b.id AND borrow_status IN ('damaged', 'missing', 'partial')) AS issue_qty,
            (SELECT id FROM booking_reschedules WHERE booking_id = b.id AND status = 'pending' ORDER BY id DESC LIMIT 1) AS pending_reschedule_id
     FROM bookings b
     JOIN users u ON u.id = b.user_id
     JOIN courts c ON c.id = b.court_id
     WHERE b.status <> 'locked'
     ORDER BY b.created_at DESC, b.id DESC
     LIMIT 500`
  )

  if (!rows.length) return res.json([])

  const ids = rows.map((r) => r.id)
  const [slotRows] = await pool.query(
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

  const byBooking = new Map()
  slotRows.forEach((s) => {
    if (!byBooking.has(s.booking_id)) byBooking.set(s.booking_id, [])
    byBooking.get(s.booking_id).push(s)
  })

  res.json(
    rows.map((b) => ({
      ...b,
      slots:
        byBooking.get(b.id) || [
          {
            court_id: b.court_id,
            court_name: b.court_name,
            start_time: b.start_time,
            end_time: b.end_time,
          },
        ],
    }))
  )
}

export const getBookingDetail = async (req, res) => {
  const [rows] = await pool.query(
    `SELECT b.id, b.reference_no, b.court_id,
            DATE_FORMAT(b.booking_date, '%Y-%m-%d') AS booking_date,
            TIME_FORMAT(b.start_time, '%H:%i') AS start_time,
            TIME_FORMAT(b.end_time, '%H:%i') AS end_time,
            b.total_amount, b.discount_amount, b.payment_method, b.payment_receipt,
            b.payment_status, b.status, b.reschedule_count, b.policy_accepted_at,
            b.approved_at, b.admin_adjusted_at, b.cancelled_at, b.cancelled_by, b.admin_note, b.created_at,
            u.full_name AS customer_name, u.email AS customer_email,
            u.contact_number AS customer_contact,
            c.name AS court_name, c.hourly_rate, c.peak_hourly_rate,
            p.code AS promo_code, p.name AS promo_name
     FROM bookings b
     JOIN users u ON u.id = b.user_id
     JOIN courts c ON c.id = b.court_id
     LEFT JOIN promos p ON p.id = b.promo_id
     WHERE b.id = ?`,
    [req.params.id]
  )
  if (!rows.length) throw new HttpError(404, 'Booking not found')

  const [slots] = await pool.query(
    `SELECT bs.id, bs.booking_id, bs.court_id, c.name AS court_name,
            TIME_FORMAT(bs.start_time, '%H:%i') AS start_time,
            TIME_FORMAT(bs.end_time, '%H:%i') AS end_time,
            bs.rate_amount
     FROM booking_slots bs
     JOIN courts c ON c.id = bs.court_id
     WHERE bs.booking_id = ?
     ORDER BY bs.start_time ASC, bs.court_id ASC`,
    [req.params.id]
  )

  const [rentals] = await pool.query(
    `SELECT br.id, br.rental_item_id, br.item_name, br.quantity, br.unit_price, br.pricing_type, br.amount,
            br.borrow_status, br.released_at, br.returned_quantity, br.return_condition,
            br.returned_at, br.return_note,
            ru.full_name AS released_by_name, vu.full_name AS verified_by_name
     FROM booking_rentals br
     LEFT JOIN users ru ON ru.id = br.released_by
     LEFT JOIN users vu ON vu.id = br.verified_by
     WHERE br.booking_id = ?
     ORDER BY br.id`,
    [req.params.id]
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
     WHERE r.booking_id = ?
     ORDER BY r.created_at DESC, r.id DESC`,
    [req.params.id]
  )

  for (const r of reschedules) {
    if (r.status !== 'pending') {
      r.conflict_count = 0
      continue
    }
    let targetSlots = []
    if (r.new_slots_json) {
      targetSlots = typeof r.new_slots_json === 'string' ? JSON.parse(r.new_slots_json) : r.new_slots_json
    }
    if (!Array.isArray(targetSlots) || !targetSlots.length) {
      targetSlots = [{ court_id: r.new_court_id, start: r.new_start_time, end: r.new_end_time }]
    }
    let totalConflicts = 0
    for (const s of targetSlots) {
      const [[cRow]] = await pool.query(
        `SELECT COUNT(*) AS cnt FROM booking_slots bs
         JOIN bookings b2 ON b2.id = bs.booking_id
         WHERE bs.court_id = ? AND b2.booking_date = ? AND b2.id <> ?
           AND b2.status IN ('pending', 'approved', 'completed')
           AND bs.start_time < ? AND bs.end_time > ?`,
        [s.court_id, r.new_booking_date, r.booking_id, toDbTime(s.end), s.start]
      )
      totalConflicts += Number(cRow.cnt || 0)
    }
    r.conflict_count = totalConflicts
  }

  const b = rows[0]
  const rentalsTotal = rentals.reduce((sum, r) => sum + Number(r.amount), 0)
  const subtotal = Number(b.total_amount) + Number(b.discount_amount)

  res.json({
    ...b,
    slots: slots.length
      ? slots
      : [{ court_id: b.court_id, court_name: b.court_name, start_time: b.start_time, end_time: b.end_time }],
    rentals,
    reschedules,
    court_amount: Math.round((subtotal - rentalsTotal) * 100) / 100,
  })
}

const ACTIONS = {
  approve: { from: 'pending', to: 'approved', label: 'approved' },
  reject: { from: 'pending', to: 'rejected', label: 'rejected', needsNote: true },
  complete: { from: 'approved', to: 'completed', label: 'completed' },
  cancel: { from: 'approved', to: 'cancelled', label: 'cancelled', needsNote: true },
}

export const updateBookingStatus = async (req, res) => {
  const { action } = req.body
  const note = (req.body.note || '').trim()

  const [rows] = await pool.query(
    `SELECT *, DATE_FORMAT(booking_date, '%Y-%m-%d') AS date_str
     FROM bookings WHERE id = ?`,
    [req.params.id]
  )
  const b = rows[0]
  if (!b) throw new HttpError(404, 'Booking not found')

  if (action === 'mark_paid') {
    if (
      b.payment_method !== 'cash' ||
      b.payment_status !== 'unpaid' ||
      !['approved', 'completed'].includes(b.status)
    ) {
      throw new HttpError(400, 'This booking cannot be marked as paid')
    }
    await pool.query("UPDATE bookings SET payment_status = 'verified' WHERE id = ?", [b.id])
    await logAction(req.user.id, 'Booking paid', `Marked ${b.reference_no} as paid (cash)`, {
      previous: { payment_status: 'unpaid' },
      next: { payment_status: 'verified' },
    })
    return res.json({ message: 'Marked as paid' })
  }

  const rule = ACTIONS[action]
  if (!rule) throw new HttpError(400, 'Invalid action')
  if (b.status !== rule.from) {
    throw new HttpError(409, `Only ${rule.from} bookings can be ${rule.label}`)
  }
  if (rule.needsNote && note.length < 3) {
    throw new HttpError(400, 'Please give a reason')
  }
  if (action === 'complete' && b.date_str > todayStr()) {
    throw new HttpError(400, 'You cannot complete a booking that has not happened yet')
  }

  let paymentStatus = b.payment_status
  if (paymentStatus === 'pending' && ['approve', 'reject'].includes(action)) {
    const [[pm]] = await pool.query(
      'SELECT requires_receipt FROM payment_methods WHERE LOWER(TRIM(code)) = LOWER(TRIM(?)) LIMIT 1',
      [b.payment_method]
    )
    const needsReceipt =
      pm !== undefined
        ? Boolean(pm.requires_receipt)
        : ['gcash', 'maya'].includes(String(b.payment_method || '').toLowerCase())

    if (needsReceipt) {
      paymentStatus = action === 'approve' ? 'verified' : 'rejected'
    }
  }

  const extraCols =
    action === 'approve'
      ? ', approved_at = NOW()'
      : action === 'cancel'
      ? ", cancelled_at = NOW(), cancelled_by = 'admin'"
      : ''

  const [result] = await pool.query(
    `UPDATE bookings
     SET status = ?, payment_status = ?, admin_note = COALESCE(?, admin_note)${extraCols}
     WHERE id = ? AND status = ?`,
    [rule.to, paymentStatus, note || null, b.id, rule.from]
  )
  if (!result.affectedRows) throw new HttpError(409, 'This booking was already updated')

  if (action === 'cancel') {
    await pool.query(
      `UPDATE booking_reschedules
       SET status = 'rejected', admin_note = 'Booking cancelled by admin', reviewed_by = ?, reviewed_at = NOW()
       WHERE booking_id = ? AND status = 'pending'`,
      [req.user.id, b.id]
    )
  }

  await logAction(
    req.user.id,
    `Booking ${rule.label}`,
    `${b.reference_no} ${rule.label}${note ? `: ${note}` : ''}`,
    { previous: { status: b.status }, next: { status: rule.to } }
  )

  if (paymentStatus !== b.payment_status) {
    await logAction(
      req.user.id,
      'Payment receipt reviewed',
      `${b.reference_no}: payment ${paymentStatus}`,
      { previous: { payment_status: b.payment_status }, next: { payment_status: paymentStatus } }
    )
  }

  if (['approve', 'reject'].includes(action)) {
    const [[info]] = await pool.query(
      `SELECT u.full_name, u.email, c.name AS court_name,
              DATE_FORMAT(b.booking_date, '%Y-%m-%d') AS booking_date,
              TIME_FORMAT(b.start_time, '%H:%i') AS start_time,
              TIME_FORMAT(b.end_time, '%H:%i') AS end_time,
              b.total_amount, b.payment_method, b.reference_no
       FROM bookings b
       JOIN users u ON u.id = b.user_id
       JOIN courts c ON c.id = b.court_id
       WHERE b.id = ?`,
      [b.id]
    )
    const [bSlots] = await pool.query(
      `SELECT c.name AS court_name,
              TIME_FORMAT(bs.start_time, '%H:%i') AS start_time,
              TIME_FORMAT(bs.end_time, '%H:%i') AS end_time
       FROM booking_slots bs
       JOIN courts c ON c.id = bs.court_id
       WHERE bs.booking_id = ?
       ORDER BY bs.start_time ASC`,
      [b.id]
    )
    const scheduleSummary = bSlots.length
      ? bSlots.map((s) => `${s.court_name} (${fmt12(s.start_time)} – ${fmt12(s.end_time)})`).join(' · ')
      : null

    if (info) {
      sendBookingEmail({
        to: info.email,
        customerName: info.full_name,
        type: action === 'approve' ? 'approved' : 'rejected',
        referenceNo: info.reference_no,
        courtName: info.court_name,
        bookingDate: info.booking_date,
        startTime: info.start_time,
        endTime: info.end_time,
        scheduleSummary,
        totalAmount: info.total_amount,
        paymentMethod: info.payment_method,
        adminNote: note,
      })
    }
  }

  res.json({ message: `Booking ${rule.label}` })
}

/* ================= DIRECT ADMIN SCHEDULE EDIT (FROM SCHEDULE MANAGEMENT) ================= */

export const adminDirectEditSchedule = async (req, res) => {
  const newCourtId = Number(req.body.court_id)
  const newDate = String(req.body.booking_date || '')
  const newStart = String(req.body.start_time || '').slice(0, 5)
  const newEnd = String(req.body.end_time || '').slice(0, 5)
  const reason = String(req.body.reason || '').trim()
  const slotId = req.body.slot_id ? Number(req.body.slot_id) : null

  if (!Number.isInteger(newCourtId) || newCourtId < 1) {
    throw new HttpError(400, 'Please select a valid court')
  }
  if (!DATE.test(newDate)) {
    throw new HttpError(400, 'Please select a valid date')
  }
  if (!TIME.test(newStart) || !TIME.test(newEnd) || toMin(newStart) >= endMin(newEnd)) {
    throw new HttpError(400, 'End time must be later than start time')
  }
  if (reason.length < 3) {
    throw new HttpError(400, 'Please provide a brief reason for this schedule adjustment')
  }

  const dbNewEnd = toDbTime(newEnd)
  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()

    const [bRows] = await conn.query(
      `SELECT b.*,
              DATE_FORMAT(b.booking_date, '%Y-%m-%d') AS old_date_str,
              TIME_FORMAT(b.start_time, '%H:%i') AS old_start_str,
              TIME_FORMAT(b.end_time, '%H:%i') AS old_end_str
       FROM bookings b
       WHERE b.id = ? FOR UPDATE`,
      [req.params.id]
    )
    const b = bRows[0]
    if (!b) throw new HttpError(404, 'Booking not found')
    if (!['pending', 'approved'].includes(b.status)) {
      throw new HttpError(409, 'Only pending or approved bookings can have their schedule edited')
    }

    const [[oldCourt]] = await conn.query('SELECT id, name FROM courts WHERE id = ?', [b.court_id])
    const [[targetCourt]] = await conn.query('SELECT id, name, status FROM courts WHERE id = ?', [
      newCourtId,
    ])
    if (!targetCourt || targetCourt.status !== 'available') {
      throw new HttpError(409, 'Selected court is not available')
    }

    const [blocked] = await conn.query(
      `SELECT id FROM blocked_slots
       WHERE court_id = ? AND block_date = ? AND start_time < ? AND end_time > ?`,
      [newCourtId, newDate, dbNewEnd, newStart]
    )
    if (blocked.length) {
      throw new HttpError(409, 'The selected time slot is blocked on that court')
    }

    const [conflicts] = await conn.query(
      `SELECT bk.id, bk.reference_no FROM booking_slots bs
       JOIN bookings bk ON bk.id = bs.booking_id
       WHERE bs.court_id = ? AND bk.booking_date = ? AND bk.id <> ?
         AND bk.status IN ('pending', 'approved', 'completed')
         AND bs.start_time < ? AND bs.end_time > ?
       FOR UPDATE`,
      [newCourtId, newDate, b.id, dbNewEnd, newStart]
    )
    if (conflicts.length) {
      throw new HttpError(
        409,
        `Schedule conflict detected with ${conflicts[0].reference_no}. Pick an open slot.`
      )
    }

    if (slotId) {
      await conn.query(
        `UPDATE booking_slots
         SET court_id = ?, start_time = ?, end_time = ?
         WHERE id = ? AND booking_id = ?`,
        [newCourtId, newStart, dbNewEnd, slotId, b.id]
      )
    } else {
      await conn.query('DELETE FROM booking_slots WHERE booking_id = ?', [b.id])
      await conn.query(
        `INSERT INTO booking_slots (booking_id, court_id, start_time, end_time, rate_amount)
         VALUES (?, ?, ?, ?, ?)`,
        [b.id, newCourtId, newStart, dbNewEnd, b.total_amount]
      )
    }

    const [updatedSlots] = await conn.query(
      `SELECT court_id, TIME_FORMAT(start_time, '%H:%i') AS s, TIME_FORMAT(end_time, '%H:%i') AS e
       FROM booking_slots WHERE booking_id = ? ORDER BY start_time ASC`,
      [b.id]
    )
    const firstS = updatedSlots[0] || { court_id: newCourtId, s: newStart, e: newEnd }
    const lastS = updatedSlots[updatedSlots.length - 1] || firstS

    await conn.query(
      `UPDATE bookings
       SET court_id = ?, booking_date = ?, start_time = ?, end_time = ?,
           admin_adjusted_at = NOW()
       WHERE id = ?`,
      [firstS.court_id, newDate, firstS.s, toDbTime(lastS.e), b.id]
    )

    await conn.query(
      `INSERT INTO booking_reschedules
         (booking_id, initiated_by, old_court_id, old_booking_date, old_start_time, old_end_time,
          new_court_id, new_booking_date, new_start_time, new_end_time,
          reason, status, admin_note, reviewed_by, reviewed_at)
       VALUES (?, 'admin', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved', ?, ?, NOW())`,
      [
        b.id,
        b.court_id,
        b.old_date_str,
        b.old_start_str,
        toDbTime(b.old_end_str),
        newCourtId,
        newDate,
        newStart,
        dbNewEnd,
        reason,
        `Directly adjusted by admin: ${reason}`,
        req.user.id,
      ]
    )

    await conn.commit()

    await logAction(
      req.user.id,
      'Admin schedule adjustment',
      `Directly moved ${b.reference_no} from ${oldCourt?.name || 'Court'} (${b.old_date_str} ${b.old_start_str}-${b.old_end_str}) to ${targetCourt.name} (${newDate} ${newStart}-${newEnd}): ${reason}`,
      {
        previous: {
          court_id: b.court_id,
          date: b.old_date_str,
          time: `${b.old_start_str}-${b.old_end_str}`,
        },
        next: {
          court_id: newCourtId,
          date: newDate,
          time: `${newStart}-${newEnd}`,
        },
      }
    )

    const [[cust]] = await pool.query(
      'SELECT full_name, email FROM users WHERE id = ?',
      [b.user_id]
    )
    if (cust) {
      const [allNewSlots] = await pool.query(
        `SELECT c.name AS court_name,
                TIME_FORMAT(bs.start_time, '%H:%i') AS start_time,
                TIME_FORMAT(bs.end_time, '%H:%i') AS end_time
         FROM booking_slots bs
         JOIN courts c ON c.id = bs.court_id
         WHERE bs.booking_id = ?
         ORDER BY bs.start_time ASC`,
        [b.id]
      )
      const summary = allNewSlots
        .map((s) => `${s.court_name} (${fmt12(s.start_time)} – ${fmt12(s.end_time)})`)
        .join(' · ')

      try {
        await sendBookingEmail({
          to: cust.email,
          customerName: cust.full_name,
          type: 'reschedule_approved',
          referenceNo: b.reference_no,
          courtName: targetCourt.name,
          bookingDate: newDate,
          startTime: firstS.s,
          endTime: lastS.e,
          scheduleSummary: summary,
          adminNote: `Schedule directly adjusted by admin: ${reason}`,
        })
      } catch (mailErr) {
        console.error('Direct schedule edit email error:', mailErr)
      }
    }

    res.json({ message: 'Booking schedule updated successfully' })
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
}

/* ================= EQUIPMENT BORROWING & RETURN VERIFICATION (3-WAY BREAKDOWN) ================= */

export const updateEquipmentTracking = async (req, res) => {
  const { action } = req.body // 'release' | 'verify_return'
  const bookingId = Number(req.params.id)
  const rentalId = Number(req.params.rentalId)

  if (!['release', 'verify_return'].includes(action)) {
    throw new HttpError(400, 'Invalid equipment action')
  }

  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()

    const [[booking]] = await conn.query(
      `SELECT id, reference_no, status,
              DATE_FORMAT(booking_date, '%Y-%m-%d') AS date_str,
              TIME_FORMAT(start_time, '%H:%i') AS start_str,
              TIME_FORMAT(end_time, '%H:%i') AS end_str
       FROM bookings WHERE id = ?`,
      [bookingId]
    )
    if (!booking) throw new HttpError(404, 'Booking not found')
    if (!['approved', 'completed'].includes(booking.status)) {
      throw new HttpError(409, 'Equipment can only be managed for approved or completed bookings')
    }

    const [[rental]] = await conn.query(
      'SELECT * FROM booking_rentals WHERE id = ? AND booking_id = ? FOR UPDATE',
      [rentalId, bookingId]
    )
    if (!rental) throw new HttpError(404, 'Rental item not found on this booking')

    const now = new Date()
    const sessionStart = new Date(`${booking.date_str}T${booking.start_str}:00`)
    const sessionEnd = new Date(
      booking.end_str === '23:59'
        ? `${booking.date_str}T23:59:59`
        : `${booking.date_str}T${booking.end_str}:00`
    )
    const releaseWindowStart = new Date(sessionStart.getTime() - 30 * 60 * 1000)
    const returnWindowStart = new Date(sessionEnd.getTime() - 15 * 60 * 1000)

    if (action === 'release') {
      if (rental.borrow_status !== 'not_issued') {
        throw new HttpError(409, 'This equipment has already been released')
      }
      if (now < releaseWindowStart) {
        throw new HttpError(
          409,
          'Equipment can only be marked as borrowed starting 30 minutes before the booking start time'
        )
      }

      await conn.query(
        `UPDATE booking_rentals
         SET borrow_status = 'borrowed', released_at = NOW(), released_by = ?
         WHERE id = ?`,
        [req.user.id, rental.id]
      )

      await conn.commit()

      await logAction(
        req.user.id,
        'Equipment released',
        `Released ${rental.quantity} × ${rental.item_name} for booking ${booking.reference_no}`,
        { booking_id: booking.id, rental_id: rental.id, quantity: rental.quantity }
      )

      return res.json({ message: `Marked ${rental.item_name} as borrowed` })
    }

    if (!['borrowed', 'partial'].includes(rental.borrow_status)) {
      throw new HttpError(409, 'Equipment must be marked as borrowed before verifying return')
    }
    if (booking.status !== 'completed' && now < returnWindowStart) {
      throw new HttpError(
        409,
        'Return verification is only available starting 15 minutes before the session ends or after completion'
      )
    }

    const goodQty = Number(req.body.good_qty ?? 0)
    const damagedQty = Number(req.body.damaged_qty ?? 0)
    const missingQty = Number(req.body.missing_qty ?? 0)
    const returnNote = String(req.body.return_note || '').trim()

    if (
      !Number.isInteger(goodQty) || goodQty < 0 ||
      !Number.isInteger(damagedQty) || damagedQty < 0 ||
      !Number.isInteger(missingQty) || missingQty < 0
    ) {
      throw new HttpError(400, 'Quantities must be whole numbers (0 or higher)')
    }

    if (goodQty + damagedQty + missingQty !== rental.quantity) {
      throw new HttpError(
        400,
        `Total accounted items (${goodQty + damagedQty + missingQty}) must equal borrowed quantity (${rental.quantity})`
      )
    }

    if ((damagedQty > 0 || missingQty > 0) && returnNote.length < 3) {
      throw new HttpError(400, 'Please enter a note explaining the damaged or missing item(s)')
    }

    const physicallyReturned = goodQty + damagedQty
    const lostOrBrokenUnits = damagedQty + missingQty

    let newStatus = 'returned'
    let condition = 'good'
    if (missingQty === rental.quantity) {
      newStatus = 'missing'
      condition = 'missing'
    } else if (damagedQty > 0 && goodQty === 0 && missingQty === 0) {
      newStatus = 'damaged'
      condition = 'damaged'
    } else if (damagedQty > 0 || missingQty > 0) {
      newStatus = 'partial'
      condition = damagedQty > 0 ? 'damaged' : 'missing'
    }

    const summaryParts = []
    if (goodQty > 0) summaryParts.push(`${goodQty} good`)
    if (damagedQty > 0) summaryParts.push(`${damagedQty} damaged`)
    if (missingQty > 0) summaryParts.push(`${missingQty} missing`)
    const autoBreakdown = summaryParts.join(', ')
    const finalNote = returnNote ? `${autoBreakdown} — ${returnNote}` : autoBreakdown

    await conn.query(
      `UPDATE booking_rentals
       SET borrow_status = ?,
           returned_quantity = ?,
           return_condition = ?,
           returned_at = NOW(),
           verified_by = ?,
           return_note = ?
       WHERE id = ?`,
      [newStatus, physicallyReturned, condition, req.user.id, finalNote, rental.id]
    )

    if (lostOrBrokenUnits > 0 && rental.rental_item_id) {
      await conn.query(
        'UPDATE rental_items SET stock = GREATEST(0, stock - ?) WHERE id = ?',
        [lostOrBrokenUnits, rental.rental_item_id]
      )
    }

    await conn.commit()

    await logAction(
      req.user.id,
      'Equipment return verified',
      `Verified return for ${booking.reference_no}: ${rental.item_name} (${finalNote})`,
      {
        booking_id: booking.id,
        rental_id: rental.id,
        borrow_status: newStatus,
        good_qty: goodQty,
        damaged_qty: damagedQty,
        missing_qty: missingQty,
      }
    )

    res.json({ message: 'Equipment return verified' })
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
}

/* ================= RESCHEDULE REVIEW (SUPPORTS NON-CONSECUTIVE SLOTS & EMAILS) ================= */

export const reviewReschedule = async (req, res) => {
  const { decision } = req.body // 'approve' | 'reject'
  const note = String(req.body.note || '').trim()

  if (!['approve', 'reject'].includes(decision)) {
    throw new HttpError(400, 'Invalid decision')
  }
  if (decision === 'reject' && note.length < 3) {
    throw new HttpError(400, 'Please provide a reason for rejecting the reschedule request')
  }

  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()

    const [reqRows] = await conn.query(
      `SELECT r.*,
              DATE_FORMAT(r.new_booking_date, '%Y-%m-%d') AS new_date_str,
              TIME_FORMAT(r.new_start_time, '%H:%i') AS new_start_str,
              TIME_FORMAT(r.new_end_time, '%H:%i') AS new_end_str
       FROM booking_reschedules r
       WHERE r.id = ? FOR UPDATE`,
      [req.params.reqId]
    )
    const r = reqRows[0]
    if (!r) throw new HttpError(404, 'Reschedule request not found')
    if (r.status !== 'pending') {
      throw new HttpError(409, 'This reschedule request has already been reviewed')
    }

    const [bRows] = await conn.query(
      `SELECT b.*,
              DATE_FORMAT(b.booking_date, '%Y-%m-%d') AS old_date_str,
              TIME_FORMAT(b.start_time, '%H:%i') AS old_start_str,
              TIME_FORMAT(b.end_time, '%H:%i') AS old_end_str
       FROM bookings b
       WHERE b.id = ? FOR UPDATE`,
      [r.booking_id]
    )
    const b = bRows[0]
    if (!b || b.status !== 'approved') {
      throw new HttpError(409, 'Only approved bookings can be rescheduled')
    }

    if (decision === 'reject') {
      await conn.query(
        `UPDATE booking_reschedules
         SET status = 'rejected', admin_note = ?, reviewed_by = ?, reviewed_at = NOW()
         WHERE id = ?`,
        [note, req.user.id, r.id]
      )
      await conn.commit()

      await logAction(
        req.user.id,
        'Reschedule rejected',
        `Rejected reschedule for ${b.reference_no}: ${note}`,
        { booking_id: b.id, reschedule_id: r.id }
      )

      const [[cust]] = await pool.query(
        `SELECT u.full_name, u.email, c.name AS court_name
         FROM users u
         JOIN courts c ON c.id = ?
         WHERE u.id = ?`,
        [b.court_id, b.user_id]
      )
      if (cust) {
        sendBookingEmail({
          to: cust.email,
          customerName: cust.full_name,
          type: 'reschedule_rejected',
          referenceNo: b.reference_no,
          courtName: cust.court_name,
          bookingDate: b.old_date_str,
          startTime: b.old_start_str,
          endTime: b.old_end_str,
          adminNote: note,
        })
      }

      return res.json({ message: 'Reschedule request rejected' })
    }

    const finalDate = req.body.new_booking_date ? String(req.body.new_booking_date) : r.new_date_str
    if (!DATE.test(finalDate)) {
      throw new HttpError(400, 'Invalid target date')
    }

    let targetSessions = []
    if (req.body.new_court_id && req.body.new_start_time && req.body.new_end_time) {
      targetSessions = parseCourtSessions({
        court_id: req.body.new_court_id,
        start_time: req.body.new_start_time,
        end_time: req.body.new_end_time,
      })
    } else if (r.new_slots_json) {
      const parsed = typeof r.new_slots_json === 'string' ? JSON.parse(r.new_slots_json) : r.new_slots_json
      if (Array.isArray(parsed) && parsed.length) {
        targetSessions = parseCourtSessions({ slots: parsed })
      }
    }

    if (!targetSessions.length) {
      targetSessions = parseCourtSessions({
        court_id: r.new_court_id,
        start_time: r.new_start_str,
        end_time: r.new_end_str,
      })
    }

    for (const s of targetSessions) {
      const [[targetCourt]] = await conn.query('SELECT id, name, status FROM courts WHERE id = ?', [
        s.court_id,
      ])
      if (!targetCourt || targetCourt.status !== 'available') {
        throw new HttpError(409, 'Target court is not available')
      }
      s.court_name = targetCourt.name

      const [blocked] = await conn.query(
        `SELECT id FROM blocked_slots
         WHERE court_id = ? AND block_date = ? AND start_time < ? AND end_time > ?`,
        [s.court_id, finalDate, toDbTime(s.end), s.start]
      )
      if (blocked.length) {
        throw new HttpError(409, `Target time slot on ${targetCourt.name} is blocked. Cannot approve.`)
      }

      const [conflicts] = await conn.query(
        `SELECT bk.id, bk.reference_no FROM booking_slots bs
         JOIN bookings bk ON bk.id = bs.booking_id
         WHERE bs.court_id = ? AND bk.booking_date = ? AND bk.id <> ?
           AND bk.status IN ('pending', 'approved', 'completed')
           AND bs.start_time < ? AND bs.end_time > ?
         FOR UPDATE`,
        [s.court_id, finalDate, b.id, toDbTime(s.end), s.start]
      )
      if (conflicts.length) {
        throw new HttpError(
          409,
          `Slot conflict detected (${conflicts[0].reference_no}). Choose another slot or reject this request.`
        )
      }
    }

    const firstTarget = targetSessions[0]
    const lastTarget = targetSessions[targetSessions.length - 1]

    const wasEditedByAdmin = Boolean(req.body.new_court_id || req.body.new_start_time)
    const finalNote = wasEditedByAdmin
      ? `${note ? `${note} · ` : ''}Adjusted by admin`
      : note || null

    await conn.query('DELETE FROM booking_slots WHERE booking_id = ?', [b.id])
    await conn.query(
      `INSERT INTO booking_slots (booking_id, court_id, start_time, end_time, rate_amount)
       VALUES ?`,
      [
        targetSessions.map((s) => [
          b.id,
          s.court_id,
          s.start,
          toDbTime(s.end),
          s.rate_amount || 0,
        ]),
      ]
    )

    await conn.query(
      `UPDATE bookings
       SET court_id = ?, booking_date = ?, start_time = ?, end_time = ?,
           reschedule_count = reschedule_count + 1
       WHERE id = ?`,
      [firstTarget.court_id, finalDate, firstTarget.start, toDbTime(lastTarget.end), b.id]
    )

    await conn.query(
      `UPDATE booking_reschedules
       SET new_court_id = ?, new_booking_date = ?, new_start_time = ?, new_end_time = ?,
           new_slots_json = ?, status = 'approved', admin_note = ?, reviewed_by = ?, reviewed_at = NOW()
       WHERE id = ?`,
      [
        firstTarget.court_id,
        finalDate,
        firstTarget.start,
        toDbTime(lastTarget.end),
        JSON.stringify(targetSessions),
        finalNote,
        req.user.id,
        r.id,
      ]
    )

    await conn.commit()

    await logAction(
      req.user.id,
      'Reschedule approved',
      `Approved reschedule for ${b.reference_no} -> ${finalDate} (${targetSessions.map((s) => `${s.court_name} ${s.start}-${s.end}`).join(', ')})${wasEditedByAdmin ? ' [Edited by admin]' : ''}`,
      {
        previous: {
          court_id: b.court_id,
          date: b.old_date_str,
          time: `${b.old_start_str}-${b.old_end_str}`,
        },
        next: {
          court_id: firstTarget.court_id,
          date: finalDate,
          slots: targetSessions,
        },
      }
    )

    const [[cust]] = await pool.query(
      'SELECT full_name, email FROM users WHERE id = ?',
      [b.user_id]
    )
    if (cust) {
      const summary = targetSessions
        .map((s) => `${s.court_name} (${fmt12(s.start_time)} – ${fmt12(s.end_time)})`)
        .join(' · ')

      sendBookingEmail({
        to: cust.email,
        customerName: cust.full_name,
        type: 'reschedule_approved',
        referenceNo: b.reference_no,
        courtName: firstTarget.court_name,
        bookingDate: finalDate,
        startTime: firstTarget.start,
        endTime: lastTarget.end,
        scheduleSummary: summary,
        adminNote: finalNote,
      })
    }

    res.json({ message: 'Reschedule approved and booking schedule updated' })
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
}