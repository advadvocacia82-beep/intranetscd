import { ExternalLink, Copy, Mail, FileText, QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";

export interface BoletoInfo {
  id: string;
  invoiceUrl?: string | null;
  bankSlipUrl?: string | null;
  paymentBookUrl?: string | null;
  pixPayload?: string | null;
  pixImage?: string | null;
  value?: number;
  dueDate?: string;
  parcela?: string;
  status?: string;
  billingType?: string;
}

interface Props {
  boletos: BoletoInfo[];
  onEnviarEmail?: (id: string) => void;
}

export default function BoletoViewer({ boletos, onEnviarEmail }: Props) {
  if (!boletos.length) return null;

  const carneUrl = boletos.find((b) => b.paymentBookUrl)?.paymentBookUrl;

  const copy = async (url?: string | null) => {
    if (!url) return;
    await navigator.clipboard.writeText(url);
    toast.success("Link copiado!");
  };

  return (
    <Card className="border-primary/40">
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <FileText size={16} className="text-primary" />
          {boletos.length > 1 ? `${boletos.length} cobranças geradas` : "Cobrança gerada"}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {boletos.filter((b) => b.pixPayload || b.pixImage).map((b) => (
          <div key={`pix-${b.id}`} className="rounded-md border bg-primary/5 p-3 space-y-2">
            <div className="flex items-center gap-2 text-sm font-medium">
              <QrCode size={16} className="text-primary" /> Pix
            </div>
            {b.pixImage && (
              <img
                src={`data:image/png;base64,${b.pixImage}`}
                alt="QR Code Pix"
                className="mx-auto h-44 w-44 rounded bg-background p-2"
              />
            )}
            {b.pixPayload && (
              <div className="flex gap-2">
                <input
                  readOnly
                  value={b.pixPayload}
                  className="flex-1 truncate rounded border bg-background px-2 py-1 text-xs"
                />
                <Button size="sm" variant="outline" onClick={() => copy(b.pixPayload!)}>
                  <Copy size={12} /> Copiar
                </Button>
              </div>
            )}
          </div>
        ))}
        {carneUrl && (
          <div className="flex items-center justify-between rounded-md border bg-primary/5 px-3 py-2">
            <span className="text-sm font-medium">Carnê completo (PDF)</span>
            <div className="flex gap-2">
              <Button asChild size="sm" variant="default">
                <a href={carneUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink size={14} /> Abrir carnê
                </a>
              </Button>
              <Button size="sm" variant="outline" onClick={() => copy(carneUrl)}>
                <Copy size={14} /> Copiar
              </Button>
            </div>
          </div>
        )}
        <div className="divide-y rounded-md border">
          {boletos.map((b) => (
            <div
              key={b.id}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
            >
              <div className="flex-1 min-w-0">
                <p className="font-medium truncate">
                  {b.parcela ? `Parcela ${b.parcela}` : "Pagamento único"}
                  {b.value != null && (
                    <span className="ml-2 text-muted-foreground">
                      {b.value.toLocaleString("pt-BR", {
                        style: "currency",
                        currency: "BRL",
                      })}
                    </span>
                  )}
                </p>
                {b.dueDate && (
                  <p className="text-xs text-muted-foreground">Vence em {b.dueDate}</p>
                )}
              </div>
              <div className="flex flex-wrap gap-1">
                {b.bankSlipUrl && (
                  <Button asChild size="sm" variant="outline">
                    <a href={b.bankSlipUrl} target="_blank" rel="noopener noreferrer">
                      <ExternalLink size={12} /> Boleto
                    </a>
                  </Button>
                )}
                {b.invoiceUrl && (
                  <Button size="sm" variant="ghost" onClick={() => copy(b.invoiceUrl)}>
                    <Copy size={12} /> Link
                  </Button>
                )}
                {onEnviarEmail && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => onEnviarEmail(b.id)}
                  >
                    <Mail size={12} /> E-mail
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
