import type { MutationResult } from './api-types'
import { toServiceError } from './service-error'

export interface MutateOptions<TRaw = unknown, T = TRaw> extends Omit<RequestInit, 'body'> {
  body?: unknown
  fallbackError?: string
  transform?: (data: TRaw) => T
}

export async function apiFetch<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, options)
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as {
      message?: string
      error?: string
    }
    const message = body.message || body.error || `Request failed with status ${res.status}`
    throw new Error(message)
  }
  return (await res.json()) as T
}

export async function apiMutate<T, TRaw = T>(
  url: string,
  options?: MutateOptions<TRaw, T>,
): Promise<MutationResult<T>> {
  try {
    const { body, fallbackError, transform, headers, ...restOptions } = options ?? {}

    let reqHeaders: HeadersInit | undefined = headers
    let reqBody: BodyInit | undefined = undefined

    if (body !== undefined && body !== null) {
      if (
        typeof body === 'string' ||
        body instanceof FormData ||
        body instanceof URLSearchParams ||
        body instanceof Blob
      ) {
        reqBody = body
      } else {
        if (headers instanceof Headers) {
          if (!headers.has('Content-Type')) {
            headers.set('Content-Type', 'application/json')
          }
          reqHeaders = headers
        } else if (Array.isArray(headers)) {
          const hasContentType = headers.some(([k]) => k.toLowerCase() === 'content-type')
          reqHeaders = hasContentType ? headers : [...headers, ['Content-Type', 'application/json']]
        } else {
          reqHeaders = {
            'Content-Type': 'application/json',
            ...headers,
          }
        }
        reqBody = JSON.stringify(body)
      }
    }

    const res = await fetch(url, {
      ...restOptions,
      headers: reqHeaders,
      body: reqBody,
    })

    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as {
        message?: string
        error?: string
        fieldErrors?: Record<string, string[]>
      }
      return {
        success: false,
        error:
          errBody.message ||
          errBody.error ||
          fallbackError ||
          `Request failed with status ${res.status}`,
        fieldErrors: errBody.fieldErrors,
      }
    }

    const rawData = (await res.json().catch(() => ({}))) as TRaw
    const data = transform ? transform(rawData) : (rawData as unknown as T)
    return { success: true, data }
  } catch (err: unknown) {
    return toServiceError(err)
  }
}
