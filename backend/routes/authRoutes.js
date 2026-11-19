import { Router } from 'express'
import {
  registerCustomer,
  registerAdmin,
  login,
  logout,
  forgotPassword,
  resetPassword,
} from '../controllers/authController.js'
import { verifyToken } from '../middleware/auth.js'

const router = Router()

router.post('/register', registerCustomer)
router.post('/register-admin', registerAdmin)
router.post('/login', login)
router.post('/logout', verifyToken, logout)
router.post('/forgot-password', forgotPassword)
router.post('/reset-password', resetPassword)

export default router