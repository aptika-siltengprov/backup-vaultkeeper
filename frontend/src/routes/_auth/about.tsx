import { createFileRoute } from '@tanstack/react-router'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useBreadcrumbs } from '@/hooks/use-breadcrumb'

export const Route = createFileRoute('/_auth/about')({
  component: AboutPage,
})

export function AboutPage() {
  useBreadcrumbs([{ label: 'Home', href: '/' }, { label: 'About' }])

  return (
    <div className="flex flex-col items-center gap-8 py-12">
      <section className="max-w-3xl text-center">
        <h1 className="text-4xl font-bold tracking-tight mb-4">About This Starter</h1>
        <p className="text-lg text-muted-foreground">
          "Grill on Scaffolding" is a modern full-stack starter template designed to get you from
          zero to shipped fast. It pairs a robust Express backend with a delightful React frontend —
          no cruft, just good defaults.
        </p>
      </section>

      <section className="grid w-full max-w-4xl gap-6 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Backend Stack</CardTitle>
            <CardDescription>Express + TypeScript</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              <li>
                <strong>Express</strong> — Fast, unopinionated web framework
              </li>
              <li>
                <strong>Winston</strong> — Structured JSON logging
              </li>
              <li>
                <strong>Morgan</strong> — HTTP request logging via Winston stream
              </li>
              <li>
                <strong>Helmet</strong> — Security headers
              </li>
              <li>
                <strong>CORS</strong> — Cross-origin resource sharing
              </li>
              <li>
                <strong>Rate Limiting</strong> — express-rate-limit protection
              </li>
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Frontend Stack</CardTitle>
            <CardDescription>React + Vite + TypeScript</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              <li>
                <strong>React 19</strong> — UI library
              </li>
              <li>
                <strong>Vite</strong> — Fast bundler with HMR
              </li>
              <li>
                <strong>TailwindCSS v4</strong> — Utility-first CSS
              </li>
              <li>
                <strong>shadcn/ui</strong> — Accessible component primitives
              </li>
              <li>
                <strong>React Router v7</strong> — Client-side routing
              </li>
              <li>
                <strong>Lucide</strong> — Beautiful icons
              </li>
            </ul>
          </CardContent>
        </Card>
      </section>
    </div>
  )
}
