import type { Button } from '@/components/ui/button'
import { useMatches } from '@tanstack/react-router'
import * as React from 'react'

export interface PageHeaderAction {
  label: string
  icon?: React.ReactNode
  to?: string
  onClick?: () => void
  variant?: React.ComponentProps<typeof Button>['variant']
  disabled?: boolean
  ariaLabel?: string
}

export interface PageHeaderMenuAction {
  label: string
  icon?: React.ReactNode
  onClick: () => void
  variant?: 'default' | 'destructive'
  disabled?: boolean
}

export interface PageHeaderConfig {
  title: string
  description?: string
  action?: PageHeaderAction
  menuActions?: PageHeaderMenuAction[]
}

export type PageHeaderSetter = React.Dispatch<React.SetStateAction<PageHeaderConfig | null>>

export const PageHeaderStateContext = React.createContext<PageHeaderConfig | null>(null)
export const PageHeaderDispatchContext = React.createContext<PageHeaderSetter | null>(null)

export function usePageHeaderValue(): PageHeaderConfig | null {
  const contextHeader = React.useContext(PageHeaderStateContext)
  const matches = useMatches()

  if (contextHeader) return contextHeader

  for (let i = matches.length - 1; i >= 0; i--) {
    const staticData = matches[i]?.staticData
    if (staticData?.title) {
      return {
        title: staticData.title,
        description: staticData.description,
      }
    }
  }

  return null
}

/**
 * Configures the navbar title, one-line description, and optional main action
 * from the active page component. Cleans up on unmount.
 */
export function usePageHeader(config: PageHeaderConfig) {
  const setHeader = React.useContext(PageHeaderDispatchContext)

  const onClickRef = React.useRef(config.action?.onClick)
  const iconRef = React.useRef(config.action?.icon)
  const menuActionsRef = React.useRef(config.menuActions)

  React.useLayoutEffect(() => {
    onClickRef.current = config.action?.onClick
    iconRef.current = config.action?.icon
    menuActionsRef.current = config.menuActions
  })

  const title = config.title
  const description = config.description
  const hasAction = Boolean(config.action)
  const actionLabel = config.action?.label
  const actionTo = config.action?.to
  const actionVariant = config.action?.variant
  const actionDisabled = config.action?.disabled
  const actionAriaLabel = config.action?.ariaLabel
  const hasOnClick = Boolean(config.action?.onClick)
  const menuActionsKey =
    config.menuActions
      ?.map((item) => `${item.label}:${item.disabled ? 1 : 0}:${item.variant ?? ''}`)
      .join('|') ?? ''

  React.useLayoutEffect(() => {
    if (!setHeader) return
    setHeader({
      title,
      description,
      action: hasAction
        ? {
            label: actionLabel ?? '',
            icon: iconRef.current,
            to: actionTo,
            onClick: hasOnClick ? () => onClickRef.current?.() : undefined,
            variant: actionVariant,
            disabled: actionDisabled,
            ariaLabel: actionAriaLabel,
          }
        : undefined,
      menuActions: menuActionsRef.current?.map((item, index) => ({
        ...item,
        onClick: () => menuActionsRef.current?.[index]?.onClick(),
      })),
    })
  }, [
    setHeader,
    title,
    description,
    hasAction,
    actionLabel,
    actionTo,
    actionVariant,
    actionDisabled,
    actionAriaLabel,
    hasOnClick,
    menuActionsKey,
  ])

  React.useLayoutEffect(() => {
    if (!setHeader) return
    return () => {
      setHeader(null)
    }
  }, [setHeader])
}
