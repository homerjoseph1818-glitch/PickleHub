import { Router } from 'express'
import { verifyToken, requireAdmin } from '../middleware/auth.js'
import { listLogs, logSummary, exportLogs } from '../controllers/logController.js'

const router = Router()
router.use(verifyToken, requireAdmin)

// puro GET lang: walang edit o delete ng logs
router.get('/', listLogs)
router.get('/summary', logSummary)
router.get('/export', exportLogs)

export default router