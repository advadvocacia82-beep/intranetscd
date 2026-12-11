import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { FileText, Image as ImageIcon, Mic, Settings2 } from "lucide-react";
import {
  filtrarRespostas, preencherVariaveis, type EtapaResposta, type RespostaRapida, type Variaveis,
} from "@/lib/whatsapp/respostasRapidas";

export interface RespostasRapidasMenuHandle {
  /** Trata a tecla no campo de mensagem. Devolve true quando o menu usou a tecla. */
  tecla: (e: React.KeyboardEvent) => boolean;
}

interface Props {
  termo: string;
  etapas: EtapaResposta[];
  respostas: RespostaRapida[];
  variaveis: Variaveis;
  carregando?: boolean;
  onEscolher: (r: RespostaRapida) => void;
  onFechar: () => void;
  onGerenciar: () => void;
}

const ICONE = { audio: Mic, imagem: ImageIcon, arquivo: FileText } as const;
const ROTULO = { audio: "Áudio", imagem: "Imagem", arquivo: "Arquivo" } as const;

/** Lista que abre ao digitar "/" no campo de mensagem (com prévia, como no WhatsApp Business). */
export const RespostasRapidasMenu = forwardRef<RespostasRapidasMenuHandle, Props>(function RespostasRapidasMenu(
  { termo, etapas, respostas, variaveis, carregando, onEscolher, onFechar, onGerenciar }, ref,
) {
  const lista = useMemo(() => filtrarRespostas(respostas, etapas, termo), [respostas, etapas, termo]);
  const [idx, setIdx] = useState(0);
  const listaRef = useRef<HTMLDivElement>(null);
  useEffect(() => setIdx(0), [termo]);
  const atual = lista[Math.min(idx, Math.max(0, lista.length - 1))];
  const nomeEtapa = useMemo(() => new Map(etapas.map((e) => [e.id, e.nome])), [etapas]);

  useEffect(() => {
    listaRef.current?.querySelector(`[data-idx="${idx}"]`)?.scrollIntoView({ block: "nearest" });
  }, [idx]);

  useImperativeHandle(ref, () => ({
    tecla: (e) => {
      if (e.key === "ArrowDown") { e.preventDefault(); setIdx((i) => Math.min(i + 1, Math.max(0, lista.length - 1))); return true; }
      if (e.key === "ArrowUp") { e.preventDefault(); setIdx((i) => Math.max(i - 1, 0)); return true; }
      if (e.key === "Escape") { e.preventDefault(); onFechar(); return true; }
      if ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab") {
        if (!atual) return e.key === "Enter" ? (e.preventDefault(), true) : false;
        e.preventDefault();
        onEscolher(atual);
        return true;
      }
      return false;
    },
  }), [lista, atual, onEscolher, onFechar]);

  // agrupa por etapa para mostrar o título do grupo
  let etapaAnterior: string | null | undefined;

  return (
    <div className="absolute bottom-full left-0 right-0 mb-2 z-30 rounded-xl border bg-popover text-popover-foreground shadow-xl overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 border-b text-[11px] text-muted-foreground">
        <span>Respostas rápidas · digite para buscar</span>
        <span className="hidden sm:inline">↑↓ navegar · Enter inserir · Esc fechar</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] max-h-[320px]">
        <div ref={listaRef} className="overflow-y-auto max-h-[320px] border-r">
          {carregando && <p className="p-3 text-xs text-muted-foreground">Carregando…</p>}
          {!carregando && lista.length === 0 && (
            <div className="p-3 text-xs text-muted-foreground space-y-2">
              <p>{respostas.length ? "Nenhuma resposta com esse código." : "Nenhuma resposta rápida cadastrada ainda."}</p>
              <button type="button" className="text-primary underline" onMouseDown={(e) => { e.preventDefault(); onGerenciar(); }}>
                Cadastrar respostas
              </button>
            </div>
          )}
          {lista.map((r, i) => {
            const grupo = r.etapa_id ? nomeEtapa.get(r.etapa_id) ?? "Sem etapa" : "Sem etapa";
            const mostraGrupo = grupo !== etapaAnterior;
            etapaAnterior = grupo;
            const Icone = r.tipo !== "texto" ? ICONE[r.tipo] : null;
            return (
              <div key={r.id}>
                {mostraGrupo && (
                  <div className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{grupo}</div>
                )}
                <button
                  type="button"
                  data-idx={i}
                  className={`w-full text-left px-3 py-2 border-l-2 ${i === idx ? "bg-accent border-primary" : "border-transparent hover:bg-muted/60"}`}
                  onMouseEnter={() => setIdx(i)}
                  // onMouseDown: escolhe antes do campo perder o foco
                  onMouseDown={(e) => { e.preventDefault(); onEscolher(r); }}
                >
                  <div className="font-mono text-xs font-semibold flex items-center gap-1.5">
                    /{r.codigo}
                    {Icone && <Icone className="h-3 w-3 text-primary" aria-label={ROTULO[r.tipo as keyof typeof ROTULO]} />}
                  </div>
                  <div className="text-xs text-muted-foreground line-clamp-2">
                    {r.titulo || r.conteudo || r.arquivo_nome}
                  </div>
                </button>
              </div>
            );
          })}
        </div>
        <div className="hidden sm:block p-3 overflow-y-auto max-h-[320px]">
          {atual ? (
            <>
              <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-1.5">
                Prévia <span className="font-mono normal-case">/{atual.codigo}</span>
              </div>
              {atual.tipo !== "texto" && (
                <div className="text-xs mb-2 inline-flex items-center gap-1.5 rounded-md bg-muted px-2 py-1">
                  {(() => { const I = ICONE[atual.tipo]; return <I className="h-3.5 w-3.5" />; })()}
                  {ROTULO[atual.tipo]}: {atual.arquivo_nome || "arquivo"}
                </div>
              )}
              {atual.conteudo && (
                <p className="text-sm whitespace-pre-wrap">{preencherVariaveis(atual.conteudo, variaveis)}</p>
              )}
              <p className="text-[11px] text-muted-foreground mt-3">
                {atual.tipo === "texto"
                  ? "Enter coloca no campo — você revisa e edita antes de enviar."
                  : "Enter prepara o envio — você confirma antes de mandar."}
              </p>
            </>
          ) : (
            <p className="text-xs text-muted-foreground">Sem prévia.</p>
          )}
        </div>
      </div>
      <div className="border-t px-3 py-1.5 flex justify-end">
        <button
          type="button"
          className="text-[11px] text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
          onMouseDown={(e) => { e.preventDefault(); onGerenciar(); }}
        >
          <Settings2 className="h-3 w-3" /> Gerenciar respostas rápidas
        </button>
      </div>
    </div>
  );
});
