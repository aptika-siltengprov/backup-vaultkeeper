import { useMemo, useState } from 'react'
import { RiExternalLinkLine } from '@remixicon/react'
import { PageWrapper } from '@/components/shared/page-wrapper'
import { Button } from '@/components/ui/button'
import { usePageHeader } from '@/hooks/use-page-header'
import clientDocsMarkdown from '../../../../../../../CLIENT.md?raw'
import { ClientDocsConfigBar } from './client-docs-config-bar'
import { ClientDocsCoreSections } from './client-docs-core-sections'
import { ClientDocsIntroSections } from './client-docs-intro-sections'
import type { ClientDocsProjectOption, SnippetConfig } from './client-docs-snippets'

interface ClientDocsPageProps {
  projects: ClientDocsProjectOption[]
}

const DEFAULT_BASE_URL =
  typeof window !== 'undefined' ? window.location.origin : 'https://manager.example.com'

export function ClientDocsPage({ projects }: ClientDocsPageProps) {
  usePageHeader({
    title: 'Client Integration Docs',
    description:
      'Reference guide and copyable snippets for integrating client projects with MeeAtWork.',
  })

  const [selectedProjectId, setSelectedProjectId] = useState('none')
  const [config, setConfig] = useState<SnippetConfig>({
    baseUrl: DEFAULT_BASE_URL,
    backupKey: '<YOUR_BACKUP_KEY>',
    triggerToken: '<YOUR_TRIGGER_TOKEN>',
    storageTargetId: 1,
  })

  const handleSelectProject = (projectId: string) => {
    setSelectedProjectId(projectId)
    if (projectId === 'none') {
      setConfig((prev) => ({
        ...prev,
        backupKey: '<YOUR_BACKUP_KEY>',
        storageTargetId: 1,
      }))
      return
    }
    const project = projects.find((item) => String(item.id) === projectId)
    if (project) {
      setConfig((prev) => ({
        ...prev,
        storageTargetId: project.defaultStorageTargetId ?? 1,
      }))
    }
  }

  const handleChangeConfig = (patch: Partial<SnippetConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }))
  }

  const rawMarkdownHref = useMemo(() => {
    const blob = new Blob([clientDocsMarkdown], { type: 'text/plain;charset=utf-8' })
    return URL.createObjectURL(blob)
  }, [])

  return (
    <PageWrapper className="space-y-10">
      <div className="flex justify-end">
        <Button variant="outline" size="sm" asChild>
          <a href={rawMarkdownHref} target="_blank" rel="noopener noreferrer">
            <RiExternalLinkLine className="size-4" />
            View Raw Markdown (CLIENT.md)
          </a>
        </Button>
      </div>

      <ClientDocsConfigBar
        projects={projects}
        selectedProjectId={selectedProjectId}
        onSelectProject={handleSelectProject}
        config={config}
        onChangeConfig={handleChangeConfig}
      />

      <ClientDocsIntroSections config={config} />
      <ClientDocsCoreSections config={config} />
    </PageWrapper>
  )
}
