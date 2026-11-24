import pool from '../config/db.js'
import { HttpError } from '../utils/httpError.js'

const DATE = /^\d{4}-\d{2}-\d{2}$/
const ymd = (d) => d.toLocaleDateString('en-CA')

const cond = (a) => ({
  valid: `${a}.status IN ('pending', 'approved', 'completed')`,
  done: `${a}.status IN ('approved', 'completed')`,
  paid: `(${a}.payment_status = 'verified' AND ${a}.status IN ('approved', 'completed'))`,
  unpaid: `(${a}.payment_status = 'unpaid' AND ${a}.status IN ('approved', 'completed'))`,
})
const B = cond('b')
const HOURS = 'TIME_TO_SEC(TIMEDIFF(b.end_time, b.start_time)) / 3600'

const formatPaymentLabel = (code, dbLabel) => {
  if (dbLabel && String(dbLabel).trim()) return String(dbLabel).trim()
  const clean = String(code || '').trim().toLowerCase()
  if (clean === 'gcash') return 'GCash'
  if (!clean) return 'Unknown'
  return clean.charAt(0).toUpperCase() + clean.slice(1)
}

const parseRange = (req) => {
  const now = new Date()
  let { from, to } = req.query

  // default: ngayong buwan
  if (!from || !to) {
    from = ymd(new Date(now.getFullYear(), now.getMonth(), 1))
    to = ymd(new Date(now.getFullYear(), now.getMonth() + 1, 0))
  }
  if (!DATE.test(from) || !DATE.test(to)) throw new HttpError(400, 'Invalid date range')
  if (to < from) throw new HttpError(400, 'The end date cannot be before the start date')

  const days =
    Math.round((new Date(`${to}T00:00:00`) - new Date(`${from}T00:00:00`)) / 86400000) + 1
  if (days > 366) throw new HttpError(400, 'Please choose a range of up to 366 days')

  return { from, to, days }
}

