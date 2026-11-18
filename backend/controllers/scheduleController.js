import pool from '../config/db.js'
import { logActivity } from '../utils/activityLog.js'

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const DATE = /^\d{4}-\d{2}-\d{2}$/
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MAX_DAYS = 90

const findCourt = async (id) => {
  const [rows] = await pool.query('SELECT id, name FROM courts WHERE id = ?', [id])
  return rows[0]
}

const logAction = (adminId, action, description, extra = {}) =>
  logActivity({ userId: adminId, action, description, ...extra })

export const getSchedule = async (req, res) => {
  const court = await findCourt(req.params.courtId)
  if (!court) return res.status(404).json({ message: 'Court not found' })

  const [weekly] = await pool.query(
    `SELECT day_of_week,
            TIME_FORMAT(opening_time, '%H:%i') AS opening_time,
            TIME_FORMAT(closing_time, '%H:%i') AS closing_time,
            is_open
     FROM schedules WHERE court_id = ? ORDER BY day_of_week`,
    [court.id]
  )

  const [blocked] = await pool.query(
    `SELECT id,
            DATE_FORMAT(block_date, '%Y-%m-%d') AS block_date,
            TIME_FORMAT(start_time, '%H:%i') AS start_time,
            TIME_FORMAT(end_time, '%H:%i') AS end_time,
            reason
     FROM blocked_slots
     WHERE court_id = ? AND block_date >= CURDATE()
     ORDER BY block_date, start_time`,
    [court.id]
  )

  res.json({ court, weekly, blocked })
}

export const saveSchedule = async (req, res) => {
  const { days, all_courts } = req.body

  if (!Array.isArray(days) || days.length !== 7) {
    return res.status(400).json({ message: 'Schedule must include all 7 days' })
  }

  const seen = new Set()
  for (const d of days) {
    const dow = Number(d.day_of_week)
    if (!Number.isInteger(dow) || dow < 0 || dow > 6 || seen.has(dow)) {
      return res.status(400).json({ message: 'Invalid day in schedule' })
    }
    seen.add(dow)

    if (!TIME.test(d.opening_time) || !TIME.test(d.closing_time)) {
      return res.status(400).json({ message: `${DAY_NAMES[dow]}: invalid time` })
    }
    if (d.is_open && d.opening_time >= d.closing_time) {
      return res.status(400).json({
        message: `${DAY_NAMES[dow]}: closing time must be later than opening time`,
      })
    }
  }

  let courts
  if (all_courts) {
    ;[courts] = await pool.query('SELECT id, name FROM courts')
    if (!courts.length) return res.status(404).json({ message: 'No courts found' })
  } else {
    const court = await findCourt(req.params.courtId)
    if (!court) return res.status(404).json({ message: 'Court not found' })
    courts = [court]
  }

  const courtIds = courts.map((c) => c.id)
  const values = courts.flatMap((court) =>
    days.map((d) => [
      court.id, Number(d.day_of_week), d.opening_time, d.closing_time, d.is_open ? 1 : 0,
    ])
  )

  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()
    await conn.query('DELETE FROM schedules WHERE court_id IN (?)', [courtIds])
    await conn.query(
      'INSERT INTO schedules (court_id, day_of_week, opening_time, closing_time, is_open) VALUES ?',
      [values]
    )
    await conn.commit()
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }

  await logAction(
    req.user.id,
    'Schedule updated',
    all_courts
      ? `Updated weekly hours of all courts (${courts.length})`
      : `Updated weekly hours of "${courts[0].name}" (ID ${courts[0].id})`
  )
  res.json({
    message: all_courts ? `Schedule saved for ${courts.length} courts` : 'Schedule saved',
  })
}

