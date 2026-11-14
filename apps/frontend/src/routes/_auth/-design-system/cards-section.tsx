import { Badge } from '@/components/ui/badge'
import { StatusBadge } from '@/components/shared/status-badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { ComponentShowcase, SectionCard } from './section-card'
import {
  RiApps2AddLine,
  RiArrowRightLine,
  RiCheckboxCircleLine,
  RiMoreFill,
  RiServerLine,
  RiTimeLine,
} from '@remixicon/react'

export function CardsSection() {
  return (
    <SectionCard
      id="section-cards"
      title="Cards"
      description="Content containers, dashboard metric cards, and list item cards"
      badge="Container"
    >
      <div className="space-y-6">
        <ComponentShowcase
          title="Card Sizes: Default vs Small"
          description="Default card (16px spacing) and Small card (12px compact spacing)"
          tags={['size="default"', 'size="sm"']}
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card size="default">
              <CardHeader>
                <CardTitle>Default Size Card</CardTitle>
                <CardDescription>Uses standard padding (--card-spacing: 1rem)</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground">
                  Ideal for main section summaries, primary detail panels, and general data
                  groupings.
                </p>
              </CardContent>
              <CardFooter className="flex justify-between border-t pt-3">
                <span className="font-mono text-[11px] text-muted-foreground">Updated 10m ago</span>
                <Button size="xs" variant="outline">
                  Inspect
                </Button>
              </CardFooter>
            </Card>

            <Card size="sm">
              <CardHeader>
                <CardTitle>Small Size Card (size="sm")</CardTitle>
                <CardDescription>Uses compact padding (--card-spacing: 0.75rem)</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground">
                  Optimized for dense side panels, compact dashboard metrics, and nested widgets.
                </p>
              </CardContent>
              <CardFooter className="flex justify-between border-t pt-2">
                <span className="font-mono text-[11px] text-muted-foreground">Status: Ready</span>
                <Button size="xs" variant="ghost">
                  View
                </Button>
              </CardFooter>
            </Card>
          </div>
        </ComponentShowcase>

        <ComponentShowcase
          title="Dashboard Metric Cards"
          description="Sample KPI and status cards inspired by MeeAtWork dashboard views"
          tags={['Dashboard', 'Metrics']}
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card size="sm">
              <CardHeader className="flex flex-row items-center justify-between pb-1">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  Registered Apps
                </CardTitle>
                <RiApps2AddLine className="size-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold font-mono">12</div>
                <p className="text-[11px] text-muted-foreground mt-1 flex items-center gap-1">
                  <span className="text-emerald-500 font-semibold">+2</span> added this month
                </p>
              </CardContent>
            </Card>

            <Card size="sm">
              <CardHeader className="flex flex-row items-center justify-between pb-1">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  Storage Targets
                </CardTitle>
                <RiServerLine className="size-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold font-mono">5</div>
                <div className="text-[11px] text-muted-foreground mt-1 flex items-center gap-1">
                  <StatusBadge status="success" size="sm">
                    All Healthy
                  </StatusBadge>
                </div>
              </CardContent>
            </Card>

            <Card size="sm">
              <CardHeader className="flex flex-row items-center justify-between pb-1">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  Backup Success
                </CardTitle>
                <RiCheckboxCircleLine className="size-4 text-emerald-500" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold font-mono">99.4%</div>
                <p className="text-[11px] text-muted-foreground mt-1">1,482 jobs executed</p>
              </CardContent>
            </Card>

            <Card size="sm">
              <CardHeader className="flex flex-row items-center justify-between pb-1">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  Next Scheduled
                </CardTitle>
                <RiTimeLine className="size-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-lg font-bold font-mono truncate">02:00 UTC</div>
                <p className="text-[11px] text-muted-foreground mt-1">in 3 hours (Daily DB dump)</p>
              </CardContent>
            </Card>
          </div>
        </ComponentShowcase>

        <ComponentShowcase
          title="Card with Action Button in Header"
          description="Using CardAction slot for secondary controls or menus"
          tags={['CardAction', 'Slot']}
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>S3 Production Vault</CardTitle>
                <CardDescription>us-east-1 &bull; Bucket: meeatwork-backups-2026</CardDescription>
                <CardAction>
                  <Button size="icon-sm" variant="ghost" aria-label="Target settings">
                    <RiMoreFill />
                  </Button>
                </CardAction>
              </CardHeader>
              <CardContent className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Storage Used:</span>
                  <span className="font-mono font-medium">428.6 GB</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Verification Cron:</span>
                  <span className="font-mono font-medium">0 4 * * 0</span>
                </div>
              </CardContent>
              <CardFooter className="border-t pt-3 flex justify-between items-center">
                <Badge variant="outline">SFTP / S3 Dual Target</Badge>
                <Button size="xs" variant="outline">
                  Configure <RiArrowRightLine />
                </Button>
              </CardFooter>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Task Detail Card</CardTitle>
                <CardDescription>TASK-104 &bull; Backup encryption validation</CardDescription>
                <CardAction>
                  <StatusBadge status="warning">In Progress</StatusBadge>
                </CardAction>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground">
                  Ensure ChaCha20-Poly1305 payload headers conform to format spec before archiving
                  to remote SFTP host.
                </p>
              </CardContent>
              <CardFooter className="border-t pt-3 flex justify-between items-center">
                <span className="font-mono text-[11px] text-muted-foreground">Due Tomorrow</span>
                <Button size="xs" variant="default">
                  Open Task
                </Button>
              </CardFooter>
            </Card>
          </div>
        </ComponentShowcase>
      </div>
    </SectionCard>
  )
}
