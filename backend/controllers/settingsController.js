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

const toBoolFlag = (val, fallback = true) => {
  if (val === undefined || val === null || val === '') return fallback
  if (typeof val === 'boolean') return val
  return !['0', 'false', 'off'].includes(String(val).trim().toLowerCase())
}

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

/* ================= DYNAMIC PAYMENT METHODS (DEFAULT ADMIN ONLY) ================= */

export const listActivePaymentMethods = async (req, res) => {
  const [rows] = await pool.query(
    `SELECT id, code, label, account_name, account_number, instructions, qr_image, requires_receipt, is_active, sort_order
     FROM payment_methods
     WHERE is_active = 1
     ORDER BY sort_order ASC, id ASC`
  )
  res.json(rows)
}

export const listAllPaymentMethods = async (req, res) => {
  const [rows] = await pool.query(
    'SELECT * FROM payment_methods ORDER BY sort_order ASC, id ASC'
  )
  res.json(rows)
}

export const createPaymentMethod = async (req, res) => {
  const label = String(req.body.label || '').trim()
  const code = String(req.body.code || label)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')

  if (!label || !code) {
    removeFile(req.file?.filename)
    return res.status(400).json({ message: 'Payment method name is required' })
  }

  const accountName = String(req.body.account_name || '').trim() || null
  const accountNumber = String(req.body.account_number || '').trim() || null
  const instructions = String(req.body.instructions || '').trim() || null
  const requiresReceipt = toBoolFlag(req.body.requires_receipt, true) ? 1 : 0
  const sortOrder = Number.isInteger(Number(req.body.sort_order)) ? Number(req.body.sort_order) : 0
  const qrImage = req.file ? req.file.filename : null

  const [existing] = await pool.query('SELECT id FROM payment_methods WHERE code = ?', [code])
  if (existing.length) {
    removeFile(qrImage)
    return res.status(409).json({ message: 'A payment method with that code already exists' })
  }

  const [result] = await pool.query(
    `INSERT INTO payment_methods
       (code, label, account_name, account_number, instructions, qr_image, requires_receipt, is_active, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    [code, label, accountName, accountNumber, instructions, qrImage, requiresReceipt, sortOrder]
  )

  await logAction(
    req.user.id,
    'Payment method created',
    `Added payment method "${label}" (${code})`,
    { next: { id: result.insertId, code, label, requires_receipt: !!requiresReceipt } }
  )

  res.status(201).json({ id: result.insertId, message: 'Payment method added' })
}

export const updatePaymentMethod = async (req, res) => {
  const id = Number(req.params.id)
  const [[existing]] = await pool.query('SELECT * FROM payment_methods WHERE id = ?', [id])
  if (!existing) {
    removeFile(req.file?.filename)
    return res.status(404).json({ message: 'Payment method not found' })
  }

  const label = req.body.label !== undefined ? String(req.body.label).trim() : existing.label
  if (!label) {
    removeFile(req.file?.filename)
    return res.status(400).json({ message: 'Payment method label cannot be empty' })
  }

  const accountName =
    req.body.account_name !== undefined
      ? String(req.body.account_name).trim() || null
      : existing.account_name
  const accountNumber =
    req.body.account_number !== undefined
      ? String(req.body.account_number).trim() || null
      : existing.account_number
  const instructions =
    req.body.instructions !== undefined
      ? String(req.body.instructions).trim() || null
      : existing.instructions
  const requiresReceipt =
    req.body.requires_receipt !== undefined
      ? toBoolFlag(req.body.requires_receipt, !!existing.requires_receipt)
        ? 1
        : 0
      : existing.requires_receipt
  const isActive =
    req.body.is_active !== undefined
      ? toBoolFlag(req.body.is_active, !!existing.is_active)
        ? 1
        : 0
      : existing.is_active
  const sortOrder =
    req.body.sort_order !== undefined && !Number.isNaN(Number(req.body.sort_order))
      ? Number(req.body.sort_order)
      : existing.sort_order

  let qrImage = existing.qr_image
  if (req.file) {
    qrImage = req.file.filename
  } else if (toBoolFlag(req.body.remove_qr, false)) {
    qrImage = null
  }

  await pool.query(
    `UPDATE payment_methods
     SET label = ?, account_name = ?, account_number = ?, instructions = ?,
         qr_image = ?, requires_receipt = ?, is_active = ?, sort_order = ?
     WHERE id = ?`,
    [label, accountName, accountNumber, instructions, qrImage, requiresReceipt, isActive, sortOrder, id]
  )

  if (qrImage !== existing.qr_image) removeFile(existing.qr_image)

  await logAction(
    req.user.id,
    'Payment method updated',
    `Updated payment method "${label}" (${existing.code})`,
    {
      previous: { label: existing.label, is_active: !!existing.is_active },
      next: { label, is_active: !!isActive },
    }
  )

  res.json({ message: 'Payment method updated' })
}

export const deletePaymentMethod = async (req, res) => {
  const id = Number(req.params.id)
  const [[existing]] = await pool.query('SELECT * FROM payment_methods WHERE id = ?', [id])
  if (!existing) {
    return res.status(404).json({ message: 'Payment method not found' })
  }

  await pool.query('DELETE FROM payment_methods WHERE id = ?', [id])
  removeFile(existing.qr_image)

  await logAction(
    req.user.id,
    'Payment method deleted',
    `Removed payment method "${existing.label}" (${existing.code})`,
    { previous: { id: existing.id, code: existing.code, label: existing.label } }
  )

  res.json({ message: 'Payment method removed' })
}

/* ================= BOOKING & POLICY RULES ================= */

const readRules = async () => {
  const m = await readMap([
    'max_hours_per_booking',
    'max_hours_per_day',
    'reschedule_enabled',
    'reschedule_deadline_hours',
    'reschedule_after_approval_hours',
    'max_reschedules_per_booking',
  ])
  return {
    max_hours_per_booking: parseInt(m.max_hours_per_booking, 10) || 4,
    max_hours_per_day: parseInt(m.max_hours_per_day, 10) || 0,
    reschedule_enabled: toBoolFlag(m.reschedule_enabled, true),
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
  const rescheduleEnabled =
    req.body.reschedule_enabled !== undefined
      ? toBoolFlag(req.body.reschedule_enabled, before.reschedule_enabled)
      : before.reschedule_enabled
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
    ['reschedule_enabled', rescheduleEnabled ? '1' : '0'],
    ['reschedule_deadline_hours', String(deadlineHrs)],
    ['reschedule_after_approval_hours', String(afterApprovalHrs)],
    ['max_reschedules_per_booking', String(maxReschedules)],
  ])

  const nextObj = {
    max_hours_per_booking: perBooking,
    max_hours_per_day: perDay,
    reschedule_enabled: rescheduleEnabled,
    reschedule_deadline_hours: deadlineHrs,
    reschedule_after_approval_hours: afterApprovalHrs,
    max_reschedules_per_booking: maxReschedules,
  }

  const { previous, next, changed } = diff(before, nextObj, Object.keys(nextObj))
  if (changed) {
    await logAction(
      req.user.id,
      'Booking & policy rules updated',
      `Updated booking/reschedule rules (customer reschedule: ${rescheduleEnabled ? 'enabled' : 'disabled'}, deadline: ${deadlineHrs}h before play, max reschedules:${maxReschedules})`,
      { previous, next }
    )
  }
  res.json({ message: 'Policy & booking rules saved' })
}