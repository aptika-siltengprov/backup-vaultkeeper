import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { EmptyState } from '@/components/shared/placeholder-states'
import type { UptimeMonitor, UptimeService } from '../../types/index.js'
import {
  RiArrowDownSLine,
  RiArrowRightSLine,
  RiDeleteBinLine,
  RiEditLine,
  RiServerLine,
} from '@remixicon/react'
import { HealthBadge } from '../shared/health-badge.js'
import { ServiceMonitorsTable } from './service-monitors-table.js'

interface ServiceCardProps {
  service: UptimeService
  monitors: UptimeMonitor[]
  isCollapsed: boolean
  onToggle: () => void
  onEdit: () => void
  onDelete: () => void
}

export function ServiceCard({
  service,
  monitors,
  isCollapsed,
  onToggle,
  onEdit,
  onDelete,
}: ServiceCardProps) {
  return (
    <Card className="overflow-hidden">
      <CardHeader className="py-3 px-4 bg-muted/20 border-b flex flex-row items-center justify-between space-y-0">
        <div
          className="flex items-center gap-3 flex-1 cursor-pointer select-none"
          onClick={onToggle}
        >
          <button
            type="button"
            aria-label={isCollapsed ? `Expand ${service.name}` : `Collapse ${service.name}`}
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
            {monitors.length} {monitors.length === 1 ? 'monitor' : 'monitors'}
          </span>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={(e) => {
                e.stopPropagation()
                onEdit()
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
                onDelete()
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
          {monitors.length === 0 ? (
            <EmptyState
              message="No monitors configured for this service yet."
              className="py-6 border-0"
            />
          ) : (
            <ServiceMonitorsTable monitors={monitors} />
          )}
        </CardContent>
      ) : null}
    </Card>
  )
}
