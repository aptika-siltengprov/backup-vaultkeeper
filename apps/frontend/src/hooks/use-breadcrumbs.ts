import { useMatches } from '@tanstack/react-router'

export interface Crumb {
  label: string | Promise<string>
  to: string
}

export function useBreadcrumbs(): Crumb[] {
  const matches = useMatches()

  const routeCrumbs = matches
    .filter((match) => match.staticData?.breadcrumb !== undefined)
    .map((match) => {
      const breadcrumb = match.staticData.breadcrumb

      const label: string | Promise<string> =
        typeof breadcrumb === 'function'
          ? breadcrumb(match.loaderData ?? {})
          : (breadcrumb as string)

      return {
        label,
        to: match.pathname,
      }
    })
    .filter((crumb) => {
      const { label } = crumb
      if (typeof label === 'string') return label.length > 0
      return true // keep promise-based crumbs
    })

  return [{ label: 'At Work', to: '/' }, ...routeCrumbs]
}
