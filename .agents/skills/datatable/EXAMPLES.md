# DataTable Examples

## Full Route with Loading, Empty, and Error States

Based on the Users route (`routes/_auth/users/index.tsx`):

```tsx
import { DataTable } from '@/components/shared/data-table'
import { Skeleton } from '@/components/ui/skeleton'
import { columns } from './-components/columns'
import type { UserResponse } from '@/types'
import { Await, createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/users/')({
  staticData: { breadcrumb: 'Manage User' },
  loader: async () => {
    const usersPromise = fetch('/api/users').then((res) => {
      if (!res.ok) throw new Error('Failed to fetch users')
      return res.json() as Promise<UserResponse[]>
    })
    return { usersPromise }
  },
  component: UsersPage,
  errorComponent: UsersErrorState,
})

function UsersLoadingState() {
  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-md border">
        <div className="border-b p-4">
          <div className="flex gap-4">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-32" />
          </div>
        </div>
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="border-b p-4 last:border-b-0">
            <div className="flex gap-4">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-32" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function UsersEmptyState() {
  return (
    <div className="flex flex-col items-center justify-center rounded-md border border-dashed py-12">
      <p className="text-sm text-muted-foreground">No users found</p>
    </div>
  )
}

function UsersErrorState() {
  return (
    <div className="flex flex-col items-center justify-center rounded-md border border-dashed py-12">
      <p className="text-sm text-muted-foreground">Failed to load users. Please try again.</p>
    </div>
  )
}

function UsersPage() {
  const { usersPromise } = Route.useLoaderData()

  return (
    <div className="space-y-6 pt-4">
      <h1 className="text-xl font-bold tracking-tight">Manage User</h1>
      <Await promise={usersPromise} fallback={<UsersLoadingState />}>
        {(users) =>
          users.length === 0 ? (
            <UsersEmptyState />
          ) : (
            <DataTable columns={columns} data={users} searchableColumns={['name', 'username']} />
          )
        }
      </Await>
    </div>
  )
}
```

## Full Column Definitions with All Patterns

Based on `routes/_auth/users/-components/columns.tsx`:

```tsx
import { DataTableColumnHeader } from '@/components/shared/data-table-column-header'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { formatTimeAgo } from '@/lib/date'
import type { UserResponse } from '@/types'
import type { ColumnDef } from '@tanstack/react-table'

export const columns: ColumnDef<UserResponse>[] = [
  // Non-sortable column with custom cell (Avatar)
  {
    accessorKey: 'image',
    header: 'Avatar',
    enableSorting: false,
    cell: ({ row }) => {
      const name = row.original.name
      const initials = name
        ? name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()
        : 'U'
      return (
        <Avatar className="rounded-none after:rounded-none">
          <AvatarImage
            src={`https://api.dicebear.com/10.x/avataaars-neutral/svg?seed=${name}`}
            alt={name}
            className="rounded-none"
          />
          <AvatarFallback>{initials}</AvatarFallback>
        </Avatar>
      )
    },
  },
  // Simple sortable text column
  {
    accessorKey: 'name',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Name" />,
  },
  // Sortable column with custom cell (prefixed username)
  {
    accessorKey: 'username',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Username" />,
    cell: ({ row }) => {
      const username = row.original.username
      return username ? `@${username}` : '-'
    },
  },
  // Sortable column with relative date + hover tooltip
  {
    accessorKey: 'createdAt',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Created At" />,
    cell: ({ row }) => {
      const createdAt = row.original.createdAt
      return <span title={createdAt}>{formatTimeAgo(createdAt)}</span>
    },
  },
]
```

## Test Setup Pattern

Based on `routes/_auth/users/-index.test.tsx`:

### Required Polyfills (jsdom)

```ts
// Mock PointerEvent for Radix UI components
if (typeof window !== 'undefined' && !window.PointerEvent) {
  class MockPointerEvent extends Event {
    button: number
    ctrlKey: boolean
    constructor(type: string, props: Record<string, unknown> = {}) {
      super(type, props)
      this.button = (props.button as number) || 0
      this.ctrlKey = (props.ctrlKey as boolean) || false
    }
  }
  window.PointerEvent = MockPointerEvent as unknown as typeof PointerEvent
}

// Mock scrollIntoView for Radix Select
if (typeof window !== 'undefined' && !Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = vi.fn()
}
```

### Auth Mock

```ts
const mockGetSession = vi.fn()

