import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { RiPlayLine } from '@remixicon/react'
import { Link } from '@tanstack/react-router'
import type { App, StorageTarget } from '../../types'

export interface QuickTriggerSectionProps {
  apps: App[]
  storageTargets?: StorageTarget[]
  onTrigger: (app: App) => void
}

export function QuickTriggerSection({
  apps,
  storageTargets = [],
  onTrigger,
}: QuickTriggerSectionProps) {
  const appsWithDefault = apps.filter((app) => app.defaultStorageTargetId !== null)
  const targetById = new Map(storageTargets.map((target) => [target.id, target]))

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold tracking-tight">Quick Trigger</h2>
      <Card className="rounded-xl bg-card">
        <CardContent className="p-0">
          {appsWithDefault.length === 0 ? (
            <div className="p-6 text-center text-sm text-muted-foreground">
              No apps have a default Storage Target configured. Configure one on the App details
              page.
            </div>
          ) : (
            <div className="divide-y">
              {appsWithDefault.map((app) => {
                const resolvedTarget =
                  app.defaultStorageTargetId !== null
                    ? (targetById.get(app.defaultStorageTargetId) ?? app.defaultStorageTarget)
                    : app.defaultStorageTarget
                const logoUrl = app.logoPath
                  ? app.logoPath.startsWith('http')
                    ? app.logoPath
                    : `/${app.logoPath}`
                  : `https://api.dicebear.com/10.x/voxel-bot/svg?backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf,d9f2d9&seed=${encodeURIComponent(app.name)}`
                return (
                  <div
                    key={app.id}
                    className="flex items-center justify-between p-4 hover:bg-muted/5 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border bg-muted/40 overflow-hidden">
                        <img src={logoUrl} alt={app.name} className="h-full w-full object-cover" />
                      </div>
                      <div className="min-w-0">
                        <Link
                          to="/projects/$projectId"
                          params={{ projectId: String(app.id) }}
                          search={{ tab: 'backups' }}
                          className="font-semibold text-sm hover:underline block truncate"
                        >
                          {app.name}
                        </Link>
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-0.5 min-w-0">
                          <span className="truncate">
                            Default: {resolvedTarget?.name ?? 'Unknown Target'}
                          </span>
                        </div>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => onTrigger(app)}
                      disabled={resolvedTarget?.status !== 'active'}
                      className="ml-2"
                    >
                      <RiPlayLine className="h-4 w-4" />
                      Trigger
                    </Button>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
