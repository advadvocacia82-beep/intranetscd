// Botões de ação por linha de lançamento (Pencil/Trash) com confirmação.
import { Pencil, Trash2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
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
  return (
    <div className="flex items-center justify-end gap-1">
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
