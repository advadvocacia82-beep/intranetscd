import { useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { Navigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { User, Lock, ArrowRight } from "lucide-react";
import { motion } from "framer-motion";
import logo from "@/assets/logo-scd.jpeg";

export default function PortalLogin() {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const { user } = useAuth();
  const { toast } = useToast();

  if (user) return <Navigate to="/portal-cliente" replace />;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      let email = identifier.trim();
      // Se não é e-mail, faz lookup por CPF
      if (!email.includes("@")) {
        const { data, error } = await supabase.functions.invoke("portal-lookup-email", {
          body: { identifier: email },
        });
        if (error || (data as any)?.error) throw new Error((data as any)?.error || error!.message);
        email = (data as any).email;
      }
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        toast({
          variant: "destructive",
          title: "Erro ao entrar",
          description: error.message === "Invalid login credentials" ? "E-mail/CPF ou senha incorretos." : error.message,
        });
      }
    } catch (err: any) {
      toast({ variant: "destructive", title: "Erro ao entrar", description: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen">
      <div className="hidden lg:flex lg:w-1/2 navy-gradient relative overflow-hidden">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-20 left-20 w-64 h-64 rounded-full border border-primary-foreground/20" />
          <div className="absolute bottom-32 right-16 w-96 h-96 rounded-full border border-primary-foreground/10" />
        </div>
        <div className="relative z-10 flex flex-col justify-center px-16 text-primary-foreground">
          <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.6 }}>
            <img src={logo} alt="ScD Advocacia" className="w-20 h-20 rounded-2xl object-cover mb-8 shadow-lg" />
            <h1 className="text-4xl font-display font-bold mb-4">Portal do Cliente</h1>
            <p className="text-lg opacity-80">ScD Advocacia</p>
            <p className="text-sm opacity-60 max-w-md leading-relaxed mt-6">
              Acompanhe seus processos, visualize documentos e comunique-se com seu advogado de forma segura.
            </p>
          </motion.div>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-8 bg-background">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md">
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <img src={logo} alt="ScD Advocacia" className="w-12 h-12 rounded-xl object-cover" />
            <div>
              <h1 className="text-lg font-display font-bold text-foreground">Portal do Cliente</h1>
              <p className="text-xs text-muted-foreground">ScD Advocacia</p>
            </div>
          </div>

          <div className="mb-6">
            <h2 className="text-2xl font-display font-bold text-foreground">Bem-vindo de volta</h2>
            <p className="text-sm text-muted-foreground mt-1">Entre com seu e-mail ou CPF e a senha</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">E-mail ou CPF</Label>
              <div className="relative">
                <User size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input type="text" placeholder="seu@email.com ou 000.000.000-00" value={identifier} onChange={(e) => setIdentifier(e.target.value)} className="pl-10" required />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">Senha</Label>
              <div className="relative">
                <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input type="password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} className="pl-10" minLength={6} required />
              </div>
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? (
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" />
              ) : (
                <>Entrar <ArrowRight size={16} className="ml-2" /></>
              )}
            </Button>
          </form>

          <div className="mt-6 space-y-2 text-center">
            <a href="/portal-cliente/cadastro" className="block text-sm text-muted-foreground hover:text-foreground transition-colors">
              Não tem conta? <span className="font-medium text-accent">Criar cadastro</span>
            </a>
            <a href="/portal-cliente/redefinir-senha" className="block text-sm text-muted-foreground hover:text-foreground transition-colors">
              Esqueci ou quero <span className="font-medium text-accent">redefinir minha senha</span>
            </a>
            <div>
              <a href="/" className="text-xs text-muted-foreground hover:text-foreground underline-offset-2 hover:underline">← Voltar ao site</a>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
