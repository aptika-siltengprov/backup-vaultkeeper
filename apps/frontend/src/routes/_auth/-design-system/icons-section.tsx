import { Card, CardContent } from '@/components/ui/card'
import { ComponentShowcase, SectionCard } from './section-card'
import {
  RiAddLine,
  RiAlertLine,
  RiApps2AddLine,
  RiArchiveLine,
  RiArrowDownLine,
  RiArrowDownSLine,
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiArrowUpDoubleLine,
  RiArrowUpSLine,
  RiCalendarLine,
  RiCheckboxCircleLine,
  RiCloseCircleLine,
  RiCloseLine,
  RiCloudLine,
  RiDashboard2Line,
  RiDatabase2Line,
  RiDeleteBinLine,
  RiDownloadLine,
  RiEditLine,
  RiEqualLine,
  RiErrorWarningLine,
  RiExternalLinkLine,
  RiEyeLine,
  RiEyeOffLine,
  RiFileCopyLine,
  RiFireLine,
  RiFocus3Line,
  RiFolderLine,
  RiHardDriveLine,
  RiInbox2Line,
  RiInformationLine,
  RiKey2Line,
  RiLoader2Line,
  RiLoaderLine,
  RiMenuLine,
  RiMoreFill,
  RiPaletteLine,
  RiPlayLine,
  RiRefreshLine,
  RiSearchLine,
  RiServerLine,
  RiSettings3Line,
  RiShieldCheckLine,
  RiShieldKeyholeLine,
  RiSubtractLine,
  RiTerminalBoxLine,
  RiTimeLine,
  RiUploadLine,
  RiUserLine,
} from '@remixicon/react'

const ICON_GROUPS = [
  {
    group: 'Navigation & Sidebar',
    icons: [
      { name: 'RiDashboard2Line', Icon: RiDashboard2Line },
      { name: 'RiApps2AddLine', Icon: RiApps2AddLine },
      { name: 'RiKey2Line', Icon: RiKey2Line },
      { name: 'RiServerLine', Icon: RiServerLine },
      { name: 'RiUserLine', Icon: RiUserLine },
      { name: 'RiFocus3Line', Icon: RiFocus3Line },
      { name: 'RiArchiveLine', Icon: RiArchiveLine },
      { name: 'RiPaletteLine', Icon: RiPaletteLine },
      { name: 'RiArrowRightSLine', Icon: RiArrowRightSLine },
      { name: 'RiArrowDownSLine', Icon: RiArrowDownSLine },
      { name: 'RiArrowUpSLine', Icon: RiArrowUpSLine },
      { name: 'RiArrowLeftSLine', Icon: RiArrowLeftSLine },
      { name: 'RiMenuLine', Icon: RiMenuLine },
    ],
  },
  {
    group: 'Actions & Controls',
    icons: [
      { name: 'RiAddLine', Icon: RiAddLine },
      { name: 'RiEditLine', Icon: RiEditLine },
      { name: 'RiDeleteBinLine', Icon: RiDeleteBinLine },
      { name: 'RiRefreshLine', Icon: RiRefreshLine },
      { name: 'RiPlayLine', Icon: RiPlayLine },
      { name: 'RiMoreFill', Icon: RiMoreFill },
      { name: 'RiSearchLine', Icon: RiSearchLine },
      { name: 'RiCloseLine', Icon: RiCloseLine },
      { name: 'RiFileCopyLine', Icon: RiFileCopyLine },
      { name: 'RiEyeLine', Icon: RiEyeLine },
      { name: 'RiEyeOffLine', Icon: RiEyeOffLine },
      { name: 'RiDownloadLine', Icon: RiDownloadLine },
      { name: 'RiUploadLine', Icon: RiUploadLine },
      { name: 'RiExternalLinkLine', Icon: RiExternalLinkLine },
      { name: 'RiSettings3Line', Icon: RiSettings3Line },
    ],
  },
  {
    group: 'Status & Priority Indicators',
    icons: [
      { name: 'RiCheckboxCircleLine', Icon: RiCheckboxCircleLine },
      { name: 'RiInformationLine', Icon: RiInformationLine },
      { name: 'RiErrorWarningLine', Icon: RiErrorWarningLine },
      { name: 'RiCloseCircleLine', Icon: RiCloseCircleLine },
      { name: 'RiAlertLine', Icon: RiAlertLine },
      { name: 'RiShieldCheckLine', Icon: RiShieldCheckLine },
      { name: 'RiFireLine', Icon: RiFireLine },
      { name: 'RiArrowUpDoubleLine (Urgent)', Icon: RiArrowUpDoubleLine },
      { name: 'RiEqualLine (Medium)', Icon: RiEqualLine },
      { name: 'RiArrowDownLine (Low)', Icon: RiArrowDownLine },
      { name: 'RiSubtractLine (None)', Icon: RiSubtractLine },
      { name: 'RiLoaderLine', Icon: RiLoaderLine },
      { name: 'RiLoader2Line', Icon: RiLoader2Line },
    ],
  },
  {
    group: 'Entities & Infrastructure',
    icons: [
      { name: 'RiDatabase2Line', Icon: RiDatabase2Line },
      { name: 'RiFolderLine', Icon: RiFolderLine },
      { name: 'RiHardDriveLine', Icon: RiHardDriveLine },
      { name: 'RiCloudLine', Icon: RiCloudLine },
      { name: 'RiTerminalBoxLine', Icon: RiTerminalBoxLine },
      { name: 'RiShieldKeyholeLine', Icon: RiShieldKeyholeLine },
      { name: 'RiCalendarLine', Icon: RiCalendarLine },
      { name: 'RiTimeLine', Icon: RiTimeLine },
      { name: 'RiInbox2Line', Icon: RiInbox2Line },
    ],
  },
]

