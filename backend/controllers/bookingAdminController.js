import pool from '../config/db.js'
import { HttpError } from '../utils/httpError.js'
import { logActivity } from '../utils/activityLog.js'
import { sendBookingEmail } from '../utils/mailer.js'

const TIME = /^(([01]\d|2[0-3]):[0-5]\d|24:00)$/
const DATE = /^\d{4}-\d{2}-\d{2}$/
const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
const endMin = (t) => {
  const m = toMin(t)
  return m === 23 * 60 + 59 ? 24 * 60 : m
}
const toDbTime = (t) => (t === '24:00' ? '23:59:59' : t)
const todayStr = () => new Date().toLocaleDateString('en-CA')

const logAction = (adminId, action, description, extra = {}) =>
  logActivity({ userId: adminId, action, description, ...extra })

export const listAllBookings = async (req, res) => {
  const [rows] = await pool.query(
    `SELECT b.id, b.reference_no, b.court_id,
            DATE_FORMAT(b.booking_date, '%Y-%m-%d') AS booking_date,
            TIME_FORMAT(b.start_time, '%H:%i') AS start_time,
            TIME_FORMAT(b.end_time, '%H:%i') AS end_time,
            b.total_amount, b.payment_method, b.payment_status, b.status,
            b.reschedule_count, b.cancelled_by, b.cancelled_at, b.created_at,
            u.full_name AS customer_name, u.email AS customer_email,
            c.name AS court_name,
            (SELECT COALESCE(SUM(quantity), 0) FROM booking_rentals WHERE booking_id = b.id) AS rental_qty,
            (SELECT id FROM booking_reschedules WHERE booking_id = b.id AND status = 'pending' ORDER BY id DESC LIMIT 1) AS pending_reschedule_id
     FROM bookings b
     JOIN users u ON u.id = b.user_id
     JOIN courts c ON c.id = b.court_id
     WHERE b.status <> 'locked'
     ORDER BY b.created_at DESC, b.id DESC
     LIMIT 500`
  )
  res.json(rows)
}

export const getBookingDetail = async (req, res) => {
  const [rows] = await pool.query(
    `SELECT b.id, b.reference_no, b.court_id,
            DATE_FORMAT(b.booking_date, '%Y-%m-%d') AS booking_date,
            TIME_FORMAT(b.start_time, '%H:%i') AS start_time,
            TIME_FORMAT(b.end_time, '%H:%i') AS end_time,
            b.total_amount, b.discount_amount, b.payment_method, b.payment_receipt,
            b.payment_status, b.status, b.reschedule_count, b.policy_accepted_at,
            b.approved_at, b.cancelled_at, b.cancelled_by, b.admin_note, b.created_at,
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

  const [rentals] = await pool.query(
    `SELECT item_name, quantity, unit_price, pricing_type, amount
     FROM booking_rentals WHERE booking_id = ? ORDER BY id`,
    [req.params.id]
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
            oc.name AS old_court_name, nc.name AS new_court_name,
            (
              SELECT COUNT(*) FROM bookings b2
              WHERE b2.court_id = r.new_court_id
                AND b2.booking_date = r.new_booking_date
                AND b2.id <> r.booking_id
                AND b2.status IN ('pending', 'approved')
                AND b2.start_time < r.new_end_time
                AND b2.end_time > r.new_start_time
            ) AS conflict_count
     FROM booking_reschedules r
     JOIN courts oc ON oc.id = r.old_court_id
     JOIN courts nc ON nc.id = r.new_court_id
     WHERE r.booking_id = ?
     ORDER BY r.created_at DESC, r.id DESC`,
    [req.params.id]
  )

  const b = rows[0]
  const rentalsTotal = rentals.reduce((sum, r) => sum + Number(r.amount), 0)
  const subtotal = Number(b.total_amount) + Number(b.discount_amount)

  res.json({
    ...b,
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
  if (b.payment_method === 'gcash' && paymentStatus === 'pending') {
    if (action === 'approve') paymentStatus = 'verified'
    if (action === 'reject') paymentStatus = 'rejected'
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
        totalAmount: info.total_amount,
        paymentMethod: info.payment_method,
        adminNote: note,
      })
    }
  }

  res.json({ message: `Booking ${rule.label}` })
}

