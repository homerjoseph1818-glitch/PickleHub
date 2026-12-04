import fs from 'fs'
import pool from '../config/db.js'
import { HttpError } from '../utils/httpError.js'
import { logActivity } from '../utils/activityLog.js'
import { sendBookingEmail } from '../utils/mailer.js'

const DEFAULT_MAX_HOURS = 4
const LOCK_MINUTES = 10
const TIME = /^(([01]\d|2[0-3]):[0-5]\d|24:00)$/
const DATE = /^\d{4}-\d{2}-\d{2}$/
const MANILA_TZ = 'Asia/Manila'

const getManilaNow = () => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: MANILA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date())

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]))
  const hour = Number(map.hour) % 24
  const minute = Number(map.minute)

  return {
    dateStr: `${map.year}-${map.month}-${map.day}`,
    mins: hour * 60 + minute,
  }
}

const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
const endMin = (t) => {
  const m = toMin(t)
  return m === 23 * 60 + 59 ? 24 * 60 : m
}
const toTime = (m) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const toDbTime = (t) => (t === '24:00' ? '23:59:59' : t)
const round = (n) => Math.round(n * 100) / 100
const todayStr = () => getManilaNow().dateStr

const fmt12 = (t) => {
  if (!t) return ''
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
export const getHourRateInfo = (court, dow, startMin) => {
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

/* ---------- cleanup expired 10-min locks ---------- */
const purgeExpiredLocks = async (db) => {
  await db.query(`DELETE FROM bookings WHERE status = 'locked' AND locked_until <= NOW()`)
}

/* ---------- rules from settings ---------- */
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

/* ---------- resolve active payment method from DB (with legacy fallback) ---------- */
const resolveActivePaymentMethod = async (db, rawMethod) => {
  const cleanMethod = String(rawMethod || '').trim().toLowerCase()
  if (!cleanMethod) return null

  const [pmRows] = await db.query(
    `SELECT id, code, label, requires_receipt, is_active
     FROM payment_methods
     WHERE code = ? AND is_active = 1
     LIMIT 1`,
    [cleanMethod]
  )
  if (pmRows.length > 0) {
    return {
      code: pmRows[0].code,
      label: pmRows[0].label,
      requires_receipt: !!pmRows[0].requires_receipt,
    }
  }

  const rules = await getRules(db)
  if (cleanMethod === 'cash' && rules.cashEnabled) {
    return { code: 'cash', label: 'Cash', requires_receipt: false }
  }
  if (cleanMethod === 'gcash') {
    return { code: 'gcash', label: 'GCash', requires_receipt: true }
  }

  return null
}

const getHoursUsed = async (db, userId, date, excludeLockId = null) => {
  const params = [userId, date]
  let excludeSql = ''
  if (excludeLockId) {
    excludeSql = ' AND b.id <> ?'
    params.push(excludeLockId)
  }
  const [rows] = await db.query(
    `SELECT COALESCE(SUM(
       CASE
         WHEN TIME_FORMAT(bs.end_time, '%H:%i') = '23:59'
           THEN (1440 - (HOUR(bs.start_time) * 60 + MINUTE(bs.start_time))) / 60
         ELSE TIME_TO_SEC(TIMEDIFF(bs.end_time, bs.start_time)) / 3600
       END
     ), 0) AS hrs
     FROM booking_slots bs
     JOIN bookings b ON b.id = bs.booking_id
     WHERE b.user_id = ? AND b.booking_date = ?
       AND (b.status IN ('pending', 'approved', 'completed') OR (b.status = 'locked' AND b.locked_until > NOW()))
       ${excludeSql}`,
    params
  )
  return Number(rows[0].hrs)
}

/* ---------- available slots for a court/date ---------- */
const getSlots = async (db, court, date, excludeBookingId = null) => {
  const courtId = court.id
  const dow = new Date(`${date}T00:00:00`).getDay()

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
  if (excludeBookingId) {
    excludeSql = ' AND b.id <> ?'
    bookParams.push(excludeBookingId)
  }

  const [booked] = await db.query(
    `SELECT TIME_FORMAT(bs.start_time, '%H:%i') AS start_t,
            TIME_FORMAT(bs.end_time, '%H:%i') AS end_t,
            b.status
     FROM booking_slots bs
     JOIN bookings b ON b.id = bs.booking_id
     WHERE bs.court_id = ? AND b.booking_date = ?
       AND (b.status IN ('pending', 'approved', 'completed') OR (b.status = 'locked' AND b.locked_until > NOW()))
       ${excludeSql}`,
    bookParams
  )

  const busy = [
    ...blocked.map((r) => ({ s: toMin(r.start_t), e: endMin(r.end_t), reason: 'blocked' })),
    ...booked.map((r) => ({ s: toMin(r.start_t), e: endMin(r.end_t), reason: r.status })),
  ]

  const manilaNow = getManilaNow()
  const isToday = date === manilaNow.dateStr
  const nowM = manilaNow.mins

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
      passed,
      rate: rateInfo.rate,
      is_peak: rateInfo.is_peak,
    })
  }
  return { open: true, slots }
}

