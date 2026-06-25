import { RiFolderCloudFill } from '@remixicon/react'

export function AppLogo() {
  return (
    <a href="#" className="flex gap-2.5">
      <div className="flex aspect-square size-8 items-center justify-center bg-sidebar-primary text-sidebar-primary-foreground">
        <RiFolderCloudFill className="size-5" />
      </div>
      <div className="grid flex-1 text-left text-sm leading-tight">
        <span className="truncate font-medium mt-0.5">Vaultkeeper</span>
        <span className="truncate text-xs text-muted-foreground -mt-0.5">Backup Manager</span>
      </div>
    </a>
  )
}
