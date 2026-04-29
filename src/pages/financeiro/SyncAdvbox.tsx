import { RefreshCw } from "lucide-react";
import ModulePage from "@/components/layout/ModulePage";
import AdvboxFinancialSyncCmp from "@/components/financeiro/AdvboxFinancialSync";

export default function SyncAdvbox() {
  return (
    <ModulePage
      title="Sincronizar ADVBox"
      description="Importa todas as receitas e despesas do ADVBox para o Financeiro da Intranet"
      icon={RefreshCw}
    >
      <AdvboxFinancialSyncCmp />
    </ModulePage>
  );
}
