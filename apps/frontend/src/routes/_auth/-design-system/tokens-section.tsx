import { ComponentShowcase, SectionCard } from './section-card'

interface TokenInfo {
  name: string
  cssVar: string
  bgClass: string
  textClass?: string
  lightValue: string
  darkValue: string
  description: string
}

const CORE_COLOR_TOKENS: TokenInfo[] = [
  {
    name: 'Background',
    cssVar: '--background',
    bgClass: 'bg-background',
    textClass: 'text-foreground',
    lightValue: 'oklch(1 0 0)',
    darkValue: 'oklch(0.145 0 0)',
    description: 'Default application background',
  },
  {
    name: 'Foreground',
    cssVar: '--foreground',
    bgClass: 'bg-foreground',
    textClass: 'text-background',
    lightValue: 'oklch(0.145 0 0)',
    darkValue: 'oklch(0.985 0 0)',
    description: 'Primary body text and strong elements',
  },
  {
    name: 'Card',
    cssVar: '--card',
    bgClass: 'bg-card',
    textClass: 'text-card-foreground',
    lightValue: 'oklch(1 0 0)',
    darkValue: 'oklch(0.205 0 0)',
    description: 'Card surfaces and containers',
  },
  {
    name: 'Popover',
    cssVar: '--popover',
    bgClass: 'bg-popover',
    textClass: 'text-popover-foreground',
    lightValue: 'oklch(1 0 0)',
    darkValue: 'oklch(0.205 0 0)',
    description: 'Dropdowns, menus, and flyout overlays',
  },
  {
    name: 'Primary',
    cssVar: '--primary',
    bgClass: 'bg-primary',
    textClass: 'text-primary-foreground',
    lightValue: 'oklch(0.205 0 0)',
    darkValue: 'oklch(0.922 0 0)',
    description: 'Primary actions, buttons, and prominent accents',
  },
  {
    name: 'Secondary',
    cssVar: '--secondary',
    bgClass: 'bg-secondary',
    textClass: 'text-secondary-foreground',
    lightValue: 'oklch(0.97 0 0)',
    darkValue: 'oklch(0.269 0 0)',
    description: 'Secondary actions and subtle fills',
  },
  {
    name: 'Muted',
    cssVar: '--muted',
    bgClass: 'bg-muted',
    textClass: 'text-muted-foreground',
    lightValue: 'oklch(0.97 0 0)',
    darkValue: 'oklch(0.269 0 0)',
    description: 'De-emphasized backgrounds, tabs, and skeleton tracks',
  },
  {
    name: 'Accent',
    cssVar: '--accent',
    bgClass: 'bg-accent',
    textClass: 'text-accent-foreground',
    lightValue: 'oklch(0.97 0 0)',
    darkValue: 'oklch(0.269 0 0)',
    description: 'Hover and active item highlight background',
  },
  {
    name: 'Destructive',
    cssVar: '--destructive',
    bgClass: 'bg-destructive',
    textClass: 'text-white',
    lightValue: 'oklch(0.577 0.245 27.325)',
    darkValue: 'oklch(0.704 0.191 22.216)',
    description: 'Destructive actions, error badges, and alerts',
  },
  {
    name: 'Border',
    cssVar: '--border',
    bgClass: 'bg-border',
    textClass: 'text-foreground',
    lightValue: 'oklch(0.922 0 0)',
    darkValue: 'oklch(1 0 0 / 10%)',
    description: 'Component borders, dividers, and table grid lines',
  },
  {
    name: 'Input',
    cssVar: '--input',
    bgClass: 'bg-input',
    textClass: 'text-foreground',
    lightValue: 'oklch(0.922 0 0)',
    darkValue: 'oklch(1 0 0 / 15%)',
    description: 'Form field borders and input backgrounds',
  },
  {
    name: 'Ring',
    cssVar: '--ring',
    bgClass: 'bg-ring',
    textClass: 'text-foreground',
    lightValue: 'oklch(0.708 0 0)',
    darkValue: 'oklch(0.556 0 0)',
    description: 'Focus-visible outline ring for accessibility',
  },
]