/* ---------- available rentals for selected ranges ---------- */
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

/* ---------- normalize multi-court & non-consecutive slot selections ---------- */
export const parseCourtSessions = (body) => {
  let rawSlots = body.slots
  if (typeof rawSlots === 'string') {
    try {
      rawSlots = JSON.parse(rawSlots)
    } catch {
      throw new HttpError(400, 'Invalid slots payload')
    }
  }

  let items = []
  if (Array.isArray(rawSlots) && rawSlots.length > 0) {
    items = rawSlots.map((s) => ({
      court_id: Number(s.court_id),
      start: String(s.start || s.start_time || ''),
      end: String(s.end || s.end_time || ''),
    }))
  } else {
    const defaultCourtId = Number(body.court_id)
    let rawRanges = body.ranges
    if (typeof rawRanges === 'string') {
      try {
        rawRanges = JSON.parse(rawRanges)
      } catch {
        throw new HttpError(400, 'Invalid time ranges')
      }
    }
    if (Array.isArray(rawRanges) && rawRanges.length > 0) {
      items = rawRanges.map((r) => ({
        court_id: Number(r.court_id || defaultCourtId),
        start: String(r.start || r.start_time || ''),
        end: String(r.end || r.end_time || ''),
      }))
    } else if (body.start_time && body.end_time) {
      items = [{ court_id: defaultCourtId, start: String(body.start_time), end: String(body.end_time) }]
    }
  }

  if (!items.length) throw new HttpError(400, 'Choose at least one valid time slot')

  const byCourt = new Map()
  for (const item of items) {
    if (!Number.isInteger(item.court_id) || item.court_id < 1) {
      throw new HttpError(400, 'Valid court is required for each slot')
    }
    if (!TIME.test(item.start) || !TIME.test(item.end) || toMin(item.start) >= endMin(item.end)) {
      throw new HttpError(400, 'Choose a valid time')
    }
    if (!byCourt.has(item.court_id)) byCourt.set(item.court_id, [])
    byCourt.get(item.court_id).push({ start: item.start, end: item.end })
  }

  const sessions = []
  for (const [court_id, list] of byCourt.entries()) {
    const sorted = [...list].sort((a, b) => toMin(a.start) - toMin(b.start))
    const merged = [sorted[0]]
    for (let i = 1; i < sorted.length; i++) {
      const prev = merged[merged.length - 1]
      const cur = sorted[i]
      if (toMin(cur.start) < endMin(prev.end)) {
        throw new HttpError(400, 'Selected time slots on the same court cannot overlap')
      }
      if (toMin(cur.start) === endMin(prev.end)) {
        prev.end = cur.end
      } else {
        merged.push({ ...cur })
      }
    }
    for (const rng of merged) {
      sessions.push({ court_id, start: rng.start, end: rng.end })
    }
  }

  sessions.sort((a, b) => toMin(a.start) - toMin(b.start) || a.court_id - b.court_id)
  return sessions
}

