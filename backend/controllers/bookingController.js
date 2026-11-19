import fs from 'fs'
import pool from '../config/db.js'
import { HttpError } from '../utils/httpError.js'
import { logActivity } from '../utils/activityLog.js'
import { sendBookingEmail } from '../utils/mailer.js'

const DEFAULT_MAX_HOURS = 4
const LOCK_MINUTES = 10
const TIME = /^(([01]\d|2[0-3]):[0-5]\d|24:00)$/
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

const fmt12 = (t) => {
  const h = Number(t.slice(0, 2)) % 24
  return `${h % 12 || 12}:${t.slice(3, 5)} ${h >= 12 ? 'PM' : 'AM'}`
}

const removeFile = (filename) => {
  if (filename) fs.unlink(`uploads/${filename}`, () => {})
}

const genReference = () =>
  `PH-${todayStr().replace(/-/g, '')}-${Math.random()
    .toString(36)
    .slice(2, 7)
    .toUpperCase()
    .padEnd(5, '0')}`

/* ---------- peak hour pricing helper ---------- */
const getHourRateInfo = (court, dow, startMin) => {
  const regularRate = Number(court.hourly_rate)
  const peakRate =
    court.peak_hourly_rate !== null && court.peak_hourly_rate !== undefined
      ? Number(court.peak_hourly_rate)
      : null

  if (peakRate === null || !court.peak_start_time || !court.peak_end_time) {
    return { rate: regularRate, is_peak: false }
  }

  const days = String(court.peak_days || '0,1,2,3,4,5,6')
    .split(',')
    .map((x) => Number(x.trim()))
  if (!days.includes(dow)) {
    return { rate: regularRate, is_peak: false }
  }

  const pStart = toMin(String(court.peak_start_time).slice(0, 5))
  const pEnd = endMin(String(court.peak_end_time).slice(0, 5))
  const isPeak = startMin >= pStart && startMin + 60 <= pEnd

  return {
    rate: isPeak ? peakRate : regularRate,
    is_peak: isPeak,
  }
}

const calcCourtCostForRanges = (court, date, ranges) => {
  const dow = new Date(`${date}T00:00:00`).getDay()
  let regularHours = 0
  let peakHours = 0
  let regularAmount = 0
  let peakAmount = 0

  for (const r of ranges) {
    const startM = toMin(r.start)
    const endM = endMin(r.end)
    for (let m = startM; m < endM; m += 60) {
      const info = getHourRateInfo(court, dow, m)
      if (info.is_peak) {
        peakHours += 1
        peakAmount = round(peakAmount + info.rate)
      } else {
        regularHours += 1
        regularAmount = round(regularAmount + info.rate)
      }
    }
  }

  return {
    regular_hours: regularHours,
    peak_hours: peakHours,
    regular_amount: regularAmount,
    peak_amount: peakAmount,
    court_amount: round(regularAmount + peakAmount),
  }
}

/* ---------- cleanup ng mga expired 10-min locks ---------- */
const purgeExpiredLocks = async (db) => {
  await db.query(`DELETE FROM bookings WHERE status = 'locked' AND locked_until <= NOW()`)
}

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

// ilang oras na ang naka-book ng customer sa petsang yan (hindi kasama ang sarili niyang locks)
const getHoursUsed = async (db, userId, date, excludeLockIds = []) => {
  const params = [userId, date]
  let excludeSql = ''
  if (excludeLockIds.length) {
    excludeSql = ` AND id NOT IN (${excludeLockIds.map(() => '?').join(',')})`
    params.push(...excludeLockIds)
  }
  const [rows] = await db.query(
    `SELECT COALESCE(SUM(
       CASE
         WHEN TIME_FORMAT(end_time, '%H:%i') = '23:59'
           THEN (1440 - (HOUR(start_time) * 60 + MINUTE(start_time))) / 60
         ELSE TIME_TO_SEC(TIMEDIFF(end_time, start_time)) / 3600
       END
     ), 0) AS hrs
     FROM bookings
     WHERE user_id = ? AND booking_date = ?
       AND (status IN ('pending', 'approved', 'completed') OR (status = 'locked' AND locked_until > NOW()))
       ${excludeSql}`,
    params
  )
  return Number(rows[0].hrs)
}

