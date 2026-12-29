import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { RiCheckLine, RiEditLine, RiEyeLine, RiSaveLine } from '@remixicon/react'
import { useState } from 'react'
import { MarkdownContent } from './markdown-content'

interface MarkdownEditorProps {
  value: string
  onSave: (nextValue: string) => Promise<boolean>
  readOnly?: boolean
  placeholder?: string
  emptyPreviewText?: string
  minRows?: number
  ariaLabel?: string
}

export function MarkdownEditor({
  value,
  onSave,
  readOnly = false,
  placeholder = 'Write Markdown...',
  emptyPreviewText = 'Nothing to preview yet.',
  minRows = 12,
  ariaLabel = 'Overview markdown',
}: MarkdownEditorProps) {
  const [mode, setMode] = useState<'write' | 'preview'>(readOnly ? 'preview' : 'write')
  const [draft, setDraft] = useState(value)
  const [prevValue, setPrevValue] = useState(value)
  const [saving, setSaving] = useState(false)
  const [savedIndicator, setSavedIndicator] = useState(false)

  if (value !== prevValue) {
    setPrevValue(value)
    setDraft(value)
  }

  const effectiveMode = readOnly ? 'preview' : mode

  const isDirty = draft !== value

  const handleSave = async () => {
    if (readOnly || saving || !isDirty) return
    setSaving(true)
    const ok = await onSave(draft)
    setSaving(false)
    if (ok) {
      setSavedIndicator(true)
      setTimeout(() => setSavedIndicator(false), 1500)
    }
  }

  return (
    <Tabs
      value={effectiveMode}
      onValueChange={(next) => {
        if (!readOnly && (next === 'write' || next === 'preview')) {
          setMode(next)
        }
      }}
      className="space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <TabsList>
          <TabsTrigger value="write" disabled={readOnly}>
            <RiEditLine />
            Write
          </TabsTrigger>
          <TabsTrigger value="preview">
            <RiEyeLine />
            Preview
          </TabsTrigger>
        </TabsList>

        {!readOnly ? (
          <div className="flex items-center gap-2">
            {savedIndicator ? (
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <RiCheckLine className="size-3.5" />
                Saved
              </span>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void handleSave()}
              disabled={saving || !isDirty}
            >
              <RiSaveLine />
              {saving ? 'Saving...' : 'Save'}
            </Button>
          </div>
        ) : null}
      </div>

      <TabsContent value="write">
        <Textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => void handleSave()}
          placeholder={placeholder}
          rows={minRows}
          disabled={readOnly}
          aria-label={ariaLabel}
          className="min-h-64 font-mono text-xs/relaxed"
        />
      </TabsContent>

      <TabsContent value="preview">
        <div className="min-h-64 rounded-xl border bg-card p-6 text-sm/relaxed">
          {draft.trim() ? (
            <MarkdownContent>{draft}</MarkdownContent>
          ) : (
            <p className="text-muted-foreground italic">{emptyPreviewText}</p>
          )}
        </div>
      </TabsContent>
    </Tabs>
  )
}
