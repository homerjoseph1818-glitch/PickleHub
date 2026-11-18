    import { Router } from 'express'
import { verifyToken, requireAdmin } from '../middleware/auth.js'
import { getReport, exportReport } from '../controllers/reportController.js'

const router = Router()
router.use(verifyToken, requireAdmin)

router.get('/', getReport)
router.get('/export', exportReport)

export default router