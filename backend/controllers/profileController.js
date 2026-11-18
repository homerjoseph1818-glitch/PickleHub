import fs from 'fs'
import bcrypt from 'bcryptjs'
import pool from '../config/db.js'
import { HttpError } from '../utils/httpError.js'
import { validatePassword } from '../utils/password.js'
import { logActivity, diff } from '../utils/activityLog.js'

const removeFile = (filename) => {
  if (filename) fs.unlink(`uploads/${filename}`, () => {})
}

const logAdmin = (req, action, description, extra = {}) =>
  logActivity({ userId: req.user.id, action, description, ...extra })

export const getProfile = async (req, res) => {
  const [rows] = await pool.query(
    `SELECT id, full_name, email, contact_number, role, is_default_admin,
            profile_picture, created_at
     FROM users WHERE id = ?`,
    [req.user.id]
  )
  if (!rows.length) throw new HttpError(404, 'Account not found')
  res.json({ ...rows[0], is_default_admin: !!rows[0].is_default_admin })
}

export const updateProfile = async (req, res) => {
  const fullName = (req.body.full_name || '').trim()
  const contact = (req.body.contact_number || '').trim()

  if (fullName.length < 2) {
    removeFile(req.file?.filename)
    throw new HttpError(400, 'Please enter your full name')
  }
  if (contact && !/^[0-9+\s-]{7,20}$/.test(contact)) {
    removeFile(req.file?.filename)
    throw new HttpError(400, 'Invalid contact number')
  }

  const [rows] = await pool.query(
    'SELECT full_name, contact_number, profile_picture FROM users WHERE id = ?',
    [req.user.id]
  )
  const old = rows[0]?.profile_picture || null

  let picture = old
  if (req.file) picture = req.file.filename
  else if (req.body.remove_picture === 'true') picture = null

  await pool.query(
    'UPDATE users SET full_name = ?, contact_number = ?, profile_picture = ? WHERE id = ?',
    [fullName, contact || null, picture, req.user.id]
  )
  if (picture !== old) removeFile(old)

  const { previous, next, changed } = diff(
    rows[0] || {},
    { full_name: fullName, contact_number: contact || null },
    ['full_name', 'contact_number']
  )
  if (picture !== old) next.photo = picture ? 'Photo changed' : 'Photo removed'
  if (changed || picture !== old) {
    await logAdmin(req, 'Profile updated', 'Updated own profile', { previous, next })
  }
  res.json({
    message: 'Profile updated',
    user: { full_name: fullName, contact_number: contact || null, profile_picture: picture },
  })
}

export const changePassword = async (req, res) => {
  const { current_password, new_password } = req.body

  if (!current_password || !new_password) {
    throw new HttpError(400, 'Please fill in all password fields')
  }
  const pwError = validatePassword(new_password)
  if (pwError) throw new HttpError(400, pwError)
  if (new_password === current_password) {
    throw new HttpError(400, 'New password must be different from the current one')
  }

  const [rows] = await pool.query('SELECT password FROM users WHERE id = ?', [req.user.id])
  if (!rows.length || !(await bcrypt.compare(current_password, rows[0].password))) {
    // 400 (hindi 401) para hindi ma-logout ang user
    throw new HttpError(400, 'Current password is incorrect')
  }

  const hash = await bcrypt.hash(new_password, 10)
  await pool.query('UPDATE users SET password = ? WHERE id = ?', [hash, req.user.id])

  await logAdmin(req, 'Password changed', 'Changed own password')
  res.json({ message: 'Password changed' })
}