const parseInput = (body) => {
  const date = body.booking_date
  if (!DATE.test(date || '')) throw new HttpError(400, 'A valid date is required')
  if (date < todayStr()) throw new HttpError(400, 'You cannot book a past date')

  const sessions = parseCourtSessions(body)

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

  let lockId = body.lock_id ? Number(body.lock_id) : null
  if (!lockId && body.lock_ids) {
    try {
      const arr = typeof body.lock_ids === 'string' ? JSON.parse(body.lock_ids) : body.lock_ids
      if (Array.isArray(arr) && arr.length > 0) lockId = Number(arr[0])
    } catch {
      /* ignore */
    }
  }

  return { date, sessions, rentals, promoCode, lockId }
}

const assertAndPriceSessions = async (db, courtMap, { date, sessions }, maxHours, excludeBookingId = null) => {
  const slotsCache = new Map()
  let totalHours = 0
  let regularHours = 0
  let peakHours = 0
  let regularAmount = 0
  let peakAmount = 0

  for (const s of sessions) {
    const court = courtMap.get(s.court_id)
    if (!slotsCache.has(s.court_id)) {
      slotsCache.set(s.court_id, await getSlots(db, court, date, excludeBookingId))
    }
    const { open, slots } = slotsCache.get(s.court_id)
    if (!open) throw new HttpError(409, `${court.name} is closed on this date`)

    const startM = toMin(s.start)
    const endM = endMin(s.end)
    const h = (endM - startM) / 60
    if (!Number.isInteger(h) || h < 1) {
      throw new HttpError(400, 'Booking slots must be in whole hours')
    }
    totalHours += h

    for (let m = startM; m < endM; m += 60) {
      const slot = slots.find((x) => toMin(x.start) === m)
      if (!slot || !slot.available) {
        throw new HttpError(
          409,
          slot?.locked
            ? `A slot on ${court.name} is temporarily held by another customer.`
            : `A slot on ${court.name} is no longer available. Please pick another slot.`
        )
      }
    }

    const cost = calcCourtCostForRanges(court, date, [{ start: s.start, end: s.end }])
    s.court_name = court.name
    s.court_amount = cost.court_amount
    regularHours += cost.regular_hours
    peakHours += cost.peak_hours
    regularAmount = round(regularAmount + cost.regular_amount)
    peakAmount = round(peakAmount + cost.peak_amount)
  }

  if (totalHours < 1 || totalHours > maxHours) {
    throw new HttpError(400, `Booking must be 1 to ${maxHours} whole hours total`)
  }

  return {
    totalHours,
    regularHours,
    peakHours,
    regularAmount,
    peakAmount,
    courtAmount: round(regularAmount + peakAmount),
  }
}

const buildQuote = async (db, input, breakdown) => {
  const options = await getRentalOptionsForRanges(db, input.date, input.sessions)
  const lines = input.rentals.map(({ item_id, quantity }) => {
    const item = options.find((o) => o.id === item_id)
    if (!item) throw new HttpError(400, 'A rental item is no longer available')
    if (quantity > item.available) {
      throw new HttpError(409, `Only ${item.available} ${item.name}(s) available for this time`)
    }
    const unit = Number(item.price)
    const amount = round(unit * quantity * (item.pricing_type === 'per_hour' ? breakdown.totalHours : 1))
    return {
      item_id: item.id,
      name: item.name,
      quantity,
      unit_price: unit,
      pricing_type: item.pricing_type,
      amount,
    }
  })

  const subtotal = round(breakdown.courtAmount + lines.reduce((sum, l) => sum + l.amount, 0))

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
    hours: breakdown.totalHours,
    regular_hours: breakdown.regularHours,
    peak_hours: breakdown.peakHours,
    regular_amount: breakdown.regularAmount,
    peak_amount: breakdown.peakAmount,
    court_amount: breakdown.courtAmount,
    rentals: lines,
    subtotal,
    discount,
    total: round(subtotal - discount),
    promo,
  }
}

