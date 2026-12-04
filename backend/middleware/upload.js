import multer from 'multer'
import { v2 as cloudinary } from 'cloudinary'

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
})

const storage = multer.memoryStorage()

const fileFilter = (req, file, cb) => {
  if (/^image\/(jpeg|png|webp)$/.test(file.mimetype)) cb(null, true)
  else cb(new Error('Only JPG, PNG or WEBP images are allowed'))
}

const make = (maxMb) =>
  multer({ storage, fileFilter, limits: { fileSize: maxMb * 1024 * 1024 } })

export const upload = make(2) // courts, QR
export const uploadReceipt = make(5) // payment screenshots

export const uploadToCloudinary = (file, folder = 'picklehub') => {
  if (!file?.buffer) return Promise.resolve(null)

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder, resource_type: 'image' },
      (error, result) => {
        if (error) return reject(error)
        resolve(result.secure_url)
      }
    )
    stream.end(file.buffer)
  })
}