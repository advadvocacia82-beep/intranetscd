import { useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { Navigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Mail, Lock, User, ArrowRight, Phone, ShieldCheck, KeyRound } from "lucide-react";
import { motion } from "framer-motion";
import { maskPhone, unmask } from "@/lib/masks";
import { isValidCpf } from "@/lib/br-doc";
import logo from "@/assets/logo-scd.jpeg";

function maskCPF(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  return d.replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");
}
const isEmailFmt = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

export default function PortalCadastro() {
  const [etapa, setEtapa] = useState<1 | 2>(1);
  const [nome, setNome] = useState("");
  const [cpf, setCpf] = useState("");
  const [email, setEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [senha, setSenha] = useState("");
  const [confirma, setConfirma] = useState("");
  const [codigo, setCodigo] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const { user } = useAuth();
  const { toast } = useToast();

  if (user && !done) return <Navigate to="/portal-cliente" replace />;

  const solicitarCodigo = async () => {
    if (!nome.trim()) return toast({ variant: "destructive", title: "Informe o nome completo" });
    if (!isValidCpf(cpf)) return toast({ variant: "destructive", title: "CPF inválido" });
    if (!isEmailFmt(email)) return toast({ variant: "destructive", title: "E-mail inválido" });
    if (unmask(whatsapp).length < 10) return toast({ variant: "destructive", title: "WhatsApp inválido" });
    if (senha.length < 6) return toast({ variant: "destructive", title: "Senha muito curta", description: "Mínimo 6 caracteres." });
    if (senha !== confirma) return toast({ variant: "destructive", title: "As senhas não conferem" });

    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("portal-solicitar-codigo", {
        body: { cpf: unmask(cpf), whatsapp: unmask(whatsapp), nome, finalidade: "cadastro" },
      });
      if (error || (data as any)?.error) throw new Error((data as any)?.error || error!.message);
      toast({ title: "Código enviado", description: "Enviamos um código de 6 dígitos no seu WhatsApp." });
      setEtapa(2);
    } catch (err: any) {
      toast({ variant: "destructive", title: "Erro", description: err.message });
    } finally { setLoading(false); }
  };

  const confirmarCodigo = async () => {
    if (codigo.length !== 6) return toast({ variant: "destructive", title: "Código inválido", description: "Digite os 6 dígitos." });
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("portal-verificar-codigo", {
        body: { cpf: unmask(cpf), whatsapp: unmask(whatsapp), code: codigo, nome, senha, email: email.trim().toLowerCase(), finalidade: "cadastro" },
      });
      const payload = (data as any) || {};
      if (error || payload.error) {
        const titulo = payload.error || error?.message || "Erro ao concluir cadastro";
        const detalhe = payload.detail && payload.detail !== payload.error ? String(payload.detail) : undefined;
        toast({ variant: "destructive", title: titulo, description: detalhe });
        setLoading(false);
        return;
      }
      setDone(true);
      await supabase.auth.signInWithPassword({ email: payload.email, password: senha });
    } catch (err: any) {
      toast({ variant: "destructive", title: "Erro inesperado", description: err.message });
    } finally { setLoading(false); }
  };

  if (done) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="max-w-md w-full text-center space-y-6">
          <img src={logo} alt="ScD Advocacia" className="w-16 h-16 rounded-2xl object-cover mx-auto shadow-lg" />
          <ShieldCheck size={48} className="mx-auto text-primary" />
          <h1 className="text-2xl font-display font-bold text-foreground">Cadastro concluído!</h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Seu acesso ao Portal do Cliente foi criado. Estamos vinculando seus processos...
          </p>
          <Button onClick={() => (window.location.href = "/portal-cliente")}>Entrar no Portal</Button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen">
      <div className="hidden lg:flex lg:w-1/2 navy-gradient relative overflow-hidden">
        <div className="relative z-10 flex flex-col justify-center px-16 text-primary-foreground">
          <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.6 }}>
            <img src={logo} alt="ScD Advocacia" className="w-20 h-20 rounded-2xl object-cover mb-8 shadow-lg" />
            <h1 className="text-4xl font-display font-bold mb-4">Portal do Cliente</h1>
            <p className="text-lg opacity-80 mb-2">ScD Advocacia</p>
            <p className="text-sm opacity-70 max-w-md leading-relaxed mt-6">
              Verificamos sua identidade pelo WhatsApp para garantir a segurança dos seus dados.
            </p>
          </motion.div>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-8 bg-background">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md">
          <div className="mb-6">
            <h2 className="text-2xl font-display font-bold text-foreground">
              {etapa === 1 ? "Criar Conta" : "Confirmar código"}
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              {etapa === 1 ? "Preencha seus dados. Enviaremos um código no seu WhatsApp." : `Digite o código enviado para ${whatsapp}.`}
            </p>
          </div>

          {etapa === 1 ? (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label>Nome Completo *</Label>
                <div className="relative">
                  <User size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input value={nome} onChange={(e) => setNome(e.target.value)} className="pl-10" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>CPF *</Label>
                <Input value={cpf} onChange={(e) => setCpf(maskCPF(e.target.value))} placeholder="000.000.000-00" maxLength={14} />
              </div>
              <div className="space-y-1.5">
                <Label>E-mail *</Label>
                <div className="relative">
                  <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="pl-10" placeholder="seu@email.com" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>WhatsApp *</Label>
                <div className="relative">
                  <Phone size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input value={whatsapp} onChange={(e) => setWhatsapp(maskPhone(e.target.value))} className="pl-10" maxLength={15} placeholder="(00) 00000-0000" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Senha *</Label>
                <div className="relative">
                  <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} className="pl-10" minLength={6} placeholder="Mínimo 6 caracteres" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Confirmar senha *</Label>
                <div className="relative">
                  <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input type="password" value={confirma} onChange={(e) => setConfirma(e.target.value)} className="pl-10" minLength={6} placeholder="Repita a senha" />
                </div>
              </div>
              <Button className="w-full" onClick={solicitarCodigo} disabled={loading}>
                {loading ? <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" /> : <>Enviar código no WhatsApp <ArrowRight size={16} className="ml-2" /></>}
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label>Código de 6 dígitos</Label>
                <div className="relative">
                  <KeyRound size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input value={codigo} onChange={(e) => setCodigo(e.target.value.replace(/\D/g, "").slice(0, 6))} className="pl-10 tracking-[0.5em] text-center text-lg" maxLength={6} placeholder="000000" />
                </div>
              </div>
              <Button className="w-full" onClick={confirmarCodigo} disabled={loading}>
                {loading ? <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" /> : "Confirmar e criar conta"}
              </Button>
              <Button variant="ghost" className="w-full" onClick={() => setEtapa(1)} disabled={loading}>Voltar</Button>
            </div>
          )}

          <div className="mt-6 text-center">
            <a href="/portal-cliente/login" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
              Já tem conta? <span className="font-medium text-accent">Faça login</span>
            </a>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
