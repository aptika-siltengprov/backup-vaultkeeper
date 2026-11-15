import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { PageWrapper } from '@/components/shared/page-wrapper'
import { useTheme } from '@/components/theme-provider'
import { usePageHeader } from '@/hooks/use-page-header'
import {
  RiCommandLine,
  RiCompass3Line,
  RiMoonLine,
  RiPaletteLine,
  RiSearchLine,
  RiSunLine,
} from '@remixicon/react'
import { createFileRoute } from '@tanstack/react-router'
import * as React from 'react'

import { BadgesSection } from './-design-system/badges-section'
import { ButtonsSection } from './-design-system/buttons-section'
import { CardsSection } from './-design-system/cards-section'
import { FeedbackSection } from './-design-system/feedback-section'
import { FormsSection } from './-design-system/forms-section'
import { IconsSection } from './-design-system/icons-section'
import { NavigationSection } from './-design-system/navigation-section'
import { OverlaysSection } from './-design-system/overlays-section'
import { TablesSection } from './-design-system/tables-section'
import { TokensSection } from './-design-system/tokens-section'
import { TypographySection } from './-design-system/typography-section'

export const Route = createFileRoute('/_auth/design-system')({
  staticData: {
    breadcrumb: 'Design System',
    title: 'Design System',
    description: 'Centralized visual catalog of UI components, design tokens, and styles',
  },
  component: DesignSystemPage,
})

const NAV_SECTIONS = [
  { id: 'section-colors', label: 'Colors & Tokens', category: 'Foundation' },
  { id: 'section-spacing', label: 'Spacing Scale', category: 'Foundation' },
  { id: 'section-borders', label: 'Borders & Radii', category: 'Foundation' },
  { id: 'section-shadows', label: 'Shadows & Elevation', category: 'Foundation' },
  { id: 'section-typography', label: 'Typography', category: 'Foundation' },
  { id: 'section-icons', label: 'RemixIcon Icons', category: 'Foundation' },
  { id: 'section-buttons', label: 'Buttons', category: 'Elements' },
  { id: 'section-badges', label: 'Badges & Indicators', category: 'Elements' },
  { id: 'section-forms', label: 'Forms & Inputs', category: 'Forms' },
  { id: 'section-cards', label: 'Cards & Metrics', category: 'Layout' },
  { id: 'section-tables', label: 'Tables & DataTable', category: 'Data' },
  { id: 'section-overlays', label: 'Dialogs & Drawers', category: 'Overlays' },
  { id: 'section-feedback', label: 'Alerts & Loading', category: 'Feedback' },
  { id: 'section-navigation', label: 'Navigation & Media', category: 'Navigation' },
]

