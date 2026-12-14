import { useState } from 'react'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { DataTable } from '@/components/shared/data-table'
import { PageWrapper } from '@/components/shared/page-wrapper'
import { EmptyState, TableSkeleton } from '@/components/shared/placeholder-states'
import { usePageHeader } from '@/hooks/use-page-header'
import { RiAddLine } from '@remixicon/react'
import { Await, useRouter } from '@tanstack/react-router'
import { toast } from 'sonner'
import { revokeAgentKey } from '../../api/agent-keys-api'
import type { AgentKeyMetadata } from '../../types/agent-key'
import type { Project } from '../../types/project'
import { getAgentKeyColumns } from './agent-key-columns'
import { CreateAgentKeyDialog } from './create-agent-key-dialog'

export interface AgentKeysPageProps {
  keysPromise: Promise<AgentKeyMetadata[]>
  projectsPromise: Promise<Project[]>
}

export function AgentKeysPage({ keysPromise, projectsPromise }: AgentKeysPageProps) {
  const router = useRouter()
  const [createOpen, setCreateOpen] = useState(false)
  const [revokeTarget, setRevokeTarget] = useState<AgentKeyMetadata | null>(null)
  const [revokeError, setRevokeError] = useState<string | null>(null)
  const [revoking, setRevoking] = useState(false)

  usePageHeader({
    title: 'Agent Keys',
    description: 'Issue temporary, rate-limited bearer keys for AI agents on Tasks',
    action: {
      label: 'Create Agent Key',
      icon: <RiAddLine className="size-4" />,
      onClick: () => setCreateOpen(true),
    },
  })

  const handleRevokeConfirm = async () => {
    if (!revokeTarget) return
    setRevoking(true)
    setRevokeError(null)
    try {
      await revokeAgentKey(revokeTarget.id)
      toast.success(`Revoked agent key '${revokeTarget.label}'`)
      setRevokeTarget(null)
      await router.invalidate()
    } catch (err) {
      setRevokeError(err instanceof Error ? err.message : 'Failed to revoke agent key')
    } finally {
      setRevoking(false)
    }
  }

  return (
    <PageWrapper>
      <Await
        promise={Promise.all([keysPromise, projectsPromise])}
        fallback={<TableSkeleton columnWidths={['w-28', 'w-24', 'w-24']} />}
      >
        {([keys, projects]) => (
          <>
            {keys.length === 0 ? (
              <EmptyState message="No agent keys created yet" />
            ) : (
              <DataTable
                columns={getAgentKeyColumns((key) => setRevokeTarget(key))}
                data={keys}
                searchableColumns={['label']}
              />
            )}
            <CreateAgentKeyDialog
              open={createOpen}
              onOpenChange={setCreateOpen}
              projects={projects}
              onCreated={() => void router.invalidate()}
            />
            <ConfirmDialog
              open={revokeTarget !== null}
              onOpenChange={(open) => {
                if (!open) {
                  setRevokeTarget(null)
                  setRevokeError(null)
                }
              }}
              title="Revoke Agent Key"
              description={`Are you sure you want to revoke '${revokeTarget?.label ?? ''}'? Any agent using this key will immediately lose access.`}
              confirmText="Revoke"
              onConfirm={handleRevokeConfirm}
              error={revokeError}
              loading={revoking}
            />
          </>
        )}
      </Await>
    </PageWrapper>
  )
}
