import { useState } from 'react'
import { RiCheckLine, RiFileCopyLine } from '@remixicon/react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { CodeSnippets } from './client-docs-snippets'

interface CodeBlockProps {
  snippets: CodeSnippets
}

export function CodeBlock({ snippets }: CodeBlockProps) {
  const [activeTab, setActiveTab] = useState<keyof CodeSnippets>('curl')
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(snippets[activeTab])
      setCopied(true)
      toast.success('Copied to clipboard')
      setTimeout(() => setCopied(false), 1500)
    } catch {
      toast.error('Failed to copy to clipboard')
    }
  }

  return (
    <Tabs
      value={activeTab}
      onValueChange={(v) => setActiveTab(v as keyof CodeSnippets)}
      className="w-full"
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <TabsList>
          <TabsTrigger value="curl">curl</TabsTrigger>
          <TabsTrigger value="typescript">TypeScript (fetch)</TabsTrigger>
          <TabsTrigger value="python">Python (requests)</TabsTrigger>
        </TabsList>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleCopy}
          aria-label="Copy snippet"
        >
          {copied ? <RiCheckLine className="size-4" /> : <RiFileCopyLine className="size-4" />}
          <span className="ml-1.5">{copied ? 'Copied' : 'Copy'}</span>
        </Button>
      </div>
      {(['curl', 'typescript', 'python'] as const).map((lang) => (
        <TabsContent key={lang} value={lang}>
          <pre className="overflow-x-auto rounded-md border bg-muted/50 p-4 text-xs leading-relaxed font-mono">
            <code>{snippets[lang]}</code>
          </pre>
        </TabsContent>
      ))}
    </Tabs>
  )
}
