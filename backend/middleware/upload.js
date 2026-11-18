import multer from 'multer'
import path from 'path'

const storage = multer.diskStorage({
  destination: 'uploads/',
  filename: (req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e6)}`
    cb(null, unique + path.extname(file.originalname).toLowerCase())
  },
})

const fileFilter = (req, file, cb) => {
  if (/^image\/(jpeg|png|webp)$/.test(file.mimetype)) cb(null, true)
  else cb(new Error('Only JPG, PNG or WEBP images are allowed'))
}

const make = (maxMb) =>
  multer({ storage, fileFilter, limits: { fileSize: maxMb * 1024 * 1024 } })

export const upload = make(2) // courts, QR
export const uploadReceipt = make(5) // payment screenshots