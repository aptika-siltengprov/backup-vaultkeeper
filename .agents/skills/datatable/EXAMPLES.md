# DataTable Examples

## Full Route (current pattern — users route)

```tsx
// routes/_auth/users/index.tsx
import { DataTable } from '@/components/shared/data-table'
import { TableSkeleton, EmptyState, ErrorState } from '@/components/shared/placeholder-states'
import { columns } from '@/routes/_auth/users/-components/columns'
import type { UserResponse } from '@/types'
import { Await, createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/users/')({
  staticData: { breadcrumb: 'Manage User' },
  loader: async () => {
    // Kick off fetch but don't await — deferred data loading pattern
    const usersPromise = fetch('/api/users').then((res) => {
      if (!res.ok) throw new Error('Failed to fetch users')
      return res.json() as Promise<UserResponse[]>
    })
    return { usersPromise }
  },
  component: UsersPage,
  errorComponent: () => <ErrorState message="Failed to load users. Please try again." />,
})

function UsersPage() {
  const { usersPromise } = Route.useLoaderData()

  return (
    <div className="space-y-6 pt-4">
      <h1 className="text-xl font-bold tracking-tight">Manage User</h1>
      <Await promise={usersPromise} fallback={<TableSkeleton columnWidths={['w-24', 'w-32']} />}>
        {(users) =>
          users.length === 0 ? (
            <EmptyState message="No users found" />
          ) : (
            <DataTable columns={columns} data={users} searchableColumns={['name', 'username']} />
          )
        }
      </Await>
    </div>
  )
}
```

## Columns with All Patterns

```tsx
// routes/_auth/apps/-components/columns.tsx
import { DataTableColumnHeader } from '@/components/shared/data-table-column-header'
import { ActionMenu } from '@/components/shared/action-menu'
import { Badge } from '@/components/ui/badge'
import type { App } from '@/types'
import { RiDeleteBin5Line, RiEdit2Line, RiKey2Line } from '@remixicon/react'
import type { ColumnDef } from '@tanstack/react-table'

// Row action component using ActionMenu
function RowActions({ app, onEdit, onDelete }: {
  app: App
  onEdit: (app: App) => void
  onDelete: (app: App) => void
}) {
  return (
    <ActionMenu
      items={[
        // Navigation item — renders as <Link>
        { label: 'Manage Keys', icon: RiKey2Line,
          to: '/apps/$appId', params: { appId: String(app.id) } },
        // Click handler item
        { label: 'Edit', icon: RiEdit2Line, onClick: () => onEdit(app) },
        // Destructive item (red styling)
        { label: 'Delete', icon: RiDeleteBin5Line,
          onClick: () => onDelete(app), variant: 'destructive' },
      ]}
    />
  )
}

export const getColumns = (
  onEdit: (app: App) => void,
  onDelete: (app: App) => void,
): ColumnDef<App>[] => [
  // Fixed-width image column via meta.className
  {
    accessorKey: 'logoPath',
    header: 'Logo',
    enableSorting: false,
    meta: { className: 'w-16' },
    cell: ({ row }) => {
      const { name, logoPath } = row.original
      const src = logoPath ?? `https://api.dicebear.com/10.x/identicon/svg?seed=${encodeURIComponent(name)}`
      return (
        <div className="flex h-8 w-8 items-center justify-center border bg-card overflow-hidden">
          <img src={src} alt={name} className="h-full w-full object-cover" />
        </div>
      )
    },
  },
  // Sortable text
  { accessorKey: 'name',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Name" /> },
  // Link cell
  {
    accessorKey: 'url',
    header: ({ column }) => <DataTableColumnHeader column={column} title="URL" />,
    cell: ({ row }) => (
      <a href={row.original.url} target="_blank" rel="noopener noreferrer"
        className="text-primary hover:underline font-medium">
        {row.original.url}
      </a>
    ),
  },
  // Badge cell
  {
    accessorKey: 'status',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Status" />,
    cell: ({ row }) => {
      const status = row.original.status
      return <Badge variant={status === 'active' ? 'success' : 'muted'}>{status}</Badge>
    },
  },
  // Nullable text, truncated
  {
    accessorKey: 'description',
    header: 'Description',
    enableSorting: false,
    cell: ({ row }) => {
      const d = row.original.description
      if (!d) return <span className="text-muted-foreground">-</span>
      return <span className="line-clamp-2 max-w-[300px]" title={d}>{d}</span>
    },
  },
  // Tag array as badges
  {
    accessorKey: 'tags',
    header: 'Tags',
    enableSorting: false,
    cell: ({ row }) => {
      const tags = row.original.tags
      if (!tags?.length) return <span className="text-muted-foreground">-</span>
      return (
        <div className="flex flex-wrap gap-1">
          {tags.map((tag) => <Badge key={tag} variant="secondary" size="sm">{tag}</Badge>)}
        </div>
      )
    },
  },
  // Actions column — id must be 'actions'; DataTable applies w-1 automatically
  {
    id: 'actions',
    enableSorting: false,
    cell: ({ row }) => <RowActions app={row.original} onEdit={onEdit} onDelete={onDelete} />,
  },
]
```

## Shared key columns (reusable via getBaseKeyColumns)

```tsx
// components/shared/app-key-columns.tsx
import { getBaseKeyColumns } from '@/components/shared/app-key-columns'

