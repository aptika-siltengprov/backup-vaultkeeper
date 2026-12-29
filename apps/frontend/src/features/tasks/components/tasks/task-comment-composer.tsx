import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { RiEditLine, RiEyeLine } from '@remixicon/react'
import { useState } from 'react'
import { MarkdownContent } from './markdown-content'

interface TaskCommentComposerProps {
  onSubmit: (bodyMarkdown: string) => Promise<boolean>
}

export function TaskCommentComposer({ onSubmit }: TaskCommentComposerProps) {
  const [composerMode, setComposerMode] = useState<'write' | 'preview'>('write')
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async () => {
    const trimmed = draft.trim()
    if (!trimmed) {
      setError('Comment cannot be empty')
      return
    }
    if (submitting) return
    setError(null)
    setSubmitting(true)
    const ok = await onSubmit(trimmed)
    setSubmitting(false)
    if (ok) {
      setDraft('')
      setComposerMode('write')
    }
  }

  return (
    <div className="space-y-2 rounded-lg border bg-card p-3">
      <Tabs
        value={composerMode}
        onValueChange={(next) => {
          if (next === 'write' || next === 'preview') setComposerMode(next)
        }}
        className="space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <TabsList>
            <TabsTrigger value="write">
              <RiEditLine />
              Write
            </TabsTrigger>
            <TabsTrigger value="preview">
              <RiEyeLine />
              Preview
            </TabsTrigger>
          </TabsList>
          <Button type="button" size="sm" disabled={submitting} onClick={() => void handleSubmit()}>
            {submitting ? 'Posting...' : 'Comment'}
          </Button>
        </div>

        <TabsContent value="write">
          <Textarea
            aria-label="New comment"
            aria-invalid={error ? true : undefined}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value)
              if (error) setError(null)
            }}
            placeholder="Write a comment in Markdown..."
            rows={3}
            disabled={submitting}
            className="font-mono text-xs/relaxed"
          />
        </TabsContent>

        <TabsContent value="preview">
          <div className="min-h-20 rounded-md border bg-muted/30 p-3 text-xs/relaxed">
            {draft.trim() ? (
              <MarkdownContent>{draft}</MarkdownContent>
            ) : (
              <p className="text-muted-foreground italic">Nothing to preview yet.</p>
            )}
          </div>
        </TabsContent>
      </Tabs>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
