import { createRootRoute, Outlet } from '@tanstack/react-router'
import { NotFoundPage } from '@/components/shared/not-found'
import { GlobalErrorComponent } from '@/components/shared/global-error'

export const Route = createRootRoute({
  component: Outlet,
  notFoundComponent: NotFoundPage,
  errorComponent: GlobalErrorComponent,
})
