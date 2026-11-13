import { parseOrThrow } from '../../../utils/validation.js'
import { appValidationSchema, type AppValidationInput } from './apps.schemas.js'

export function preprocessTags(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((item) => (typeof item === 'string' ? item.trim() : '')).filter(Boolean)
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    if (!trimmed) return []
    try {
      const parsed: unknown = JSON.parse(trimmed)
      if (Array.isArray(parsed)) {
        return parsed.map((item) => (typeof item === 'string' ? item.trim() : '')).filter(Boolean)
      }
    } catch {
      return trimmed
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    }
  }
  return []
}

export function validateAppInput(body: Record<string, unknown>): {
  data: AppValidationInput
  clearLogo: boolean
} {
  if (body.tags !== undefined) {
    body.tags = preprocessTags(body.tags)
  }

  if (body.default_storage_target_id !== undefined && body.default_storage_target_id !== null) {
    if (typeof body.default_storage_target_id === 'string') {
      const trimmed = body.default_storage_target_id.trim()
      if (trimmed === '' || trimmed === 'null') {
        body.default_storage_target_id = null
      } else {
        const parsed = Number(trimmed)
        body.default_storage_target_id = isNaN(parsed) ? body.default_storage_target_id : parsed
      }
    }
  }

  const clearLogo = body.clearLogo === 'true' || body.clearLogo === true
  delete body.clearLogo

  const data = parseOrThrow(appValidationSchema, body)

  return { data, clearLogo }
}
