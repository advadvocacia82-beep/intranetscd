import { useState } from "react";
import { Calculator, Download, FileSpreadsheet, FileText, Loader2, History } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAuth } from "@/hooks/useAuth";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

const tiposDados = [
  { id: "receitas", label: "Receitas / Honorários" },
  { id: "despesas", label: "Despesas" },
  { id: "impostos", label: "Impostos e Tributos" },
  { id: "folha", label: "Folha de Pagamento" },
  { id: "provisoes", label: "Provisões" },
];

export default function Contabilidade() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [periodoInicio, setPeriodoInicio] = useState("");
  const [periodoFim, setPeriodoFim] = useState("");
  const [formato, setFormato] = useState("csv");
  const [tiposSelecionados, setTiposSelecionados] = useState<string[]>(["receitas", "despesas"]);
  const [gerando, setGerando] = useState(false);

  const exportacoes = useQuery({
    queryKey: ["exportacoes-contabeis"],
    queryFn: async () => {
      const { data, error } = await supabase.from("exportacoes_contabeis" as any).select("*").order("created_at", { ascending: false }).limit(20);
      if (error) throw error;
      return (data || []) as any[];
    },
    enabled: !!user,
  });

  const toggleTipo = (id: string) => {
    setTiposSelecionados((prev) => prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]);
  };

  const handleExportar = async () => {
    if (!periodoInicio || !periodoFim) { toast.error("Selecione o período"); return; }
    if (tiposSelecionados.length === 0) { toast.error("Selecione pelo menos um tipo de dado"); return; }

    setGerando(true);
    try {
      // Busca dados financeiros do período
      const { data: contas, error } = await supabase
        .from("contas_financeiras")
        .select("*")
        .gte("data_vencimento", periodoInicio)
        .lte("data_vencimento", periodoFim)
        .order("data_vencimento", { ascending: true });

      if (error) throw error;

      const filtradas = (contas || []).filter((c) => {
        if (tiposSelecionados.includes("receitas") && c.tipo === "receita") return true;
        if (tiposSelecionados.includes("despesas") && c.tipo === "despesa") return true;
        return false;
      });

      // Gera CSV
      if (formato === "csv") {
        const headers = ["Descrição", "Tipo", "Valor", "Vencimento", "Pagamento", "Status", "Cliente/Fornecedor"];
        const rows = filtradas.map((c) => [
          c.descricao, c.tipo, c.valor, c.data_vencimento, c.data_pagamento || "", c.status, c.cliente_fornecedor || ""
        ]);
        const csvContent = [headers.join(";"), ...rows.map((r) => r.join(";"))].join("\n");
        const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `exportacao_contabil_${periodoInicio}_${periodoFim}.csv`;
        a.click();
        URL.revokeObjectURL(url);
      } else {
        // JSON
        const blob = new Blob([JSON.stringify(filtradas, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `exportacao_contabil_${periodoInicio}_${periodoFim}.json`;
        a.click();
        URL.revokeObjectURL(url);
      }

      // Registra exportação
      await supabase.from("exportacoes_contabeis" as any).insert({
        periodo_inicio: periodoInicio,
        periodo_fim: periodoFim,
        tipos_dados: tiposSelecionados,
        formato,
        created_by: user?.id,
      } as any);

      qc.invalidateQueries({ queryKey: ["exportacoes-contabeis"] });
      toast.success(`Exportação ${formato.toUpperCase()} gerada com sucesso! ${filtradas.length} registros.`);
    } catch (e: any) {
      toast.error(e.message || "Erro ao exportar");
    } finally {
      setGerando(false);
    }
  };

  const hist = exportacoes.data || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
          <Calculator className="w-7 h-7 text-primary" />
          Integração Contábil
        </h1>
        <p className="text-sm text-muted-foreground mt-1">Exportação de dados financeiros para sistemas contábeis externos</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Formulário de exportação */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Exportar Dados Financeiros</CardTitle>
            <CardDescription>Selecione o período e os tipos de dados para gerar a exportação</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Data Início</Label>
                <Input type="date" value={periodoInicio} onChange={(e) => setPeriodoInicio(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Data Fim</Label>
                <Input type="date" value={periodoFim} onChange={(e) => setPeriodoFim(e.target.value)} />
              </div>
            </div>

            <div className="space-y-3">
              <Label>Tipos de Dados</Label>
              {tiposDados.map((tipo) => (
                <div key={tipo.id} className="flex items-center gap-2">
                  <Checkbox id={tipo.id} checked={tiposSelecionados.includes(tipo.id)} onCheckedChange={() => toggleTipo(tipo.id)} />
                  <label htmlFor={tipo.id} className="text-sm cursor-pointer">{tipo.label}</label>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <Label>Formato</Label>
              <Select value={formato} onValueChange={setFormato}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="csv">CSV (Excel/Planilhas)</SelectItem>
                  <SelectItem value="json">JSON (Sistemas)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Button onClick={handleExportar} className="w-full" disabled={gerando}>
              {gerando ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Download className="w-4 h-4 mr-2" />}
              {gerando ? "Gerando..." : "Gerar Exportação"}
            </Button>
          </CardContent>
        </Card>

        {/* Histórico */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2"><History className="w-4 h-4" />Histórico de Exportações</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Período</TableHead>
                  <TableHead>Formato</TableHead>
                  <TableHead>Dados</TableHead>
                  <TableHead className="text-right">Data</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {hist.length === 0 ? (
                  <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground py-8">Nenhuma exportação realizada</TableCell></TableRow>
                ) : hist.map((exp: any) => (
                  <TableRow key={exp.id}>
                    <TableCell className="text-xs">{exp.periodo_inicio} a {exp.periodo_fim}</TableCell>
                    <TableCell><Badge variant="outline" className="text-[10px] uppercase">{exp.formato}</Badge></TableCell>
                    <TableCell className="text-xs">{(exp.tipos_dados || []).length} tipos</TableCell>
                    <TableCell className="text-xs text-right">{format(new Date(exp.created_at), "dd/MM/yy HH:mm", { locale: ptBR })}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
