// Botões de ação por linha de lançamento (2ª via / Sincronizar / Editar / Excluir).
//
// Regra de ouro da 2ª via:
// - o identificador é sempre o payment_id da parcela (nunca nome/valor/mês);
// - a cobrança é confirmada AO VIVO no Asaas antes de qualquer documento;
// - parcela paga, cancelada, estornada ou inexistente não emite boleto;
// - nunca abrimos link antigo como alternativa (era o que levava o cliente à
//   tela "cobrança anterior aguardando pagamento" e ao pagamento da parcela errada).
import { useState } from "react";
import { Pencil, Trash2, Loader2, Barcode, RefreshCw, RotateCcw, Printer, HandCoins } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  sincronizarComGateway,
  regenerarCobranca,
  CobrancaInvalidaError,
} from "@/lib/asaas-cobranca";
import ParcelasCobrancaDialog from "@/components/financeiro/ParcelasCobrancaDialog";
import BaixaManualDialog from "@/components/financeiro/BaixaManualDialog";
import GerarPixButton from "@/components/financeiro/GerarPixButton";
import { useAsaasCharge } from "@/hooks/useAsaasCharge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

interface Props {
  row: any;
  onEdit: (row: any) => void;
  onDelete: (row: any) => void;
  deleting?: boolean;
  size?: "sm" | "icon";
}

const BRL = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v || 0);

