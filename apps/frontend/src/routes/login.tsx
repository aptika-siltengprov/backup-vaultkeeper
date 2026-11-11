import { useState, useEffect } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useSession, fetchAuthMode } from '@/lib/auth-client'
import { LoginForm } from '@/components/login-form'
import { RiFireLine } from '@remixicon/react'

export const Route = createFileRoute('/login')({
  component: LoginPage,
})

export function LoginPage() {
  const { data: session, isPending: isSessionPending } = useSession()
  const [mode, setMode] = useState<'password' | 'full' | null>(null)
  const navigate = useNavigate()

  // Redirect if already authenticated
  useEffect(() => {
    if (session) {
      navigate({ to: '/' })
    }
  }, [session, navigate])

  // Fetch auth mode configuration on mount
  useEffect(() => {
    let active = true
    fetchAuthMode().then((m) => {
      if (active) setMode(m)
    })
    return () => {
      active = false
    }
  }, [])

  const isLoading = isSessionPending || mode === null

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <RiFireLine className="h-10 w-10 animate-bounce text-orange-500" />
          <p className="text-sm text-muted-foreground">
            {isSessionPending ? 'Checking session...' : 'Loading configuration...'}
          </p>
        </div>
      </div>
    )
  }

  // If already authenticated and navigating away, don't show login form
  if (session) {
    return null
  }

  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-6 bg-background p-6 md:p-10">
      <div className="w-full max-w-sm">
        <LoginForm mode={mode} />
      </div>
    </div>
  )
}
