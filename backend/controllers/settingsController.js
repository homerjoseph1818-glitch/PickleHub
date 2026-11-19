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

/* ================= BOOKING & POLICY RULES ================= */

const readRules = async () => {
  const m = await readMap([
    'max_hours_per_booking',
    'max_hours_per_day',
    'reschedule_deadline_hours',
    'reschedule_after_approval_hours',
    'max_reschedules_per_booking',
  ])
  return {
    max_hours_per_booking: parseInt(m.max_hours_per_booking, 10) || 4,
    max_hours_per_day: parseInt(m.max_hours_per_day, 10) || 0,
    reschedule_deadline_hours:
      m.reschedule_deadline_hours !== '' ? Math.max(0, parseInt(m.reschedule_deadline_hours, 10) || 0) : 24,
    reschedule_after_approval_hours:
      m.reschedule_after_approval_hours !== '' ? Math.max(0, parseInt(m.reschedule_after_approval_hours, 10) || 0) : 0,
    max_reschedules_per_booking:
      m.max_reschedules_per_booking !== '' ? Math.max(0, parseInt(m.max_reschedules_per_booking, 10) || 0) : 1,
  }
}

export const getBookingRules = async (req, res) => {
  res.json(await readRules())
}

export const saveBookingRules = async (req, res) => {
  const before = await readRules()

  const perBooking =
    req.body.max_hours_per_booking !== undefined
      ? Number(req.body.max_hours_per_booking)
      : before.max_hours_per_booking
  const perDay =
    req.body.max_hours_per_day !== undefined
      ? Number(req.body.max_hours_per_day)
      : before.max_hours_per_day
  const deadlineHrs =
    req.body.reschedule_deadline_hours !== undefined
      ? Number(req.body.reschedule_deadline_hours)
      : before.reschedule_deadline_hours
  const afterApprovalHrs =
    req.body.reschedule_after_approval_hours !== undefined
      ? Number(req.body.reschedule_after_approval_hours)
      : before.reschedule_after_approval_hours
  const maxReschedules =
    req.body.max_reschedules_per_booking !== undefined
      ? Number(req.body.max_reschedules_per_booking)
      : before.max_reschedules_per_booking

  if (!Number.isInteger(perBooking) || perBooking < 1 || perBooking > 12) {
    return res.status(400).json({ message: 'Max hours per booking must be a whole number from 1 to 12' })
  }
  if (!Number.isInteger(perDay) || perDay < 0 || perDay > 24) {
    return res.status(400).json({ message: 'Daily limit must be a whole number from 0 to 24 (0 means no limit)' })
  }
  if (perDay > 0 && perDay < perBooking) {
    return res.status(400).json({ message: 'The daily limit cannot be lower than the max hours per booking' })
  }
  if (!Number.isInteger(deadlineHrs) || deadlineHrs < 0 || deadlineHrs > 720) {
    return res.status(400).json({ message: 'Reschedule deadline must be 0 to 720 hours before play' })
  }
  if (!Number.isInteger(afterApprovalHrs) || afterApprovalHrs < 0 || afterApprovalHrs > 720) {
    return res.status(400).json({ message: 'Post-approval reschedule window must be 0 to 720 hours (0 = no limit)' })
  }
  if (!Number.isInteger(maxReschedules) || maxReschedules < 0 || maxReschedules > 10) {
    return res.status(400).json({ message: 'Max reschedules per booking must be 0 to 10' })
  }

  await upsert([
    ['max_hours_per_booking', String(perBooking)],
    ['max_hours_per_day', String(perDay)],
    ['reschedule_deadline_hours', String(deadlineHrs)],
    ['reschedule_after_approval_hours', String(afterApprovalHrs)],
    ['max_reschedules_per_booking', String(maxReschedules)],
  ])

  const nextObj = {
    max_hours_per_booking: perBooking,
    max_hours_per_day: perDay,
    reschedule_deadline_hours: deadlineHrs,
    reschedule_after_approval_hours: afterApprovalHrs,
    max_reschedules_per_booking: maxReschedules,
  }

  const { previous, next, changed } = diff(before, nextObj, Object.keys(nextObj))
  if (changed) {
    await logAction(
      req.user.id,
      'Booking & policy rules updated',
      `Updated booking/reschedule rules (deadline: ${deadlineHrs}h before play, max reschedules: ${maxReschedules})`,
      { previous, next }
    )
  }
  res.json({ message: 'Policy & booking rules saved' })
}