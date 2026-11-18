import { Router } from 'express'
import { verifyToken, requireAdmin, requireDefaultAdmin } from '../middleware/auth.js'
import { upload } from '../middleware/upload.js'
import { getLocation, saveLocation } from '../controllers/locationController.js'
import {
  getPaymentSettings, savePaymentSettings, getBookingRules, saveBookingRules,
} from '../controllers/settingsController.js'

const router = Router()
router.use(verifyToken)

// payment: lahat ng naka-login ang makakabasa, default admin lang ang makakapagbago
router.get('/payment', getPaymentSettings)
router.put('/payment', requireDefaultAdmin, upload.single('qr'), savePaymentSettings)

// booking rules: kahit anong admin ang makakapagbago
router.get('/rules', getBookingRules)
router.put('/rules', requireAdmin, saveBookingRules)

// location: lahat ng naka-login ang makakabasa, default admin lang ang makakapagbago
router.get('/location', getLocation)
router.put('/location', requireDefaultAdmin, saveLocation)

export default router