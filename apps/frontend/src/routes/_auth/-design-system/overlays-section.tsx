import { ActionMenu } from '@/components/shared/action-menu'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { ComponentShowcase, SectionCard } from './section-card'
import {
  RiArchiveLine,
  RiArrowRightSLine,
  RiCloudLine,
  RiDeleteBinLine,
  RiEditLine,
  RiKey2Line,
  RiMore2Fill,
  RiPlayLine,
  RiQuestionLine,
  RiSettings3Line,
} from '@remixicon/react'
import * as React from 'react'

export function OverlaysSection() {
  // ConfirmDialog states
  const [confirmOpen, setConfirmOpen] = React.useState(false)
  const [confirmLoading, setConfirmLoading] = React.useState(false)
  const [confirmMessage, setConfirmMessage] = React.useState<string | null>(null)

  // Sheet direction state
  const [sheetSide, setSheetSide] = React.useState<'right' | 'left' | 'top' | 'bottom'>('right')
  const [sheetOpen, setSheetOpen] = React.useState(false)

  // Dropdown states
  const [checkboxStatus, setCheckboxStatus] = React.useState(true)
  const [radioDriver, setRadioDriver] = React.useState('s3')

  const handleConfirmAction = () => {
    setConfirmLoading(true)
    setTimeout(() => {
      setConfirmLoading(false)
      setConfirmOpen(false)
      setConfirmMessage('Target deleted successfully (simulation)!')
      setTimeout(() => setConfirmMessage(null), 3000)
    }, 1200)
  }

  return (
    <SectionCard
      id="section-overlays"
      title="Dialogs, Drawers & Overlays"
      description="Modals, slide-out sheets, popovers, dropdown menus, and tooltips"
      badge="Overlays"
    >
      <div className="space-y-8">
        <ComponentShowcase
          title="Modals: Standard Dialog & Destructive ConfirmDialog"
          description="Accessible Radix dialogs with backdrop blur and keyboard escape"
          tags={['Dialog', 'ConfirmDialog', 'AlertDialog']}
        >
          <div className="flex flex-wrap items-center gap-3">
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="outline">
                  <RiSettings3Line />
                  Open Standard Dialog
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle>Configure Storage Target</DialogTitle>
                  <DialogDescription>
                    Update the credentials and connection timeout for this target.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-3 py-2">
                  <div className="space-y-1">
                    <Label htmlFor="dlg-bucket">Bucket Name</Label>
                    <Input id="dlg-bucket" defaultValue="meeatwork-cold-storage" />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="dlg-region">AWS Region</Label>
                    <Input id="dlg-region" defaultValue="us-east-1" />
                  </div>
                </div>
                <DialogFooter className="gap-2 sm:gap-0">
                  <DialogClose asChild>
                    <Button variant="outline">Cancel</Button>
                  </DialogClose>
                  <Button type="button">Save Changes</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            <Button variant="destructive" onClick={() => setConfirmOpen(true)}>
              <RiDeleteBinLine />
              Open ConfirmDialog (Destructive)
            </Button>

            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="secondary">Open AlertDialog Primitive</Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This action will purge all unverified backup snapshots older than 30 days.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction>Continue</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>

          {confirmMessage ? (
            <p className="mt-2 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              {confirmMessage}
            </p>
          ) : null}

          <ConfirmDialog
            open={confirmOpen}
            onOpenChange={setConfirmOpen}
            title="Delete Storage Target"
            description="Are you sure you want to delete 'Production S3 Target'? Any apps using this target will need reconfiguration."
            confirmText="Delete Target"
            cancelText="Keep Target"
            onConfirm={handleConfirmAction}
            loading={confirmLoading}
          />
        </ComponentShowcase>

        <ComponentShowcase
          title="Drawers: Sheet Primitive (All 4 Sides)"
          description="Slide-out drawer panels from right, left, top, or bottom"
          tags={['Sheet', 'Drawer', '4-Direction']}
        >
          <div className="flex flex-wrap items-center gap-3">
            {(['right', 'left', 'top', 'bottom'] as const).map((side) => (
              <Button
                key={side}
                variant="outline"
                size="sm"
                onClick={() => {
                  setSheetSide(side)
                  setSheetOpen(true)
                }}
              >
                Drawer ({side})
              </Button>
            ))}
          </div>

          <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
            <SheetContent side={sheetSide} className="p-6">
              <SheetHeader>
                <SheetTitle>Slide-out Drawer ({sheetSide})</SheetTitle>
                <SheetDescription>
                  This panel slides out from the {sheetSide} of the viewport.
                </SheetDescription>
              </SheetHeader>
              <div className="py-4 space-y-3 text-xs text-muted-foreground">
                <p>
                  Used extensively for quick task details, side inspector tools, and filter panels.
                </p>
                <div className="rounded-lg border p-3 space-y-1 bg-muted/30">
                  <span className="font-semibold text-foreground">Drawer Properties:</span>
                  <p>Side: {sheetSide}</p>
                  <p>Esc to close: Enabled</p>
                  <p>Backdrop blur: Enabled</p>
                </div>
              </div>
              <SheetFooter className="border-t pt-4">
                <SheetClose asChild>
                  <Button variant="outline" size="sm">
                    Close Drawer
                  </Button>
                </SheetClose>
              </SheetFooter>
            </SheetContent>
          </Sheet>
        </ComponentShowcase>

        <ComponentShowcase
          title="DropdownMenu & Shared ActionMenu"
          description="Contextual action menus, submenus, shortcuts, and table action bars"
          tags={['DropdownMenu', 'ActionMenu', 'Submenus']}
        >
          <div className="flex flex-wrap items-center gap-6">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline">
                  <RiMore2Fill />
                  Full Feature Dropdown Menu
                  <RiArrowRightSLine className="size-3.5 rotate-90" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-56" align="start">
                <DropdownMenuLabel>Project Actions</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem>
                    <RiEditLine className="size-4" />
                    <span>Edit Properties</span>
                    <DropdownMenuShortcut>⌘E</DropdownMenuShortcut>
                  </DropdownMenuItem>
                  <DropdownMenuItem>
                    <RiPlayLine className="size-4" />
                    <span>Run Verification</span>
                    <DropdownMenuShortcut>⌘R</DropdownMenuShortcut>
                  </DropdownMenuItem>
                  <DropdownMenuItem>
                    <RiKey2Line className="size-4" />
                    <span>Manage App Keys</span>
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>
                    <RiCloudLine className="size-4" />
                    <span>Transfer Storage</span>
                  </DropdownMenuSubTrigger>
                  <DropdownMenuPortal>
                    <DropdownMenuSubContent>
                      <DropdownMenuItem>To AWS S3 Primary</DropdownMenuItem>
                      <DropdownMenuItem>To Cloudflare R2</DropdownMenuItem>
                      <DropdownMenuItem>To SFTP Server</DropdownMenuItem>
                    </DropdownMenuSubContent>
                  </DropdownMenuPortal>
                </DropdownMenuSub>
                <DropdownMenuSeparator />
                <DropdownMenuCheckboxItem
                  checked={checkboxStatus}
                  onCheckedChange={setCheckboxStatus}
                >
                  Enable Cron Scheduler
                </DropdownMenuCheckboxItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>Storage Driver</DropdownMenuLabel>
                <DropdownMenuRadioGroup value={radioDriver} onValueChange={setRadioDriver}>
                  <DropdownMenuRadioItem value="s3">AWS S3 Driver</DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="sftp">SFTP Driver</DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive">
                  <RiDeleteBinLine className="size-4" />
                  <span>Delete Project</span>
                  <DropdownMenuShortcut>⌫</DropdownMenuShortcut>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <div className="flex items-center gap-3 rounded-lg border bg-card p-2">
              <span className="text-xs text-muted-foreground font-mono">Shared ActionMenu:</span>
              <ActionMenu
                label="Row Actions"
                items={[
                  {
                    label: 'Trigger Backup',
                    icon: RiPlayLine,
                    onClick: () => {},
                  },
                  {
                    label: 'Edit Settings',
                    icon: RiEditLine,
                    onClick: () => {},
                  },
                  {
                    label: 'Archive App',
                    icon: RiArchiveLine,
                    onClick: () => {},
                  },
                  {
                    label: 'Delete',
                    icon: RiDeleteBinLine,
                    onClick: () => {},
                    variant: 'destructive',
                  },
                ]}
              />
            </div>
          </div>
        </ComponentShowcase>

        <ComponentShowcase
          title="Popovers"
          description="Floating panels anchored to triggers for quick settings or forms"
          tags={['Popover', 'Anchor']}
        >
          <div className="flex flex-wrap items-center gap-4">
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline">
                  <RiCloudLine />
                  Filter Targets Popover
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-80 p-4 space-y-3">
                <div className="space-y-1">
                  <h4 className="font-heading text-xs font-semibold">Target Filters</h4>
                  <p className="text-[11px] text-muted-foreground">
                    Filter visible storage targets by driver or region.
                  </p>
                </div>
                <div className="space-y-2 border-t pt-2">
                  <div className="flex items-center justify-between text-xs">
                    <span>Show S3 Buckets</span>
                    <input type="checkbox" defaultChecked className="size-3.5" />
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span>Show SFTP Hosts</span>
                    <input type="checkbox" defaultChecked className="size-3.5" />
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span>Show Local Storage</span>
                    <input type="checkbox" className="size-3.5" />
                  </div>
                </div>
                <div className="flex justify-end pt-2 border-t">
                  <Button size="xs">Apply Filters</Button>
                </div>
              </PopoverContent>
            </Popover>
          </div>
        </ComponentShowcase>

        <ComponentShowcase
          title="Tooltips"
          description="Contextual hints on hover or focus across 4 cardinal directions"
          tags={['Tooltip', 'Accessibility']}
        >
          <TooltipProvider>
            <div className="flex flex-wrap items-center gap-4">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="outline" size="sm">
                    Tooltip (Top)
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top">
                  <p>Tooltip positioned on top</p>
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="outline" size="sm">
                    Tooltip (Right)
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="right">
                  <p>Tooltip positioned on right</p>
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="outline" size="sm">
                    Tooltip (Bottom)
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">
                  <p>Tooltip positioned on bottom</p>
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="outline" size="sm">
                    Tooltip (Left)
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="left">
                  <p>Tooltip positioned on left</p>
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" aria-label="Help information">
                    <RiQuestionLine className="size-4 text-muted-foreground" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Click here to read docs</p>
                </TooltipContent>
              </Tooltip>
            </div>
          </TooltipProvider>
        </ComponentShowcase>
      </div>
    </SectionCard>
  )
}
