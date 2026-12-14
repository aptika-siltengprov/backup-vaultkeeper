import { useMemo, useState } from 'react'
import {
  applyDueDateFilter,
  filterTasksByNonDateFilters,
  type DueDateFilterMode,
} from '../lib/all-tasks-filters'
import { getMonthStripDays, type YearMonth } from '../lib/month-strip'
import type { TaskWithProjectRecord } from '../types/task'

function getCurrentYearMonth(): YearMonth {
  const now = new Date()
  return { year: now.getFullYear(), monthIndex: now.getMonth() }
}

export function useAllTasksFilters(tasks: TaskWithProjectRecord[], todayStr: string) {
  const [displayMonth, setDisplayMonth] = useState<YearMonth>(getCurrentYearMonth)
  const [search, setSearch] = useState('')
  const [projectIds, setProjectIds] = useState<string[]>([])
  const [statuses, setStatuses] = useState<string[]>([])
  const [types, setTypes] = useState<string[]>([])
  const [priorities, setPriorities] = useState<string[]>([])
  const [labelIds, setLabelIds] = useState<string[]>([])
  const [dueDateMode, setDueDateMode] = useState<DueDateFilterMode>('all')
  const [selectedDate, setSelectedDate] = useState<string | null>(null)

  const nonDateFilteredTasks = useMemo(
    () =>
      filterTasksByNonDateFilters(tasks, {
        search,
        projectIds,
        statuses,
        types,
        priorities,
        labelIds,
      }),
    [tasks, search, projectIds, statuses, types, priorities, labelIds],
  )

  const monthDays = useMemo(
    () => getMonthStripDays(displayMonth, todayStr, nonDateFilteredTasks),
    [displayMonth, todayStr, nonDateFilteredTasks],
  )

  const tableTasks = useMemo(
    () => applyDueDateFilter(nonDateFilteredTasks, dueDateMode, selectedDate),
    [nonDateFilteredTasks, dueDateMode, selectedDate],
  )

  const hasActiveFilters =
    Boolean(search.trim()) ||
    projectIds.length > 0 ||
    statuses.length > 0 ||
    types.length > 0 ||
    priorities.length > 0 ||
    labelIds.length > 0 ||
    dueDateMode !== 'all' ||
    selectedDate !== null

  const clearDateSelection = () => {
    setSelectedDate(null)
    setDueDateMode('all')
  }

  const clearFilters = () => {
    setSearch('')
    setProjectIds([])
    setStatuses([])
    setTypes([])
    setPriorities([])
    setLabelIds([])
    clearDateSelection()
  }

  const selectDate = (date: string) => {
    if (selectedDate === date) {
      clearDateSelection()
      return
    }
    setSelectedDate(date)
    setDueDateMode('selected_day')
  }

  const changeDueDateMode = (value: string) => {
    const nextMode = (value || 'all') as DueDateFilterMode
    if (nextMode === 'no_due_date') {
      setSelectedDate(null)
      setDueDateMode('no_due_date')
      return
    }
    if (nextMode === 'selected_day') {
      setDueDateMode('selected_day')
      if (!selectedDate) {
        setSelectedDate(todayStr)
        setDisplayMonth(getCurrentYearMonth())
      }
      return
    }
    clearDateSelection()
  }

  const prevMonth = () =>
    setDisplayMonth((prev) =>
      prev.monthIndex === 0
        ? { year: prev.year - 1, monthIndex: 11 }
        : { year: prev.year, monthIndex: prev.monthIndex - 1 },
    )

  const nextMonth = () =>
    setDisplayMonth((prev) =>
      prev.monthIndex === 11
        ? { year: prev.year + 1, monthIndex: 0 }
        : { year: prev.year, monthIndex: prev.monthIndex + 1 },
    )

  const goToTodayMonth = () => setDisplayMonth(getCurrentYearMonth())

  return {
    displayMonth,
    monthDays,
    tableTasks,
    search,
    setSearch,
    projectIds,
    setProjectIds,
    statuses,
    setStatuses,
    types,
    setTypes,
    priorities,
    setPriorities,
    labelIds,
    setLabelIds,
    dueDateMode,
    selectedDate,
    hasActiveFilters,
    clearFilters,
    clearDateSelection,
    selectDate,
    changeDueDateMode,
    prevMonth,
    nextMonth,
    goToTodayMonth,
  }
}
