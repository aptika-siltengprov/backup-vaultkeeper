import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ProjectCard } from './project-card'
import type { ProjectHubSummaryItem } from '../types/project-hub'

function makeProject(overrides: Partial<ProjectHubSummaryItem> = {}): ProjectHubSummaryItem {
  return {
    id: 1,
    name: 'Alpha',
    key: 'ALP',
    description: null,
    logoUrl: null,
    tags: [],
    updatedAt: '2026-01-01T00:00:00.000Z',
    pinned: false,
    pinnedAt: null,
    tasks: {
      activeCount: 0,
      overdueCount: 0,
      inProgressCount: 0,
      nextMilestone: null,
    },
    backup: {
      configured: true,
      lastJobStatus: 'success',
      lastJobAt: '2026-01-01T00:00:00.000Z',
      nextScheduleRun: null,
      defaultStorageTargetName: 'Local',
      overdue: false,
      overdue_since: null,
      lastVerificationStatus: 'success',
      lastVerifiedAt: '2026-01-01T00:00:00.000Z',
    },
    uptime: {
      configured: false,
      health: 'unknown',
      monitorsUp: 0,
      monitorsTotal: 0,
      openIncidents: 0,
    },
    ...overrides,
  }
}

const actions = {
  onTogglePin: vi.fn(),
  onOpenDetail: vi.fn(),
  onEdit: vi.fn(),
  onArchive: vi.fn(),
  onRestore: vi.fn(),
  onDelete: vi.fn(),
  onTriggerBackup: vi.fn(),
}

describe('ProjectCard', () => {
  it('displays Verification Failed badge alongside Overdue Backup badge', () => {
    const project = makeProject({
      backup: {
        configured: true,
        lastJobStatus: 'success',
        lastJobAt: '2026-01-01T00:00:00.000Z',
        nextScheduleRun: null,
        defaultStorageTargetName: 'Local',
        overdue: true,
        overdue_since: '2026-01-01T00:00:00.000Z',
        lastVerificationStatus: 'failed',
        lastVerifiedAt: '2026-01-02T00:00:00.000Z',
      },
    })

    render(<ProjectCard project={project} actions={actions} />)

    expect(screen.getByText('Overdue Backup')).toBeInTheDocument()
    expect(screen.getByText('Verification Failed')).toBeInTheDocument()
  })

  it('hides Verification Failed badge when verification status is success or null', () => {
    const { rerender } = render(<ProjectCard project={makeProject()} actions={actions} />)
    expect(screen.queryByText('Verification Failed')).not.toBeInTheDocument()

    const unverifiedProject = makeProject({
      backup: {
        ...makeProject().backup,
        lastVerificationStatus: null,
        lastVerifiedAt: null,
      },
    })
    rerender(<ProjectCard project={unverifiedProject} actions={actions} />)
    expect(screen.queryByText('Verification Failed')).not.toBeInTheDocument()
  })
})
