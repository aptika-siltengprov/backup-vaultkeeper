export interface ParsedGoModule {
  name: string
  version: string
  isIndirect: boolean
}

export interface ParsedGoSumEntry {
  name: string
  version: string
  isGoModOnly: boolean
}

export interface MergedGoDependency {
  name: string
  currentVersion: string
  isDirect: boolean
  isDev: false
}

interface GoReplaceRule {
  oldName: string
  oldVersion: string | null
  newName: string | null
  newVersion: string | null
}

function stripGoVersionPrefix(raw: string): string {
  return raw.trim().replace(/^v/, '')
}

function unquoteGoToken(token: string): string {
  const trimmed = token.trim()
  if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
    return trimmed.slice(1, -1)
  }
  return trimmed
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

function parseGoReplaceEntry(line: string): GoReplaceRule | null {
  const commentIdx = line.indexOf('//')
  const code = (commentIdx !== -1 ? line.slice(0, commentIdx) : line).trim()
  if (!code) return null

  const arrowIdx = code.indexOf('=>')
  if (arrowIdx === -1) return null

  const lhs = code.slice(0, arrowIdx).trim().split(/\s+/).filter(Boolean)
  const rhs = code
    .slice(arrowIdx + 2)
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (lhs.length === 0 || rhs.length === 0) return null

  const oldName = unquoteGoToken(lhs[0])
  const oldVersion = lhs.length >= 2 ? stripGoVersionPrefix(lhs[1]) : null
  const target = unquoteGoToken(rhs[0])

  if (!oldName || !target) return null

  // Local path replacement (e.g. `./foo`, `../bar`, `/abs/path`) or versionless target
  const isLocalReplacement =
    target.startsWith('./') || target.startsWith('../') || target.startsWith('/') || rhs.length < 2
  if (isLocalReplacement) {
    return { oldName, oldVersion, newName: null, newVersion: null }
  }

  return {
    oldName,
    oldVersion,
    newName: target,
    newVersion: stripGoVersionPrefix(rhs[1]),
  }
}

function applyGoReplaceRules(entries: ParsedGoModule[], rules: GoReplaceRule[]): ParsedGoModule[] {
  if (rules.length === 0) return entries

  const exactRules = new Map<string, GoReplaceRule>()
  const wildcardRules = new Map<string, GoReplaceRule>()
  for (const rule of rules) {
    if (rule.oldVersion !== null) {
      exactRules.set(`${rule.oldName}@${rule.oldVersion}`, rule)
    } else {
      wildcardRules.set(rule.oldName, rule)
    }
  }

  const resolved: ParsedGoModule[] = []
  for (const entry of entries) {
    const rule = exactRules.get(`${entry.name}@${entry.version}`) ?? wildcardRules.get(entry.name)
    if (!rule) {
      resolved.push(entry)
      continue
    }
    if (!rule.newName || !rule.newVersion) {
      // Local path replacement — omit from external registry/OSV lookups
      continue
    }
    resolved.push({
      name: rule.newName,
      version: rule.newVersion,
      isIndirect: entry.isIndirect,
    })
  }
  return resolved
}

export function parseGoMod(content: string): ParsedGoModule[] {
  const lines = content.split(/\r?\n/)
  const results: ParsedGoModule[] = []
  const replaceRules: GoReplaceRule[] = []
  let activeBlock: 'require' | 'replace' | null = null

  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('//')) continue

    if (activeBlock) {
      if (trimmed === ')') {
        activeBlock = null
        continue
      }
      if (activeBlock === 'require') {
        const entry = parseGoRequireEntry(trimmed)
        if (entry) results.push(entry)
      } else {
        const rule = parseGoReplaceEntry(trimmed)
        if (rule) replaceRules.push(rule)
      }
      continue
    }

    if (/^require\s*\(\s*(\/\/.*)?$/.test(trimmed)) {
      activeBlock = 'require'
      continue
    }

    if (/^replace\s*\(\s*(\/\/.*)?$/.test(trimmed)) {
      activeBlock = 'replace'
      continue
    }

    const singleLineRequireBlock = /^require\s*\((.*)\)\s*(\/\/.*)?$/.exec(trimmed)
    if (singleLineRequireBlock) {
      const inner = singleLineRequireBlock[1]
      const trailingComment = singleLineRequireBlock[2] ? ` ${singleLineRequireBlock[2]}` : ''
      const entry = parseGoRequireEntry(`${inner}${trailingComment}`)
      if (entry) results.push(entry)
      continue
    }

    const singleLineReplaceBlock = /^replace\s*\((.*)\)\s*(\/\/.*)?$/.exec(trimmed)
    if (singleLineReplaceBlock) {
      const rule = parseGoReplaceEntry(singleLineReplaceBlock[1])
      if (rule) replaceRules.push(rule)
      continue
    }

    if (/^require\s+/.test(trimmed)) {
      const rest = trimmed.replace(/^require\s+/, '')
      const entry = parseGoRequireEntry(rest)
      if (entry) results.push(entry)
      continue
    }

    if (/^replace\s+/.test(trimmed)) {
      const rest = trimmed.replace(/^replace\s+/, '')
      const rule = parseGoReplaceEntry(rest)
      if (rule) replaceRules.push(rule)
    }
  }

  return applyGoReplaceRules(results, replaceRules)
}

export function parseGoSum(content: string): ParsedGoSumEntry[] {
  const lines = content.split(/\r?\n/)
  const byKey = new Map<string, ParsedGoSumEntry>()

  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed) continue

    const parts = trimmed.split(/\s+/)
    if (parts.length < 3) continue

    const name = parts[0]
    let rawVersion = parts[1]
    const isGoModLine = rawVersion.endsWith('/go.mod')
    if (isGoModLine) {
      rawVersion = rawVersion.slice(0, -'/go.mod'.length)
    }

    const version = stripGoVersionPrefix(rawVersion)
    if (!name || !version) continue

    const key = `${name}@${version}`
    const existing = byKey.get(key)
    if (!existing) {
      byKey.set(key, { name, version, isGoModOnly: isGoModLine })
    } else if (!isGoModLine) {
      existing.isGoModOnly = false
    }
  }

  return Array.from(byKey.values())
}

export function mergeGoDependencies(
  modEntries: ParsedGoModule[],
  sumEntries: ParsedGoSumEntry[] | null,
): MergedGoDependency[] {
  const merged = new Map<string, MergedGoDependency>()
  const modNames = new Set<string>()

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
    modNames.add(entry.name)
    upsert({
      name: entry.name,
      currentVersion: entry.version,
      isDirect: !entry.isIndirect,
      isDev: false,
    })
  }

  if (sumEntries && sumEntries.length > 0) {
    for (const entry of sumEntries) {
      // go.mod is the authoritative build list: ignore superseded versions (including /go.mod-only lines)
      if (modNames.has(entry.name)) continue
      if (entry.isGoModOnly) continue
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
