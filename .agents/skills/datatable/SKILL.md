---
name: datatable
description: Build and configure DataTable and raw Table pages using @tanstack/react-table, TableActions, and table-owned actionMode ('normal' | 'sticky'). Use when creating tables, defining columns, configuring search/filter/pagination/sorting, adding row actions, or writing DataTable tests.
---

# DataTable & Table Actions Implementation

## Architecture

```
apps/frontend/src/
├── components/
│   ├── ui/table.tsx                   # Table primitives, TableActionModeContext, TableRow (--row-bg + group), sticky TableCell
│   └── shared/
│       ├── data-table.tsx             # Generic <DataTable> (search, faceted filters, sorting, pagination, actionMode)
│       ├── data-table-column-header.tsx # Sortable column header button
│       ├── data-table-pagination.tsx  # Page nav + page size selector
│       ├── table-actions.tsx          # <TableActions> inline icon buttons + overflow dropdown (reads actionMode from context)
│       ├── page-wrapper.tsx           # <PageWrapper> page container
│       └── placeholder-states.tsx     # TableSkeleton, EmptyState, ErrorState
├── features/<domain>/
│   ├── api/<resource>-api.ts          # Resource-grouped API client
│   ├── types/<resource>.ts            # Domain type + snake_case -> camelCase mapper
│   └── components/<resource>/
│       ├── <resource>-page.tsx        # Page component (usePageHeader, <Await>, <DataTable>, modals)
│       └── columns.tsx                # getColumns(...) -> ColumnDef<T>[]
└── routes/_auth/<resource>/
    ├── index.tsx                      # Thin route adapter (loader + <ResourcePage>)
    └── -index.test.tsx                # Route-level integration tests
```

## Quick Start — New Table Checklist

- [ ] 1. Define the domain type and API client in `features/<domain>/types/` and `features/<domain>/api/`
- [ ] 2. Define columns in `features/<domain>/components/<resource>/columns.tsx`
- [ ] 3. Create the feature page in `features/<domain>/components/<resource>/<resource>-page.tsx` and wire the thin route adapter in `routes/_auth/<resource>/index.tsx`
- [ ] 4. Write route tests in `routes/_auth/<resource>/-index.test.tsx`

## Step 1: Define Columns (`columns.tsx`)

```tsx
import { DataTableColumnHeader } from '@/components/shared/data-table-column-header'
import { TableActions } from '@/components/shared/table-actions'
import { StatusBadge } from '@/components/shared/status-badge'
import { formatTimeAgo } from '@/lib/date'
import type { MyResource } from '../../types/my-resource'
import { RiDeleteBinLine, RiEditLine, RiKey2Line } from '@remixicon/react'
import type { ColumnDef } from '@tanstack/react-table'

export const getColumns = (
  onEdit: (item: MyResource) => void,
  onDelete: (item: MyResource) => void,
): ColumnDef<MyResource>[] => [
  // Sortable text column
  {
    accessorKey: 'name',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Name" />,
  },
  // Custom width via meta.className (or headerClassName / cellClassName)
  {
    accessorKey: 'status',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Status" />,
    meta: { className: 'w-28' },
    cell: ({ row }) => <StatusBadge status={row.original.status} />,
  },
  // Relative date with hover tooltip
  {
    accessorKey: 'createdAt',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Created" />,
    cell: ({ row }) => (
      <span className="text-xs text-muted-foreground" title={row.original.createdAt}>
        {formatTimeAgo(row.original.createdAt)}
      </span>
    ),
  },
  // Actions column — id MUST be 'actions'; DataTable owns cell sizing/sticky classes via actionMode
  {
    id: 'actions',
    enableSorting: false,
    cell: ({ row }) => (
      <TableActions
        items={[
          {
            label: 'Manage Keys',
            icon: RiKey2Line,
            to: '/apps/$appId',
            params: { appId: String(row.original.id) },
          },
          { label: 'Edit', icon: RiEditLine, onClick: () => onEdit(row.original) },
          {
            label: 'Delete',
            icon: RiDeleteBinLine,
            onClick: () => onDelete(row.original),
            variant: 'destructive',
          },
        ]}
      />
    ),
  },
]
```

## Table Action Modes (`actionMode`)

Action layout is owned by the table (`<DataTable actionMode="...">` or `<Table actionMode="...">`) and provided to `<TableActions>` via `TableActionModeContext`:

| Mode | Table Behavior | When to Use |
|---|---|---|
| `'normal'` (default) | Dedicated column at the right end (`w-1 whitespace-nowrap`). Actions are always visible inline. | Standard tables with comfortable column count (`Apps`, `Storage Targets`, `App Keys`). |
| `'sticky'` | Zero-width right-pinned cell (`sticky right-0 z-10 w-0 p-0`). Actions stay hidden and reveal on row hover/focus/open menu over a smooth `var(--row-bg)` gradient fade (always visible on touch devices via `@media (hover: none)`). | Wide or dense tables (`Backup History`, `Uptime Monitors`). |

### How `actionMode` works under the hood

