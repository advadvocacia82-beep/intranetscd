import { Navigate } from "react-router-dom";
import { useFinancialAccess } from "@/hooks/useFinancialAccess";
import { ShieldAlert } from "lucide-react";

export default function FinancialProtectedRoute({ children }: { children: React.ReactNode }) {
  const { hasFinancialAccess, loading } = useFinancialAccess();

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-sm text-muted-foreground">Verificando permissões...</p>
        </div>
      </div>
    );
  }

  if (!hasFinancialAccess) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="flex flex-col items-center gap-4 text-center max-w-md">
          <div className="h-16 w-16 rounded-full bg-destructive/10 flex items-center justify-center">
            <ShieldAlert className="h-8 w-8 text-destructive" />
          </div>
          <h2 className="text-xl font-bold text-foreground">Acesso Restrito</h2>
          <p className="text-sm text-muted-foreground">
            Você não possui permissão para acessar o módulo Financeiro. 
            Solicite acesso ao administrador do sistema.
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
