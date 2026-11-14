import { Badge } from '@/components/ui/badge'
import { StatusBadge } from '@/components/shared/status-badge'
import { usePageHeader } from '@/hooks/use-page-header'
import type { App } from '../../types'

export function AppInfoSection({ app }: { app: App }) {
  usePageHeader({
    title: app.name,
    description: app.description || app.url,
  })

  const logoUrl = app.logoPath
    ? app.logoPath.startsWith('http')
      ? app.logoPath
      : `/${app.logoPath}`
    : `https://api.dicebear.com/10.x/voxel-bot/svg?backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf,d9f2d9&seed=${encodeURIComponent(app.name)}`

  return (
    <div className="rounded-xl border bg-card p-6 space-y-4">
      <div className="flex items-start gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border bg-muted/40 overflow-hidden">
          <img src={logoUrl} alt={app.name} className="h-full w-full object-cover" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3">
            <h2 className="text-xl font-bold tracking-tight truncate">{app.name}</h2>
            <StatusBadge status={app.status === 'active' ? 'success' : 'muted'}>
              {app.status}
            </StatusBadge>
          </div>
          <a
            href={app.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm text-primary hover:underline font-medium"
          >
            {app.url}
          </a>
        </div>
      </div>
      {app.description && <p className="text-sm text-muted-foreground">{app.description}</p>}
      {app.defaultStorageTarget && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <span className="font-medium text-foreground">Default Storage Target:</span>
          <span>{app.defaultStorageTarget.name}</span>
          <StatusBadge status={app.defaultStorageTarget.status === 'active' ? 'success' : 'muted'}>
            {app.defaultStorageTarget.status === 'active' ? 'Active' : 'Inactive'}
          </StatusBadge>
        </div>
      )}
      {app.tags.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {app.tags.map((tag) => (
            <Badge key={tag} variant="secondary">
              {tag}
            </Badge>
          ))}
        </div>
      )}
    </div>
  )
}
