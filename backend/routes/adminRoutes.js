import { Router } from 'express'
import pool from '../config/db.js'
import { verifyToken, requireDefaultAdmin } from '../middleware/auth.js'
import { logActivity } from '../utils/activityLog.js'

const router = Router()
router.use(verifyToken, requireDefaultAdmin)

// lahat ng admin (pending muna, tapos active, inactive, rejected)
router.get('/', async (req, res) => {
  const [rows] = await pool.query(
    `SELECT id, full_name, email, contact_number, status, is_default_admin, created_at
     FROM users WHERE role = 'admin'
     ORDER BY FIELD(status, 'pending', 'active', 'inactive', 'rejected'), created_at DESC`
  )
  res.json(rows)
})

const change = (from, to, label) => async (req, res) => {
  const [before] = await pool.query(
    `SELECT full_name, status FROM users
     WHERE id = ? AND role = 'admin' AND is_default_admin = 0`,
    [req.params.id]
  )

  const [result] = await pool.query(
    `UPDATE users SET status = ?
     WHERE id = ? AND role = 'admin' AND is_default_admin = 0 AND status IN (?)`,
    [to, req.params.id, from]
  )
  if (!result.affectedRows) {
    return res.status(404).json({ message: 'Admin not found or action not allowed' })
  }

  await logActivity({
    userId: req.user.id,
    action: `Admin ${label}`,
    description: `${label} admin account "${before[0]?.full_name}" (ID ${req.params.id})`,
    previous: { status: before[0]?.status },
    next: { status: to },
  })
  res.json({ message: `Admin ${label}` })
}

router.patch('/:id/approve', change(['pending', 'rejected'], 'active', 'approved'))
router.patch('/:id/reject', change(['pending'], 'rejected', 'rejected'))
router.patch('/:id/deactivate', change(['active'], 'inactive', 'deactivated'))
router.patch('/:id/activate', change(['inactive'], 'active', 'reactivated'))

export default router