---
name: datatable
description: Build and configure DataTable pages using @tanstack/react-table with the shared DataTable component. Use when creating new tables, defining table columns, configuring search/filter/pagination/sorting, adding loading or error states, or writing DataTable tests. Also covers ActionMenu for row actions.
---

# DataTable Implementation

## Architecture

```
frontend/src/
├── components/shared/
│   ├── data-table.tsx                 # Generic <DataTable> component (column meta, actions auto-w-1)
│   ├── data-table-column-header.tsx   # Sortable column header button
│   ├── data-table-pagination.tsx      # Page nav + page size selector
│   ├── placeholder-states.tsx         # TableSkeleton, EmptyState, ErrorState
│   └── action-menu.tsx                # Dropdown row-action menu (items array API)
├── components/ui/table.tsx            # shadcn/ui table primitives (styled HTML)
├── lib/date.ts                        # formatDate(), formatTimeAgo() utilities
└── routes/_auth/<resource>/
    ├── index.tsx                      # Route: loader + <Await> + <DataTable>
    ├── -components/columns.tsx        # ColumnDef<T>[] definitions
    └── -index.test.tsx                # Vitest + RTL test suite
```

**Stack**: `@tanstack/react-table` v8 (headless) + shadcn/ui table + `@remixicon/react` icons  
**Mode**: Client-side only (fetch all, sort/filter/paginate in-browser)  
**Default page size**: 15 rows

## Quick Start — New Table Checklist

- [ ] 1. Define the data type in `frontend/src/types/index.ts`
- [ ] 2. Create column definitions in `routes/_auth/<resource>/-components/columns.tsx`
- [ ] 3. Create the route file `routes/_auth/<resource>/index.tsx`
- [ ] 4. Write tests in `routes/_auth/<resource>/-index.test.tsx`

## Step 1: Define the Type

```ts
export type MyResource = { id: number; name: string; createdAt: string }
```

## Step 2: Define Columns

```tsx
import { DataTableColumnHeader } from '@/components/shared/data-table-column-header'
import { formatTimeAgo } from '@/lib/date'
import type { MyResource } from '@/types'
import type { ColumnDef } from '@tanstack/react-table'

export const columns: ColumnDef<MyResource>[] = [
  // Sortable text
  { accessorKey: 'name',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Name" /> },
  // Fixed-width non-sortable (image/logo)
  { accessorKey: 'logoPath', header: 'Logo', enableSorting: false,
    meta: { className: 'w-16' },
    cell: ({ row }) => <img src={row.original.logoPath ?? ''} alt="" className="h-8 w-8" /> },
  // Relative date with hover tooltip
  { accessorKey: 'createdAt',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Created" />,
    cell: ({ row }) => (
      <span className="text-xs" title={row.original.createdAt}>
        {formatTimeAgo(row.original.createdAt)}
      </span>
    ) },
  // Actions column — id must be 'actions'; auto-receives w-1 from DataTable
  { id: 'actions', enableSorting: false,
    cell: ({ row }) => <RowActions item={row.original} /> },
]
```

### Column meta for custom width

Add `meta: { className: 'w-16' }` (any Tailwind width) to any column. The `actions` column **always** receives `w-1` automatically — no meta needed.

### ActionMenu for row actions

```tsx
import { ActionMenu } from '@/components/shared/action-menu'
import { RiEdit2Line, RiDeleteBin5Line } from '@remixicon/react'

function RowActions({ item, onEdit, onDelete }: { ... }) {
  return (
    <ActionMenu
      items={[
        { label: 'Edit', icon: RiEdit2Line, onClick: () => onEdit(item) },
        // Navigation item (uses Link internally):
        { label: 'Details', icon: RiLinkM, to: '/resource/$id', params: { id: String(item.id) } },
        // Destructive item (red styling):
        { label: 'Delete', icon: RiDeleteBin5Line, onClick: () => onDelete(item), variant: 'destructive' },
      ]}
    />
  )
}
```

`ActionMenuItem` fields: `label` (required), `icon?`, `onClick?`, `to?`, `params?`, `variant?: 'default' | 'destructive'`, `disabled?`.  
Separators between items are added **automatically**.

## Step 3: Create the Route

```tsx
import { DataTable } from '@/components/shared/data-table'
import { TableSkeleton, EmptyState, ErrorState } from '@/components/shared/placeholder-states'
import { columns } from './-components/columns'
import type { MyResource } from '@/types'
import { Await, createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/my-resource/')(({
  staticData: { breadcrumb: 'My Resource' },
  loader: async () => {
    const dataPromise = fetch('/api/my-resource').then((res) => {
      if (!res.ok) throw new Error('Failed to fetch')
      return res.json() as Promise<MyResource[]>
    })
    return { dataPromise }
  },
  component: MyResourcePage,
  // Inline errorComponent — no need to define a separate function:
  errorComponent: () => <ErrorState message="Failed to load My Resource. Please try again." />,
})

function MyResourcePage() {
  const { dataPromise } = Route.useLoaderData()
  return (
    <div className="space-y-6 pt-4">
      <h1 className="text-xl font-bold tracking-tight">My Resource</h1>
      <Await promise={dataPromise} fallback={<TableSkeleton columnWidths={['w-24', 'w-32']} />}>
        {(data) =>
          data.length === 0 ? (
            <EmptyState message="No items found" />
          ) : (
            <DataTable columns={columns} data={data} searchableColumns={['name']} />
          )
        }
      </Await>
    </div>
  )
}
```

## Placeholder State Components

All from `@/components/shared/placeholder-states`:

| Component | Key Props | Use |
|---|---|---|
| `TableSkeleton` | `columnWidths?: string[]`, `rowCount?: number`, `className?` | `<Await>` fallback |
| `EmptyState` | `message?: string`, `className?` | Zero rows |
| `ErrorState` | `message?: string`, `className?` | Route `errorComponent` |

Pass `className="pt-4"` if the page wraps content in `pt-4` so the skeleton aligns.

## DataTable Props

| Prop | Type | Required | Description |
|---|---|---|---|
| `columns` | `ColumnDef<TData, TValue>[]` | Yes | Column definitions |
| `data` | `TData[]` | Yes | Row data array |
| `searchableColumns` | `string[]` | No | Enables search bar, limits search to these `accessorKey` values |

## Key Conventions

- **Icons**: `@remixicon/react` only — no `lucide-react`
- **Dates**: `formatTimeAgo()` for relative, `formatDate()` for absolute — both from `@/lib/date`
- **Search**: Deferred via `React.useDeferredValue` inside DataTable — input stays responsive
- **Column files**: Colocate in `routes/_auth/<resource>/-components/` (the `-` prefix = private per TanStack Router)
- **Actions column**: Always use `id: 'actions'`; `w-1` applied automatically
- **State components**: Never write inline `LoadingState`/`EmptyState`/`ErrorState` — use `placeholder-states.tsx`
- **Tests**: Vitest + `@testing-library/react`, mock fetch, full route tree with auth layout

See [EXAMPLES.md](EXAMPLES.md) for full test setup and advanced patterns.