export const addBlocked = async (req, res) => {
  const { block_date, end_date, all_day, all_courts, reason } = req.body
  let { start_time, end_time } = req.body
  const today = new Date().toLocaleDateString('en-CA')

  // petsa
  if (!DATE.test(block_date || '')) {
    return res.status(400).json({ message: 'A valid date is required' })
  }
  const lastDate = end_date || block_date
  if (!DATE.test(lastDate)) {
    return res.status(400).json({ message: 'Invalid end date' })
  }
  if (lastDate < block_date) {
    return res.status(400).json({ message: 'End date cannot be before the start date' })
  }
  if (block_date < today) {
    return res.status(400).json({ message: 'You cannot block a past date' })
  }

  // oras
  if (all_day) {
    start_time = '00:00'
    end_time = '23:59'
  } else {
    if (!TIME.test(start_time || '') || !TIME.test(end_time || '')) {
      return res.status(400).json({ message: 'Valid start and end times are required' })
    }
    if (start_time >= end_time) {
      return res.status(400).json({ message: 'End time must be later than start time' })
    }
  }

  // listahan ng mga araw
  const dates = []
  const cursor = new Date(`${block_date}T00:00:00`)
  while (cursor.toLocaleDateString('en-CA') <= lastDate) {
    dates.push(cursor.toLocaleDateString('en-CA'))
    if (dates.length > MAX_DAYS) {
      return res.status(400).json({ message: `You can block up to ${MAX_DAYS} days at a time` })
    }
    cursor.setDate(cursor.getDate() + 1)
  }

  // listahan ng courts
  let courts
  if (all_courts) {
    ;[courts] = await pool.query('SELECT id, name FROM courts')
    if (!courts.length) return res.status(404).json({ message: 'No courts found' })
  } else {
    const court = await findCourt(req.params.courtId)
    if (!court) return res.status(404).json({ message: 'Court not found' })
    courts = [court]
  }
  const courtIds = courts.map((c) => c.id)

  // may booking ba na tatamaan?
  const [conflicts] = await pool.query(
    `SELECT b.reference_no, c.name AS court_name,
            DATE_FORMAT(b.booking_date, '%Y-%m-%d') AS booking_date
     FROM bookings b
     JOIN courts c ON c.id = b.court_id
     WHERE b.court_id IN (?) AND b.booking_date BETWEEN ? AND ?
       AND b.status IN ('pending', 'approved')
       AND b.start_time < ? AND b.end_time > ?
     ORDER BY b.booking_date
     LIMIT 5`,
    [courtIds, block_date, lastDate, end_time, start_time]
  )
  if (conflicts.length) {
    const list = conflicts
      .slice(0, 3)
      .map((c) => `${c.court_name} ${c.booking_date} (${c.reference_no})`)
      .join(', ')
    return res.status(409).json({
      message: `Cannot block. Existing bookings in this period: ${list}${
        conflicts.length > 3 ? ', ...' : ''
      }. Cancel or reschedule them first.`,
    })
  }

  // mga naka-block na na nag-o-overlap, pagsasamahin
  const [existing] = await pool.query(
    `SELECT id, court_id,
            DATE_FORMAT(block_date, '%Y-%m-%d') AS block_date,
            TIME_FORMAT(start_time, '%H:%i') AS start_time,
            TIME_FORMAT(end_time, '%H:%i') AS end_time,
            reason
     FROM blocked_slots
     WHERE court_id IN (?) AND block_date BETWEEN ? AND ?
       AND start_time < ? AND end_time > ?`,
    [courtIds, block_date, lastDate, end_time, start_time]
  )

  const byKey = new Map()
  for (const o of existing) {
    const key = `${o.court_id}|${o.block_date}`
    if (!byKey.has(key)) byKey.set(key, [])
    byKey.get(key).push(o)
  }

  const toDelete = []
  const rows = []
  for (const court of courts) {
    for (const date of dates) {
      let s = start_time
      let e = end_time
      let r = reason?.trim() || null
      for (const o of byKey.get(`${court.id}|${date}`) || []) {
        toDelete.push(o.id)
        if (o.start_time < s) s = o.start_time
        if (o.end_time > e) e = o.end_time
        if (!r) r = o.reason
      }
      rows.push([court.id, date, s, e, r])
    }
  }

  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()
    if (toDelete.length) {
      await conn.query('DELETE FROM blocked_slots WHERE id IN (?)', [toDelete])
    }
    await conn.query(
      'INSERT INTO blocked_slots (court_id, block_date, start_time, end_time, reason) VALUES ?',
      [rows]
    )
    await conn.commit()
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }

  await logAction(
    req.user.id,
    'Slot blocked',
    `Blocked ${all_courts ? 'all courts' : `"${courts[0].name}"`} ${block_date}${
      lastDate !== block_date ? ` to ${lastDate}` : ''
    } ${all_day ? '(all day)' : `${start_time}-${end_time}`}`
  )
  res.status(201).json({ message: `Blocked ${rows.length} slot(s)` })
}

export const deleteBlocked = async (req, res) => {
  const [result] = await pool.query('DELETE FROM blocked_slots WHERE id = ?', [req.params.id])
  if (!result.affectedRows) return res.status(404).json({ message: 'Blocked slot not found' })

  await logAction(req.user.id, 'Slot unblocked', `Removed blocked slot ID ${req.params.id}`)
  res.json({ message: 'Slot unblocked' })
}