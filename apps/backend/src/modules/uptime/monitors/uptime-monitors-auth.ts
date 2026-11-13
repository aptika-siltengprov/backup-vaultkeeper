import { encrypt, decrypt, isEncrypted } from '../../../utils/encryption.js'
import { logger } from '../../../utils/logger.js'
import { config } from '../../../config/index.js'
import type { AuthConfig } from '../schemas/monitors.schemas.js'

export const SECRET_MASK = '••••••••'

export function isMaskedPlaceholder(value: unknown): boolean {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  if (trimmed === SECRET_MASK) return true
  return /^[•*]+$/.test(trimmed)
}

export function maskAuthConfig(authType: string, authConfig: AuthConfig | null): AuthConfig | null {
  if (!authConfig || authType === 'none') return null
  const masked: AuthConfig = { ...authConfig }

  if (authType === 'bearer') {
    if (masked.token) masked.token = SECRET_MASK
  } else if (authType === 'api_key') {
    if (masked.header_value) masked.header_value = SECRET_MASK
    if (masked.query_param_value) masked.query_param_value = SECRET_MASK
  } else if (authType === 'basic') {
    if (masked.password) masked.password = SECRET_MASK
  }
  return masked
}

export function encryptAuthConfig(
  authType: string,
  authConfig: AuthConfig | null | undefined,
): string | null {
  if (!authConfig || authType === 'none') return null
  return encrypt(JSON.stringify(authConfig), config.betterAuthSecret)
}

export function decryptAuthConfig(encrypted: string | null | undefined): AuthConfig | null {
  if (!encrypted) return null
  try {
    const json = isEncrypted(encrypted) ? decrypt(encrypted, config.betterAuthSecret) : encrypted
    return JSON.parse(json) as AuthConfig
  } catch (err) {
    logger.warn('Failed to decrypt or parse auth_config', { error: (err as Error).message })
    return null
  }
}

export function mergeAuthConfig(
  existingConfig: AuthConfig | null,
  newConfig: AuthConfig | null | undefined,
  authType: string,
  existingAuthType?: string | null,
): AuthConfig | null {
  if (authType === 'none') return null
  // When switching authType, discard previous credentials to prevent leaks
  const baseConfig = existingAuthType && existingAuthType !== authType ? null : existingConfig
  if (!newConfig) return baseConfig || null

  const merged: AuthConfig = { ...(baseConfig || {}), ...newConfig }

  if (authType === 'bearer') {
    if (isMaskedPlaceholder(newConfig.token) || !newConfig.token) {
      merged.token = baseConfig?.token
    }
  } else if (authType === 'api_key') {
    if (isMaskedPlaceholder(newConfig.header_value) || !newConfig.header_value) {
      merged.header_value = baseConfig?.header_value
    }
    if (isMaskedPlaceholder(newConfig.query_param_value) || !newConfig.query_param_value) {
      merged.query_param_value = baseConfig?.query_param_value
    }
  } else if (authType === 'basic') {
    if (isMaskedPlaceholder(newConfig.password) || !newConfig.password) {
      merged.password = baseConfig?.password
    }
  }
  return merged
}
