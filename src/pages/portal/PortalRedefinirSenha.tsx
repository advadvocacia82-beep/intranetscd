import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Lock, ArrowRight, ArrowLeft, KeyRound, IdCard } from "lucide-react";
import { motion } from "framer-motion";
import { PORTAL_WHATSAPP_NUMERO, PORTAL_WHATSAPP_URL } from "@/config/portal";
import { unmask } from "@/lib/masks";
import logo from "@/assets/logo-scd.jpeg";

function maskCPF(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  return d.replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");
}

export default function PortalRedefinirSenha() {
  const { toast } = useToast();
  const [etapa, setEtapa] = useState<1 | 2 | 3>(1);
  const [cpf, setCpf] = useState("");
  const [codigo, setCodigo] = useState("");
  const [senha, setSenha] = useState("");
  const [confirma, setConfirma] = useState("");
  const [loading, setLoading] = useState(false);
  const [mascaraWa, setMascaraWa] = useState("");

  const solicitarCodigo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (unmask(cpf).length !== 11) return toast({ variant: "destructive", title: "CPF inválido" });
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("portal-solicitar-codigo", {
        body: { cpf: unmask(cpf), finalidade: "recuperar_senha" },
      });
      if (error || (data as any)?.error) throw new Error((data as any)?.error || error!.message);
      // Máscara pelo lookup (não expõe telefone completo)
      try {
        const { data: look } = await supabase.functions.invoke("portal-lookup-email", { body: { identifier: unmask(cpf) } });
        const wa = (look as any)?.whatsapp || "";
        if (wa.length >= 4) setMascaraWa(`•••••${wa.slice(-4)}`);
      } catch { /* opcional */ }
      toast({ title: "Código enviado", description: "Enviamos um código de 6 dígitos no seu WhatsApp cadastrado." });
      setEtapa(2);
    } catch (err: any) {
      toast({ variant: "destructive", title: "Erro", description: err.message });
    } finally { setLoading(false); }
  };

  const confirmarESalvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (codigo.length !== 6) return toast({ variant: "destructive", title: "Código inválido" });
    if (senha.length < 6) return toast({ variant: "destructive", title: "Senha muito curta", description: "Mínimo 6 caracteres." });
    if (senha !== confirma) return toast({ variant: "destructive", title: "As senhas não conferem" });
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("portal-verificar-codigo", {
        body: { cpf: unmask(cpf), code: codigo, senha, finalidade: "recuperar_senha" },
      });
      if (error || (data as any)?.error) throw new Error((data as any)?.error || error!.message);
      toast({ title: "Senha alterada com sucesso" });
      setEtapa(3);
      setTimeout(() => (window.location.href = "/portal-cliente/login"), 1200);
    } catch (err: any) {
      toast({ variant: "destructive", title: "Erro", description: err.message });
    } finally { setLoading(false); }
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
              Enviaremos um código de 6 dígitos pelo WhatsApp cadastrado para você criar uma nova senha.
            </p>
          </motion.div>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-8 bg-background">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md">
          <div className="mb-6">
            <h2 className="text-2xl font-display font-bold text-foreground">
              {etapa === 1 ? "Esqueci minha senha" : etapa === 2 ? "Confirmar código" : "Senha atualizada"}
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              {etapa === 1 && "Informe seu CPF. Enviaremos um código pelo WhatsApp cadastrado."}
              {etapa === 2 && `Digite o código enviado no WhatsApp ${mascaraWa ? `(${mascaraWa})` : ""} e defina a nova senha.`}
              {etapa === 3 && "Redirecionando para o login..."}
            </p>
          </div>

          {etapa === 1 && (
            <form onSubmit={solicitarCodigo} className="space-y-4">
              <div className="space-y-1.5">
                <Label>CPF</Label>
                <div className="relative">
                  <IdCard size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input value={cpf} onChange={(e) => setCpf(maskCPF(e.target.value))} className="pl-10" placeholder="000.000.000-00" maxLength={14} required />
                </div>
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" /> : <>Enviar código no WhatsApp <ArrowRight size={16} className="ml-2" /></>}
              </Button>
            </form>
          )}

          {etapa === 2 && (
            <form onSubmit={confirmarESalvar} className="space-y-4">
              <div className="space-y-1.5">
                <Label>Código de 6 dígitos</Label>
                <div className="relative">
                  <KeyRound size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input value={codigo} onChange={(e) => setCodigo(e.target.value.replace(/\D/g, "").slice(0, 6))} className="pl-10 tracking-[0.5em] text-center text-lg" maxLength={6} placeholder="000000" />
                </div>
              </div>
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
              <Button type="button" variant="ghost" className="w-full" onClick={() => setEtapa(1)} disabled={loading}>Voltar</Button>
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
