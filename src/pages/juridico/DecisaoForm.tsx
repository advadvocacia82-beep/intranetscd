import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import ModulePage from "@/components/layout/ModulePage";
import { useDecisoesFavoraveis, useDecisaoById } from "@/hooks/useDecisoesFavoraveis";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, Save, Gavel } from "lucide-react";

const AREAS = ["Cível", "Trabalhista", "Tributário", "Penal", "Administrativo", "Previdenciário", "Ambiental", "Consumidor"];
const TIPOS_ACAO = ["Indenizatória", "Revisional", "Execução", "Mandado de Segurança", "Habeas Corpus", "Ação Civil Pública", "Recurso Especial", "Recurso Extraordinário"];
const TRIBUNAIS = ["TJSP", "TJRJ", "TJMG", "TJRS", "TRF1", "TRF2", "TRF3", "TRF4", "TRF5", "TST", "STJ", "STF"];

export default function DecisaoForm() {
  const { id } = useParams<{ id: string }>();
  const isEditing = !!id;
  const navigate = useNavigate();
  const { createDecisao, updateDecisao } = useDecisoesFavoraveis();
  const { data: existing, isLoading: loadingExisting } = useDecisaoById(isEditing ? id : undefined);

  const [form, setForm] = useState({
    titulo: "",
    numero_processo: "",
    area_direito: "",
    tipo_acao: "",
    tribunal: "",
    instancia: "",
    data_decisao: "",
    ementa: "",
    estrategias: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (existing && isEditing) {
      setForm({
        titulo: existing.titulo || "",
        numero_processo: existing.numero_processo || "",
        area_direito: existing.area_direito || "",
        tipo_acao: existing.tipo_acao || "",
        tribunal: existing.tribunal || "",
        instancia: existing.instancia || "",
        data_decisao: existing.data_decisao || "",
        ementa: existing.ementa || "",
        estrategias: existing.estrategias || "",
      });
    }
  }, [existing, isEditing]);

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!form.titulo.trim()) errs.titulo = "Obrigatório";
    if (!form.numero_processo.trim()) errs.numero_processo = "Obrigatório";
    if (!form.area_direito) errs.area_direito = "Obrigatório";
    if (!form.tipo_acao) errs.tipo_acao = "Obrigatório";
    if (!form.tribunal) errs.tribunal = "Obrigatório";
    if (!form.data_decisao) errs.data_decisao = "Obrigatório";
    if (!form.ementa.trim()) errs.ementa = "Obrigatório";
    if (!form.estrategias.trim()) errs.estrategias = "Obrigatório";
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = () => {
    if (!validate()) return;
    if (isEditing) {
      updateDecisao.mutate({ id, ...form }, { onSuccess: () => navigate(`/juridico/decisoes-favoraveis/${id}`) });
    } else {
      createDecisao.mutate(form, { onSuccess: () => navigate("/juridico/decisoes-favoraveis") });
    }
  };

  const setField = (key: string, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: "" }));
  };

  if (isEditing && loadingExisting) {
    return <ModulePage title="Carregando..." description="" icon={Gavel}><p className="text-muted-foreground">Carregando dados...</p></ModulePage>;
  }

  return (
    <ModulePage title={isEditing ? "Editar Decisão" : "Nova Decisão Favorável"} description={isEditing ? form.titulo : "Preencha os dados da decisão"} icon={Gavel}>
      <div className="space-y-6 max-w-3xl">
        <Button variant="outline" onClick={() => navigate(-1)}><ArrowLeft className="mr-2 h-4 w-4" /> Voltar</Button>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className="text-sm font-medium">Título/Assunto *</label>
            <Input value={form.titulo} onChange={(e) => setField("titulo", e.target.value)} placeholder="Ex: Dano moral por negativação indevida" />
            {errors.titulo && <p className="text-xs text-destructive mt-1">{errors.titulo}</p>}
          </div>
          <div>
            <label className="text-sm font-medium">Número do Processo *</label>
            <Input value={form.numero_processo} onChange={(e) => setField("numero_processo", e.target.value)} placeholder="0000000-00.0000.0.00.0000" />
            {errors.numero_processo && <p className="text-xs text-destructive mt-1">{errors.numero_processo}</p>}
          </div>
          <div>
            <label className="text-sm font-medium">Data da Decisão *</label>
            <Input type="date" value={form.data_decisao} onChange={(e) => setField("data_decisao", e.target.value)} />
            {errors.data_decisao && <p className="text-xs text-destructive mt-1">{errors.data_decisao}</p>}
          </div>
          <div>
            <label className="text-sm font-medium">Área do Direito *</label>
            <Select value={form.area_direito} onValueChange={(v) => setField("area_direito", v)}>
              <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
              <SelectContent>{AREAS.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}</SelectContent>
            </Select>
            {errors.area_direito && <p className="text-xs text-destructive mt-1">{errors.area_direito}</p>}
          </div>
          <div>
            <label className="text-sm font-medium">Tipo de Ação *</label>
            <Select value={form.tipo_acao} onValueChange={(v) => setField("tipo_acao", v)}>
              <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
              <SelectContent>{TIPOS_ACAO.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
            </Select>
            {errors.tipo_acao && <p className="text-xs text-destructive mt-1">{errors.tipo_acao}</p>}
          </div>
          <div>
            <label className="text-sm font-medium">Tribunal *</label>
            <Select value={form.tribunal} onValueChange={(v) => setField("tribunal", v)}>
              <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
              <SelectContent>{TRIBUNAIS.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
            </Select>
            {errors.tribunal && <p className="text-xs text-destructive mt-1">{errors.tribunal}</p>}
          </div>
          <div>
            <label className="text-sm font-medium">Instância</label>
            <Input value={form.instancia} onChange={(e) => setField("instancia", e.target.value)} placeholder="Ex: 2ª Instância" />
          </div>
        </div>

        <div>
          <label className="text-sm font-medium">Ementa *</label>
          <Textarea value={form.ementa} onChange={(e) => setField("ementa", e.target.value)} placeholder="Ementa da decisão..." rows={6} />
          {errors.ementa && <p className="text-xs text-destructive mt-1">{errors.ementa}</p>}
        </div>

        <div>
          <label className="text-sm font-medium">Estratégias Utilizadas *</label>
          <Textarea value={form.estrategias} onChange={(e) => setField("estrategias", e.target.value)} placeholder="Descreva as estratégias utilizadas..." rows={6} />
          {errors.estrategias && <p className="text-xs text-destructive mt-1">{errors.estrategias}</p>}
        </div>

        <div className="flex gap-3">
          <Button onClick={handleSubmit} disabled={createDecisao.isPending || updateDecisao.isPending}>
            <Save className="mr-2 h-4 w-4" /> {isEditing ? "Salvar Alterações" : "Salvar Decisão"}
          </Button>
          <Button variant="outline" onClick={() => navigate(-1)}>Cancelar</Button>
        </div>
      </div>
    </ModulePage>
  );
}
