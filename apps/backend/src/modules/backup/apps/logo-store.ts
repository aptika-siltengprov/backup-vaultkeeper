import fs from 'node:fs'
import path from 'node:path'

export const LOGO_UPLOAD_DIR = 'uploads/logos'

export function storeLogo(filename: string): string {
  return `${LOGO_UPLOAD_DIR}/${filename}`
}

export function getLogoUploadDir(): string {
  return path.resolve(process.cwd(), LOGO_UPLOAD_DIR)
}

export function removeLogo(logoPath: string): void {
  const absolutePath = path.resolve(process.cwd(), logoPath)
  if (fs.existsSync(absolutePath)) {
    fs.unlinkSync(absolutePath)
  }
}
