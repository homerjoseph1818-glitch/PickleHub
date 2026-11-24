import { Router } from 'express'
import { verifyToken, requireAdmin } from '../middleware/auth.js'
import {
  getRentals, createRental, updateRental, deleteRental,
  getActivePromos, getPromos, createPromo, updatePromo, deletePromo,
} from '../controllers/pricingController.js'

const router = Router()
router.use(verifyToken)

router.get('/rentals', getRentals)
router.post('/rentals', requireAdmin, createRental)
router.put('/rentals/:id', requireAdmin, updateRental)
router.delete('/rentals/:id', requireAdmin, deleteRental)

router.get('/promos/active', getActivePromos)
router.get('/promos', requireAdmin, getPromos)
router.post('/promos', requireAdmin, createPromo)
router.put('/promos/:id', requireAdmin, updatePromo)
router.delete('/promos/:id', requireAdmin, deletePromo)

export default router