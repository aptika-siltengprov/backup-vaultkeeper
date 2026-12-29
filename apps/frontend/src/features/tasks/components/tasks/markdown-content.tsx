import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

interface MarkdownContentProps {
  children: string
}

export function MarkdownContent({ children }: MarkdownContentProps) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        h1: ({ children: node }) => (
          <h1 className="mb-3 mt-4 first:mt-0 text-xl font-bold tracking-tight">{node}</h1>
        ),
        h2: ({ children: node }) => (
          <h2 className="mb-2 mt-4 first:mt-0 text-lg font-semibold tracking-tight">{node}</h2>
        ),
        h3: ({ children: node }) => (
          <h3 className="mb-2 mt-3 first:mt-0 text-base font-semibold">{node}</h3>
        ),
        p: ({ children: node }) => <p className="mb-3 last:mb-0">{node}</p>,
        ul: ({ children: node }) => <ul className="mb-3 list-disc pl-5 space-y-1">{node}</ul>,
        ol: ({ children: node }) => <ol className="mb-3 list-decimal pl-5 space-y-1">{node}</ol>,
        li: ({ children: node }) => <li>{node}</li>,
        a: ({ href, children: node }) => (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary underline underline-offset-4 hover:opacity-80"
          >
            {node}
          </a>
        ),
        code: ({ className, children: node }) => {
          const isBlock = Boolean(className)
          if (isBlock) {
            return (
              <code className="block overflow-x-auto rounded-lg bg-muted p-3 font-mono text-xs">
                {node}
              </code>
            )
          }
          return <code className="rounded-sm bg-muted px-1 py-0.5 font-mono text-xs">{node}</code>
        },
        pre: ({ children: node }) => <pre className="mb-3 overflow-x-auto">{node}</pre>,
        blockquote: ({ children: node }) => (
          <blockquote className="mb-3 rounded-r-md border-l-2 border-border pl-4 text-muted-foreground italic">
            {node}
          </blockquote>
        ),
        table: ({ children: node }) => (
          <div className="mb-3 overflow-x-auto rounded-md border">
            <table className="w-full border-collapse text-xs">{node}</table>
          </div>
        ),
        th: ({ children: node }) => (
          <th className="border-b bg-muted px-3 py-1.5 text-left font-medium">{node}</th>
        ),
        td: ({ children: node }) => <td className="border-b px-3 py-1.5">{node}</td>,
      }}
    >
      {children}
    </ReactMarkdown>
  )
}
