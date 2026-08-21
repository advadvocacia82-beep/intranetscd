import { useState } from "react";
import { ChevronDown, ChevronRight, Globe } from "lucide-react";

export interface AgentSource {
  title: string;
  url: string;
  page_age?: string | null;
}

/**
 * Fontes consultadas pela busca na web.
 * Apoio de conferência na tela — NÃO entra no corpo exportado (Word/PDF).
 */
export default function MessageSources({ sources }: { sources: AgentSource[] }) {
  const [aberto, setAberto] = useState(false);
  if (!sources?.length) return null;

  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
      >
        {aberto ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        <Globe className="h-3 w-3" />
        {sources.length} {sources.length === 1 ? "fonte consultada" : "fontes consultadas"}
      </button>

      {aberto && (
        <ul className="mt-1.5 space-y-1 pl-5">
          {sources.map((s, i) => (
            <li key={`${s.url}-${i}`} className="text-xs leading-snug">
              <a
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary hover:underline break-words"
                title={s.url}
              >
                {s.title || s.url}
              </a>
              {s.page_age && (
                <span className="ml-1 text-muted-foreground">({s.page_age})</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