const prepare = async (db, input, userId, lock = false, excludeLockId = null) => {
  const courtIds = [...new Set(input.sessions.map((s) => s.court_id))]
  const [courts] = await db.query(
    `SELECT * FROM courts WHERE id IN (${courtIds.map(() => '?').join(',')})${lock ? ' FOR UPDATE' : ''}`,
    courtIds
  )
  const courtMap = new Map(courts.map((c) => [c.id, c]))

  for (const cid of courtIds) {
    const c = courtMap.get(cid)
    if (!c) throw new HttpError(404, 'Court not found')
    if (c.status !== 'available') {
      throw new HttpError(409, `${c.name} is not available for booking`)
    }
  }

  if (lock && input.rentals.length) {
    await db.query('SELECT id FROM rental_items WHERE id IN (?) FOR UPDATE', [
      input.rentals.map((r) => r.item_id),
    ])
  }

  const rules = await getRules(db)
  const breakdown = await assertAndPriceSessions(db, courtMap, input, rules.maxPerBooking, excludeLockId)

  if (rules.maxPerDay > 0) {
    const used = await getHoursUsed(db, userId, input.date, excludeLockId)
    if (used + breakdown.totalHours > rules.maxPerDay) {
      throw new HttpError(
        409,
        `You can book up to ${rules.maxPerDay} hours per day. You already have ${used} hour(s) on this date.`
      )
    }
  }

  const quote = await buildQuote(db, input, breakdown)
  return { courtMap, quote }
}

/* ================= CONTROLLERS ================= */

export const getAvailability = async (req, res) => {
  await purgeExpiredLocks(pool)

  const courtId = Number(req.query.court_id)
  const date = req.query.date
  const excludeLockId = req.query.lock_id ? Number(req.query.lock_id) : null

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
    const used = await getHoursUsed(pool, req.user.id, date, excludeLockId)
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

  const result = await getSlots(pool, court, date, excludeLockId)
  res.json({
    ...result,
    reason: result.open ? '' : 'The court is closed on this date',
    max_hours: maxHours,
  })
}

