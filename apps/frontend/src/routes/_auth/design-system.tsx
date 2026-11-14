import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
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
    const el = document.getElementById(id)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  return (
    <div className="space-y-6 pt-4 pb-20 transition-all">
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

      {/* Main layout with sticky jump sidebar */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[240px_1fr]">
        {/* Sticky section index */}
        <aside className="sticky top-20 hidden lg:block space-y-4 rounded-none border bg-card p-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <RiCompass3Line className="size-4" />
              <span>Catalog Index</span>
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

          <nav className="space-y-1 max-h-[calc(100vh-16rem)] overflow-y-auto pr-1">
            {filteredNav.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollTo(item.id)}
                className={`flex w-full items-center justify-between px-2 py-1.5 text-left text-xs transition-colors hover:bg-muted/60 ${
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
        </aside>

        {/* Catalog Content */}
        <main className="min-w-0 space-y-10">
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
      </div>
    </div>
  )
}
