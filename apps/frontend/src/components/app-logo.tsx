import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'

export function AppLogo() {
  return (
    <a href="#" className="flex gap-2.5">
      <Avatar className="size-8 rounded-none">
        <AvatarImage src="/favicon.svg" alt="Vaultkeeper" className="rounded-none" />
        <AvatarFallback className="bg-sidebar-primary text-sidebar-primary-foreground text-xs font-semibold">
          VK
        </AvatarFallback>
      </Avatar>
      <div className="grid flex-1 text-left text-sm leading-tight">
        <span className="truncate font-medium mt-0.5">Vaultkeeper</span>
        <span className="truncate text-xs text-muted-foreground -mt-0.5">Backup Manager</span>
      </div>
    </a>
  )
}