/* ---------- mga bakanteng oras ---------- */
const getSlots = async (db, court, date, excludeLockIds = []) => {
  const courtId = court.id
  const dow = new Date(`${date}T00:00:00`).getDay() // 0 = Sunday

  const [sched] = await db.query(
    `SELECT TIME_FORMAT(opening_time, '%H:%i') AS open_t,
            TIME_FORMAT(closing_time, '%H:%i') AS close_t, is_open
     FROM schedules WHERE court_id = ? AND day_of_week = ?`,
    [courtId, dow]
  )
  if (!sched.length || !sched[0].is_open) return { open: false, slots: [] }

  const openM = toMin(sched[0].open_t)
  const closeM = endMin(sched[0].close_t)

  const [blocked] = await db.query(
    `SELECT TIME_FORMAT(start_time, '%H:%i') AS start_t, TIME_FORMAT(end_time, '%H:%i') AS end_t
     FROM blocked_slots WHERE court_id = ? AND block_date = ?`,
    [courtId, date]
  )

  const bookParams = [courtId, date]
  let excludeSql = ''
  if (excludeLockIds.length) {
    excludeSql = ` AND id NOT IN (${excludeLockIds.map(() => '?').join(',')})`
    bookParams.push(...excludeLockIds)
  }

  const [booked] = await db.query(
    `SELECT TIME_FORMAT(start_time, '%H:%i') AS start_t, TIME_FORMAT(end_time, '%H:%i') AS end_t, status
     FROM bookings
     WHERE court_id = ? AND booking_date = ?
       AND (status IN ('pending', 'approved') OR (status = 'locked' AND locked_until > NOW()))
       ${excludeSql}`,
    bookParams
  )

  const busy = [
    ...blocked.map((r) => ({ s: toMin(r.start_t), e: endMin(r.end_t), reason: 'blocked' })),
    ...booked.map((r) => ({ s: toMin(r.start_t), e: endMin(r.end_t), reason: r.status })),
  ]

  const now = new Date()
  const isToday = date === todayStr()
  const nowM = now.getHours() * 60 + now.getMinutes()

  const slots = []
  for (let m = openM; m + 60 <= closeM; m += 60) {
    const hit = busy.find(({ s, e }) => s < m + 60 && e > m)
    const passed = isToday && m <= nowM
    const rateInfo = getHourRateInfo(court, dow, m)
    slots.push({
      start: toTime(m),
      end: toTime(m + 60),
      available: !hit && !passed,
      locked: hit?.reason === 'locked',
      rate: rateInfo.rate,
      is_peak: rateInfo.is_peak,
    })
  }
  return { open: true, slots }
}

/* ---------- rentals na bakante sa mga napiling ranges ---------- */
const getRentalOptionsForRanges = async (db, date, ranges = []) => {
  const [items] = await db.query(
    'SELECT id, name, price, pricing_type, stock FROM rental_items WHERE is_active = 1 ORDER BY id'
  )
  if (!items.length) return []

  const used = new Map()
  if (date && ranges.length > 0) {
    for (const rng of ranges) {
      const [rows] = await db.query(
        `SELECT br.rental_item_id, SUM(br.quantity) AS used
         FROM booking_rentals br
         JOIN bookings b ON b.id = br.booking_id
         WHERE b.booking_date = ? AND b.status IN ('pending', 'approved')
           AND b.start_time < ? AND b.end_time > ?
         GROUP BY br.rental_item_id`,
        [date, toDbTime(rng.end), rng.start]
      )
      rows.forEach((r) => {
        const cur = used.get(r.rental_item_id) || 0
        used.set(r.rental_item_id, Math.max(cur, Number(r.used)))
      })
    }
  }

  return items.map((i) => ({
    ...i,
    available: Math.max(0, i.stock - (used.get(i.id) || 0)),
  }))
}

