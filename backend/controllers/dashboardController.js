import pool from '../config/db.js'

const dayStr = (offset = 0) => {
  const d = new Date()
  d.setDate(d.getDate() - offset)
  return d.toLocaleDateString('en-CA')
}

const LIST_COLUMNS = `b.id, b.reference_no,
  DATE_FORMAT(b.booking_date, '%Y-%m-%d') AS booking_date,
  TIME_FORMAT(b.start_time, '%H:%i') AS start_time,
  TIME_FORMAT(b.end_time, '%H:%i') AS end_time,
  b.total_amount, b.payment_method, b.payment_status, b.status, b.created_at,
  u.full_name AS customer_name, c.name AS court_name`

const FROM = `FROM bookings b
  JOIN users u ON u.id = b.user_id
  JOIN courts c ON c.id = b.court_id`

export const getDashboard = async (req, res) => {
  const days = Number(req.query.days) === 30 ? 30 : 7
  const from = dayStr(days - 1)
  const to = dayStr(0)

  const [[today]] = await pool.query(
    `SELECT COUNT(*) AS n FROM bookings
     WHERE booking_date = CURDATE() AND status IN ('pending', 'approved', 'completed')`
  )
  const [[pending]] = await pool.query(
    `SELECT COUNT(*) AS n FROM bookings WHERE status = 'pending'`
  )
  const [[revenue]] = await pool.query(
    `SELECT
       COALESCE(SUM(CASE
         WHEN YEAR(booking_date) = YEAR(CURDATE()) AND MONTH(booking_date) = MONTH(CURDATE())
         THEN total_amount END), 0) AS this_month,
       COALESCE(SUM(CASE
         WHEN booking_date >= DATE_FORMAT(CURDATE() - INTERVAL 1 MONTH, '%Y-%m-01')
          AND booking_date < DATE_FORMAT(CURDATE(), '%Y-%m-01')
         THEN total_amount END), 0) AS last_month
     FROM bookings
     WHERE payment_status = 'verified' AND status IN ('approved', 'completed')`
  )
  const [[customers]] = await pool.query(
    `SELECT COUNT(*) AS n FROM users WHERE role = 'customer' AND status = 'active'`
  )
  const [courtRows] = await pool.query('SELECT status, COUNT(*) AS n FROM courts GROUP BY status')

  const [trendRows] = await pool.query(
    `SELECT DATE_FORMAT(booking_date, '%Y-%m-%d') AS d,
            COUNT(*) AS bookings,
            COALESCE(SUM(CASE
              WHEN payment_status = 'verified' AND status IN ('approved', 'completed')
              THEN total_amount ELSE 0 END), 0) AS revenue
     FROM bookings
     WHERE booking_date BETWEEN ? AND ? AND status IN ('pending', 'approved', 'completed')
     GROUP BY booking_date`,
    [from, to]
  )

  // isama ang mga araw na walang booking
  const byDay = new Map(trendRows.map((r) => [r.d, r]))
  const trend = []
  for (let i = days - 1; i >= 0; i--) {
    const d = dayStr(i)
    const r = byDay.get(d)
    trend.push({
      date: d,
      bookings: r ? Number(r.bookings) : 0,
      revenue: r ? Number(r.revenue) : 0,
    })
  }

  const [todayList] = await pool.query(
    `SELECT ${LIST_COLUMNS} ${FROM}
     WHERE b.booking_date = CURDATE() AND b.status IN ('pending', 'approved', 'completed')
     ORDER BY b.start_time, b.id`
  )
  const [pendingList] = await pool.query(
    `SELECT ${LIST_COLUMNS} ${FROM}
     WHERE b.status = 'pending'
     ORDER BY b.created_at ASC, b.id ASC
     LIMIT 5`
  )
  const [recentList] = await pool.query(
    `SELECT ${LIST_COLUMNS} ${FROM}
     ORDER BY b.created_at DESC, b.id DESC
     LIMIT 6`
  )

  let pendingAdmins = null
  if (req.user.isDefaultAdmin) {
    const [[a]] = await pool.query(
      `SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND status = 'pending'`
    )
    pendingAdmins = a.n
  }

  const courts = { available: 0, unavailable: 0, maintenance: 0 }
  courtRows.forEach((r) => {
    courts[r.status] = r.n
  })

  res.json({
    cards: {
      today_bookings: today.n,
      pending_approvals: pending.n,
      revenue_month: Number(revenue.this_month),
      revenue_last_month: Number(revenue.last_month),
      customers: customers.n,
      pending_admins: pendingAdmins,
    },
    courts,
    days,
    trend,
    today: todayList,
    pending: pendingList,
    recent: recentList,
  })
}