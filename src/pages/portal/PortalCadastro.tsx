import { useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { Navigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Mail, Lock, User, ArrowRight, Phone } from "lucide-react";
import { motion } from "framer-motion";
import { maskPhone, unmask } from "@/lib/masks";
import logo from "@/assets/logo-scd.jpeg";

export default function PortalCadastro() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const { user } = useAuth();
  const { toast } = useToast();

  if (user) {
    return <Navigate to="/portal" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim() || password.length < 6) {
      toast({ variant: "destructive", title: "Erro", description: "Preencha todos os campos obrigatórios." });
      return;
    }

    setLoading(true);
    try {
      // Sign up with role indicator
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: fullName, phone: unmask(phone), is_client: true },
          emailRedirectTo: window.location.origin + "/portal",
        },
      });
      if (error) throw error;

      // Assign cliente role via edge function
      if (data.session) {
        try {
          await supabase.functions.invoke("assign-client-role", {
            headers: { Authorization: `Bearer ${data.session.access_token}` },
          });
        } catch (e) {
          console.warn("Could not auto-assign client role:", e);
        }
      }

      setDone(true);
      toast({
        title: "Cadastro realizado!",
        description: "Verifique seu email para confirmar sua conta. O escritório irá aprovar seu acesso em breve.",
      });
    } catch (err: any) {
      toast({ variant: "destructive", title: "Erro ao cadastrar", description: err.message });
    } finally {
      setLoading(false);
    }
  };

  if (done) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="max-w-md w-full text-center space-y-6">
          <img src={logo} alt="ScD Advocacia" className="w-16 h-16 rounded-2xl object-cover mx-auto shadow-lg" />
          <h1 className="text-2xl font-display font-bold text-foreground">Cadastro Enviado!</h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Verifique seu email para confirmar sua conta. Após a confirmação, o escritório irá aprovar seu acesso ao portal.
          </p>
          <Button variant="outline" onClick={() => window.location.href = "/portal/login"}>
            Ir para Login
          </Button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen">
      {/* Left Panel */}
      <div className="hidden lg:flex lg:w-1/2 navy-gradient relative overflow-hidden">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-20 left-20 w-64 h-64 rounded-full border border-primary-foreground/20" />
          <div className="absolute bottom-32 right-16 w-96 h-96 rounded-full border border-primary-foreground/10" />
        </div>
        <div className="relative z-10 flex flex-col justify-center px-16 text-primary-foreground">
          <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.6 }}>
            <img src={logo} alt="ScD Advocacia" className="w-20 h-20 rounded-2xl object-cover mb-8 shadow-lg" />
            <h1 className="text-4xl font-display font-bold mb-4">Portal do Cliente</h1>
            <p className="text-lg opacity-80 mb-2">ScD Advocacia</p>
            <p className="text-sm opacity-60 max-w-md leading-relaxed mt-6">
              Acompanhe seus processos, visualize documentos e comunique-se diretamente com seu advogado.
            </p>
          </motion.div>
        </div>
      </div>

      {/* Right Panel */}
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
            <h2 className="text-2xl font-display font-bold text-foreground">Criar Conta de Cliente</h2>
            <p className="text-sm text-muted-foreground mt-1">Preencha seus dados para acessar o portal</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">Nome Completo *</Label>
              <div className="relative">
                <User size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input placeholder="Seu nome completo" value={fullName} onChange={(e) => setFullName(e.target.value)} className="pl-10" required />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">Email *</Label>
              <div className="relative">
                <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input type="email" placeholder="seu@email.com" value={email} onChange={(e) => setEmail(e.target.value)} className="pl-10" required />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">Telefone</Label>
              <div className="relative">
                <Phone size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input placeholder="(00) 00000-0000" value={phone} onChange={(e) => setPhone(maskPhone(e.target.value))} className="pl-10" maxLength={15} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">Senha *</Label>
              <div className="relative">
                <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input type="password" placeholder="Mínimo 6 caracteres" value={password} onChange={(e) => setPassword(e.target.value)} className="pl-10" minLength={6} required />
              </div>
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? (
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" />
              ) : (
                <>Cadastrar <ArrowRight size={16} className="ml-2" /></>
              )}
            </Button>
          </form>

          <div className="mt-6 text-center">
            <a href="/portal/login" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
              Já tem conta? <span className="font-medium text-accent">Faça login</span>
            </a>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
