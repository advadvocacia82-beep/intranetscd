import { Navigate, Outlet } from "react-router-dom";
import { useComercialAccess } from "@/hooks/useComercialAccess";

/**
 * Guarda das rotas /comercial/*. Antes, o acesso era só escondido no menu lateral:
 * qualquer usuário aprovado abria o WhatsApp Comercial digitando a URL.
 */
export default function ComercialRoute() {
  const { hasComercialAccess, loading } = useComercialAccess();
  if (loading) return <div className="p-6 text-sm text-muted-foreground">Carregando…</div>;
  if (!hasComercialAccess) return <Navigate to="/" replace />;
  return <Outlet />;
}