1. **Table context (`@/components/ui/table`)**: `<Table actionMode={actionMode}>` provides `TableActionModeContext` (default `'normal'`). `<DataTable actionMode={actionMode}>` forwards `actionMode` to `<Table>` and styles the `id: 'actions'` `<TableHead>` / `<TableCell>` automatically.
2. **Row surface (`<TableRow>`)**: `<TableRow>` sets `group bg-[var(--row-bg)]` (inherited from `--row-bg` tokens in `src/index.css` for base, `:hover`, and `[data-state='selected']`) without `position: relative`, so `sticky right-0` on `<TableCell>` anchors to the horizontal scroll container.
3. **Raw `<Table>` usage**: On raw `<Table actionMode="sticky">` (without `<DataTable>`), `<TableCell>` automatically applies sticky positioning (`has-[[data-slot=table-actions][data-mode=sticky]]:sticky right-0 z-10 w-0 p-0 whitespace-nowrap`) and `<TableActions>` reads `'sticky'` from context. Set `<TableHead className="w-0 p-0" />` on the actions header cell.
4. **Row-level `<TableActions>` props**:
   - `items: ActionItem[]` — `{ label, icon, onClick?, to?, params?, variant?: 'default' | 'destructive', disabled? }`.
   - `inlineCount?: number` (default `2`) — When `items.length <= inlineCount`, all items render as inline icon buttons (`28x28`, `size="icon-xs"`). When `items.length > inlineCount`, the first `inlineCount - 1` items render inline and the rest collapse into a `"More actions"` dropdown (with destructive items separated below a divider).
   - `mode?: TableActionMode` — Optional override; omit in column definitions so the table controls its mode.

## Step 2: Create the Feature Page & Route Adapter

```tsx
// features/my-domain/components/my-resource/my-resource-page.tsx
import { DataTable } from '@/components/shared/data-table'
import { PageWrapper } from '@/components/shared/page-wrapper'
import { EmptyState, TableSkeleton } from '@/components/shared/placeholder-states'
import { usePageHeader } from '@/hooks/use-page-header'
import { Await } from '@tanstack/react-router'
import { getColumns } from './columns'
import type { MyResource } from '../../types/my-resource'

export function MyResourcePage({ dataPromise }: { dataPromise: Promise<MyResource[]> }) {
  usePageHeader({ title: 'My Resource', description: 'Manage resources' })

  return (
    <PageWrapper>
      <Await promise={dataPromise} fallback={<TableSkeleton columnWidths={['w-24', 'w-32']} />}>
        {(data) =>
          data.length === 0 ? (
            <EmptyState message="No items found" />
          ) : (
            <DataTable
              columns={getColumns(handleEdit, handleDelete)}
              data={data}
              searchableColumns={['name']}
              actionMode="normal" // or "sticky" for wide tables
            />
          )
        }
      </Await>
    </PageWrapper>
  )
}
```

```tsx
// routes/_auth/my-resource/index.tsx
import { ErrorState } from '@/components/shared/placeholder-states'
import { fetchMyResources } from '@/features/my-domain/api/my-resource-api'
import { MyResourcePage } from '@/features/my-domain/components/my-resource/my-resource-page'
import type { MyResource } from '@/features/my-domain/types/my-resource'
import { createFileRoute, useLoaderData } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/my-resource/')({
  staticData: { breadcrumb: 'My Resource' },
  loader: async () => ({ dataPromise: fetchMyResources() }),
  component: MyResourceRouteComponent,
  errorComponent: () => <ErrorState message="Failed to load My Resource. Please try again." />,
})

function MyResourceRouteComponent() {
  const { dataPromise } = useLoaderData({ strict: false }) as {
    dataPromise: Promise<MyResource[]>
  }
  return <MyResourcePage dataPromise={dataPromise} />
}
```

## DataTable Props

| Prop | Type | Default | Description |
|---|---|---|---|
| `columns` | `ColumnDef<TData, TValue>[]` | Required | Column definitions (`id: 'actions'` handled automatically) |
| `data` | `TData[]` | Required | Row data array |
| `actionMode` | `'normal' \| 'sticky'` | `'normal'` | Controls whether the actions column is a normal column or sticky hover-reveal overlay |
| `searchableColumns` | `string[]` | `[]` | Enables search input filtering across the listed `accessorKey`s |
| `filterableColumns` | `FilterableColumn[]` | `[]` | Renders `<Select>` filter dropdowns (`{ id, title, options: [{ label, value }] }`) |
| `defaultSorting` | `SortingState` | `[]` | Initial sort state (e.g. `[{ id: 'startedAt', desc: true }]`) |
| `pageSize` | `number` | `15` | Initial page size |
| `toolbarAction` | `React.ReactNode` | `undefined` | Right-aligned custom controls rendered in the DataTable toolbar |

### Column `meta` options

Any `ColumnDef` can pass `meta`:
- `className?: string` — Applied to both `<TableHead>` and `<TableCell>`
- `headerClassName?: string` — Applied only to `<TableHead>`
- `cellClassName?: string` — Applied only to `<TableCell>`

See [EXAMPLES.md](EXAMPLES.md) for faceted filters, sticky tables, raw `<Table actionMode="sticky">`, and route test patterns.
