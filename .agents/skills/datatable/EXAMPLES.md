# DataTable & Table Actions Examples

## 1. Feature Page with Filters, Sorting, and Sticky Actions

Wide tables (such as Backup History) pass `actionMode="sticky"`, `filterableColumns`, `defaultSorting`, and `toolbarAction` to `<DataTable>`:

```tsx
// features/backup/components/apps/app-detail-page.tsx (excerpt)
import { DataTable } from '@/components/shared/data-table'
import { Button } from '@/components/ui/button'
import { RiPlayLine } from '@remixicon/react'
import { getBackupColumns } from './backup-columns'

<DataTable
  columns={getBackupColumns(
    (job) => setSelectedJobForLogs(job),
    (job) => handleDownload(job),
    (job) => setJobToDelete(job),
    downloadingId,
  )}
  data={backups}
  actionMode="sticky"
  searchableColumns={['triggerType', 'status', 'storageTargetName']}
  filterableColumns={[
    {
      id: 'status',
      title: 'Status',
      options: [
        { label: 'Succeeded', value: 'succeeded' },
        { label: 'Failed', value: 'failed' },
        { label: 'Running', value: 'running' },
        { label: 'Pending', value: 'pending' },
      ],
    },
    {
      id: 'triggerType',
      title: 'Trigger',
      options: [
        { label: 'Scheduled', value: 'scheduled' },
        { label: 'Manual', value: 'manual' },
        { label: 'API', value: 'api' },
      ],
    },
  ]}
  defaultSorting={[{ id: 'startedAt', desc: true }]}
  toolbarAction={
    <Button size="sm" onClick={() => setTriggerOpen(true)}>
      <RiPlayLine />
      Trigger Backup
    </Button>
  }
/>
```

## 2. Columns with `TableActions` (`columns.tsx`)

Column definitions never specify `mode` or sticky cell `meta` on the `actions` column — `<DataTable>` and `<Table>` own `actionMode` via context:

```tsx
// features/backup/components/apps/columns.tsx
import { DataTableColumnHeader } from '@/components/shared/data-table-column-header'
import { TableActions } from '@/components/shared/table-actions'
import { Badge } from '@/components/ui/badge'
import type { App } from '../../types/app'
import { RiDeleteBinLine, RiEditLine, RiKey2Line } from '@remixicon/react'
import { Link } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'

function RowActions({
  app,
  onEdit,
  onDelete,
}: {
  app: App
  onEdit: (app: App) => void
  onDelete: (app: App) => void
}) {
  return (
    <TableActions
      items={[
        // Navigation item — renders as <Link>
        {
          label: 'Manage Keys',
          icon: RiKey2Line,
          to: '/apps/$appId',
          params: { appId: String(app.id) },
        },
        // Click handler item
        { label: 'Edit', icon: RiEditLine, onClick: () => onEdit(app) },
        // Destructive item (separated automatically in overflow menu)
        {
          label: 'Delete',
          icon: RiDeleteBinLine,
          onClick: () => onDelete(app),
          variant: 'destructive',
        },
      ]}
    />
  )
}

export const getColumns = (
  onEdit: (app: App) => void,
  onDelete: (app: App) => void,
): ColumnDef<App>[] => [
  {
    accessorKey: 'name',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Name" />,
    cell: ({ row }) => (
      <Link
        to="/apps/$appId"
        params={{ appId: String(row.original.id) }}
        className="font-medium text-foreground hover:underline"
      >
        {row.original.name}
      </Link>
    ),
  },
  {
    accessorKey: 'tags',
    header: 'Tags',
    enableSorting: false,
    cell: ({ row }) => {
      const tags = row.original.tags
      if (!tags?.length) return <span className="text-muted-foreground">-</span>
      return (
        <div className="flex flex-wrap gap-1">
          {tags.map((tag) => (
            <Badge key={tag} variant="secondary">
              {tag}
            </Badge>
          ))}
        </div>
      )
    },
  },
  // Actions column — id MUST be 'actions'
  {
    id: 'actions',
    enableSorting: false,
    cell: ({ row }) => <RowActions app={row.original} onEdit={onEdit} onDelete={onDelete} />,
  },
]
```

