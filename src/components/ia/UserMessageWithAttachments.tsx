import { useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Paperclip, ChevronDown, ChevronUp, FileText } from "lucide-react";

type Part =
  | { kind: "text"; text: string }
  | { kind: "attachment"; name: string; content: string };

// Parse a user message that may contain [Anexo: name]\n...\n[/Anexo] blocks.
// Backwards-compatible: if [/Anexo] is missing, the block goes until next [Anexo: or end.
function parseMessage(raw: string): Part[] {
  const parts: Part[] = [];
  const re = /\[Anexo:\s*([^\]]+)\]\n?([\s\S]*?)(?:\[\/Anexo\]|(?=\n*\[Anexo:\s)|$)/g;
  let lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    if (m.index > lastIndex) {
      const t = raw.slice(lastIndex, m.index).trim();
      if (t) parts.push({ kind: "text", text: t });
    }
    parts.push({ kind: "attachment", name: m[1].trim(), content: (m[2] || "").trim() });
    lastIndex = re.lastIndex;
  }
  if (lastIndex < raw.length) {
    const t = raw.slice(lastIndex).trim();
    if (t) parts.push({ kind: "text", text: t });
  }
  if (parts.length === 0) parts.push({ kind: "text", text: raw });
  return parts;
}

function AttachmentChip({ name, content }: { name: string; content: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-1.5 first:mt-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 max-w-full bg-white/15 hover:bg-white/25 border border-white/25 rounded-lg px-2 py-1 text-xs transition-colors"
      >
        <Paperclip className="h-3 w-3 shrink-0" />
        <span className="truncate max-w-[220px]">{name}</span>
        {content ? (
          open ? <ChevronUp className="h-3 w-3 shrink-0" /> : <ChevronDown className="h-3 w-3 shrink-0" />
        ) : null}
      </button>
      {open && content && (
        <div className="mt-1.5 bg-black/25 border border-white/20 rounded-lg p-2 max-h-72 overflow-auto text-[11.5px] leading-relaxed whitespace-pre-wrap font-mono">
          <div className="flex items-center gap-1.5 mb-1.5 text-white/70 sticky top-0">
            <FileText className="h-3 w-3" />
            <span>Conteúdo extraído</span>
          </div>
          {content}
        </div>
      )}
    </div>
  );
}

export function UserMessageWithAttachments({ content }: { content: string }) {
  const parts = useMemo(() => parseMessage(content), [content]);
  const hasImage = /!\[[^\]]*\]\([^)]+\)/.test(content);

  return (
    <div>
      {parts.map((p, i) =>
        p.kind === "attachment" ? (
          <AttachmentChip key={i} name={p.name} content={p.content} />
        ) : hasImage && /!\[[^\]]*\]\([^)]+\)/.test(p.text) ? (
          <div
            key={i}
            className="prose prose-sm prose-invert max-w-none [&_img]:rounded-lg [&_img]:my-1.5 [&_img]:max-h-72 [&_p]:my-1"
          >
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                img: (props: any) => (
                  <a href={props.src} target="_blank" rel="noreferrer">
                    <img {...props} alt={props.alt || "imagem"} className="rounded-lg max-h-72" />
                  </a>
                ),
                p: (props: any) => <p {...props} />,
              }}
            >
              {p.text}
            </ReactMarkdown>
          </div>
        ) : (
          <div key={i} className="whitespace-pre-wrap">{p.text}</div>
        )
      )}
    </div>
  );
}
