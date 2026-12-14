import type { AgentKeyMetadata, CreateAgentKeyPayload, CreatedAgentKey } from '../types/agent-key'

export async function fetchAgentKeys(signal?: AbortSignal): Promise<AgentKeyMetadata[]> {
  const res = await fetch('/api/agent-keys', { signal })
  if (!res.ok) throw new Error('Failed to fetch agent keys')
  return (await res.json()) as AgentKeyMetadata[]
}

export async function createAgentKey(payload: CreateAgentKeyPayload): Promise<CreatedAgentKey> {
  const res = await fetch('/api/agent-keys', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as {
      message?: string
      error?: string
      errors?: Record<string, string[]>
    }
    const firstFieldError = data.errors ? Object.values(data.errors).flat()[0] : undefined
    throw new Error(firstFieldError || data.message || data.error || 'Failed to create agent key')
  }
  return (await res.json()) as CreatedAgentKey
}

export async function revokeAgentKey(keyId: number): Promise<void> {
  const res = await fetch(`/api/agent-keys/${keyId}`, { method: 'DELETE' })
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { message?: string; error?: string }
    throw new Error(data.message || data.error || 'Failed to revoke agent key')
  }
}
