import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Download, FileText, FolderOpen, Loader2, Printer, Search } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useDocConfigGlobal } from "@/hooks/useDocConfigGlobal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { baixarDocx, imprimirDocumento } from "@/lib/modelos/exportarDocumento";
import { MARGENS_PADRAO, resolverConfig } from "@/lib/modelos/configDocumento";

type DocGerado = {
  id: string;
  nome: string;
  cliente_nome: string | null;
  processo_numero: string | null;
  template_id: string | null;
  template_nome: string | null;
  status: string;
  created_at: string;
  updated_at: string;
};

const FMT = {
  format: (d: Date) =>
    d.toLocaleString("pt-BR", { timeZone: "America/Fortaleza", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }),
};

/** Documentos salvos a partir de um modelo (botão "Salvar" do Gerar documento). */
export default function DocumentosGerados() {
  const { user } = useAuth();
  const { config: configGlobal } = useDocConfigGlobal();
  const [busca, setBusca] = useState("");
  const [baixando, setBaixando] = useState<string | null>(null);

  const { data: docs = [], isLoading, error } = useQuery<DocGerado[]>({
    queryKey: ["doc-documentos-gerados", user?.id],
    enabled: !!user,
    refetchOnMount: "always",
    queryFn: async () => {
      // Sem o conteúdo na listagem (pode ter imagens em base64); ele só é lido ao baixar.
      const { data, error } = await supabase
        .from("doc_documentos")
        .select("id, nome, cliente_nome, processo_numero, template_id, template_nome, status, created_at, updated_at")
        .is("deleted_at", null)
        .order("updated_at", { ascending: false })
        .order("id", { ascending: true })
        .limit(300);
      if (error) throw error;
      return (data ?? []) as DocGerado[];
    },
  });

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (!q) return docs;
    return docs.filter((d) =>
      [d.nome, d.cliente_nome, d.processo_numero, d.template_nome].some((v) => (v ?? "").toLowerCase().includes(q)),
    );
  }, [docs, busca]);

  const exportar = async (d: DocGerado, modo: "docx" | "imprimir") => {
    setBaixando(`${d.id}:${modo}`);
    try {
      const { data, error } = await supabase.from("doc_documentos").select("conteudo_final").eq("id", d.id).maybeSingle();
      if (error) throw error;
      if (!data?.conteudo_final) throw new Error("Documento sem conteúdo salvo.");
      const config = resolverConfig(configGlobal, {
        usar_config_global: true, cabecalho_html: null, rodape_html: null, fonte_padrao: null,
        tamanho_fonte: null, numerar_paginas: false, margens: null,
      });
      const saida = {
        html: data.conteudo_final,
        titulo: d.nome || "documento",
        margens: config.margens ?? MARGENS_PADRAO,
        orientacao: "retrato" as const,
        usarTimbrado: true,
        config,
      };
      if (modo === "docx") await baixarDocx(saida);
      else await imprimirDocumento(saida);
    } catch (e) {
      toast.error("Não foi possível abrir o documento", { description: (e as Error).message });
    } finally {
      setBaixando(null);
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground">Documentos gerados</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Documentos salvos a partir de um modelo, com cliente e processo.
          </p>
        </div>
        <div className="relative w-full max-w-xs">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome, cliente ou processo" className="pl-8" />
        </div>
      </header>

      {isLoading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Carregando…</div>
      ) : error ? (
        <p className="text-sm text-destructive">Não foi possível carregar: {(error as Error).message}</p>
      ) : filtrados.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card px-6 py-16 text-center">
          <div className="mb-4 rounded-2xl bg-muted p-4">
            <FolderOpen className="text-muted-foreground" size={28} />
          </div>
          <h2 className="font-display text-lg font-semibold">{busca ? "Nada encontrado" : "Nenhum documento gerado ainda"}</h2>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            Em “Gerar documento”, use o botão <strong>Salvar</strong> para guardar o documento aqui.
          </p>
        </div>
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {filtrados.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{d.nome}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {[d.cliente_nome, d.processo_numero, d.template_nome].filter(Boolean).join(" · ") || "Sem cliente"} ·{" "}
                  {FMT.format(new Date(d.updated_at || d.created_at))}
                </p>
              </div>
              <Badge variant="secondary" className="text-[10px]">{d.status}</Badge>
              <div className="flex gap-1">
                <Button size="sm" variant="outline" disabled={!!baixando} onClick={() => exportar(d, "docx")}>
                  {baixando === `${d.id}:docx` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                  <span className="ml-1">.docx</span>
                </Button>
                <Button size="sm" variant="outline" disabled={!!baixando} onClick={() => exportar(d, "imprimir")}>
                  <Printer className="h-3.5 w-3.5" />
                  <span className="ml-1">PDF</span>
                </Button>
                {d.template_id && (
                  <Button size="sm" variant="ghost" asChild>
                    <Link to={`/modelos/gerar/${d.template_id}`}>Gerar de novo</Link>
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
