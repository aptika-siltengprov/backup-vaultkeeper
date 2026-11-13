export interface SeedProdOptions {
  clean?: boolean
  seedUsers?: boolean
}

export function subHours(d: Date, hours: number): Date {
  return new Date(d.getTime() - hours * 3600_000)
}

export function subMinutes(d: Date, minutes: number): Date {
  return new Date(d.getTime() - minutes * 60_000)
}

export function addDaysUtc(dateStr: string, days: number): string {
  const [year, month, day] = dateStr.split('-').map(Number)
  const d = new Date(Date.UTC(year, month - 1, day + days))
  return d.toISOString().slice(0, 10)
}

export function floorToHourIso(isoString: string): string {
  const d = new Date(isoString)
  d.setUTCMinutes(0, 0, 0)
  return d.toISOString()
}
