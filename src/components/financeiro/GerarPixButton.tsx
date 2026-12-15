/** Botão "Gerar Pix" de uma cobrança em aberto. Paga ou cancelada: desabilitado, com o motivo. */
import { useState } from "react";
import { QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import PixCobrancaDialog from "@/components/financeiro/PixCobrancaDialog";
import { botaoPixHabilitado } from "../../../supabase/functions/_shared/pix-regras";

interface Props {
  asaasId: string | null | undefined;
  /** Status da cobrança (Asaas) ou do lançamento; o servidor confere de novo ao vivo. */
  status?: string | null;
  lancamentoId?: string | null;
  clienteNome?: string | null;
  formato?: "botao" | "icone";
  rotulo?: string;
  className?: string;
}

export default function GerarPixButton({ asaasId, status, lancamentoId, clienteNome, formato = "botao", rotulo = "Gerar Pix", className }: Props) {
  const [open, setOpen] = useState(false);
  const av = asaasId ? botaoPixHabilitado(status) : { pode: false, motivo: "Sem cobrança no Asaas." };
  return (
    <>
      {/* Aviso nativo (title): aparece também com o botão desabilitado e não pesa em listas grandes. */}
      <span className="inline-flex" title={av.pode ? "Gera o Pix desta cobrança agora (QR Code e Copia e Cola)" : av.motivo} onClick={(e) => e.stopPropagation()}>
        <Button
          size={formato === "icone" ? "icon" : "sm"}
          variant={formato === "icone" ? "ghost" : "outline"}
          className={cn(formato === "icone" ? "h-8 w-8" : "h-7 gap-1 rounded-lg px-2", className)}
          disabled={!av.pode}
          onClick={() => setOpen(true)}
          aria-label="Gerar Pix"
        >
          <QrCode className={formato === "icone" ? "h-4 w-4" : "h-3.5 w-3.5"} />
          {formato === "botao" && <span className="text-[11px] font-medium">{rotulo}</span>}
        </Button>
      </span>
      {open && (
        <PixCobrancaDialog open={open} onOpenChange={setOpen} asaasId={asaasId} lancamentoId={lancamentoId} clienteNome={clienteNome} />
      )}
    </>
  );
}
