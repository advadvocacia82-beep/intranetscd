import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  nomeAtual: string;
  salvando: boolean;
  onConfirmar: (nome: string) => void;
}

export default function RenomearModeloDialog({
  open,
  onOpenChange,
  nomeAtual,
  salvando,
  onConfirmar,
}: Props) {
  const [nome, setNome] = useState(nomeAtual);

  useEffect(() => {
    if (open) setNome(nomeAtual);
  }, [open, nomeAtual]);

  const valido = nome.trim().length > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Renomear modelo</DialogTitle>
          <DialogDescription>Escolha um nome que a equipe reconheça na biblioteca.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (valido) onConfirmar(nome.trim());
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label htmlFor="nome-modelo">Nome do modelo</Label>
            <Input
              id="nome-modelo"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              autoFocus
              maxLength={160}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!valido || salvando}>
              {salvando ? "Salvando…" : "Salvar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
