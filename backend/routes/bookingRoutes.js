import { Router } from 'express'
import { verifyToken, requireAdmin } from '../middleware/auth.js'
import { uploadReceipt } from '../middleware/upload.js'
import {
  getAvailability,
  getRentals,
  quoteBooking,
  createBooking,
  lockSlot,
  releaseLock,
  getBookingPass,
} from '../controllers/bookingController.js'
import {
  listAllBookings,
  getBookingDetail,
  updateBookingStatus,
  reviewReschedule,
  adminDirectEditSchedule,
  updateEquipmentTracking,
} from '../controllers/bookingAdminController.js'
import {
  listMine,
  cancelMine,
  requestReschedule,
} from '../controllers/bookingCustomerController.js'

const requireCustomer = (req, res, next) =>
  req.user.role === 'customer'
    ? next()
    : res.status(403).json({ message: 'Customer access only' })

const router = Router()

// QR scan pass lookup (before verifyToken so scanning via phone opens the pass cleanly)
router.get('/pass/:referenceNo', getBookingPass)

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
router.post('/:id/reschedule', requireCustomer, requestReschedule)

// admin
router.get('/admin', requireAdmin, listAllBookings)
router.get('/admin/:id', requireAdmin, getBookingDetail)
router.patch('/admin/:id/status', requireAdmin, updateBookingStatus)
router.patch('/admin/:id/schedule', requireAdmin, adminDirectEditSchedule)
router.patch('/admin/:id/equipment/:rentalId', requireAdmin, updateEquipmentTracking)
router.patch('/admin/reschedules/:reqId', requireAdmin, reviewReschedule)

export default router