import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Mail, Lock, ArrowRight, ArrowLeft } from "lucide-react";
import { motion } from "framer-motion";
import { PORTAL_WHATSAPP_NUMERO, PORTAL_WHATSAPP_URL } from "@/config/portal";
import logo from "@/assets/logo-scd.jpeg";

export default function PortalRedefinirSenha() {
  const { toast } = useToast();
  // "request" = pedir e-mail; "reset" = definir nova senha (após clicar no link do e-mail)
  const [mode, setMode] = useState<"request" | "reset">("request");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [confirma, setConfirma] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    // Se o Supabase abriu esta página a partir do link do e-mail, o hash conterá type=recovery
    const hash = window.location.hash || "";
    if (hash.includes("type=recovery") || hash.includes("access_token")) {
      setMode("reset");
    }
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setMode("reset");
    });
    return () => subscription.unsubscribe();
  }, []);

  const enviarLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      toast({ variant: "destructive", title: "Informe o e-mail" });
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/portal-cliente/redefinir-senha`,
      });
      if (error) throw error;
      setSent(true);
      toast({ title: "E-mail enviado", description: "Enviamos um link de redefinição para seu e-mail." });
    } catch (err: any) {
      const msg = /not found|invalid/i.test(err.message || "")
        ? "E-mail não localizado."
        : err.message;
      toast({ variant: "destructive", title: "Erro", description: msg });
    } finally {
      setLoading(false);
    }
  };

  const salvarSenha = async (e: React.FormEvent) => {
    e.preventDefault();
    if (senha.length < 6) return toast({ variant: "destructive", title: "Senha muito curta", description: "Mínimo de 6 caracteres." });
    if (senha !== confirma) return toast({ variant: "destructive", title: "Senhas não conferem" });
    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: senha });
      if (error) {
        if (/expired|invalid/i.test(error.message)) throw new Error("Link expirado. Solicite um novo.");
        throw error;
      }
      toast({ title: "Senha alterada com sucesso" });
      await supabase.auth.signOut();
      setTimeout(() => (window.location.href = "/portal-cliente/login"), 800);
    } catch (err: any) {
      toast({ variant: "destructive", title: "Erro", description: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen">
      <div className="hidden lg:flex lg:w-1/2 navy-gradient relative overflow-hidden">
        <div className="relative z-10 flex flex-col justify-center px-16 text-primary-foreground">
          <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.6 }}>
            <img src={logo} alt="ScD Advocacia" className="w-20 h-20 rounded-2xl object-cover mb-8 shadow-lg" />
            <h1 className="text-4xl font-display font-bold mb-4">Redefinir senha</h1>
            <p className="text-lg opacity-80">Portal do Cliente — ScD Advocacia</p>
            <p className="text-sm opacity-70 max-w-md leading-relaxed mt-6">
              Enviaremos um link seguro para você criar uma nova senha.
            </p>
          </motion.div>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-8 bg-background">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md">
          <div className="mb-6">
            <h2 className="text-2xl font-display font-bold text-foreground">
              {mode === "reset" ? "Criar nova senha" : "Esqueci minha senha"}
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              {mode === "reset"
                ? "Escolha uma nova senha de acesso ao portal."
                : "Informe seu e-mail cadastrado para receber o link de redefinição."}
            </p>
          </div>

          {mode === "request" ? (
            <form onSubmit={enviarLink} className="space-y-4">
              <div className="space-y-1.5">
                <Label>E-mail</Label>
                <div className="relative">
                  <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="pl-10" placeholder="seu@email.com" required />
                </div>
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" /> : <>Enviar link <ArrowRight size={16} className="ml-2" /></>}
              </Button>
              {sent && (
                <p className="text-sm text-emerald-600 text-center">
                  Enviamos um link de redefinição para seu e-mail. Verifique sua caixa de entrada.
                </p>
              )}
            </form>
          ) : (
            <form onSubmit={salvarSenha} className="space-y-4">
              <div className="space-y-1.5">
                <Label>Nova senha</Label>
                <div className="relative">
                  <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} className="pl-10" minLength={6} required />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Confirmar nova senha</Label>
                <div className="relative">
                  <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input type="password" value={confirma} onChange={(e) => setConfirma(e.target.value)} className="pl-10" minLength={6} required />
                </div>
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" /> : "Salvar nova senha"}
              </Button>
            </form>
          )}

          <div className="mt-6 space-y-2 text-center">
            <a href="/portal-cliente/login" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
              <ArrowLeft size={14} /> Voltar para o login
            </a>
            <p className="text-xs text-muted-foreground">
              Precisa de ajuda? Fale conosco pelo WhatsApp{" "}
              <a href={PORTAL_WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className="font-medium text-accent hover:underline">
                {PORTAL_WHATSAPP_NUMERO}
              </a>
            </p>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
