---
name: datatable
description: Build and configure DataTable pages using @tanstack/react-table with the shared DataTable component. Use when creating new tables, defining table columns, configuring search/filter/pagination/sorting, adding loading or error states, or writing DataTable tests.
---

# DataTable Implementation

## Architecture

```
frontend/src/
├── components/shared/
│   ├── data-table.tsx                 # Generic <DataTable> component
│   ├── data-table-column-header.tsx   # Sortable column header button
│   └── data-table-pagination.tsx      # Page nav + page size selector
├── components/ui/table.tsx            # shadcn/ui table primitives (styled HTML)
├── lib/date.ts                        # formatTimeAgo() utility
└── routes/_auth/<resource>/
    ├── index.tsx                      # Route: loader + <Await> + <DataTable>
    ├── -components/columns.tsx        # ColumnDef<T>[] definitions
    └── -index.test.tsx                # Vitest + RTL test suite
```

**Stack**: `@tanstack/react-table` v8 (headless) + shadcn/ui table + `@remixicon/react` icons
**Mode**: Client-side only (fetch all data, sort/filter/paginate in-browser)
**Default page size**: 15 rows

## Quick Start — New Table Checklist

- [ ] 1. Define the data type in `frontend/src/types/index.ts`
- [ ] 2. Create column definitions in `routes/_auth/<resource>/-components/columns.tsx`
- [ ] 3. Create the route file `routes/_auth/<resource>/index.tsx`
- [ ] 4. Add loading, empty, and error state components
- [ ] 5. Write tests in `routes/_auth/<resource>/-index.test.tsx`

## Step 1: Define the Type

Add to `frontend/src/types/index.ts`:

```ts
export type MyResource = {
  id: string
  name: string
  createdAt: string
  // ... other fields
}
```

## Step 2: Define Columns

Create `routes/_auth/<resource>/-components/columns.tsx`:

- Use `DataTableColumnHeader` for sortable text columns
- Add `enableSorting: false` for non-sortable columns (images, actions, icons)
- Use `formatTimeAgo` from `@/lib/date` for relative date display with `title` for exact date
- Prefix usernames with `@`, format booleans as badges, etc.

```ts
import { DataTableColumnHeader } from '@/components/shared/data-table-column-header'
import { formatTimeAgo } from '@/lib/date'
import type { MyResource } from '@/types'
import type { ColumnDef } from '@tanstack/react-table'

export const columns: ColumnDef<MyResource>[] = [
  { accessorKey: 'name',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Name" /> },
  { accessorKey: 'status', header: 'Status', enableSorting: false,
    cell: ({ row }) => row.original.status ?? '-' },
  { accessorKey: 'createdAt',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Created At" />,
    cell: ({ row }) => (
      <span title={row.original.createdAt}>{formatTimeAgo(row.original.createdAt)}</span>
    ) },
]
```

## Step 3: Create the Route

The route uses TanStack Router's **deferred data loading pattern**:

```tsx
import { DataTable } from '@/components/shared/data-table'
import { Skeleton } from '@/components/ui/skeleton'
import { columns } from './-components/columns'
import type { MyResource } from '@/types'
import { Await, createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/my-resource/')({
  staticData: { breadcrumb: 'My Resource' },
  loader: async () => {
    const dataPromise = fetch('/api/my-resource').then((res) => {
      if (!res.ok) throw new Error('Failed to fetch')
      return res.json() as Promise<MyResource[]>
    })
    return { dataPromise }
  },
  component: MyResourcePage,
  errorComponent: MyResourceErrorState,
})
```

See [EXAMPLES.md](EXAMPLES.md) for full route, state components, and test patterns.

## DataTable Props

| Prop | Type | Required | Description |
|------|------|----------|-------------|
| `columns` | `ColumnDef<TData, TValue>[]` | Yes | Column definitions |
| `data` | `TData[]` | Yes | Row data array |
| `searchableColumns` | `string[]` | No | Enables search bar, limits search to these `accessorKey` values |

## Key Conventions

- **Icons**: Use `@remixicon/react` only (no `lucide-react`)
- **Dates**: Use `formatTimeAgo()` from `@/lib/date` for relative time display
- **Search**: Deferred via `React.useDeferredValue` — input stays responsive while table filter is batched
- **Column files**: Colocate in `routes/_auth/<resource>/-components/` (the `-` prefix = private/non-route file per TanStack Router)
- **Tests**: Use Vitest + `@testing-library/react`, mock fetch, set up full route tree with auth layout

## Date Formatting

`formatTimeAgo(date: string | Date): string` in `lib/date.ts`:

| Elapsed | Output |
|---------|--------|
| < 60s | `"just now"` |
| < 60min | `"5 minutes ago"` |
| < 24h | `"2 hours ago"` |
| < 30d | `"yesterday"` / `"3 days ago"` |
| < 12mo | `"last month"` / `"3 months ago"` |
| >= 12mo | `"last year"` / `"2 years ago"` |

Uses `Intl.RelativeTimeFormat` — zero dependencies.
