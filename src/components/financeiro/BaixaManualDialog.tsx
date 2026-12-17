// Baixa manual: cliente pagou por fora do boleto (ex.: Pix para outra conta do
// escritório). Marca a cobrança como recebida no Asaas — o boleto deixa de poder
// ser pago — e dá baixa na parcela, registrando forma, conta e observação.
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getEdgeFunctionErrorMessage } from "@/lib/edge-function-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  asaasId: string;
  lancamentoId: string | null;
  cliente: string;
  valor: number;
  vencimento: string; // YYYY-MM-DD
}

const BRL = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v || 0);

const hojeFortaleza = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza" }).format(new Date());

function dataBR(iso?: string | null) {
  const s = String(iso ?? "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return "—";
  const [a, m, d] = s.split("-");
  return `${d}/${m}/${a}`;
}

// Telas que listam essa cobrança precisam recarregar depois da baixa.
const QUERY_PREFIXES = ["transacoes", "inadimplencia", "asaas", "financeiro", "fin-", "visao"];

export default function BaixaManualDialog({
  open,
  onOpenChange,
  asaasId,
  lancamentoId,
  cliente,
  valor,
  vencimento,
}: Props) {
  const qc = useQueryClient();
  const [dataPag, setDataPag] = useState(hojeFortaleza());
  const [forma, setForma] = useState<"pix" | "transferencia" | "dinheiro" | "outro">("pix");
  const [contaId, setContaId] = useState<string>("");
  const [obs, setObs] = useState("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (open) {
      setDataPag(hojeFortaleza());
      setForma("pix");
      setContaId("");
      setObs("");
    }
  }, [open]);

  const { data: contas = [] } = useQuery({
    queryKey: ["fin_contas_ativas_baixa"],
    enabled: open,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fin_contas")
        .select("id, nome")
        .eq("ativo", true)
        .order("nome");
      if (error) throw error;
      return data ?? [];
    },
  });

  const obsOk = obs.trim().length >= 3;
  const dataOk = /^\d{4}-\d{2}-\d{2}$/.test(dataPag) && dataPag <= hojeFortaleza();
  const podeEnviar = obsOk && dataOk && !!contaId && !enviando;

  const confirmar = async () => {
    if (!podeEnviar) return;
    setEnviando(true);
    try {
      const { data, error } = await supabase.functions.invoke("asaas-baixa-manual", {
        body: {
          asaas_id: asaasId,
          lancamento_id: lancamentoId,
          data_pagamento: dataPag,
          forma,
          conta_id: contaId,
          observacao: obs.trim(),
          confirmar: true,
        },
      });
      if (error) throw new Error(await getEdgeFunctionErrorMessage(error));
      if (data?.error) throw new Error(data.error);
      toast.success(
        data?.ja_estava_paga_no_asaas
          ? "Cobrança já estava paga no Asaas — parcela baixada na Intranet."
          : "Baixa registrada: o boleto foi encerrado no Asaas e a parcela foi marcada como recebida.",
        { duration: 7000 },
      );
      if (data?.nota_fiscal?.agendada) {
        if (data.nota_fiscal.emissao === "emitida") toast.success("Nota fiscal enviada à prefeitura agora. Ela aparece em Financeiro → Notas Fiscais.", { duration: 9000 });
        else if (data.nota_fiscal.emissao === "adiada") toast.warning("O Asaas não respondeu agora; a nota fiscal será tentada de novo sozinha em alguns minutos. Acompanhe em Financeiro → Notas Fiscais.", { duration: 12000 });
        else toast.warning(data.nota_fiscal.aviso
          ? `A nota fiscal não saiu: ${data.nota_fiscal.aviso} Veja em Financeiro → Notas Fiscais.`
          : "A nota fiscal está sendo emitida. Acompanhe em Financeiro → Notas Fiscais.", { duration: 12000 });
      }
      qc.invalidateQueries({
        predicate: (q) => {
          const k = String(q.queryKey?.[0] ?? "");
          return QUERY_PREFIXES.some((p) => k.startsWith(p));
        },
      });
      onOpenChange(false);
    } catch (e: any) {
      toast.error(e?.message || "Não foi possível dar baixa.", { duration: 9000 });
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !enviando && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Dar baixa — pago por outro meio</DialogTitle>
          <DialogDescription>
            Use quando o cliente não pagou o boleto, mas pagou por fora (ex.: Pix em outra conta do escritório).
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-lg border bg-muted/40 p-3 text-sm">
          <div className="font-medium">{cliente}</div>
          <div className="text-muted-foreground">
            Vencimento {dataBR(vencimento)} • <strong className="text-foreground">{BRL(valor)}</strong>
          </div>
        </div>

        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="baixa-data">Data do pagamento</Label>
            <Input
              id="baixa-data"
              type="date"
              value={dataPag}
              max={hojeFortaleza()}
              onChange={(e) => setDataPag(e.target.value)}
            />
          </div>

          <div className="grid gap-1.5">
            <Label>Como o cliente pagou</Label>
            <Select value={forma} onValueChange={(v) => setForma(v as typeof forma)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="pix">Pix</SelectItem>
                <SelectItem value="transferencia">Transferência</SelectItem>
                <SelectItem value="dinheiro">Dinheiro</SelectItem>
                <SelectItem value="outro">Outro meio</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-1.5">
            <Label>Conta onde o dinheiro entrou</Label>
            <Select value={contaId} onValueChange={setContaId}>
              <SelectTrigger><SelectValue placeholder="Selecione a conta" /></SelectTrigger>
              <SelectContent>
                {contas.map((c: any) => (
                  <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="baixa-obs">Observação (obrigatória)</Label>
            <Textarea
              id="baixa-obs"
              rows={2}
              placeholder="Ex.: Pix recebido no Nubank PJ, comprovante enviado pelo cliente"
              value={obs}
              onChange={(e) => setObs(e.target.value)}
            />
          </div>
        </div>

        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          Ao confirmar, o boleto é <strong>encerrado no Asaas</strong> (o cliente não conseguirá mais pagá-lo) e a
          parcela fica como <strong>recebida pelo valor integral de {BRL(valor)}</strong>. O sistema não desfaz
          essa baixa. Confira o comprovante antes.
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={enviando}>
            Cancelar
          </Button>
          <Button onClick={confirmar} disabled={!podeEnviar}>
            {enviando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Confirmar baixa
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
