import * as React from 'react'

export interface BreadcrumbItemType {
  label: string
  href?: string
}

interface BreadcrumbContextType {
  breadcrumbs: BreadcrumbItemType[]
  setBreadcrumbs: React.Dispatch<React.SetStateAction<BreadcrumbItemType[]>>
}

const BreadcrumbContext = React.createContext<BreadcrumbContextType | null>(null)

export function BreadcrumbProvider({ children }: { children: React.ReactNode }) {
  const [breadcrumbs, setBreadcrumbs] = React.useState<BreadcrumbItemType[]>([])

  const value = React.useMemo(() => ({ breadcrumbs, setBreadcrumbs }), [breadcrumbs])

  return <BreadcrumbContext.Provider value={value}>{children}</BreadcrumbContext.Provider>
}

export function useBreadcrumbs(crumbs?: BreadcrumbItemType[]) {
  const context = React.useContext(BreadcrumbContext)
  if (!context) {
    throw new Error('useBreadcrumbs must be used within a BreadcrumbProvider')
  }

  const { setBreadcrumbs } = context

  // Stringify crumbs to make dependency comparison stable for inline arrays
  const crumbsString = React.useMemo(() => JSON.stringify(crumbs), [crumbs])

  React.useEffect(() => {
    if (crumbsString) {
      const parsedCrumbs = JSON.parse(crumbsString) as BreadcrumbItemType[]
      setBreadcrumbs(parsedCrumbs)
      return () => {
        setBreadcrumbs([])
      }
    }
  }, [crumbsString, setBreadcrumbs])

  return context
}
