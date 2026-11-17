import type { ProjectHubSortOption, ProjectHubSummaryItem } from '../types/project-hub'

export interface ProjectHubFilterState {
  search: string
  tag: string
  sort: ProjectHubSortOption
}

const HEALTH_RANK: Record<ProjectHubSummaryItem['uptime']['health'], number> = {
  down: 0,
  degraded: 1,
  up: 2,
  unknown: 3,
}

export function extractAvailableTags(projects: ProjectHubSummaryItem[]): string[] {
  const set = new Set<string>()
  for (const project of projects) {
    for (const tag of project.tags) {
      set.add(tag)
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b))
}

export function getPinnedProjectsOrdered(
  projects: ProjectHubSummaryItem[],
): ProjectHubSummaryItem[] {
  return projects
    .filter((p) => p.pinned)
    .sort((a, b) => {
      const aTime = a.pinnedAt ?? ''
      const bTime = b.pinnedAt ?? ''
      if (aTime !== bTime) return aTime.localeCompare(bTime)
      return a.name.localeCompare(b.name)
    })
}

export function filterAndSortProjects(
  projects: ProjectHubSummaryItem[],
  state: ProjectHubFilterState,
): ProjectHubSummaryItem[] {
  const query = state.search.trim().toLowerCase()
  const selectedTag = state.tag.trim()

  const filtered = projects.filter((project) => {
    if (selectedTag && selectedTag !== 'all' && !project.tags.includes(selectedTag)) {
      return false
    }
    if (!query) return true
    return (
      project.name.toLowerCase().includes(query) ||
      project.key.toLowerCase().includes(query) ||
      project.tags.some((t) => t.toLowerCase().includes(query))
    )
  })

  return [...filtered].sort((a, b) => {
    switch (state.sort) {
      case 'name':
        return a.name.localeCompare(b.name)
      case 'updated':
        return b.updatedAt.localeCompare(a.updatedAt)
      case 'health': {
        const rankDiff = HEALTH_RANK[a.uptime.health] - HEALTH_RANK[b.uptime.health]
        return rankDiff !== 0 ? rankDiff : a.name.localeCompare(b.name)
      }
      case 'default':
      default: {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
        return a.name.localeCompare(b.name)
      }
    }
  })
}
