import { useRef } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Download } from "lucide-react";
import { linkPublico, type AvaliacaoFormulario } from "./AbaAvaliacaoFormularios";

export default function QrCodeAvaliacaoDialog({
  formulario,
  onFechar,
}: {
  formulario: AvaliacaoFormulario | null;
  onFechar: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  function baixar() {
    const canvas = ref.current?.querySelector("canvas");
    if (!canvas || !formulario) return;
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `qrcode-avaliacao-${formulario.titulo.toLowerCase().replace(/\s+/g, "-")}.png`;
    a.click();
  }

  return (
    <Dialog open={!!formulario} onOpenChange={(v) => !v && onFechar()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>QR Code — {formulario?.titulo}</DialogTitle>
        </DialogHeader>
        <div ref={ref} className="flex justify-center py-4">
          {formulario && (
            <QRCodeCanvas value={linkPublico(formulario.slug ?? formulario.token_publico)} size={220} includeMargin level="M" />
          )}
        </div>
        <Button onClick={baixar} className="w-full">
          <Download className="mr-2 h-4 w-4" />
          Baixar PNG
        </Button>
      </DialogContent>
    </Dialog>
  );
}
