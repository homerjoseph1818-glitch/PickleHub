import fs from 'fs'
import pool from '../config/db.js'
import { HttpError } from '../utils/httpError.js'
import { logActivity } from '../utils/activityLog.js'

const DEFAULT_MAX_HOURS = 4
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const DATE = /^\d{4}-\d{2}-\d{2}$/

const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
const toTime = (m) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const round = (n) => Math.round(n * 100) / 100
const todayStr = () => new Date().toLocaleDateString('en-CA')

const removeFile = (filename) => {
  if (filename) fs.unlink(`uploads/${filename}`, () => {})
}

const genReference = () =>
  `PH-${todayStr().replace(/-/g, '')}-${Math.random()
    .toString(36)
    .slice(2, 7)
    .toUpperCase()
    .padEnd(5, '0')}`

/* ---------- rules galing sa settings ---------- */
const getRules = async (db) => {
  const [rows] = await db.query(
    `SELECT setting_key, setting_value FROM settings
     WHERE setting_key IN ('max_hours_per_booking', 'max_hours_per_day', 'cash_enabled')`
  )
  const m = Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value]))
  return {
    maxPerBooking: Math.max(1, parseInt(m.max_hours_per_booking, 10) || DEFAULT_MAX_HOURS),
    maxPerDay: Math.max(0, parseInt(m.max_hours_per_day, 10) || 0),
    cashEnabled: (m.cash_enabled ?? '1') !== '0',
  }
}

// ilang oras na ang naka-book ng customer sa petsang yan
const getHoursUsed = async (db, userId, date) => {
  const [rows] = await db.query(
    `SELECT COALESCE(SUM(TIME_TO_SEC(TIMEDIFF(end_time, start_time))), 0) / 3600 AS hrs
     FROM bookings
     WHERE user_id = ? AND booking_date = ? AND status IN ('pending', 'approved', 'completed')`,
    [userId, date]
  )
  return Number(rows[0].hrs)
}

/* ---------- mga bakanteng oras ---------- */
const getSlots = async (db, courtId, date) => {
  const dow = new Date(`${date}T00:00:00`).getDay() // 0 = Sunday

  const [sched] = await db.query(
    `SELECT TIME_FORMAT(opening_time, '%H:%i') AS open_t,
            TIME_FORMAT(closing_time, '%H:%i') AS close_t, is_open
     FROM schedules WHERE court_id = ? AND day_of_week = ?`,
    [courtId, dow]
  )
  if (!sched.length || !sched[0].is_open) return { open: false, slots: [] }

  const openM = toMin(sched[0].open_t)
  const closeM = toMin(sched[0].close_t)

  const [blocked] = await db.query(
    `SELECT TIME_FORMAT(start_time, '%H:%i') AS start_t, TIME_FORMAT(end_time, '%H:%i') AS end_t
     FROM blocked_slots WHERE court_id = ? AND block_date = ?`,
    [courtId, date]
  )
  const [booked] = await db.query(
    `SELECT TIME_FORMAT(start_time, '%H:%i') AS start_t, TIME_FORMAT(end_time, '%H:%i') AS end_t
     FROM bookings
     WHERE court_id = ? AND booking_date = ? AND status IN ('pending', 'approved')`,
    [courtId, date]
  )
  const busy = [...blocked, ...booked].map((r) => [toMin(r.start_t), toMin(r.end_t)])

  const now = new Date()
  const isToday = date === todayStr()
  const nowM = now.getHours() * 60 + now.getMinutes()

  const slots = []
  for (let m = openM; m + 60 <= closeM; m += 60) {
    const overlaps = busy.some(([s, e]) => s < m + 60 && e > m)
    const passed = isToday && m <= nowM
    slots.push({ start: toTime(m), end: toTime(m + 60), available: !overlaps && !passed })
  }
  return { open: true, slots }
}

/* ---------- rentals na bakante sa oras na yan ---------- */
const getRentalOptions = async (db, date, start, end) => {
  const [items] = await db.query(
    'SELECT id, name, price, pricing_type, stock FROM rental_items WHERE is_active = 1 ORDER BY id'
  )
  if (!items.length) return []

  const used = new Map()
  if (date && start && end) {
    const [rows] = await db.query(
      `SELECT br.rental_item_id, SUM(br.quantity) AS used
       FROM booking_rentals br
       JOIN bookings b ON b.id = br.booking_id
       WHERE b.booking_date = ? AND b.status IN ('pending', 'approved')
         AND b.start_time < ? AND b.end_time > ?
       GROUP BY br.rental_item_id`,
      [date, end, start]
    )
    rows.forEach((r) => used.set(r.rental_item_id, Number(r.used)))
  }

  return items.map((i) => ({
    ...i,
    available: Math.max(0, i.stock - (used.get(i.id) || 0)),
  }))
}

