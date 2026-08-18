import { useEffect, useRef } from "react";
import { Bold, Italic, Underline, AlignLeft, AlignCenter, AlignRight, List } from "lucide-react";
import { Button } from "@/components/ui/button";

interface Props {
  value: string;
  onChange: (html: string) => void;
  className?: string;
  placeholder?: string;
}

/** Editor WYSIWYG simples baseado em contentEditable (sem dependências externas). */
export default function RichTextEditor({ value, onChange, className, placeholder }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ref.current && ref.current.innerHTML !== value) {
      ref.current.innerHTML = value || "";
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const cmd = (command: string, arg?: string) => {
    ref.current?.focus();
    document.execCommand(command, false, arg);
    onChange(ref.current?.innerHTML ?? "");
  };

  const tools: { icon: React.ElementType; label: string; run: () => void }[] = [
    { icon: Bold, label: "Negrito", run: () => cmd("bold") },
    { icon: Italic, label: "Itálico", run: () => cmd("italic") },
    { icon: Underline, label: "Sublinhado", run: () => cmd("underline") },
    { icon: AlignLeft, label: "Alinhar à esquerda", run: () => cmd("justifyLeft") },
    { icon: AlignCenter, label: "Centralizar", run: () => cmd("justifyCenter") },
    { icon: AlignRight, label: "Alinhar à direita", run: () => cmd("justifyRight") },
    { icon: List, label: "Lista", run: () => cmd("insertUnorderedList") },
  ];

  return (
    <div className={`rounded-lg border bg-background ${className ?? ""}`}>
      <div className="flex flex-wrap items-center gap-1 border-b p-1.5">
        {tools.map((t) => (
          <Button
            key={t.label}
            type="button"
            size="icon"
            variant="ghost"
            className="h-8 w-8"
            title={t.label}
            aria-label={t.label}
            onClick={t.run}
          >
            <t.icon className="h-4 w-4" />
          </Button>
        ))}
      </div>
      <div
        ref={ref}
        role="textbox"
        aria-multiline="true"
        aria-label={placeholder || "Editor de texto"}
        contentEditable
        suppressContentEditableWarning
        onInput={() => onChange(ref.current?.innerHTML ?? "")}
        onBlur={() => onChange(ref.current?.innerHTML ?? "")}
        className="min-h-[130px] p-3 text-sm outline-none [&_p]:my-1"
      />
    </div>
  );
}
