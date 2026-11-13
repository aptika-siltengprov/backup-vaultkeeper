import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ProjectModal } from './project-modal'
import * as createProjectModule from '@/services/create-uptime-project'
import * as updateProjectModule from '@/services/update-uptime-project'
import type { UptimeProject } from '@/types/uptime'

const mockInvalidate = vi.fn().mockResolvedValue(undefined)

vi.mock('@tanstack/react-router', () => ({
  useRouter: () => ({
    invalidate: mockInvalidate,
  }),
}))

describe('ProjectModal', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    mockInvalidate.mockClear()
  })

  it('renders create mode and auto-generates slug from name', () => {
    render(<ProjectModal open={true} onOpenChange={vi.fn()} />)

    expect(screen.getByRole('heading', { name: 'Create Project' })).toBeInTheDocument()
    const nameInput = screen.getByLabelText(/Project Name/i)
    const slugInput = screen.getByLabelText(/Slug/i)

    fireEvent.change(nameInput, { target: { value: 'Core Platform' } })
    expect(slugInput).toHaveValue('core-platform')
  })

  it('renders edit mode with pre-filled fields', () => {
    const existingProject: UptimeProject = {
      id: 5,
      name: 'Existing API',
      slug: 'existing-api',
      description: 'Some description',
      createdAt: '2026-11-12T00:00:00.000Z',
      updatedAt: '2026-11-12T00:00:00.000Z',
      services: [],
    }

    render(<ProjectModal open={true} onOpenChange={vi.fn()} project={existingProject} />)

    expect(screen.getByRole('heading', { name: 'Edit Project' })).toBeInTheDocument()
    expect(screen.getByLabelText(/Project Name/i)).toHaveValue('Existing API')
    expect(screen.getByLabelText(/Slug/i)).toHaveValue('existing-api')
    expect(screen.getByLabelText(/Description/i)).toHaveValue('Some description')
    expect(screen.getByRole('button', { name: 'Save Changes' })).toBeInTheDocument()
  })

  it('calls createUptimeProject and closes on success', async () => {
    const onOpenChange = vi.fn()
    const onSuccess = vi.fn()

    const spy = vi.spyOn(createProjectModule, 'createUptimeProject').mockResolvedValueOnce({
      success: true,
      data: {
        id: 10,
        name: 'New System',
        slug: 'new-system',
        description: null,
        createdAt: '2026-11-12T00:00:00.000Z',
        updatedAt: '2026-11-12T00:00:00.000Z',
        services: [],
      },
    })

    render(<ProjectModal open={true} onOpenChange={onOpenChange} onSuccess={onSuccess} />)

    fireEvent.change(screen.getByLabelText(/Project Name/i), { target: { value: 'New System' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create Project' }))

    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith({
        name: 'New System',
        slug: 'new-system',
        description: null,
      })
      expect(mockInvalidate).toHaveBeenCalled()
      expect(onSuccess).toHaveBeenCalled()
      expect(onOpenChange).toHaveBeenCalledWith(false)
    })
  })

  it('calls updateUptimeProject in edit mode', async () => {
    const onOpenChange = vi.fn()
    const onSuccess = vi.fn()

    const existingProject: UptimeProject = {
      id: 5,
      name: 'Existing API',
      slug: 'existing-api',
      description: 'Old desc',
      createdAt: '2026-11-12T00:00:00.000Z',
      updatedAt: '2026-11-12T00:00:00.000Z',
      services: [],
    }

    const spy = vi.spyOn(updateProjectModule, 'updateUptimeProject').mockResolvedValueOnce({
      success: true,
      data: {
        ...existingProject,
        name: 'Updated API',
      },
    })

    render(
      <ProjectModal
        open={true}
        onOpenChange={onOpenChange}
        project={existingProject}
        onSuccess={onSuccess}
      />,
    )

    fireEvent.change(screen.getByLabelText(/Project Name/i), { target: { value: 'Updated API' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }))

    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith(5, {
        name: 'Updated API',
        slug: 'existing-api',
        description: 'Old desc',
      })
      expect(mockInvalidate).toHaveBeenCalled()
      expect(onSuccess).toHaveBeenCalled()
      expect(onOpenChange).toHaveBeenCalledWith(false)
    })
  })

  it('displays field errors from server', async () => {
    vi.spyOn(createProjectModule, 'createUptimeProject').mockResolvedValueOnce({
      success: false,
      error: 'Validation failed',
      fieldErrors: {
        slug: ['A project with this slug already exists'],
      },
    })

    render(<ProjectModal open={true} onOpenChange={vi.fn()} />)

    fireEvent.change(screen.getByLabelText(/Project Name/i), { target: { value: 'Duplicate' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create Project' }))

    await waitFor(() => {
      expect(screen.getByText('A project with this slug already exists')).toBeInTheDocument()
    })
  })
})
