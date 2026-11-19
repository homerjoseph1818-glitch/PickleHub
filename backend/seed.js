import bcrypt from 'bcryptjs'
import dotenv from 'dotenv'
import pool from './config/db.js'
dotenv.config()

const email = 'homerjosephbautista4@gmail.com'
const password = 'Admin@123456'

const [rows] = await pool.query('SELECT id FROM users WHERE email = ?', [email])
if (rows.length) {
  console.log('Default admin already exists')
  process.exit()
}

const hash = await bcrypt.hash(password, 10)
await pool.query(
  `INSERT INTO users (full_name, email, password, role, is_default_admin, status)
   VALUES ('Default Admin', ?, ?, 'admin', 1, 'active')`,
  [email, hash]
)
console.log('Default admin created')
process.exit()