/* ---------- parse lock_ids ---------- */
const parseLockIds = (rawLockIds, rawLockId) => {
  let list = []
  if (rawLockIds) {
    if (typeof rawLockIds === 'string') {
      try {
        list = JSON.parse(rawLockIds)
      } catch {
        list = rawLockIds.split(',').map((x) => Number(x.trim()))
      }
    } else if (Array.isArray(rawLockIds)) {
      list = rawLockIds.map(Number)
    }
  } else if (rawLockId) {
    list = [Number(rawLockId)]
  }
  return list.filter((n) => Number.isInteger(n) && n > 0)
}

/* ---------- normalize selected ranges ---------- */
const parseRanges = (body) => {
  let rawRanges = body.ranges
  if (typeof rawRanges === 'string') {
    try {
      rawRanges = JSON.parse(rawRanges)
    } catch {
      throw new HttpError(400, 'Invalid time ranges')
    }
  }

  let ranges = []
  if (Array.isArray(rawRanges) && rawRanges.length > 0) {
    ranges = rawRanges.map((r) => ({
      start: String(r.start || r.start_time || ''),
      end: String(r.end || r.end_time || ''),
    }))
  } else if (body.start_time && body.end_time) {
    ranges = [{ start: String(body.start_time), end: String(body.end_time) }]
  }

  if (!ranges.length) throw new HttpError(400, 'Choose at least one valid time slot')

  for (const r of ranges) {
    if (!TIME.test(r.start) || !TIME.test(r.end) || toMin(r.start) >= endMin(r.end)) {
      throw new HttpError(400, 'Choose a valid time')
    }
  }

  const sorted = [...ranges].sort((a, b) => toMin(a.start) - toMin(b.start))
  const merged = [sorted[0]]
  for (let i = 1; i < sorted.length; i++) {
    const prev = merged[merged.length - 1]
    const cur = sorted[i]
    if (toMin(cur.start) < endMin(prev.end)) {
      throw new HttpError(400, 'Selected time slots cannot overlap')
    }
    if (toMin(cur.start) === endMin(prev.end)) {
      prev.end = cur.end
    } else {
      merged.push({ ...cur })
    }
  }
  return merged
}

/* ---------- input ---------- */
const parseInput = (body) => {
  const courtId = Number(body.court_id)
  const date = body.booking_date

  if (!Number.isInteger(courtId) || courtId < 1) throw new HttpError(400, 'Court is required')
  if (!DATE.test(date || '')) throw new HttpError(400, 'A valid date is required')
  if (date < todayStr()) throw new HttpError(400, 'You cannot book a past date')

  const ranges = parseRanges(body)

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
  const lockIds = parseLockIds(body.lock_ids, body.lock_id)
  return { courtId, date, ranges, rentals, promoCode, lockIds }
}

/* ---------- tama ba ang lahat ng oras na pinili? ---------- */
const assertRanges = async (db, court, { date, ranges }, maxHours, excludeLockIds = []) => {
  const { open, slots } = await getSlots(db, court, date, excludeLockIds)
  if (!open) throw new HttpError(409, 'The court is closed on this date')

  let totalHours = 0
  for (const r of ranges) {
    const startM = toMin(r.start)
    const endM = endMin(r.end)
    const h = (endM - startM) / 60
    if (!Number.isInteger(h) || h < 1) {
      throw new HttpError(400, 'Booking slots must be in whole hours')
    }
    totalHours += h

    for (let m = startM; m < endM; m += 60) {
      const slot = slots.find((s) => toMin(s.start) === m)
      if (!slot || !slot.available) {
        throw new HttpError(
          409,
          slot?.locked
            ? 'One of your selected slots is temporarily held by another customer.'
            : 'One of your selected slots is no longer available. Please pick another slot.'
        )
      }
    }
  }

  if (totalHours < 1 || totalHours > maxHours) {
    throw new HttpError(400, `Booking must be 1 to ${maxHours} whole hours total`)
  }
  return totalHours
}

