import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { ClientDocsProjectOption, SnippetConfig } from './client-docs-snippets'

interface ClientDocsConfigBarProps {
  projects: ClientDocsProjectOption[]
  selectedProjectId: string
  onSelectProject: (projectId: string) => void
  config: SnippetConfig
  onChangeConfig: (patch: Partial<SnippetConfig>) => void
}

export function ClientDocsConfigBar({
  projects,
  selectedProjectId,
  onSelectProject,
  config,
  onChangeConfig,
}: ClientDocsConfigBarProps) {
  return (
    <section className="space-y-4">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold tracking-tight">Snippet Configuration</h2>
        <p className="text-sm text-muted-foreground">
          Optionally select a Project or customize values below to pre-fill the code examples.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="space-y-2">
          <Label htmlFor="docs-project-select">Project (Optional)</Label>
          <Select value={selectedProjectId} onValueChange={onSelectProject}>
            <SelectTrigger id="docs-project-select">
              <SelectValue placeholder="Select a project..." />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">None (use placeholders)</SelectItem>
              {projects.map((project) => (
                <SelectItem key={project.id} value={String(project.id)}>
                  {project.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="docs-base-url">Base URL (BACKUP_MONITOR_URL)</Label>
          <Input
            id="docs-base-url"
            value={config.baseUrl}
            onChange={(e) => onChangeConfig({ baseUrl: e.target.value })}
            placeholder="https://manager.example.com"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="docs-backup-key">Backup Key (BACKUP_KEY)</Label>
          <Input
            id="docs-backup-key"
            value={config.backupKey}
            onChange={(e) => onChangeConfig({ backupKey: e.target.value })}
            placeholder="<YOUR_BACKUP_KEY>"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="docs-trigger-token">Trigger Token (TRIGGER_TOKEN)</Label>
          <Input
            id="docs-trigger-token"
            value={config.triggerToken}
            onChange={(e) => onChangeConfig({ triggerToken: e.target.value })}
            placeholder="<YOUR_TRIGGER_TOKEN>"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="docs-storage-target-id">Storage Target ID</Label>
          <Input
            id="docs-storage-target-id"
            type="number"
            min={1}
            value={config.storageTargetId}
            onChange={(e) => onChangeConfig({ storageTargetId: e.target.value })}
            placeholder="1"
          />
        </div>
      </div>
    </section>
  )
}
