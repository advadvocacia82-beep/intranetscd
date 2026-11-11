import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Loader2, Plus, Star, Trash2 } from "lucide-react";
import type { AvaliacaoFormulario } from "./AbaAvaliacaoFormularios";

type PerguntaEdit = {
  id?: string;
  tipo: "estrelas" | "sim_nao" | "multipla" | "texto";
  titulo: string;
  obrigatoria: boolean;
  opcoes: string[];
};

const TIPOS = [
  { v: "estrelas", label: "1 a 5 estrelas" },
  { v: "sim_nao", label: "Sim / Parcialmente / Não" },
  { v: "multipla", label: "Múltipla escolha" },
  { v: "texto", label: "Texto livre" },
];

const PERGUNTA_VAZIA: PerguntaEdit = { tipo: "estrelas", titulo: "", obrigatoria: false, opcoes: [] };

export default function EditorAvaliacaoDialog({
  aberto,
  onFechar,
  formulario,
  onSalvo,
}: {
  aberto: boolean;
  onFechar: () => void;
  formulario: AvaliacaoFormulario | null;
  onSalvo: () => void;
}) {
  const queryClient = useQueryClient();
  const [titulo, setTitulo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [cor, setCor] = useState("#1e40af");
  const [perguntas, setPerguntas] = useState<PerguntaEdit[]>([]);

  const { data: perguntasExistentes } = useQuery({
    queryKey: ["avaliacao-perguntas", formulario?.id],
    enabled: aberto && !!formulario,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("avaliacao_perguntas")
        .select("*")
        .eq("formulario_id", formulario!.id)
        .order("ordem");
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    if (!aberto) return;
    setTitulo(formulario?.titulo ?? "");
    setDescricao(formulario?.descricao ?? "");
    setCor(formulario?.cor_primaria ?? "#1e40af");
    if (formulario && perguntasExistentes) {
      setPerguntas(
        perguntasExistentes.map((p) => ({
          id: p.id,
          tipo: p.tipo as PerguntaEdit["tipo"],
          titulo: p.titulo,
          obrigatoria: p.obrigatoria,
          opcoes: Array.isArray(p.opcoes) ? (p.opcoes as string[]) : [],
        })),
      );
    } else if (!formulario) {
      setPerguntas([
        { tipo: "estrelas", titulo: "Como você avalia nosso atendimento?", obrigatoria: true, opcoes: [] },
        {
          tipo: "sim_nao",
          titulo: "O serviço atendeu às suas expectativas?",
          obrigatoria: true,
          opcoes: [],
        },
        {
          tipo: "estrelas",
          titulo: "Como você avalia a qualidade do serviço?",
          obrigatoria: true,
          opcoes: [],
        },
        { tipo: "texto", titulo: "O que podemos melhorar?", obrigatoria: false, opcoes: [] },
        {
          tipo: "texto",
          titulo: "Gostaria de deixar algum comentário sobre sua experiência?",
          obrigatoria: false,
          opcoes: [],
        },
      ]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto, formulario, perguntasExistentes]);

  function mover(i: number, dir: -1 | 1) {
    setPerguntas((ps) => {
      const copia = [...ps];
      const j = i + dir;
      if (j < 0 || j >= copia.length) return copia;
      [copia[i], copia[j]] = [copia[j], copia[i]];
      return copia;
    });
  }

  const salvar = useMutation({
    mutationFn: async (publicar: boolean) => {
      if (!titulo.trim()) throw new Error("Informe o título do formulário.");
      const validas = perguntas.filter((p) => p.titulo.trim());
      if (!validas.length) throw new Error("Adicione pelo menos uma pergunta.");
      for (const p of validas) {
        if (p.tipo === "multipla" && p.opcoes.filter((o) => o.trim()).length < 2) {
          throw new Error(`A pergunta "${p.titulo}" precisa de pelo menos 2 opções.`);
        }
      }

      let formId = formulario?.id;
      if (formId) {
        const { error } = await supabase
          .from("avaliacao_formularios")
          .update({
            titulo: titulo.trim(),
            descricao: descricao.trim() || null,
            cor_primaria: cor,
            publicado: publicar ? true : formulario!.publicado,
            updated_at: new Date().toISOString(),
          })
          .eq("id", formId);
        if (error) throw error;
        const { error: delErr } = await supabase
          .from("avaliacao_perguntas")
          .delete()
          .eq("formulario_id", formId);
        if (delErr) throw delErr;
      } else {
        const { data, error } = await supabase
          .from("avaliacao_formularios")
          .insert({
            titulo: titulo.trim(),
            descricao: descricao.trim() || null,
            cor_primaria: cor,
            publicado: publicar,
          })
          .select("id")
          .single();
        if (error) throw error;
        formId = data.id;
      }

      const { error: insErr } = await supabase.from("avaliacao_perguntas").insert(
        validas.map((p, i) => ({
          formulario_id: formId!,
          ordem: i,
          tipo: p.tipo,
          titulo: p.titulo.trim(),
          obrigatoria: p.obrigatoria,
          opcoes: p.tipo === "multipla" ? p.opcoes.filter((o) => o.trim()) : [],
        })),
      );
      if (insErr) throw insErr;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["avaliacao-perguntas"] });
      onSalvo();
      onFechar();
      toast.success("Formulário salvo.");
    },
    onError: (e: Error) => toast.error(e.message || "Não foi possível salvar."),
  });

  return (
    <Dialog open={aberto} onOpenChange={(v) => !v && onFechar()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{formulario ? "Editar formulário" : "Novo formulário de avaliação"}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
            <div className="space-y-1.5">
              <Label>Título</Label>
              <Input
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder="Conte-nos sobre sua experiência!"
                maxLength={120}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Cor</Label>
              <Input
                type="color"
                value={cor}
                onChange={(e) => setCor(e.target.value)}
                className="h-10 w-full cursor-pointer p-1"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Descrição</Label>
            <Textarea
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Sua opinião é muito importante para continuarmos melhorando."
              maxLength={300}
            />
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label className="text-base">Perguntas</Label>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setPerguntas((ps) => [...ps, { ...PERGUNTA_VAZIA }])}
              >
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                Adicionar pergunta
              </Button>
            </div>

            {perguntas.map((p, i) => (
              <div key={i} className="space-y-3 rounded-xl border p-4">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-muted text-xs font-bold">
                    {i + 1}
                  </span>
                  <Select
                    value={p.tipo}
                    onValueChange={(v) =>
                      setPerguntas((ps) =>
                        ps.map((x, xi) => (xi === i ? { ...x, tipo: v as PerguntaEdit["tipo"] } : x)),
                      )
                    }
                  >
                    <SelectTrigger className="w-[220px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TIPOS.map((t) => (
                        <SelectItem key={t.v} value={t.v}>
                          {t.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <div className="ml-auto flex items-center gap-1">
                    <Button size="icon" variant="ghost" onClick={() => mover(i, -1)} disabled={i === 0}>
                      <ArrowUp className="h-4 w-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => mover(i, 1)}
                      disabled={i === perguntas.length - 1}
                    >
                      <ArrowDown className="h-4 w-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="text-destructive"
                      onClick={() => setPerguntas((ps) => ps.filter((_, xi) => xi !== i))}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                <Input
                  value={p.titulo}
                  onChange={(e) =>
                    setPerguntas((ps) => ps.map((x, xi) => (xi === i ? { ...x, titulo: e.target.value } : x)))
                  }
                  placeholder="Texto da pergunta"
                  maxLength={200}
                />

                {p.tipo === "multipla" && (
                  <div className="space-y-1.5">
                    <Label className="text-xs text-muted-foreground">Opções (uma por linha)</Label>
                    <Textarea
                      value={p.opcoes.join("\n")}
                      onChange={(e) =>
                        setPerguntas((ps) =>
                          ps.map((x, xi) => (xi === i ? { ...x, opcoes: e.target.value.split("\n") } : x)),
                        )
                      }
                      placeholder={"Excelente\nBom\nRegular\nRuim"}
                      className="min-h-[80px]"
                    />
                  </div>
                )}

                {p.tipo === "estrelas" && (
                  <div className="flex items-center gap-1 text-amber-400">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star key={n} className="h-4 w-4 fill-current" />
                    ))}
                    <span className="ml-2 text-xs text-muted-foreground">O cliente escolhe de 1 a 5</span>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <Switch
                    checked={p.obrigatoria}
                    onCheckedChange={(v) =>
                      setPerguntas((ps) => ps.map((x, xi) => (xi === i ? { ...x, obrigatoria: v } : x)))
                    }
                  />
                  <Label className="text-sm font-normal">Obrigatória</Label>
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 border-t pt-4">
            <Button variant="outline" onClick={onFechar}>
              Cancelar
            </Button>
            <Button variant="secondary" disabled={salvar.isPending} onClick={() => salvar.mutate(false)}>
              {salvar.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Salvar rascunho
            </Button>
            <Button disabled={salvar.isPending} onClick={() => salvar.mutate(true)}>
              {salvar.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Publicar
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
