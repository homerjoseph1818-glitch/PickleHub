import { Router } from 'express'
import { verifyToken, requireAdmin } from '../middleware/auth.js'
import {
  getCustomers, getCustomer, setCustomerStatus,
} from '../controllers/customerController.js'

const router = Router()
router.use(verifyToken, requireAdmin)

router.get('/', getCustomers)
router.get('/:id', getCustomer)
router.patch('/:id/status', setCustomerStatus)

export default router