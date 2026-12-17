/** Cartão "Agente de envio automático": liga/desliga e configura o envio das notas ao cliente (só o gestor financeiro). */
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Lock } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { MENSAGEM_PADRAO_NFSE, VARIAVEIS_MENSAGEM, montarMensagem, variaveisDesconhecidas } from "../../../../supabase/functions/_shared/nfse-regras";
import { chamar, fmtDH, hojeISO } from "./comum";

export default function AgenteEnvio({ cfg, podeAlterar }: { cfg: any; podeAlterar: boolean }) {
  const qc = useQueryClient();
  const [edit, setEdit] = useState<any>(null);
  const [salvando, setSalvando] = useState(false);
  const a = edit ?? {
    envio_whatsapp_automatico: !!cfg?.envio_whatsapp_automatico,
    envio_modo: cfg?.envio_modo === "automatico" ? "automatico" : "aprovacao",
    envio_mensagem_modelo: cfg?.envio_mensagem_modelo || MENSAGEM_PADRAO_NFSE,
    envio_horario_inicio: String(cfg?.envio_horario_inicio ?? "08:00").slice(0, 5),
    envio_horario_fim: String(cfg?.envio_horario_fim ?? "18:00").slice(0, 5),
    envio_dias_uteis: cfg?.envio_dias_uteis !== false,
    impressao_automatica: !!cfg?.impressao_automatica,
    envio_ia_personalizar: !!cfg?.envio_ia_personalizar,
  };
  const set = (k: string, v: any) => setEdit({ ...a, [k]: v });
  const desconhecidas = variaveisDesconhecidas(a.envio_mensagem_modelo);
  // Emissão automática ligada: o envio ao cliente vale como ligado e automático, sem aprovação.
  const forcado = !!cfg?.emissao_automatica;
  const previa = montarMensagem(a.envio_mensagem_modelo, { nome: "Maria", numero: "80", valor: 1500, data: hojeISO(), descricao: cfg?.descricao_padrao ?? "Honorários advocatícios" });
  const salvar = async () => {
    setSalvando(true);
    try {
      await chamar("asaas-invoices", { action: "salvar_agente", ...a });
      toast.success("Agente de envio atualizado."); setEdit(null); qc.invalidateQueries({ queryKey: ["nf-config"] });
    } catch (e: any) { toast.error(e.message); } finally { setSalvando(false); }
  };
  const linha = (k: string, titulo: string, ajuda: string) => (
    <div className="flex items-start gap-3">
      <Switch id={`ag-${k}`} disabled={!podeAlterar} checked={!!a[k]} onCheckedChange={(c) => set(k, c)} className="mt-0.5" />
      <div><Label htmlFor={`ag-${k}`}>{titulo}</Label><p className="text-xs text-muted-foreground">{ajuda}</p></div>
    </div>
  );
  return (
    <Card className="rounded-2xl">
      <CardHeader>
        <CardTitle className="text-base">Agente de envio automático</CardTitle>
        <p className="text-xs text-muted-foreground">
          Quando a prefeitura autoriza a nota, a intranet guarda o PDF e, se o agente estiver ligado, envia ao cliente pelo WhatsApp do escritório.
          {forcado ? "" : cfg?.envio_whatsapp_automatico && cfg?.ativado_em ? ` Ligado em ${fmtDH(cfg.ativado_em)}.` : " Hoje está desligado: nada é enviado sozinho."}
        </p>
        {forcado && <p className="rounded-xl border border-primary/40 bg-primary/5 p-3 text-xs" data-testid="agente-forcado">
          A emissão automática está ligada: toda nota autorizada é enviada ao cliente sozinha, sem aprovação, dentro do horário abaixo.
          Sem celular no Asaas, o número é buscado no ADVBox pelo CPF/CNPJ e gravado no Asaas. Sem telefone ou com falha no envio, a nota vai para "Precisam de atenção".</p>}
        {!podeAlterar && <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Lock className="h-3.5 w-3.5" />Só o gestor financeiro liga, desliga ou altera o agente.</p>}
      </CardHeader>
      <CardContent className="space-y-5">
        {forcado
          ? <div className="flex items-start gap-3"><Switch id="ag-envio_whatsapp_automatico" disabled checked className="mt-0.5" />
            <div><Label htmlFor="ag-envio_whatsapp_automatico">Enviar a nota ao cliente pelo WhatsApp</Label><p className="text-xs text-muted-foreground">Ligado junto com a emissão automática.</p></div></div>
          : linha("envio_whatsapp_automatico", "Enviar a nota ao cliente pelo WhatsApp", "Usa o celular do cadastro do Asaas; se estiver vazio, busca no ADVBox pelo CPF/CNPJ. O número é conferido antes do envio.")}
        <div>
          <Label>Como enviar</Label>
          <RadioGroup disabled={!podeAlterar || forcado} value={forcado ? "automatico" : a.envio_modo} onValueChange={(v) => set("envio_modo", v)} className="mt-2 grid gap-2 sm:grid-cols-2">
            {[["aprovacao", "Com aprovação", "A nota fica em \"Aguardando liberação\" e o financeiro libera uma a uma ou em lote."],
              ["automatico", "Automático", "Envia sozinho, dentro do horário configurado."]].map(([v, t, d]) => (
              <label key={v} className="flex cursor-pointer gap-2 rounded-xl border p-3 text-sm">
                <RadioGroupItem value={v} className="mt-0.5" /><span><b>{t}</b><span className="block text-xs text-muted-foreground">{d}</span></span>
              </label>
            ))}
          </RadioGroup>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div><Label htmlFor="ag-ini">Enviar a partir de</Label><Input id="ag-ini" type="time" disabled={!podeAlterar} value={a.envio_horario_inicio} onChange={(e) => set("envio_horario_inicio", e.target.value)} /></div>
          <div><Label htmlFor="ag-fim">Até</Label><Input id="ag-fim" type="time" disabled={!podeAlterar} value={a.envio_horario_fim} onChange={(e) => set("envio_horario_fim", e.target.value)} /></div>
          <div className="flex items-end gap-2 pb-2"><Switch id="ag-uteis" disabled={!podeAlterar} checked={a.envio_dias_uteis} onCheckedChange={(c) => set("envio_dias_uteis", c)} /><Label htmlFor="ag-uteis">Só de segunda a sexta</Label></div>
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
          <div>
            <Label htmlFor="ag-msg">Mensagem padrão</Label>
            <Textarea id="ag-msg" rows={6} disabled={!podeAlterar} value={a.envio_mensagem_modelo} onChange={(e) => set("envio_mensagem_modelo", e.target.value)} maxLength={1500} />
            <div className="mt-1.5 flex flex-wrap gap-1">
              {VARIAVEIS_MENSAGEM.map((v) => (
                <button key={v} type="button" disabled={!podeAlterar} onClick={() => set("envio_mensagem_modelo", `${a.envio_mensagem_modelo} ${v}`)}
                  className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground hover:bg-muted disabled:opacity-50">{v}</button>
              ))}
            </div>
            {desconhecidas.length > 0 && (
              <p role="alert" className="mt-1.5 text-xs text-destructive">Variável desconhecida: {desconhecidas.join(", ")}. Use só as variáveis acima — o texto entre chaves não seria preenchido.</p>
            )}
          </div>
          <div>
            <Label>Prévia (exemplo)</Label>
            <p className="mt-1 min-h-[9rem] whitespace-pre-wrap rounded-xl bg-muted/60 p-3 text-sm">{previa}</p>
          </div>
        </div>
        {linha("envio_ia_personalizar", "Personalizar a saudação com IA (Claude)", "A IA escreve só a saudação. Número, valor, datas e dados da nota vêm sempre do banco; se a IA falhar, vale a mensagem padrão.")}
        {linha("impressao_automatica", "Colocar cada nota autorizada na fila \"Para imprimir\"", "O navegador não imprime sem um clique: as notas ficam prontas e você usa \"Imprimir todas\" na lista.")}
        <p className="rounded-xl bg-muted/50 p-3 text-xs text-muted-foreground">Impressão direta numa impressora do escritório (PrintNode): preparada, mas desligada e sem credenciais.</p>
        {podeAlterar && <Button onClick={salvar} disabled={salvando || !edit || desconhecidas.length > 0}>{salvando && <Loader2 className="h-4 w-4 animate-spin mr-1" />}Salvar agente</Button>}
      </CardContent>
    </Card>
  );
}
