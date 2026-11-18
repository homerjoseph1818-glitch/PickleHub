import { Router } from 'express'
import { verifyToken } from '../middleware/auth.js'
import { upload } from '../middleware/upload.js'
import { getProfile, updateProfile, changePassword } from '../controllers/profileController.js'

const router = Router()
router.use(verifyToken)

router.get('/', getProfile)
router.put('/', upload.single('picture'), updateProfile)
router.put('/password', changePassword)

export default router