import React, { useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import hljs from "highlight.js";
import { Check, Copy } from "lucide-react";

/**
 * Safely converts highlight.js HTML tokens into React nodes without dangerouslySetInnerHTML.
 */
function renderHighlightedNodes(code: string, language?: string): React.ReactNode[] {
  let html = "";
  try {
    if (language && hljs.getLanguage(language)) {
      html = hljs.highlight(code, { language, ignoreIllegals: true }).value;
    } else {
      html = hljs.highlightAuto(code).value;
    }
  } catch {
    return [code];
  }

  const decodeEntities = (str: string) =>
    str
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#x27;/g, "'")
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, "&");

  const nodes: React.ReactNode[] = [];
  const stack: Array<{ className: string; children: React.ReactNode[] }> = [];
  const tokenRegex = /(<span class="([^"]+)">|<\/span>)/g;
  let lastIndex = 0;
  let keyCounter = 0;
  let match: RegExpExecArray | null;

  const pushNode = (node: React.ReactNode) => {
    if (stack.length > 0) {
      stack[stack.length - 1].children.push(node);
    } else {
      nodes.push(node);
    }
  };

  while ((match = tokenRegex.exec(html)) !== null) {
    if (match.index > lastIndex) {
      const textChunk = decodeEntities(html.slice(lastIndex, match.index));
      if (textChunk) pushNode(textChunk);
    }

    if (match[1] === "</span>") {
      const frame = stack.pop();
      if (frame) {
        pushNode(
          <span key={`h-${keyCounter++}`} className={frame.className}>
            {frame.children}
          </span>
        );
      }
    } else {
      stack.push({ className: match[2] || "", children: [] });
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < html.length) {
    const rest = decodeEntities(html.slice(lastIndex));
    if (rest) pushNode(rest);
  }

  while (stack.length > 0) {
    const frame = stack.pop()!;
    pushNode(
      <span key={`h-${keyCounter++}`} className={frame.className}>
        {frame.children}
      </span>
    );
  }

  return nodes;
}

interface CodeBlockProps {
  code: string;
  language?: string;
}

function CodeBlock({ code, language }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const highlighted = useMemo(() => renderHighlightedNodes(code, language), [code, language]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard blocked
    }
  };

  return (
    <div className="my-4 overflow-hidden rounded-2xl border border-[#E1E3E1] bg-[#F4F7FB] dark:border-[#2F3133] dark:bg-[#1B1C1E]">
      <div className="flex items-center justify-between border-b border-[#E5E8EC] px-4 py-2 text-xs text-[#5F6368] dark:border-[#2B2D30] dark:text-[#A6AAA8]">
        <span className="font-mono font-medium lowercase">{language || "code"}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-[#444746] transition-colors hover:bg-[#E4E9F1] dark:text-[#C4C7C5] dark:hover:bg-[#2A2C2F] whitespace-nowrap shrink-0"
          aria-label="Скопировать код"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-[#137333] dark:text-[#81C995]" />
              <span>Скопировано</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>Копировать</span>
            </>
          )}
        </button>
      </div>
      <div className="chat-scroll overflow-x-auto px-4 py-3.5">
        <pre className="m-0 font-mono text-[13px] leading-6 text-[#1F1F1F] dark:text-[#E3E3E3]">
          <code>{highlighted}</code>
        </pre>
      </div>
    </div>
  );
}

interface MarkdownRendererProps {
  content: string;
  isStreaming?: boolean;
}

export function MarkdownRenderer({ content, isStreaming = false }: MarkdownRendererProps) {
  return (
    <div className="markdown-body">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a({ href, children, ...props }) {
            const safeHref =
              typeof href === "string" && (href.startsWith("http://") || href.startsWith("https://") || href.startsWith("mailto:"))
                ? href
                : undefined;
            return (
              <a
                href={safeHref}
                target="_blank"
                rel="noopener noreferrer"
                {...props}
              >
                {children}
              </a>
            );
          },
          table({ children }) {
            return (
              <div className="chat-scroll my-4 overflow-x-auto rounded-xl border border-[#E0E3E7] dark:border-[#313335]">
                <table className="!my-0 !border-0">{children}</table>
              </div>
            );
          },
          pre({ children }) {
            return <>{children}</>;
          },
          code({ className, children, ...props }) {
            const match = /language-([\w-+#]+)/.exec(className || "");
            const rawText = String(children ?? "").replace(/\n$/, "");
            const isBlock = Boolean(match) || rawText.includes("\n");

            if (isBlock) {
              return <CodeBlock code={rawText} language={match?.[1]} />;
            }

            return (
              <code className={className} {...props}>
                {children}
              </code>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
      {isStreaming && <span className="streaming-caret" aria-hidden="true" />}
    </div>
  );
}
