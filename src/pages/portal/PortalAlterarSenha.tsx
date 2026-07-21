import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { KeyRound, ArrowLeft, Eye, EyeOff, Loader2, HelpCircle } from "lucide-react";
import { toast } from "sonner";

export default function PortalAlterarSenha() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [showAtual, setShowAtual] = useState(false);
  const [showNova, setShowNova] = useState(false);
  const [showConfirmar, setShowConfirmar] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!atual || !nova || !confirmar) {
      toast.error("Preencha todos os campos.");
      return;
    }
    if (nova.length < 8) {
      toast.error("A nova senha precisa ter no mínimo 8 caracteres.");
      return;
    }
    if (nova === atual) {
      toast.error("A nova senha deve ser diferente da senha atual.");
      return;
    }
    if (nova !== confirmar) {
      toast.error("A confirmação da nova senha não confere.");
      return;
    }
    if (!user?.email) {
      toast.error("Sessão inválida. Faça login novamente.");
      return;
    }

    setLoading(true);
    try {
      // 1) valida senha atual
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: user.email,
        password: atual,
      });
      if (signInError) {
        toast.error("Senha atual incorreta.");
        setLoading(false);
        return;
      }

      // 2) atualiza senha
      const { error: updateError } = await supabase.auth.updateUser({ password: nova });
      if (updateError) {
        toast.error(updateError.message || "Não foi possível alterar a senha.");
        setLoading(false);
        return;
      }

      toast.success("Senha alterada com sucesso.");
      setAtual("");
      setNova("");
      setConfirmar("");
      setTimeout(() => navigate("/portal-cliente"), 800);
    } catch (err: any) {
      toast.error(err?.message || "Erro ao alterar senha.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5 max-w-2xl">
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => navigate("/portal-cliente")}
          aria-label="Voltar"
          className="h-9 w-9"
        >
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-bold flex items-center gap-2">
            <KeyRound className="w-6 h-6 text-primary" /> Alterar senha
          </h1>
          <p className="text-sm text-muted-foreground">Atualize sua senha de acesso</p>
        </div>
      </div>

      <Card className="p-5 sm:p-6">
        <form onSubmit={handleSalvar} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="atual">Senha atual</Label>
            <div className="relative">
              <Input
                id="atual"
                type={showAtual ? "text" : "password"}
                value={atual}
                onChange={(e) => setAtual(e.target.value)}
                autoComplete="current-password"
                style={{ fontSize: "16px" }}
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowAtual((v) => !v)}
                className="absolute inset-y-0 right-2 flex items-center text-muted-foreground"
                aria-label={showAtual ? "Ocultar senha" : "Mostrar senha"}
              >
                {showAtual ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="nova">Nova senha</Label>
            <div className="relative">
              <Input
                id="nova"
                type={showNova ? "text" : "password"}
                value={nova}
                onChange={(e) => setNova(e.target.value)}
                autoComplete="new-password"
                style={{ fontSize: "16px" }}
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowNova((v) => !v)}
                className="absolute inset-y-0 right-2 flex items-center text-muted-foreground"
                aria-label={showNova ? "Ocultar senha" : "Mostrar senha"}
              >
                {showNova ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-[11px] text-muted-foreground">Mínimo de 8 caracteres.</p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="confirmar">Confirmar nova senha</Label>
            <div className="relative">
              <Input
                id="confirmar"
                type={showConfirmar ? "text" : "password"}
                value={confirmar}
                onChange={(e) => setConfirmar(e.target.value)}
                autoComplete="new-password"
                style={{ fontSize: "16px" }}
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowConfirmar((v) => !v)}
                className="absolute inset-y-0 right-2 flex items-center text-muted-foreground"
                aria-label={showConfirmar ? "Ocultar senha" : "Mostrar senha"}
              >
                {showConfirmar ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <Button type="submit" disabled={loading} className="w-full h-11">
            {loading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
            Salvar nova senha
          </Button>

          <div className="text-center">
            <Link
              to="/portal-cliente/redefinir-senha"
              className="text-sm text-primary hover:underline"
            >
              Esqueci minha senha
            </Link>
          </div>
        </form>
      </Card>

      <Card className="p-4 sm:p-5 bg-muted/40 border-dashed">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-xl bg-primary/10 text-primary shrink-0">
            <HelpCircle className="w-5 h-5" />
          </div>
          <div className="text-sm">
            <p className="font-semibold mb-1">Como alterar sua senha</p>
            <ol className="list-decimal ml-4 space-y-0.5 text-muted-foreground">
              <li>Digite sua senha atual.</li>
              <li>Informe a nova senha.</li>
              <li>Repita a nova senha.</li>
              <li>Clique em “Salvar nova senha”.</li>
            </ol>
          </div>
        </div>
      </Card>
    </div>
  );
}
