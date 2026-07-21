import { Navigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";

export default function ClientProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const [status, setStatus] = useState<"loading" | "ok" | "no-cliente" | "inativo">("loading");

  useEffect(() => {
    let cancel = false;
    (async () => {
      if (!user) return;
      const { data } = await supabase
        .from("portal_clientes" as any)
        .select("status")
        .eq("user_id", user.id)
        .maybeSingle();
      if (cancel) return;
      if (!data) setStatus("no-cliente");
      else if ((data as any).status !== "ativo") setStatus("inativo");
      else setStatus("ok");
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

  if (!user) return <Navigate to="/portal/login" replace />;

  if (status === "no-cliente") {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-background text-center">
        <div className="max-w-md space-y-3">
          <h1 className="text-xl font-bold">Cadastro não encontrado</h1>
          <p className="text-muted-foreground">Sua conta ainda não está vinculada como cliente do portal. Complete o cadastro em <a className="text-primary underline" href="/portal/cadastro">/portal/cadastro</a>.</p>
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
