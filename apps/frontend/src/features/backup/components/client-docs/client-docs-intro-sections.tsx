import { Badge } from '@/components/ui/badge'
import { resolveStorageTargetId, type SnippetConfig } from './client-docs-snippets'

interface ClientDocsIntroSectionsProps {
  config: SnippetConfig
}

export function ClientDocsIntroSections({ config }: ClientDocsIntroSectionsProps) {
  const storageTargetId = resolveStorageTargetId(config.storageTargetId)

  return (
    <>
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
              <code className="font-mono text-xs">/upload-url</code>,{' '}
              <code className="font-mono text-xs">/multipart-uploads</code>, or{' '}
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
            <code className="font-mono text-xs">/multipart-uploads</code> /{' '}
            <code className="font-mono text-xs">/upload</code>). Otherwise the manager sweeps the
            job to <code className="font-mono text-xs">failed</code> (
            <code className="font-mono text-xs">failure_reason: &quot;startup_timeout&quot;</code>).
          </li>
        </ul>
        <pre className="overflow-x-auto rounded-md border bg-muted/50 p-4 text-xs leading-relaxed font-mono">
          <code>{`// Inbound JSON payload from MeeAtWork Manager
{
  "job_id": "bk_8ea2f35a1b2c3d4e5f6a7b8c9d0e1f2a",
  "storage_target_id": ${storageTargetId}
}`}</code>
        </pre>
      </section>
    </>
  )
}