// Extend base columns by spreading
export const getColumns = (onRevoke?: (key: GlobalAppKey) => void): ColumnDef<GlobalAppKey>[] => [
  {
    accessorKey: 'appName',
    header: ({ column }) => <DataTableColumnHeader column={column} title="App" />,
    cell: ({ row }) => (
      <Link to="/apps/$appId" params={{ appId: String(row.original.appId) }}
        className="font-medium text-primary hover:underline">
        {row.original.appName}
      </Link>
    ),
  },
  ...getBaseKeyColumns<GlobalAppKey>(onRevoke),
]
```

## Test Setup Pattern

```ts
// Required polyfills for jsdom (add at top of test file)
if (typeof window !== 'undefined' && !window.PointerEvent) {
  class MockPointerEvent extends Event {
    button: number; ctrlKey: boolean
    constructor(type: string, props: Record<string, unknown> = {}) {
      super(type, props)
      this.button = (props.button as number) || 0
      this.ctrlKey = (props.ctrlKey as boolean) || false
    }
  }
  window.PointerEvent = MockPointerEvent as unknown as typeof PointerEvent
}
if (typeof window !== 'undefined' && !Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = vi.fn()
}
```

### Auth mock

```ts
const mockGetSession = vi.fn()
vi.mock('@/lib/auth-client', () => ({
  authClient: { getSession: () => mockGetSession(), signOut: () => Promise.resolve() },
  useSession: () => ({ data: null, isPending: false }),
}))
```

### Route render helper

```ts
function renderRoute({ data = mockData, delay = 0 } = {}) {
  vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    if (typeof input === 'string' && input === '/api/my-resource') {
      return new Promise((resolve) =>
        setTimeout(() =>
          resolve({ ok: true, json: () => Promise.resolve(data) } as Response), delay))
    }
    return Promise.reject(new Error(`Unexpected fetch: ${input}`))
  })

  mockGetSession.mockResolvedValue({
    data: { session: { id: 'session-id' }, user: { name: 'Test', email: 'test@example.com' } },
  })

  const rootRoute = createRootRoute({ component: Outlet })
  const authRoute = createRoute({
    getParentRoute: () => rootRoute, id: 'auth',
    beforeLoad: authLayoutRoute.options.beforeLoad,
    pendingComponent: authLayoutRoute.options.pendingComponent,
    component: RootLayout,
  })
  const routeLoader = Route.options.loader as () => Promise<{ dataPromise: Promise<MyResource[]> }>
  const RouteComponent = Route.options.component as any
  const testRoute = createRoute({
    getParentRoute: () => authRoute, path: '/my-resource',
    loader: routeLoader, component: RouteComponent,
  })
  const loginRoute = createRoute({
    getParentRoute: () => rootRoute, path: '/login',
    component: () => <div>Login</div>,
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([authRoute.addChildren([testRoute]), loginRoute]),
    history: createMemoryHistory({ initialEntries: ['/my-resource'] }),
  })
  return render(<RouterProvider router={router} />)
}
```

### Core test cases

```ts
describe('My Resource Route', () => {
  beforeEach(() => { vi.clearAllMocks(); vi.restoreAllMocks() })

  it('renders loading state while fetching', async () => {
    renderRoute({ delay: 1000 })
    await screen.findByRole('heading', { name: 'My Resource' })
    expect(document.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(0)
  })

  it('renders table with data after loading', async () => {
    renderRoute()
    expect(await screen.findByText('Expected Value')).toBeInTheDocument()
  })

  it('renders empty state when no data', async () => {
    renderRoute({ data: [] })
    expect(await screen.findByText(/no .* found/i)).toBeInTheDocument()
  })

  it('renders error state when fetch fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network error'))
    mockGetSession.mockResolvedValue({ data: { session: {}, user: {} } })
    // ... set up router with errorComponent ...
    expect(await screen.findByText(/failed to load/i)).toBeInTheDocument()
  })

  it('renders pagination controls', async () => {
    renderRoute()
    await screen.findByText('Expected Value')
    expect(screen.getByText('Rows per page')).toBeInTheDocument()
    expect(screen.getByText(/Page 1 of/)).toBeInTheDocument()
  })

  it('searches by searchable columns', async () => {
    renderRoute()
    await screen.findByText('Item A')
    fireEvent.change(screen.getByPlaceholderText(/search/i), { target: { value: 'specific' } })
    expect(screen.queryByText('Item A')).not.toBeInTheDocument()
    expect(screen.getByText('Matching Item')).toBeInTheDocument()
  })
})
```
