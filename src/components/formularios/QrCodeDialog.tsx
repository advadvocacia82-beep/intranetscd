import { useRef } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Download, Copy } from "lucide-react";
import { toast } from "sonner";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  nome: string;
  link: string;
}

export default function QrCodeDialog({ open, onOpenChange, nome, link }: Props) {
  const wrap = useRef<HTMLDivElement>(null);

  function baixar() {
    const canvas = wrap.current?.querySelector("canvas");
    if (!canvas) return;
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `qrcode-${nome.toLowerCase().replace(/\s+/g, "-")}.png`;
    a.click();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>QR Code — {nome}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col items-center gap-4">
          <div ref={wrap} className="rounded-xl border border-border bg-white p-4">
            <QRCodeCanvas value={link} size={220} includeMargin level="M" />
          </div>
          <p className="break-all text-center text-xs text-muted-foreground">{link}</p>
          <div className="flex w-full gap-2">
            <Button variant="outline" className="flex-1" onClick={() => {
              navigator.clipboard.writeText(link);
              toast.success("Link copiado");
            }}>
              <Copy size={15} className="mr-1.5" /> Copiar link
            </Button>
            <Button className="flex-1" onClick={baixar}>
              <Download size={15} className="mr-1.5" /> Baixar PNG
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
