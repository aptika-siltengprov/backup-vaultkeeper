import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  type TableActionMode,
} from '@/components/ui/table'
import { Input } from '@/components/ui/input'
import { SearchFilterPill } from '@/components/shared/search-filter-pill'
import type { ColumnDef, RowData, SortingState } from '@tanstack/react-table'
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  useReactTable,
} from '@tanstack/react-table'
import * as React from 'react'
import { RiSearchLine, RiInbox2Line } from '@remixicon/react'
import { DataTablePagination } from './data-table-pagination'
import { cn } from '@/lib/utils'
import { Empty, EmptyDescription, EmptyHeader } from '@/components/ui/empty'

declare module '@tanstack/react-table' {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData extends RowData, TValue> {
    className?: string
  }
}

interface DataTableProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[]
  data: TData[]
  searchableColumns?: string[]
  searchVariant?: 'input' | 'pill'
  actionMode?: TableActionMode
}

export function DataTable<TData, TValue>({
  columns,
  data,
  searchableColumns,
  searchVariant = 'pill',
  actionMode = 'normal',
}: DataTableProps<TData, TValue>) {
  const [sorting, setSorting] = React.useState<SortingState>([])
  const [globalFilter, setGlobalFilter] = React.useState('')
  const deferredGlobalFilter = React.useDeferredValue(globalFilter)

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    onSortingChange: setSorting,
    getSortedRowModel: getSortedRowModel(),
    onGlobalFilterChange: setGlobalFilter,
    getFilteredRowModel: getFilteredRowModel(),
    globalFilterFn: (row, _columnId, filterValue) => {
      const searchVal = String(filterValue).toLowerCase().trim()
      if (!searchVal) return true

      const colsToSearch =
        searchableColumns && searchableColumns.length > 0
          ? searchableColumns
          : columns
              .map((c) => ('accessorKey' in c && c.accessorKey ? String(c.accessorKey) : undefined))
              .filter((id): id is string => !!id)

      return colsToSearch.some((colId) => {
        const value = row.getValue(colId)
        return value ? String(value).toLowerCase().includes(searchVal) : false
      })
    },
    state: {
      sorting,
      globalFilter: deferredGlobalFilter,
    },
    initialState: {
      pagination: {
        pageSize: 15,
      },
    },
  })

  return (
    <div className="flex flex-col gap-4">
      {searchableColumns &&
        searchableColumns.length > 0 &&
        (searchVariant === 'pill' ? (
          <div className="flex items-center">
            <SearchFilterPill
              value={globalFilter ?? ''}
              onChange={setGlobalFilter}
              placeholder={`Search by ${searchableColumns.join(', ')}...`}
            />
          </div>
        ) : (
          <div className="relative max-w-sm">
            <RiSearchLine className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input
              type="text"
              placeholder={`Search by ${searchableColumns.join(', ')}...`}
              value={globalFilter ?? ''}
              onChange={(event) => setGlobalFilter(event.target.value)}
              className="pl-8"
              aria-label="Search"
            />
          </div>
        ))}
      <div className="border rounded-xl overflow-hidden">
        <Table actionMode={actionMode}>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const meta = header.column.columnDef.meta
                  const isActions = header.column.id === 'actions'
                  const isStickyActions = isActions && actionMode === 'sticky'
                  return (
                    <TableHead
                      key={header.id}
                      className={cn(
                        meta?.className,
                        isActions &&
                          (isStickyActions
                            ? 'w-0 p-0 border-0'
                            : 'w-1 text-right whitespace-nowrap'),
                      )}
                    >
                      {header.isPlaceholder || isStickyActions
                        ? null
                        : flexRender(header.column.columnDef.header, header.getContext())}
                    </TableHead>
                  )
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows?.length ? (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id} data-state={row.getIsSelected() && 'selected'}>
                  {row.getVisibleCells().map((cell) => {
                    const meta = cell.column.columnDef.meta
                    const isActions = cell.column.id === 'actions'
                    const isStickyActions = isActions && actionMode === 'sticky'
                    return (
                      <TableCell
                        key={cell.id}
                        className={cn(
                          meta?.className,
                          isActions &&
                            (isStickyActions
                              ? 'sticky right-0 z-20 w-0 p-0 border-0 overflow-visible'
                              : 'w-1 text-right whitespace-nowrap'),
                        )}
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    )
                  })}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={columns.length} className="p-0">
                  <Empty className="border-0 py-12 rounded-none">
                    <EmptyHeader>
                      <div className="flex justify-center text-muted-foreground mb-1">
                        <RiInbox2Line className="size-8 stroke-[1.5]" />
                      </div>
                      <EmptyDescription>No results found.</EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <DataTablePagination table={table} />
    </div>
  )
}
