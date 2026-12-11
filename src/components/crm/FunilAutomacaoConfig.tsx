import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useRespostasRapidas } from "@/hooks/useRespostasRapidas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";

const FOLLOWUPS = ["followup_1", "followup_2", "followup_3", "reativacao", "desqualificado"];

/** Configuração da automação do funil (somente administrador). */
export function FunilAutomacaoConfig({ onClose, stageLabels }: { onClose: () => void; stageLabels: Record<string, string> }) {
  const { respostas } = useRespostasRapidas("comercial");
  const [cfg, setCfg] = useState<any | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    (supabase.from("crm_funil_config" as any) as any).select("*").eq("id", 1).maybeSingle()
      .then(({ data, error }: any) => {
        if (error) toast.error(error.message);
        setCfg(data ?? null);
      });
  }, []);

  const set = (p: Record<string, unknown>) => setCfg((c: any) => ({ ...c, ...p }));
  const etapasAtendimento = Object.keys(stageLabels).filter((s) => !FOLLOWUPS.includes(s));
  const ativas = respostas.filter((r) => r.ativo);

  const salvar = async () => {
    setSalvando(true);
    const { id, atualizado_em, atualizado_por, ...campos } = cfg;
    const { error } = await (supabase.from("crm_funil_config" as any) as any)
      .update({ ...campos, atualizado_em: new Date().toISOString() }).eq("id", 1);
    setSalvando(false);
    if (error) return toast.error(error.message);
    toast.success("Automação do funil salva");
    onClose();
  };

  const RespostaSelect = ({ campo, rotulo }: { campo: string; rotulo: string }) => (
    <div>
      <Label className="text-xs">{rotulo}</Label>
      <Select value={cfg[campo] ?? "nenhuma"} onValueChange={(v) => set({ [campo]: v === "nenhuma" ? null : v })}>
        <SelectTrigger className="h-9 mt-1"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="nenhuma">Sem mensagem (só lembrete)</SelectItem>
          {ativas.map((r) => (
            <SelectItem key={r.id} value={r.id}>/{r.codigo}{r.titulo ? ` · ${r.titulo}` : ""}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Automação do funil</DialogTitle></DialogHeader>
        {!cfg ? (
          <p className="text-sm text-muted-foreground">Carregando… (se não carregar, a migration do funil ainda não foi aplicada)</p>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <div className="text-sm font-medium">Mover etapas automaticamente</div>
                <div className="text-xs text-muted-foreground">
                  Sem resposta → Follow-up 1 → 2 → 3 → Reativação. Se o lead responder, volta para a etapa de retorno.
                </div>
              </div>
              <Switch checked={!!cfg.ativo} onCheckedChange={(v) => set({ ativo: v })} />
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div><Label className="text-xs">Follow-up 1 após (horas sem resposta)</Label>
                <Input type="number" min={1} className="h-9 mt-1" value={cfg.horas_followup_1} onChange={(e) => set({ horas_followup_1: Number(e.target.value) })} /></div>
              <div><Label className="text-xs">Follow-up 2 após (dias no FU1)</Label>
                <Input type="number" min={1} className="h-9 mt-1" value={cfg.dias_followup_2} onChange={(e) => set({ dias_followup_2: Number(e.target.value) })} /></div>
              <div><Label className="text-xs">Follow-up 3 após (dias no FU2)</Label>
                <Input type="number" min={1} className="h-9 mt-1" value={cfg.dias_followup_3} onChange={(e) => set({ dias_followup_3: Number(e.target.value) })} /></div>
              <div><Label className="text-xs">Reativação após (dias no FU3)</Label>
                <Input type="number" min={1} className="h-9 mt-1" value={cfg.dias_reativacao} onChange={(e) => set({ dias_reativacao: Number(e.target.value) })} /></div>
            </div>

            <div>
              <Label className="text-xs">Fases de atendimento monitoradas (ficar sem resposta leva ao Follow-up 1)</Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mt-2">
                {etapasAtendimento.map((s) => {
                  const marcadas: string[] = cfg.etapas_monitoradas || [];
                  return (
                    <label key={s} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={marcadas.includes(s)}
                        onCheckedChange={(v) => set({ etapas_monitoradas: v ? [...marcadas, s] : marcadas.filter((x) => x !== s) })}
                      />
                      {stageLabels[s]}
                    </label>
                  );
                })}
              </div>
            </div>

            <div>
              <Label className="text-xs">Quando o lead volta a responder, vai para</Label>
              <Select value={cfg.etapa_retorno} onValueChange={(v) => set({ etapa_retorno: v })}>
                <SelectTrigger className="h-9 mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {etapasAtendimento.map((s) => <SelectItem key={s} value={s}>{stageLabels[s]}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-3 rounded-lg border p-3">
              <div className="text-sm font-medium">Mensagem de cada follow-up (respostas rápidas do Comercial)</div>
              <div className="grid md:grid-cols-3 gap-3">
                <RespostaSelect campo="resposta_followup_1" rotulo="Follow-up 1" />
                <RespostaSelect campo="resposta_followup_2" rotulo="Follow-up 2" />
                <RespostaSelect campo="resposta_followup_3" rotulo="Follow-up 3" />
              </div>
              <div className="flex items-center justify-between gap-3 pt-1">
                <div>
                  <div className="text-sm">Enviar automaticamente</div>
                  <div className="text-xs text-muted-foreground">
                    Desligado: o responsável recebe um aviso e envia com 1 clique. Ligado: sai sozinho em dia útil, no horário abaixo,
                    com intervalo entre envios; se falhar, vira aviso.
                  </div>
                </div>
                <Switch checked={!!cfg.envio_automatico} onCheckedChange={(v) => set({ envio_automatico: v })} />
              </div>
              {cfg.envio_automatico && (
                <div className="grid grid-cols-2 gap-3">
                  <div><Label className="text-xs">Enviar a partir de</Label>
                    <Input type="time" className="h-9 mt-1" value={cfg.hora_envio_inicio} onChange={(e) => set({ hora_envio_inicio: e.target.value })} /></div>
                  <div><Label className="text-xs">Até</Label>
                    <Input type="time" className="h-9 mt-1" value={cfg.hora_envio_fim} onChange={(e) => set({ hora_envio_fim: e.target.value })} /></div>
                </div>
              )}
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={salvar} disabled={!cfg || salvando}>{salvando && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}Salvar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
