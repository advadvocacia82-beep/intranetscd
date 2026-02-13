import { useState, useEffect } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { ArrowLeft, ClipboardCheck, Save, Send, Plus, Trash2 } from "lucide-react";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useAvaliacaoById, useUpdateAvaliacao, usePDIs, useCreatePDI } from "@/hooks/useAvaliacaoDesempenho";
import { toast } from "sonner";

const SECTIONS = [
  {
    title: "Competências Técnicas",
    questions: [
      "Domínio do conhecimento técnico necessário para a função",
      "Qualidade e precisão do trabalho realizado",
      "Capacidade de resolver problemas complexos",
    ],
  },
  {
    title: "Competências Comportamentais",
    questions: [
      "Comunicação e relacionamento interpessoal",
      "Trabalho em equipe e colaboração",
      "Proatividade e iniciativa",
    ],
  },
  {
    title: "Resultados e Metas",
    questions: [
      "Cumprimento das metas estabelecidas",
      "Produtividade e eficiência",
      "Contribuição para os objetivos da equipe",
    ],
  },
];

const SCALE_LABELS = [
  "Precisa Desenvolver",
  "Abaixo do Esperado",
  "Atende Expectativas",
  "Acima do Esperado",
  "Supera Expectativas",
];

interface Resposta {
  secao: string;
  pergunta: string;
  nota: number;
  comentario: string;
}

