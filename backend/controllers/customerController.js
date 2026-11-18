import pool from '../config/db.js'
import { logActivity } from '../utils/activityLog.js'

export const getCustomers = async (req, res) => {
  const [rows] = await pool.query(
    `SELECT u.id, u.full_name, u.email, u.contact_number, u.status, u.created_at,
            COUNT(b.id) AS total_bookings
     FROM users u
     LEFT JOIN bookings b ON b.user_id = u.id
     WHERE u.role = 'customer'
     GROUP BY u.id
     ORDER BY u.created_at DESC`
  )
  res.json(rows)
}

export const getCustomer = async (req, res) => {
  const [users] = await pool.query(
    `SELECT id, full_name, email, contact_number, status, created_at
     FROM users WHERE id = ? AND role = 'customer'`,
    [req.params.id]
  )
  if (!users.length) return res.status(404).json({ message: 'Customer not found' })

  const [bookings] = await pool.query(
    `SELECT b.id, b.reference_no,
            DATE_FORMAT(b.booking_date, '%Y-%m-%d') AS booking_date,
            b.start_time, b.end_time, b.total_amount, b.status, b.payment_status,
            c.name AS court_name
     FROM bookings b
     JOIN courts c ON c.id = b.court_id
     WHERE b.user_id = ?
     ORDER BY b.booking_date DESC, b.start_time DESC`,
    [req.params.id]
  )
  res.json({ ...users[0], bookings })
}

export const setCustomerStatus = async (req, res) => {
  const { status } = req.body
  if (!['active', 'inactive'].includes(status)) {
    return res.status(400).json({ message: 'Invalid status' })
  }

  const [before] = await pool.query(
    `SELECT full_name, status FROM users WHERE id = ? AND role = 'customer'`,
    [req.params.id]
  )
  if (!before.length) return res.status(404).json({ message: 'Customer not found' })

  await pool.query(
    `UPDATE users SET status = ? WHERE id = ? AND role = 'customer'`,
    [status, req.params.id]
  )

  const off = status === 'inactive'
  await logActivity({
    userId: req.user.id,
    action: off ? 'Customer deactivated' : 'Customer reactivated',
    description: `${off ? 'Deactivated' : 'Reactivated'} customer "${before[0].full_name}" (ID ${req.params.id})`,
    previous: { status: before[0].status },
    next: { status },
  })
  res.json({ message: `Customer ${off ? 'deactivated' : 'reactivated'}` })
}