/* ---------- input ---------- */
const parseInput = (body) => {
  const courtId = Number(body.court_id)
  const { booking_date: date, start_time: start, end_time: end } = body

  if (!Number.isInteger(courtId) || courtId < 1) throw new HttpError(400, 'Court is required')
  if (!DATE.test(date || '')) throw new HttpError(400, 'A valid date is required')
  if (date < todayStr()) throw new HttpError(400, 'You cannot book a past date')
  if (!TIME.test(start || '') || !TIME.test(end || '') || start >= end) {
    throw new HttpError(400, 'Choose a valid time')
  }

  let raw = body.rentals || []
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw)
    } catch {
      throw new HttpError(400, 'Invalid rentals')
    }
  }
  if (!Array.isArray(raw)) throw new HttpError(400, 'Invalid rentals')

  const merged = new Map()
  for (const r of raw) {
    const id = Number(r.item_id)
    const qty = Number(r.quantity)
    if (!Number.isInteger(id) || !Number.isInteger(qty) || qty < 0) {
      throw new HttpError(400, 'Invalid rental quantity')
    }
    if (qty > 0) merged.set(id, (merged.get(id) || 0) + qty)
  }
  const rentals = [...merged].map(([item_id, quantity]) => ({ item_id, quantity }))

  const promoCode = body.promo_code ? String(body.promo_code).trim().toUpperCase() : ''
  return { courtId, date, start, end, rentals, promoCode }
}

/* ---------- tama ba ang oras na pinili? ---------- */
const assertRange = async (db, courtId, { date, start, end }, maxHours) => {
  const { open, slots } = await getSlots(db, courtId, date)
  if (!open) throw new HttpError(409, 'The court is closed on this date')

  const startM = toMin(start)
  const endM = toMin(end)
  const hours = (endM - startM) / 60
  if (!Number.isInteger(hours) || hours < 1 || hours > maxHours) {
    throw new HttpError(400, `Booking must be 1 to ${maxHours} whole hours`)
  }

  for (let m = startM; m < endM; m += 60) {
    const slot = slots.find((s) => toMin(s.start) === m)
    if (!slot || !slot.available) {
      throw new HttpError(409, 'That time is no longer available. Please pick another slot.')
    }
  }
  return hours
}

/* ---------- presyo ---------- */
const buildQuote = async (db, court, input, hours) => {
  const courtAmount = round(Number(court.hourly_rate) * hours)

  const options = await getRentalOptions(db, input.date, input.start, input.end)
  const lines = input.rentals.map(({ item_id, quantity }) => {
    const item = options.find((o) => o.id === item_id)
    if (!item) throw new HttpError(400, 'A rental item is no longer available')
    if (quantity > item.available) {
      throw new HttpError(409, `Only ${item.available} ${item.name}(s) available for this time`)
    }
    const unit = Number(item.price)
    const amount = round(unit * quantity * (item.pricing_type === 'per_hour' ? hours : 1))
    return {
      item_id: item.id,
      name: item.name,
      quantity,
      unit_price: unit,
      pricing_type: item.pricing_type,
      amount,
    }
  })

  const subtotal = round(courtAmount + lines.reduce((sum, l) => sum + l.amount, 0))

  let promo = null
  let discount = 0
  if (input.promoCode) {
    const [rows] = await db.query(
      `SELECT id, name, code, discount_type, discount_value FROM promos
       WHERE code = ? AND is_active = 1 AND start_date <= CURDATE() AND end_date >= CURDATE()`,
      [input.promoCode]
    )
    if (!rows.length) throw new HttpError(400, 'Invalid or expired promo code')
    const p = rows[0]
    const value = Number(p.discount_value)
    discount = p.discount_type === 'percentage' ? round((subtotal * value) / 100) : value
    discount = round(Math.min(discount, subtotal))
    promo = { id: p.id, code: p.code, name: p.name }
  }

  return {
    hours,
    court_amount: courtAmount,
    rentals: lines,
    subtotal,
    discount,
    total: round(subtotal - discount),
    promo,
  }
}

const prepare = async (db, input, userId, lock = false) => {
  const [courts] = await db.query(
    `SELECT * FROM courts WHERE id = ?${lock ? ' FOR UPDATE' : ''}`,
    [input.courtId]
  )
  const court = courts[0]
  if (!court) throw new HttpError(404, 'Court not found')
  if (court.status !== 'available') {
    throw new HttpError(409, 'This court is not available for booking')
  }

  if (lock && input.rentals.length) {
    await db.query('SELECT id FROM rental_items WHERE id IN (?) FOR UPDATE', [
      input.rentals.map((r) => r.item_id),
    ])
  }

  const rules = await getRules(db)
  const hours = await assertRange(db, court.id, input, rules.maxPerBooking)

  if (rules.maxPerDay > 0) {
    const used = await getHoursUsed(db, userId, input.date)
    if (used + hours > rules.maxPerDay) {
      throw new HttpError(
        409,
        `You can book up to ${rules.maxPerDay} hours per day. You already have ${used} hour(s) on this date.`
      )
    }
  }

  const quote = await buildQuote(db, court, input, hours)
  return { court, quote }
}

