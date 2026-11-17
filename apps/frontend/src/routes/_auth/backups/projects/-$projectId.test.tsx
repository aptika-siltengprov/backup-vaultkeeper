import { describe, expect, it } from 'vitest'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
} from '@tanstack/react-router'
import { Route } from './$projectId'

describe('/backups/projects/$projectId redirect', () => {
  it('redirects /backups/projects/$projectId to /projects/$projectId?tab=backups', async () => {
    const rootRoute = createRootRoute({ component: () => <Outlet /> })
    const legacyRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/backups/projects/$projectId',
      beforeLoad: (ctx) => Route.options.beforeLoad?.(ctx as never),
    })
    const targetRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/$projectId',
      component: () => <div>Project Detail</div>,
    })

    const router = createRouter({
      routeTree: rootRoute.addChildren([legacyRoute, targetRoute]),
      history: createMemoryHistory({ initialEntries: ['/backups/projects/42'] }),
    })

    await router.load()
    expect(router.state.location.pathname).toBe('/projects/42')
    expect(router.state.location.search).toEqual({ tab: 'backups' })
  })
})