export const getReport = async (req, res) => {
  const { from, to, days } = parseRange(req)
  const range = [from, to]
  const byMonth = days > 62
  const fmt = byMonth ? '%Y-%m' : '%Y-%m-%d'

  /* ---- summary ---- */
  const [[s]] = await pool.query(
    `SELECT
       COUNT(*) AS total_all,
       COUNT(CASE WHEN ${B.valid} THEN 1 END) AS bookings,
       COUNT(DISTINCT CASE WHEN ${B.valid} THEN b.user_id END) AS customers,
       COALESCE(SUM(CASE WHEN ${B.done} THEN ${HOURS} END), 0) AS hours,
       COALESCE(SUM(CASE WHEN ${B.paid} THEN b.total_amount END), 0) AS revenue,
       COUNT(CASE WHEN ${B.paid} THEN 1 END) AS paid_count,
       COALESCE(SUM(CASE WHEN ${B.paid} THEN b.discount_amount END), 0) AS discounts,
       COALESCE(SUM(CASE WHEN ${B.unpaid} THEN b.total_amount END), 0) AS uncollected,
       COUNT(CASE WHEN b.status IN ('rejected', 'cancelled') THEN 1 END) AS lost
     FROM bookings b
     WHERE b.booking_date BETWEEN ? AND ?`,
    range
  )

  const revenue = Number(s.revenue)
  const discounts = Number(s.discounts)
  const summary = {
    bookings: s.bookings,
    customers: s.customers,
    hours: Math.round(Number(s.hours) * 10) / 10,
    revenue,
    paid_count: s.paid_count,
    avg_booking: s.paid_count ? Math.round((revenue / s.paid_count) * 100) / 100 : 0,
    discounts,
    gross: Math.round((revenue + discounts) * 100) / 100,
    uncollected: Number(s.uncollected),
    cancel_rate: s.total_all ? Math.round((s.lost / s.total_all) * 1000) / 10 : 0,
    total_all: s.total_all,
  }

  /* ---- status ---- */
  const [statusRows] = await pool.query(
    `SELECT b.status, COUNT(*) AS n FROM bookings b
     WHERE b.booking_date BETWEEN ? AND ? GROUP BY b.status`,
    range
  )
  const statuses = { pending: 0, approved: 0, completed: 0, rejected: 0, cancelled: 0 }
  statusRows.forEach((r) => {
    statuses[r.status] = r.n
  })

  /* ---- trend ---- */
  const [trendRows] = await pool.query(
    `SELECT DATE_FORMAT(b.booking_date, ?) AS k,
            COUNT(CASE WHEN ${B.valid} THEN 1 END) AS bookings,
            COALESCE(SUM(CASE WHEN ${B.paid} THEN b.total_amount END), 0) AS revenue
     FROM bookings b
     WHERE b.booking_date BETWEEN ? AND ?
     GROUP BY k`,
    [fmt, from, to]
  )
  const byKey = new Map(trendRows.map((r) => [r.k, r]))
  const trend = []
  const pushKey = (k) => {
    const r = byKey.get(k)
    trend.push({ key: k, bookings: r ? Number(r.bookings) : 0, revenue: r ? Number(r.revenue) : 0 })
  }
  if (!byMonth) {
    for (let d = new Date(`${from}T00:00:00`); ymd(d) <= to; d.setDate(d.getDate() + 1)) {
      pushKey(ymd(d))
    }
  } else {
    const start = new Date(`${from}T00:00:00`)
    let y = start.getFullYear()
    let m = start.getMonth()
    const endKey = to.slice(0, 7)
    for (;;) {
      const k = `${y}-${String(m + 1).padStart(2, '0')}`
      if (k > endKey) break
      pushKey(k)
      m++
      if (m > 11) {
        m = 0
        y++
      }
    }
  }

  /* ---- bawat court ---- */
  const [courtRows] = await pool.query(
    `SELECT c.id, c.name,
            COUNT(CASE WHEN ${B.valid} THEN 1 END) AS bookings,
            COALESCE(SUM(CASE WHEN ${B.done} THEN ${HOURS} END), 0) AS hours,
            COALESCE(SUM(CASE WHEN ${B.paid} THEN b.total_amount END), 0) AS revenue
     FROM courts c
     LEFT JOIN bookings b ON b.court_id = c.id AND b.booking_date BETWEEN ? AND ?
     GROUP BY c.id, c.name
     ORDER BY revenue DESC, c.id`,
    range
  )
  const courts = courtRows.map((r) => ({
    id: r.id,
    name: r.name,
    bookings: r.bookings,
    hours: Math.round(Number(r.hours) * 10) / 10,
    revenue: Number(r.revenue),
  }))

  /* ---- payment method ---- */
  const [pmRows] = await pool.query(
    `SELECT LOWER(TRIM(code)) AS code, label
     FROM payment_methods
     ORDER BY sort_order ASC, id ASC`
  )

  const payments = {}
  pmRows.forEach((pm) => {
    const code = String(pm.code || '').trim().toLowerCase()
    if (!code) return
    payments[code] = {
      label: formatPaymentLabel(code, pm.label),
      bookings: 0,
      revenue: 0,
      uncollected: 0,
    }
  })

  if (!payments.gcash) {
    payments.gcash = { label: 'GCash', bookings: 0, revenue: 0, uncollected: 0 }
  }
  if (!payments.cash) {
    payments.cash = { label: 'Cash', bookings: 0, revenue: 0, uncollected: 0 }
  }

  const [payRows] = await pool.query(
    `SELECT LOWER(TRIM(b.payment_method)) AS method,
            COUNT(CASE WHEN ${B.valid} THEN 1 END) AS bookings,
            COALESCE(SUM(CASE WHEN ${B.paid} THEN b.total_amount END), 0) AS revenue,
            COALESCE(SUM(CASE WHEN ${B.unpaid} THEN b.total_amount END), 0) AS uncollected
     FROM bookings b
     WHERE b.booking_date BETWEEN ? AND ?
     GROUP BY LOWER(TRIM(b.payment_method))`,
    range
  )

  payRows.forEach((r) => {
    const code = String(r.method || '').trim().toLowerCase()
    if (!code) return
    if (!payments[code]) {
      payments[code] = {
        label: formatPaymentLabel(code),
        bookings: 0,
        revenue: 0,
        uncollected: 0,
      }
    }
    payments[code].bookings = Number(r.bookings || 0)
    payments[code].revenue = Number(r.revenue || 0)
    payments[code].uncollected = Number(r.uncollected || 0)
  })

  /* ---- rentals ---- */
  const [rentalRows] = await pool.query(
    `SELECT br.item_name AS name, SUM(br.quantity) AS qty, SUM(br.amount) AS revenue
     FROM booking_rentals br
     JOIN bookings b ON b.id = br.booking_id
     WHERE b.booking_date BETWEEN ? AND ? AND ${B.paid}
     GROUP BY br.item_name
     ORDER BY revenue DESC`,
    range
  )
  const rentals = rentalRows.map((r) => ({
    name: r.name,
    qty: Number(r.qty),
    revenue: Number(r.revenue),
  }))

  /* ---- promos ---- */
  const [promoRows] = await pool.query(
    `SELECT p.code, p.name, COUNT(*) AS uses, COALESCE(SUM(b.discount_amount), 0) AS discount
     FROM bookings b
     JOIN promos p ON p.id = b.promo_id
     WHERE b.booking_date BETWEEN ? AND ? AND ${B.paid}
     GROUP BY p.id, p.code, p.name
     ORDER BY uses DESC`,
    range
  )
  const promos = promoRows.map((r) => ({
    code: r.code,
    name: r.name,
    uses: r.uses,
    discount: Number(r.discount),
  }))

  /* ---- busiest times ---- */
  const [hourRows] = await pool.query(
    `SELECT HOUR(b.start_time) AS h, COUNT(*) AS bookings
     FROM bookings b
     WHERE b.booking_date BETWEEN ? AND ? AND ${B.valid}
     GROUP BY h
     ORDER BY bookings DESC, h
     LIMIT 6`,
    range
  )
  const busiest = hourRows.map((r) => ({ hour: r.h, bookings: r.bookings }))

  res.json({
    range: { from, to, days, group: byMonth ? 'month' : 'day' },
    summary,
    statuses,
    trend,
    courts,
    payments,
    rentals,
    promos,
    busiest,
  })
}

