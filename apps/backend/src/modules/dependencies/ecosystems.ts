import type { DependencyEcosystem, DependencyLockfileType } from './dependencies.schemas.js'

export type OsvEcosystem = 'npm' | 'Go' | 'Packagist'

export interface EcosystemDefinition {
  manifestFile: string
  /** Ordered by lockfile precedence (first match wins). */
  lockfiles: readonly DependencyLockfileType[]
  allowAncestorLockfile: boolean
  osvEcosystem: OsvEcosystem
  caseInsensitivePackageNames: boolean
}

export const ECOSYSTEM_DEFINITIONS: Record<DependencyEcosystem, EcosystemDefinition> = {
  node: {
    manifestFile: 'package.json',
    lockfiles: ['pnpm-lock.yaml', 'package-lock.json', 'yarn.lock'],
    allowAncestorLockfile: true,
    osvEcosystem: 'npm',
    caseInsensitivePackageNames: false,
  },
  go: {
    manifestFile: 'go.mod',
    lockfiles: ['go.sum'],
    allowAncestorLockfile: false,
    osvEcosystem: 'Go',
    caseInsensitivePackageNames: false,
  },
  php: {
    manifestFile: 'composer.json',
    lockfiles: ['composer.lock'],
    allowAncestorLockfile: false,
    osvEcosystem: 'Packagist',
    caseInsensitivePackageNames: true,
  },
}

export function getEcosystemManifestFiles(ecosystem: DependencyEcosystem): string[] {
  const def = ECOSYSTEM_DEFINITIONS[ecosystem]
  return [def.manifestFile, ...def.lockfiles]
}

const CASE_INSENSITIVE_OSV_ECOSYSTEMS = new Set<string>(
  Object.values(ECOSYSTEM_DEFINITIONS)
    .filter((def) => def.caseInsensitivePackageNames)
    .map((def) => def.osvEcosystem.toLowerCase()),
)

export function isCaseInsensitiveOsvEcosystem(ecosystem: OsvEcosystem): boolean {
  return CASE_INSENSITIVE_OSV_ECOSYSTEMS.has(ecosystem.toLowerCase())
}
