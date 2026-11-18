import fs from 'fs'
import pool from '../config/db.js'
import { logActivity, diff } from '../utils/activityLog.js'

const removeFile = (filename) => {
  if (filename) fs.unlink(`uploads/${filename}`, () => {})
}

const logAction = (adminId, action, description, extra = {}) =>
  logActivity({ userId: adminId, action, description, ...extra })

const readMap = async (keys) => {
  const [rows] = await pool.query(
    'SELECT setting_key, setting_value FROM settings WHERE setting_key IN (?)',
    [keys]
  )
  return Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value || '']))
}

const upsert = (entries) =>
  pool.query(
    `INSERT INTO settings (setting_key, setting_value) VALUES ?
     ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
    [entries]
  )

/* ================= PAYMENT ================= */

const readPayment = async () => {
  const m = await readMap(['gcash_name', 'gcash_number', 'gcash_qr', 'cash_enabled'])
  return {
    gcash_name: m.gcash_name || '',
    gcash_number: m.gcash_number || '',
    gcash_qr: m.gcash_qr || '',
    cash_enabled: (m.cash_enabled ?? '1') !== '0',
  }
}

export const getPaymentSettings = async (req, res) => {
  res.json(await readPayment())
}

export const savePaymentSettings = async (req, res) => {
  const { gcash_name, gcash_number, remove_qr, cash_enabled } = req.body
  const number = (gcash_number || '').trim()

  if (number && !/^[0-9+\s-]{7,20}$/.test(number)) {
    removeFile(req.file?.filename)
    return res.status(400).json({ message: 'Invalid GCash number' })
  }

  const current = await readPayment()
  let qr = current.gcash_qr
  if (req.file) qr = req.file.filename
  else if (remove_qr === 'true') qr = ''

  await upsert([
    ['gcash_name', (gcash_name || '').trim()],
    ['gcash_number', number],
    ['gcash_qr', qr],
    ['cash_enabled', cash_enabled === 'false' ? '0' : '1'],
  ])

  if (qr !== current.gcash_qr) removeFile(current.gcash_qr)

  const cashNow = cash_enabled !== 'false'
  const cashChanged = cashNow !== current.cash_enabled
  await logAction(
    req.user.id,
    'Payment settings updated',
    cashChanged ? `Cash payments ${cashNow ? 'enabled' : 'disabled'}` : 'Updated GCash payment details',
    cashChanged
      ? { previous: { cash_enabled: current.cash_enabled }, next: { cash_enabled: cashNow } }
      : {}
  )
  res.json({ message: 'Payment settings saved' })
}

/* ================= BOOKING RULES ================= */

const readRules = async () => {
  const m = await readMap(['max_hours_per_booking', 'max_hours_per_day'])
  return {
    max_hours_per_booking: parseInt(m.max_hours_per_booking, 10) || 4,
    max_hours_per_day: parseInt(m.max_hours_per_day, 10) || 0,
  }
}

export const getBookingRules = async (req, res) => {
  res.json(await readRules())
}

export const saveBookingRules = async (req, res) => {
  const perBooking = Number(req.body.max_hours_per_booking)
  const perDay = Number(req.body.max_hours_per_day)

  if (!Number.isInteger(perBooking) || perBooking < 1 || perBooking > 12) {
    return res.status(400).json({ message: 'Max hours per booking must be a whole number from 1 to 12' })
  }
  if (!Number.isInteger(perDay) || perDay < 0 || perDay > 24) {
    return res.status(400).json({ message: 'Daily limit must be a whole number from 0 to 24 (0 means no limit)' })
  }
  if (perDay > 0 && perDay < perBooking) {
    return res.status(400).json({ message: 'The daily limit cannot be lower than the max hours per booking' })
  }

  const before = await readRules()

  await upsert([
    ['max_hours_per_booking', String(perBooking)],
    ['max_hours_per_day', String(perDay)],
  ])

  const { previous, next, changed } = diff(
    before,
    { max_hours_per_booking: perBooking, max_hours_per_day: perDay },
    ['max_hours_per_booking', 'max_hours_per_day']
  )
  if (changed) {
    await logAction(
      req.user.id,
      'Booking rules updated',
      `Max ${perBooking} hr per booking, ${perDay ? `${perDay} hr per customer per day` : 'no daily limit'}`,
      { previous, next }
    )
  }
  res.json({ message: 'Booking rules saved' })
}