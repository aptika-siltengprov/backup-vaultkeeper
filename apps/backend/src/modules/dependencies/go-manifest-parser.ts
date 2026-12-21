export interface ParsedGoModule {
  name: string
  version: string
  isIndirect: boolean
}

export interface MergedGoDependency {
  name: string
  currentVersion: string
  isDirect: boolean
  isDev: false
}

function stripGoVersionPrefix(raw: string): string {
  return raw.trim().replace(/^v/, '')
}

function parseGoRequireEntry(line: string): ParsedGoModule | null {
  const commentIdx = line.indexOf('//')
  const comment = commentIdx !== -1 ? line.slice(commentIdx + 2) : ''
  const code = (commentIdx !== -1 ? line.slice(0, commentIdx) : line).trim()
  if (!code) return null

  const match = /^("([^"]+)"|(\S+))\s+(\S+)/.exec(code)
  if (!match) return null

  const name = match[2] ?? match[3]
  const rawVersion = match[4]
  if (!name || !rawVersion) return null

  return {
    name,
    version: stripGoVersionPrefix(rawVersion),
    isIndirect: /\bindirect\b/i.test(comment),
  }
}

export function parseGoMod(content: string): ParsedGoModule[] {
  const lines = content.split(/\r?\n/)
  const results: ParsedGoModule[] = []
  let inRequireBlock = false

  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('//')) continue

    if (inRequireBlock) {
      if (trimmed === ')') {
        inRequireBlock = false
        continue
      }
      const entry = parseGoRequireEntry(trimmed)
      if (entry) results.push(entry)
      continue
    }

    if (/^require\s*\(\s*(\/\/.*)?$/.test(trimmed)) {
      inRequireBlock = true
      continue
    }

    if (/^require\s+/.test(trimmed)) {
      const rest = trimmed.replace(/^require\s+/, '')
      const entry = parseGoRequireEntry(rest)
      if (entry) results.push(entry)
    }
  }

  return results
}

export function parseGoSum(content: string): Array<{ name: string; version: string }> {
  const lines = content.split(/\r?\n/)
  const seen = new Set<string>()
  const results: Array<{ name: string; version: string }> = []

  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed) continue

    const parts = trimmed.split(/\s+/)
    if (parts.length < 3) continue

    const name = parts[0]
    let rawVersion = parts[1]
    if (rawVersion.endsWith('/go.mod')) {
      rawVersion = rawVersion.slice(0, -'/go.mod'.length)
    }

    const version = stripGoVersionPrefix(rawVersion)
    if (!name || !version) continue

    const key = `${name}@${version}`
    if (seen.has(key)) continue
    seen.add(key)

    results.push({ name, version })
  }

  return results
}

export function mergeGoDependencies(
  modEntries: ParsedGoModule[],
  sumEntries: Array<{ name: string; version: string }> | null,
): MergedGoDependency[] {
  const merged = new Map<string, MergedGoDependency>()

  const upsert = (dep: MergedGoDependency) => {
    const key = `${dep.name}@${dep.currentVersion}`
    const existing = merged.get(key)
    if (!existing) {
      merged.set(key, dep)
      return
    }
    merged.set(key, {
      ...dep,
      isDirect: existing.isDirect || dep.isDirect,
    })
  }

  for (const entry of modEntries) {
    upsert({
      name: entry.name,
      currentVersion: entry.version,
      isDirect: !entry.isIndirect,
      isDev: false,
    })
  }

  if (sumEntries && sumEntries.length > 0) {
    for (const entry of sumEntries) {
      const key = `${entry.name}@${entry.version}`
      if (merged.has(key)) continue
      upsert({
        name: entry.name,
        currentVersion: entry.version,
        isDirect: false,
        isDev: false,
      })
    }
  }

  return Array.from(merged.values())
}
