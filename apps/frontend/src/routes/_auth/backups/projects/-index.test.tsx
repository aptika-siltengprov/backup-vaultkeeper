import { describe, expect, it } from 'vitest'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
} from '@tanstack/react-router'
import { Route } from './index'

describe('/backups/projects redirect', () => {
  it('redirects /backups/projects to /projects', async () => {
    const rootRoute = createRootRoute({ component: () => <Outlet /> })
    const legacyRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/backups/projects',
      beforeLoad: (ctx) => Route.options.beforeLoad?.(ctx as never),
    })
    const projectsRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects',
      component: () => <div>Projects Hub</div>,
    })

    const router = createRouter({
      routeTree: rootRoute.addChildren([legacyRoute, projectsRoute]),
      history: createMemoryHistory({ initialEntries: ['/backups/projects'] }),
    })

    await router.load()
    expect(router.state.location.pathname).toBe('/projects')
  })
})
