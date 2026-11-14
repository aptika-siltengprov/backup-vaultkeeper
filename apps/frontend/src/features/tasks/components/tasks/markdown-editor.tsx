import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { RiCheckLine, RiEditLine, RiEyeLine, RiSaveLine } from '@remixicon/react'
import { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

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
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                h1: ({ children }) => (
                  <h1 className="mb-3 mt-4 first:mt-0 text-xl font-bold tracking-tight">
                    {children}
                  </h1>
                ),
                h2: ({ children }) => (
                  <h2 className="mb-2 mt-4 first:mt-0 text-lg font-semibold tracking-tight">
                    {children}
                  </h2>
                ),
                h3: ({ children }) => (
                  <h3 className="mb-2 mt-3 first:mt-0 text-base font-semibold">{children}</h3>
                ),
                p: ({ children }) => <p className="mb-3 last:mb-0">{children}</p>,
                ul: ({ children }) => <ul className="mb-3 list-disc pl-5 space-y-1">{children}</ul>,
                ol: ({ children }) => (
                  <ol className="mb-3 list-decimal pl-5 space-y-1">{children}</ol>
                ),
                li: ({ children }) => <li>{children}</li>,
                a: ({ href, children }) => (
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary underline underline-offset-4 hover:opacity-80"
                  >
                    {children}
                  </a>
                ),
                code: ({ className, children }) => {
                  const isBlock = Boolean(className)
                  if (isBlock) {
                    return (
                      <code className="block overflow-x-auto rounded-lg bg-muted p-3 font-mono text-xs">
                        {children}
                      </code>
                    )
                  }
                  return (
                    <code className="rounded-sm bg-muted px-1 py-0.5 font-mono text-xs">
                      {children}
                    </code>
                  )
                },
                pre: ({ children }) => <pre className="mb-3 overflow-x-auto">{children}</pre>,
                blockquote: ({ children }) => (
                  <blockquote className="mb-3 rounded-r-md border-l-2 border-border pl-4 text-muted-foreground italic">
                    {children}
                  </blockquote>
                ),
                table: ({ children }) => (
                  <div className="mb-3 overflow-x-auto rounded-md border">
                    <table className="w-full border-collapse text-xs">{children}</table>
                  </div>
                ),
                th: ({ children }) => (
                  <th className="border-b bg-muted px-3 py-1.5 text-left font-medium">
                    {children}
                  </th>
                ),
                td: ({ children }) => <td className="border-b px-3 py-1.5">{children}</td>,
              }}
            >
              {draft}
            </ReactMarkdown>
          ) : (
            <p className="text-muted-foreground italic">{emptyPreviewText}</p>
          )}
        </div>
      </TabsContent>
    </Tabs>
  )
}
