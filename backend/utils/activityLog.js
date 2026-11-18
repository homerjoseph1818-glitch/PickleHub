import pool from '../config/db.js'

// action -> [module, action type]
const META = {
  // Authentication
  'User logged in': ['Authentication', 'login'],
  'User logged out': ['Authentication', 'logout'],
  'Failed login attempt': ['Authentication', 'login'],
  'Account created': ['Authentication', 'create'],
  'Password changed': ['Authentication', 'update'],
  'Profile updated': ['Authentication', 'update'],
  // Court Management
  'Court added': ['Court Management', 'create'],
  'Court updated': ['Court Management', 'update'],
  'Court status changed': ['Court Management', 'update'],
  'Court deleted': ['Court Management', 'delete'],
  // Booking Management
  'Booking created': ['Booking Management', 'create'],
  'Booking approved': ['Booking Management', 'approve'],
  'Booking rejected': ['Booking Management', 'reject'],
  'Booking completed': ['Booking Management', 'update'],
  'Booking cancelled': ['Booking Management', 'cancel'],
  'Booking paid': ['Booking Management', 'update'],
  'Payment receipt reviewed': ['Booking Management', 'update'],
  // Customer Management
  'Customer deactivated': ['Customer Management', 'archive'],
  'Customer reactivated': ['Customer Management', 'update'],
  // Schedule Management
  'Schedule updated': ['Schedule Management', 'update'],
  'Slot blocked': ['Schedule Management', 'create'],
  'Slot unblocked': ['Schedule Management', 'delete'],
  // Pricing and Promo Management
  'Rental added': ['Pricing and Promo Management', 'create'],
  'Rental updated': ['Pricing and Promo Management', 'update'],
  'Rental deleted': ['Pricing and Promo Management', 'delete'],
  'Promo added': ['Pricing and Promo Management', 'create'],
  'Promo updated': ['Pricing and Promo Management', 'update'],
  'Promo activated': ['Pricing and Promo Management', 'update'],
  'Promo deactivated': ['Pricing and Promo Management', 'update'],
  'Promo deleted': ['Pricing and Promo Management', 'delete'],
  // Admin Management
  'Admin registration submitted': ['Admin Management', 'create'],
  'Admin approved': ['Admin Management', 'approve'],
  'Admin rejected': ['Admin Management', 'reject'],
  'Admin deactivated': ['Admin Management', 'archive'],
  'Admin reactivated': ['Admin Management', 'update'],
  // System Settings
  'Booking rules updated': ['System Settings', 'update'],
  'Payment settings updated': ['System Settings', 'update'],
}

/* ---------- IP address ---------- */
const lastIp = new Map()

export const clientIp = (req) =>
  (req.ip || req.socket?.remoteAddress || '').replace(/^::ffff:/, '') || null

// ang huling IP ng user (galing sa huli niyang request)
export const rememberIp = (userId, req) => lastIp.set(userId, clientIp(req))

/* ---------- previous / new values ---------- */
const norm = (v) => (v === undefined || v === null || v === '' ? '' : String(v).trim())

const same = (a, b) => {
  const x = norm(a)
  const y = norm(b)
  if (x !== '' && y !== '' && !isNaN(Number(x)) && !isNaN(Number(y))) {
    return Number(x) === Number(y)
  }
  return x === y
}

// kinukumpara ang luma at bago, at ibabalik lang ang nagbago
export const diff = (oldObj, newObj, keys) => {
  const previous = {}
  const next = {}
  for (const k of keys) {
    if (!same(oldObj[k], newObj[k])) {
      previous[k] = oldObj[k] ?? null
      next[k] = newObj[k] ?? null
    }
  }
  return { previous, next, changed: Object.keys(next).length > 0 }
}

const toJson = (obj) => (obj && Object.keys(obj).length ? JSON.stringify(obj) : null)

/* ---------- ang logger ---------- */
// Hindi kailanman ilalagay dito ang password o token.
export const logActivity = async ({
  userId = null,
  action,
  description = '',
  previous = null,
  next = null,
  module,
  type,
  ip,
}) => {
  try {
    const meta = META[action] || ['System Settings', 'update']

    // role ng user sa oras ng aksyon
    let role = null
    if (userId) {
      const [rows] = await pool.query('SELECT role, is_default_admin FROM users WHERE id = ?', [userId])
      if (rows[0]) {
        role =
          rows[0].role === 'admin'
            ? rows[0].is_default_admin
              ? 'super_admin'
              : 'admin'
            : 'customer'
      }
    }

    await pool.query(
      `INSERT INTO activity_logs
         (admin_id, user_role, action, module, action_type, description, ip_address, previous_value, new_value)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId, role, action, module || meta[0], type || meta[1], description,
        ip || lastIp.get(userId) || null, toJson(previous), toJson(next),
      ]
    )
  } catch (err) {
    // hindi dapat masira ang mismong aksyon kapag pumalya ang pag-log
    console.error('Failed to write activity log:', err.message)
  }
}