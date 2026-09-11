import { Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import { Button } from "@/components/ui/button";
import PendingApproval from "@/pages/PendingApproval";

export default function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const { approved, isAdmin, loading: roleLoading, error, refetch } = useUserRole();

  if (loading || roleLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-sm text-muted-foreground">Carregando...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  // Sem conexão com o servidor: mostramos aviso claro + botão de tentar novamente,
  // em vez de deixar o usuário preso numa tela de "Carregando..." infinita.
  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="max-w-md text-center space-y-4">
          <h1 className="text-xl font-display font-semibold text-foreground">
            Não conseguimos conectar ao servidor
          </h1>
          <p className="text-sm text-muted-foreground">
            Sua conexão ou o servidor do sistema está indisponível neste momento.
            Verifique a internet e tente novamente.
          </p>
          <Button onClick={() => refetch()}>Tentar novamente</Button>
        </div>
      </div>
    );
  }

  // If not approved and not admin, show pending page
  if (!approved && !isAdmin) {
    return <PendingApproval />;
  }

  return <>{children}</>;
}
