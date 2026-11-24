import pool from '../config/db.js'
import { logActivity, diff } from '../utils/activityLog.js'

const PRICING_TYPES = ['per_booking', 'per_hour']
const DISCOUNT_TYPES = ['percentage', 'fixed']
const DATE = /^\d{4}-\d{2}-\d{2}$/
const CODE = /^[A-Z0-9_-]{3,30}$/

const logAction = (adminId, action, description, extra = {}) =>
  logActivity({ userId: adminId, action, description, ...extra })

/* ================= RENTALS ================= */

const validateRental = ({ name, price, pricing_type, stock }) => {
  if (!name?.trim()) return 'Item name is required'
  if (price === '' || price === undefined || isNaN(price) || Number(price) < 0)
    return 'A valid price is required'
  if (!PRICING_TYPES.includes(pricing_type)) return 'Invalid pricing type'
  if (stock === '' || stock === undefined || !Number.isInteger(Number(stock)) || Number(stock) < 0)
    return 'Stock must be a whole number (0 or more)'
  return null
}

export const getRentals = async (req, res) => {
  const where = req.user.role === 'admin' ? '' : 'WHERE is_active = 1'
  const [rows] = await pool.query(`SELECT * FROM rental_items ${where} ORDER BY id`)
  res.json(rows)
}

export const createRental = async (req, res) => {
  const error = validateRental(req.body)
  if (error) return res.status(400).json({ message: error })

  const { name, price, pricing_type, stock, is_active } = req.body
  const [result] = await pool.query(
    `INSERT INTO rental_items (name, price, pricing_type, stock, is_active)
     VALUES (?, ?, ?, ?, ?)`,
    [name.trim(), price, pricing_type, stock, is_active === false ? 0 : 1]
  )
  await logAction(req.user.id, 'Rental added', `Added rental item "${name.trim()}" (ID ${result.insertId})`)
  res.status(201).json({ message: 'Rental item added' })
}

export const updateRental = async (req, res) => {
  const error = validateRental(req.body)
  if (error) return res.status(400).json({ message: error })

  const [oldRows] = await pool.query('SELECT * FROM rental_items WHERE id = ?', [req.params.id])
  if (!oldRows.length) return res.status(404).json({ message: 'Rental item not found' })

  const { name, price, pricing_type, stock, is_active } = req.body
  await pool.query(
    `UPDATE rental_items
     SET name = ?, price = ?, pricing_type = ?, stock = ?, is_active = ?
     WHERE id = ?`,
    [name.trim(), price, pricing_type, stock, is_active ? 1 : 0, req.params.id]
  )

  const { previous, next, changed } = diff(
    oldRows[0],
    { name: name.trim(), price, pricing_type, stock, is_active: is_active ? 1 : 0 },
    ['name', 'price', 'pricing_type', 'stock', 'is_active']
  )
  if (changed) {
    await logAction(
      req.user.id,
      'Rental updated',
      `Updated rental item "${name.trim()}" (ID ${req.params.id})`,
      { previous, next }
    )
  }
  res.json({ message: 'Rental item updated' })
}

export const deleteRental = async (req, res) => {
  const [rows] = await pool.query('SELECT name FROM rental_items WHERE id = ?', [req.params.id])
  if (!rows.length) return res.status(404).json({ message: 'Rental item not found' })

  try {
    await pool.query('DELETE FROM rental_items WHERE id = ?', [req.params.id])
  } catch (err) {
    if (err.code === 'ER_ROW_IS_REFERENCED_2') {
      return res.status(409).json({
        message: 'This item is used in past bookings and cannot be deleted. Set it to inactive instead.',
      })
    }
    throw err
  }

  await logAction(req.user.id, 'Rental deleted', `Deleted rental item "${rows[0].name}" (ID ${req.params.id})`)
  res.json({ message: 'Rental item deleted' })
}

/* ================= PROMOS ================= */

const cleanCode = (code) => (code ? String(code).trim().toUpperCase() : '')

const validatePromo = ({ name, code, discount_type, discount_value, start_date, end_date }) => {
  if (!name?.trim()) return 'Promo name is required'
  if (cleanCode(code) && !CODE.test(cleanCode(code)))
    return 'Promo code must be 3-30 characters (letters, numbers, - or _)'
  if (!DISCOUNT_TYPES.includes(discount_type)) return 'Invalid discount type'
  if (discount_value === '' || discount_value === undefined || isNaN(discount_value) || Number(discount_value) <= 0)
    return 'Discount value must be greater than 0'
  if (discount_type === 'percentage' && Number(discount_value) > 100)
    return 'Percentage discount cannot be more than 100'
  if (!DATE.test(start_date || '') || !DATE.test(end_date || '')) return 'Start and end dates are required'
  if (end_date < start_date) return 'End date cannot be before the start date'
  return null
}

