import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { ProjectModal } from './project-modal'
import type { Project } from '../types/project'

const mockCreateProject = vi.fn()
const mockUpdateProject = vi.fn()
const mockListProjectTags = vi.fn()

vi.mock('../api/projects-api', () => ({
  createProject: (...args: unknown[]) => mockCreateProject(...args),
  updateProject: (...args: unknown[]) => mockUpdateProject(...args),
  listProjectTags: (...args: unknown[]) => mockListProjectTags(...args),
}))

const SAMPLE_PROJECT: Project = {
  id: 10,
  name: 'Alpha App',
  key: 'ALPHA',
  emoji: '📁',
  description: 'Existing desc',
  overviewMarkdown: '',
  logoPath: '/uploads/logos/alpha.png',
  url: null,
  hasTriggerToken: false,
  defaultStorageTargetId: null,
  backupSchedule: null,
  verificationSchedule: null,
  tags: ['prod'],
  taskSeq: 0,
  archivedAt: null,
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
}

describe('ProjectModal', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockListProjectTags.mockResolvedValue(['prod', 'web'])
  })

  it('auto-suggests uppercase Project Key in create mode and submits without backup URL', async () => {
    const onSuccess = vi.fn()
    mockCreateProject.mockResolvedValueOnce({
      success: true,
      data: {
        ...SAMPLE_PROJECT,
        id: 11,
        name: 'Mee At Work',
        key: 'MAW',
      },
    })

    render(<ProjectModal open onOpenChange={vi.fn()} onSuccess={onSuccess} />)

    const nameInput = screen.getByLabelText(/name/i)
    fireEvent.change(nameInput, { target: { value: 'Mee At Work' } })

    const keyInput = screen.getByLabelText(/^key/i) as HTMLInputElement
    expect(keyInput.value).toMatch(/^[A-Z][A-Z0-9]{1,5}$/)
    expect(keyInput).not.toBeDisabled()

    fireEvent.click(screen.getByRole('button', { name: /create project/i }))

    await waitFor(() => {
      expect(mockCreateProject).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Mee At Work',
          key: keyInput.value,
        }),
      )
    })
    expect(onSuccess).toHaveBeenCalled()
  })

  it('locks Project Key in edit mode and supports clearing logo', async () => {
    const onSuccess = vi.fn()
    mockUpdateProject.mockResolvedValueOnce({
      success: true,
      data: { ...SAMPLE_PROJECT, logoPath: null },
    })

    render(
      <ProjectModal open onOpenChange={vi.fn()} project={SAMPLE_PROJECT} onSuccess={onSuccess} />,
    )

    const keyInput = screen.getByLabelText(/^key/i)
    expect(keyInput).toBeDisabled()

    fireEvent.click(screen.getByRole('button', { name: /^remove$/i }))
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

    await waitFor(() => {
      expect(mockUpdateProject).toHaveBeenCalledWith(
        10,
        expect.objectContaining({
          name: 'Alpha App',
          clearLogo: true,
        }),
      )
    })
    expect(onSuccess).toHaveBeenCalled()
  })
})
