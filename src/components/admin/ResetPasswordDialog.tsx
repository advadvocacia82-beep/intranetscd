import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { KeyRound, Mail } from "lucide-react";

interface Props {
  userId: string;
  userName: string;
  email: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function ResetPasswordDialog({ userId, userName, email, open, onOpenChange }: Props) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [sendingLink, setSendingLink] = useState(false);
  const { toast } = useToast();

  const handleSetPassword = async () => {
    if (password.length < 6) {
      toast({ variant: "destructive", title: "Senha curta", description: "Mínimo de 6 caracteres." });
      return;
    }
    if (password !== confirm) {
      toast({ variant: "destructive", title: "Senhas não conferem", description: "Confirme a nova senha." });
      return;
    }
    setLoading(true);
    const { data, error } = await supabase.functions.invoke("admin-user-management", {
      body: { action: "set_password", user_id: userId, password },
    });
    setLoading(false);
    if (error || (data as any)?.error) {
      toast({ variant: "destructive", title: "Erro", description: (data as any)?.error || error?.message || "Falha ao trocar senha." });
      return;
    }
    toast({ title: "Senha atualizada!", description: `Nova senha definida para ${userName}.` });
    setPassword(""); setConfirm("");
    onOpenChange(false);
  };

  const handleSendReset = async () => {
    if (!email) {
      toast({ variant: "destructive", title: "Sem email", description: "Usuário sem email cadastrado." });
      return;
    }
    setSendingLink(true);
    const { data, error } = await supabase.functions.invoke("admin-user-management", {
      body: { action: "send_reset_email", email, redirect_to: `${window.location.origin}/auth` },
    });
    setSendingLink(false);
    if (error || (data as any)?.error) {
      toast({ variant: "destructive", title: "Erro", description: (data as any)?.error || error?.message || "Falha ao enviar email." });
      return;
    }
    toast({ title: "Email enviado", description: `Link de redefinição enviado para ${email}.` });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display flex items-center gap-2">
            <KeyRound size={18} className="text-primary" /> Trocar Senha
          </DialogTitle>
          <DialogDescription>
            {userName} · <span className="font-mono">{email || "sem email"}</span>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label className="text-xs font-medium">Nova senha</Label>
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Mínimo 6 caracteres" minLength={6} />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-medium">Confirmar nova senha</Label>
            <Input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Repita a senha" minLength={6} />
          </div>

          <Button onClick={handleSetPassword} className="w-full" disabled={loading}>
            {loading ? "Salvando..." : "Definir nova senha"}
          </Button>

          <div className="relative">
            <div className="absolute inset-0 flex items-center"><span className="w-full border-t border-border" /></div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-background px-2 text-muted-foreground">ou</span>
            </div>
          </div>

          <Button variant="outline" onClick={handleSendReset} className="w-full" disabled={sendingLink || !email}>
            <Mail size={14} className="mr-2" />
            {sendingLink ? "Enviando..." : "Enviar link de redefinição por email"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
