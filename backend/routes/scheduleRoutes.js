import { Router } from 'express'
import { verifyToken, requireAdmin } from '../middleware/auth.js'
import {
  getSchedule, saveSchedule, addBlocked, deleteBlocked,
} from '../controllers/scheduleController.js'

const router = Router()
router.use(verifyToken)

router.get('/:courtId', getSchedule)
router.put('/:courtId', requireAdmin, saveSchedule)
router.post('/:courtId/blocked', requireAdmin, addBlocked)
router.delete('/blocked/:id', requireAdmin, deleteBlocked)

export default router