export function DesignSystemPage() {
  const { theme, setTheme } = useTheme()
  const [searchQuery, setSearchQuery] = React.useState('')
  const [activeSection, setActiveSection] = React.useState('section-colors')
  const [openNav, setOpenNav] = React.useState(false)

  const filteredNav = React.useMemo(() => {
    if (!searchQuery.trim()) return NAV_SECTIONS
    const q = searchQuery.toLowerCase()
    return NAV_SECTIONS.filter(
      (item) => item.label.toLowerCase().includes(q) || item.category.toLowerCase().includes(q),
    )
  }, [searchQuery])

  usePageHeader({
    title: 'Design System',
    description: 'Centralized visual catalog of UI components, design tokens, and styles',
  })

  const scrollTo = (id: string) => {
    setActiveSection(id)
    setOpenNav(false)
    const el = document.getElementById(id)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  return (
    <PageWrapper className="space-y-12 pb-20 transition-all">
      {/* Header bar */}
      <div className="border rounded-xl bg-card p-4 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <RiPaletteLine className="size-6 text-primary" />
              <h2 className="font-heading text-xl font-bold tracking-tight">Design System</h2>
              <Badge variant="outline" className="font-mono text-[10px]">
                v1.0 &bull; MeeAtWork
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Centralized visual catalog of UI components, design tokens, styles, and interactive
              variants.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center border rounded-lg bg-muted/40 p-1">
              <span className="px-2 font-mono text-[11px] text-muted-foreground">Theme:</span>
              <Button
                size="xs"
                variant={theme === 'light' ? 'default' : 'ghost'}
                onClick={() => setTheme('light')}
                className="h-6 gap-1 px-2"
                aria-label="Light mode"
              >
                <RiSunLine className="size-3.5" />
                <span>Light</span>
              </Button>
              <Button
                size="xs"
                variant={theme === 'dark' ? 'default' : 'ghost'}
                onClick={() => setTheme('dark')}
                className="h-6 gap-1 px-2"
                aria-label="Dark mode"
              >
                <RiMoonLine className="size-3.5" />
                <span>Dark</span>
              </Button>
              <Button
                size="xs"
                variant={theme === 'system' ? 'default' : 'ghost'}
                onClick={() => setTheme('system')}
                className="h-6 gap-1 px-2"
                aria-label="System theme"
              >
                <RiCommandLine className="size-3.5" />
                <span>System</span>
              </Button>
            </div>
          </div>
        </div>

        {/* Quick stat summary banner */}
        <div className="mt-4 grid grid-cols-2 gap-2 border-t pt-4 sm:grid-cols-4 font-mono text-xs">
          <div className="border rounded-lg p-2">
            <span className="text-[10px] text-muted-foreground block">Component Groups</span>
            <span className="font-semibold text-foreground">11 Categories</span>
          </div>
          <div className="border rounded-lg p-2">
            <span className="text-[10px] text-muted-foreground block">Corner Radius Standard</span>
            <span className="font-semibold text-foreground">0.625rem (10px)</span>
          </div>
          <div className="border rounded-lg p-2">
            <span className="text-[10px] text-muted-foreground block">Primary Typography</span>
            <span className="font-semibold text-foreground">Figtree Variable</span>
          </div>
          <div className="border rounded-lg p-2">
            <span className="text-[10px] text-muted-foreground block">Icon Library</span>
            <span className="font-semibold text-foreground">@remixicon/react</span>
          </div>
        </div>
      </div>

      {/* Catalog Content */}
      <main className="min-w-0 space-y-12">
        <TokensSection />
        <TypographySection />
        <IconsSection />
        <ButtonsSection />
        <BadgesSection />
        <FormsSection />
        <CardsSection />
        <TablesSection />
        <OverlaysSection />
        <FeedbackSection />
        <NavigationSection />
      </main>

      {/* Floating Quick Jump Button */}
      <div className="fixed right-6 bottom-6 z-40">
        <Popover open={openNav} onOpenChange={setOpenNav}>
          <PopoverTrigger asChild>
            <Button
              size="lg"
              className="h-11 rounded-full shadow-lg gap-2 px-4 border bg-primary text-primary-foreground hover:bg-primary/90"
              aria-label="Quick jump to section"
            >
              <RiCompass3Line className="size-4" />
              <span className="text-xs font-semibold">Quick Jump</span>
            </Button>
          </PopoverTrigger>
          <PopoverContent
            side="top"
            align="end"
            sideOffset={8}
            className="w-72 space-y-3 p-3 shadow-xl rounded-xl border bg-card"
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="flex items-center gap-1.5">
                  <RiCompass3Line className="size-4 text-primary" />
                  Catalog Index
                </span>
                <span className="font-mono text-[10px] text-muted-foreground">
                  {filteredNav.length} sections
                </span>
              </div>
              <div className="relative">
                <Input
                  placeholder="Filter sections..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-7 text-xs pr-7"
                />
                <RiSearchLine className="absolute right-2 top-2 size-3.5 text-muted-foreground pointer-events-none" />
              </div>
            </div>

            <nav className="space-y-1 max-h-72 overflow-y-auto pr-1">
              {filteredNav.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollTo(item.id)}
                  className={`flex w-full items-center justify-between px-2.5 py-1.5 text-left text-xs rounded-md transition-colors hover:bg-muted/80 ${
                    activeSection === item.id
                      ? 'border-l-2 border-primary bg-muted font-medium text-foreground'
                      : 'text-muted-foreground'
                  }`}
                >
                  <span className="truncate">{item.label}</span>
                  <span className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground/80">
                    {item.category}
                  </span>
                </button>
              ))}
              {filteredNav.length === 0 ? (
                <p className="px-2 py-2 text-xs text-muted-foreground">No sections match query.</p>
              ) : null}
            </nav>
          </PopoverContent>
        </Popover>
      </div>
    </PageWrapper>
  )
}
