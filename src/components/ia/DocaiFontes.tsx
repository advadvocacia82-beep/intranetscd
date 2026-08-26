import { useState } from "react";
import { ChevronDown, ChevronRight, FileText } from "lucide-react";

export interface DocaiFonte {
  arquivo: string;
  caminho: string | null;
  pagina: number | null;
  aba: string | null;
  tipo: string | null;
  tipoDocumento: string | null;
  link: string | null;
  driveFileId: string;
  trechos: number;
}

export interface DocaiContexto {
  cliente: string;
  fontes: DocaiFonte[];
  trechosUsados: number;
  totalArquivosIndexados: number;
}

export function rotuloFonte(f: DocaiFonte) {
  if (f.pagina) return `${f.arquivo} — página ${f.pagina}`;
  if (f.aba) return `${f.arquivo} — aba ${f.aba}`;
  return f.arquivo;
}

/**
 * Arquivos do cliente realmente lidos para responder.
 * Conferência na tela — não entra no corpo exportado (Word/PDF).
 */
export default function DocaiFontes({ contexto }: { contexto: DocaiContexto }) {
  const [aberto, setAberto] = useState(false);
  if (!contexto?.fontes?.length) return null;

  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
      >
        {aberto ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        <FileText className="h-3 w-3" />
        {contexto.fontes.length}{" "}
        {contexto.fontes.length === 1 ? "documento lido" : "documentos lidos"} de {contexto.cliente}
      </button>

      {aberto && (
        <ul className="mt-1.5 space-y-1 pl-5">
          {contexto.fontes.map((f, i) => (
            <li key={`${f.driveFileId}-${i}`} className="text-xs leading-snug">
              {f.link ? (
                <a
                  href={f.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary hover:underline break-words"
                  title={f.caminho ?? f.arquivo}
                >
                  Fonte: {rotuloFonte(f)}
                </a>
              ) : (
                <span className="break-words" title={f.caminho ?? f.arquivo}>
                  Fonte: {rotuloFonte(f)}
                </span>
              )}
              {f.tipoDocumento && f.tipoDocumento !== "outro" && (
                <span className="text-muted-foreground"> · {f.tipoDocumento}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
