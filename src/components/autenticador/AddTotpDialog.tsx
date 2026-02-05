import { useState, useRef, useCallback } from "react";
import jsQR from "jsqr";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Upload, QrCode, KeyRound, AlertCircle, CheckCircle2 } from "lucide-react";
import { parseOtpAuthUri, parseGoogleAuthMigration, TotpEntry } from "@/lib/totp";
import { useToast } from "@/hooks/use-toast";

interface AddTotpDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: (entries: TotpEntry[]) => Promise<void>;
}

export default function AddTotpDialog({ open, onOpenChange, onAdd }: AddTotpDialogProps) {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [parsedEntries, setParsedEntries] = useState<TotpEntry[]>([]);
  const [parseError, setParseError] = useState("");

  // Manual entry state
  const [manualName, setManualName] = useState("");
  const [manualIssuer, setManualIssuer] = useState("");
  const [manualSecret, setManualSecret] = useState("");

  const resetState = useCallback(() => {
    setParsedEntries([]);
    setParseError("");
    setManualName("");
    setManualIssuer("");
    setManualSecret("");
    setLoading(false);
  }, []);

  const handleOpenChange = (v: boolean) => {
    if (!v) resetState();
    onOpenChange(v);
  };

  const processQrData = (data: string) => {
    setParseError("");
    setParsedEntries([]);

    // Try Google Authenticator migration format first
    if (data.startsWith("otpauth-migration://")) {
      const entries = parseGoogleAuthMigration(data);
      if (entries.length > 0) {
        setParsedEntries(entries);
        return;
      }
    }

    // Try standard otpauth:// URI
    if (data.startsWith("otpauth://")) {
      const entry = parseOtpAuthUri(data);
      if (entry) {
        setParsedEntries([entry]);
        return;
      }
    }

    setParseError("QR Code não reconhecido. Use um QR Code do Google Authenticator ou um URI otpauth:// válido.");
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    setParseError("");
    setParsedEntries([]);

    try {
      const img = new Image();
      const url = URL.createObjectURL(file);

      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("Erro ao carregar a imagem"));
        img.src = url;
      });

      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

      URL.revokeObjectURL(url);

      const qrCode = jsQR(imageData.data, imageData.width, imageData.height);
      if (!qrCode) {
        setParseError("Nenhum QR Code encontrado na imagem. Tente com uma imagem mais nítida.");
        return;
      }

      processQrData(qrCode.data);
    } catch {
      setParseError("Erro ao processar a imagem. Tente novamente.");
    } finally {
      setLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleManualAdd = async () => {
    if (!manualName.trim() || !manualSecret.trim()) {
      toast({ title: "Preencha nome e secret", variant: "destructive" });
      return;
    }

    const cleanSecret = manualSecret.replace(/\s+/g, "").toUpperCase();
    const entry: TotpEntry = {
      name: manualName.trim(),
      issuer: manualIssuer.trim(),
      secret: cleanSecret,
      algorithm: "SHA1",
      digits: 6,
      period: 30,
    };

    setLoading(true);
    try {
      await onAdd([entry]);
      handleOpenChange(false);
    } catch {
      toast({ title: "Erro ao adicionar código", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmParsed = async () => {
    if (parsedEntries.length === 0) return;
    setLoading(true);
    try {
      await onAdd(parsedEntries);
      handleOpenChange(false);
    } catch {
      toast({ title: "Erro ao adicionar códigos", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <QrCode className="text-primary" size={20} />
            Adicionar Códigos TOTP
          </DialogTitle>
          <DialogDescription>
            Faça upload de um QR Code do Google Authenticator ou insira o código manualmente.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="qr" className="mt-2">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="qr" className="gap-1.5">
              <Upload size={14} /> QR Code
            </TabsTrigger>
            <TabsTrigger value="manual" className="gap-1.5">
              <KeyRound size={14} /> Manual
            </TabsTrigger>
          </TabsList>

          {/* QR Code Upload Tab */}
          <TabsContent value="qr" className="space-y-4 mt-4">
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-border rounded-lg p-8 text-center cursor-pointer hover:border-primary/50 hover:bg-muted/30 transition-colors"
            >
              <Upload className="mx-auto mb-3 text-muted-foreground" size={32} />
              <p className="text-sm font-medium text-foreground">
                Clique para fazer upload do QR Code
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Suporta QR Codes individuais e exportação do Google Authenticator
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleFileUpload}
              />
            </div>

            {loading && (
              <div className="flex items-center justify-center gap-2 py-3">
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                <span className="text-sm text-muted-foreground">Processando QR Code...</span>
              </div>
            )}

            {parseError && (
              <div className="flex items-start gap-2 p-3 bg-destructive/10 border border-destructive/20 rounded-lg">
                <AlertCircle size={16} className="text-destructive shrink-0 mt-0.5" />
                <p className="text-sm text-destructive">{parseError}</p>
              </div>
            )}

            {parsedEntries.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-primary" />
                  <span className="text-sm font-medium">
                    {parsedEntries.length} código(s) encontrado(s)
                  </span>
                </div>
                <div className="max-h-48 overflow-y-auto space-y-2">
                  {parsedEntries.map((entry, i) => (
                    <div
                      key={i}
                      className="flex items-center gap-2 p-2.5 bg-muted/50 rounded-lg"
                    >
                      <div className="w-7 h-7 rounded bg-primary/10 text-primary flex items-center justify-center text-xs font-bold">
                        {(entry.issuer || entry.name).charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium truncate">{entry.name}</p>
                        {entry.issuer && (
                          <p className="text-[11px] text-muted-foreground truncate">
                            {entry.issuer}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                <Button onClick={handleConfirmParsed} disabled={loading} className="w-full">
                  {loading ? "Adicionando..." : `Adicionar ${parsedEntries.length} código(s)`}
                </Button>
              </div>
            )}
          </TabsContent>

          {/* Manual Entry Tab */}
          <TabsContent value="manual" className="space-y-4 mt-4">
            <div className="space-y-3">
              <div>
                <Label htmlFor="name">Nome do Tribunal / Serviço *</Label>
                <Input
                  id="name"
                  placeholder="Ex: TRF-1, TJ-SP, PJe"
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="issuer">Emissor (opcional)</Label>
                <Input
                  id="issuer"
                  placeholder="Ex: Google, Microsoft"
                  value={manualIssuer}
                  onChange={(e) => setManualIssuer(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="secret">Chave Secreta (Base32) *</Label>
                <Input
                  id="secret"
                  placeholder="Ex: JBSWY3DPEHPK3PXP"
                  value={manualSecret}
                  onChange={(e) => setManualSecret(e.target.value)}
                  className="font-mono"
                />
                <p className="text-[11px] text-muted-foreground mt-1">
                  A chave secreta fornecida pelo serviço de autenticação
                </p>
              </div>
            </div>
            <Button onClick={handleManualAdd} disabled={loading} className="w-full">
              {loading ? "Adicionando..." : "Adicionar Código"}
            </Button>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
