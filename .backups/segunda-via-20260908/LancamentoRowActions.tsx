// Botões de ação por linha de lançamento (2ª via / Sincronizar / Editar / Excluir).
//
// Regra de ouro da 2ª via:
// - o identificador é sempre o payment_id da parcela (nunca nome/valor/mês);
// - a cobrança é confirmada AO VIVO no Asaas antes de qualquer documento;
// - parcela paga, cancelada, estornada ou inexistente não emite boleto;
// - nunca abrimos link antigo como alternativa (era o que levava o cliente à
//   tela "cobrança anterior aguardando pagamento" e ao pagamento da parcela errada).
import { useState } from "react";
import { Pencil, Trash2, Loader2, Barcode, RefreshCw, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  sincronizarComGateway,
  regenerarCobranca,
  CobrancaInvalidaError,
} from "@/lib/asaas-cobranca";
import { openAsaasBankSlipPdf, CobrancaBloqueadaError } from "@/lib/asaas-pdf";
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
  const [loadingBoleto, setLoadingBoleto] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sincronizando, setSincronizando] = useState(false);
  const [regenerando, setRegenerando] = useState(false);
  const [invalida, setInvalida] = useState(false);

  const lancamentoId = row?.id ? String(row.id) : null;
  const vencimento = String(row?.data_vencimento ?? row?.due_date ?? "").slice(0, 10);
  const valor = Number(row?.valor ?? row?.value ?? 0);
  const cliente = row?.cliente_nome ?? row?.customer_name ?? "Cliente";
  // Conferência extra de identidade só quando a linha vem da própria cobrança Asaas.
  const expect =
    row?.origem === "asaas" ? { due_date: vencimento || null, value: valor || null } : null;

  const emitirSegundaVia = async () => {
    if (!hasAsaas || loadingBoleto) return;
    setLoadingBoleto(true);
    try {
      await openAsaasBankSlipPdf({
        paymentId: String(row.asaas_charge_id),
        clienteNome: cliente,
        vencimento,
        lancamentoId,
        expect,
      });
      setInvalida(false);
      toast.success("Cobrança confirmada no Asaas — o boleto desta parcela foi baixado.");
    } catch (e: any) {
      if (e instanceof CobrancaBloqueadaError) {
        setInvalida(e.codigo === "COBRANCA_INEXISTENTE" || e.codigo === "PARCELA_CANCELADA");
        if (e.paga && e.comprovanteUrl) {
          toast.error(`${e.message} Abrimos o comprovante em nova aba.`, { duration: 9000 });
          window.open(e.comprovanteUrl, "_blank", "noopener,noreferrer");
        } else {
          toast.error(e.message, { duration: 9000 });
        }
      } else {
        toast.error(e?.message || "Não foi possível confirmar a cobrança agora.", { duration: 9000 });
      }
    } finally {
      setLoadingBoleto(false);
      setConfirmOpen(false);
    }
  };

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
      {hasAsaas && (
        <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
          <Tooltip>
            <TooltipTrigger asChild>
              <AlertDialogTrigger asChild>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 gap-1 rounded-lg border-emerald-300 bg-emerald-50 px-2 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-900/50"
                  disabled={loadingBoleto}
                >
                  {loadingBoleto ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Barcode className="h-3.5 w-3.5" />
                  )}
                  <span className="text-[11px] font-medium">2ª via</span>
                </Button>
              </AlertDialogTrigger>
            </TooltipTrigger>
            <TooltipContent>
              <p className="text-xs">Confirma a parcela no Asaas e baixa o boleto desta parcela</p>
            </TooltipContent>
          </Tooltip>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Emitir a 2ª via desta parcela?</AlertDialogTitle>
              <AlertDialogDescription asChild>
                <div className="space-y-2 text-sm">
                  <div>
                    <strong>Cliente:</strong> {cliente}
                  </div>
                  <div>
                    <strong>Vencimento:</strong> {dataBR(vencimento)}
                  </div>
                  <div>
                    <strong>Valor:</strong> {BRL(valor)}
                  </div>
                  {row?.descricao ? (
                    <div>
                      <strong>Parcela:</strong> {String(row.descricao)}
                    </div>
                  ) : null}
                  <p className="pt-1 text-muted-foreground">
                    Vamos confirmar esta cobrança no Asaas antes de gerar o boleto. Nenhuma
                    cobrança nova é criada.
                  </p>
                </div>
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={loadingBoleto}>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                onClick={(e) => {
                  e.preventDefault();
                  void emitirSegundaVia();
                }}
                disabled={loadingBoleto}
              >
                {loadingBoleto ? "Confirmando cobrança no Asaas…" : "Confirmar e emitir"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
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
