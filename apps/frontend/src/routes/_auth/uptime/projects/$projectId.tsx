import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { EmptyState, ErrorState, TableSkeleton } from '@/components/shared/placeholder-states'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatRelativeTime } from '@/lib/date'
import { deleteUptimeService } from '@/services/delete-uptime-service'
import { fetchUptimeMonitors } from '@/services/fetch-uptime-monitors'
import { fetchUptimeProject } from '@/services/fetch-uptime-project'
import type { UptimeMonitor, UptimeProject, UptimeService } from '@/types/uptime'
import {
  RiAddLine,
  RiArrowDownSLine,
  RiArrowRightSLine,
  RiArrowLeftLine,
  RiDeleteBinLine,
  RiEditLine,
  RiFolderLine,
  RiServerLine,
} from '@remixicon/react'
import { Await, createFileRoute, Link, useRouter } from '@tanstack/react-router'
import * as React from 'react'
import { toast } from 'sonner'
import { HealthBadge } from '@/components/shared/health-badge'
import { ProjectModal } from './-components/project-modal'
import { ServiceModal } from './-components/service-modal'

export const Route = createFileRoute('/_auth/uptime/projects/$projectId')({
  staticData: {
    breadcrumb: (data: unknown) => {
      const loaderData = data as { projectPromise?: Promise<{ name: string }> } | undefined
      if (loaderData?.projectPromise) {
        return loaderData.projectPromise.then((p) => p.name ?? 'Project Detail')
      }
      return 'Project Detail'
    },
  },
  loader: ({ params: { projectId } }) => {
    const id = Number(projectId)
    const projectPromise = fetchUptimeProject(id)
    const monitorsPromise = fetchUptimeMonitors({ projectId: id })
    return { projectPromise, monitorsPromise }
  },
  component: ProjectDetailPage,
  errorComponent: () => (
    <ErrorState
      message="Failed to load project details. Please try again."
      className="rounded-md pt-4"
    />
  ),
})

export function ProjectDetailPage() {
  const { projectPromise, monitorsPromise } = Route.useLoaderData() as {
    projectPromise: Promise<UptimeProject>
    monitorsPromise: Promise<UptimeMonitor[]>
  }

  return (
    <div className="space-y-6 pt-4">
      <Await
        promise={Promise.all([projectPromise, monitorsPromise])}
        fallback={<TableSkeleton rowCount={5} columnWidths={['w-48', 'w-32', 'w-24', 'w-24']} />}
      >
        {([project, monitors]) => <ProjectDetailContent project={project} monitors={monitors} />}
      </Await>
    </div>
  )
}

