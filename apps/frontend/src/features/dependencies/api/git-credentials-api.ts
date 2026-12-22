import { apiMutate } from '@/services/http-client'
import type { MutationResult } from '@/services/types'
import {
  mapGitCredentialResponse,
  type GitCredential,
  type RawGitCredentialResponse,
} from '../types/git-credential-types'

export interface CreateGitCredentialPayload {
  label: string
  username?: string | null
  allowedOrigin: string
  token: string
}

export interface UpdateGitCredentialPayload {
  label?: string
  username?: string | null
  allowedOrigin?: string
  token?: string
}

export async function fetchGitCredentials(signal?: AbortSignal): Promise<GitCredential[]> {
  const res = await fetch('/api/git-credentials', { signal })
  if (!res.ok) {
    throw new Error('Failed to fetch Git credentials')
  }
  const raw = (await res.json()) as RawGitCredentialResponse[]
  return raw.map(mapGitCredentialResponse)
}

export async function createGitCredential(
  payload: CreateGitCredentialPayload,
): Promise<MutationResult<GitCredential>> {
  return apiMutate<GitCredential, RawGitCredentialResponse>('/api/git-credentials', {
    method: 'POST',
    body: {
      label: payload.label,
      username: payload.username?.trim() || null,
      allowed_origin: payload.allowedOrigin.trim(),
      token: payload.token,
    },
    fallbackError: 'Failed to create Git credential',
    transform: mapGitCredentialResponse,
  })
}

export async function updateGitCredential(
  credentialId: number,
  payload: UpdateGitCredentialPayload,
): Promise<MutationResult<GitCredential>> {
  const body: Record<string, unknown> = {}
  if (payload.label !== undefined) body.label = payload.label
  if (payload.username !== undefined) body.username = payload.username?.trim() || null
  if (payload.allowedOrigin !== undefined) body.allowed_origin = payload.allowedOrigin.trim()
  if (payload.token !== undefined && payload.token.trim() !== '') body.token = payload.token.trim()

  return apiMutate<GitCredential, RawGitCredentialResponse>(
    `/api/git-credentials/${credentialId}`,
    {
      method: 'PUT',
      body,
      fallbackError: 'Failed to update Git credential',
      transform: mapGitCredentialResponse,
    },
  )
}

export async function deleteGitCredential(
  credentialId: number,
): Promise<MutationResult<{ message: string }>> {
  return apiMutate<{ message: string }>(`/api/git-credentials/${credentialId}`, {
    method: 'DELETE',
    fallbackError: 'Failed to delete Git credential',
  })
}
