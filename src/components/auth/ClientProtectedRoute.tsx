import { Navigate, Link, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { PORTAL_WHATSAPP_NUMERO, PORTAL_WHATSAPP_URL } from "@/config/portal";

export default function ClientProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [status, setStatus] = useState<"loading" | "ok" | "no-cliente" | "inativo" | "bloqueado">("loading");

  useEffect(() => {
    let cancel = false;
    (async () => {
      if (!user) return;
      const { data } = await supabase
        .from("portal_clientes" as any)
        .select("status,bloqueado")
        .eq("user_id", user.id)
        .maybeSingle();
      if (cancel) return;
      const row = data as any;
      if (!row) setStatus("no-cliente");
      else if (row.bloqueado) setStatus("bloqueado");
      else if (row.status !== "ativo") setStatus("inativo");
      else {
        setStatus("ok");
        supabase.from("portal_clientes" as any).update({ ultimo_acesso: new Date().toISOString() } as any).eq("user_id", user.id).then();
      }
    })();
    return () => { cancel = true; };
  }, [user]);

  if (loading || (user && status === "loading")) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-sm text-muted-foreground">Carregando...</p>
        </div>
      </div>
    );
  }

  if (!user) return <Navigate to="/portal-cliente/login" replace />;

  const WhatsAppHelp = () => (
    <p className="text-xs text-muted-foreground pt-4">
      Dúvidas? Fale conosco pelo WhatsApp{" "}
      <a
        href={PORTAL_WHATSAPP_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="font-medium text-accent hover:underline"
      >
        {PORTAL_WHATSAPP_NUMERO}
      </a>
    </p>
  );

  if (status === "no-cliente") {
    const completarCadastro = async () => {
      // Sign out first so OTP-based cadastro flow can recreate the account cleanly
      await supabase.auth.signOut({ scope: "local" });
      navigate("/portal-cliente/cadastro?modo=completar", { replace: true });
    };

    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-background text-center">
        <div className="max-w-md space-y-4">
          <h1 className="text-xl font-bold">Seu cadastro ainda não está concluído</h1>
          <p className="text-muted-foreground">
            Complete seus dados para acessar o portal, redefina sua senha ou saia da conta.
          </p>
          <div className="flex flex-col gap-2 pt-2">
            <Button onClick={completarCadastro}>Completar cadastro</Button>
            <Button variant="outline" asChild>
              <Link to="/portal-cliente/redefinir-senha">Redefinir senha</Link>
            </Button>
            <Button
              variant="ghost"
              onClick={async () => {
                await supabase.auth.signOut({ scope: "local" });
                window.location.href = "/portal-cliente/login";
              }}
            >
              Sair
            </Button>
          </div>
          <WhatsAppHelp />
        </div>
      </div>
    );
  }

  if (status === "bloqueado") {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-background text-center">
        <div className="max-w-md space-y-3">
          <h1 className="text-xl font-bold">Acesso bloqueado</h1>
          <p className="text-muted-foreground">
            Seu acesso foi bloqueado pelo escritório.
          </p>
          <WhatsAppHelp />
        </div>
      </div>
    );
  }

  if (status === "inativo") {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-background text-center">
        <div className="max-w-md space-y-3">
          <h1 className="text-xl font-bold">Acesso suspenso</h1>
          <p className="text-muted-foreground">Seu acesso ao portal está inativo. Entre em contato com o escritório.</p>
          <WhatsAppHelp />
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
