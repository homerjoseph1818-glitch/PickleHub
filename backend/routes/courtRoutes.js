import { Router } from 'express'
import { verifyToken, requireAdmin } from '../middleware/auth.js'
import { upload } from '../middleware/upload.js'
import {
  getCourts, getCourt, createCourt, updateCourt, deleteCourt,
} from '../controllers/courtController.js'

const router = Router()
router.use(verifyToken)

router.get('/', getCourts)
router.get('/:id', getCourt)
router.post('/', requireAdmin, upload.single('image'), createCourt)
router.put('/:id', requireAdmin, upload.single('image'), updateCourt)
router.delete('/:id', requireAdmin, deleteCourt)

export default router