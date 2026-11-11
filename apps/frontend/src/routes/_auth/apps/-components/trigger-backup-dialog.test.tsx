import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TriggerBackupDialog } from './trigger-backup-dialog'
import type { App, StorageTarget } from '@/types'

const mockApp: App = {
  id: 1,
  name: 'Test App',
  url: 'https://testapp.com',
  description: 'A test description',
  status: 'active',
  logoPath: null,
  tags: [],
  createdAt: '2026-06-16T12:00:00.000Z',
  updatedAt: '2026-06-16T12:00:00.000Z',
  defaultStorageTargetId: null,
  defaultStorageTarget: null,
  backupSchedule: null,
  verificationSchedule: null,
}

const mockActiveTargets: StorageTarget[] = [
  {
    id: 101,
    name: 'Target A (Active)',
    type: 'local',
    status: 'active',
    description: null,
    createdAt: '2026-06-16T12:00:00.000Z',
    updatedAt: '2026-06-16T12:00:00.000Z',
    deletedAt: null,
    localPath: '/tmp/a',
  },
  {
    id: 102,
    name: 'Target B (Active)',
    type: 's3',
    status: 'active',
    description: null,
    createdAt: '2026-06-16T12:00:00.000Z',
    updatedAt: '2026-06-16T12:00:00.000Z',
    deletedAt: null,
    s3Endpoint: 'https://s3.amazonaws.com',
    s3Region: 'us-east-1',
    s3Bucket: 'my-bucket',
    s3Path: null,
  },
]

if (typeof window !== 'undefined' && !window.PointerEvent) {
  class MockPointerEvent extends Event {
    button: number
    ctrlKey: boolean
    constructor(type: string, props: Record<string, unknown> = {}) {
      super(type, props)
      this.button = (props.button as number) || 0
      this.ctrlKey = (props.ctrlKey as boolean) || false
    }
  }
  window.PointerEvent = MockPointerEvent as unknown as typeof PointerEvent
}

if (typeof window !== 'undefined' && !Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = vi.fn()
}

if (typeof window !== 'undefined' && !window.scrollTo) {
  window.scrollTo = vi.fn()
}

function renderDialog({
  app = mockApp,
  activeTargets = mockActiveTargets,
  open = true,
  onSuccess = vi.fn(),
} = {}) {
  const onOpenChange = vi.fn()
  const result = render(
    <TriggerBackupDialog
      app={app}
      activeTargets={activeTargets}
      open={open}
      onOpenChange={onOpenChange}
      onSuccess={onSuccess}
    />,
  )
  return { onOpenChange, onSuccess, ...result }
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.restoreAllMocks()
})

describe('TriggerBackupDialog', () => {
  it('renders modal with app details, dropdown, and trigger/cancel buttons when open', () => {
    renderDialog()

    expect(screen.getByRole('heading', { name: /trigger backup/i })).toBeInTheDocument()
    expect(screen.getByText('Test App')).toBeInTheDocument()
    expect(screen.getByText('https://testapp.com')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: /storage target/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /cancel/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /trigger backup/i })).toBeInTheDocument()
  })

  it('does not render content when closed', () => {
    renderDialog({ open: false })

    expect(screen.queryByText('Trigger Backup')).not.toBeInTheDocument()
  })

  it('pre-selects the default storage target of the App if configured', async () => {
    const appWithDefault: App = {
      ...mockApp,
      defaultStorageTargetId: 101,
      defaultStorageTarget: {
        name: 'Target A (Active)',
        status: 'active',
      },
    }

    renderDialog({ app: appWithDefault })

    const select = screen.getByRole('combobox', { name: /storage target/i })
    expect(select).toHaveTextContent('Target A (Active)')
  })

  it('pre-selects and shows inactive default storage target if configured on the App', async () => {
    const appWithInactiveDefault: App = {
      ...mockApp,
      defaultStorageTargetId: 999,
      defaultStorageTarget: {
        name: 'Target Old (Inactive)',
        status: 'inactive',
      },
    }

    renderDialog({ app: appWithInactiveDefault })

    const select = screen.getByRole('combobox', { name: /storage target/i })
    expect(select).toHaveTextContent('Target Old (Inactive)')

    // Click selector to verify the inactive default target is in the list
    fireEvent.click(select)
    const option = await screen.findByRole('option', { name: /Target Old/i })
    expect(option).toBeInTheDocument()
    expect(option).toHaveTextContent('Inactive')
  })

  it('lists active storage targets in the dropdown options', async () => {
    renderDialog()

    const select = screen.getByRole('combobox', { name: /storage target/i })
    fireEvent.click(select)

    const optionA = await screen.findByRole('option', { name: /Target A \(Active\)/ })
    const optionB = await screen.findByRole('option', { name: /Target B \(Active\)/ })

    expect(optionA).toBeInTheDocument()
    expect(optionB).toBeInTheDocument()
  })

  it('shows validation error on submit when no target is pre-selected or chosen', async () => {
    renderDialog()

    fireEvent.click(screen.getByRole('button', { name: /trigger backup/i }))

    await waitFor(() => {
      expect(screen.getByText('Storage Target is required')).toBeInTheDocument()
    })
  })

  it('calls triggerBackup API service and onSuccess callback on successful trigger', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      headers: new Headers({ 'Content-Type': 'application/json' }),
      json: () =>
        Promise.resolve({
          id: 'bk_123',
          app_id: 1,
          storage_target_id: 101,
          triggered_by: 'manual',
          status: 'triggered',
          triggered_at: 'now',
          created_at: 'now',
          updated_at: 'now',
        }),
    } as Response)

    const { onSuccess } = renderDialog()

    const select = screen.getByRole('combobox', { name: /storage target/i })
    fireEvent.click(select)

    const optionA = await screen.findByRole('option', { name: /Target A/i })
    fireEvent.click(optionA)

    fireEvent.click(screen.getByRole('button', { name: /trigger backup/i }))

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(1)
    })

    const [url, init] = fetchSpy.mock.calls[0]
    expect(url).toBe('/api/backup-jobs/trigger')
    expect(init?.method).toBe('POST')
    expect(init?.body).toBe(JSON.stringify({ app_id: 1, storage_target_id: 101 }))

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalledTimes(1)
    })
  })

  it('renders server-side failure messages inline in the modal on API rejection', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      status: 409,
      headers: new Headers({ 'Content-Type': 'application/json' }),
      json: () => Promise.resolve({ message: 'A backup is already in progress' }),
    } as Response)

    renderDialog()

    const select = screen.getByRole('combobox', { name: /storage target/i })
    fireEvent.click(select)

    const optionA = await screen.findByRole('option', { name: /Target A/i })
    fireEvent.click(optionA)

    fireEvent.click(screen.getByRole('button', { name: /trigger backup/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent('A backup is already in progress')
  })
})
