import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Download, Star } from "lucide-react";
import { format } from "date-fns";

type Resposta = {
  id: string;
  formulario_id: string;
  nome_cliente: string | null;
  nota_media: number | null;
  respostas: Record<string, string | number>;
  created_at: string;
};

type Pergunta = {
  id: string;
  formulario_id: string;
  tipo: string;
  titulo: string;
};

function rotuloResposta(p: Pergunta | undefined, valor: string | number) {
  if (p?.tipo === "estrelas") return `${valor}★`;
  if (p?.tipo === "sim_nao") {
    return valor === "sim" ? "Sim" : valor === "nao" ? "Não" : "Parcialmente";
  }
  return String(valor);
}

export default function AbaAvaliacaoRespostas() {
  const [formularioId, setFormularioId] = useState("__all__");

  const { data: formularios = [] } = useQuery({
    queryKey: ["avaliacao-formularios-lista"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("avaliacao_formularios")
        .select("id, titulo")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const { data: perguntas = [] } = useQuery({
    queryKey: ["avaliacao-todas-perguntas"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("avaliacao_perguntas")
        .select("id, formulario_id, tipo, titulo");
      if (error) throw error;
      return data as Pergunta[];
    },
  });

  const { data: respostas = [], isLoading } = useQuery({
    queryKey: ["avaliacao-respostas", formularioId],
    queryFn: async () => {
      let q = supabase
        .from("avaliacao_respostas")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(500);
      if (formularioId !== "__all__") q = q.eq("formulario_id", formularioId);
      const { data, error } = await q;
      if (error) throw error;
      return data as Resposta[];
    },
  });

  const perguntasPorId = useMemo(() => new Map(perguntas.map((p) => [p.id, p])), [perguntas]);
  const formPorId = useMemo(() => new Map(formularios.map((f) => [f.id, f.titulo])), [formularios]);

  function exportarCsv() {
    const linhas = [["Data", "Cliente", "Formulário", "Nota média", "Pergunta", "Resposta"]];
    for (const r of respostas) {
      const data = format(new Date(r.created_at), "dd/MM/yyyy HH:mm");
      const form = formPorId.get(r.formulario_id) ?? "";
      const nome = r.nome_cliente ?? "";
      const entradas = Object.entries(r.respostas ?? {});
      if (!entradas.length) {
        linhas.push([data, nome, form, String(r.nota_media ?? ""), "", ""]);
        continue;
      }
      for (const [pid, valor] of entradas) {
        const p = perguntasPorId.get(pid);
        linhas.push([data, nome, form, String(r.nota_media ?? ""), p?.titulo ?? "", rotuloResposta(p, valor)]);
      }
    }
    const csv = linhas
      .map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";"))
      .join("\n");
    const blob = new Blob([`﻿${csv}`], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `avaliacoes-${format(new Date(), "yyyy-MM-dd")}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Select value={formularioId} onValueChange={setFormularioId}>
          <SelectTrigger className="w-[240px]">
            <SelectValue placeholder="Todos os formulários" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">Todos os formulários</SelectItem>
            {formularios.map((f) => (
              <SelectItem key={f.id} value={f.id}>
                {f.titulo}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="outline" onClick={exportarCsv} disabled={!respostas.length}>
          <Download className="mr-2 h-4 w-4" />
          Exportar CSV
        </Button>
      </div>

      {isLoading ? (
        <p className="py-10 text-center text-sm text-muted-foreground">Carregando…</p>
      ) : respostas.length === 0 ? (
        <Card className="rounded-2xl">
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            Nenhuma resposta recebida ainda. Compartilhe o link público do formulário para começar.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {respostas.map((r) => (
            <Card key={r.id} className="rounded-2xl">
              <CardContent className="space-y-3 p-5">
                <div className="flex flex-wrap items-center gap-2">
                  {r.nota_media != null && (
                    <Badge className="gap-1">
                      <Star className="h-3 w-3 fill-current" />
                      {Number(r.nota_media).toFixed(1)}
                    </Badge>
                  )}
                  {r.nome_cliente && <span className="text-sm font-semibold">{r.nome_cliente}</span>}
                  <span className="text-sm font-medium text-muted-foreground">{formPorId.get(r.formulario_id)}</span>
                  <span className="ml-auto text-xs text-muted-foreground">
                    {format(new Date(r.created_at), "dd/MM/yyyy 'às' HH:mm")}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {Object.entries(r.respostas ?? {}).map(([pid, valor]) => {
                    const p = perguntasPorId.get(pid);
                    if (!p) return null;
                    return (
                      <p key={pid} className="text-sm">
                        <span className="text-muted-foreground">{p.titulo}: </span>
                        <span className="font-medium">{rotuloResposta(p, valor)}</span>
                      </p>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
