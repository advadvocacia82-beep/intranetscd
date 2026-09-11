import { useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { Navigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Mail, Lock, User, ArrowRight, Phone, MapPin, Calendar, CreditCard, Eye, EyeOff, ShieldCheck, Sparkles } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { maskCPF, maskPhone, maskCEP, unmask } from "@/lib/masks";
import { fetchAddressByCEP } from "@/lib/cep";
import { lovable } from "@/integrations/lovable/index";
import logo from "@/assets/logo-scd.jpeg";
import ForgotPasswordDialog from "@/components/auth/ForgotPasswordDialog";

export default function AuthPage() {
  const [isLogin, setIsLogin] = useState(true);
  const [step, setStep] = useState(1); // 1 = personal, 2 = address
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [joinDate, setJoinDate] = useState("");
  const [phone, setPhone] = useState("");
  const [cpf, setCpf] = useState("");
  const [cep, setCep] = useState("");
  const [address, setAddress] = useState("");
  const [addressNumber, setAddressNumber] = useState("");
  const [complement, setComplement] = useState("");
  const [neighborhood, setNeighborhood] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingCep, setLoadingCep] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const { signIn, signUp, user } = useAuth();
  const { toast } = useToast();

  if (user) {
    return <Navigate to="/" replace />;
  }

  const handleCepBlur = async () => {
    const cleanCep = unmask(cep);
    if (cleanCep.length !== 8) return;
    setLoadingCep(true);
    const data = await fetchAddressByCEP(cep);
    if (data) {
      setAddress(data.address);
      setNeighborhood(data.neighborhood);
      setCity(data.city);
      setState(data.state);
    } else {
      toast({ variant: "destructive", title: "CEP não encontrado", description: "Verifique o CEP informado." });
    }
    setLoadingCep(false);
  };

  const handleGoogleLogin = async () => {
    setLoading(true);
    try {
      const { error } = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: window.location.origin,
      });
      if (error) {
        toast({ variant: "destructive", title: "Erro", description: error.message });
      }
    } finally {
      setLoading(false);
    }
  };

  const validateStep1 = () => {
    if (!fullName.trim()) { toast({ variant: "destructive", title: "Erro", description: "Informe seu nome completo." }); return false; }
    if (!email.trim()) { toast({ variant: "destructive", title: "Erro", description: "Informe seu email." }); return false; }
    if (!password || password.length < 6) { toast({ variant: "destructive", title: "Erro", description: "A senha deve ter no mínimo 6 caracteres." }); return false; }
    if (!birthDate) { toast({ variant: "destructive", title: "Erro", description: "Informe sua data de nascimento." }); return false; }
    if (!joinDate) { toast({ variant: "destructive", title: "Erro", description: "Informe a data de ingresso." }); return false; }
    if (unmask(phone).length < 10) { toast({ variant: "destructive", title: "Erro", description: "Informe um telefone válido." }); return false; }
    if (unmask(cpf).length !== 11) { toast({ variant: "destructive", title: "Erro", description: "Informe um CPF válido." }); return false; }
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (isLogin) {
      setLoading(true);
      try {
        const { error } = await signIn(email, password);
        if (error) {
          toast({
            variant: "destructive",
            title: "Erro ao entrar",
            description: error.message === "Invalid login credentials"
              ? "Email ou senha incorretos."
              : error.message === "Email not confirmed"
              ? "Seu email ainda não foi confirmado. Verifique sua caixa de entrada ou contate o administrador."
              : error.message,
          });
        }
      } finally {
        setLoading(false);
      }
      return;
    }

    // Registration flow
    if (step === 1) {
      if (!validateStep1()) return;
      setStep(2);
      return;
    }

    // Step 2 - address + submit
    if (unmask(cep).length !== 8) {
      toast({ variant: "destructive", title: "Erro", description: "Informe um CEP válido." });
      return;
    }
    if (!addressNumber.trim()) {
      toast({ variant: "destructive", title: "Erro", description: "Informe o número do endereço." });
      return;
    }

    setLoading(true);
    try {
      const { error } = await signUp(email, password, fullName, {
        birth_date: birthDate,
        join_date: joinDate,
        phone: unmask(phone),
        cpf: unmask(cpf),
        cep: unmask(cep),
        address,
        address_number: addressNumber,
        complement,
        neighborhood,
        city,
        state,
      });
      if (error) {
        toast({ variant: "destructive", title: "Erro ao cadastrar", description: error.message });
      } else {
        toast({
          title: "Cadastro realizado!",
          description: "Seu cadastro foi enviado com sucesso! Aguarde a aprovação do administrador para acessar o sistema.",
        });
        setIsLogin(true);
        setStep(1);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen">
      {/* Left Panel - Brand */}
      <div className="hidden lg:flex lg:w-1/2 navy-gradient relative overflow-hidden">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-20 left-20 w-64 h-64 rounded-full border border-primary-foreground/20" />
          <div className="absolute bottom-32 right-16 w-96 h-96 rounded-full border border-primary-foreground/10" />
          <div className="absolute top-1/2 left-1/3 w-48 h-48 rounded-full border border-primary-foreground/15" />
        </div>
        <div className="relative z-10 flex flex-col justify-center px-16 text-primary-foreground">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6 }}
          >
            <img src={logo} alt="ScD Advocacia" className="w-20 h-20 rounded-2xl object-cover mb-8 shadow-lg" />
            <h1 className="text-4xl font-display font-bold mb-4 leading-tight">
              ScD Advocacia
            </h1>
            <p className="text-lg opacity-80 mb-2">
              Advocacia Especializada em Direitos dos Autistas
            </p>
            <p className="text-sm opacity-60 max-w-md leading-relaxed mt-6">
              Sistema inteligente de gestão jurídica, administrativa e financeira.
              Centralize suas operações em uma única plataforma.
            </p>
            <div className="flex flex-wrap gap-2 mt-8">
              {["Previdenciário", "Trabalhista", "Bancário", "Autismo"].map((area) => (
                <span key={area} className="text-xs px-3 py-1.5 rounded-full border border-primary-foreground/20 opacity-80 backdrop-blur-sm">
                  {area}
                </span>
              ))}
            </div>

            <div className="mt-12 grid grid-cols-1 gap-3 max-w-sm">
              <div className="flex items-center gap-3 text-sm opacity-80">
                <ShieldCheck size={16} className="shrink-0" />
                <span>Login seguro em vários dispositivos ao mesmo tempo</span>
              </div>
              <div className="flex items-center gap-3 text-sm opacity-80">
                <Sparkles size={16} className="shrink-0" />
                <span>Recuperação de senha pelo WhatsApp do escritório</span>
              </div>
            </div>
          </motion.div>
        </div>
      </div>

      {/* Right Panel - Auth Form */}
      <div className="flex-1 flex items-center justify-center p-8 bg-background overflow-y-auto">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="w-full max-w-md"
        >
          {/* Mobile Logo */}
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <img src={logo} alt="ScD Advocacia" className="w-12 h-12 rounded-xl object-cover" />
            <div>
              <h1 className="text-lg font-display font-bold text-foreground">ScD Advocacia</h1>
              <p className="text-xs text-muted-foreground">Intranet</p>
            </div>
          </div>

          <div className="mb-6">
            <h2 className="text-2xl font-display font-bold text-foreground">
              {isLogin ? "Bem-vindo de volta" : step === 1 ? "Criar conta" : "Endereço"}
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              {isLogin
                ? "Entre com suas credenciais para acessar o sistema"
                : step === 1
                ? "Preencha seus dados pessoais"
                : "Informe seu endereço completo"}
            </p>
            {!isLogin && (
              <div className="flex gap-2 mt-3">
                <div className={`h-1 flex-1 rounded-full transition-colors ${step >= 1 ? "bg-primary" : "bg-muted"}`} />
                <div className={`h-1 flex-1 rounded-full transition-colors ${step >= 2 ? "bg-primary" : "bg-muted"}`} />
              </div>
            )}
          </div>

          {/* Google Login Button */}
          {isLogin && (
            <div className="mb-4">
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={handleGoogleLogin}
                disabled={loading}
              >
                <svg className="w-4 h-4 mr-2" viewBox="0 0 24 24">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                </svg>
                Entrar com Google
              </Button>
              <div className="relative my-4">
                <div className="absolute inset-0 flex items-center">
                  <span className="w-full border-t border-border" />
                </div>
                <div className="relative flex justify-center text-xs uppercase">
                  <span className="bg-background px-2 text-muted-foreground">ou</span>
                </div>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            <AnimatePresence mode="wait">
              {isLogin ? (
                <motion.div key="login" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="email" className="text-sm font-medium">Email</Label>
                    <div className="relative">
                      <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                      <Input id="email" type="email" placeholder="seu@email.com" value={email} onChange={(e) => setEmail(e.target.value)} className="pl-10" required />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="password" className="text-sm font-medium">Senha</Label>
                      <button
                        type="button"
                        onClick={() => setForgotOpen(true)}
                        className="text-xs font-medium text-accent hover:underline"
                      >
                        Esqueci minha senha
                      </button>
                    </div>
                    <div className="relative">
                      <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="password"
                        type={showPassword ? "text" : "password"}
                        placeholder="••••••••"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="pl-10 pr-10"
                        minLength={6}
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                      >
                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>
                </motion.div>
              ) : step === 1 ? (
                <motion.div key="step1" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-3">
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium">Nome Completo *</Label>
                    <div className="relative">
                      <User size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                      <Input placeholder="Seu nome completo" value={fullName} onChange={(e) => setFullName(e.target.value)} className="pl-10" />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium">Email *</Label>
                    <div className="relative">
                      <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                      <Input type="email" placeholder="seu@email.com" value={email} onChange={(e) => setEmail(e.target.value)} className="pl-10" />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium">Senha *</Label>
                    <div className="relative">
                      <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                      <Input type="password" placeholder="Mínimo 6 caracteres" value={password} onChange={(e) => setPassword(e.target.value)} className="pl-10" minLength={6} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">Data de Nascimento *</Label>
                      <div className="relative">
                        <Calendar size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                        <Input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} className="pl-10" />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">Data de Ingresso *</Label>
                      <div className="relative">
                        <Calendar size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                        <Input type="date" value={joinDate} onChange={(e) => setJoinDate(e.target.value)} className="pl-10" />
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">Telefone com DDD *</Label>
                      <div className="relative">
                        <Phone size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          placeholder="(00) 00000-0000"
                          value={phone}
                          onChange={(e) => setPhone(maskPhone(e.target.value))}
                          className="pl-10"
                          maxLength={15}
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">CPF *</Label>
                      <div className="relative">
                        <CreditCard size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          placeholder="000.000.000-00"
                          value={cpf}
                          onChange={(e) => setCpf(maskCPF(e.target.value))}
                          className="pl-10"
                          maxLength={14}
                        />
                      </div>
                    </div>
                  </div>
                </motion.div>
              ) : (
                <motion.div key="step2" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-3">
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium">CEP *</Label>
                    <div className="relative">
                      <MapPin size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        placeholder="00000-000"
                        value={cep}
                        onChange={(e) => setCep(maskCEP(e.target.value))}
                        onBlur={handleCepBlur}
                        className="pl-10"
                        maxLength={9}
                      />
                      {loadingCep && (
                        <div className="absolute right-3 top-1/2 -translate-y-1/2">
                          <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium">Endereço</Label>
                    <Input placeholder="Rua, Avenida..." value={address} onChange={(e) => setAddress(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium">Bairro</Label>
                    <Input placeholder="Bairro" value={neighborhood} onChange={(e) => setNeighborhood(e.target.value)} />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">Número *</Label>
                      <Input placeholder="Nº" value={addressNumber} onChange={(e) => setAddressNumber(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">Complemento</Label>
                      <Input placeholder="Apt, Sala..." value={complement} onChange={(e) => setComplement(e.target.value)} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">Cidade</Label>
                      <Input placeholder="Cidade" value={city} onChange={(e) => setCity(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">Estado</Label>
                      <Input placeholder="UF" value={state} onChange={(e) => setState(e.target.value)} maxLength={2} />
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="flex gap-3 pt-2">
              {!isLogin && step === 2 && (
                <Button type="button" variant="outline" className="flex-1" onClick={() => setStep(1)} disabled={loading}>
                  Voltar
                </Button>
              )}
              <Button type="submit" className="flex-1" disabled={loading}>
                {loading ? (
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" />
                ) : (
                  <>
                    {isLogin ? "Entrar" : step === 1 ? "Próximo" : "Cadastrar"}
                    <ArrowRight size={16} className="ml-2" />
                  </>
                )}
              </Button>
            </div>
          </form>

          <div className="mt-6 text-center">
            <button
              onClick={() => { setIsLogin(!isLogin); setStep(1); }}
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              {isLogin ? (
                <>Não tem conta? <span className="font-medium text-accent">Cadastre-se</span></>
              ) : (
                <>Já tem conta? <span className="font-medium text-accent">Faça login</span></>
              )}
            </button>
          </div>
        </motion.div>
      </div>

      <ForgotPasswordDialog open={forgotOpen} onOpenChange={setForgotOpen} />
    </div>
  );
}