export default function ResponderAvaliacao() {
  const { avaliacaoId } = useParams<{ avaliacaoId: string }>();
  const navigate = useNavigate();
  const { data: avaliacao, isLoading } = useAvaliacaoById(avaliacaoId || "");
  const updateAvaliacao = useUpdateAvaliacao();
  const { data: pdis = [] } = usePDIs(avaliacaoId || "");
  const createPDI = useCreatePDI();

  const [respostas, setRespostas] = useState<Resposta[]>([]);
  const [comentarioGeral, setComentarioGeral] = useState("");
  const [novoPDI, setNovoPDI] = useState({ area_melhoria: "", acao_sugerida: "", prazo: "", recursos: "" });

  useEffect(() => {
    if (avaliacao) {
      if (avaliacao.respostas && Array.isArray(avaliacao.respostas) && avaliacao.respostas.length > 0) {
        setRespostas(avaliacao.respostas as Resposta[]);
      } else {
        const initial: Resposta[] = [];
        SECTIONS.forEach((s) => {
          s.questions.forEach((q) => {
            initial.push({ secao: s.title, pergunta: q, nota: 0, comentario: "" });
          });
        });
        setRespostas(initial);
      }
      setComentarioGeral(avaliacao.comentario_geral || "");
    }
  }, [avaliacao]);

  const totalQuestions = respostas.length;
  const answeredQuestions = respostas.filter((r) => r.nota > 0).length;
  const progress = totalQuestions > 0 ? Math.round((answeredQuestions / totalQuestions) * 100) : 0;

  const updateResposta = (idx: number, field: keyof Resposta, value: any) => {
    setRespostas((prev) => prev.map((r, i) => (i === idx ? { ...r, [field]: value } : r)));
  };

  const calcMedia = () => {
    const notas = respostas.filter((r) => r.nota > 0);
    if (notas.length === 0) return null;
    return notas.reduce((s, r) => s + r.nota, 0) / notas.length;
  };

  const handleSalvarRascunho = () => {
    const media = calcMedia();
    updateAvaliacao.mutate({
      id: avaliacaoId!,
      respostas: respostas as any,
      pontuacao_geral: media,
      comentario_geral: comentarioGeral,
      status: "em_andamento",
    });
  };

  const handleEnviar = () => {
    const unanswered = respostas.filter((r) => r.nota === 0);
    if (unanswered.length > 0) {
      toast.error(`Ainda há ${unanswered.length} pergunta(s) sem resposta.`);
      return;
    }
    const media = calcMedia();
    updateAvaliacao.mutate(
      {
        id: avaliacaoId!,
        respostas: respostas as any,
        pontuacao_geral: media,
        comentario_geral: comentarioGeral,
        status: "enviada",
      },
      { onSuccess: () => navigate("/rh/avaliacao-desempenho") }
    );
  };

  const handleAddPDI = () => {
    if (!novoPDI.area_melhoria || !novoPDI.acao_sugerida) {
      toast.error("Preencha a área de melhoria e ação sugerida.");
      return;
    }
    createPDI.mutate({
      avaliacao_id: avaliacaoId!,
      area_melhoria: novoPDI.area_melhoria,
      acao_sugerida: novoPDI.acao_sugerida,
      prazo: novoPDI.prazo || null,
      recursos: novoPDI.recursos || null,
    });
    setNovoPDI({ area_melhoria: "", acao_sugerida: "", prazo: "", recursos: "" });
  };

  const isReadOnly = avaliacao?.status === "enviada" || avaliacao?.status === "concluido";

  if (isLoading) {
    return (
      <ModulePage title="Carregando..." icon={ClipboardCheck} description="">
        <p className="text-center text-muted-foreground py-12">Carregando avaliação...</p>
      </ModulePage>
    );
  }

  if (!avaliacao) {
    return (
      <ModulePage title="Avaliação não encontrada" icon={ClipboardCheck} description="">
        <p className="text-center text-muted-foreground py-12">A avaliação não foi encontrada.</p>
      </ModulePage>
    );
  }

  let globalIdx = 0;

  return (
    <ModulePage
      title={`${avaliacao.tipo.replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase())}`}
      icon={ClipboardCheck}
      description={isReadOnly ? "Visualização da avaliação enviada" : "Preencha todas as seções abaixo"}
    >
      <div className="flex items-center gap-2 mb-6">
        <Button variant="outline" size="sm" asChild>
          <Link to="/rh/avaliacao-desempenho">
            <ArrowLeft className="h-4 w-4 mr-2" /> Voltar
          </Link>
        </Button>
      </div>

      {/* Progress */}
      <Card className="mb-6">
        <CardContent className="pt-6">
          <div className="flex justify-between text-sm mb-2">
            <span>Progresso</span>
            <span className="font-medium">{answeredQuestions}/{totalQuestions} ({progress}%)</span>
          </div>
          <Progress value={progress} className="h-2" />
        </CardContent>
      </Card>

      {/* Sections */}
      <div className="space-y-6">
        {SECTIONS.map((section) => (
          <Card key={section.title}>
            <CardHeader>
              <CardTitle className="text-base">{section.title}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {section.questions.map((q) => {
                const idx = globalIdx++;
                const resp = respostas[idx];
                if (!resp) return null;
                return (
                  <div key={q} className="space-y-3 pb-4 border-b last:border-0 last:pb-0">
                    <Label className="text-sm font-medium">{q}</Label>
                    <RadioGroup
                      value={resp.nota ? String(resp.nota) : ""}
                      onValueChange={(v) => updateResposta(idx, "nota", parseInt(v))}
                      className="flex flex-wrap gap-3"
                      disabled={isReadOnly}
                    >
                      {SCALE_LABELS.map((label, i) => (
                        <div key={i} className="flex items-center gap-1.5">
                          <RadioGroupItem value={String(i + 1)} id={`q${idx}-${i}`} />
                          <Label htmlFor={`q${idx}-${i}`} className="text-xs cursor-pointer">
                            {i + 1} - {label}
                          </Label>
                        </div>
                      ))}
                    </RadioGroup>
                    <Textarea
                      placeholder="Comentário (opcional)"
                      value={resp.comentario}
                      onChange={(e) => updateResposta(idx, "comentario", e.target.value)}
                      className="text-sm"
                      rows={2}
                      disabled={isReadOnly}
                    />
                  </div>
                );
              })}
            </CardContent>
          </Card>
        ))}

        {/* Comentário Geral */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Comentário Geral</CardTitle>
          </CardHeader>
          <CardContent>
            <Textarea
              placeholder="Considerações gerais sobre o avaliado..."
              value={comentarioGeral}
              onChange={(e) => setComentarioGeral(e.target.value)}
              rows={4}
              disabled={isReadOnly}
            />
          </CardContent>
        </Card>

        {/* PDI */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Plano de Desenvolvimento Individual (PDI)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {pdis.length > 0 && (
              <div className="space-y-2">
                {pdis.map((pdi) => (
                  <div key={pdi.id} className="flex items-start gap-3 p-3 bg-muted/50 rounded-md text-sm">
                    <div className="flex-1">
                      <p className="font-medium">{pdi.area_melhoria}</p>
                      <p className="text-muted-foreground">{pdi.acao_sugerida}</p>
                      {pdi.prazo && <p className="text-xs text-muted-foreground">Prazo: {pdi.prazo}</p>}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {!isReadOnly && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs">Área de Melhoria</Label>
                  <Input
                    value={novoPDI.area_melhoria}
                    onChange={(e) => setNovoPDI((p) => ({ ...p, area_melhoria: e.target.value }))}
                    placeholder="Ex: Comunicação"
                  />
                </div>
                <div>
                  <Label className="text-xs">Ação Sugerida</Label>
                  <Input
                    value={novoPDI.acao_sugerida}
                    onChange={(e) => setNovoPDI((p) => ({ ...p, acao_sugerida: e.target.value }))}
                    placeholder="Ex: Participar de treinamento"
                  />
                </div>
                <div>
                  <Label className="text-xs">Prazo</Label>
                  <Input
                    type="date"
                    value={novoPDI.prazo}
                    onChange={(e) => setNovoPDI((p) => ({ ...p, prazo: e.target.value }))}
                  />
                </div>
                <div>
                  <Label className="text-xs">Recursos Necessários</Label>
                  <Input
                    value={novoPDI.recursos}
                    onChange={(e) => setNovoPDI((p) => ({ ...p, recursos: e.target.value }))}
                    placeholder="Ex: Curso online"
                  />
                </div>
                <div className="md:col-span-2">
                  <Button variant="outline" size="sm" onClick={handleAddPDI}>
                    <Plus className="h-4 w-4 mr-2" /> Adicionar PDI
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Actions */}
        {!isReadOnly && (
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={handleSalvarRascunho} disabled={updateAvaliacao.isPending}>
              <Save className="h-4 w-4 mr-2" /> Salvar Rascunho
            </Button>
            <Button onClick={handleEnviar} disabled={updateAvaliacao.isPending}>
              <Send className="h-4 w-4 mr-2" /> Enviar Avaliação
            </Button>
          </div>
        )}
      </div>
    </ModulePage>
  );
}
