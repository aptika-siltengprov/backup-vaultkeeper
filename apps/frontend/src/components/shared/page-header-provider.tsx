import {
  PageHeaderDispatchContext,
  PageHeaderStateContext,
  type PageHeaderConfig,
} from '@/hooks/use-page-header'
import * as React from 'react'

export function PageHeaderProvider({ children }: { children: React.ReactNode }) {
  const [header, setHeader] = React.useState<PageHeaderConfig | null>(null)

  return (
    <PageHeaderDispatchContext.Provider value={setHeader}>
      <PageHeaderStateContext.Provider value={header}>{children}</PageHeaderStateContext.Provider>
    </PageHeaderDispatchContext.Provider>
  )
}
