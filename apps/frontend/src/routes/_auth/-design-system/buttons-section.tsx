import { Button } from '@/components/ui/button'
import { ComponentShowcase, SectionCard } from './section-card'
import {
  RiAddLine,
  RiArrowRightSLine,
  RiDeleteBinLine,
  RiDownloadLine,
  RiLoader2Line,
  RiPlayLine,
  RiRefreshLine,
  RiSettings3Line,
} from '@remixicon/react'
import * as React from 'react'

const BUTTON_VARIANTS = [
  { variant: 'default' as const, label: 'Default / Primary' },
  { variant: 'outline' as const, label: 'Outline' },
  { variant: 'secondary' as const, label: 'Secondary' },
  { variant: 'ghost' as const, label: 'Ghost' },
  { variant: 'destructive' as const, label: 'Destructive' },
  { variant: 'link' as const, label: 'Link' },
]

const BUTTON_SIZES = [
  { size: 'xs' as const, label: 'Extra Small (xs, h-6)' },
  { size: 'sm' as const, label: 'Small (sm, h-7)' },
  { size: 'default' as const, label: 'Default (h-8)' },
  { size: 'lg' as const, label: 'Large (lg, h-9)' },
]

const ICON_SIZES = [
  { size: 'icon-xs' as const, label: 'icon-xs (size-6)' },
  { size: 'icon-sm' as const, label: 'icon-sm (size-7)' },
  { size: 'icon' as const, label: 'icon (size-8)' },
  { size: 'icon-lg' as const, label: 'icon-lg (size-9)' },
]

export function ButtonsSection() {
  const [clickCount, setClickCount] = React.useState(0)
  const [isLoading, setIsLoading] = React.useState(false)

  const handleSimulateLoading = () => {
    setIsLoading(true)
    setTimeout(() => setIsLoading(false), 1500)
  }

  return (
    <SectionCard
      id="section-buttons"
      title="Buttons"
      description="Interactive button primitives, all variants, sizes, states, and icon configurations"
      badge="Primitive"
    >
      <div className="space-y-6">
        <ComponentShowcase
          title="Button Variants"
          description="Six core visual variants with default styling"
          tags={['default', 'outline', 'secondary', 'ghost', 'destructive', 'link']}
        >
          <div className="flex flex-wrap items-center gap-3">
            {BUTTON_VARIANTS.map(({ variant, label }) => (
              <Button key={variant} variant={variant}>
                {label}
              </Button>
            ))}
          </div>
        </ComponentShowcase>

        <ComponentShowcase
          title="Button Sizes"
          description="Compact height scaling from xs (24px) up to lg (36px)"
          tags={['xs', 'sm', 'default', 'lg']}
        >
          <div className="flex flex-wrap items-end gap-3">
            {BUTTON_SIZES.map(({ size, label }) => (
              <Button key={size} size={size}>
                {label}
              </Button>
            ))}
          </div>
        </ComponentShowcase>

        <ComponentShowcase
          title="Icon Buttons"
          description="Square button dimensions optimized for lone icons"
          tags={['icon-xs', 'icon-sm', 'icon', 'icon-lg']}
        >
          <div className="flex flex-wrap items-end gap-4">
            {ICON_SIZES.map(({ size, label }) => (
              <div key={size} className="flex flex-col items-center gap-1.5">
                <Button size={size} variant="outline" aria-label={label}>
                  <RiSettings3Line />
                </Button>
                <span className="font-mono text-[10px] text-muted-foreground">{size}</span>
              </div>
            ))}
            <div className="flex flex-col items-center gap-1.5">
              <Button size="icon" variant="destructive" aria-label="Delete">
                <RiDeleteBinLine />
              </Button>
              <span className="font-mono text-[10px] text-muted-foreground">destructive icon</span>
            </div>
            <div className="flex flex-col items-center gap-1.5">
              <Button size="icon" variant="secondary" aria-label="Refresh">
                <RiRefreshLine />
              </Button>
              <span className="font-mono text-[10px] text-muted-foreground">secondary icon</span>
            </div>
          </div>
        </ComponentShowcase>

        <ComponentShowcase
          title="Buttons with Leading and Trailing Icons"
          description="Composing buttons with RemixIcon elements"
          tags={['Icon + Text', 'Layout']}
        >
          <div className="flex flex-wrap items-center gap-3">
            <Button>
              <RiAddLine />
              Add Target
            </Button>
            <Button variant="outline">
              <RiDownloadLine />
              Export Data
            </Button>
            <Button variant="secondary">
              Run Backup
              <RiPlayLine />
            </Button>
            <Button variant="destructive">
              <RiDeleteBinLine />
              Delete App
            </Button>
            <Button variant="ghost">
              Next Step
              <RiArrowRightSLine />
            </Button>
          </div>
        </ComponentShowcase>

        <ComponentShowcase
          title="Button States & Interactive Demonstration"
          description="Default, hover/focus, disabled, and simulated async loading states"
          tags={['disabled', 'loading', 'interactive']}
        >
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={() => setClickCount((c) => c + 1)}>
              Clickable (Clicked: {clickCount})
            </Button>
            <Button disabled>Disabled Default</Button>
            <Button variant="outline" disabled>
              Disabled Outline
            </Button>
            <Button variant="destructive" disabled>
              Disabled Destructive
            </Button>
            <Button variant="outline" onClick={handleSimulateLoading} disabled={isLoading}>
              {isLoading ? (
                <>
                  <RiLoader2Line className="animate-spin" />
                  Saving...
                </>
              ) : (
                'Simulate Async Action'
              )}
            </Button>
            <Button asChild variant="link">
              <a href="#section-buttons">Anchor asChild</a>
            </Button>
          </div>
        </ComponentShowcase>
      </div>
    </SectionCard>
  )
}
