import { formatDateTime } from '@/lib/date'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { TaskCommentRecord, TaskRecord } from '../../types/task'

const mockCreateTaskComment = vi.fn()
const mockUpdateTaskComment = vi.fn()
const mockDeleteTaskComment = vi.fn()
const mockUseSession = vi.fn()
const mockFetchAuthMode = vi.fn()

vi.mock('../../api/comments-api', () => ({
  createTaskComment: (...args: unknown[]) => mockCreateTaskComment(...args),
  updateTaskComment: (...args: unknown[]) => mockUpdateTaskComment(...args),
  deleteTaskComment: (...args: unknown[]) => mockDeleteTaskComment(...args),
}))

vi.mock('@/lib/auth-client', () => ({
  useSession: () => mockUseSession(),
  fetchAuthMode: () => mockFetchAuthMode(),
}))

const { TaskComments } = await import('./task-comments')
const { TaskBoardCard } = await import('./task-board-card')

function makeComment(overrides: Partial<TaskCommentRecord> = {}): TaskCommentRecord {
  return {
    id: 1,
    taskId: 42,
    authorUserId: 'user-1',
    authorName: 'Alice Operator',
    agentKeyId: null,
    agentKeyLabel: null,
    bodyMarkdown: 'Initial **finding**',
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  }
}

function makeTask(overrides: Partial<TaskRecord> = {}): TaskRecord {
  return {
    id: 42,
    projectId: 1,
    taskNumber: 7,
    taskKey: 'TM-7',
    title: 'Implement comments',
    descriptionMarkdown: '',
    status: 'in_progress',
    priority: 'medium',
    type: 'feature',
    dueDate: null,
    milestoneId: null,
    link: '',
    position: 0,
    archivedAt: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    labels: [],
    milestone: null,
    subtaskCounts: { completed: 1, total: 2 },
    commentCount: 0,
    ...overrides,
  }
}