export function IconsSection() {
  return (
    <SectionCard
      id="section-icons"
      title="Icons"
      description="RemixIcon (@remixicon/react) is the exclusive icon library for MeeAtWork"
      badge="@remixicon/react"
    >
      <div className="space-y-8">
        <ComponentShowcase
          title="Icon Sizing Scale"
          description="Standard size utility classes for icons"
          tags={['size-3', 'size-3.5', 'size-4', 'size-5', 'size-6', 'size-8']}
        >
          <Card>
            <CardContent className="flex flex-wrap items-end gap-6">
              <div className="flex flex-col items-center gap-1">
                <RiPaletteLine className="size-3 text-muted-foreground" />
                <span className="font-mono text-[10px] text-muted-foreground">size-3 (12px)</span>
              </div>
              <div className="flex flex-col items-center gap-1">
                <RiPaletteLine className="size-3.5 text-muted-foreground" />
                <span className="font-mono text-[10px] text-muted-foreground">size-3.5 (14px)</span>
              </div>
              <div className="flex flex-col items-center gap-1">
                <RiPaletteLine className="size-4 text-foreground" />
                <span className="font-mono text-[10px] font-semibold text-foreground">
                  size-4 (16px, Default)
                </span>
              </div>
              <div className="flex flex-col items-center gap-1">
                <RiPaletteLine className="size-5 text-foreground" />
                <span className="font-mono text-[10px] text-muted-foreground">size-5 (20px)</span>
              </div>
              <div className="flex flex-col items-center gap-1">
                <RiPaletteLine className="size-6 text-foreground" />
                <span className="font-mono text-[10px] text-muted-foreground">size-6 (24px)</span>
              </div>
              <div className="flex flex-col items-center gap-1">
                <RiPaletteLine className="size-8 text-foreground" />
                <span className="font-mono text-[10px] text-muted-foreground">size-8 (32px)</span>
              </div>
            </CardContent>
          </Card>
        </ComponentShowcase>

        {ICON_GROUPS.map((grp) => (
          <ComponentShowcase
            key={grp.group}
            title={grp.group}
            description={`${grp.icons.length} curated icons`}
            tags={['RemixIcon']}
          >
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {grp.icons.map(({ name, Icon }) => (
                <div
                  key={name}
                  className="flex items-center gap-2 rounded-lg border bg-card p-2 text-xs hover:border-primary/50 transition-colors"
                >
                  <Icon className="size-4 shrink-0 text-foreground" />
                  <span
                    className="truncate font-mono text-[11px] text-muted-foreground"
                    title={name}
                  >
                    {name}
                  </span>
                </div>
              ))}
            </div>
          </ComponentShowcase>
        ))}
      </div>
    </SectionCard>
  )
}