/* ================= CONTROLLERS ================= */

export const getAvailability = async (req, res) => {
  const courtId = Number(req.query.court_id)
  const date = req.query.date
  if (!Number.isInteger(courtId) || !DATE.test(date || '')) {
    throw new HttpError(400, 'Court and date are required')
  }
  if (date < todayStr()) throw new HttpError(400, 'You cannot book a past date')

  const [courts] = await pool.query('SELECT id, status FROM courts WHERE id = ?', [courtId])
  if (!courts.length) throw new HttpError(404, 'Court not found')

  const rules = await getRules(pool)
  let maxHours = rules.maxPerBooking

  if (courts[0].status !== 'available') {
    return res.json({
      open: false,
      reason: 'This court is not available for booking',
      slots: [],
      max_hours: maxHours,
    })
  }

  if (rules.maxPerDay > 0) {
    const used = await getHoursUsed(pool, req.user.id, date)
    const remaining = rules.maxPerDay - used
    if (remaining <= 0) {
      return res.json({
        open: false,
        reason: `You have reached the daily limit of ${rules.maxPerDay} hours for this date.`,
        slots: [],
        max_hours: 0,
      })
    }
    maxHours = Math.min(maxHours, remaining)
  }

  const result = await getSlots(pool, courtId, date)
  res.json({
    ...result,
    reason: result.open ? '' : 'The court is closed on this date',
    max_hours: maxHours,
  })
}

export const getRentals = async (req, res) => {
  const { date, start, end } = req.query
  const ok = DATE.test(date || '') && TIME.test(start || '') && TIME.test(end || '')
  res.json(await getRentalOptions(pool, ok ? date : null, ok ? start : null, ok ? end : null))
}

export const quoteBooking = async (req, res) => {
  const input = parseInput(req.body)
  const { quote } = await prepare(pool, input, req.user.id)
  res.json(quote)
}

export const createBooking = async (req, res) => {
  const conn = await pool.getConnection()
  try {
    const input = parseInput(req.body)
    const method = req.body.payment_method

    if (!['gcash', 'cash'].includes(method)) {
      throw new HttpError(400, 'Choose a payment method')
    }
    if (method === 'cash' && !(await getRules(pool)).cashEnabled) {
      throw new HttpError(400, 'Cash payments are not accepted. Please pay through GCash.')
    }
    if (method === 'gcash' && !req.file) {
      throw new HttpError(400, 'Please upload your GCash payment screenshot')
    }

    await conn.beginTransaction()
    const { court, quote } = await prepare(conn, input, req.user.id, true)

    const receipt = method === 'gcash' ? req.file.filename : null
    const paymentStatus = method === 'gcash' ? 'pending' : 'unpaid'

    let bookingId
    let reference
    for (let attempt = 0; attempt < 5; attempt++) {
      reference = genReference()
      try {
        const [result] = await conn.query(
          `INSERT INTO bookings
             (reference_no, user_id, court_id, promo_id, booking_date, start_time, end_time,
              total_amount, discount_amount, payment_method, payment_receipt, payment_status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            reference, req.user.id, input.courtId, quote.promo?.id ?? null,
            input.date, input.start, input.end,
            quote.total, quote.discount, method, receipt, paymentStatus,
          ]
        )
        bookingId = result.insertId
        break
      } catch (err) {
        if (err.code !== 'ER_DUP_ENTRY' || attempt === 4) throw err
      }
    }

    if (quote.rentals.length) {
      await conn.query(
        `INSERT INTO booking_rentals
           (booking_id, rental_item_id, item_name, quantity, unit_price, pricing_type, amount)
         VALUES ?`,
        [
          quote.rentals.map((l) => [
            bookingId, l.item_id, l.name, l.quantity, l.unit_price, l.pricing_type, l.amount,
          ]),
        ]
      )
    }

    await conn.commit()

    await logActivity({
      userId: req.user.id,
      action: 'Booking created',
      description: `Booked ${court.name} on ${input.date}, ${input.start}-${input.end} (${reference})`,
      next: { reference_no: reference, total: quote.total, payment_method: method },
    })

    if (method === 'cash') removeFile(req.file?.filename)

    res.status(201).json({
      message: 'Booking submitted',
      reference_no: reference,
      total_amount: quote.total,
    })
  } catch (err) {
    await conn.rollback()
    removeFile(req.file?.filename)
    throw err
  } finally {
    conn.release()
  }
}