export const getRentals = async (req, res) => {
  const { date, start, end, ranges, slots } = req.query
  if (!DATE.test(date || '')) return res.json(await getRentalOptionsForRanges(pool, null, []))

  let parsed = []
  const rawJson = slots || ranges
  if (rawJson) {
    try {
      const arr = JSON.parse(rawJson)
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
  const { quote } = await prepare(pool, input, req.user.id, false, input.lockId)
  res.json(quote)
}

/* ---------- 10-MINUTE TEMPORARY SLOT LOCK (SINGLE PARENT BOOKING + BOOKING_SLOTS) ---------- */
export const lockSlot = async (req, res) => {
  const conn = await pool.getConnection()
  try {
    const input = parseInput(req.body)
    await conn.beginTransaction()
    await purgeExpiredLocks(conn)

    await conn.query(`DELETE FROM bookings WHERE user_id = ? AND status = 'locked'`, [req.user.id])

    const { quote } = await prepare(conn, input, req.user.id, true)

    const primarySession = input.sessions[0]
    const lastSession = input.sessions[input.sessions.length - 1]
    let lockId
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
            primarySession.court_id,
            input.date,
            primarySession.start,
            toDbTime(lastSession.end),
            quote.court_amount,
            LOCK_MINUTES,
          ]
        )
        lockId = result.insertId
        break
      } catch (err) {
        if (err.code !== 'ER_DUP_ENTRY' || attempt === 4) throw err
      }
    }

    await conn.query(
      `INSERT INTO booking_slots (booking_id, court_id, start_time, end_time, rate_amount)
       VALUES ?`,
      [
        input.sessions.map((s) => [
          lockId,
          s.court_id,
          s.start,
          toDbTime(s.end),
          s.court_amount,
        ]),
      ]
    )

    const [[row]] = await conn.query(`SELECT locked_until FROM bookings WHERE id = ?`, [lockId])
    await conn.commit()

    res.status(201).json({
      lock_id: lockId,
      lock_ids: [lockId],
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

export const getBookingPass = async (req, res) => {
  const ref = String(req.params.referenceNo || '').trim().toUpperCase()
  if (!ref) {
    throw new HttpError(400, 'Reference number is required')
  }

  const [rows] = await pool.query(
    `SELECT b.id, b.reference_no, b.booking_date, b.start_time, b.end_time,
            b.total_amount, b.discount_amount, b.payment_method, b.payment_status, b.status,
            c.name AS court_name
     FROM bookings b
     LEFT JOIN courts c ON c.id = b.court_id
     WHERE b.reference_no = ? AND b.status <> 'locked'
     LIMIT 1`,
    [ref]
  )

  const booking = rows[0]
  if (!booking) {
    throw new HttpError(404, 'Booking pass not found')
  }

  const [slotRows] = await pool.query(
    `SELECT bs.court_id, c.name AS court_name,
            TIME_FORMAT(bs.start_time, '%H:%i') AS start_time,
            TIME_FORMAT(bs.end_time, '%H:%i') AS end_time
     FROM booking_slots bs
     LEFT JOIN courts c ON c.id = bs.court_id
     WHERE bs.booking_id = ?
     ORDER BY bs.start_time ASC, bs.id ASC`,
    [booking.id]
  )

  const [venueRows] = await pool.query(
    `SELECT setting_key, setting_value FROM settings
     WHERE setting_key IN ('venue_name', 'venue_address', 'venue_note')`
  )
  const venueMap = Object.fromEntries(venueRows.map((r) => [r.setting_key, r.setting_value || '']))

  res.json({
    reference_no: booking.reference_no,
    status: booking.status,
    payment_status: booking.payment_status,
    payment_method: booking.payment_method,
    total_amount: Number(booking.total_amount),
    discount_amount: Number(booking.discount_amount || 0),
    booking_date: booking.booking_date,
    start_time: String(booking.start_time || '').slice(0, 5),
    end_time: String(booking.end_time || '').slice(0, 5),
    court_name: booking.court_name || 'Court',
    slots: slotRows,
    venue: {
      name: venueMap.venue_name || 'PickleHub',
      address: venueMap.venue_address || '',
      note: venueMap.venue_note || '',
    },
  })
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

/* ---------- CREATE SINGLE RESERVATION (1 REFERENCE NO. FOR ALL SELECTED SLOTS) ---------- */
export const createBooking = async (req, res) => {
  const conn = await pool.getConnection()
  try {
    const input = parseInput(req.body)
    const activePm = await resolveActivePaymentMethod(pool, req.body.payment_method)

    if (!activePm) {
      throw new HttpError(400, 'Choose an active payment method')
    }
    if (req.body.policy_accepted !== 'true' && req.body.policy_accepted !== true) {
      throw new HttpError(400, 'Please read and agree to the No-Refund and Rescheduling Policy')
    }
    if (activePm.requires_receipt && !req.file) {
      throw new HttpError(400, `Please upload your ${activePm.label} payment screenshot`)
    }

    await conn.beginTransaction()
    await purgeExpiredLocks(conn)

    let validLock = null
    if (input.lockId) {
      const [locks] = await conn.query(
        `SELECT id, reference_no FROM bookings
         WHERE id = ? AND user_id = ? AND status = 'locked' AND locked_until > NOW()
         FOR UPDATE`,
        [input.lockId, req.user.id]
      )
      if (!locks.length) {
        throw new HttpError(
          409,
          'Your 10-minute slot hold has expired. Please re-select your time slot.'
        )
      }
      validLock = locks[0]
    }

    const { quote } = await prepare(conn, input, req.user.id, true, validLock?.id || null)

    const receipt = activePm.requires_receipt ? req.file.filename : null
    const paymentStatus = activePm.requires_receipt ? 'pending' : 'unpaid'
    const primarySession = input.sessions[0]
    const lastSession = input.sessions[input.sessions.length - 1]

    let bookingId
    let reference

    if (validLock) {
      bookingId = validLock.id
      reference = validLock.reference_no

      await conn.query(
        `UPDATE bookings
         SET court_id = ?, promo_id = ?, booking_date = ?, start_time = ?, end_time = ?,
             total_amount = ?, discount_amount = ?, payment_method = ?,
             payment_receipt = ?, payment_status = ?, status = 'pending',
             policy_accepted_at = NOW(), locked_until = NULL, created_at = NOW()
         WHERE id = ?`,
        [
          primarySession.court_id,
          quote.promo?.id ?? null,
          input.date,
          primarySession.start,
          toDbTime(lastSession.end),
          quote.total,
          quote.discount,
          activePm.code,
          receipt,
          paymentStatus,
          bookingId,
        ]
      )
      await conn.query('DELETE FROM booking_slots WHERE booking_id = ?', [bookingId])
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
              reference,
              req.user.id,
              primarySession.court_id,
              quote.promo?.id ?? null,
              input.date,
              primarySession.start,
              toDbTime(lastSession.end),
              quote.total,
              quote.discount,
              activePm.code,
              receipt,
              paymentStatus,
            ]
          )
          bookingId = result.insertId
          break
        } catch (err) {
          if (err.code !== 'ER_DUP_ENTRY' || attempt === 4) throw err
        }
      }
    }

    await conn.query(
      `INSERT INTO booking_slots (booking_id, court_id, start_time, end_time, rate_amount)
       VALUES ?`,
      [
        input.sessions.map((s) => [
          bookingId,
          s.court_id,
          s.start,
          toDbTime(s.end),
          s.court_amount,
        ]),
      ]
    )

    if (quote.rentals.length) {
      await conn.query(
        `INSERT INTO booking_rentals
           (booking_id, rental_item_id, item_name, quantity, unit_price, pricing_type, amount)
         VALUES ?`,
        [
          quote.rentals.map((l) => [
            bookingId,
            l.item_id,
            l.name,
            l.quantity,
            l.unit_price,
            l.pricing_type,
            l.amount,
          ]),
        ]
      )
    }

    await conn.commit()

    const rangesText = input.sessions
      .map((s) => `${s.court_name}: ${fmt12(s.start)}-${fmt12(s.end)}`)
      .join(', ')

    await logActivity({
      userId: req.user.id,
      action: 'Booking created',
      description: `Booked ${reference} on ${input.date} (${rangesText})`,
      next: { reference_no: reference, total: quote.total, payment_method: activePm.code },
    })

    if (!activePm.requires_receipt) removeFile(req.file?.filename)

    let emailSent = false
    const [[customer]] = await pool.query(
      'SELECT full_name, email FROM users WHERE id = ?',
      [req.user.id]
    )
    if (customer) {
      const courtSummary = [...new Set(input.sessions.map((s) => s.court_name))].join(', ')
      const scheduleSummary = input.sessions
        .map((s) => `${s.court_name} (${fmt12(s.start)} – ${fmt12(s.end)})`)
        .join(' · ')

      emailSent = await sendBookingEmail({
        to: customer.email,
        customerName: customer.full_name,
        type: 'submitted',
        referenceNo: reference,
        courtName: courtSummary,
        bookingDate: input.date,
        startTime: primarySession.start,
        endTime: lastSession.end,
        scheduleSummary,
        totalAmount: quote.total,
        paymentMethod: activePm.code,
      })
    }

    res.status(201).json({
      message: 'Booking submitted',
      reference_no: reference,
      total_amount: quote.total,
      email_sent: emailSent,
    })
  } catch (err) {
    await conn.rollback()
    removeFile(req.file?.filename)
    throw err
  } finally {
    conn.release()
  }
}