export const getActivePromos = async (req, res) => {
  const [rows] = await pool.query(
    `SELECT id, name, code, description, discount_type, discount_value,
            DATE_FORMAT(start_date, '%Y-%m-%d') AS start_date,
            DATE_FORMAT(end_date, '%Y-%m-%d') AS end_date
     FROM promos
     WHERE is_active = 1
       AND code IS NOT NULL
       AND start_date <= CURDATE()
       AND end_date >= CURDATE()
     ORDER BY end_date ASC, id DESC`
  )
  res.json(rows)
}

export const getPromos = async (req, res) => {
  const [rows] = await pool.query(
    `SELECT id, name, code, description, discount_type, discount_value,
            DATE_FORMAT(start_date, '%Y-%m-%d') AS start_date,
            DATE_FORMAT(end_date, '%Y-%m-%d') AS end_date,
            is_active
     FROM promos ORDER BY id DESC`
  )
  res.json(rows)
}

export const createPromo = async (req, res) => {
  const error = validatePromo(req.body)
  if (error) return res.status(400).json({ message: error })

  const { name, code, description, discount_type, discount_value, start_date, end_date, is_active } = req.body
  try {
    const [result] = await pool.query(
      `INSERT INTO promos (name, code, description, discount_type, discount_value, start_date, end_date, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        name.trim(), cleanCode(code) || null, description?.trim() || null,
        discount_type, discount_value, start_date, end_date, is_active === false ? 0 : 1,
      ]
    )
    await logAction(req.user.id, 'Promo added', `Added promo "${name.trim()}" (ID ${result.insertId})`)
    res.status(201).json({ message: 'Promo added' })
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'Promo code already exists' })
    throw err
  }
}

export const updatePromo = async (req, res) => {
  const error = validatePromo(req.body)
  if (error) return res.status(400).json({ message: error })

  const [oldRows] = await pool.query(
    `SELECT name, code, discount_type, discount_value,
            DATE_FORMAT(start_date, '%Y-%m-%d') AS start_date,
            DATE_FORMAT(end_date, '%Y-%m-%d') AS end_date, is_active
     FROM promos WHERE id = ?`,
    [req.params.id]
  )
  if (!oldRows.length) return res.status(404).json({ message: 'Promo not found' })

  const { name, code, description, discount_type, discount_value, start_date, end_date, is_active } = req.body
  const vals = {
    name: name.trim(),
    code: cleanCode(code) || null,
    discount_type,
    discount_value,
    start_date,
    end_date,
    is_active: is_active ? 1 : 0,
  }

  try {
    await pool.query(
      `UPDATE promos
       SET name = ?, code = ?, description = ?, discount_type = ?, discount_value = ?,
           start_date = ?, end_date = ?, is_active = ?
       WHERE id = ?`,
      [
        vals.name, vals.code, description?.trim() || null, discount_type, discount_value,
        start_date, end_date, vals.is_active, req.params.id,
      ]
    )
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'Promo code already exists' })
    throw err
  }

  const { previous, next, changed } = diff(oldRows[0], vals, [
    'name', 'code', 'discount_type', 'discount_value', 'start_date', 'end_date', 'is_active',
  ])
  if (changed) {
    const onlyToggle = Object.keys(next).length === 1 && next.is_active !== undefined
    const action = onlyToggle
      ? next.is_active ? 'Promo activated' : 'Promo deactivated'
      : 'Promo updated'
    await logAction(req.user.id, action, `${action}: "${vals.name}" (ID ${req.params.id})`, {
      previous,
      next,
    })
  }
  res.json({ message: 'Promo updated' })
}

export const deletePromo = async (req, res) => {
  const [rows] = await pool.query('SELECT name FROM promos WHERE id = ?', [req.params.id])
  if (!rows.length) return res.status(404).json({ message: 'Promo not found' })

  await pool.query('DELETE FROM promos WHERE id = ?', [req.params.id])
  await logAction(req.user.id, 'Promo deleted', `Deleted promo "${rows[0].name}" (ID ${req.params.id})`)
  res.json({ message: 'Promo deleted' })
}