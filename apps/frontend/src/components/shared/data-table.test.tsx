import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import type { ColumnDef, RowSelectionState, SortingState } from '@tanstack/react-table'
import { DataTable } from './data-table'

interface TestItem {
  id: number
  name: string
}

const columns: ColumnDef<TestItem>[] = [
  {
    accessorKey: 'name',
    header: 'Name',
  },
]

const sampleData: TestItem[] = Array.from({ length: 20 }, (_, i) => ({
  id: i + 1,
  name: `Item ${String(i + 1).padStart(2, '0')}`,
}))

describe('DataTable', () => {
  it('renders custom toolbar instead of default search when toolbar is provided', () => {
    render(
      <DataTable
        columns={columns}
        data={sampleData.slice(0, 3)}
        searchableColumns={['name']}
        toolbar={(table) => (
          <div data-testid="custom-toolbar">Rows: {table.getRowModel().rows.length}</div>
        )}
      />,
    )

    expect(screen.getByTestId('custom-toolbar')).toHaveTextContent('Rows: 3')
    expect(screen.queryByPlaceholderText(/Search by/i)).not.toBeInTheDocument()
  })

  it('supports pagination={false} and hides pagination controls', () => {
    render(<DataTable columns={columns} data={sampleData} pagination={false} />)

    expect(screen.getByText('Item 20')).toBeInTheDocument()
    expect(screen.queryByText(/Page 1 of/i)).not.toBeInTheDocument()
  })

  it('respects custom pageSize', () => {
    render(<DataTable columns={columns} data={sampleData} pageSize={5} />)

    expect(screen.getByText('Item 05')).toBeInTheDocument()
    expect(screen.queryByText('Item 06')).not.toBeInTheDocument()
    expect(screen.getByText(/Page 1 of 4/i)).toBeInTheDocument()
  })

  it('renders custom emptyMessage when data is empty', () => {
    render(<DataTable columns={columns} data={[]} emptyMessage="Nothing here." />)

    expect(screen.getByText('Nothing here.')).toBeInTheDocument()
  })

  it('calls onRowClick with row original data when a row is clicked', () => {
    const onRowClick = vi.fn()
    render(<DataTable columns={columns} data={sampleData.slice(0, 2)} onRowClick={onRowClick} />)

    const cell = screen.getByText('Item 01')
    const row = cell.closest('tr')!
    expect(row).toHaveClass('cursor-pointer')

    fireEvent.click(row)
    expect(onRowClick).toHaveBeenCalledWith({ id: 1, name: 'Item 01' })
  })

  it('supports controlled sorting', () => {
    const onSortingChange = vi.fn()
    const sorting: SortingState = [{ id: 'name', desc: true }]

    render(
      <DataTable
        columns={columns}
        data={sampleData.slice(0, 3)}
        sorting={sorting}
        onSortingChange={onSortingChange}
      />,
    )

    const rows = screen.getAllByRole('row')
    // Header row + 3 data rows, sorted descending: Item 03 first
    expect(rows[1]).toHaveTextContent('Item 03')
    expect(rows[3]).toHaveTextContent('Item 01')
  })

  it('supports controlled rowSelection with getRowId', () => {
    const onRowSelectionChange = vi.fn()
    const rowSelection: RowSelectionState = { '2': true }

    render(
      <DataTable
        columns={columns}
        data={sampleData.slice(0, 3)}
        getRowId={(row) => String(row.id)}
        enableRowSelection
        rowSelection={rowSelection}
        onRowSelectionChange={onRowSelectionChange}
      />,
    )

    const rows = screen.getAllByRole('row')
    expect(rows[2]).toHaveAttribute('data-state', 'selected')
    expect(rows[1]).not.toHaveAttribute('data-state', 'selected')
  })

  it('supports expandable sub-rows via getRowCanExpand and renderSubRow', () => {
    const expandableColumns: ColumnDef<TestItem>[] = [
      {
        id: 'expand',
        header: '',
        cell: ({ row }) =>
          row.getCanExpand() ? (
            <button type="button" onClick={row.getToggleExpandedHandler()}>
              Toggle {row.original.name}
            </button>
          ) : null,
      },
      ...columns,
    ]

    render(
      <DataTable
        columns={expandableColumns}
        data={sampleData.slice(0, 2)}
        getRowCanExpand={(row) => row.original.id === 1}
        renderSubRow={(row) => <div>Details for {row.original.name}</div>}
      />,
    )

    expect(screen.getByRole('button', { name: 'Toggle Item 01' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Toggle Item 02' })).not.toBeInTheDocument()
    expect(screen.queryByText('Details for Item 01')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Toggle Item 01' }))
    expect(screen.getByText('Details for Item 01')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Toggle Item 01' }))
    expect(screen.queryByText('Details for Item 01')).not.toBeInTheDocument()
  })
})