## 3. Raw `<Table>` with `actionMode="sticky"`

When building a custom table directly with `@/components/ui/table` (outside `<DataTable>`), pass `actionMode="sticky"` on `<Table>` and `className="w-0 p-0"` on the actions `<TableHead>`. `<TableRow>` and `<TableCell>` handle `--row-bg`, `group`, and sticky cell positioning automatically:

```tsx
import { TableActions } from '@/components/shared/table-actions'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { RiDeleteBinLine, RiEditLine } from '@remixicon/react'

<div className="overflow-hidden rounded-lg border bg-card">
  <Table actionMode="sticky">
    <TableHeader>
      <TableRow>
        <TableHead>Monitor</TableHead>
        <TableHead>Status</TableHead>
        <TableHead className="w-0 p-0" />
      </TableRow>
    </TableHeader>
    <TableBody>
      {monitors.map((monitor) => (
        <TableRow key={monitor.id}>
          <TableCell>{monitor.name}</TableCell>
          <TableCell>{monitor.status}</TableCell>
          <TableCell>
            <TableActions
              items={[
                { label: 'Edit', icon: RiEditLine, onClick: () => onEdit(monitor) },
                {
                  label: 'Delete',
                  icon: RiDeleteBinLine,
                  onClick: () => onDelete(monitor),
                  variant: 'destructive',
                },
              ]}
            />
          </TableCell>
        </TableRow>
      ))}
    </TableBody>
  </Table>
</div>
```

## 4. Route Test Pattern

Browser polyfills (`PointerEvent`, `scrollIntoView`, `matchMedia`, `scrollTo`) are registered globally in `src/test/setup.ts` — do not repeat them in test files.

```tsx
// routes/_auth/my-resource/-index.test.tsx
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Route as myResourceRoute } from '.'
import { Route as authLayoutRoute, RootLayout } from '../../_auth'

const mockGetSession = vi.fn()

vi.mock(
  import('@/lib/auth-client'),
  () =>
    ({
      authClient: {
        getSession: () => mockGetSession(),
        signOut: () => Promise.resolve(),
      },
      useSession: () => ({ data: null, isPending: false }),
    }) as unknown as Partial<typeof import('@/lib/auth-client')>,
)

function renderRoute({ data = mockData, delay = 0 } = {}) {
  vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    if (typeof input === 'string' && input === '/api/my-resource') {
      return new Promise((resolve) =>
        setTimeout(
          () => resolve({ ok: true, json: () => Promise.resolve(data) } as Response),
          delay,
        ),
      )
    }
    return Promise.reject(new Error(`Unexpected fetch: ${input}`))
  })

  mockGetSession.mockResolvedValue({
    data: { session: { id: 'session-id' }, user: { name: 'Test', email: 'test@example.com' } },
  })

  const rootRoute = createRootRoute({ component: Outlet })
  const authRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: 'auth',
    beforeLoad: authLayoutRoute.options.beforeLoad,
    pendingComponent: authLayoutRoute.options.pendingComponent,
    component: RootLayout,
  })
  const testRoute = createRoute({
    getParentRoute: () => authRoute,
    path: '/my-resource',
    loader: myResourceRoute.options.loader as never,
    component: myResourceRoute.options.component as never,
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([authRoute.addChildren([testRoute])]),
    history: createMemoryHistory({ initialEntries: ['/my-resource'] }),
  })
  return render(<RouterProvider router={router} />)
}

describe('My Resource Route', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  it('renders table rows and triggers inline / overflow row actions', async () => {
    renderRoute()
    expect(await screen.findByText('Expected Name')).toBeInTheDocument()

    // With <= 2 items in TableActions, buttons render directly with aria-label:
    // fireEvent.click(screen.getAllByRole('button', { name: 'Edit' })[0])

    // With >= 3 items in TableActions, the first item is inline and the rest are in "More actions":
    fireEvent.click(screen.getAllByRole('button', { name: 'More actions' })[0])
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }))
  })
})
```