const SIDEBAR_TOKENS: TokenInfo[] = [
  {
    name: 'Sidebar Background',
    cssVar: '--sidebar',
    bgClass: 'bg-sidebar',
    textClass: 'text-sidebar-foreground',
    lightValue: 'oklch(0.985 0 0)',
    darkValue: 'oklch(0.205 0 0)',
    description: 'Sidebar navigation panel background',
  },
  {
    name: 'Sidebar Primary',
    cssVar: '--sidebar-primary',
    bgClass: 'bg-sidebar-primary',
    textClass: 'text-sidebar-primary-foreground',
    lightValue: 'oklch(0.205 0 0)',
    darkValue: 'oklch(0.488 0.243 264.376)',
    description: 'Sidebar active items and badges',
  },
  {
    name: 'Sidebar Accent',
    cssVar: '--sidebar-accent',
    bgClass: 'bg-sidebar-accent',
    textClass: 'text-sidebar-accent-foreground',
    lightValue: 'oklch(0.97 0 0)',
    darkValue: 'oklch(0.269 0 0)',
    description: 'Sidebar item hover and focus states',
  },
  {
    name: 'Sidebar Border',
    cssVar: '--sidebar-border',
    bgClass: 'bg-sidebar-border',
    textClass: 'text-sidebar-foreground',
    lightValue: 'oklch(0.922 0 0)',
    darkValue: 'oklch(1 0 0 / 10%)',
    description: 'Vertical separator between sidebar and canvas',
  },
]

const CHART_TOKENS = [
  { name: 'Chart 1', cssVar: '--chart-1', bgClass: 'bg-[var(--chart-1)]', val: 'oklch(0.87 0 0)' },
  { name: 'Chart 2', cssVar: '--chart-2', bgClass: 'bg-[var(--chart-2)]', val: 'oklch(0.556 0 0)' },
  { name: 'Chart 3', cssVar: '--chart-3', bgClass: 'bg-[var(--chart-3)]', val: 'oklch(0.439 0 0)' },
  { name: 'Chart 4', cssVar: '--chart-4', bgClass: 'bg-[var(--chart-4)]', val: 'oklch(0.371 0 0)' },
  { name: 'Chart 5', cssVar: '--chart-5', bgClass: 'bg-[var(--chart-5)]', val: 'oklch(0.269 0 0)' },
]

const STATUS_ACCENTS = [
  {
    label: 'Success / Active',
    badgeClass:
      'bg-emerald-500/10 text-emerald-600 border-emerald-500/20 dark:bg-emerald-500/20 dark:text-emerald-400',
    dotClass: 'bg-emerald-500',
    description: 'Successful backups, active apps, verified storage',
  },
  {
    label: 'Warning / Review',
    badgeClass:
      'bg-amber-500/10 text-amber-600 border-amber-500/20 dark:bg-amber-500/20 dark:text-amber-400',
    dotClass: 'bg-amber-500',
    description: 'Storage threshold warnings, pending verifications',
  },
  {
    label: 'Destructive / Failed',
    badgeClass:
      'bg-destructive/10 text-destructive border-destructive/20 dark:bg-destructive/20 dark:text-red-400',
    dotClass: 'bg-destructive',
    description: 'Failed jobs, revoked keys, destructive actions',
  },
  {
    label: 'Info / Scheduled',
    badgeClass:
      'bg-blue-500/10 text-blue-600 border-blue-500/20 dark:bg-blue-500/20 dark:text-blue-400',
    dotClass: 'bg-blue-500',
    description: 'Scheduled triggers, information banners, informational hints',
  },
]

