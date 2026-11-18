import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
import pool from './config/db.js'
import authRoutes from './routes/authRoutes.js'
import adminRoutes from './routes/adminRoutes.js'
import courtRoutes from './routes/courtRoutes.js'
import customerRoutes from './routes/customerRoutes.js'
import scheduleRoutes from './routes/scheduleRoutes.js'
import pricingRoutes from './routes/pricingRoutes.js'
import settingsRoutes from './routes/settingsRoutes.js'
import bookingRoutes from './routes/bookingRoutes.js'
import profileRoutes from './routes/profileRoutes.js'
import logRoutes from './routes/logRoutes.js'
import dashboardRoutes from './routes/dashboardRoutes.js'
import reportRoutes from './routes/reportRoutes.js'
dotenv.config()

const app = express()
app.use(cors())
app.use(express.json())
app.use('/uploads', express.static('uploads'))
app.use('/api/dashboard', dashboardRoutes)
app.use('/api/reports', reportRoutes)

app.get('/api/health', async (req, res) => {
  const [rows] = await pool.query('SELECT 1 AS ok')
  res.json({ status: 'running', db: rows[0].ok === 1 })
})

app.use('/api/auth', authRoutes)
app.use('/api/admins', adminRoutes)
app.use('/api/courts', courtRoutes)
app.use('/api/customers', customerRoutes)
app.use('/api/schedules', scheduleRoutes)
app.use('/api/pricing', pricingRoutes)
app.use('/api/settings', settingsRoutes)
app.use('/api/bookings', bookingRoutes)
app.use('/api/profile', profileRoutes)
app.use('/api/logs', logRoutes)

// error handler
app.use((err, req, res, next) => {
  if (err.status) return res.status(err.status).json({ message: err.message })

  const isUpload = err.name === 'MulterError' || err.message?.startsWith('Only JPG')
  if (!isUpload) console.error(err)
  res.status(isUpload ? 400 : 500).json({
    message: isUpload ? err.message : 'Server error',
  })
})

app.listen(process.env.PORT, () =>
  console.log(`Server running on port ${process.env.PORT}`))