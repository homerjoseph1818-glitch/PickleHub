import jwt from 'jsonwebtoken'
import pool from '../config/db.js'
import { rememberIp } from '../utils/activityLog.js'

export const verifyToken = async (req, res, next) => {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'No token provided' })
  }

  let payload
  try {
    payload = jwt.verify(header.split(' ')[1], process.env.JWT_SECRET)
  } catch {
    return res.status(401).json({ message: 'Invalid or expired token' })
  }

  // laging chine-check sa database para agad tumigil ang na-deactivate
  const [rows] = await pool.query(
    'SELECT id, role, status, is_default_admin FROM users WHERE id = ?',
    [payload.id]
  )
  const user = rows[0]
  if (!user || user.status !== 'active') {
    return res.status(401).json({ message: 'Account is not active' })
  }

  req.user = {
    id: user.id,
    role: user.role,
    isDefaultAdmin: !!user.is_default_admin,
  }
  rememberIp(user.id, req)
  next()
}

export const requireAdmin = (req, res, next) =>
  req.user.role === 'admin'
    ? next()
    : res.status(403).json({ message: 'Admin access only' })

export const requireDefaultAdmin = (req, res, next) =>
  req.user.isDefaultAdmin
    ? next()
    : res.status(403).json({ message: 'Default admin access only' })