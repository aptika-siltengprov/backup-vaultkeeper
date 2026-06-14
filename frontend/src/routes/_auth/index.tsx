import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/')({
  component: HomePage,
})

export function HomePage() {
  return <div className="flex flex-col items-center gap-12 py-12">Home Page</div>
}
