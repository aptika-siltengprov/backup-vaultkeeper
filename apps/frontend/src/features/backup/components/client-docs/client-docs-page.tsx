import { useMemo, useState } from 'react'
import { RiExternalLinkLine } from '@remixicon/react'
import { PageWrapper } from '@/components/shared/page-wrapper'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { usePageHeader } from '@/hooks/use-page-header'
import clientDocsMarkdown from '../../../../../../../CLIENT.md?raw'
import { ClientDocsConfigBar } from './client-docs-config-bar'
import { ClientDocsIntroSections } from './client-docs-intro-sections'
import { ClientDocsMultipartSections } from './client-docs-multipart-sections'
import {
  getActiveJobSnippets,
  getHeartbeatSnippets,
  getLocalUploadSnippets,
  getResultSnippets,
  getStartJobSnippets,
  getUploadUrlSnippets,
  type ClientDocsProjectOption,
  type SnippetConfig,
} from './client-docs-snippets'
import { CodeBlock } from './code-block'

interface ClientDocsPageProps {
  apps: ClientDocsProjectOption[]
}

const DEFAULT_BASE_URL =
  typeof window !== 'undefined' ? window.location.origin : 'https://manager.example.com'

export function ClientDocsPage({ apps }: ClientDocsPageProps) {
  usePageHeader({
    title: 'Client Integration Docs',
    description:
      'Reference guide and copyable snippets for integrating client apps with MeeAtWork.',
  })

  const [selectedAppId, setSelectedAppId] = useState('none')
  const [config, setConfig] = useState<SnippetConfig>({
    baseUrl: DEFAULT_BASE_URL,
    backupKey: '<YOUR_BACKUP_KEY>',
    triggerToken: '<YOUR_TRIGGER_TOKEN>',
    storageTargetId: 1,
  })

  const handleSelectApp = (appId: string) => {
    setSelectedAppId(appId)
    if (appId === 'none') {
      setConfig((prev) => ({
        ...prev,
        backupKey: '<YOUR_BACKUP_KEY>',
        storageTargetId: 1,
      }))
      return
    }
    const app = apps.find((a) => String(a.id) === appId)
    if (app) {
      setConfig((prev) => ({
        ...prev,
        storageTargetId: app.defaultStorageTargetId ?? 1,
      }))
    }
  }

  const handleChangeConfig = (patch: Partial<SnippetConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }))
  }

  const rawMarkdownHref = useMemo(() => {
    const blob = new Blob([clientDocsMarkdown], { type: 'text/plain;charset=utf-8' })
    return URL.createObjectURL(blob)
  }, [])

  return (
    <PageWrapper className="space-y-10">
      <div className="flex justify-end">
        <Button variant="outline" size="sm" asChild>
          <a href={rawMarkdownHref} target="_blank" rel="noopener noreferrer">
            <RiExternalLinkLine className="size-4" />
            View Raw Markdown (CLIENT.md)
          </a>
        </Button>
      </div>

      <ClientDocsConfigBar
        apps={apps}
        selectedAppId={selectedAppId}
        onSelectApp={handleSelectApp}
        config={config}
        onChangeConfig={handleChangeConfig}
      />

      <ClientDocsIntroSections config={config} />

      <section className="space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Badge>POST</Badge>
            <h2 className="font-mono text-base font-semibold">/api/backup-jobs/start</h2>
          </div>
          <p className="text-sm text-muted-foreground">
            <strong>Client → Manager.</strong> Self-initiate a backup job on the client&apos;s own
            schedule.
          </p>
        </div>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>
            <code className="font-mono text-xs">storage_target_id</code> is optional; if omitted,
            the Project&apos;s Default Storage Target is used.
          </li>
          <li>
            Optional <code className="font-mono text-xs">Idempotency-Key</code> header (1–128
            printable ASCII chars) safely replays <code className="font-mono text-xs">201</code> if
            the response was lost while the job is still{' '}
            <code className="font-mono text-xs">in_progress</code>.
          </li>
          <li>
            <strong>Expected responses:</strong>{' '}
            <code className="font-mono text-xs">201 Created</code> with{' '}
            <code className="font-mono text-xs">
              {'{ job_id, storage_target_id, path_prefix }'}
            </code>
            . Returns <code className="font-mono text-xs">409 Conflict</code> if the Project already
            has an active job.
          </li>
        </ul>
        <CodeBlock snippets={getStartJobSnippets(config)} />
      </section>

      <section className="space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Badge variant="outline">GET</Badge>
            <h2 className="font-mono text-base font-semibold">/api/backup-jobs/active</h2>
          </div>
          <p className="text-sm text-muted-foreground">
            <strong>Client → Manager.</strong> Crash recovery: returns the Project&apos;s currently
            active job (<code className="font-mono text-xs">triggered</code> or{' '}
            <code className="font-mono text-xs">in_progress</code>), or{' '}
            <code className="font-mono text-xs">204 No Content</code> if none is active.
          </p>
        </div>
        <CodeBlock snippets={getActiveJobSnippets(config)} />
      </section>

      <section className="space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Badge>POST</Badge>
            <h2 className="font-mono text-base font-semibold">/api/backup-jobs/:id/heartbeat</h2>
          </div>
          <p className="text-sm text-muted-foreground">
            <strong>Client → Manager.</strong> Transitions a{' '}
            <code className="font-mono text-xs">triggered</code> job to{' '}
            <code className="font-mono text-xs">in_progress</code> and extends the active job lease.
          </p>
        </div>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>
            Call immediately after accepting a trigger (within 30s) and periodically during
            long-running backups (recommended every ~5 minutes; default lease is 30 minutes).
          </li>
          <li>
            <strong>Expected responses:</strong> <code className="font-mono text-xs">200 OK</code>{' '}
            with updated <code className="font-mono text-xs">lease_expires_at</code>. Returns{' '}
            <code className="font-mono text-xs">409 Conflict</code> if the lease already expired or
            the job is in a terminal state.
          </li>
        </ul>
        <CodeBlock snippets={getHeartbeatSnippets(config)} />
      </section>

      <section className="space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Badge>POST</Badge>
            <h2 className="font-mono text-base font-semibold">/api/backup-jobs/:id/upload-url</h2>
          </div>
          <p className="text-sm text-muted-foreground">
            <strong>Client → Manager (S3 Storage Targets).</strong> Requests a short-lived,
            job-scoped presigned <code className="font-mono text-xs">PUT</code> URL. Client apps
            never receive raw S3 credentials.
          </p>
        </div>
        <CodeBlock snippets={getUploadUrlSnippets(config)} />
      </section>

      <ClientDocsMultipartSections config={config} />

      <section className="space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Badge variant="secondary">PUT</Badge>
            <h2 className="font-mono text-base font-semibold">
              /api/backup-jobs/:id/upload?file_name=...
            </h2>
          </div>
          <p className="text-sm text-muted-foreground">
            <strong>Client → Manager (Local Storage Targets).</strong> Streams the raw backup
            archive directly to disk on the manager. Send{' '}
            <code className="font-mono text-xs">X-Content-SHA256</code> for immediate integrity
            verification.
          </p>
        </div>
        <CodeBlock snippets={getLocalUploadSnippets(config)} />
      </section>

      <section className="space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Badge>POST</Badge>
            <h2 className="font-mono text-base font-semibold">/api/backup-jobs/:id/result</h2>
          </div>
          <p className="text-sm text-muted-foreground">
            <strong>Client → Manager.</strong> Reports final completion status (
            <code className="font-mono text-xs">success</code> or{' '}
            <code className="font-mono text-xs">failed</code>) so the manager can verify the
            uploaded artifact.
          </p>
        </div>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>
            On <code className="font-mono text-xs">success</code>, include{' '}
            <code className="font-mono text-xs">file_name</code>,{' '}
            <code className="font-mono text-xs">bytes_uploaded</code>, and{' '}
            <code className="font-mono text-xs">sha256</code> (optional for completed multipart S3
            jobs). On <code className="font-mono text-xs">failed</code>, include{' '}
            <code className="font-mono text-xs">error_message</code>.
          </li>
        </ul>
        <CodeBlock snippets={getResultSnippets(config)} />
      </section>
    </PageWrapper>
  )
}
