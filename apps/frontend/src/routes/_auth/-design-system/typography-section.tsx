import { Card, CardContent } from '@/components/ui/card'
import { ComponentShowcase, SectionCard } from './section-card'

const TYPE_SCALE = [
  { name: 'text-4xl', size: '36px', lineHeight: '40px', usage: 'Marketing / Hero headers' },
  { name: 'text-3xl', size: '30px', lineHeight: '36px', usage: 'Major landing headers' },
  { name: 'text-2xl', size: '24px', lineHeight: '32px', usage: 'Page main titles' },
  { name: 'text-xl', size: '20px', lineHeight: '28px', usage: 'Section headings' },
  { name: 'text-lg', size: '18px', lineHeight: '28px', usage: 'Sub-section titles' },
  { name: 'text-base', size: '16px', lineHeight: '24px', usage: 'Emphasized body' },
  { name: 'text-sm', size: '14px', lineHeight: '20px', usage: 'Card titles, dialog headings' },
  { name: 'text-xs', size: '12px', lineHeight: '16px', usage: 'Standard app UI default' },
  { name: 'text-[11px]', size: '11px', lineHeight: '14px', usage: 'Secondary metadata, tags' },
  { name: 'text-[10px]', size: '10px', lineHeight: '12px', usage: 'Badges, micro labels' },
  { name: 'text-[9px]', size: '9px', lineHeight: '10px', usage: 'Sub-badges, tiny indicators' },
]

export function TypographySection() {
  return (
    <SectionCard
      id="section-typography"
      title="Typography"
      description="Font families, sizing hierarchy, font weights, and text elements"
      badge="Geist Mono & Inter"
    >
      <div className="space-y-8">
        <ComponentShowcase
          title="Font Families"
          description="Default project typography is Geist Mono (monospaced) with Inter available"
          tags={['font-mono', 'font-sans', 'font-heading']}
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card>
              <CardContent className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold">Geist Mono Variable</span>
                  <span className="font-mono text-[10px] text-primary rounded-sm border px-1">
                    Default (html)
                  </span>
                </div>
                <p className="font-mono text-xs text-muted-foreground">
                  Class: <code className="bg-muted px-1 text-foreground rounded-sm">font-mono</code>
                </p>
                <div className="font-mono text-sm border-t pt-2 space-y-1">
                  <p>The quick brown fox jumps over the lazy dog.</p>
                  <p className="text-xs text-muted-foreground">
                    0123456789 ABCDEFGHIJKLMNOPQRSTUVWXYZ
                  </p>
                  <p className="text-[11px] text-muted-foreground font-mono">
                    tok_live_79a2b5e3c8d1044e990fd2841ac
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-sans text-xs font-semibold">Inter Variable</span>
                  <span className="font-mono text-[10px] text-muted-foreground rounded-sm border px-1">
                    Secondary
                  </span>
                </div>
                <p className="font-mono text-xs text-muted-foreground">
                  Class: <code className="bg-muted px-1 text-foreground rounded-sm">font-sans</code>
                </p>
                <div className="font-sans text-sm border-t pt-2 space-y-1">
                  <p>The quick brown fox jumps over the lazy dog.</p>
                  <p className="text-xs text-muted-foreground">
                    0123456789 ABCDEFGHIJKLMNOPQRSTUVWXYZ
                  </p>
                  <p className="text-[11px] text-muted-foreground font-sans">
                    Human-readable marketing copy or extended documentation
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
        </ComponentShowcase>

        <ComponentShowcase
          title="Type Scale & Hierarchy"
          description="Every standard sizing tier from text-4xl down to micro text-[9px]"
          tags={['Scale', 'Hierarchy']}
        >
          <div className="space-y-4">
            {TYPE_SCALE.map((item) => (
              <div key={item.name} className="flex flex-col sm:flex-row sm:items-baseline gap-2">
                <div className="w-28 shrink-0 font-mono text-xs font-medium text-muted-foreground">
                  {item.name}
                  <span className="block text-[10px] text-muted-foreground/70">
                    {item.size} / {item.lineHeight}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className={`${item.name} font-medium truncate`}>
                    MeeAtWork Unified Workspace &mdash; {item.usage}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </ComponentShowcase>

        <ComponentShowcase
          title="Font Weights"
          description="Tailwind font-weight classes"
          tags={['font-light', 'font-normal', 'font-medium', 'font-semibold', 'font-bold']}
        >
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="rounded-lg border bg-card p-3">
              <span className="font-mono text-[10px] text-muted-foreground">font-light (300)</span>
              <p className="mt-1 text-sm font-light">Light Weight</p>
            </div>
            <div className="rounded-lg border bg-card p-3">
              <span className="font-mono text-[10px] text-muted-foreground">font-normal (400)</span>
              <p className="mt-1 text-sm font-normal">Normal Weight</p>
            </div>
            <div className="rounded-lg border bg-card p-3">
              <span className="font-mono text-[10px] text-muted-foreground">font-medium (500)</span>
              <p className="mt-1 text-sm font-medium">Medium Weight</p>
            </div>
            <div className="rounded-lg border bg-card p-3">
              <span className="font-mono text-[10px] text-muted-foreground">
                font-semibold (600)
              </span>
              <p className="mt-1 text-sm font-semibold">Semibold Weight</p>
            </div>
            <div className="rounded-lg border bg-card p-3">
              <span className="font-mono text-[10px] text-muted-foreground">font-bold (700)</span>
              <p className="mt-1 text-sm font-bold">Bold Weight</p>
            </div>
          </div>
        </ComponentShowcase>

        <ComponentShowcase
          title="Special Text Elements"
          description="Inline code, keycaps (kbd), monospaced IDs, and muted text"
          tags={['code', 'kbd', 'muted']}
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-lg border bg-card p-3 space-y-1.5">
              <span className="font-mono text-[10px] text-muted-foreground">Inline Code</span>
              <p className="text-xs">
                Run{' '}
                <code className="bg-muted px-1.5 py-0.5 rounded-sm border text-foreground font-mono">
                  make check
                </code>{' '}
                before commit.
              </p>
            </div>
            <div className="rounded-lg border bg-card p-3 space-y-1.5">
              <span className="font-mono text-[10px] text-muted-foreground">Keyboard Shortcut</span>
              <p className="text-xs flex items-center gap-1">
                Press{' '}
                <kbd className="rounded-sm border bg-muted px-1.5 py-0.5 font-mono text-[10px] shadow-xs">
                  Ctrl
                </kbd>{' '}
                +{' '}
                <kbd className="rounded-sm border bg-muted px-1.5 py-0.5 font-mono text-[10px] shadow-xs">
                  K
                </kbd>{' '}
                to search.
              </p>
            </div>
            <div className="rounded-lg border bg-card p-3 space-y-1.5">
              <span className="font-mono text-[10px] text-muted-foreground">ID / Token String</span>
              <p className="font-mono text-xs text-muted-foreground break-all">
                app_982bf03d-88b1-4682
              </p>
            </div>
          </div>
        </ComponentShowcase>
      </div>
    </SectionCard>
  )
}