/* ---------- presyo ---------- */
const buildQuote = async (db, court, input, totalHours) => {
  const breakdown = calcCourtCostForRanges(court, input.date, input.ranges)
  const courtAmount = breakdown.court_amount

  const options = await getRentalOptionsForRanges(db, input.date, input.ranges)
  const lines = input.rentals.map(({ item_id, quantity }) => {
    const item = options.find((o) => o.id === item_id)
    if (!item) throw new HttpError(400, 'A rental item is no longer available')
    if (quantity > item.available) {
      throw new HttpError(409, `Only ${item.available} ${item.name}(s) available for this time`)
    }
    const unit = Number(item.price)
    const amount = round(unit * quantity * (item.pricing_type === 'per_hour' ? totalHours : 1))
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
    hours: totalHours,
    regular_hours: breakdown.regular_hours,
    peak_hours: breakdown.peak_hours,
    regular_amount: breakdown.regular_amount,
    peak_amount: breakdown.peak_amount,
    court_amount: courtAmount,
    rentals: lines,
    subtotal,
    discount,
    total: round(subtotal - discount),
    promo,
  }
}

const prepare = async (db, input, userId, lock = false, excludeLockIds = []) => {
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
  const totalHours = await assertRanges(db, court, input, rules.maxPerBooking, excludeLockIds)

  if (rules.maxPerDay > 0) {
    const used = await getHoursUsed(db, userId, input.date, excludeLockIds)
    if (used + totalHours > rules.maxPerDay) {
      throw new HttpError(
        409,
        `You can book up to ${rules.maxPerDay} hours per day. You already have ${used} hour(s) on this date.`
      )
    }
  }

  const quote = await buildQuote(db, court, input, totalHours)
  return { court, quote }
}

/* ================= CONTROLLERS ================= */

export const getAvailability = async (req, res) => {
  await purgeExpiredLocks(pool)

  const courtId = Number(req.query.court_id)
  const date = req.query.date
  const excludeLockIds = parseLockIds(req.query.lock_ids, req.query.lock_id)

  if (!Number.isInteger(courtId) || !DATE.test(date || '')) {
    throw new HttpError(400, 'Court and date are required')
  }
  if (date < todayStr()) throw new HttpError(400, 'You cannot book a past date')

  const [courts] = await pool.query('SELECT * FROM courts WHERE id = ?', [courtId])
  const court = courts[0]
  if (!court) throw new HttpError(404, 'Court not found')

  const rules = await getRules(pool)
  let maxHours = rules.maxPerBooking

  if (court.status !== 'available') {
    return res.json({
      open: false,
      reason: 'This court is not available for booking',
      slots: [],
      max_hours: maxHours,
    })
  }

  if (rules.maxPerDay > 0) {
    const used = await getHoursUsed(pool, req.user.id, date, excludeLockIds)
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

  const result = await getSlots(pool, court, date, excludeLockIds)
  res.json({
    ...result,
    reason: result.open ? '' : 'The court is closed on this date',
    max_hours: maxHours,
  })
}

export const getRentals = async (req, res) => {
  const { date, start, end, ranges } = req.query
  if (!DATE.test(date || '')) return res.json(await getRentalOptionsForRanges(pool, null, []))

  let parsed = []
  if (ranges) {
    try {
      const arr = JSON.parse(ranges)
      if (Array.isArray(arr)) parsed = arr.filter((r) => TIME.test(r.start || '') && TIME.test(r.end || ''))
    } catch {
      /* ignore */
    }
  } else if (TIME.test(start || '') && TIME.test(end || '')) {
    parsed = [{ start, end }]
  }

  res.json(await getRentalOptionsForRanges(pool, date, parsed))
}

export const quoteBooking = async (req, res) => {
  await purgeExpiredLocks(pool)
  const input = parseInput(req.body)
  const { quote } = await prepare(pool, input, req.user.id, false, input.lockIds)
  res.json(quote)
}

/* ---------- 10-MINUTE TEMPORARY SLOT LOCK ---------- */
export const lockSlot = async (req, res) => {
  const conn = await pool.getConnection()
  try {
    const input = parseInput(req.body)
    await conn.beginTransaction()
    await purgeExpiredLocks(conn)

    await conn.query(`DELETE FROM bookings WHERE user_id = ? AND status = 'locked'`, [req.user.id])

    const { court } = await prepare(conn, input, req.user.id, true)

    const lockIds = []
    for (const rng of input.ranges) {
      const rngCourtAmt = calcCourtCostForRanges(court, input.date, [rng]).court_amount

      for (let attempt = 0; attempt < 5; attempt++) {
        const ref = genReference()
        try {
          const [result] = await conn.query(
            `INSERT INTO bookings
               (reference_no, user_id, court_id, booking_date, start_time, end_time,
                total_amount, discount_amount, payment_method, payment_status, status, locked_until)
             VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'gcash', 'unpaid', 'locked', DATE_ADD(NOW(), INTERVAL ? MINUTE))`,
            [
              ref,
              req.user.id,
              input.courtId,
              input.date,
              rng.start,
              toDbTime(rng.end),
              rngCourtAmt,
              LOCK_MINUTES,
            ]
          )
          lockIds.push(result.insertId)
          break
        } catch (err) {
          if (err.code !== 'ER_DUP_ENTRY' || attempt === 4) throw err
        }
      }
    }

    const [[row]] = await conn.query(`SELECT locked_until FROM bookings WHERE id = ?`, [lockIds[0]])
    await conn.commit()

    res.status(201).json({
      lock_id: lockIds[0],
      lock_ids: lockIds,
      locked_until: row.locked_until,
      expires_in_seconds: LOCK_MINUTES * 60,
    })
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
}

export const releaseLock = async (req, res) => {
  const raw = String(req.params.id || '')
  const ids = raw
    .split(',')
    .map((x) => Number(x.trim()))
    .filter((n) => Number.isInteger(n) && n > 0)

  if (ids.length) {
    await pool.query(
      `DELETE FROM bookings WHERE id IN (${ids.map(() => '?').join(',')}) AND user_id = ? AND status = 'locked'`,
      [...ids, req.user.id]
    )
  }
  res.json({ message: 'Lock released' })
}

export const createBooking = async (req, res) => {
  const conn = await pool.getConnection()
  try {
    const input = parseInput(req.body)
    const method = req.body.payment_method

    if (!['gcash', 'cash'].includes(method)) {
      throw new HttpError(400, 'Choose a payment method')
    }
    if (req.body.policy_accepted !== 'true' && req.body.policy_accepted !== true) {
      throw new HttpError(400, 'Please read and agree to the No-Refund and Rescheduling Policy')
    }
    if (method === 'cash' && !(await getRules(pool)).cashEnabled) {
      throw new HttpError(400, 'Cash payments are not accepted. Please pay through GCash.')
    }
    if (method === 'gcash' && !req.file) {
      throw new HttpError(400, 'Please upload your GCash payment screenshot')
    }

    await conn.beginTransaction()
    await purgeExpiredLocks(conn)

    let validLockIds = []
    if (input.lockIds.length) {
      const [locks] = await conn.query(
        `SELECT id, reference_no FROM bookings
         WHERE id IN (${input.lockIds.map(() => '?').join(',')})
           AND user_id = ? AND status = 'locked' AND locked_until > NOW()
         ORDER BY id ASC
         FOR UPDATE`,
        [...input.lockIds, req.user.id]
      )
      if (locks.length !== input.lockIds.length) {
        throw new HttpError(
          409,
          'Your 10-minute slot hold has expired. Please re-select your time slot.'
        )
      }
      validLockIds = locks
    }

    const { court, quote } = await prepare(
      conn,
      input,
      req.user.id,
      true,
      validLockIds.map((l) => l.id)
    )

    const receipt = method === 'gcash' ? req.file.filename : null
    const paymentStatus = method === 'gcash' ? 'pending' : 'unpaid'

    const createdBookings = []
    const rentalsSum = round(quote.rentals.reduce((s, r) => s + r.amount, 0))

    for (let idx = 0; idx < input.ranges.length; idx++) {
      const rng = input.ranges[idx]
      const rngCourtAmt = calcCourtCostForRanges(court, input.date, [rng]).court_amount

      const isFirst = idx === 0
      const rowTotal = isFirst
        ? round(rngCourtAmt + rentalsSum - quote.discount)
        : rngCourtAmt
      const rowDiscount = isFirst ? quote.discount : 0
      const rowPromoId = isFirst ? quote.promo?.id ?? null : null

      let bookingId
      let reference

      if (validLockIds[idx]) {
        bookingId = validLockIds[idx].id
        reference = validLockIds[idx].reference_no

        await conn.query(
          `UPDATE bookings
           SET promo_id = ?, booking_date = ?, start_time = ?, end_time = ?,
               total_amount = ?, discount_amount = ?, payment_method = ?,
               payment_receipt = ?, payment_status = ?, status = 'pending',
               policy_accepted_at = NOW(), locked_until = NULL, created_at = NOW()
           WHERE id = ?`,
          [
            rowPromoId, input.date, rng.start, toDbTime(rng.end),
            rowTotal, rowDiscount, method, receipt, paymentStatus, bookingId,
          ]
        )
      } else {
        for (let attempt = 0; attempt < 5; attempt++) {
          reference = genReference()
          try {
            const [result] = await conn.query(
              `INSERT INTO bookings
                 (reference_no, user_id, court_id, promo_id, booking_date, start_time, end_time,
                  total_amount, discount_amount, payment_method, payment_receipt, payment_status,
                  status, policy_accepted_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', NOW())`,
              [
                reference, req.user.id, input.courtId, rowPromoId,
                input.date, rng.start, toDbTime(rng.end),
                rowTotal, rowDiscount, method, receipt, paymentStatus,
              ]
            )
            bookingId = result.insertId
            break
          } catch (err) {
            if (err.code !== 'ER_DUP_ENTRY' || attempt === 4) throw err
          }
        }
      }

      if (isFirst && quote.rentals.length) {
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

      createdBookings.push({
        id: bookingId,
        reference_no: reference,
        start_time: rng.start,
        end_time: rng.end,
        total_amount: rowTotal,
      })
    }

    if (validLockIds.length > input.ranges.length) {
      const extraIds = validLockIds.slice(input.ranges.length).map((l) => l.id)
      await conn.query(
        `DELETE FROM bookings WHERE id IN (${extraIds.map(() => '?').join(',')})`,
        extraIds
      )
    }

    await conn.commit()

    const refsText = createdBookings.map((b) => b.reference_no).join(', ')
    const rangesText = input.ranges
      .map((r) => `${fmt12(r.start)}-${fmt12(r.end)}`)
      .join(', ')

    await logActivity({
      userId: req.user.id,
      action: 'Booking created',
      description: `Booked ${court.name} on ${input.date} (${rangesText}) [${refsText}]`,
      next: { reference_no: refsText, total: quote.total, payment_method: method },
    })

    if (method === 'cash') removeFile(req.file?.filename)

    const [[customer]] = await pool.query(
      'SELECT full_name, email FROM users WHERE id = ?',
      [req.user.id]
    )
    if (customer) {
      for (const b of createdBookings) {
        sendBookingEmail({
          to: customer.email,
          customerName: customer.full_name,
          type: 'submitted',
          referenceNo: b.reference_no,
          courtName: court.name,
          bookingDate: input.date,
          startTime: b.start_time,
          endTime: b.end_time,
          totalAmount: b.total_amount,
          paymentMethod: method,
        })
      }
    }

    res.status(201).json({
      message: 'Booking submitted',
      reference_no: refsText,
      bookings: createdBookings,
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