/* ================= RESCHEDULE REVIEW (WITH ADMIN SCHEDULE OVERRIDE) ================= */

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
      return res.json({ message: 'Reschedule request rejected' })
    }

    // Allow admin to override target court/date/time before approving
    const finalCourtId = req.body.new_court_id ? Number(req.body.new_court_id) : r.new_court_id
    const finalDate = req.body.new_booking_date ? String(req.body.new_booking_date) : r.new_date_str
    const finalStart = req.body.new_start_time ? String(req.body.new_start_time).slice(0, 5) : r.new_start_str
    const finalEnd = req.body.new_end_time ? String(req.body.new_end_time).slice(0, 5) : r.new_end_str

    if (!Number.isInteger(finalCourtId) || finalCourtId < 1) {
      throw new HttpError(400, 'Invalid target court')
    }
    if (!DATE.test(finalDate)) {
      throw new HttpError(400, 'Invalid target date')
    }
    if (!TIME.test(finalStart) || !TIME.test(finalEnd) || toMin(finalStart) >= endMin(finalEnd)) {
      throw new HttpError(400, 'End time must be later than start time')
    }

    const dbFinalEnd = toDbTime(finalEnd)

    const [[targetCourt]] = await conn.query('SELECT id, name, status FROM courts WHERE id = ?', [
      finalCourtId,
    ])
    if (!targetCourt || targetCourt.status !== 'available') {
      throw new HttpError(409, 'Target court is not available')
    }

    const [blocked] = await conn.query(
      `SELECT id FROM blocked_slots
       WHERE court_id = ? AND block_date = ? AND start_time < ? AND end_time > ?`,
      [finalCourtId, finalDate, dbFinalEnd, finalStart]
    )
    if (blocked.length) {
      throw new HttpError(409, 'Target time slot is blocked. Cannot approve.')
    }

    const [conflicts] = await conn.query(
      `SELECT id, reference_no FROM bookings
       WHERE court_id = ? AND booking_date = ? AND id <> ?
         AND status IN ('pending', 'approved')
         AND start_time < ? AND end_time > ?
       FOR UPDATE`,
      [finalCourtId, finalDate, b.id, dbFinalEnd, finalStart]
    )
    if (conflicts.length) {
      throw new HttpError(
        409,
        `Slot conflict detected (${conflicts[0].reference_no}). Choose another slot or reject this request.`
      )
    }

    const wasEditedByAdmin =
      finalCourtId !== r.new_court_id ||
      finalDate !== r.new_date_str ||
      finalStart !== r.new_start_str ||
      finalEnd !== r.new_end_str

    const finalNote = wasEditedByAdmin
      ? `${note ? `${note} · ` : ''}Adjusted by admin`
      : note || null

    // Release old slot & secure new slot in one atomic update
    await conn.query(
      `UPDATE bookings
       SET court_id = ?, booking_date = ?, start_time = ?, end_time = ?,
           reschedule_count = reschedule_count + 1
       WHERE id = ?`,
      [finalCourtId, finalDate, finalStart, dbFinalEnd, b.id]
    )

    await conn.query(
      `UPDATE booking_reschedules
       SET new_court_id = ?, new_booking_date = ?, new_start_time = ?, new_end_time = ?,
           status = 'approved', admin_note = ?, reviewed_by = ?, reviewed_at = NOW()
       WHERE id = ?`,
      [finalCourtId, finalDate, finalStart, dbFinalEnd, finalNote, req.user.id, r.id]
    )

    await conn.commit()

    await logAction(
      req.user.id,
      'Reschedule approved',
      `Approved reschedule for ${b.reference_no} -> ${targetCourt.name} on ${finalDate} (${finalStart}-${finalEnd})${wasEditedByAdmin ? ' [Edited by admin]' : ''}`,
      {
        previous: {
          court_id: b.court_id,
          date: b.old_date_str,
          time: `${b.old_start_str}-${b.old_end_str}`,
        },
        next: {
          court_id: finalCourtId,
          date: finalDate,
          time: `${finalStart}-${finalEnd}`,
        },
      }
    )

    res.json({ message: 'Reschedule approved and booking schedule updated' })
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
}