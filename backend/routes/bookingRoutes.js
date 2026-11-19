import { Router } from 'express'
import { verifyToken, requireAdmin } from '../middleware/auth.js'
import { uploadReceipt } from '../middleware/upload.js'
import {
  getAvailability, getRentals, quoteBooking, createBooking, lockSlot, releaseLock,
} from '../controllers/bookingController.js'
import {
  listAllBookings, getBookingDetail, updateBookingStatus,
} from '../controllers/bookingAdminController.js'
import { listMine, cancelMine } from '../controllers/bookingCustomerController.js'

const requireCustomer = (req, res, next) =>
  req.user.role === 'customer'
    ? next()
    : res.status(403).json({ message: 'Customer access only' })

const router = Router()
router.use(verifyToken)

// customer
router.get('/availability', getAvailability)
router.get('/rentals', getRentals)
router.post('/quote', quoteBooking)
router.post('/lock', requireCustomer, lockSlot)
router.delete('/lock/:id', requireCustomer, releaseLock)
router.post('/', requireCustomer, uploadReceipt.single('receipt'), createBooking)
router.get('/mine', requireCustomer, listMine)
router.patch('/:id/cancel', requireCustomer, cancelMine)

// admin
router.get('/admin', requireAdmin, listAllBookings)
router.get('/admin/:id', requireAdmin, getBookingDetail)
router.patch('/admin/:id/status', requireAdmin, updateBookingStatus)

export default router