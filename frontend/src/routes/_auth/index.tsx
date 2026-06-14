import { createFileRoute } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Flame, Server, Zap } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { useBreadcrumbs } from '@/hooks/use-breadcrumb'

export const Route = createFileRoute('/_auth/')({
  component: HomePage,
})

export function HomePage() {
  useBreadcrumbs([{ label: 'Home', href: '/' }])

  return (
    <div className="flex flex-col items-center gap-12 py-12">
      <section className="flex flex-col items-center gap-4 text-center">
        <Flame className="h-16 w-16 text-orange-500" />
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Grill on Scaffolding</h1>
        <p className="max-w-2xl text-lg text-muted-foreground">
          A production-ready full-stack starter with Express, React, TailwindCSS, and shadcn/ui.
          Batteries included, opinions optional.
        </p>
        <div className="flex gap-4">
          <Link to="/about">
            <Button size="lg">Learn More</Button>
          </Link>
          <a
            href="/api/health"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-md border border-input bg-background px-8 py-3 text-sm font-medium hover:bg-accent hover:text-accent-foreground transition-colors"
          >
            Health Check
          </a>
        </div>
      </section>

      <section className="grid gap-6 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <Server className="h-8 w-8 text-blue-500" />
            <CardTitle>Express API</CardTitle>
            <CardDescription>
              TypeScript backend with Winston logging, Morgan, Helmet, and rate limiting.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
              <li>Layered routes / controllers / services</li>
              <li>Centralized error handling</li>
              <li>Graceful shutdown</li>
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <Zap className="h-8 w-8 text-yellow-500" />
            <CardTitle>React + Vite</CardTitle>
            <CardDescription>
              Lightning-fast dev server with HMR, TailwindCSS v4, and shadcn/ui.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
              <li>TailwindCSS v4 with CSS variables</li>
              <li>shadcn/ui primitives</li>
              <li>Dark mode support</li>
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <Flame className="h-8 w-8 text-orange-500" />
            <CardTitle>Full-Stack Ready</CardTitle>
            <CardDescription>
              Dev proxy, shared types, and a clean monorepo-like layout.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
              <li>Vite proxies /api to Express</li>
              <li>Separate backend/ and frontend/</li>
              <li>One command to start each</li>
            </ul>
          </CardContent>
        </Card>
      </section>
    </div>
  )
}
