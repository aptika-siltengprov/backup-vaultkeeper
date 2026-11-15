import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table'
import {
  RiDeleteBinLine,
  RiEditLine,
  RiEyeLine,
  RiFileCopyLine,
  RiPlayLine,
} from '@remixicon/react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { TableActions, type TableAction } from './table-actions'

interface TestRow {
  id: number
  name: string
  status: string
  archived?: boolean
}

const mockRow: TestRow = {
  id: 1,
  name: 'Production Worker',
  status: 'active',
  archived: false,
}

describe('TableActions Component', () => {
  it('renders normal mode with horizontal icon buttons and aria-labels', () => {
    const handleEdit = vi.fn()
    const handleDelete = vi.fn()

    const actions: TableAction<TestRow>[] = [
      {
        key: 'edit',
        label: 'Edit Item',
        icon: RiEditLine,
        onClick: handleEdit,
      },
      {
        key: 'delete',
        label: 'Delete Item',
        icon: RiDeleteBinLine,
        onClick: handleDelete,
        variant: 'danger',
      },
    ]

    render(<TableActions row={mockRow} actions={actions} mode="normal" />)

    const container = document.querySelector('[data-slot="table-actions"]')
    expect(container).toBeInTheDocument()
    expect(container).toHaveAttribute('data-mode', 'normal')

    const editBtn = screen.getByRole('button', { name: 'Edit Item' })
    expect(editBtn).toBeInTheDocument()
    expect(editBtn).toHaveClass('size-8')

    const deleteBtn = screen.getByRole('button', { name: 'Delete Item' })
    expect(deleteBtn).toBeInTheDocument()
    expect(deleteBtn).toHaveClass('size-8')
    // Danger action has destructive hover classes
    expect(deleteBtn.className).toContain('hover:text-destructive')

    // Action name should not be visible as plain text in the layout
    // (Only present in sr-only tag for screen readers)
    const srOnlyEdit = editBtn.querySelector('.sr-only')
    expect(srOnlyEdit).toHaveTextContent('Edit Item')
  })

  it('renders sticky mode (Gmail-style) with gradient background and visibility classes', () => {
    const actions: TableAction<TestRow>[] = [
      {
        key: 'play',
        label: 'Run Job',
        icon: RiPlayLine,
        onClick: vi.fn(),
      },
    ]

    render(
      <Table actionMode="sticky">
        <TableBody>
          <TableRow>
            <TableCell>
              <TableActions row={mockRow} actions={actions} />
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    )

    const container = document.querySelector('[data-slot="table-actions"]')
    expect(container).toBeInTheDocument()
    expect(container).toHaveAttribute('data-mode', 'sticky')

    // Check fixed positioning, transition, and hover classes
    expect(container).toHaveClass('absolute')
    expect(container).toHaveClass('right-0')
    expect(container).toHaveClass('inset-y-0')
    expect(container).toHaveClass('opacity-0')
    expect(container).toHaveClass('pointer-events-none')
    expect(container).toHaveClass('group-hover:opacity-100')
    expect(container).toHaveClass('group-focus-within:opacity-100')

    // Check horizontal fade gradient background using var(--row-bg)
    const styleAttr = container?.getAttribute('style') ?? ''
    expect(styleAttr).toContain(
      'linear-gradient(to right, transparent 0%, var(--row-bg) 40%, var(--row-bg) 100%)',
    )
  })

  it('calls action onClick with row and stops event propagation on row click', () => {
    const onRowClick = vi.fn()
    const onActionClick = vi.fn()

    const actions: TableAction<TestRow>[] = [
      {
        key: 'edit',
        label: 'Edit Item',
        icon: RiEditLine,
        onClick: onActionClick,
      },
    ]

    render(
      <Table>
        <TableBody>
          <TableRow onClick={onRowClick}>
            <TableCell>
              <TableActions row={mockRow} actions={actions} mode="normal" />
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    )

    const editBtn = screen.getByRole('button', { name: 'Edit Item' })
    fireEvent.click(editBtn)

    expect(onActionClick).toHaveBeenCalledTimes(1)
    expect(onActionClick).toHaveBeenCalledWith(mockRow, expect.any(Object))
    // Crucial: clicking action must NEVER trigger the row click handler
    expect(onRowClick).not.toHaveBeenCalled()
  })

  it('partitions actions into visible buttons and more dropdown when exceeding maxVisible', async () => {
    const handleAction = vi.fn()

    const actions: TableAction<TestRow>[] = [
      { key: 'act-1', label: 'Action 1', icon: RiPlayLine, onClick: handleAction },
      { key: 'act-2', label: 'Action 2', icon: RiEyeLine, onClick: handleAction },
      { key: 'act-3', label: 'Action 3', icon: RiFileCopyLine, onClick: handleAction },
      { key: 'act-4', label: 'Action 4', icon: RiEditLine, onClick: handleAction },
      {
        key: 'act-5',
        label: 'Action 5 (Danger)',
        icon: RiDeleteBinLine,
        onClick: handleAction,
        variant: 'danger',
      },
    ]

    render(<TableActions row={mockRow} actions={actions} mode="normal" maxVisible={3} />)

    // First 3 should be visible buttons
    expect(screen.getByRole('button', { name: 'Action 1' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Action 2' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Action 3' })).toBeInTheDocument()

    // 4 and 5 should NOT be in the main document yet
    expect(screen.queryByRole('button', { name: 'Action 4' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Action 5 (Danger)' })).not.toBeInTheDocument()

    // The more (⋯) button must be present
    const moreBtn = screen.getByRole('button', { name: 'More actions' })
    expect(moreBtn).toBeInTheDocument()

    // Open dropdown via pointerDown (Radix UI)
    fireEvent.pointerDown(moreBtn, { button: 0 })

    // Items 4 and 5 should now appear inside the dropdown menu
    expect(await screen.findByRole('menuitem', { name: 'Action 4' })).toBeInTheDocument()
    const dangerItem = screen.getByRole('menuitem', { name: 'Action 5 (Danger)' })
    expect(dangerItem).toBeInTheDocument()
    expect(dangerItem).toHaveAttribute('data-variant', 'destructive')

    // Click menu item
    fireEvent.click(dangerItem)
    expect(handleAction).toHaveBeenCalledWith(mockRow, expect.any(Object))
  })

  it('keeps fixed actions visible when dropdown menu is open', () => {
    const actions: TableAction<TestRow>[] = [
      { key: '1', label: 'One', icon: RiPlayLine, onClick: vi.fn() },
      { key: '2', label: 'Two', icon: RiEditLine, onClick: vi.fn() },
    ]

    render(<TableActions row={mockRow} actions={actions} mode="sticky" maxVisible={1} />)

    const container = document.querySelector('[data-slot="table-actions"]')
    expect(container).toHaveClass('opacity-0')
    expect(container).not.toHaveAttribute('data-dropdown-open')

    const moreBtn = screen.getByRole('button', { name: 'More actions' })
    fireEvent.pointerDown(moreBtn, { button: 0 })

    // When dropdown is opened, container must force opacity-100 and pointer-events-auto
    expect(container).toHaveAttribute('data-dropdown-open', 'true')
    expect(container).toHaveClass('opacity-100')
    expect(container).toHaveClass('pointer-events-auto')
  })

  it('respects boolean and predicate disabled states', () => {
    const handleDisabled = vi.fn()
    const handleEnabled = vi.fn()

    const actions: TableAction<TestRow>[] = [
      {
        key: 'static-disabled',
        label: 'Static Disabled',
        icon: RiPlayLine,
        disabled: true,
        onClick: handleDisabled,
      },
      {
        key: 'predicate-disabled',
        label: 'Predicate Disabled',
        icon: RiEditLine,
        disabled: (row) => row.status === 'active',
        onClick: handleDisabled,
      },
      {
        key: 'enabled',
        label: 'Enabled Action',
        icon: RiEyeLine,
        disabled: (row) => row.status === 'inactive',
        onClick: handleEnabled,
      },
    ]

    render(<TableActions row={mockRow} actions={actions} mode="normal" />)

    const staticBtn = screen.getByRole('button', { name: 'Static Disabled' })
    expect(staticBtn).toBeDisabled()
    fireEvent.click(staticBtn)
    expect(handleDisabled).not.toHaveBeenCalled()

    const predicateBtn = screen.getByRole('button', { name: 'Predicate Disabled' })
    expect(predicateBtn).toBeDisabled()
    fireEvent.click(predicateBtn)
    expect(handleDisabled).not.toHaveBeenCalled()

    const enabledBtn = screen.getByRole('button', { name: 'Enabled Action' })
    expect(enabledBtn).toBeEnabled()
    fireEvent.click(enabledBtn)
    expect(handleEnabled).toHaveBeenCalledTimes(1)
  })

  it('respects boolean and predicate hidden states', () => {
    const actions: TableAction<TestRow>[] = [
      {
        key: 'visible',
        label: 'Visible Action',
        icon: RiEyeLine,
        onClick: vi.fn(),
      },
      {
        key: 'static-hidden',
        label: 'Static Hidden',
        icon: RiEditLine,
        hidden: true,
        onClick: vi.fn(),
      },
      {
        key: 'predicate-hidden',
        label: 'Predicate Hidden',
        icon: RiDeleteBinLine,
        hidden: (row) => row.id === 1,
        onClick: vi.fn(),
      },
    ]

    render(<TableActions row={mockRow} actions={actions} mode="normal" />)

    expect(screen.getByRole('button', { name: 'Visible Action' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Static Hidden' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Predicate Hidden' })).not.toBeInTheDocument()
  })
})
