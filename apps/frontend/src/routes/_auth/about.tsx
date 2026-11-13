import { createFileRoute } from '@tanstack/react-router'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { usePageHeader } from '@/hooks/use-page-header'

export const Route = createFileRoute('/_auth/about')({
  staticData: {
    breadcrumb: 'About',
    title: 'About MeeAtWork',
    description: 'Personal multitool and unified workspace',
  },
  component: AboutPage,
})

export function AboutPage() {
  usePageHeader({
    title: 'About MeeAtWork',
    description: 'Personal multitool and unified workspace',
  })

  return (
    <div className="flex flex-col items-center gap-8 py-12">
      <section className="max-w-3xl text-center">
        <h2 className="text-4xl font-bold tracking-tight mb-4">About MeeAtWork</h2>
        <p className="text-lg text-muted-foreground">
          MeeAtWork is a personal multitool and unified workspace designed to support your everyday
          jobs, tasks, project tracking, developer workflows, and backup orchestration. It pairs a
          robust Express backend with a delightful React frontend.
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
                <strong>TanStack Router</strong> — Client-side routing
              </li>
              <li>
                <strong>Remix Icons</strong> — Beautiful icons
              </li>
            </ul>
          </CardContent>
        </Card>
      </section>
    </div>
  )
}
