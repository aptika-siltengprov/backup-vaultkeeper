import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { DependencyPackage } from '../types/dependency-types'
import { DependencyPackagesTable } from './dependency-packages-table'

function makePkg(overrides: Partial<DependencyPackage>): DependencyPackage {
  return {
    id: 1,
    targetId: 10,
    name: 'example',
    currentVersion: '1.0.0',
    latestVersion: '1.0.0',
    updateType: 'none',
    isDirect: true,
    isDev: false,
    ecosystem: 'node',
    ...overrides,
  }
}

describe('DependencyPackagesTable', () => {
  it('renders "—" for transitive or unchecked packages and "Up to date" only for verified current direct dependencies', () => {
    render(
      <DependencyPackagesTable
        packages={[
          makePkg({
            id: 1,
            name: 'direct-current',
            isDirect: true,
            latestVersion: '1.0.0',
            updateType: 'none',
          }),
          makePkg({
            id: 2,
            name: 'direct-unchecked',
            isDirect: true,
            latestVersion: null,
            updateType: 'none',
          }),
          makePkg({
            id: 3,
            name: 'transitive-pkg',
            isDirect: false,
            latestVersion: '1.0.0',
            updateType: 'none',
          }),
          makePkg({
            id: 4,
            name: 'direct-major',
            isDirect: true,
            latestVersion: '2.0.0',
            updateType: 'major',
          }),
        ]}
      />,
    )

    const getRow = (pkgName: string) => {
      const cell = screen.getByText(pkgName)
      const row = cell.closest('tr')
      expect(row).not.toBeNull()
      return within(row!)
    }

    expect(getRow('direct-current').getByText('Up to date')).toBeInTheDocument()

    const uncheckedRow = screen.getByText('direct-unchecked').closest('tr')!
    expect(within(uncheckedRow).queryByText('Up to date')).not.toBeInTheDocument()
    expect(within(uncheckedRow).getAllByText('—')).toHaveLength(2)

    const transitiveRow = screen.getByText('transitive-pkg').closest('tr')!
    expect(within(transitiveRow).queryByText('Up to date')).not.toBeInTheDocument()
    expect(within(transitiveRow).getByText('—')).toBeInTheDocument()

    expect(getRow('direct-major').getByText('major')).toBeInTheDocument()
  })
})