function dataBR(iso?: string | null) {
  const s = String(iso ?? "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return "—";
  const [a, m, d] = s.split("-");
  return `${d}/${m}/${a}`;
}

export default function LancamentoRowActions({ row, onEdit, onDelete, deleting }: Props) {
  const hasAsaas = !!row?.asaas_charge_id;
  const isReceita = row?.tipo ? row.tipo === "receita" : true;
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [carneOpen, setCarneOpen] = useState(false);
  const [baixaOpen, setBaixaOpen] = useState(false);
  const [sincronizando, setSincronizando] = useState(false);
  const [regenerando, setRegenerando] = useState(false);
  const [invalida, setInvalida] = useState(false);
  // Parcelamento identificado pelo ID real do Asaas (installment), não pela descrição.
  const { data: chargeLocal } = useAsaasCharge(hasAsaas ? String(row.asaas_charge_id) : null);
  const ehParcelado = !!chargeLocal?.raw_payload?.installment;

  const lancamentoId = row?.id ? String(row.id) : null;
  const vencimento = String(row?.data_vencimento ?? row?.due_date ?? "").slice(0, 10);
  const valor = Number(row?.valor ?? row?.value ?? 0);
  const cliente = row?.cliente_nome ?? row?.customer_name ?? "Cliente";
  // Baixa manual (pago por fora, ex.: Pix em outra conta): só para receita com
  // cobrança Asaas ainda em aberto.
  const statusLinha = String(row?.status ?? "").toLowerCase();
  const podeBaixaManual =
    hasAsaas && isReceita && !!lancamentoId && !["pago", "recebido", "cancelado"].includes(statusLinha);

  // Conferência extra de identidade só quando a linha vem da própria cobrança Asaas.
  const expect =
    row?.origem === "asaas" ? { due_date: vencimento || null, value: valor || null } : null;


  const sincronizar = async () => {
    if (!hasAsaas || sincronizando) return;
    setSincronizando(true);
    try {
      const v = await sincronizarComGateway(String(row.asaas_charge_id), lancamentoId);
      setInvalida(v.status_gateway === "INEXISTENTE" || !v.valida);
      if (v.paga) {
        toast.success("O Asaas confirmou o pagamento. A baixa foi aplicada nesta parcela.");
      } else if (v.status_gateway === "INEXISTENTE") {
        toast.error("Esta cobrança não existe no Asaas. Use 'Regenerar cobrança'.", { duration: 8000 });
      } else if (!v.valida) {
        toast.error("Cobrança cancelada/estornada no Asaas. Use 'Regenerar cobrança'.", { duration: 8000 });
      } else {
        toast.success(`Cobrança sincronizada (${v.status_gateway}).`);
      }
    } catch (e: any) {
      toast.error(e?.message || "Falha ao sincronizar com o Asaas.");
    } finally {
      setSincronizando(false);
    }
  };

  const regenerar = async () => {
    if (!lancamentoId || regenerando) return;
    setRegenerando(true);
    try {
      const res = await regenerarCobranca({
        lancamento_id: lancamentoId,
        valor,
        vencimento,
        descricao: row.descricao ?? row.description ?? null,
        cliente_nome: cliente,
        cliente_cpf_cnpj: row.cliente_cpf_cnpj ?? row.customer_cpf_cnpj ?? null,
        billing_type: "BOLETO",
      });
      setInvalida(false);
      toast.success(
        res.reused
          ? "Já existia uma cobrança válida — ela foi reaproveitada, sem duplicidade."
          : "Nova cobrança criada e vinculada a esta parcela.",
      );
    } catch (e: any) {
      if (e instanceof CobrancaInvalidaError) {
        toast.error(e.message, { duration: 9000 });
      } else {
        toast.error(e?.message || "Não foi possível regenerar a cobrança.");
      }
    } finally {
      setRegenerando(false);
    }
  };

  return (
    <div className="flex items-center justify-end gap-1">
      {hasAsaas && isReceita && (
        <>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                size="sm"
                variant="outline"
                className="h-7 gap-1 rounded-lg px-2"
                onClick={() => setCarneOpen(true)}
                aria-label="Carnê"
              >
                <Printer className="h-3.5 w-3.5" />
                <span className="text-[11px] font-medium">Carnê</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              <p className="text-xs">
                {ehParcelado
                  ? "Carnê completo ou uma parcela específica deste parcelamento"
                  : "Imprimir o boleto desta cobrança"}
              </p>
            </TooltipContent>
          </Tooltip>
          <ParcelasCobrancaDialog
            open={carneOpen}
            onOpenChange={setCarneOpen}
            modo="carne"
            paymentId={String(row.asaas_charge_id ?? "")}
            lancamentoId={lancamentoId}
            clienteNome={cliente}
          />
        </>
      )}
      {hasAsaas && (
        <>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                size="sm"
                variant="outline"
                className="h-7 gap-1 rounded-lg border-emerald-300 bg-emerald-50 px-2 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-900/50"
                onClick={() => setConfirmOpen(true)}
                aria-label="2ª via da parcela"
              >
                <Barcode className="h-3.5 w-3.5" />
                <span className="text-[11px] font-medium">2ª via</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              <p className="text-xs">
                Somente esta parcela, outra parcela ou carnê completo — sem criar cobrança nova
              </p>
            </TooltipContent>
          </Tooltip>
          <ParcelasCobrancaDialog
            open={confirmOpen}
            onOpenChange={setConfirmOpen}
            modo="segunda_via"
            paymentId={String(row.asaas_charge_id ?? "")}
            lancamentoId={lancamentoId}
            clienteNome={cliente}
          />
        </>
      )}

      {hasAsaas && isReceita && (
        <GerarPixButton
          asaasId={String(row.asaas_charge_id)}
          status={chargeLocal?.status ?? row?.asaas_status ?? row?.status}
          lancamentoId={lancamentoId}
          clienteNome={cliente}
          rotulo="Pix"
        />
      )}

      {podeBaixaManual && (
        <>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                size="sm"
                variant="outline"
                className="h-7 gap-1 rounded-lg px-2"
                onClick={() => setBaixaOpen(true)}
                aria-label="Dar baixa — pago por outro meio"
              >
                <HandCoins className="h-3.5 w-3.5" />
                <span className="text-[11px] font-medium">Dar baixa</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              <p className="text-xs">Cliente pagou por fora do boleto (ex.: Pix em outra conta)</p>
            </TooltipContent>
          </Tooltip>
          <BaixaManualDialog
            open={baixaOpen}
            onOpenChange={setBaixaOpen}
            asaasId={String(row.asaas_charge_id)}
            lancamentoId={lancamentoId}
            cliente={cliente}
            valor={valor}
            vencimento={vencimento}
          />
        </>
      )}

      {hasAsaas && invalida && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              size="sm"
              variant="outline"
              className="h-7 gap-1 rounded-lg border-amber-300 bg-amber-50 px-2 text-amber-700 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
              onClick={regenerar}
              disabled={regenerando}
            >
              {regenerando ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RotateCcw className="h-3.5 w-3.5" />
              )}
              <span className="text-[11px] font-medium">Regenerar</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <p className="text-xs">Cria uma cobrança válida para esta mesma parcela</p>
          </TooltipContent>
        </Tooltip>
      )}

      {hasAsaas && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              onClick={sincronizar}
              disabled={sincronizando}
            >
              {sincronizando ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <p className="text-xs">Atualizar no Asaas</p>
          </TooltipContent>
        </Tooltip>
      )}

      <Button
        size="icon"
        variant="ghost"
        className="h-7 w-7"
        title="Editar lançamento"
        onClick={() => onEdit(row)}
      >
        <Pencil className="h-3.5 w-3.5" />
      </Button>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7 text-destructive hover:text-destructive"
            title="Excluir lançamento"
            disabled={deleting}
          >
            {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir esta transação da Intranet?</AlertDialogTitle>
            <AlertDialogDescription>
              {cliente} • {dataBR(vencimento)} • {BRL(valor)}. Esta transação{" "}
              <strong>não aparecerá novamente</strong> após as próximas sincronizações
              (nem ao trocar de mês, atualizar ou entrar novamente).
              {hasAsaas ? (
                <>
                  {" "}A <strong>cobrança original no Asaas não será excluída</strong> — ela continua
                  ativa para o cliente.
                </>
              ) : null}
              {Array.isArray(row?.copias) && row.copias.length > 0 ? (
                <>
                  {" "}Este lançamento tem <strong>{row.copias.length} cópia(s) duplicada(s)</strong> escondida(s)
                  (mesmo cliente, valor, vencimento e descrição) — elas serão excluídas junto.
                </>
              ) : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => onDelete(row)}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