describe('TaskComments', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockUseSession.mockReturnValue({ data: { user: { id: 'user-1' } }, isPending: false })
    mockFetchAuthMode.mockResolvedValue('password')
  })

  it('renders comments oldest-first with author, timestamp, markdown, edited indicator, and agent badge', async () => {
    const comments = [
      makeComment({
        id: 1,
        authorName: 'Alice Operator',
        bodyMarkdown: 'First **bold** note',
        createdAt: '2026-12-01T10:00:00.000Z',
        updatedAt: '2026-12-01T10:05:00.000Z',
      }),
      makeComment({
        id: 2,
        authorName: 'Alice Operator',
        agentKeyId: null,
        agentKeyLabel: 'CI Bot',
        bodyMarkdown: 'Automated summary',
        createdAt: '2026-12-01T11:30:00.000Z',
        updatedAt: '2026-12-01T11:30:00.000Z',
      }),
    ]

    render(<TaskComments taskId={42} comments={comments} readOnly={false} />)

    const items = screen.getAllByTestId(/^task-comment-\d+$/)
    expect(items).toHaveLength(2)
    expect(within(items[0]).getByText('Alice Operator')).toBeInTheDocument()
    expect(within(items[0]).getByText(formatDateTime(comments[0].createdAt))).toBeInTheDocument()
    expect(within(items[0]).getByText('bold').tagName).toBe('STRONG')
    expect(within(items[0]).getByText('edited')).toBeInTheDocument()

    expect(within(items[1]).getByText('Agent')).toBeInTheDocument()
    expect(within(items[1]).getByText('CI Bot')).toBeInTheDocument()
    expect(within(items[1]).getByText(formatDateTime(comments[1].createdAt))).toBeInTheDocument()
    expect(within(items[1]).queryByText('edited')).not.toBeInTheDocument()
    await waitFor(() => expect(mockFetchAuthMode).toHaveBeenCalled())
  })

  it('supports preview toggle and posting a new comment', async () => {
    const onChanged = vi.fn()
    mockCreateTaskComment.mockResolvedValue({
      success: true,
      data: makeComment({ id: 3, bodyMarkdown: 'New **update**' }),
    })

    render(<TaskComments taskId={42} comments={[]} readOnly={false} onChanged={onChanged} />)

    const textarea = screen.getByLabelText('New comment')
    fireEvent.change(textarea, { target: { value: 'New **update**' } })

    const previewTab = screen.getByRole('tab', { name: /preview/i })
    fireEvent.mouseDown(previewTab)
    fireEvent.click(previewTab)
    expect(screen.getByText('update').tagName).toBe('STRONG')

    fireEvent.click(screen.getByRole('button', { name: /comment/i }))

    await waitFor(() => {
      expect(mockCreateTaskComment).toHaveBeenCalledWith(42, { bodyMarkdown: 'New **update**' })
      expect(onChanged).toHaveBeenCalled()
    })
  })

  it('shows inline validation error for empty or whitespace-only comment submissions', async () => {
    render(<TaskComments taskId={42} comments={[makeComment({ id: 10 })]} readOnly={false} />)

    const newTextarea = screen.getByLabelText('New comment')
    fireEvent.change(newTextarea, { target: { value: '   \n  ' } })
    fireEvent.click(screen.getByRole('button', { name: /^comment$/i }))

    expect(await screen.findByText('Comment cannot be empty')).toBeInTheDocument()
    expect(mockCreateTaskComment).not.toHaveBeenCalled()

    // Inline edit validation
    fireEvent.click(await screen.findByRole('button', { name: /edit comment/i }))
    const editBox = screen.getByLabelText('Edit comment')
    fireEvent.change(editBox, { target: { value: '   ' } })
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }))

    const alerts = await screen.findAllByRole('alert')
    expect(alerts.some((el) => el.textContent === 'Comment cannot be empty')).toBe(true)
    expect(mockUpdateTaskComment).not.toHaveBeenCalled()
  })

  it('supports inline editing and confirming deletion', async () => {
    const onChanged = vi.fn()
    const comment = makeComment({ id: 10, bodyMarkdown: 'Original text' })

    mockUpdateTaskComment.mockResolvedValue({
      success: true,
      data: makeComment({ id: 10, bodyMarkdown: 'Updated text' }),
    })
    mockDeleteTaskComment.mockResolvedValue({ success: true })

    render(<TaskComments taskId={42} comments={[comment]} readOnly={false} onChanged={onChanged} />)

    // Edit inline
    fireEvent.click(await screen.findByRole('button', { name: /edit comment/i }))
    const editBox = screen.getByLabelText('Edit comment')
    fireEvent.change(editBox, { target: { value: 'Updated text' } })
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }))

    await waitFor(() => {
      expect(mockUpdateTaskComment).toHaveBeenCalledWith(10, { bodyMarkdown: 'Updated text' })
      expect(onChanged).toHaveBeenCalledTimes(1)
    })

    // Delete with confirmation dialog
    fireEvent.click(screen.getByRole('button', { name: /delete comment/i }))
    expect(screen.getByText(/delete comment\?/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /delete permanently/i }))

    await waitFor(() => {
      expect(mockDeleteTaskComment).toHaveBeenCalledWith(10)
      expect(onChanged).toHaveBeenCalledTimes(2)
    })
  })

  it('hides edit/delete controls until auth mode resolves', () => {
    mockFetchAuthMode.mockReturnValue(new Promise(() => {}))
    const comments = [makeComment({ id: 1, authorUserId: 'user-1', bodyMarkdown: 'Pending auth' })]

    render(<TaskComments taskId={42} comments={comments} readOnly={false} />)

    expect(screen.queryByRole('button', { name: /edit comment/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /delete comment/i })).not.toBeInTheDocument()
  })

  it('hides edit/delete controls for non-authors in full Auth Mode', async () => {
    mockFetchAuthMode.mockResolvedValue('full')
    mockUseSession.mockReturnValue({ data: { user: { id: 'user-1' } }, isPending: false })

    const comments = [
      makeComment({ id: 1, authorUserId: 'user-1', bodyMarkdown: 'My comment' }),
      makeComment({ id: 2, authorUserId: 'user-2', bodyMarkdown: 'Other user comment' }),
    ]

    render(<TaskComments taskId={42} comments={comments} readOnly={false} />)

    const items = screen.getAllByTestId(/^task-comment-\d+$/)
    expect(
      await within(items[0]).findByRole('button', { name: /edit comment/i }),
    ).toBeInTheDocument()
    expect(within(items[0]).getByRole('button', { name: /delete comment/i })).toBeInTheDocument()
    expect(within(items[1]).queryByRole('button', { name: /edit comment/i })).toBeNull()
    expect(within(items[1]).queryByRole('button', { name: /delete comment/i })).toBeNull()
  })

  it('hides composer and edit/delete controls in read-only mode', () => {
    const comments = [makeComment({ id: 1, bodyMarkdown: 'Read only note' })]
    render(<TaskComments taskId={42} comments={comments} readOnly={true} />)

    expect(screen.getByText('Read only note')).toBeInTheDocument()
    expect(screen.queryByLabelText('New comment')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /edit comment/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /delete comment/i })).not.toBeInTheDocument()
  })
})

describe('TaskBoardCard comment count badge', () => {
  it('shows comment count badge when commentCount > 0 and omits it when 0', () => {
    const { rerender } = render(<TaskBoardCard task={makeTask({ commentCount: 0 })} />)
    expect(screen.queryByTestId('task-comment-count-TM-7')).not.toBeInTheDocument()

    rerender(<TaskBoardCard task={makeTask({ commentCount: 3 })} />)
    const badge = screen.getByTestId('task-comment-count-TM-7')
    expect(badge).toHaveTextContent('3')
  })
})
