import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ProjectHubSummaryItem } from '../types/project-hub'
import { ProjectOverviewTab } from './project-overview-tab'

const sampleSummary: ProjectHubSummaryItem = {
  id: 1,
  name: 'Alpha',
  key: 'ALP',
  description: null,
  logoUrl: null,
  tags: ['core'],
  updatedAt: '2026-11-17T10:00:00Z',
  pinned: false,
  pinnedAt: null,
  tasks: {
    activeCount: 4,
    overdueCount: 1,
    inProgressCount: 2,
    nextMilestone: null,
  },
  backup: {
    configured: true,
    lastJobStatus: 'completed',
    lastJobAt: '2026-11-17T10:00:00Z',
    nextScheduleRun: null,
    defaultStorageTargetName: 'S3',
  },
  uptime: {
    configured: true,
    health: 'up',
    monitorsUp: 5,
    monitorsTotal: 5,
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
}

describe('ProjectOverviewTab', () => {
  it('renders four domain summary tiles including Dependencies and switches tabs on click', () => {
    const onSelectTab = vi.fn()

    render(
      <ProjectOverviewTab
        summary={sampleSummary}
        overviewMarkdown="# Project Notes"
        isArchived={false}
        onSaveOverview={vi.fn().mockResolvedValue(true)}
        onSelectTab={onSelectTab}
      />,
    )

    expect(screen.getByText(/4 active/i)).toBeInTheDocument()
    expect(screen.getByText(/completed/i)).toBeInTheDocument()
    expect(screen.getByText(/5\/5 monitors up/i)).toBeInTheDocument()
    expect(screen.getByText(/not configured/i)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /open tasks/i }))
    expect(onSelectTab).toHaveBeenCalledWith('tasks')

    fireEvent.click(screen.getByRole('button', { name: /open backups/i }))
    expect(onSelectTab).toHaveBeenCalledWith('backups')

    fireEvent.click(screen.getByRole('button', { name: /open uptime/i }))
    expect(onSelectTab).toHaveBeenCalledWith('uptime')

    fireEvent.click(screen.getByRole('button', { name: /open dependencies/i }))
    expect(onSelectTab).toHaveBeenCalledWith('dependencies')
  })

  it('renders editable markdown note and calls onSaveOverview', () => {
    const onSaveOverview = vi.fn().mockResolvedValue(true)

    render(
      <ProjectOverviewTab
        summary={sampleSummary}
        overviewMarkdown="Initial note"
        isArchived={false}
        onSaveOverview={onSaveOverview}
        onSelectTab={vi.fn()}
      />,
    )

    expect(screen.getByDisplayValue('Initial note')).toBeInTheDocument()
    const textarea = screen.getByRole('textbox')
    fireEvent.change(textarea, { target: { value: 'Updated note' } })
    fireEvent.click(screen.getByRole('button', { name: /save/i }))

    expect(onSaveOverview).toHaveBeenCalledWith('Updated note')
  })
})
