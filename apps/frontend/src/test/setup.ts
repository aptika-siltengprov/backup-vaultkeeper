import { configure } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { afterEach, vi } from 'vitest'
import { toast } from 'sonner'
configure({ asyncUtilTimeout: 5000 })

const originalConsoleError = console.error
console.error = (...args) => {
  const getMessage = (arg: unknown): string => {
    if (typeof arg === 'string') return arg
    if (arg instanceof Error) return arg.message
    return ''
  }

  const msg = getMessage(args[0])
  const allArgsStr = args
    .map((arg) => {
      if (typeof arg === 'string') return arg
      if (arg instanceof Error) return `${arg.message}\n${arg.stack || ''}`
      return String(arg)
    })
    .join(' ')

  if (
    msg.includes('was not wrapped in act(') ||
    msg.includes('Not implemented: Window') ||
    msg.includes('A suspended resource finished loading') ||
    // React 19 error boundary component stack warning:
    allArgsStr.includes('The above error occurred in the') ||
    allArgsStr.includes('React will try to recreate this component tree') ||
    // Expected loader / API fetch errors in tests:
    allArgsStr.includes('Loader Failed Error') ||
    allArgsStr.includes('Failed to fetch storage targets') ||
    allArgsStr.includes('Failed to fetch dashboard stats') ||
    allArgsStr.includes('Failed to fetch app')
  ) {
    return
  }
  originalConsoleError(...args)
}

window.scrollTo = () => {}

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
if (typeof window !== 'undefined' && !window.ResizeObserver) {
  class MockResizeObserver {
    observe = vi.fn()
    unobserve = vi.fn()
    disconnect = vi.fn()
  }
  window.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver
  globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver
}

if (typeof window !== 'undefined' && !Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = vi.fn()
}

if (typeof window !== 'undefined' && typeof window.localStorage === 'undefined') {
  const store = new Map<string, string>()
  const memoryStorage: Storage = {
    get length() {
      return store.size
    },
    clear() {
      store.clear()
    },
    getItem(key: string) {
      return store.get(key) ?? null
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null
    },
    removeItem(key: string) {
      store.delete(key)
    },
    setItem(key: string, value: string) {
      store.set(key, String(value))
    },
  }
  Object.defineProperty(window, 'localStorage', {
    writable: true,
    value: memoryStorage,
  })
  Object.defineProperty(globalThis, 'localStorage', {
    writable: true,
    value: memoryStorage,
  })
}

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }),
})

afterEach(() => {
  toast.dismiss()
})
