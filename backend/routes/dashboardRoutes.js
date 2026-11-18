import { Router } from 'express'
import { verifyToken, requireAdmin } from '../middleware/auth.js'
import { getDashboard } from '../controllers/dashboardController.js'

const router = Router()
router.use(verifyToken, requireAdmin)

router.get('/', getDashboard)

export default router