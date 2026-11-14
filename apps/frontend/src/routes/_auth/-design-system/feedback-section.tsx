import { EmptyState, ErrorState, TableSkeleton } from '@/components/shared/placeholder-states'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Skeleton } from '@/components/ui/skeleton'
import { ComponentShowcase, SectionCard } from './section-card'
import {
  RiAddLine,
  RiCheckboxCircleLine,
  RiCloseCircleLine,
  RiErrorWarningLine,
  RiInbox2Line,
  RiInformationLine,
  RiLoader2Line,
  RiLoaderLine,
  RiRefreshLine,
} from '@remixicon/react'
import { toast } from 'sonner'

export function FeedbackSection() {
  const triggerSuccessToast = () => {
    toast.success('Backup completed successfully', {
      description: 'Snapshot 98a1-001 archived to AWS S3 in 42s.',
    })
  }

  const triggerErrorToast = () => {
    toast.error('Connection timeout to storage target', {
      description: 'Failed to authenticate with SFTP host 192.168.1.100.',
    })
  }

  const triggerWarningToast = () => {
    toast.warning('Storage quota approaching limit', {
      description: 'Primary S3 bucket is at 88% capacity.',
    })
  }

  const triggerInfoToast = () => {
    toast.info('Verification job scheduled', {
      description: 'Scheduled for tonight at 02:00 UTC.',
    })
  }

  const triggerPromiseToast = () => {
    const promise = new Promise((resolve) => setTimeout(resolve, 2000))
    toast.promise(promise, {
      loading: 'Executing database backup snapshot...',
      success: 'Database backup snapshot completed!',
      error: 'Failed to create backup snapshot',
    })
  }

  return (
    <SectionCard
      id="section-feedback"
      title="Alerts, Loading & Feedback"
      description="Sonner toast notifications, skeletons, spinners, and placeholder empty states"
      badge="Feedback"
    >
      <div className="space-y-8">
        <ComponentShowcase
          title="Toast Notifications (Sonner)"
          description="Interactive buttons to trigger styled toasts with icons and descriptions"
          tags={['Sonner', 'toast.success', 'toast.error', 'toast.promise']}
        >
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={triggerSuccessToast}
              className="text-emerald-600 dark:text-emerald-400"
            >
              <RiCheckboxCircleLine />
              Success Toast
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={triggerErrorToast}
              className="text-destructive"
            >
              <RiCloseCircleLine />
              Error Toast
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={triggerWarningToast}
              className="text-amber-600 dark:text-amber-400"
            >
              <RiErrorWarningLine />
              Warning Toast
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={triggerInfoToast}
              className="text-blue-600 dark:text-blue-400"
            >
              <RiInformationLine />
              Info Toast
            </Button>

            <Button variant="secondary" size="sm" onClick={triggerPromiseToast}>
              <RiLoader2Line className="animate-spin" />
              Promise / Async Toast
            </Button>
          </div>
        </ComponentShowcase>

        <ComponentShowcase
          title="Skeletons & Placeholder Loaders"
          description="Skeleton primitives for content placeholders and TableSkeleton"
          tags={['Skeleton', 'TableSkeleton', 'animate-pulse']}
        >
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <Card>
              <CardContent className="space-y-3">
                <span className="font-mono text-xs text-muted-foreground">
                  Custom Component Skeleton:
                </span>
                <div className="flex items-center gap-3">
                  <Skeleton className="size-10 rounded-full" />
                  <div className="space-y-1.5 flex-1">
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                </div>
                <div className="space-y-2 pt-2">
                  <Skeleton className="h-20 w-full" />
                  <div className="flex gap-2 justify-end">
                    <Skeleton className="h-7 w-20" />
                    <Skeleton className="h-7 w-24" />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-2">
                <span className="font-mono text-xs text-muted-foreground">
                  Shared TableSkeleton:
                </span>
                <TableSkeleton rowCount={3} columnWidths={['w-16', 'w-32', 'w-24', 'w-20']} />
              </CardContent>
            </Card>
          </div>
        </ComponentShowcase>

        <ComponentShowcase
          title="Spinners & Loading Icons"
          description="Spinning indicator icons for inline actions and loading buttons"
          tags={['RiLoaderLine', 'RiLoader2Line', 'animate-spin']}
        >
          <Card>
            <CardContent className="flex flex-wrap items-center gap-6">
              <div className="flex items-center gap-2">
                <RiLoaderLine className="size-5 animate-spin text-muted-foreground" />
                <span className="text-xs font-mono">RiLoaderLine (size-5)</span>
              </div>
              <div className="flex items-center gap-2">
                <RiLoader2Line className="size-5 animate-spin text-primary" />
                <span className="text-xs font-mono">RiLoader2Line (size-5)</span>
              </div>
              <div className="flex items-center gap-2">
                <RiRefreshLine className="size-5 animate-spin text-emerald-500" />
                <span className="text-xs font-mono">RiRefreshLine (Spin)</span>
              </div>
              <Button size="sm" disabled>
                <RiLoader2Line className="animate-spin" />
                Button Loading State
              </Button>
            </CardContent>
          </Card>
        </ComponentShowcase>

        <ComponentShowcase
          title="Empty & Error Placeholder States"
          description="Empty component primitive, shared EmptyState, and ErrorState"
          tags={['Empty', 'EmptyState', 'ErrorState']}
        >
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <Card>
              <CardContent className="space-y-3">
                <span className="font-mono text-xs text-muted-foreground">Empty Primitive:</span>
                <Empty className="border border-dashed py-8">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <RiInbox2Line />
                    </EmptyMedia>
                    <EmptyTitle>No Backup Jobs Found</EmptyTitle>
                    <EmptyDescription>
                      Get started by creating your first scheduled backup or trigger one manually.
                    </EmptyDescription>
                  </EmptyHeader>
                  <EmptyContent>
                    <Button size="sm">
                      <RiAddLine />
                      Create Backup Job
                    </Button>
                  </EmptyContent>
                </Empty>
              </CardContent>
            </Card>

            <div className="space-y-4">
              <Card>
                <CardContent className="space-y-2">
                  <span className="font-mono text-xs text-muted-foreground">
                    Shared EmptyState:
                  </span>
                  <EmptyState message="No storage targets configured yet" />
                </CardContent>
              </Card>

              <Card>
                <CardContent className="space-y-2">
                  <span className="font-mono text-xs text-muted-foreground">
                    Shared ErrorState:
                  </span>
                  <ErrorState message="Failed to connect to backend API" />
                </CardContent>
              </Card>
            </div>
          </div>
        </ComponentShowcase>
      </div>
    </SectionCard>
  )
}
