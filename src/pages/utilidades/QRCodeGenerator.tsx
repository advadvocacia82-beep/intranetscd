import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import ModulePage from "@/components/layout/ModulePage";
import { QrCode, Download } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type QRType = "url" | "texto" | "contato";

export default function QRCodeGenerator() {
  const [tipo, setTipo] = useState<QRType>("url");
  const [url, setUrl] = useState("");
  const [texto, setTexto] = useState("");
  const [contato, setContato] = useState({ nome: "", sobrenome: "", telefone: "", email: "", empresa: "", cargo: "" });
  const [corPrimaria, setCorPrimaria] = useState("#1a3a6b");
  const [corFundo, setCorFundo] = useState("#ffffff");
  const [logoFile, setLogoFile] = useState<string | null>(null);

  const getQRValue = () => {
    if (tipo === "url") return url;
    if (tipo === "texto") return texto;
    return `BEGIN:VCARD\nVERSION:3.0\nN:${contato.sobrenome};${contato.nome}\nFN:${contato.nome} ${contato.sobrenome}\nTEL:${contato.telefone}\nEMAIL:${contato.email}\nORG:${contato.empresa}\nTITLE:${contato.cargo}\nEND:VCARD`;
  };

  const qrValue = getQRValue();
  const isValid = qrValue.trim().length > 0;

  const handleDownload = (format: "png" | "svg") => {
    const svgEl = document.getElementById("qr-code-svg");
    if (!svgEl) return;

    if (format === "svg") {
      const svgData = new XMLSerializer().serializeToString(svgEl);
      const blob = new Blob([svgData], { type: "image/svg+xml" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "qrcode.svg";
      link.click();
    } else {
      const svgData = new XMLSerializer().serializeToString(svgEl);
      const canvas = document.createElement("canvas");
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext("2d")!;
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, 512, 512);
        const link = document.createElement("a");
        link.href = canvas.toDataURL("image/png");
        link.download = "qrcode.png";
        link.click();
      };
      img.src = "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(svgData)));
    }
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setLogoFile(reader.result as string);
    reader.readAsDataURL(file);
  };

  return (
    <ModulePage title="Gerador de QR Code" description="Crie QR Codes personalizados" icon={QrCode}>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Form */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Configuração</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label>Tipo de QR Code</Label>
              <Select value={tipo} onValueChange={(v) => setTipo(v as QRType)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="url">URL</SelectItem>
                  <SelectItem value="texto">Texto</SelectItem>
                  <SelectItem value="contato">Contato (vCard)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {tipo === "url" && (
              <div>
                <Label>URL</Label>
                <Input placeholder="https://exemplo.com" value={url} onChange={(e) => setUrl(e.target.value)} />
              </div>
            )}
            {tipo === "texto" && (
              <div>
                <Label>Texto</Label>
                <Textarea placeholder="Seu texto aqui..." value={texto} onChange={(e) => setTexto(e.target.value)} rows={4} />
              </div>
            )}
            {tipo === "contato" && (
              <div className="grid grid-cols-2 gap-3">
                {(["nome", "sobrenome", "telefone", "email", "empresa", "cargo"] as const).map((f) => (
                  <div key={f}>
                    <Label className="capitalize">{f}</Label>
                    <Input value={contato[f]} onChange={(e) => setContato({ ...contato, [f]: e.target.value })} />
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Cor Primária</Label>
                <div className="flex gap-2 items-center">
                  <input type="color" value={corPrimaria} onChange={(e) => setCorPrimaria(e.target.value)} className="w-10 h-10 rounded cursor-pointer border-0" />
                  <Input value={corPrimaria} onChange={(e) => setCorPrimaria(e.target.value)} className="flex-1" />
                </div>
              </div>
              <div>
                <Label>Cor de Fundo</Label>
                <div className="flex gap-2 items-center">
                  <input type="color" value={corFundo} onChange={(e) => setCorFundo(e.target.value)} className="w-10 h-10 rounded cursor-pointer border-0" />
                  <Input value={corFundo} onChange={(e) => setCorFundo(e.target.value)} className="flex-1" />
                </div>
              </div>
            </div>

            <div>
              <Label>Logo (opcional)</Label>
              <Input type="file" accept="image/png,image/jpeg" onChange={handleLogoUpload} />
              {logoFile && <p className="text-xs text-muted-foreground mt-1">Logo carregado ✓</p>}
            </div>
          </CardContent>
        </Card>

        {/* Preview */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Preview</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col items-center gap-4">
            {isValid ? (
              <>
                <div className="p-6 rounded-xl border border-border bg-white">
                  <QRCodeSVG
                    id="qr-code-svg"
                    value={qrValue}
                    size={256}
                    fgColor={corPrimaria}
                    bgColor={corFundo}
                    level="H"
                    imageSettings={logoFile ? { src: logoFile, height: 48, width: 48, excavate: true } : undefined}
                  />
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => handleDownload("png")}>
                    <Download className="mr-1 h-4 w-4" /> PNG
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => handleDownload("svg")}>
                    <Download className="mr-1 h-4 w-4" /> SVG
                  </Button>
                </div>
              </>
            ) : (
              <p className="text-muted-foreground text-sm py-16">Preencha os campos para gerar o QR Code</p>
            )}
          </CardContent>
        </Card>
      </div>
    </ModulePage>
  );
}
