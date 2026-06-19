import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { RiLoaderLine, RiMoreFill } from '@remixicon/react'
import { Link, type LinkProps } from '@tanstack/react-router'
import * as React from 'react'

export interface ActionMenuItem {
  label: string
  icon?: React.ComponentType<{ className?: string }>
  onClick?: () => void
  to?: LinkProps['to']
  params?: LinkProps['params']
  variant?: 'default' | 'destructive'
  disabled?: boolean
  loading?: boolean
}

interface ActionMenuProps {
  label?: string
  items: ActionMenuItem[]
}

export function ActionMenu({ label = 'Actions', items }: ActionMenuProps) {
  const activeItems = items.filter(Boolean)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm">
          <RiMoreFill />
          <span className="sr-only">Open menu</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        {label && (
          <>
            <DropdownMenuLabel>{label}</DropdownMenuLabel>
            {activeItems.length > 0 && <DropdownMenuSeparator />}
          </>
        )}
        {activeItems.map((item, idx) => {
          const Icon = item.loading ? RiLoaderLine : item.icon
          const iconClassName = item.loading ? 'animate-spin' : undefined
          const content = (
            <>
              {Icon && <Icon className={iconClassName} />}
              {item.label}
            </>
          )
          const isDisabled = item.disabled || item.loading

          return (
            <React.Fragment key={idx}>
              {item.to ? (
                <DropdownMenuItem asChild variant={item.variant} disabled={isDisabled}>
                  <Link to={item.to} params={item.params}>
                    {content}
                  </Link>
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem
                  onClick={item.onClick}
                  variant={item.variant}
                  disabled={isDisabled}
                >
                  {content}
                </DropdownMenuItem>
              )}
              {idx < activeItems.length - 1 && <DropdownMenuSeparator />}
            </React.Fragment>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
