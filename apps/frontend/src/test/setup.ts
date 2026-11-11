import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'
import { toast } from 'sonner'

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