const SPACING_SCALE = [
  { key: '0.5', px: '2px', rem: '0.125rem', classW: 'w-0.5' },
  { key: '1', px: '4px', rem: '0.25rem', classW: 'w-1' },
  { key: '1.5', px: '6px', rem: '0.375rem', classW: 'w-1.5' },
  { key: '2', px: '8px', rem: '0.5rem', classW: 'w-2' },
  { key: '2.5', px: '10px', rem: '0.625rem', classW: 'w-2.5' },
  { key: '3', px: '12px', rem: '0.75rem', classW: 'w-3' },
  { key: '4', px: '16px', rem: '1rem', classW: 'w-4' },
  { key: '6', px: '24px', rem: '1.5rem', classW: 'w-6' },
  { key: '8', px: '32px', rem: '2rem', classW: 'w-8' },
  { key: '12', px: '48px', rem: '3rem', classW: 'w-12' },
  { key: '16', px: '64px', rem: '4rem', classW: 'w-16' },
  { key: '24', px: '96px', rem: '6rem', classW: 'w-24' },
]

export function TokensSection() {
  return (
    <div className="space-y-12">
      <SectionCard
        id="section-colors"
        title="Colors & Semantic Tokens"
        description="Theme-aware OKLCH color palettes, CSS variables, and light/dark mode mapping"
        badge="Design Tokens"
      >
        <div className="space-y-8">
          <ComponentShowcase
            title="Core Semantic Swatches"
            description="Live swatches rendering with current theme variables"
            tags={['CSS Variables', 'OKLCH', 'Theme Aware']}
          >
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {CORE_COLOR_TOKENS.map((token) => (
                <div
                  key={token.name}
                  className="group flex flex-col rounded-lg border border-border/80 bg-card p-2 text-xs"
                >
                  <div
                    className={`h-12 w-full rounded-md border border-border/40 ${token.bgClass} flex items-center justify-center font-mono text-[10px] font-semibold ${token.textClass || 'text-foreground'}`}
                  >
                    Aa
                  </div>
                  <div className="mt-2 space-y-0.5">
                    <p className="font-medium text-foreground">{token.name}</p>
                    <p className="font-mono text-[10px] text-muted-foreground">{token.cssVar}</p>
                  </div>
                </div>
              ))}
            </div>
          </ComponentShowcase>

          <ComponentShowcase
            title="Sidebar Semantic Tokens"
            description="Specific tokens driving navigation sidebar components"
            tags={['Sidebar', 'Navigation']}
          >
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {SIDEBAR_TOKENS.map((token) => (
                <div
                  key={token.name}
                  className="flex flex-col rounded-lg border border-border/80 bg-card p-2 text-xs"
                >
                  <div
                    className={`h-10 w-full rounded-md border border-border/40 ${token.bgClass} flex items-center justify-center font-mono text-[10px] font-semibold ${token.textClass || 'text-sidebar-foreground'}`}
                  >
                    Nav
                  </div>
                  <div className="mt-2 space-y-0.5">
                    <p className="font-medium text-foreground">{token.name}</p>
                    <p className="font-mono text-[10px] text-muted-foreground">{token.cssVar}</p>
                  </div>
                </div>
              ))}
            </div>
          </ComponentShowcase>

          <ComponentShowcase
            title="Chart & Data Visualization Palette"
            description="Monochromatic grayscale chart gradient steps (1 through 5)"
            tags={['Charts', 'Data']}
          >
            <div className="grid grid-cols-5 gap-2">
              {CHART_TOKENS.map((chart) => (
                <div
                  key={chart.name}
                  className="flex flex-col rounded-lg border p-2 text-center text-xs"
                >
                  <div
                    className={`h-8 w-full rounded-sm border border-border/50 ${chart.bgClass}`}
                  />
                  <span className="mt-1 font-mono text-[11px] font-medium">{chart.name}</span>
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {chart.cssVar}
                  </span>
                </div>
              ))}
            </div>
          </ComponentShowcase>

          <ComponentShowcase
            title="Domain Status Accents"
            description="Semantic status colors for job execution, connection health, and operational badges"
            tags={['Status', 'Badges', 'Feedback']}
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {STATUS_ACCENTS.map((item) => (
                <div key={item.label} className="rounded-lg border bg-card p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <span className={`size-2.5 shrink-0 ${item.dotClass}`} />
                    <span className="text-xs font-semibold">{item.label}</span>
                  </div>
                  <div
                    className={`inline-flex items-center rounded-sm border px-2 py-0.5 text-xs font-medium ${item.badgeClass}`}
                  >
                    Sample Badge
                  </div>
                  <p className="text-[11px] text-muted-foreground">{item.description}</p>
                </div>
              ))}
            </div>
          </ComponentShowcase>

          <ComponentShowcase
            title="Theme Comparison: Light vs Dark OKLCH Values"
            description="Comparison of variable definitions declared in src/index.css"
            tags={['Light', 'Dark', 'OKLCH']}
          >
            <div className="overflow-x-auto rounded-xl border bg-card">
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-muted/40 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">Token</th>
                    <th className="px-3 py-2">CSS Variable</th>
                    <th className="px-3 py-2">Light Mode Value</th>
                    <th className="px-3 py-2">Dark Mode Value</th>
                    <th className="px-3 py-2">Preview</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {CORE_COLOR_TOKENS.map((token) => (
                    <tr key={token.name} className="hover:bg-muted/30 font-mono text-[11px]">
                      <td className="px-3 py-2 font-sans font-medium text-foreground">
                        {token.name}
                      </td>
                      <td className="px-3 py-2 text-muted-foreground">{token.cssVar}</td>
                      <td className="px-3 py-2 text-muted-foreground">{token.lightValue}</td>
                      <td className="px-3 py-2 text-muted-foreground">{token.darkValue}</td>
                      <td className="px-3 py-2">
                        <span
                          className={`inline-block size-4 border border-border ${token.bgClass}`}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </ComponentShowcase>
        </div>
      </SectionCard>

      <SectionCard
        id="section-spacing"
        title="Spacing Scale"
        description="Standardized spacing intervals used across padding, margins, and flex/grid gaps"
        badge="Layout"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {SPACING_SCALE.map((s) => (
              <div key={s.key} className="flex items-center gap-3 rounded-lg border bg-card p-2">
                <div className="w-14 font-mono text-xs font-semibold text-foreground">
                  {s.key} <span className="text-[10px] text-muted-foreground">({s.px})</span>
                </div>
                <div className="flex-1">
                  <div className={`h-4 rounded-xs bg-primary ${s.classW}`} />
                </div>
                <span className="font-mono text-[10px] text-muted-foreground">{s.rem}</span>
              </div>
            ))}
          </div>
        </div>
      </SectionCard>

      <SectionCard
        id="section-borders"
        title="Borders & Radii"
        description="MeeAtWork's soft radius progression (--radius: 0.625rem) and standard border utilities"
        badge="Styling Primitives"
      >
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ComponentShowcase
            title="Border Widths & Styles"
            description="Tailwind border-width and border-style combinations"
            tags={['Border', 'Utilities']}
          >
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="flex h-16 items-center justify-center rounded-lg border border-border bg-card p-2 text-center text-xs">
                border (1px solid)
              </div>
              <div className="flex h-16 items-center justify-center rounded-lg border-2 border-border bg-card p-2 text-center text-xs">
                border-2 (2px)
              </div>
              <div className="flex h-16 items-center justify-center rounded-lg border-4 border-border bg-card p-2 text-center text-xs">
                border-4 (4px)
              </div>
              <div className="flex h-16 items-center justify-center rounded-lg border border-dashed border-border bg-card p-2 text-center text-xs">
                border-dashed
              </div>
              <div className="flex h-16 items-center justify-center rounded-lg border border-dotted border-border bg-card p-2 text-center text-xs">
                border-dotted
              </div>
              <div className="flex h-16 items-center justify-center rounded-lg border border-destructive bg-card p-2 text-center text-xs text-destructive">
                border-destructive
              </div>
            </div>
          </ComponentShowcase>

          <ComponentShowcase
            title="Corner Radii Scale & Semantic Tokens"
            description="Derived from base radius (--radius: 0.625rem / 10px) with multiplicative scaling"
            tags={['Radii', 'Convention', 'Variants']}
          >
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="flex h-16 items-center justify-center border bg-card p-2 text-center text-xs rounded-none">
                  <span className="font-semibold">rounded-none</span>
                  <br />
                  <span className="text-[10px] text-muted-foreground">(0px)</span>
                </div>
                <div className="flex h-16 items-center justify-center border bg-card p-2 text-center text-xs rounded-sm">
                  rounded-sm (6px)
                </div>
                <div className="flex h-16 items-center justify-center border bg-card p-2 text-center text-xs rounded-md">
                  rounded-md (8px)
                </div>
                <div className="flex h-16 items-center justify-center border bg-card p-2 text-center text-xs rounded-lg ring-1 ring-primary/20">
                  <span className="font-semibold">rounded-lg</span>
                  <br />
                  <span className="text-[10px] text-muted-foreground">(10px base)</span>
                </div>
                <div className="flex h-16 items-center justify-center border bg-card p-2 text-center text-xs rounded-xl">
                  rounded-xl (14px)
                </div>
                <div className="flex h-16 items-center justify-center border bg-card p-2 text-center text-xs rounded-full">
                  rounded-full
                </div>
              </div>
            </div>
          </ComponentShowcase>
        </div>
      </SectionCard>

      <SectionCard
        id="section-shadows"
        title="Shadows & Elevation"
        description="Subtle elevation layers for popovers, dropdowns, and cards"
        badge="Elevation"
      >
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          <div className="flex h-20 flex-col items-center justify-center rounded-lg border bg-card p-2 text-center shadow-xs">
            <span className="font-mono text-xs font-semibold">shadow-xs</span>
            <span className="text-[10px] text-muted-foreground">Minimal</span>
          </div>
          <div className="flex h-20 flex-col items-center justify-center rounded-lg border bg-card p-2 text-center shadow-sm">
            <span className="font-mono text-xs font-semibold">shadow-sm</span>
            <span className="text-[10px] text-muted-foreground">Subtle</span>
          </div>
          <div className="flex h-20 flex-col items-center justify-center rounded-lg border bg-card p-2 text-center shadow">
            <span className="font-mono text-xs font-semibold">shadow</span>
            <span className="text-[10px] text-muted-foreground">Default</span>
          </div>
          <div className="flex h-20 flex-col items-center justify-center rounded-lg border bg-card p-2 text-center shadow-md">
            <span className="font-mono text-xs font-semibold">shadow-md</span>
            <span className="text-[10px] text-muted-foreground">Cards</span>
          </div>
          <div className="flex h-20 flex-col items-center justify-center rounded-lg border bg-card p-2 text-center shadow-lg">
            <span className="font-mono text-xs font-semibold">shadow-lg</span>
            <span className="text-[10px] text-muted-foreground">Popovers</span>
          </div>
          <div className="flex h-20 flex-col items-center justify-center rounded-lg border bg-card p-2 text-center shadow-xl">
            <span className="font-mono text-xs font-semibold">shadow-xl</span>
            <span className="text-[10px] text-muted-foreground">Modals</span>
          </div>
          <div className="flex h-20 flex-col items-center justify-center rounded-lg border bg-card p-2 text-center shadow-2xl">
            <span className="font-mono text-xs font-semibold">shadow-2xl</span>
            <span className="text-[10px] text-muted-foreground">High flyout</span>
          </div>
          <div className="flex h-20 flex-col items-center justify-center rounded-lg border bg-card p-2 text-center shadow-inner">
            <span className="font-mono text-xs font-semibold">shadow-inner</span>
            <span className="text-[10px] text-muted-foreground">Inset wells</span>
          </div>
          <div className="flex h-20 flex-col items-center justify-center rounded-lg border bg-card p-2 text-center shadow-none">
            <span className="font-mono text-xs font-semibold">shadow-none</span>
            <span className="text-[10px] text-muted-foreground">Flat / inset</span>
          </div>
        </div>
      </SectionCard>
    </div>
  )
}