function ProjectDetailContent({
  project,
  monitors,
}: {
  project: UptimeProject
  monitors: UptimeMonitor[]
}) {
  const router = useRouter()
  const [collapsedServices, setCollapsedServices] = React.useState<Record<number, boolean>>({})
  const [serviceModalOpen, setServiceModalOpen] = React.useState(false)
  const [editingService, setEditingService] = React.useState<UptimeService | null>(null)
  const [deletingService, setDeletingService] = React.useState<UptimeService | null>(null)
  const [isDeletingService, setIsDeletingService] = React.useState(false)
  const [deleteServiceError, setDeleteServiceError] = React.useState<string | null>(null)
  const [projectModalOpen, setProjectModalOpen] = React.useState(false)

  const monitorsByServiceId = React.useMemo(() => {
    const map = new Map<number, UptimeMonitor[]>()
    for (const m of monitors) {
      const list = map.get(m.serviceId) ?? []
      list.push(m)
      map.set(m.serviceId, list)
    }
    return map
  }, [monitors])

  function toggleService(serviceId: number) {
    setCollapsedServices((prev) => ({
      ...prev,
      [serviceId]: !prev[serviceId],
    }))
  }

  async function handleDeleteServiceConfirm() {
    if (!deletingService) return
    setIsDeletingService(true)
    setDeleteServiceError(null)

    try {
      const res = await deleteUptimeService(deletingService.id)
      if (!res.success) {
        setDeleteServiceError(res.error ?? 'Failed to delete service')
        setIsDeletingService(false)
        return
      }

      toast.success('Service deleted successfully')
      await router.invalidate()
      setDeletingService(null)
    } catch (err) {
      setDeleteServiceError((err as Error).message || 'Unexpected error')
    } finally {
      setIsDeletingService(false)
    }
  }

  const services = project.services || []

  return (
    <div className="space-y-6">
      {/* Back button and title strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Link
              to="/uptime/projects"
              className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1"
            >
              <RiArrowLeftLine className="size-3.5" />
              Projects
            </Link>
          </div>
          <div className="flex items-center gap-3">
            <RiFolderLine className="size-6 text-muted-foreground" />
            <h1 className="text-xl font-bold tracking-tight">{project.name}</h1>
            <span className="text-xs font-mono text-muted-foreground">{project.slug}</span>
            <HealthBadge state={project.healthState} />
          </div>
          {project.description ? (
            <p className="text-xs text-muted-foreground max-w-2xl">{project.description}</p>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setProjectModalOpen(true)}
            className="gap-1.5"
          >
            <RiEditLine className="size-4" />
            Edit Project
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setEditingService(null)
              setServiceModalOpen(true)
            }}
            className="gap-1.5"
          >
            <RiAddLine className="size-4" />
            Add Service
          </Button>
        </div>
      </div>

      {/* Services and Monitors hierarchy */}
      {services.length === 0 ? (
        <EmptyState message="No services found in this project. Create a service to organize monitors." />
      ) : (
        <div className="space-y-4">
          {services.map((service) => {
            const serviceMonitors = monitorsByServiceId.get(service.id) || []
            const isCollapsed = Boolean(collapsedServices[service.id])

            return (
              <Card key={service.id} className="overflow-hidden">
                <CardHeader className="py-3 px-4 bg-muted/20 border-b flex flex-row items-center justify-between space-y-0">
                  <div
                    className="flex items-center gap-3 flex-1 cursor-pointer select-none"
                    onClick={() => toggleService(service.id)}
                  >
                    <button
                      type="button"
                      aria-label={
                        isCollapsed ? `Expand ${service.name}` : `Collapse ${service.name}`
                      }
                      className="text-muted-foreground hover:text-foreground p-0.5"
                    >
                      {isCollapsed ? (
                        <RiArrowRightSLine className="size-5" />
                      ) : (
                        <RiArrowDownSLine className="size-5" />
                      )}
                    </button>
                    <RiServerLine className="size-4 text-muted-foreground" />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm">{service.name}</span>
                        <HealthBadge state={service.healthState} />
                      </div>
                      {service.description ? (
                        <p className="text-xs text-muted-foreground">{service.description}</p>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-xs text-muted-foreground">
                      {serviceMonitors.length}{' '}
                      {serviceMonitors.length === 1 ? 'monitor' : 'monitors'}
                    </span>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation()
                          setEditingService(service)
                          setServiceModalOpen(true)
                        }}
                        aria-label={`Edit ${service.name}`}
                        className="h-8 w-8 p-0"
                      >
                        <RiEditLine className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation()
                          setDeleteServiceError(null)
                          setDeletingService(service)
                        }}
                        aria-label={`Delete ${service.name}`}
                        className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                      >
                        <RiDeleteBinLine className="size-4" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>

                {!isCollapsed ? (
                  <CardContent className="p-0">
                    {serviceMonitors.length === 0 ? (
                      <EmptyState
                        message="No monitors configured for this service yet."
                        className="py-6 border-0"
                      />
                    ) : (
                      <Table>
                        <TableHeader>
                          <TableRow className="hover:bg-transparent">
                            <TableHead className="w-[30%]">Monitor</TableHead>
                            <TableHead className="w-[15%]">Type</TableHead>
                            <TableHead className="w-[15%]">State</TableHead>
                            <TableHead className="w-[15%]">Criticality</TableHead>
                            <TableHead className="w-[12%]">Response Time</TableHead>
                            <TableHead className="w-[13%]">Last Check</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {serviceMonitors.map((monitor) => {
                            const lastCheckAge = monitor.lastCheckAt
                              ? formatRelativeTime(monitor.lastCheckAt) || 'just now'
                              : 'Never'
                            const responseTime =
                              monitor.responseTimeMs != null ? `${monitor.responseTimeMs} ms` : '-'

                            const targetDisplay =
                              monitor.targetUrl ||
                              (monitor.targetHost
                                ? `${monitor.targetHost}${monitor.targetPort ? `:${monitor.targetPort}` : ''}`
                                : null)

                            return (
                              <TableRow key={monitor.id}>
                                <TableCell className="font-medium text-xs">
                                  <div className="flex flex-col">
                                    <Link
                                      to="/uptime/monitors/$monitorId"
                                      params={{ monitorId: String(monitor.id) }}
                                      className="hover:underline text-primary"
                                    >
                                      {monitor.name}
                                    </Link>
                                    {targetDisplay ? (
                                      <span className="text-[11px] text-muted-foreground truncate">
                                        {targetDisplay}
                                      </span>
                                    ) : null}
                                  </div>
                                </TableCell>
                                <TableCell className="text-xs uppercase font-mono text-muted-foreground">
                                  {monitor.type}
                                </TableCell>
                                <TableCell>
                                  <HealthBadge state={monitor.state} />
                                </TableCell>
                                <TableCell>
                                  {monitor.isCritical ? (
                                    <Badge
                                      variant="outline"
                                      className="border-destructive/30 text-destructive bg-destructive/10"
                                    >
                                      Critical
                                    </Badge>
                                  ) : (
                                    <Badge
                                      variant="outline"
                                      className="text-muted-foreground border-border"
                                    >
                                      Non-critical
                                    </Badge>
                                  )}
                                </TableCell>
                                <TableCell className="text-xs font-mono">{responseTime}</TableCell>
                                <TableCell className="text-xs text-muted-foreground">
                                  {lastCheckAge}
                                </TableCell>
                              </TableRow>
                            )
                          })}
                        </TableBody>
                      </Table>
                    )}
                  </CardContent>
                ) : null}
              </Card>
            )
          })}
        </div>
      )}

      {/* Service modal (create / edit) */}
      <ServiceModal
        open={serviceModalOpen}
        onOpenChange={setServiceModalOpen}
        projectId={project.id}
        service={editingService}
      />

      {/* Project modal (edit) */}
      <ProjectModal open={projectModalOpen} onOpenChange={setProjectModalOpen} project={project} />

      {/* Delete service confirmation */}
      <ConfirmDialog
        open={Boolean(deletingService)}
        onOpenChange={(open) => {
          if (!open) {
            setDeletingService(null)
            setDeleteServiceError(null)
          }
        }}
        title="Delete Service"
        description={`Are you sure you want to delete "${deletingService?.name}"? All associated monitors will be permanently removed.`}
        confirmText="Delete"
        loading={isDeletingService}
        error={deleteServiceError}
        onConfirm={handleDeleteServiceConfirm}
      />
    </div>
  )
}
