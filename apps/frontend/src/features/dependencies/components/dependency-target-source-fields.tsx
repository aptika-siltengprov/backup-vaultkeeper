import type { FieldErrorShape } from '@/components/shared/field-errors'
import { FieldWrapper } from '@/components/shared/field-wrapper'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { DependencySourceType } from '../types/dependency-types'
import type { GitCredential } from '../types/git-credential-types'

export const NO_CREDENTIAL_VALUE = '__none__'

export type SourceFieldName = 'repoUrl' | 'branch' | 'gitCredentialId' | 'localPath' | 'subpath'

export interface DependencyTargetSourceFieldsProps {
  sourceType: DependencySourceType
  repoUrl: string
  branch: string
  gitCredentialId: string
  localPath: string
  subpath: string
  credentials: GitCredential[]
  errors: Record<SourceFieldName, FieldErrorShape[]>
  onChange: (field: SourceFieldName, value: string) => void
  onBlur: (field: Exclude<SourceFieldName, 'gitCredentialId'>) => void
}

export function DependencyTargetSourceFields({
  sourceType,
  repoUrl,
  branch,
  gitCredentialId,
  localPath,
  subpath,
  credentials,
  errors,
  onChange,
  onBlur,
}: DependencyTargetSourceFieldsProps) {
  return (
    <>
      {sourceType === 'git' ? (
        <>
          <FieldWrapper
            label="Repository URL"
            htmlFor="dep-target-repo-url"
            errors={errors.repoUrl}
            invalid={errors.repoUrl.length > 0}
          >
            <Input
              id="dep-target-repo-url"
              placeholder="https://github.com/org/repo.git"
              value={repoUrl}
              onBlur={() => onBlur('repoUrl')}
              onChange={(e) => onChange('repoUrl', e.target.value)}
            />
          </FieldWrapper>

          <div className="grid gap-4 sm:grid-cols-2">
            <FieldWrapper
              label="Branch or tag (optional)"
              htmlFor="dep-target-branch"
              errors={errors.branch}
              invalid={errors.branch.length > 0}
            >
              <Input
                id="dep-target-branch"
                placeholder="HEAD (default branch)"
                value={branch}
                onBlur={() => onBlur('branch')}
                onChange={(e) => onChange('branch', e.target.value)}
              />
            </FieldWrapper>

            <FieldWrapper
              label="Git Credential (optional)"
              htmlFor="dep-target-credential"
              errors={errors.gitCredentialId}
              invalid={errors.gitCredentialId.length > 0}
            >
              <Select
                value={gitCredentialId || NO_CREDENTIAL_VALUE}
                onValueChange={(value) =>
                  onChange('gitCredentialId', value === NO_CREDENTIAL_VALUE ? '' : value)
                }
              >
                <SelectTrigger id="dep-target-credential" aria-label="Git Credential">
                  <SelectValue placeholder="None (public repo)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_CREDENTIAL_VALUE}>None (public repo)</SelectItem>
                  {credentials.map((cred) => (
                    <SelectItem key={cred.id} value={String(cred.id)}>
                      {cred.label} ({cred.allowedOrigin ?? 'origin not set'})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FieldWrapper>
          </div>
        </>
      ) : (
        <FieldWrapper
          label="Local Path"
          htmlFor="dep-target-local-path"
          errors={errors.localPath}
          invalid={errors.localPath.length > 0}
        >
          <Input
            id="dep-target-local-path"
            placeholder="/workspace/my-project"
            value={localPath}
            onBlur={() => onBlur('localPath')}
            onChange={(e) => onChange('localPath', e.target.value)}
          />
        </FieldWrapper>
      )}

      <FieldWrapper
        label="Subpath (optional)"
        htmlFor="dep-target-subpath"
        errors={errors.subpath}
        invalid={errors.subpath.length > 0}
      >
        <Input
          id="dep-target-subpath"
          placeholder="apps/frontend"
          value={subpath}
          onBlur={() => onBlur('subpath')}
          onChange={(e) => onChange('subpath', e.target.value)}
        />
      </FieldWrapper>
    </>
  )
}
