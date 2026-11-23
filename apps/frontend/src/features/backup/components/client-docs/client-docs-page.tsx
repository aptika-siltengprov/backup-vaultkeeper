import { useMemo, useState } from 'react'
import { RiExternalLinkLine } from '@remixicon/react'
import { PageWrapper } from '@/components/shared/page-wrapper'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { usePageHeader } from '@/hooks/use-page-header'
import clientDocsMarkdown from '../../../../../../../CLIENT.md?raw'
import type { App } from '../../types'
import { ClientDocsConfigBar } from './client-docs-config-bar'
import {
  getHeartbeatSnippets,
  getLocalUploadSnippets,
  getResultSnippets,
  getStartJobSnippets,
  getUploadUrlSnippets,
  type SnippetConfig,
} from './client-docs-snippets'
import { CodeBlock } from './code-block'

interface ClientDocsPageProps {
  apps: App[]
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
        storageTargetId: prev.storageTargetId,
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

      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold tracking-tight">Authentication &amp; Environment</h2>
          <p className="text-sm text-muted-foreground">
            Client apps must construct <strong>all</strong> manager API URLs from{' '}
            <code className="font-mono text-xs">BACKUP_MONITOR_URL</code>. Outbound triggers from
            the manager do <strong>not</strong> include a{' '}
            <code className="font-mono text-xs">callback_url</code>. Only{' '}
            <strong>one active Backup Job</strong> (
            <code className="font-mono text-xs">triggered</code> or{' '}
            <code className="font-mono text-xs">in_progress</code>) is allowed per Project at a
            time.
          </p>
        </div>
        <div className="space-y-2 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="font-mono">
              BACKUP_KEY
            </Badge>
            <span className="text-muted-foreground">
              Project-scoped secret (<code className="font-mono text-xs">mw_...</code>) sent as{' '}
              <code className="font-mono text-xs">Authorization: Bearer &lt;BACKUP_KEY&gt;</code> on
              all client-to-manager requests.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="font-mono">
              TRIGGER_TOKEN
            </Badge>
            <span className="text-muted-foreground">
              Project-scoped secret (<code className="font-mono text-xs">trig_...</code>) used to
              verify inbound trigger requests from the manager.
            </span>
          </div>
        </div>
        <div className="space-y-1 text-sm text-muted-foreground">
          <p className="font-medium text-foreground">Job State Machine</p>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <strong className="text-foreground">Manager-triggered:</strong>{' '}
              <code className="font-mono text-xs">triggered</code> →{' '}
              <code className="font-mono text-xs">in_progress</code> (via{' '}
              <code className="font-mono text-xs">/heartbeat</code>,{' '}
              <code className="font-mono text-xs">/upload-url</code>, or{' '}
              <code className="font-mono text-xs">/upload</code> within 30s) →{' '}
              <code className="font-mono text-xs">success</code> or{' '}
              <code className="font-mono text-xs">failed</code>. If the trigger HTTP call fails or
              is cancelled, the job becomes <code className="font-mono text-xs">rejected</code>.
            </li>
            <li>
              <strong className="text-foreground">Self-initiated:</strong>{' '}
              <code className="font-mono text-xs">/start</code> creates the job directly in{' '}
              <code className="font-mono text-xs">in_progress</code> with an active lease →{' '}
              <code className="font-mono text-xs">success</code> or{' '}
              <code className="font-mono text-xs">failed</code>.
            </li>
          </ul>
        </div>
      </section>

