// Botões de ação por linha de lançamento (2ª via / Pencil / Trash) com confirmação.
import { useState } from "react";
import { Pencil, Trash2, Loader2, Barcode } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { obterSegundaViaBoleto } from "@/lib/asaas-segunda-via";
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

  const abrirSegundaVia = async () => {
    if (!hasAsaas || loadingBoleto) return;
    setLoadingBoleto(true);
    // A aba precisa nascer durante o clique para não ser bloqueada. Não use URL
    // blob aqui: ela é temporária e pode resultar em ERR_FILE_NOT_FOUND quando
    // o navegador posterga/recarrega a nova aba antes do redirecionamento.
    const loadingHtml = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>2ª via do boleto</title></head><body style="margin:0;display:grid;min-height:100vh;place-items:center;background:#f8fafc;color:#0f172a;font:16px system-ui"><main style="text-align:center"><strong>Buscando a 2ª via do boleto…</strong><p style="color:#64748b">Aguarde enquanto consultamos o Asaas.</p></main></body></html>`;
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
      const { url } = await obterSegundaViaBoleto(String(row.asaas_charge_id));
      if (aba && !aba.closed) {
        aba.location.replace(url);
      } else {
        const nova = window.open(url, "_blank");
        if (!nova) {
          // Popup bloqueado — navega na própria aba como último recurso.
          window.location.assign(url);
        }
      }
      toast.success("2ª via do boleto aberta em nova aba.");
    } catch (e: any) {
      try { aba?.close(); } catch { /* ignore */ }
      toast.error(e?.message || "Não foi possível abrir a 2ª via do boleto.");
    } finally {
      setLoadingBoleto(false);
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
            <p className="text-xs">2ª via do boleto (atualizada no Asaas)</p>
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
