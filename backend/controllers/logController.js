import pool from '../config/db.js'

const ROLES = ['super_admin', 'admin', 'customer']
const TYPES = ['login', 'logout', 'create', 'update', 'delete', 'approve', 'reject', 'cancel', 'archive']
const MODULES = [
  'Authentication', 'Court Management', 'Booking Management', 'Customer Management',
  'Schedule Management', 'Pricing and Promo Management', 'Admin Management', 'System Settings',
]
const DATE = /^\d{4}-\d{2}-\d{2}$/

const FROM = 'FROM activity_logs l LEFT JOIN users u ON u.id = l.admin_id'
const COLUMNS = `l.id, l.admin_id, COALESCE(u.full_name, 'Unknown user') AS user_name,
  l.user_role, l.action, l.module, l.action_type, l.description, l.ip_address,
  l.previous_value, l.new_value, l.created_at`

// sino ang pwedeng makakita ng ano (ipinapatupad dito sa backend)
const scope = (req) =>
  req.user.isDefaultAdmin
    ? { sql: '', params: [] }
    : {
        sql: "(l.admin_id = ? OR (l.user_role = 'customer' AND l.module = 'Booking Management'))",
        params: [req.user.id],
      }

const buildFilters = (req) => {
  const s = scope(req)
  const where = s.sql ? [s.sql] : []
  const params = [...s.params]

  const { search = '', role, action_type, module, from, to } = req.query

  const q = String(search).trim()
  if (q) {
    const like = `%${q}%`
    const idMatch = q.match(/^(?:act-?)?0*(\d+)$/i)
    where.push(
      `(u.full_name LIKE ? OR l.description LIKE ? OR l.module LIKE ? OR l.action LIKE ?${
        idMatch ? ' OR l.id = ?' : ''
      })`
    )
    params.push(like, like, like, like)
    if (idMatch) params.push(Number(idMatch[1]))
  }
  if (ROLES.includes(role)) {
    where.push('l.user_role = ?')
    params.push(role)
  }
  if (TYPES.includes(action_type)) {
    where.push('l.action_type = ?')
    params.push(action_type)
  }
  if (MODULES.includes(module)) {
    where.push('l.module = ?')
    params.push(module)
  }
  if (DATE.test(from || '')) {
    where.push('DATE(l.created_at) >= ?')
    params.push(from)
  }
  if (DATE.test(to || '')) {
    where.push('DATE(l.created_at) <= ?')
    params.push(to)
  }

  return { clause: where.length ? `WHERE ${where.join(' AND ')}` : '', params }
}

const parse = (s) => {
  if (!s) return null
  try {
    return JSON.parse(s)
  } catch {
    return s
  }
}

export const listLogs = async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1)
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20))
  const { clause, params } = buildFilters(req)

  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total ${FROM} ${clause}`, params)

  const [rows] = await pool.query(
    `SELECT ${COLUMNS} ${FROM} ${clause}
     ORDER BY l.created_at DESC, l.id ASC
     LIMIT ? OFFSET ?`,
    [...params, limit, (page - 1) * limit]
  )

  res.json({
    rows: rows.map((r) => ({
      ...r,
      previous_value: parse(r.previous_value),
      new_value: parse(r.new_value),
    })),
    total,
    page,
    limit,
  })
}

export const logSummary = async (req, res) => {
  const s = scope(req)
  const where = s.sql ? `WHERE ${s.sql}` : ''
  const and = s.sql ? `AND ${s.sql}` : ''

  const [[t]] = await pool.query(`SELECT COUNT(*) AS total FROM activity_logs l ${where}`, s.params)
  const [[d]] = await pool.query(
    `SELECT COUNT(*) AS today FROM activity_logs l WHERE DATE(l.created_at) = CURDATE() ${and}`,
    s.params
  )
  const [[a]] = await pool.query(
    `SELECT COUNT(DISTINCT l.admin_id) AS admins FROM activity_logs l
     WHERE l.user_role IN ('super_admin', 'admin')
       AND l.created_at >= (NOW() - INTERVAL 7 DAY) ${and}`,
    s.params
  )

  res.json({ total: t.total, today: d.today, active_admins: a.admins })
}

/* ---------- CSV ---------- */
const csvCell = (v) => {
  let s = v == null ? '' : String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}` // iwas CSV injection
  return `"${s.replace(/"/g, '""')}"`
}

export const exportLogs = async (req, res) => {
  const { clause, params } = buildFilters(req)

  const [rows] = await pool.query(
    `SELECT ${COLUMNS} ${FROM} ${clause}
     ORDER BY l.created_at DESC, l.id ASC
     LIMIT 10000`,
    params
  )

  const header = [
    'Activity ID', 'User', 'Role', 'Action', 'Module', 'Type',
    'Description', 'IP Address', 'Previous Value', 'New Value', 'Date and Time',
  ]
  const lines = [
    header,
    ...rows.map((r) => [
      `ACT-${String(r.id).padStart(6, '0')}`,
      r.user_name,
      r.user_role,
      r.action,
      r.module,
      r.action_type,
      r.description,
      r.ip_address,
      r.previous_value,
      r.new_value,
      new Date(r.created_at).toLocaleString('sv-SE'), // YYYY-MM-DD HH:mm:ss
    ]),
  ].map((cols) => cols.map(csvCell).join(','))

  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="activity-logs-${new Date().toLocaleDateString('en-CA')}.csv"`
  )
  res.send('\uFEFF' + lines.join('\r\n'))
}