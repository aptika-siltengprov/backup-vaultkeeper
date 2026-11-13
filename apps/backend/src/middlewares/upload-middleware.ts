import type { Request, Response, NextFunction } from 'express'
import multer from 'multer'
import path from 'node:path'
import crypto from 'node:crypto'
import fs from 'node:fs'
import { JSDOM } from 'jsdom'
import createDOMPurify from 'dompurify'
import { AppError } from '../utils/app-error.js'
import { getLogoUploadDir } from '../modules/backup/apps/logo-store.js'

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

    if (req.file) {
      const isSvg =
        req.file.mimetype === 'image/svg+xml' ||
        req.file.originalname.toLowerCase().endsWith('.svg')

      if (isSvg) {
        const filePath = req.file.path
        try {
          const content = fs.readFileSync(filePath, 'utf-8')

          // 1. Initial sanitization using DOMPurify
          const dom = new JSDOM('')
          const DOMPurify = createDOMPurify(dom.window)
          const sanitizedHtml = DOMPurify.sanitize(content, {
            USE_PROFILES: { svg: true },
            FORBID_TAGS: ['foreignObject', 'iframe', 'embed', 'object', 'script'],
          })

          // 2. Parse sanitized content to check and filter details
          const cleanDom = new JSDOM(sanitizedHtml)
          const svg = cleanDom.window.document.querySelector('svg')
          if (!svg) {
            throw new AppError('Invalid SVG structure', 400)
          }

          // Strip style tags with @import or url(...) pointing to external resources
          const styles = svg.querySelectorAll('style')
          for (const style of styles) {
            const styleContent = style.textContent || ''
            if (/@import/i.test(styleContent)) {
              style.remove()
              continue
            }

            const urlRegex = /url\s*\(\s*(['"]?)([^)'"]+)\1\s*\)/gi
            let match
            let hasExternalUrl = false
            while ((match = urlRegex.exec(styleContent)) !== null) {
              const urlValue = match[2].trim()
              if (!urlValue.startsWith('#')) {
                hasExternalUrl = true
                break
              }
            }
            if (hasExternalUrl) {
              style.remove()
            }
          }

          // Verify if there is any visual content remaining
          const visualElements = svg.querySelectorAll(
            'path, rect, circle, ellipse, line, polyline, polygon, text, g, use, image',
          )
          if (visualElements.length === 0) {
            throw new AppError('SVG contains no visual elements after sanitization', 400)
          }

          // Serialize cleanly back to XML to maintain case sensitivity of attributes (e.g. viewBox)
          const serializer = new cleanDom.window.XMLSerializer()
          const finalizedSvg = serializer.serializeToString(svg)

          fs.writeFileSync(filePath, finalizedSvg, 'utf-8')
          req.file.size = Buffer.byteLength(finalizedSvg, 'utf-8')
        } catch (error) {
          // Clean up file from disk
          if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath)
          }
          if (error instanceof AppError) {
            return next(error)
          }
          const message = error instanceof Error ? error.message : 'Invalid SVG file'
          return next(new AppError(message, 400))
        }
      }
    }
    next()
  })
}
