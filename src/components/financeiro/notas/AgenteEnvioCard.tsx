// Cartão "Agente de envio automático": o financeiro decide se a nota autorizada vai ao cliente pelo
// WhatsApp do escritório, em que horário e com qual texto. Tudo começa DESLIGADO.
// Só o gestor financeiro (ou administrador) altera; os demais veem os interruptores bloqueados.
import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Bot, Loader2, Printer, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { MENSAGEM_PADRAO, VARIAVEIS_MENSAGEM, montarMensagem } from "../../../../supabase/functions/_shared/nfse-envio-regras";
import { chamar, fmtDH } from "./comum";

const EXEMPLO = { nome: "MARIA DAS GRAÇAS OLIVEIRA", numero: "80", valor: 1500, data: "2026-12-10", descricao: "Honorários advocatícios" };

export default function AgenteEnvioCard({ cfg, podeAlterar }: { cfg: any; podeAlterar: boolean }) {
  const qc = useQueryClient();
  const [edicao, setEdicao] = useState<any>(null);
  const [salvando, setSalvando] = useState(false);
  const a = edicao ?? {
    envio_whatsapp_automatico: !!cfg?.envio_whatsapp_automatico,
    envio_modo: cfg?.envio_modo === "automatico" ? "automatico" : "aprovacao",
    envio_mensagem_modelo: cfg?.envio_mensagem_modelo || MENSAGEM_PADRAO,
    envio_horario_inicio: String(cfg?.envio_horario_inicio ?? "08:00").slice(0, 5),
    envio_horario_fim: String(cfg?.envio_horario_fim ?? "18:00").slice(0, 5),
    envio_dias_uteis: cfg?.envio_dias_uteis !== false,
    impressao_automatica: !!cfg?.impressao_automatica,
    envio_ia_personalizar: !!cfg?.envio_ia_personalizar,
  };
  const set = (k: string, v: any) => setEdicao({ ...a, [k]: v });
  const previa = useMemo(() => montarMensagem(a.envio_mensagem_modelo, EXEMPLO), [a.envio_mensagem_modelo]);
  const desconhecidas = useMemo(
    () => [...new Set<string>((String(a.envio_mensagem_modelo).match(/\{[^}]*\}/g) ?? []).filter((v: string) => !(VARIAVEIS_MENSAGEM as readonly string[]).includes(v)))],
    [a.envio_mensagem_modelo],
  );
  const horarioInvalido = a.envio_horario_inicio >= a.envio_horario_fim;

  const salvar = async () => {
    setSalvando(true);
    try {
      await chamar("asaas-invoices", { action: "salvar_agente", ...a });
      toast.success(a.envio_whatsapp_automatico ? "Agente de envio salvo e LIGADO." : "Agente de envio salvo (desligado).");
      setEdicao(null);
      qc.invalidateQueries({ queryKey: ["nf-config"] });
    } catch (e: any) { toast.error(e.message); } finally { setSalvando(false); }
  };

  return (
    <Card className="rounded-2xl">
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2"><Bot className="h-4 w-4" />Agente de envio automático</CardTitle>
        <p className="text-xs text-muted-foreground">
          Quando a prefeitura autoriza a nota, a intranet guarda o PDF oficial e pode enviá-lo ao cliente pelo WhatsApp do escritório.
          Nada é enviado enquanto o interruptor abaixo estiver desligado.
          {cfg?.ativado_em && cfg?.envio_whatsapp_automatico ? ` Ligado em ${fmtDH(cfg.ativado_em)}.` : ""}
        </p>
      </CardHeader>
      <CardContent className="space-y-5">
        {!podeAlterar && <p className="text-sm text-muted-foreground">Somente o gestor financeiro pode ligar, desligar ou alterar o agente.</p>}

        <div className="flex items-center gap-2">
          <Switch id="ag-ligado" disabled={!podeAlterar} checked={a.envio_whatsapp_automatico} onCheckedChange={(c) => set("envio_whatsapp_automatico", c)} />
          <Label htmlFor="ag-ligado">Enviar a nota autorizada ao cliente pelo WhatsApp</Label>
        </div>

        <fieldset disabled={!podeAlterar} className="space-y-2">
          <legend className="text-sm font-medium mb-1">Como enviar</legend>
          <RadioGroup value={a.envio_modo} onValueChange={(v) => set("envio_modo", v)} className="grid sm:grid-cols-2 gap-2">
            <label className="flex gap-2 rounded-xl border p-3 text-sm cursor-pointer has-[:checked]:border-primary">
              <RadioGroupItem value="aprovacao" className="mt-0.5" />
              <span><b>Com aprovação</b><br /><span className="text-muted-foreground">A nota fica em “Aguardando liberação” e o gestor libera uma a uma ou em lote.</span></span>
            </label>
            <label className="flex gap-2 rounded-xl border p-3 text-sm cursor-pointer has-[:checked]:border-primary">
              <RadioGroupItem value="automatico" className="mt-0.5" />
              <span><b>Automático</b><br /><span className="text-muted-foreground">Envia sozinho assim que a nota é autorizada, dentro do horário abaixo.</span></span>
            </label>
          </RadioGroup>
        </fieldset>

        <div className="grid sm:grid-cols-3 gap-3 items-end">
          <div><Label htmlFor="ag-ini">Enviar a partir de</Label><Input id="ag-ini" type="time" disabled={!podeAlterar} value={a.envio_horario_inicio} onChange={(e) => set("envio_horario_inicio", e.target.value)} /></div>
          <div><Label htmlFor="ag-fim">Até</Label><Input id="ag-fim" type="time" disabled={!podeAlterar} value={a.envio_horario_fim} onChange={(e) => set("envio_horario_fim", e.target.value)} /></div>
          <div className="flex items-center gap-2 pb-2">
            <Switch id="ag-uteis" disabled={!podeAlterar} checked={a.envio_dias_uteis} onCheckedChange={(c) => set("envio_dias_uteis", c)} />
            <Label htmlFor="ag-uteis">Só de segunda a sexta</Label>
          </div>
        </div>
        {horarioInvalido && <p className="text-xs text-destructive">O horário final precisa ser depois do inicial.</p>}
        <p className="text-xs text-muted-foreground -mt-2">Nota autorizada fora desse horário fica agendada para o próximo horário permitido.</p>

        <div className="grid lg:grid-cols-2 gap-4">
          <div>
            <Label htmlFor="ag-msg">Mensagem enviada ao cliente</Label>
            <Textarea id="ag-msg" rows={6} disabled={!podeAlterar} value={a.envio_mensagem_modelo} onChange={(e) => set("envio_mensagem_modelo", e.target.value)} />
            <div className="mt-1.5 flex flex-wrap gap-1">
              {VARIAVEIS_MENSAGEM.map((v) => (
                <button key={v} type="button" disabled={!podeAlterar} onClick={() => set("envio_mensagem_modelo", `${a.envio_mensagem_modelo}${v}`)}
                  className="rounded-md border bg-muted/50 px-1.5 py-0.5 text-[11px] font-mono hover:bg-muted disabled:opacity-50">{v}</button>
              ))}
              {podeAlterar && <button type="button" onClick={() => set("envio_mensagem_modelo", MENSAGEM_PADRAO)} className="ml-auto text-[11px] text-primary hover:underline">Restaurar texto padrão</button>}
            </div>
            {desconhecidas.length > 0 && <p className="text-xs text-destructive mt-1">Variável desconhecida: {desconhecidas.join(", ")}. Use só as variáveis acima.</p>}
          </div>
          <div>
            <p className="text-sm font-medium">Prévia (com dados de exemplo)</p>
            <div className="mt-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-900 p-3 text-sm whitespace-pre-wrap break-words">{previa}</div>
            <p className="text-[11px] text-muted-foreground mt-1">O PDF oficial da nota vai anexado. Número, valor e data vêm sempre do registro da nota.</p>
          </div>
        </div>

        <div className="flex items-start gap-2">
          <Switch id="ag-ia" disabled={!podeAlterar} checked={a.envio_ia_personalizar} onCheckedChange={(c) => set("envio_ia_personalizar", c)} className="mt-0.5" />
          <Label htmlFor="ag-ia" className="font-normal">
            <span className="font-medium flex items-center gap-1"><Sparkles className="h-3.5 w-3.5" />Personalizar a saudação com IA (Claude)</span>
            <span className="block text-xs text-muted-foreground mt-0.5">A IA escreve só a primeira frase de saudação. Número, valor, datas e dados da nota nunca passam por ela. Se a IA falhar, vai o texto acima.</span>
          </Label>
        </div>

        <div className="flex items-start gap-2">
          <Switch id="ag-imp" disabled={!podeAlterar} checked={a.impressao_automatica} onCheckedChange={(c) => set("impressao_automatica", c)} className="mt-0.5" />
          <Label htmlFor="ag-imp" className="font-normal">
            <span className="font-medium flex items-center gap-1"><Printer className="h-3.5 w-3.5" />Preparar a impressão de cada nota autorizada</span>
            <span className="block text-xs text-muted-foreground mt-0.5">A nota já fica baixada e entra em “Para imprimir”; o botão “Imprimir todas” abre uma única impressão. (O navegador não imprime sem um clique.)</span>
          </Label>
        </div>

        {podeAlterar && (
          <Button onClick={salvar} disabled={salvando || horarioInvalido || desconhecidas.length > 0 || String(a.envio_mensagem_modelo).trim().length < 10}>
            {salvando && <Loader2 className="h-4 w-4 animate-spin mr-1" />}Salvar agente de envio
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
