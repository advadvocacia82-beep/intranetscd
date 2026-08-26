import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FolderOpen, Loader2, RefreshCw, X, FileText, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { formatCpfCnpj } from "@/lib/br-doc";

export interface ClienteContexto {
  advboxId: number;
  nome: string;
  documento: string | null;
}

/** Busca clientes do ADVBox pelo termo digitado após o "@". */
export function useBuscaClientes(termo: string | null) {
  const [debounced, setDebounced] = useState<string | null>(termo);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(termo), 220);
    return () => clearTimeout(t);
  }, [termo]);

  return useQuery({
    queryKey: ["docai-mencao-clientes", debounced],
    enabled: debounced !== null,
    staleTime: 60_000,
    queryFn: async (): Promise<ClienteContexto[]> => {
      const busca = (debounced ?? "").trim();
      let q = supabase
        .from("advbox_clients")
        .select("advbox_id, name, document")
        .not("advbox_id", "is", null)
        .order("name", { ascending: true })
        .limit(12);
      if (busca.length >= 2) {
        const digitos = busca.replace(/\D/g, "");
        q = digitos.length >= 3
          ? q.or(`name.ilike.%${busca}%,document.ilike.%${digitos}%`)
          : q.ilike("name", `%${busca}%`);
      }
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []).map((c: any) => ({
        advboxId: Number(c.advbox_id),
        nome: c.name ?? `Cliente ${c.advbox_id}`,
        documento: c.document ?? null,
      }));
    },
  });
}

/** Lista suspensa de clientes exibida enquanto o usuário digita "@...". */
export function ListaMencaoClientes({
  termo,
  onSelecionar,
  onFechar,
}: {
  termo: string;
  onSelecionar: (c: ClienteContexto) => void;
  onFechar: () => void;
}) {
  const { data: clientes = [], isFetching } = useBuscaClientes(termo);
  const [indice, setIndice] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => setIndice(0), [termo]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); onFechar(); return; }
      if (!clientes.length) return;
      if (e.key === "ArrowDown") { e.preventDefault(); setIndice((i) => (i + 1) % clientes.length); }
      if (e.key === "ArrowUp") { e.preventDefault(); setIndice((i) => (i - 1 + clientes.length) % clientes.length); }
      if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); onSelecionar(clientes[indice]); }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [clientes, indice, onSelecionar, onFechar]);

  return (
    <div
      ref={boxRef}
      className="absolute bottom-full left-0 right-0 mb-2 z-50 rounded-xl border border-border/70 bg-popover shadow-lg overflow-hidden"
    >
      <div className="px-3 py-2 text-[11px] text-muted-foreground border-b border-border/60 flex items-center gap-1.5">
        <FolderOpen className="h-3 w-3" />
        Selecione o cliente para a IA ler os documentos da pasta dele
        {isFetching && <Loader2 className="h-3 w-3 animate-spin ml-auto" />}
      </div>
      <ul className="max-h-64 overflow-y-auto">
        {clientes.length === 0 && !isFetching && (
          <li className="px-3 py-3 text-xs text-muted-foreground">Nenhum cliente encontrado.</li>
        )}
        {clientes.map((c, i) => (
          <li key={c.advboxId}>
            <button
              type="button"
              onMouseEnter={() => setIndice(i)}
              onClick={() => onSelecionar(c)}
              className={`w-full text-left px-3 py-2 text-sm flex items-center justify-between gap-3 ${
                i === indice ? "bg-accent" : "hover:bg-accent/60"
              }`}
            >
              <span className="truncate">{c.nome}</span>
              <span className="text-[11px] text-muted-foreground shrink-0">
                {c.documento ? formatCpfCnpj(c.documento) : "sem CPF"}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface StatusIndexacao {
  total: number;
  indexados: number;
  pendentes: number;
  erros: number;
  naoSuportados: number;
  temPasta: boolean;
}

/** Badge do cliente ativo, com progresso real da indexação e ação de sincronizar. */
export function BadgeClienteAtivo({
  cliente,
  onRemover,
}: {
  cliente: ClienteContexto;
  onRemover: () => void;
}) {
  const [sincronizando, setSincronizando] = useState(false);

  const { data: status, refetch } = useQuery({
    queryKey: ["docai-status-cliente", cliente.advboxId],
    refetchInterval: (q) => {
      const d = q.state.data as StatusIndexacao | undefined;
      return d && d.pendentes > 0 ? 8000 : false;
    },
    queryFn: async (): Promise<StatusIndexacao> => {
      const [pasta, arquivos] = await Promise.all([
        supabase.from("docai_client_folders").select("client_id, folder_name").eq("client_id", cliente.advboxId).maybeSingle(),
        supabase.from("docai_files").select("status").eq("client_id", cliente.advboxId).limit(5000),
      ]);
      const lista = (arquivos.data ?? []) as { status: string }[];
      return {
        total: lista.length,
        indexados: lista.filter((f) => f.status === "indexed").length,
        pendentes: lista.filter((f) => f.status === "pending" || f.status === "processing").length,
        erros: lista.filter((f) => f.status === "error").length,
        naoSuportados: lista.filter((f) => f.status === "unsupported").length,
        temPasta: !!pasta.data,
      };
    },
  });

  const sincronizar = async () => {
    setSincronizando(true);
    try {
      const { data, error } = await supabase.functions.invoke("docai-index", {
        body: { op: "enfileirar", params: { clientId: cliente.advboxId, prioridade: 1 } },
      });
      if (error) throw error;
      const enc = (data as any)?.arquivos ?? 0;
      toast.success(
        enc > 0
          ? `${enc} arquivo(s) na fila de leitura de ${cliente.nome}.`
          : "Pasta varrida — nenhum arquivo novo encontrado."
      );
      await refetch();
    } catch (e: any) {
      toast.error(e?.message || "Falha ao sincronizar a pasta do cliente");
    } finally {
      setSincronizando(false);
    }
  };

  const resumo = useMemo(() => {
    if (!status) return "verificando pasta...";
    if (!status.temPasta) return "pasta não vinculada";
    if (status.total === 0) return "nenhum arquivo encontrado";
    if (status.pendentes > 0) return `${status.indexados}/${status.total} lidos · lendo o restante`;
    return `${status.indexados} de ${status.total} arquivos lidos`;
  }, [status]);

  const alerta = status && status.temPasta && status.indexados === 0;

  return (
    <div className="mb-2 flex flex-wrap items-center gap-2">
      <Badge
        variant="secondary"
        className="gap-1.5 py-1 pl-2 pr-1 rounded-lg border border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300"
      >
        <FileText className="h-3.5 w-3.5" />
        <span className="font-medium">{cliente.nome}</span>
        <span className="text-[10px] opacity-80">· {resumo}</span>
        <button
          type="button"
          onClick={onRemover}
          className="ml-1 rounded p-0.5 hover:bg-violet-500/20"
          aria-label="Remover contexto do cliente"
          title="Sair do contexto deste cliente"
        >
          <X className="h-3 w-3" />
        </button>
      </Badge>

      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="h-7 px-2 text-xs"
        onClick={sincronizar}
        disabled={sincronizando}
      >
        {sincronizando ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : <RefreshCw className="h-3.5 w-3.5 mr-1" />}
        Sincronizar pasta
      </Button>

      {alerta && (
        <span className="inline-flex items-center gap-1 text-[11px] text-amber-600">
          <AlertTriangle className="h-3 w-3" />
          Nenhum documento lido ainda — clique em "Sincronizar pasta".
        </span>
      )}
    </div>
  );
}
