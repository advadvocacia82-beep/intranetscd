import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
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
import { useToast } from "@/hooks/use-toast";
import { MessageCircle, Send, CheckCircle2 } from "lucide-react";
import { publicAppUrl } from "@/config/publicAppUrl";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function ForgotPasswordDialog({ open, onOpenChange }: Props) {
  const [identifier, setIdentifier] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState<{ maskedPhone?: string } | null>(null);
  const { toast } = useToast();

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim()) {
      toast({ variant: "destructive", title: "Informe seu e-mail ou CPF." });
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke(
        "send-password-reset-wa",
        {
          body: {
            identifier: identifier.trim(),
            redirectTo: `${publicAppUrl()}/auth/reset-password`,
          },
        },
      );
      if (error) {
        const ctx = (error as any).context;
        const details = ctx?.text ? await ctx.text().catch(() => "") : error.message;
        toast({ variant: "destructive", title: "Erro", description: details || error.message });
        return;
      }
      if ((data as any)?.error) {
        toast({ variant: "destructive", title: "Erro", description: (data as any).error });
        return;
      }
      setSent({ maskedPhone: (data as any)?.maskedPhone });
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setIdentifier("");
    setSent(null);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        onOpenChange(v);
        if (!v) reset();
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display">
            <MessageCircle className="h-5 w-5 text-primary" />
            Recuperar senha via WhatsApp
          </DialogTitle>
          <DialogDescription>
            Enviaremos o link de redefinição pelo WhatsApp oficial do escritório.
          </DialogDescription>
        </DialogHeader>

        {sent ? (
          <div className="text-center py-4 space-y-3">
            <div className="mx-auto w-14 h-14 rounded-full bg-success/15 flex items-center justify-center">
              <CheckCircle2 className="h-7 w-7 text-success" />
            </div>
            <div>
              <p className="font-medium">Link enviado!</p>
              <p className="text-sm text-muted-foreground mt-1">
                Confira seu WhatsApp
                {sent.maskedPhone ? (
                  <> em <strong>{sent.maskedPhone}</strong></>
                ) : null}
                . O link é válido por 1 hora.
              </p>
            </div>
            <Button variant="outline" className="w-full" onClick={() => onOpenChange(false)}>
              Fechar
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSend} className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">E-mail ou CPF cadastrado</Label>
              <Input
                autoFocus
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="seu@email.com ou 000.000.000-00"
              />
              <p className="text-xs text-muted-foreground">
                O link será enviado para o WhatsApp que consta no seu cadastro.
              </p>
            </div>
            <div className="flex gap-2 justify-end">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
                Cancelar
              </Button>
              <Button type="submit" disabled={loading} className="gap-2">
                {loading ? (
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" />
                ) : (
                  <>
                    <Send size={14} /> Enviar link
                  </>
                )}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
