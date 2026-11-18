import pool from '../config/db.js'
import { HttpError } from '../utils/httpError.js'
import { logActivity } from '../utils/activityLog.js'

export const listMine = async (req, res) => {
  const [bookings] = await pool.query(
    `SELECT b.id, b.reference_no,
            DATE_FORMAT(b.booking_date, '%Y-%m-%d') AS booking_date,
            TIME_FORMAT(b.start_time, '%H:%i') AS start_time,
            TIME_FORMAT(b.end_time, '%H:%i') AS end_time,
            b.total_amount, b.discount_amount, b.payment_method, b.payment_receipt,
            b.payment_status, b.status, b.admin_note, b.created_at,
            c.name AS court_name, p.code AS promo_code
     FROM bookings b
     JOIN courts c ON c.id = b.court_id
     LEFT JOIN promos p ON p.id = b.promo_id
     WHERE b.user_id = ?
     ORDER BY b.created_at DESC, b.id DESC`,
    [req.user.id]
  )
  if (!bookings.length) return res.json([])

  const [rentals] = await pool.query(
    `SELECT booking_id, item_name, quantity, pricing_type, amount
     FROM booking_rentals WHERE booking_id IN (?) ORDER BY id`,
    [bookings.map((b) => b.id)]
  )

  const byBooking = new Map()
  rentals.forEach((r) => {
    if (!byBooking.has(r.booking_id)) byBooking.set(r.booking_id, [])
    byBooking.get(r.booking_id).push(r)
  })

  res.json(bookings.map((b) => ({ ...b, rentals: byBooking.get(b.id) || [] })))
}

export const cancelMine = async (req, res) => {
  const [found] = await pool.query(
    'SELECT reference_no FROM bookings WHERE id = ? AND user_id = ?',
    [req.params.id, req.user.id]
  )

  const [result] = await pool.query(
    `UPDATE bookings
     SET status = 'cancelled', admin_note = 'Cancelled by customer'
     WHERE id = ? AND user_id = ? AND status = 'pending'`,
    [req.params.id, req.user.id]
  )
  if (!result.affectedRows) {
    throw new HttpError(409, 'Only your pending bookings can be cancelled')
  }

  await logActivity({
    userId: req.user.id,
    action: 'Booking cancelled',
    description: `Customer cancelled booking ${found[0]?.reference_no}`,
    previous: { status: 'pending' },
    next: { status: 'cancelled' },
  })
  res.json({ message: 'Booking cancelled' })
}