      <section className="space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Badge>POST</Badge>
            <h2 className="font-mono text-base font-semibold">/api/backup/trigger</h2>
          </div>
          <p className="text-sm text-muted-foreground">
            <strong>Manager → Client.</strong> Sent by MeeAtWork when an operator or schedule
            triggers a backup.
          </p>
        </div>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>
            Verify{' '}
            <code className="font-mono text-xs">Authorization: Bearer {config.triggerToken}</code>{' '}
            against your configured <code className="font-mono text-xs">TRIGGER_TOKEN</code>.
          </li>
          <li>
            Return <code className="font-mono text-xs">202 Accepted</code> (or any{' '}
            <code className="font-mono text-xs">2xx</code>) within <strong>10 seconds</strong> and
            run the backup asynchronously. Do <strong>not</strong> return a{' '}
            <code className="font-mono text-xs">3xx</code> redirect (redirects are treated as
            trigger failures).
          </li>
          <li>
            <strong>30-second startup window:</strong> The job starts in{' '}
            <code className="font-mono text-xs">triggered</code> status and must transition to{' '}
            <code className="font-mono text-xs">in_progress</code> within{' '}
            <strong>30 seconds</strong> by calling{' '}
            <code className="font-mono text-xs">/heartbeat</code> (or{' '}
            <code className="font-mono text-xs">/upload-url</code> /{' '}
            <code className="font-mono text-xs">/upload</code>). Otherwise the manager sweeps the
            job to <code className="font-mono text-xs">failed</code> (
            <code className="font-mono text-xs">failure_reason: &quot;startup_timeout&quot;</code>).
          </li>
        </ul>
        <pre className="overflow-x-auto rounded-md border bg-muted/50 p-4 text-xs leading-relaxed font-mono">
          <code>{`// Inbound JSON payload from MeeAtWork Manager
{
  "job_id": "bk_8ea2f35a1b2c3d4e5f6a7b8c9d0e1f2a",
  "storage_target_id": ${config.storageTargetId}
}`}</code>
        </pre>
      </section>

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
            has an active job or if the idempotency key is reused with a different target or after
            terminal state.
          </li>
        </ul>
        <CodeBlock snippets={getStartJobSnippets(config)} />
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
            the job is in a terminal state (stop the backup if you receive{' '}
            <code className="font-mono text-xs">409</code>).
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
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>
            <code className="font-mono text-xs">file_name</code> is required (valid basename; no{' '}
            <code className="font-mono text-xs">/</code>,{' '}
            <code className="font-mono text-xs">\</code>,{' '}
            <code className="font-mono text-xs">..</code>, or null bytes).{' '}
            <code className="font-mono text-xs">content_type</code>,{' '}
            <code className="font-mono text-xs">content_length</code>, and{' '}
            <code className="font-mono text-xs">sha256</code> (64-char hex) are optional but
            strongly recommended so S3 enforces the digest and{' '}
            <code className="font-mono text-xs">/result</code> verifies in O(1) via{' '}
            <code className="font-mono text-xs">HeadObject</code>.
          </li>
          <li>
            <strong>Expected responses:</strong> <code className="font-mono text-xs">200 OK</code>{' '}
            with{' '}
            <code className="font-mono text-xs">
              {'{ upload_url, method, file_path, expires_at, required_headers }'}
            </code>
            . URL TTL is clamped to{' '}
            <code className="font-mono text-xs">
              min(BACKUP_PRESIGNED_URL_TTL_SECONDS, remaining_lease_seconds)
            </code>{' '}
            (default max 900s / 15m).
          </li>
          <li>
            Upload directly via <code className="font-mono text-xs">PUT upload_url</code> including
            all <code className="font-mono text-xs">required_headers</code>. Do <strong>not</strong>{' '}
            send <code className="font-mono text-xs">Authorization: Bearer &lt;BACKUP_KEY&gt;</code>{' '}
            to S3.
          </li>
        </ul>
        <CodeBlock snippets={getUploadUrlSnippets(config)} />
      </section>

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
            archive directly to disk on the manager.
          </p>
        </div>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>
            Compute the SHA-256 locally and send it in the{' '}
            <code className="font-mono text-xs">X-Content-SHA256</code> header so the manager
            verifies transfer integrity immediately.
          </li>
          <li>
            <strong>Expected responses:</strong> <code className="font-mono text-xs">200 OK</code>{' '}
            with{' '}
            <code className="font-mono text-xs">{'{ file_path, bytes_uploaded, sha256 }'}</code>.
          </li>
        </ul>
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
          <li>
            <strong>Expected responses:</strong> <code className="font-mono text-xs">200 OK</code>{' '}
            with the final job status (<code className="font-mono text-xs">success</code> or{' '}
            <code className="font-mono text-xs">failed</code>) after the manager verifies file
            existence, byte size, and SHA-256 on the Storage Target.
          </li>
        </ul>
        <CodeBlock snippets={getResultSnippets(config)} />
      </section>
    </PageWrapper>
  )
}
