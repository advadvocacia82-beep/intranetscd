// Botões de ação por linha de lançamento (2ª via / Sincronizar / Pencil / Trash).
// Regra de ouro: só abrimos boleto/Pix depois de confirmar a cobrança AO VIVO no
// provedor. Cobrança inexistente/cancelada nunca é impressa — oferecemos regerar.
import { useState } from "react";
import { Pencil, Trash2, Loader2, Barcode, RefreshCw, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  obterCobrancaParaImpressao,
  sincronizarComGateway,
  regenerarCobranca,
  CobrancaInvalidaError,
} from "@/lib/asaas-cobranca";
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

export default function LancamentoRowActions({ row, onEdit, onDelete, deleting }: Props) {
  const hasAsaas = !!row?.asaas_charge_id;
  const [loadingBoleto, setLoadingBoleto] = useState(false);
  const [sincronizando, setSincronizando] = useState(false);
  const [regenerando, setRegenerando] = useState(false);
  const [invalida, setInvalida] = useState(false);

  const lancamentoId = row?.id ? String(row.id) : null;

  const abrirSegundaVia = async () => {
    if (!hasAsaas || loadingBoleto) return;
    setLoadingBoleto(true);
    // A aba precisa nascer durante o clique para não ser bloqueada. Não use URL
    // blob aqui: ela é temporária e pode resultar em ERR_FILE_NOT_FOUND quando
    // o navegador posterga/recarrega a nova aba antes do redirecionamento.
    const loadingHtml = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Cobrança</title></head><body style="margin:0;display:grid;min-height:100vh;place-items:center;background:#f8fafc;color:#0f172a;font:16px system-ui"><main style="text-align:center"><strong>Validando a cobrança no provedor…</strong><p style="color:#64748b">Conferindo se o boleto/Pix está ativo e pagável.</p></main></body></html>`;
    const aba = window.open("about:blank", "_blank");
    if (aba) {
      try {
        aba.document.open();
        aba.document.write(loadingHtml);
        aba.document.close();
      } catch {
        // A consulta continua; se a escrita for bloqueada, a aba será
        // redirecionada normalmente assim que a URL oficial estiver pronta.
      }
    }
    try {
      const { url, validacao } = await obterCobrancaParaImpressao(
        String(row.asaas_charge_id),
        lancamentoId,
      );
      setInvalida(false);
      if (aba && !aba.closed) {
        aba.location.replace(url);
      } else {
        const nova = window.open(url, "_blank");
        if (!nova) {
          // Popup bloqueado — navega na própria aba como último recurso.
          window.location.assign(url);
        }
      }
      if (validacao.paga) {
        toast.success("Cobrança já paga — abrimos a consulta/comprovante sem alterar o status.");
      } else {
        toast.success("Cobrança confirmada no provedor e aberta em nova aba.");
      }
    } catch (e: any) {
      try { aba?.close(); } catch { /* ignore */ }
      if (e instanceof CobrancaInvalidaError) {
        setInvalida(true);
        toast.error(e.message, { duration: 8000 });
      } else {
        toast.error(e?.message || "Não foi possível confirmar a cobrança agora.");
      }
    } finally {
      setLoadingBoleto(false);
    }
  };

  const sincronizar = async () => {
    if (!hasAsaas || sincronizando) return;
    setSincronizando(true);
    try {
      const v = await sincronizarComGateway(String(row.asaas_charge_id), lancamentoId);
      setInvalida(v.status_gateway === "INEXISTENTE" || !v.valida);
      if (v.paga) {
        toast.success("O provedor confirmou o pagamento. A baixa foi aplicada nesta parcela.");
      } else if (v.status_gateway === "INEXISTENTE") {
        toast.error("Esta cobrança não existe no provedor. Use 'Regenerar cobrança'.", { duration: 8000 });
      } else if (!v.valida) {
        toast.error("Cobrança cancelada/estornada no provedor. Use 'Regenerar cobrança'.", { duration: 8000 });
      } else {
        toast.success(`Cobrança sincronizada (${v.status_gateway}).`);
      }
    } catch (e: any) {
      toast.error(e?.message || "Falha ao sincronizar com o gateway.");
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
        valor: Number(row.valor ?? row.value ?? 0),
        vencimento: String(row.data_vencimento ?? row.due_date ?? "").slice(0, 10),
        descricao: row.descricao ?? row.description ?? null,
        cliente_nome: row.cliente_nome ?? row.customer_name ?? "Cliente",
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
      toast.error(e?.message || "Não foi possível regenerar a cobrança.");
    } finally {
      setRegenerando(false);
    }
  };

  return (
    <div className="flex items-center justify-end gap-1">
      {hasAsaas && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              size="sm"
              variant="outline"
              className="h-7 gap-1 rounded-lg border-emerald-300 bg-emerald-50 px-2 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-900/50"
              onClick={abrirSegundaVia}
              disabled={loadingBoleto}
            >
              {loadingBoleto ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Barcode className="h-3.5 w-3.5" />
              )}
              <span className="text-[11px] font-medium">2ª via</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <p className="text-xs">Valida a cobrança no provedor e abre a via atualizada</p>
          </TooltipContent>
        </Tooltip>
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
            <p className="text-xs">Sincronizar com o gateway</p>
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
              Esta transação <strong>não aparecerá novamente</strong> após as próximas sincronizações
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
