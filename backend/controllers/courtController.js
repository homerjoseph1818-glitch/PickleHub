import fs from 'fs'
import pool from '../config/db.js'
import { logActivity, diff } from '../utils/activityLog.js'

const STATUSES = ['available', 'unavailable', 'maintenance']

const removeFile = (filename) => {
  if (filename) fs.unlink(`uploads/${filename}`, () => {})
}

const logAction = (adminId, action, description, extra = {}) =>
  logActivity({ userId: adminId, action, description, ...extra })

const validate = ({ name, hourly_rate, status }) => {
  if (!name?.trim()) return 'Court name is required'
  if (hourly_rate === undefined || hourly_rate === '' || isNaN(hourly_rate) || Number(hourly_rate) < 0)
    return 'A valid hourly rate is required'
  if (status && !STATUSES.includes(status)) return 'Invalid status'
  return null
}

export const getCourts = async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM courts ORDER BY id ASC')
  res.json(rows)
}

export const getCourt = async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM courts WHERE id = ?', [req.params.id])
  if (!rows.length) return res.status(404).json({ message: 'Court not found' })
  res.json(rows[0])
}

export const createCourt = async (req, res) => {
  const error = validate(req.body)
  if (error) {
    removeFile(req.file?.filename)
    return res.status(400).json({ message: error })
  }

  const { name, description, category, amenities, hourly_rate, status } = req.body
  const [result] = await pool.query(
    `INSERT INTO courts (name, description, category, amenities, image, hourly_rate, status)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      name.trim(), description || null, category || null, amenities || null,
      req.file?.filename || null, hourly_rate, status || 'available',
    ]
  )

  await logAction(req.user.id, 'Court added', `Added court "${name.trim()}" (ID ${result.insertId})`, {
    next: {
      name: name.trim(),
      category: category || null,
      hourly_rate: Number(hourly_rate),
      status: status || 'available',
    },
  })
  res.status(201).json({ message: 'Court added', id: result.insertId })
}

export const updateCourt = async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM courts WHERE id = ?', [req.params.id])
  if (!rows.length) {
    removeFile(req.file?.filename)
    return res.status(404).json({ message: 'Court not found' })
  }

  const error = validate(req.body)
  if (error) {
    removeFile(req.file?.filename)
    return res.status(400).json({ message: error })
  }

  const old = rows[0]
  const { name, description, category, amenities, hourly_rate, status } = req.body
  const image = req.file ? req.file.filename : old.image

  await pool.query(
    `UPDATE courts SET name = ?, description = ?, category = ?, amenities = ?,
     image = ?, hourly_rate = ?, status = ? WHERE id = ?`,
    [
      name.trim(), description || null, category || null, amenities || null,
      image, hourly_rate, status || old.status, req.params.id,
    ]
  )

  if (req.file) removeFile(old.image)

  const { previous, next, changed } = diff(
    old,
    {
      name: name.trim(),
      category: category || null,
      description: description || null,
      amenities: amenities || null,
      hourly_rate,
      status: status || old.status,
    },
    ['name', 'category', 'description', 'amenities', 'hourly_rate', 'status']
  )
  if (req.file) next.photo = 'New photo uploaded'

  if (changed || req.file) {
    const onlyStatus = Object.keys(next).length === 1 && next.status !== undefined
    await logAction(
      req.user.id,
      onlyStatus ? 'Court status changed' : 'Court updated',
      `${onlyStatus ? 'Changed status of' : 'Updated'} court "${name.trim()}" (ID ${req.params.id})`,
      { previous, next }
    )
  }
  res.json({ message: 'Court updated' })
}

export const deleteCourt = async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM courts WHERE id = ?', [req.params.id])
  if (!rows.length) return res.status(404).json({ message: 'Court not found' })

  try {
    await pool.query('DELETE FROM courts WHERE id = ?', [req.params.id])
  } catch (err) {
    if (err.code === 'ER_ROW_IS_REFERENCED_2') {
      return res.status(409).json({
        message: 'This court has bookings and cannot be deleted. Set it to Unavailable instead.',
      })
    }
    throw err
  }

  removeFile(rows[0].image)
  await logAction(req.user.id, 'Court deleted', `Deleted court "${rows[0].name}" (ID ${req.params.id})`, {
    previous: { name: rows[0].name, hourly_rate: Number(rows[0].hourly_rate) },
  })
  res.json({ message: 'Court deleted' })
}