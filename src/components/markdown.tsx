import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

// Renders the revision library's Markdown with the site's styles. Raw HTML in
// the source is not rendered (react-markdown's default), so content edited
// in the admin area can't inject scripts or markup into the page.
export function Markdown({ children }: { children: string }) {
  return (
    <div className="space-y-4 text-[15px] leading-7 text-foreground/90">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h2: ({ children }) => (
            <h2 className="mt-8 font-heading text-xl font-semibold text-foreground first:mt-0">{children}</h2>
          ),
          h3: ({ children }) => <h3 className="mt-6 font-heading text-lg font-semibold text-foreground">{children}</h3>,
          p: ({ children }) => <p>{children}</p>,
          ul: ({ children }) => <ul className="list-disc space-y-1.5 pl-5 marker:text-primary">{children}</ul>,
          ol: ({ children }) => <ol className="list-decimal space-y-1.5 pl-5 marker:text-muted-foreground">{children}</ol>,
          strong: ({ children }) => <strong className="font-semibold text-foreground">{children}</strong>,
          a: ({ href, children }) => (
            <a href={href} className="text-primary underline underline-offset-2" rel="noopener noreferrer">
              {children}
            </a>
          ),
          table: ({ children }) => (
            <div className="overflow-x-auto rounded-xl border border-border/70">
              <table className="w-full text-sm">{children}</table>
            </div>
          ),
          thead: ({ children }) => <thead className="bg-secondary/50 text-left">{children}</thead>,
          th: ({ children }) => <th className="px-3 py-2 font-semibold text-foreground">{children}</th>,
          td: ({ children }) => <td className="border-t border-border/60 px-3 py-2 align-top">{children}</td>,
          blockquote: ({ children }) => (
            <blockquote className="border-l-2 border-primary/60 pl-4 text-muted-foreground">{children}</blockquote>
          ),
          code: ({ children }) => <code className="rounded bg-secondary px-1 py-0.5 text-[0.9em]">{children}</code>,
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
