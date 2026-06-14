import { useMatches } from '@tanstack/react-router'

export interface Crumb {
  label: string
  to: string
}

export function useBreadcrumbs(): Crumb[] {
  const matches = useMatches()

  return matches
    .filter((match) => match.staticData?.breadcrumb !== undefined)
    .map((match) => {
      const breadcrumb = match.staticData.breadcrumb

      const label =
        typeof breadcrumb === 'function' ? breadcrumb(match.loaderData ?? {}) : breadcrumb

      return {
        label: label ?? '',
        to: match.pathname,
      }
    })
    .filter((crumb) => crumb.label.length > 0)
}