vi.mock('@/lib/auth-client', () => ({
  authClient: {
    getSession: () => mockGetSession(),
    signOut: () => Promise.resolve(),
  },
  useSession: () => ({ data: null, isPending: false }),
}))
```

### Route Render Helper

```ts
function renderRoute({
  data = mockData,
  delay = 0,
}: { data?: MyResource[]; delay?: number } = {}) {
  vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    if (typeof input === 'string' && input === '/api/my-resource') {
      return new Promise((resolve) => {
        setTimeout(() => {
          resolve({ ok: true, json: () => Promise.resolve(data) } as Response)
        }, delay)
      })
    }
    return Promise.reject(new Error(`Unexpected fetch: ${input}`))
  })

  mockGetSession.mockResolvedValue({
    data: {
      session: { id: 'session-id' },
      user: { name: 'Test', email: 'test@example.com' },
    },
  })

  const rootRoute = createRootRoute({ component: Outlet })
  const authRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: 'auth',
    beforeLoad: authLayoutRoute.options.beforeLoad,
    pendingComponent: authLayoutRoute.options.pendingComponent,
    component: RootLayout,
  })

  // Extract loader and component from route config
  const routeLoader = routeConfig.options.loader as () => Promise<{ dataPromise: Promise<MyResource[]> }>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const RouteComponent = routeConfig.options.component as any

  const testRoute = createRoute({
    getParentRoute: () => authRoute,
    path: '/my-resource',
    loader: routeLoader,
    component: RouteComponent,
  })
  const loginRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/login',
    component: () => <div>Login</div>,
  })

  const router = createRouter({
    routeTree: rootRoute.addChildren([authRoute.addChildren([testRoute]), loginRoute]),
    history: createMemoryHistory({ initialEntries: ['/my-resource'] }),
  })

  return render(<RouterProvider router={router} />)
}
```

### Test Cases to Cover

```ts
describe('My Resource Route', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  it('renders loading state while fetching', async () => {
    renderRoute({ delay: 1000 })
    const heading = await screen.findByRole('heading', { name: 'My Resource' })
    expect(heading).toBeInTheDocument()
    const skeletons = document.querySelectorAll('[data-slot="skeleton"]')
    expect(skeletons.length).toBeGreaterThan(0)
  })

  it('renders table with data after loading', async () => {
    renderRoute({ data: mockData })
    expect(await screen.findByText('Expected Value')).toBeInTheDocument()
    expect(screen.getByText('Column Header')).toBeInTheDocument()
  })

  it('renders empty state when no data', async () => {
    renderRoute({ data: [] })
    expect(await screen.findByText(/no .* found/i)).toBeInTheDocument()
  })

  it('renders pagination controls', async () => {
    renderRoute({ data: mockData })
    expect(await screen.findByText('Expected Value')).toBeInTheDocument()
    expect(screen.getByText('Rows per page')).toBeInTheDocument()
    expect(screen.getByText(/Page 1 of/)).toBeInTheDocument()
  })

  it('disables prev button on first page', async () => {
    renderRoute({ data: manyItems })
    expect(await screen.findByText('Item 1')).toBeInTheDocument()
    const prevButton = screen.getByRole('button', { name: /previous page/i })
    expect(prevButton).toBeDisabled()
  })

  it('navigates to next page', async () => {
    renderRoute({ data: manyItems })
    expect(await screen.findByText('Item 1')).toBeInTheDocument()
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument()
    const nextButton = screen.getByRole('button', { name: /next page/i })
    fireEvent.click(nextButton)
    expect(await screen.findByText('Page 2 of 2')).toBeInTheDocument()
  })

  it('disables next button on last page', async () => {
    renderRoute({ data: manyItems })
    expect(await screen.findByText('Item 1')).toBeInTheDocument()
    const nextButton = screen.getByRole('button', { name: /next page/i })
    fireEvent.click(nextButton)
    expect(await screen.findByText('Page 2 of 2')).toBeInTheDocument()
    expect(nextButton).toBeDisabled()
  })

  it('changes page size', async () => {
    renderRoute({ data: manyItems })
    expect(await screen.findByText('Item 1')).toBeInTheDocument()
    const pageSizeTrigger = screen.getByRole('combobox', { name: /rows per page/i })
    fireEvent.click(pageSizeTrigger)
    const option100 = await screen.findByRole('option', { name: '100' })
    fireEvent.click(option100)
    expect(screen.getByText('Page 1 of 1')).toBeInTheDocument()
  })

  it('filters by searchable columns', async () => {
    renderRoute({ data: mockData })
    expect(await screen.findByText('Item A')).toBeInTheDocument()
    const searchInput = screen.getByPlaceholderText(/search/i)
    fireEvent.change(searchInput, { target: { value: 'specific term' } })
    expect(screen.queryByText('Item A')).not.toBeInTheDocument()
    expect(screen.getByText('Matching Item')).toBeInTheDocument()
    fireEvent.change(searchInput, { target: { value: '' } })
    expect(screen.getByText('Item A')).toBeInTheDocument()
  })
})
```
