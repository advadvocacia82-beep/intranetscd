import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { ArrowLeft, ClipboardCheck, Save, Plus } from "lucide-react";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCreateCiclo } from "@/hooks/useAvaliacaoDesempenho";
import { toast } from "sonner";

export default function CriarCiclo() {
  const navigate = useNavigate();
  const createCiclo = useCreateCiclo();

  const [form, setForm] = useState({
    nome: "",
    descricao: "",
    periodo_inicio: "",
    periodo_fim: "",
    prazo_autoavaliacao: "",
    prazo_gestor: "",
    prazo_feedback360: "",
    modelo: "padrao_competencias",
    instrucoes: "",
  });

  const update = (field: string, value: string) => setForm((p) => ({ ...p, [field]: value }));

  const handleSubmit = (status: string) => {
    if (!form.nome || !form.periodo_inicio || !form.periodo_fim) {
      toast.error("Preencha nome e período do ciclo.");
      return;
    }
    createCiclo.mutate(
      {
        nome: form.nome,
        descricao: form.descricao || null,
        periodo_inicio: form.periodo_inicio,
        periodo_fim: form.periodo_fim,
        prazo_autoavaliacao: form.prazo_autoavaliacao || null,
        prazo_gestor: form.prazo_gestor || null,
        prazo_feedback360: form.prazo_feedback360 || null,
        modelo: form.modelo,
        instrucoes: form.instrucoes || null,
        status,
      } as any,
      { onSuccess: () => navigate("/rh/avaliacao-desempenho") }
    );
  };

  return (
    <ModulePage
      title="Criar Ciclo de Avaliação"
      icon={ClipboardCheck}
      description="Configure um novo ciclo de avaliação de desempenho"
    >
      <Button variant="outline" size="sm" asChild className="mb-6">
        <Link to="/rh/avaliacao-desempenho">
          <ArrowLeft className="h-4 w-4 mr-2" /> Voltar
        </Link>
      </Button>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Dados do Ciclo</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <Label>Nome do Ciclo *</Label>
              <Input
                value={form.nome}
                onChange={(e) => update("nome", e.target.value)}
                placeholder="Ex: Avaliação Semestral 2026/1"
              />
            </div>
            <div className="md:col-span-2">
              <Label>Descrição</Label>
              <Textarea
                value={form.descricao}
                onChange={(e) => update("descricao", e.target.value)}
                placeholder="Descreva o objetivo deste ciclo..."
                rows={3}
              />
            </div>
            <div>
              <Label>Início do Período *</Label>
              <Input type="date" value={form.periodo_inicio} onChange={(e) => update("periodo_inicio", e.target.value)} />
            </div>
            <div>
              <Label>Fim do Período *</Label>
              <Input type="date" value={form.periodo_fim} onChange={(e) => update("periodo_fim", e.target.value)} />
            </div>
            <div>
              <Label>Prazo Autoavaliação</Label>
              <Input type="date" value={form.prazo_autoavaliacao} onChange={(e) => update("prazo_autoavaliacao", e.target.value)} />
            </div>
            <div>
              <Label>Prazo Avaliação Gestor</Label>
              <Input type="date" value={form.prazo_gestor} onChange={(e) => update("prazo_gestor", e.target.value)} />
            </div>
            <div>
              <Label>Prazo Feedback 360°</Label>
              <Input type="date" value={form.prazo_feedback360} onChange={(e) => update("prazo_feedback360", e.target.value)} />
            </div>
            <div>
              <Label>Modelo de Avaliação</Label>
              <Select value={form.modelo} onValueChange={(v) => update("modelo", v)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="padrao_competencias">Padrão de Competências</SelectItem>
                  <SelectItem value="metas_trimestrais">Metas Trimestrais</SelectItem>
                  <SelectItem value="feedback_360">Feedback 360°</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="md:col-span-2">
              <Label>Instruções Adicionais</Label>
              <Textarea
                value={form.instrucoes}
                onChange={(e) => update("instrucoes", e.target.value)}
                placeholder="Instruções para os participantes..."
                rows={3}
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4">
            <Button variant="outline" onClick={() => handleSubmit("rascunho")} disabled={createCiclo.isPending}>
              <Save className="h-4 w-4 mr-2" /> Salvar Rascunho
            </Button>
            <Button onClick={() => handleSubmit("ativo")} disabled={createCiclo.isPending}>
              <Plus className="h-4 w-4 mr-2" /> Criar Ciclo
            </Button>
          </div>
        </CardContent>
      </Card>
    </ModulePage>
  );
}
