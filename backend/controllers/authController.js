import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import pool from '../config/db.js'
import { validatePassword } from '../utils/password.js'
import { logActivity, clientIp } from '../utils/activityLog.js'

const register = (role) => async (req, res) => {
  const { full_name, email, contact_number, password } = req.body
  if (!full_name || !email || !password) {
    return res.status(400).json({ message: 'Name, email and password are required' })
  }
  
  const pwError = validatePassword(password)
  if (pwError) return res.status(400).json({ message: pwError })

  const [exists] = await pool.query('SELECT id FROM users WHERE email = ?', [email])
  if (exists.length) {
    return res.status(409).json({ message: 'Email already registered' })
  }

  const hash = await bcrypt.hash(password, 10)
  const status = role === 'admin' ? 'pending' : 'active'

  const [result] = await pool.query(
    `INSERT INTO users (full_name, email, contact_number, password, role, status)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [full_name, email, contact_number || null, hash, role, status]
  )

  await logActivity({
    userId: result.insertId,
    action: role === 'admin' ? 'Admin registration submitted' : 'Account created',
    description:
      role === 'admin'
        ? `${full_name} requested admin access`
        : `New customer account: ${full_name}`,
    ip: clientIp(req),
  })

  res.status(201).json({
    message: role === 'admin'
      ? 'Admin request submitted. Please wait for approval.'
      : 'Account created. You can now sign in.',
  })
}

export const registerCustomer = register('customer')
export const registerAdmin = register('admin')

const failedLogin = (req, user, email, reason) =>
  logActivity({
    userId: user?.id ?? null,
    action: 'Failed login attempt',
    description: `Failed login for "${String(email).slice(0, 100)}": ${reason}`,
    ip: clientIp(req),
  })

export const login = async (req, res) => {
  const { email, password } = req.body
  if (!email || !password) {
    return res.status(400).json({ message: 'Email and password are required' })
  }

  const [rows] = await pool.query('SELECT * FROM users WHERE email = ?', [email])
  const user = rows[0]

  if (!user || !(await bcrypt.compare(password, user.password))) {
    await failedLogin(req, user, email, user ? 'wrong password' : 'unknown email')
    return res.status(401).json({ message: 'Invalid email or password' })
  }
  if (user.status === 'pending') {
    await failedLogin(req, user, email, 'account pending approval')
    return res.status(403).json({ message: 'Your account is still waiting for approval' })
  }
  if (user.status === 'rejected') {
    await failedLogin(req, user, email, 'admin request was rejected')
    return res.status(403).json({ message: 'Your admin request was rejected' })
  }
  if (user.status === 'inactive') {
    await failedLogin(req, user, email, 'account is deactivated')
    return res.status(403).json({ message: 'Your account is deactivated' })
  }

  const token = jwt.sign(
    { id: user.id, role: user.role, isDefaultAdmin: !!user.is_default_admin },
    process.env.JWT_SECRET,
    { expiresIn: '1d' }
  )

  await logActivity({
    userId: user.id,
    action: 'User logged in',
    description: `${user.full_name} logged in`,
    ip: clientIp(req),
  })

  res.json({
    token,
    user: {
      id: user.id,
      full_name: user.full_name,
      email: user.email,
      role: user.role,
      is_default_admin: !!user.is_default_admin,
      profile_picture: user.profile_picture || null,
    },
  })
}

export const logout = async (req, res) => {
  await logActivity({
    userId: req.user.id,
    action: 'User logged out',
    description: 'Logged out',
  })
  res.json({ message: 'Logged out' })
}