'use client'

import { Button } from '@/components/ui/button'
import { Field, FieldGroup } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { FieldWrapper } from '@/components/shared/field-wrapper'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@/components/ui/input-group'
import { authClient, OWNER_EMAIL } from '@/lib/auth-client'
import { cn } from '@/lib/utils'
import { RiEyeCloseLine, RiEyeLine } from '@remixicon/react'
import { useNavigate } from '@tanstack/react-router'
import { useState, useTransition } from 'react'

import { toast } from 'sonner'

export function LoginForm({
  mode,
  className,
  ...props
}: {
  mode: 'password' | 'full'
} & React.ComponentProps<'div'>) {
  const [usernameOrEmail, setUsernameOrEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [isLoggingIn, startTransition] = useTransition()
  const navigate = useNavigate()

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!password) return
    if (mode === 'full' && !usernameOrEmail) return

    startTransition(async () => {
      setErrorMsg('')
      try {
        let result
        if (mode === 'password') {
          result = await authClient.signIn.email({
            email: OWNER_EMAIL,
            password,
          })
        } else {
          // If input contains '@', treat it as email, otherwise treat as username
          if (usernameOrEmail.includes('@')) {
            result = await authClient.signIn.email({
              email: usernameOrEmail,
              password,
            })
          } else {
            result = await authClient.signIn.username({
              username: usernameOrEmail,
              password,
            })
          }
        }

        const { error } = result

        if (error) {
          const msg = error.message || 'Failed to sign in. Please check your credentials.'
          setErrorMsg(msg)
          toast.error(msg)
        } else {
          toast.success('Logged in successfully')
          navigate({ to: '/' })
        }
      } catch (_err) {
        const msg = 'An unexpected error occurred. Please try again.'
        setErrorMsg(msg)
        toast.error(msg)
      }
    })
  }

  return (
    <div className={cn('flex flex-col gap-6', className)} {...props}>
      <form onSubmit={handleSubmit}>
        <FieldGroup>
          <div className="flex flex-col items-center gap-2 text-center">
            <h1 className="text-xl font-bold">Welcome Back</h1>
            <p className="text-xs text-muted-foreground">
              {mode === 'password'
                ? 'Enter the owner password to access your dashboard.'
                : 'Sign in with your email or username.'}
            </p>
          </div>

          {mode === 'full' && (
            <FieldWrapper label="Email or Username" htmlFor="usernameOrEmail">
              <Input
                id="usernameOrEmail"
                type="text"
                placeholder="name@example.com or username"
                required
                value={usernameOrEmail}
                onChange={(e) => setUsernameOrEmail(e.target.value)}
                disabled={isLoggingIn}
                autoFocus
              />
            </FieldWrapper>
          )}

          <FieldWrapper label="Password" htmlFor="password">
            <InputGroup>
              <InputGroupInput
                id="password"
                type={showPassword ? 'text' : 'password'}
                placeholder="••••••••"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={isLoggingIn}
                autoFocus={mode === 'password'}
              />
              <InputGroupAddon align="inline-end">
                <InputGroupButton
                  type="button"
                  aria-label={showPassword ? 'Hide Password' : 'Show Password'}
                  title={showPassword ? 'Hide Password' : 'Show Password'}
                  size="icon-xs"
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  {showPassword ? <RiEyeCloseLine /> : <RiEyeLine />}
                </InputGroupButton>
              </InputGroupAddon>
            </InputGroup>
          </FieldWrapper>

          {errorMsg && (
            <div className="rounded-md bg-destructive/15 p-3 text-xs text-destructive font-medium border border-destructive/20 animate-in fade-in slide-in-from-top-1 duration-200">
              {errorMsg}
            </div>
          )}

          <Field>
            <Button type="submit" className="w-full cursor-pointer" disabled={isLoggingIn}>
              {isLoggingIn ? 'Signing in...' : 'Sign in'}
            </Button>
          </Field>
        </FieldGroup>
      </form>
    </div>
  )
}
