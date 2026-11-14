import { Avatar, AvatarBadge, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Separator } from '@/components/ui/separator'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ComponentShowcase, SectionCard } from './section-card'
import { RiArrowRightSLine } from '@remixicon/react'
import * as React from 'react'

export function NavigationSection() {
  const [collapsibleOpen, setCollapsibleOpen] = React.useState(false)

  return (
    <SectionCard
      id="section-navigation"
      title="Tabs, Navigation & Media"
      description="Tabs, collapsible panels, avatar badges, separators, and breadcrumbs"
      badge="Navigation & Media"
    >
      <div className="space-y-8">
        <ComponentShowcase
          title="Tabs"
          description="Radix-powered tab switcher with active indicator and content panels"
          tags={['Tabs', 'TabsList', 'TabsTrigger']}
        >
          <Tabs defaultValue="overview" className="w-full">
            <TabsList>
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="credentials">Credentials &amp; Auth</TabsTrigger>
              <TabsTrigger value="schedule">Schedules</TabsTrigger>
              <TabsTrigger value="logs">Execution Logs</TabsTrigger>
            </TabsList>
            <div className="mt-3 rounded-lg border p-4 bg-muted/10 text-xs">
              <TabsContent value="overview">
                <div className="space-y-1">
                  <h5 className="font-semibold text-foreground">Target Overview</h5>
                  <p className="text-muted-foreground">
                    AWS S3 storage target configured with ChaCha20-Poly1305 client encryption.
                  </p>
                </div>
              </TabsContent>
              <TabsContent value="credentials">
                <div className="space-y-1">
                  <h5 className="font-semibold text-foreground">Credentials</h5>
                  <p className="text-muted-foreground font-mono">
                    Access Key: AKIA... &bull; Secret:
                    &bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;
                  </p>
                </div>
              </TabsContent>
              <TabsContent value="schedule">
                <div className="space-y-1">
                  <h5 className="font-semibold text-foreground">Active Cron Jobs</h5>
                  <p className="text-muted-foreground">
                    Daily at 02:00 UTC (Backup) &bull; Weekly on Sunday (Verification)
                  </p>
                </div>
              </TabsContent>
              <TabsContent value="logs">
                <div className="space-y-1">
                  <h5 className="font-semibold text-foreground">Audit Log</h5>
                  <p className="text-muted-foreground font-mono text-[11px]">
                    2026-11-13 02:00:15 - Backup successful (1.42 GB)
                  </p>
                </div>
              </TabsContent>
            </div>
          </Tabs>
        </ComponentShowcase>

        <ComponentShowcase
          title="Collapsible"
          description="Interactive expand/collapse container with state management"
          tags={['Collapsible', 'Expandable']}
        >
          <Collapsible
            open={collapsibleOpen}
            onOpenChange={setCollapsibleOpen}
            className="w-full rounded-lg border bg-card p-3"
          >
            <div className="flex items-center justify-between">
              <h5 className="text-xs font-semibold">Advanced S3 Storage Target Settings</h5>
              <CollapsibleTrigger asChild>
                <Button variant="ghost" size="xs">
                  <RiArrowRightSLine
                    className={`size-4 transition-transform duration-200 ${
                      collapsibleOpen ? 'rotate-90' : ''
                    }`}
                  />
                  <span>{collapsibleOpen ? 'Hide' : 'Show'} Details</span>
                </Button>
              </CollapsibleTrigger>
            </div>
            <CollapsibleContent className="mt-3 border-t pt-3 space-y-2 text-xs text-muted-foreground">
              <p>Force Path Style: true</p>
              <p>Multipart Upload Threshold: 64 MB</p>
              <p>Connection Timeout: 15,000 ms</p>
              <p>Server-side KMS Key ID: arn:aws:kms:us-east-1:123456789012:key/default</p>
            </CollapsibleContent>
          </Collapsible>
        </ComponentShowcase>

        <ComponentShowcase
          title="Avatar: Sizes, Fallbacks & Badges"
          description="Avatar primitives with image sources, initials fallback, and status badge"
          tags={['Avatar', 'AvatarFallback', 'AvatarBadge']}
        >
          <div className="flex flex-wrap items-center gap-6">
            <div className="flex items-center gap-2">
              <Avatar size="sm">
                <AvatarImage
                  src="https://api.dicebear.com/10.x/identicon/svg?seed=small"
                  alt="Small"
                />
                <AvatarFallback>SM</AvatarFallback>
              </Avatar>
              <span className="font-mono text-xs text-muted-foreground">size="sm" (24px)</span>
            </div>

            <div className="flex items-center gap-2">
              <Avatar size="default">
                <AvatarImage
                  src="https://api.dicebear.com/10.x/identicon/svg?seed=default"
                  alt="Default"
                />
                <AvatarFallback>DF</AvatarFallback>
                <AvatarBadge />
              </Avatar>
              <span className="font-mono text-xs text-muted-foreground">
                size="default" (32px) + Badge
              </span>
            </div>

            <div className="flex items-center gap-2">
              <Avatar size="lg">
                <AvatarImage
                  src="https://api.dicebear.com/10.x/identicon/svg?seed=large"
                  alt="Large"
                />
                <AvatarFallback>LG</AvatarFallback>
                <AvatarBadge />
              </Avatar>
              <span className="font-mono text-xs text-muted-foreground">size="lg" (40px)</span>
            </div>

            <div className="flex items-center gap-2">
              <Avatar size="default">
                <AvatarFallback>MW</AvatarFallback>
              </Avatar>
              <span className="font-mono text-xs text-muted-foreground">
                Fallback Initials (MW)
              </span>
            </div>
          </div>
        </ComponentShowcase>

        <ComponentShowcase
          title="Separators: Horizontal & Vertical"
          description="Dividers for layout segments and toolbars"
          tags={['Separator', 'Divider']}
        >
          <div className="space-y-4">
            <div>
              <p className="text-xs text-muted-foreground mb-2">Horizontal Separator:</p>
              <div className="space-y-2">
                <div className="text-xs">Top section content</div>
                <Separator />
                <div className="text-xs">Bottom section content</div>
              </div>
            </div>

            <div>
              <p className="text-xs text-muted-foreground mb-2">Vertical Separator:</p>
              <div className="flex h-5 items-center space-x-4 text-xs">
                <span>Apps (12)</span>
                <Separator orientation="vertical" />
                <span>App Keys (24)</span>
                <Separator orientation="vertical" />
                <span>Targets (5)</span>
                <Separator orientation="vertical" />
                <span>Jobs (148)</span>
              </div>
            </div>
          </div>
        </ComponentShowcase>

        <ComponentShowcase
          title="Breadcrumb Navigation"
          description="Hierarchical navigation trail using Breadcrumb primitives"
          tags={['Breadcrumb', 'Navigation']}
        >
          <div className="rounded-lg border bg-card p-3">
            <Breadcrumb>
              <BreadcrumbList>
                <BreadcrumbItem>
                  <BreadcrumbLink href="#">Home</BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbLink href="#">Apps</BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbLink href="#">Postgres Backup App</BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbPage>App Keys</BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
          </div>
        </ComponentShowcase>
      </div>
    </SectionCard>
  )
}
