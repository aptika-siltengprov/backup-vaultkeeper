import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'

export function AppLogo() {
  return (
    <a href="#" className="flex gap-2.5">
      <Avatar className="size-8 rounded-lg after:rounded-lg">
        <AvatarImage src="/favicon.svg" alt="MeeAtWork" className="rounded-lg" />
        <AvatarFallback className="bg-sidebar-primary text-sidebar-primary-foreground text-xs font-semibold rounded-lg">
          MW
        </AvatarFallback>
      </Avatar>
      <div className="grid flex-1 text-left text-sm leading-tight">
        <span className="truncate font-medium mt-0.5">MeeAtWork</span>
        <span className="truncate text-xs text-muted-foreground -mt-0.5">Personal Multitool</span>
      </div>
    </a>
  )
}
