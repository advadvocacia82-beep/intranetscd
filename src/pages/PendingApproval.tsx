import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import { Button } from "@/components/ui/button";
import { Clock, LogOut, RefreshCw } from "lucide-react";
import { motion } from "framer-motion";
import { useState } from "react";
import logo from "@/assets/logo-scd.jpeg";

export default function PendingApproval() {
  const { signOut, user } = useAuth();
  const { refetch } = useUserRole();
  const [checking, setChecking] = useState(false);

  const handleRecheck = async () => {
    setChecking(true);
    try {
      await refetch();
    } finally {
      setTimeout(() => setChecking(false), 600);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="max-w-md w-full text-center space-y-6"
      >
        <img src={logo} alt="ScD Advocacia" className="w-16 h-16 rounded-2xl object-cover mx-auto shadow-lg" />

        <div className="space-y-2">
          <div className="mx-auto w-16 h-16 rounded-full bg-warning/15 flex items-center justify-center">
            <Clock className="h-8 w-8 text-warning" />
          </div>
          <h1 className="text-2xl font-display font-bold text-foreground">Cadastro Pendente</h1>
          <p className="text-muted-foreground">
            Olá, <strong>{user?.user_metadata?.full_name?.split(" ")[0] || "Usuário"}</strong>!
          </p>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Seu cadastro foi recebido com sucesso. Um administrador precisa aprovar seu acesso
            antes que você possa utilizar o sistema. Você será notificado quando sua conta for ativada.
          </p>
          <p className="text-xs text-muted-foreground/80 pt-2">
            Se você já tem conta liberada, clique em <strong>Atualizar</strong> abaixo.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2 justify-center">
          <Button onClick={handleRecheck} disabled={checking} className="gap-2">
            <RefreshCw size={16} className={checking ? "animate-spin" : ""} />
            {checking ? "Verificando..." : "Atualizar"}
          </Button>
          <Button variant="outline" onClick={signOut} className="gap-2">
            <LogOut size={16} />
            Sair
          </Button>
        </div>
      </motion.div>
    </div>
  );
}
