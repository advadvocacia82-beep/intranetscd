import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuLabel } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Printer, FileText, Copy, Plus, Loader2, ExternalLink, QrCode } from "lucide-react";
import { toast } from "sonner";
import { useAsaasCharge, useGerarCobrancaParaLancamento } from "@/hooks/useAsaasCharge";

interface Props {
  row: {
    id: string;
    tipo: "receita" | "despesa";
    asaas_charge_id?: string | null;
    valor: number;
    data_vencimento: string;
    descricao?: string | null;
    cliente_nome?: string | null;
  };
}

export default function AsaasChargeActions({ row }: Props) {
  const [forma, setForma] = useState<"pix" | "boleto" | "carne">("boleto");
  const [popOpen, setPopOpen] = useState(false);
  const { data: charge, isLoading } = useAsaasCharge(row.asaas_charge_id ?? undefined);
  const gerar = useGerarCobrancaParaLancamento();

  // Despesa: nada
  if (row.tipo !== "receita") {
    return <span className="text-xs text-muted-foreground">—</span>;
  }

  // Cobrança vinculada → menu de impressão
  if (row.asaas_charge_id) {
    if (isLoading) {
      return <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />;
    }
    if (!charge) {
      return <span className="text-xs text-muted-foreground">—</span>;
    }

    const openLink = (url?: string | null) => {
      if (!url) return;
      window.open(url, "_blank", "noopener,noreferrer");
    };

    const copiarPix = async () => {
      if (!charge.pix_qr_code) return;
      try {
        await navigator.clipboard.writeText(charge.pix_qr_code);
        toast.success("Código PIX copiado!");
      } catch {
        toast.error("Não foi possível copiar");
      }
    };

    const copiarBarcode = async () => {
      if (!charge.bank_slip_barcode) return;
      try {
        await navigator.clipboard.writeText(charge.bank_slip_barcode);
        toast.success("Linha digitável copiada!");
      } catch {
        toast.error("Não foi possível copiar");
      }
    };

    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" className="h-8 gap-1">
            <Printer className="h-3.5 w-3.5" />
            <span className="text-xs">Boleto/PIX</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel className="text-xs">
            Cobrança Asaas • {charge.status}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {charge.bank_slip_url && (
            <DropdownMenuItem onClick={() => openLink(charge.bank_slip_url)}>
              <Printer className="h-4 w-4 mr-2" />
              Imprimir boleto / carnê
            </DropdownMenuItem>
          )}
          {charge.invoice_url && (
            <DropdownMenuItem onClick={() => openLink(charge.invoice_url)}>
              <ExternalLink className="h-4 w-4 mr-2" />
              Abrir fatura online
            </DropdownMenuItem>
          )}
          {charge.pix_qr_code && (
            <DropdownMenuItem onClick={copiarPix}>
              <QrCode className="h-4 w-4 mr-2" />
              Copiar código PIX
            </DropdownMenuItem>
          )}
          {charge.bank_slip_barcode && (
            <DropdownMenuItem onClick={copiarBarcode}>
              <Copy className="h-4 w-4 mr-2" />
              Copiar linha digitável
            </DropdownMenuItem>
          )}
          {!charge.bank_slip_url && !charge.invoice_url && !charge.pix_qr_code && (
            <DropdownMenuItem disabled>
              <FileText className="h-4 w-4 mr-2" />
              Sem links disponíveis
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  // Sem cobrança → botão para gerar
  return (
    <Popover open={popOpen} onOpenChange={setPopOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="h-8 gap-1 text-xs">
          <Plus className="h-3.5 w-3.5" />
          Gerar boleto/PIX
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 space-y-3">
        <div className="text-xs font-medium">Forma de pagamento</div>
        <Select value={forma} onValueChange={(v) => setForma(v as any)}>
          <SelectTrigger className="h-9">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="pix">PIX</SelectItem>
            <SelectItem value="boleto">Boleto</SelectItem>
            <SelectItem value="carne">Carnê</SelectItem>
          </SelectContent>
        </Select>
        <Button
          className="w-full"
          size="sm"
          disabled={gerar.isPending}
          onClick={async () => {
            await gerar.mutateAsync({
              lancamento_id: row.id,
              forma_pagamento: forma,
              valor: Number(row.valor),
              vencimento: row.data_vencimento,
              descricao: row.descricao || "Cobrança",
              cliente_nome: row.cliente_nome || "Cliente",
            });
            setPopOpen(false);
          }}
        >
          {gerar.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
          Gerar no Asaas
        </Button>
      </PopoverContent>
    </Popover>
  );
}