/* ================= CSV ================= */

const csvCell = (v) => {
  let s = v == null ? '' : String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}` // iwas CSV injection
  return `"${s.replace(/"/g, '""')}"`
}

export const exportReport = async (req, res) => {
  const { from, to } = parseRange(req)

  const [rows] = await pool.query(
    `SELECT b.reference_no, u.full_name AS customer, u.email, c.name AS court,
            DATE_FORMAT(b.booking_date, '%Y-%m-%d') AS play_date,
            TIME_FORMAT(b.start_time, '%H:%i') AS start_t,
            TIME_FORMAT(b.end_time, '%H:%i') AS end_t,
            ROUND(${HOURS}, 2) AS hours,
            b.status, b.payment_method, b.payment_status,
            b.discount_amount, b.total_amount, p.code AS promo,
            (SELECT GROUP_CONCAT(CONCAT(r.item_name, ' x', r.quantity) SEPARATOR '; ')
             FROM booking_rentals r WHERE r.booking_id = b.id) AS rentals,
            b.created_at
     FROM bookings b
     JOIN users u ON u.id = b.user_id
     JOIN courts c ON c.id = b.court_id
     LEFT JOIN promos p ON p.id = b.promo_id
     WHERE b.booking_date BETWEEN ? AND ?
     ORDER BY b.booking_date, b.start_time, b.id
     LIMIT 20000`,
    [from, to]
  )

  const header = [
    'Reference', 'Customer', 'Email', 'Court', 'Play date', 'Start', 'End', 'Hours',
    'Status', 'Payment method', 'Payment status', 'Discount', 'Total', 'Promo',
    'Rentals', 'Booked on',
  ]
  const lines = [
    header,
    ...rows.map((r) => [
      r.reference_no, r.customer, r.email, r.court, r.play_date, r.start_t, r.end_t, r.hours,
      r.status, r.payment_method, r.payment_status, r.discount_amount, r.total_amount, r.promo,
      r.rentals, new Date(r.created_at).toLocaleString('sv-SE'),
    ]),
  ].map((cols) => cols.map(csvCell).join(','))

  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', `attachment; filename="bookings-report-${from}_to_${to}.csv"`)
  res.send('\uFEFF' + lines.join('\r\n'))
}