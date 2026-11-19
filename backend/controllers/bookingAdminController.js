import pool from '../config/db.js'
import { HttpError } from '../utils/httpError.js'
import { logActivity } from '../utils/activityLog.js'
import { sendBookingEmail } from '../utils/mailer.js'

const todayStr = () => new Date().toLocaleDateString('en-CA')

const logAction = (adminId, action, description, extra = {}) =>
  logActivity({ userId: adminId, action, description, ...extra })

export const listAllBookings = async (req, res) => {
  const [rows] = await pool.query(
    `SELECT b.id, b.reference_no, b.court_id,
            DATE_FORMAT(b.booking_date, '%Y-%m-%d') AS booking_date,
            TIME_FORMAT(b.start_time, '%H:%i') AS start_time,
            TIME_FORMAT(b.end_time, '%H:%i') AS end_time,
            b.total_amount, b.payment_method, b.payment_status, b.status, b.created_at,
            u.full_name AS customer_name, u.email AS customer_email,
            c.name AS court_name,
            (SELECT COALESCE(SUM(quantity), 0) FROM booking_rentals WHERE booking_id = b.id) AS rental_qty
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
    `SELECT b.id, b.reference_no,
            DATE_FORMAT(b.booking_date, '%Y-%m-%d') AS booking_date,
            TIME_FORMAT(b.start_time, '%H:%i') AS start_time,
            TIME_FORMAT(b.end_time, '%H:%i') AS end_time,
            b.total_amount, b.discount_amount, b.payment_method, b.payment_receipt,
            b.payment_status, b.status, b.admin_note, b.created_at,
            u.full_name AS customer_name, u.email AS customer_email,
            u.contact_number AS customer_contact,
            c.name AS court_name, c.hourly_rate,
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

  const b = rows[0]
  const rentalsTotal = rentals.reduce((sum, r) => sum + Number(r.amount), 0)
  const subtotal = Number(b.total_amount) + Number(b.discount_amount)

  res.json({
    ...b,
    rentals,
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

  // bayad sa cash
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

  const [result] = await pool.query(
    `UPDATE bookings
     SET status = ?, payment_status = ?, admin_note = COALESCE(?, admin_note)
     WHERE id = ? AND status = ?`,
    [rule.to, paymentStatus, note || null, b.id, rule.from]
  )
  if (!result.affectedRows) throw new HttpError(409, 'This booking was already updated')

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

  // Mag-send ng email sa customer kapag na-approve o na-reject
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