import { Navigate, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

export default function ClientProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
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
        // Marca último acesso (fire-and-forget)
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

  if (status === "no-cliente") {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-background text-center">
        <div className="max-w-md space-y-4">
          <h1 className="text-xl font-bold">Seu cadastro ainda não está concluído</h1>
          <p className="text-muted-foreground">
            Clique abaixo para completar seus dados e acessar o portal.
          </p>
          <div className="flex flex-col sm:flex-row gap-2 justify-center pt-2">
            <Button onClick={() => (window.location.href = "/portal-cliente/cadastro")}>
              Completar cadastro
            </Button>
            <Button variant="outline" onClick={async () => { await supabase.auth.signOut(); window.location.href = "/portal-cliente/login"; }}>
              Sair
            </Button>
          </div>
          <p className="text-xs text-muted-foreground pt-4">
            Dúvidas? WhatsApp (98) 97022-7644
          </p>
        </div>
      </div>
    );
  }

  if (status === "bloqueado") {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-background text-center">
        <div className="max-w-md space-y-3">
          <h1 className="text-xl font-bold">Acesso bloqueado</h1>
          <p className="text-muted-foreground">Seu acesso foi bloqueado pelo escritório. Entre em contato pelo WhatsApp (98) 97022-7644.</p>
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
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
