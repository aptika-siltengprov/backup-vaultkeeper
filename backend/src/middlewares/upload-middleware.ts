import type { Request, Response, NextFunction } from 'express'
import multer from 'multer'
import path from 'node:path'
import crypto from 'node:crypto'
import fs from 'node:fs'
import { AppError } from '../utils/app-error.js'
import { getLogoUploadDir } from '../services/logo-store.js'

// Ensure destination exists
const uploadDir = getLogoUploadDir()
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true })
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadDir)
  },
  filename: (_req, file, cb) => {
    const uniqueSuffix = crypto.randomBytes(8).toString('hex')
    const ext = path.extname(file.originalname)
    const nameWithoutExt = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_')
    cb(null, `${nameWithoutExt}-${uniqueSuffix}${ext}`)
  },
})

const fileFilter = (
  _req: Request,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback,
): void => {
  const allowedMimeTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/svg+xml']
  if (allowedMimeTypes.includes(file.mimetype)) {
    cb(null, true)
  } else {
    cb(new AppError('Only image files are allowed (png, jpg, webp, svg)', 400))
  }
}

const multerUpload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 500 * 1024, // 500 KB limit
  },
})

export function uploadLogo(req: Request, res: Response, next: NextFunction): void {
  multerUpload.single('logo')(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return next(new AppError('File size exceeds the 500 KB limit', 400))
        }
        return next(new AppError(`File upload error: ${err.message}`, 400))
      }
      return next(err)
    }
    next()
  })
}
