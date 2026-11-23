import { Badge } from '@/components/ui/badge'
import {
  getMultipartAbortSnippets,
  getMultipartCompleteSnippets,
  getMultipartInitiateSnippets,
  getMultipartPartsSnippets,
} from './client-docs-multipart-snippets'
import type { SnippetConfig } from './client-docs-snippets'
import { CodeBlock } from './code-block'

interface ClientDocsMultipartSectionsProps {
  config: SnippetConfig
}

export function ClientDocsMultipartSections({ config }: ClientDocsMultipartSectionsProps) {
  return (
    <>
      <section className="space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Badge>POST</Badge>
            <h2 className="font-mono text-base font-semibold">
              /api/backup-jobs/:id/multipart-uploads
            </h2>
          </div>
          <p className="text-sm text-muted-foreground">
            <strong>Client → Manager (S3 Multipart Upload).</strong> Initiates a multipart upload
            for large objects (&gt; 5 GiB) or unknown-length streams (e.g.,{' '}
            <code className="font-mono text-xs">pg_dump | gzip</code>). At most one{' '}
            <code className="font-mono text-xs">open</code> upload is allowed per job.
          </p>
        </div>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>
            <strong>Expected responses:</strong>{' '}
            <code className="font-mono text-xs">201 Created</code> (or{' '}
            <code className="font-mono text-xs">200 OK</code> if re-initiated idempotently with the
            same <code className="font-mono text-xs">file_name</code>) with{' '}
            <code className="font-mono text-xs">{'{ upload_id, file_path, status }'}</code>.
          </li>
        </ul>
        <CodeBlock snippets={getMultipartInitiateSnippets(config)} />
      </section>

      <section className="space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Badge>POST</Badge>
            <h2 className="font-mono text-base font-semibold">
              /api/backup-jobs/:id/multipart-uploads/:uploadId/parts
            </h2>
          </div>
          <p className="text-sm text-muted-foreground">
            <strong>Client → Manager (S3 Multipart Upload).</strong> Requests presigned{' '}
            <code className="font-mono text-xs">PUT</code> URLs for 1–100 unique part numbers (in{' '}
            <code className="font-mono text-xs">1..10000</code>). Batch{' '}
            <code className="font-mono text-xs">part_numbers</code> (up to 100 per call) to minimize
            round-trips.
          </p>
        </div>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>
            Upload each part (&gt;= 5 MiB except final part) with{' '}
            <code className="font-mono text-xs">PUT upload_url</code> (no{' '}
            <code className="font-mono text-xs">BACKUP_KEY</code> header) and capture the{' '}
            <code className="font-mono text-xs">ETag</code> response header.
          </li>
        </ul>
        <CodeBlock snippets={getMultipartPartsSnippets(config)} />
      </section>

      <section className="space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Badge>POST</Badge>
            <h2 className="font-mono text-base font-semibold">
              /api/backup-jobs/:id/multipart-uploads/:uploadId/complete
            </h2>
          </div>
          <p className="text-sm text-muted-foreground">
            <strong>Client → Manager (S3 Multipart Upload).</strong> Completes the S3 multipart
            upload by submitting all{' '}
            <code className="font-mono text-xs">{'{ part_number, etag }'}</code> pairs, then call{' '}
            <code className="font-mono text-xs">/result</code> to finalize the job.
          </p>
        </div>
        <CodeBlock snippets={getMultipartCompleteSnippets(config)} />
      </section>

      <section className="space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Badge>POST</Badge>
            <h2 className="font-mono text-base font-semibold">
              /api/backup-jobs/:id/multipart-uploads/:uploadId/abort
            </h2>
          </div>
          <p className="text-sm text-muted-foreground">
            <strong>Client → Manager (S3 Multipart Upload).</strong> Aborts an{' '}
            <code className="font-mono text-xs">open</code> multipart upload on S3 so incomplete
            parts do not accumulate storage charges.
          </p>
        </div>
        <CodeBlock snippets={getMultipartAbortSnippets(config)} />
      </section>
    </>
  )
}
