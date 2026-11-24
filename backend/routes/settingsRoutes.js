import { Router } from 'express'
import { verifyToken, requireAdmin, requireDefaultAdmin } from '../middleware/auth.js'
import { upload } from '../middleware/upload.js'
import { getLocation, saveLocation } from '../controllers/locationController.js'
import {
  getPaymentSettings,
  savePaymentSettings,
  listActivePaymentMethods,
  listAllPaymentMethods,
  createPaymentMethod,
  updatePaymentMethod,
  deletePaymentMethod,
  getBookingRules,
  saveBookingRules,
} from '../controllers/settingsController.js'

const router = Router()
router.use(verifyToken)

// payment: lahat ng naka-login ang makakabasa, default admin lang ang makakapagbago
router.get('/payment', getPaymentSettings)
router.put('/payment', requireDefaultAdmin, upload.single('qr'), savePaymentSettings)

// dynamic multi-payment methods (GCash, Maya, etc.): default admin lang ang makakapag-manage
router.get('/payment-methods', listActivePaymentMethods)
router.get('/payment-methods/all', requireDefaultAdmin, listAllPaymentMethods)
router.post('/payment-methods', requireDefaultAdmin, upload.single('qr'), createPaymentMethod)
router.put('/payment-methods/:id', requireDefaultAdmin, upload.single('qr'), updatePaymentMethod)
router.delete('/payment-methods/:id', requireDefaultAdmin, deletePaymentMethod)

// booking rules: kahit anong admin ang makakapagbago
router.get('/rules', getBookingRules)
router.put('/rules', verifyToken, requireDefaultAdmin, saveBookingRules)

// location: lahat ng naka-login ang makakabasa, default admin lang ang makakapagbago
router.get('/location', getLocation)
router.put('/location', requireDefaultAdmin, saveLocation)

export default router