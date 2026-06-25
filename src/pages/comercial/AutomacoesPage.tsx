import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Zap, Plus, Trash2, Play, Clock } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";

const GATILHOS = [
  { value: "lead_parado", label: "Lead parado há X dias" },
  { value: "oportunidade_ganha", label: "Oportunidade marcada como Ganha" },
  { value: "estagio_mudou", label: "Estágio mudou para..." },
  { value: "sem_resposta_dias", label: "Sem resposta no WhatsApp há X dias" },
];

const ACOES = [
  { value: "enviar_whatsapp_template", label: "Enviar mensagem WhatsApp" },
  { value: "criar_tarefa", label: "Criar tarefa interna" },
  { value: "notificar_user", label: "Notificar responsável" },
  { value: "mover_estagio", label: "Mover oportunidade de estágio" },
];

interface Automacao {
  id: string;
  nome: string;
  descricao: string | null;
  ativo: boolean;
  gatilho: string;
  condicoes: any;
  acoes: any;
  ultima_execucao: string | null;
  total_execucoes: number;
  created_at: string;
  created_by: string | null;
}

export default function AutomacoesPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    nome: "",
    descricao: "",
    gatilho: "lead_parado",
    dias: 7,
    mensagem: "Olá! Notamos que faz tempo desde nosso último contato. Posso ajudar com algo?",
    acao: "enviar_whatsapp_template",
  });

  const { data: regras = [], isLoading } = useQuery({
    queryKey: ["comercial-automacoes"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("comercial_automacoes")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data as Automacao[]) || [];
    },
  });

  const createMut = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Sem sessão");
      const { error } = await supabase.from("comercial_automacoes").insert({
        nome: form.nome,
        descricao: form.descricao || null,
        gatilho: form.gatilho,
        condicoes: { dias: form.dias },
        acoes: [{ tipo: form.acao, mensagem: form.mensagem }],
        created_by: user.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["comercial-automacoes"] });
      toast.success("Automação criada");
      setOpen(false);
      setForm({ ...form, nome: "", descricao: "" });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const toggleMut = useMutation({
    mutationFn: async ({ id, ativo }: { id: string; ativo: boolean }) => {
      const { error } = await supabase.from("comercial_automacoes").update({ ativo }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["comercial-automacoes"] }),
  });

  const deleteMut = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("comercial_automacoes").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["comercial-automacoes"] });
      toast.success("Removida");
    },
  });

  const runMut = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("comercial-automacoes-run", {
        body: { manual: true },
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (data: any) => {
      qc.invalidateQueries({ queryKey: ["comercial-automacoes"] });
      toast.success(`Execução concluída: ${data?.executed || 0} regras processadas`);
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div className="p-6 space-y-4 max-w-5xl">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-primary/10 text-primary">
            <Zap size={22} />
          </div>
          <div>
            <h1 className="text-xl font-bold">Automações Comerciais</h1>
            <p className="text-xs text-muted-foreground">
              Regras que disparam ações em leads, oportunidades e conversas
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => runMut.mutate()} disabled={runMut.isPending}>
            <Play size={14} className="mr-1" />
            Executar agora
          </Button>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm">
                <Plus size={14} className="mr-1" /> Nova automação
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Nova automação</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div>
                  <Label>Nome</Label>
                  <Input
                    value={form.nome}
                    onChange={(e) => setForm({ ...form, nome: e.target.value })}
                    placeholder="Ex: Re-engajamento de leads parados"
                  />
                </div>
                <div>
                  <Label>Descrição</Label>
                  <Textarea
                    rows={2}
                    value={form.descricao}
                    onChange={(e) => setForm({ ...form, descricao: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Gatilho</Label>
                    <Select value={form.gatilho} onValueChange={(v) => setForm({ ...form, gatilho: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {GATILHOS.map((g) => (
                          <SelectItem key={g.value} value={g.value}>{g.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Dias</Label>
                    <Input
                      type="number"
                      value={form.dias}
                      onChange={(e) => setForm({ ...form, dias: Number(e.target.value) })}
                    />
                  </div>
                </div>
                <div>
                  <Label>Ação</Label>
                  <Select value={form.acao} onValueChange={(v) => setForm({ ...form, acao: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {ACOES.map((a) => (
                        <SelectItem key={a.value} value={a.value}>{a.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {form.acao === "enviar_whatsapp_template" && (
                  <div>
                    <Label>Mensagem</Label>
                    <Textarea
                      rows={3}
                      value={form.mensagem}
                      onChange={(e) => setForm({ ...form, mensagem: e.target.value })}
                    />
                  </div>
                )}
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
                <Button onClick={() => createMut.mutate()} disabled={!form.nome || createMut.isPending}>
                  Criar
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {isLoading ? (
        <Card className="p-12 text-center text-sm text-muted-foreground">Carregando...</Card>
      ) : regras.length === 0 ? (
        <Card className="p-12 text-center space-y-2">
          <Zap size={40} className="mx-auto text-muted-foreground/50" />
          <p className="text-sm text-muted-foreground">Nenhuma automação criada ainda</p>
          <p className="text-xs text-muted-foreground">Clique em "Nova automação" para começar</p>
        </Card>
      ) : (
        <div className="space-y-2">
          {regras.map((r) => (
            <Card key={r.id} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-semibold">{r.nome}</h3>
                    <Badge variant="outline" className="text-xs">
                      {GATILHOS.find((g) => g.value === r.gatilho)?.label || r.gatilho}
                    </Badge>
                    {r.condicoes?.dias && (
                      <Badge variant="secondary" className="text-xs">{r.condicoes.dias} dias</Badge>
                    )}
                  </div>
                  {r.descricao && <p className="text-xs text-muted-foreground mt-1">{r.descricao}</p>}
                  <div className="flex items-center gap-3 text-xs text-muted-foreground mt-2">
                    <span className="flex items-center gap-1">
                      <Clock size={11} />
                      {r.ultima_execucao
                        ? `Última: ${formatDistanceToNow(new Date(r.ultima_execucao), { locale: ptBR, addSuffix: true })}`
                        : "Nunca executada"}
                    </span>
                    <span>•</span>
                    <span>{r.total_execucoes} execuções</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    checked={r.ativo}
                    onCheckedChange={(ativo) => toggleMut.mutate({ id: r.id, ativo })}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      if (confirm("Remover esta automação?")) deleteMut.mutate(r.id);
                    }}
                  >
                    <Trash2 size={14} className="text-destructive" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
