import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { ProjectsTable } from './projects-table'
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
      lastVerificationStatus: 'failed',
      lastVerifiedAt: '2026-01-02T00:00:00.000Z',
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

describe('ProjectsTable', () => {
  it('indicates verification failure in Backup column', () => {
    render(<ProjectsTable projects={[makeProject()]} actions={actions} />)

    expect(screen.getByText('Verification Failed')).toBeInTheDocument()
  })

  it('hides Verification Failed badge when verification status is success or null', () => {
    const successProject = makeProject({
      backup: {
        ...makeProject().backup,
        lastVerificationStatus: 'success',
      },
    })
    const { rerender } = render(<ProjectsTable projects={[successProject]} actions={actions} />)
    expect(screen.queryByText('Verification Failed')).not.toBeInTheDocument()

    const unverifiedProject = makeProject({
      backup: {
        ...makeProject().backup,
        lastVerificationStatus: null,
        lastVerifiedAt: null,
      },
    })
    rerender(<ProjectsTable projects={[unverifiedProject]} actions={actions} />)
    expect(screen.queryByText('Verification Failed')).not.toBeInTheDocument()
  })

  it('displays Dependencies column with Not configured or counts and opens dependencies tab', () => {
    const onOpenDetail = vi.fn()
    const configuredProject = makeProject({
      id: 2,
      name: 'Beta',
      key: 'BET',
      dependencies: {
        configured: true,
        targetCount: 1,
        outdatedMajor: 0,
        outdatedMinor: 2,
        outdatedPatch: 1,
        vulnCritical: 0,
        vulnHigh: 1,
        vulnMedium: 0,
        vulnLow: 0,
        vulnUnknown: 0,
        lastScanStatus: 'success',
        lastScanAt: '2026-12-20T10:00:00.000Z',
      },
    })

    render(
      <ProjectsTable
        projects={[makeProject(), configuredProject]}
        actions={{ ...actions, onOpenDetail }}
      />,
    )

    expect(screen.getByRole('columnheader', { name: /dependencies/i })).toBeInTheDocument()
    const depsButton = screen.getByRole('button', { name: /1 vuln · 3 outdated/i })
    expect(depsButton).toBeInTheDocument()
    fireEvent.click(depsButton)
    expect(onOpenDetail).toHaveBeenCalledWith(2, 'dependencies')
  })
})
