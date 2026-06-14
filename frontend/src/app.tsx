import {
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
  Outlet,
} from '@tanstack/react-router'
import { AuthLayout } from '@/layouts/auth-layout'
import { RootLayout } from '@/layouts/root-layout'
import { HomePage } from '@/pages/home-page'
import { AboutPage } from '@/pages/about-page'
import { LoginPage } from '@/pages/login-page'

const rootRoute = createRootRoute({
  component: Outlet,
})

const authLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'auth',
  component: AuthLayout,
})

const rootLayoutRoute = createRoute({
  getParentRoute: () => authLayoutRoute,
  id: 'root-layout',
  component: RootLayout,
})

const indexRoute = createRoute({
  getParentRoute: () => rootLayoutRoute,
  path: '/',
  component: HomePage,
})

const aboutRoute = createRoute({
  getParentRoute: () => rootLayoutRoute,
  path: 'about',
  component: AboutPage,
})

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'login',
  component: LoginPage,
})

const routeTree = rootRoute.addChildren([
  authLayoutRoute.addChildren([rootLayoutRoute.addChildren([indexRoute, aboutRoute])]),
  loginRoute,
])

const router = createRouter({
  routeTree,
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

export default function App() {
  return <RouterProvider router={router} />
}
