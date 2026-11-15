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
import type {
  ColumnDef,
  OnChangeFn,
  Row,
  RowData,
  RowSelectionState,
  SortingState,
  Table as TanStackTable,
} from '@tanstack/react-table'
import {
  flexRender,
  getCoreRowModel,
  getExpandedRowModel,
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
  toolbar?: (table: TanStackTable<TData>) => React.ReactNode
  sorting?: SortingState
  onSortingChange?: OnChangeFn<SortingState>
  rowSelection?: RowSelectionState
  onRowSelectionChange?: OnChangeFn<RowSelectionState>
  getRowId?: (originalRow: TData, index: number, parent?: Row<TData>) => string
  enableRowSelection?: boolean | ((row: Row<TData>) => boolean)
  pageSize?: number
  pagination?: boolean
  onRowClick?: (row: TData) => void
  emptyMessage?: string
  getRowCanExpand?: (row: Row<TData>) => boolean
  renderSubRow?: (row: Row<TData>) => React.ReactNode
}

export function DataTable<TData, TValue>({
  columns,
  data,
  searchableColumns,
  searchVariant = 'pill',
  actionMode = 'normal',
  toolbar,
  sorting: controlledSorting,
  onSortingChange: controlledOnSortingChange,
  rowSelection: controlledRowSelection,
  onRowSelectionChange: controlledOnRowSelectionChange,
  getRowId,
  enableRowSelection,
  pageSize = 15,
  pagination = true,
  onRowClick,
  emptyMessage = 'No results found.',
  getRowCanExpand,
  renderSubRow,
}: DataTableProps<TData, TValue>) {
  const [internalSorting, setInternalSorting] = React.useState<SortingState>([])
  const [internalRowSelection, setInternalRowSelection] = React.useState<RowSelectionState>({})
  const [globalFilter, setGlobalFilter] = React.useState('')
  const deferredGlobalFilter = React.useDeferredValue(globalFilter)

  const sorting = controlledSorting ?? internalSorting
  const onSortingChange = controlledOnSortingChange ?? setInternalSorting
  const rowSelection = controlledRowSelection ?? internalRowSelection
  const onRowSelectionChange = controlledOnRowSelectionChange ?? setInternalRowSelection

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data,
    columns,
    getRowId,
    enableRowSelection,
    getCoreRowModel: getCoreRowModel(),
    ...(renderSubRow ? { getExpandedRowModel: getExpandedRowModel(), getRowCanExpand } : {}),
    ...(pagination ? { getPaginationRowModel: getPaginationRowModel() } : {}),
    onSortingChange,
    onRowSelectionChange,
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
      rowSelection,
      globalFilter: deferredGlobalFilter,
    },
    ...(pagination
      ? {
          initialState: {
            pagination: {
              pageSize,
            },
          },
        }
      : {}),
  })

  return (
    <div className="flex flex-col gap-4">
      {toolbar
        ? toolbar(table)
        : searchableColumns &&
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
                <React.Fragment key={row.id}>
                  <TableRow
                    data-state={row.getIsSelected() && 'selected'}
                    className={onRowClick ? 'cursor-pointer hover:bg-muted/50' : undefined}
                    onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                  >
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
                  {renderSubRow && row.getIsExpanded() && (
                    <TableRow className="bg-muted/20 hover:bg-muted/20">
                      <TableCell colSpan={columns.length} className="py-2.5 px-6">
                        {renderSubRow(row)}
                      </TableCell>
                    </TableRow>
                  )}
                </React.Fragment>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={columns.length} className="p-0">
                  <Empty className="border-0 py-12 rounded-none">
                    <EmptyHeader>
                      <div className="flex justify-center text-muted-foreground mb-1">
                        <RiInbox2Line className="size-8 stroke-[1.5]" />
                      </div>
                      <EmptyDescription>{emptyMessage}</EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      {pagination && <DataTablePagination table={table} />}
    </div>
  )
}
