// Tela de import de histórico financeiro a partir de PDF do sistema antigo.
// Fluxo: upload → dry_run (preview) → confirm → INSERT em batch.
// Só admin pode acessar (gateado por edge function import-financeiro-pdf).

import { useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import PageGuide from "@/components/help/PageGuide";
import { HELP_CONTENT } from "@/components/help/helpContent";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Loader2, Upload, FileText, CheckCircle2, AlertTriangle, ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useUserRole } from "@/hooks/useUserRole";
import { Navigate } from "react-router-dom";
import { toast } from "sonner";

interface PreviewLanc {
  data: string;
  tipo: "receita" | "despesa";
  subtipo_receita?: string | null;
  subtipo_despesa?: string | null;
  descricao: string;
  categoria: string;
  cliente_nome: string | null;
  valor: number;
  forma_pagamento: string;
  status: string;
  sigilo: boolean;
  reembolsavel: boolean;
}

interface PreviewResp {
  ok: boolean;
  preview: {
    qtd: number;
    primeiros_10: PreviewLanc[];
    totais?: { qtd: number; total_receitas: number; total_despesas: number; saldo: number };
  };
}

function formatBRL(v: number) {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export default function ImportarFinanceiro() {
  const { isAdmin, loading: roleLoading } = useUserRole();
  const [pdfBase64, setPdfBase64] = useState<string | null>(null);
  const [pdfNome, setPdfNome] = useState<string>("");
  const [periodo, setPeriodo] = useState<string>("");
  const [preview, setPreview] = useState<PreviewResp["preview"] | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [resultado, setResultado] = useState<any | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  if (roleLoading) {
    return (
      <ModulePage title="Importar Histórico" description="Processando..." icon={Upload}>
      <PageGuide id="/financeiro/importar" entry={HELP_CONTENT["/financeiro/importar"]} />
        <Loader2 className="w-6 h-6 animate-spin" />
      </ModulePage>
    );
  }

  if (!isAdmin) {
    return <Navigate to="/financeiro" replace />;
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.type !== "application/pdf") {
      toast.error("Apenas arquivos PDF são aceitos");
      return;
    }
    if (f.size > 20 * 1024 * 1024) {
      toast.error("PDF maior que 20MB. Divida em partes ou comprima.");
      return;
    }
    setPdfNome(f.name);
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      // remove prefix data:application/pdf;base64,
      const b64 = result.split(",")[1];
      setPdfBase64(b64);
      // sugestão automática de descrição do período
      if (!periodo) {
        const date = new Date();
        setPeriodo(`Finance Adv — import ${date.toISOString().slice(0, 10)}`);
      }
    };
    reader.onerror = () => toast.error("Falha ao ler PDF");
    reader.readAsDataURL(f);
  }

  async function rodarPreview() {
    if (!pdfBase64) {
      toast.error("Anexe o PDF primeiro");
      return;
    }
    setLoadingPreview(true);
    setErro(null);
    setPreview(null);
    try {
      const { data, error } = await supabase.functions.invoke("import-financeiro-pdf", {
        body: {
          pdf_base64: pdfBase64,
          periodo_descricao: periodo,
          dry_run: true,
        },
      });
      if (error) throw error;
      if (!data?.ok) throw new Error(data?.error || "Resposta inválida");
      setPreview(data.preview);
      toast.success(`Preview pronto: ${data.preview.qtd} lançamentos detectados`);
    } catch (e: any) {
      setErro(e.message || String(e));
      toast.error(`Falha no preview: ${e.message}`);
    } finally {
      setLoadingPreview(false);
    }
  }

  async function confirmarImport() {
    if (!pdfBase64) return;
    setConfirmando(true);
    setErro(null);
    try {
      const { data, error } = await supabase.functions.invoke("import-financeiro-pdf", {
        body: {
          pdf_base64: pdfBase64,
          periodo_descricao: periodo,
          dry_run: false,
        },
      });
      if (error) throw error;
      if (!data?.ok) throw new Error(data?.error || "Resposta inválida");
      setResultado(data);
      toast.success(`Importação concluída: ${data.inserted} lançamentos inseridos`);
    } catch (e: any) {
      setErro(e.message || String(e));
      toast.error(`Falha na importação: ${e.message}`);
    } finally {
      setConfirmando(false);
    }
  }

  return (
    <ModulePage
      title="Importar Histórico Financeiro"
      description="Migre o histórico do sistema antigo (Finance Adv ou similar) carregando o PDF de transações"
      icon={Upload}
    >
      <PageGuide id="/financeiro/importar" entry={HELP_CONTENT["/financeiro/importar"]} />
      <div className="max-w-4xl space-y-6">
        <Alert>
          <FileText className="w-4 h-4" />
          <AlertTitle>Como funciona</AlertTitle>
          <AlertDescription className="text-sm">
            Anexe o PDF do sistema antigo (export de Transações). O sistema processa via IA para
            extrair cada lançamento, classifica por subtipo (honorários iniciais, sucumbência,
            mensalidade, salários, retiradas de sócio, etc.), faz match heurístico com clientes do
            ADVBox e mostra um preview antes de inserir. Lançamentos já importados (origem
            <code className="mx-1 px-1 bg-muted rounded">import_pdf_*</code>) não são duplicados.
          </AlertDescription>
        </Alert>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">1. Anexar PDF</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Arquivo PDF de transações (até 20MB)</Label>
              <Input type="file" accept=".pdf,application/pdf" onChange={handleFile} />
              {pdfNome && (
                <div className="text-xs text-muted-foreground flex items-center gap-2">
                  <FileText className="w-3 h-3" />
                  {pdfNome}
                </div>
              )}
            </div>
            <div className="space-y-2">
              <Label>Descrição do período (vai para origem do lançamento)</Label>
              <Input
                placeholder="Ex: Finance Adv abril 2025 — abril 2026"
                value={periodo}
                onChange={(e) => setPeriodo(e.target.value)}
              />
            </div>
            <Button onClick={rodarPreview} disabled={!pdfBase64 || loadingPreview}>
              {loadingPreview ? (
                <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Processando...</>
              ) : (
                <>Gerar Preview <ArrowRight className="w-4 h-4 ml-2" /></>
              )}
            </Button>
          </CardContent>
        </Card>

        {erro && (
          <Alert variant="destructive">
            <AlertTriangle className="w-4 h-4" />
            <AlertTitle>Erro</AlertTitle>
            <AlertDescription>{erro}</AlertDescription>
          </Alert>
        )}

        {preview && !resultado && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">2. Preview dos lançamentos detectados</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="p-3 rounded bg-muted">
                  <div className="text-xs text-muted-foreground">Total</div>
                  <div className="text-xl font-bold">{preview.qtd}</div>
                </div>
                {preview.totais && (
                  <>
                    <div className="p-3 rounded bg-emerald-100 dark:bg-emerald-950/30">
                      <div className="text-xs text-emerald-700 dark:text-emerald-400">Receitas</div>
                      <div className="text-base font-semibold text-emerald-700 dark:text-emerald-400">
                        {formatBRL(preview.totais.total_receitas)}
                      </div>
                    </div>
                    <div className="p-3 rounded bg-rose-100 dark:bg-rose-950/30">
                      <div className="text-xs text-rose-700 dark:text-rose-400">Despesas</div>
                      <div className="text-base font-semibold text-rose-700 dark:text-rose-400">
                        {formatBRL(preview.totais.total_despesas)}
                      </div>
                    </div>
                    <div className="p-3 rounded bg-muted">
                      <div className="text-xs text-muted-foreground">Saldo</div>
                      <div className={`text-base font-semibold ${preview.totais.saldo >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}`}>
                        {formatBRL(preview.totais.saldo)}
                      </div>
                    </div>
                  </>
                )}
              </div>

              <div>
                <h4 className="text-sm font-semibold mb-2">Primeiros 10 lançamentos:</h4>
                <div className="border rounded overflow-hidden">
                  <table className="w-full text-xs">
                    <thead className="bg-muted">
                      <tr>
                        <th className="text-left p-2">Data</th>
                        <th className="text-left p-2">Tipo</th>
                        <th className="text-left p-2">Descrição</th>
                        <th className="text-left p-2">Cliente</th>
                        <th className="text-right p-2">Valor</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.primeiros_10.map((l, i) => (
                        <tr key={i} className="border-t">
                          <td className="p-2">{l.data}</td>
                          <td className="p-2">
                            <Badge variant={l.tipo === "receita" ? "default" : "destructive"} className="text-[10px]">
                              {l.tipo}
                              {l.sigilo && " 🔒"}
                            </Badge>
                          </td>
                          <td className="p-2 max-w-[300px] truncate">{l.descricao}</td>
                          <td className="p-2 text-muted-foreground">{l.cliente_nome || "—"}</td>
                          <td className="p-2 text-right font-mono">{formatBRL(l.valor)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <Alert>
                <AlertTriangle className="w-4 h-4" />
                <AlertTitle>Antes de confirmar</AlertTitle>
                <AlertDescription className="text-xs">
                  Confirmar vai inserir os {preview.qtd} lançamentos em fin_lancamentos com origem
                  <code className="mx-1 px-1 bg-muted rounded">import_pdf_{periodo || "..."}</code>.
                  Em caso de erro, os lançamentos podem ser removidos com um único DELETE pela origem.
                  Match heurístico de cliente_advbox_id roda automaticamente.
                </AlertDescription>
              </Alert>

              <Button onClick={confirmarImport} disabled={confirmando} size="lg">
                {confirmando ? (
                  <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Importando...</>
                ) : (
                  <><CheckCircle2 className="w-4 h-4 mr-2" /> Confirmar e Importar {preview.qtd} lançamentos</>
                )}
              </Button>
            </CardContent>
          </Card>
        )}

        {resultado && (
          <Alert>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <AlertTitle>Importação concluída</AlertTitle>
            <AlertDescription>
              <div className="text-sm space-y-1">
                <div>{resultado.inserted} lançamentos inseridos com origem <code>{resultado.origem}</code>.</div>
                <div>Receitas: {formatBRL(resultado.total_receitas)}</div>
                <div>Despesas: {formatBRL(resultado.total_despesas)}</div>
                <div>Saldo: {formatBRL(resultado.saldo)}</div>
                {resultado.errors?.length > 0 && (
                  <div className="text-amber-600 text-xs mt-2">
                    {resultado.errors.length} erros parciais. Veja logs para detalhes.
                  </div>
                )}
              </div>
            </AlertDescription>
          </Alert>
        )}
      </div>
    </ModulePage>
  );
}
