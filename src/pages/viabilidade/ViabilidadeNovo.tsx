import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  ArrowLeft, Brain, Mic, Square, Loader2, Upload, X, FileText, Save,
  CheckCircle, XCircle, AlertTriangle, CalendarIcon,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import MarkdownRenderer from "@/components/ia/MarkdownRenderer";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useViabilidade } from "@/hooks/useViabilidade";
import { toast } from "@/hooks/use-toast";
import { maskCPF, maskPhone } from "@/lib/masks";

const tiposAcao = [
  "Cível", "Trabalhista", "Previdenciário", "Tributário",
  "Consumidor", "Bancário", "Família", "Autismo / LBI",
  "Aposentadoria por Invalidez", "Auxílio-Doença", "BPC/LOAS",
];

const recCfg: Record<string, { label: string; icon: typeof CheckCircle; className: string }> = {
  viavel: { label: "Viável", icon: CheckCircle, className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30" },
  inviavel: { label: "Inviável", icon: XCircle, className: "bg-red-500/15 text-red-700 dark:text-red-400 border-red-500/30" },
  necessita_mais_dados: { label: "Necessita Mais Dados", icon: AlertTriangle, className: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30" },
};

export default function ViabilidadeNovo() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { create } = useViabilidade();

  // Form
  const [nome, setNome] = useState("");
  const [cpf, setCpf] = useState("");
  const [dataNascimento, setDataNascimento] = useState<Date | undefined>();
  const [telefone, setTelefone] = useState("");
  const [email, setEmail] = useState("");
  const [endereco, setEndereco] = useState("");
  const [tipoPessoa, setTipoPessoa] = useState("fisica");
  const [rg, setRg] = useState("");
  const [profissao, setProfissao] = useState("");
  const [estadoCivil, setEstadoCivil] = useState("");
  const [comoConheceu, setComoConheceu] = useState("");
  const [tipoAcao, setTipoAcao] = useState("");
  const [descricaoCaso, setDescricaoCaso] = useState("");
  const [arquivos, setArquivos] = useState<File[]>([]);

  // Audio
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // AI
  const [analyzing, setAnalyzing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [parecer, setParecer] = useState("");
  const [recomendacao, setRecomendacao] = useState<string>("");
  const [titulo, setTitulo] = useState("");
  const [modeloUsado, setModeloUsado] = useState("");
  const [saving, setSaving] = useState(false);

  // ── Audio recording ──
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream, { mimeType: "audio/webm" });
      mediaRecorderRef.current = mr;
      audioChunksRef.current = [];
      mr.ondataavailable = (e) => e.data.size > 0 && audioChunksRef.current.push(e.data);
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: "audio/webm" });
        await transcribe(blob);
      };
      mr.start();
      setIsRecording(true);
    } catch (err) {
      console.error(err);
      toast({ title: "Erro", description: "Não foi possível acessar o microfone.", variant: "destructive" });
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const transcribe = async (blob: Blob) => {
    setIsTranscribing(true);
    try {
      const reader = new FileReader();
      const base64 = await new Promise<string>((resolve, reject) => {
        reader.onloadend = () => resolve((reader.result as string).split(",")[1]);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      const { data, error } = await supabase.functions.invoke("voice-to-text", {
        body: { audio: base64, mimeType: "audio/webm" },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      if (data?.text) {
        setDescricaoCaso((prev) => (prev ? `${prev}\n${data.text}` : data.text));
        toast({ title: "Áudio transcrito!", description: "Texto adicionado à descrição." });
      }
    } catch (err: any) {
      console.error(err);
      toast({ title: "Erro", description: err.message || "Erro ao transcrever áudio.", variant: "destructive" });
    } finally {
      setIsTranscribing(false);
    }
  };

  // ── Files ──
  const onFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) setArquivos((p) => [...p, ...Array.from(e.target.files!)]);
  };
  const removeFile = (i: number) => setArquivos((p) => p.filter((_, idx) => idx !== i));

  // ── Analyze ──
  const handleAnalyze = async () => {
    if (!nome.trim() || !tipoAcao || !descricaoCaso.trim()) {
      toast({ title: "Atenção", description: "Preencha Nome, Tipo de Ação e Descrição do Caso.", variant: "destructive" });
      return;
    }
    setAnalyzing(true);
    setProgress(10);
    setParecer("");
    setRecomendacao("");
    const interval = setInterval(() => setProgress((p) => Math.min(p + 8, 90)), 600);
    try {
      const { data, error } = await supabase.functions.invoke("analyze-viability", {
        body: {
          nome,
          cpf,
          tipo_acao: tipoAcao,
          descricao_caso: descricaoCaso,
          data_nascimento: dataNascimento ? format(dataNascimento, "dd/MM/yyyy") : null,
          telefone,
          email,
          endereco,
          profissao,
          estado_civil: estadoCivil,
        },
      });
      clearInterval(interval);
      setProgress(100);
      if (error) throw error;
      if (data?.error) {
        toast({ title: "Erro", description: data.error, variant: "destructive" });
        return;
      }
      setParecer(data.parecer);
      setRecomendacao(data.recomendacao);
      setTitulo(data.titulo || "");
      setModeloUsado(data.modelo_usado || "");
      toast({ title: "Análise concluída!", description: `Recomendação: ${recCfg[data.recomendacao]?.label || data.recomendacao}` });
    } catch (err: any) {
      clearInterval(interval);
      console.error(err);
      toast({ title: "Erro", description: err.message || "Erro na análise.", variant: "destructive" });
    } finally {
      setAnalyzing(false);
      setTimeout(() => setProgress(0), 1500);
    }
  };

  // ── Save ──
  const handleSave = async () => {
    if (!nome.trim() || !cpf.trim()) {
      toast({ title: "Atenção", description: "Nome e CPF são obrigatórios.", variant: "destructive" });
      return;
    }
    if (!user) return;
    setSaving(true);
    try {
      const docPaths: string[] = [];
      for (const file of arquivos) {
        const path = `${user.id}/${Date.now()}_${file.name}`;
        const { error: upErr } = await supabase.storage.from("viabilidade-docs").upload(path, file);
        if (upErr) console.error("Upload error:", upErr);
        else docPaths.push(path);
      }
      const status = parecer ? (recomendacao === "viavel" ? "viavel" : recomendacao === "inviavel" ? "inviavel" : "em_analise") : "pendente";
      const created = await create({
        nome,
        cpf,
        data_nascimento: dataNascimento ? format(dataNascimento, "yyyy-MM-dd") : null,
        telefone: telefone || null,
        email: email || null,
        endereco: endereco || null,
        tipo_pessoa: tipoPessoa,
        rg: rg || null,
        profissao: profissao || null,
        estado_civil: estadoCivil || null,
        como_conheceu: comoConheceu || null,
        tipo_acao: tipoAcao || null,
        descricao_caso: descricaoCaso || null,
        titulo: titulo || tipoAcao || null,
        status: status as any,
        parecer_viabilidade: parecer || null,
        recomendacao: (recomendacao || null) as any,
        modelo_usado: modeloUsado || null,
        analise_realizada_em: parecer ? new Date().toISOString() : null,
        documentos: docPaths,
      });
      if (created) {
        toast({ title: "Salvo!", description: "Análise registrada com sucesso." });
        navigate("/viabilidade");
      }
    } catch (err: any) {
      console.error(err);
      toast({ title: "Erro", description: err.message || "Erro ao salvar.", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const RecBadge = recomendacao && recCfg[recomendacao] ? recCfg[recomendacao] : null;

  return (
    <div className="space-y-6 p-4 md:p-6 max-w-5xl mx-auto">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate("/viabilidade")}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold text-foreground">Nova Análise de Viabilidade</h1>
          <p className="text-sm text-muted-foreground">Preencha os dados e gere o parecer com IA</p>
        </div>
      </div>

      {/* Cliente */}
      <Card>
        <CardHeader><CardTitle className="text-lg">Dados do Cliente</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label>Nome Completo *</Label>
              <Input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome completo" />
            </div>
            <div>
              <Label>CPF *</Label>
              <Input value={cpf} onChange={(e) => setCpf(maskCPF(e.target.value))} maxLength={14} placeholder="000.000.000-00" />
            </div>
            <div>
              <Label>Data de Nascimento</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !dataNascimento && "text-muted-foreground")}>
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {dataNascimento ? format(dataNascimento, "dd/MM/yyyy", { locale: ptBR }) : "Selecionar"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar mode="single" selected={dataNascimento} onSelect={setDataNascimento}
                    disabled={(d) => d > new Date() || d < new Date("1900-01-01")} initialFocus />
                </PopoverContent>
              </Popover>
            </div>
            <div>
              <Label>Telefone</Label>
              <Input value={telefone} onChange={(e) => setTelefone(maskPhone(e.target.value))} maxLength={15} placeholder="(00) 00000-0000" />
            </div>
            <div>
              <Label>Email</Label>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@exemplo.com" />
            </div>
            <div>
              <Label>Endereço</Label>
              <Input value={endereco} onChange={(e) => setEndereco(e.target.value)} placeholder="Rua, nº, bairro, cidade, UF" />
            </div>
          </div>

          <div className="border-t pt-4 mt-2">
            <p className="text-sm font-medium text-muted-foreground mb-3">Campos adicionais</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>Tipo de Pessoa</Label>
                <Select value={tipoPessoa} onValueChange={setTipoPessoa}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="fisica">Pessoa Física</SelectItem>
                    <SelectItem value="juridica">Pessoa Jurídica</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>RG</Label>
                <Input value={rg} onChange={(e) => setRg(e.target.value)} />
              </div>
              <div>
                <Label>Profissão</Label>
                <Input value={profissao} onChange={(e) => setProfissao(e.target.value)} />
              </div>
              <div>
                <Label>Estado Civil</Label>
                <Select value={estadoCivil} onValueChange={setEstadoCivil}>
                  <SelectTrigger><SelectValue placeholder="Selecionar" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="solteiro">Solteiro(a)</SelectItem>
                    <SelectItem value="casado">Casado(a)</SelectItem>
                    <SelectItem value="divorciado">Divorciado(a)</SelectItem>
                    <SelectItem value="viuvo">Viúvo(a)</SelectItem>
                    <SelectItem value="uniao_estavel">União Estável</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="md:col-span-2">
                <Label>Como Conheceu o Escritório</Label>
                <Input value={comoConheceu} onChange={(e) => setComoConheceu(e.target.value)} placeholder="Ex: indicação, redes sociais, Google..." />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Caso */}
      <Card>
        <CardHeader><CardTitle className="text-lg">Dados do Caso</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label>Tipo de Ação *</Label>
            <Select value={tipoAcao} onValueChange={setTipoAcao}>
              <SelectTrigger><SelectValue placeholder="Selecione o tipo de ação" /></SelectTrigger>
              <SelectContent>
                {tiposAcao.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <Label>Descrição do Caso *</Label>
              <div className="flex gap-2">
                {!isRecording ? (
                  <Button type="button" size="sm" variant="outline" onClick={startRecording} disabled={isTranscribing}>
                    {isTranscribing ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Mic className="h-4 w-4 mr-1" />}
                    {isTranscribing ? "Transcrevendo..." : "Gravar áudio"}
                  </Button>
                ) : (
                  <Button type="button" size="sm" variant="destructive" onClick={stopRecording}>
                    <Square className="h-4 w-4 mr-1" /> Parar gravação
                  </Button>
                )}
              </div>
            </div>
            <Textarea
              value={descricaoCaso}
              onChange={(e) => setDescricaoCaso(e.target.value)}
              placeholder="Descreva os fatos, datas, documentos disponíveis... ou clique em 'Gravar áudio' para ditar."
              rows={8}
            />
            {isRecording && (
              <p className="text-xs text-red-500 mt-1 animate-pulse">● Gravando... clique em Parar quando terminar.</p>
            )}
          </div>

          <div>
            <Label>Documentos (opcional)</Label>
            <div className="border-2 border-dashed rounded-lg p-4 text-center">
              <input id="files" type="file" multiple className="hidden" onChange={onFiles} />
              <label htmlFor="files" className="cursor-pointer flex flex-col items-center gap-2">
                <Upload className="h-8 w-8 text-muted-foreground" />
                <span className="text-sm text-muted-foreground">Clique para selecionar arquivos</span>
              </label>
            </div>
            {arquivos.length > 0 && (
              <ul className="mt-3 space-y-1">
                {arquivos.map((f, i) => (
                  <li key={i} className="flex items-center justify-between text-sm bg-muted/40 rounded px-3 py-2">
                    <span className="flex items-center gap-2 truncate">
                      <FileText className="h-4 w-4" /> {f.name}
                    </span>
                    <Button type="button" size="icon" variant="ghost" onClick={() => removeFile(i)}>
                      <X className="h-4 w-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Analyze button */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <Button onClick={handleAnalyze} disabled={analyzing} size="lg" className="w-full">
            {analyzing ? <Loader2 className="h-5 w-5 mr-2 animate-spin" /> : <Brain className="h-5 w-5 mr-2" />}
            {analyzing ? "Analisando com IA..." : "Analisar Viabilidade com IA"}
          </Button>
          {progress > 0 && <Progress value={progress} className="h-2" />}
          {modeloUsado && <p className="text-xs text-center text-muted-foreground">Modelo: {modeloUsado}</p>}
        </CardContent>
      </Card>

      {/* Resultado */}
      {parecer && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between flex-wrap gap-2">
              <CardTitle className="text-lg">Parecer de Viabilidade</CardTitle>
              {RecBadge && (
                <Badge className={`gap-1 ${RecBadge.className}`}>
                  <RecBadge.icon className="h-3 w-3" /> {RecBadge.label}
                </Badge>
              )}
            </div>
            {titulo && <p className="text-sm text-muted-foreground">{titulo}</p>}
          </CardHeader>
          <CardContent>
            <MarkdownRenderer content={parecer} />
          </CardContent>
        </Card>
      )}

      {/* Save */}
      <div className="flex justify-end gap-3">
        <Button variant="outline" onClick={() => navigate("/viabilidade")}>Cancelar</Button>
        <Button onClick={handleSave} disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
          Salvar Cliente
        </Button>
      </div>
    </div>
  );
}
