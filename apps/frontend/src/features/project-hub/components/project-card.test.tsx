import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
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
    dependencies: {
      configured: false,
      targetCount: 0,
      outdatedMajor: 0,
      outdatedMinor: 0,
      outdatedPatch: 0,
      vulnCritical: 0,
      vulnHigh: 0,
      vulnMedium: 0,
      vulnLow: 0,
      vulnUnknown: 0,
      lastScanStatus: null,
      lastScanAt: null,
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

  it('displays Dependencies summary strip with counts or Not configured and opens dependencies tab', () => {
    const onOpenDetail = vi.fn()
    const { rerender } = render(
      <ProjectCard project={makeProject()} actions={{ ...actions, onOpenDetail }} />,
    )

    const depsStrip = screen.getByRole('button', { name: /dependencies/i })
    expect(depsStrip).toHaveTextContent('Not configured')
    fireEvent.click(depsStrip)
    expect(onOpenDetail).toHaveBeenCalledWith(1, 'dependencies')

    rerender(
      <ProjectCard
        project={makeProject({
          dependencies: {
            configured: true,
            targetCount: 2,
            outdatedMajor: 1,
            outdatedMinor: 2,
            outdatedPatch: 3,
            vulnCritical: 1,
            vulnHigh: 2,
            vulnMedium: 0,
            vulnLow: 0,
            vulnUnknown: 0,
            lastScanStatus: 'success',
            lastScanAt: '2026-12-20T10:00:00.000Z',
          },
        })}
        actions={{ ...actions, onOpenDetail }}
      />,
    )

    expect(screen.getByRole('button', { name: /dependencies/i })).toHaveTextContent(
      '3 vulns · 6 outdated',
    )
  })
})
