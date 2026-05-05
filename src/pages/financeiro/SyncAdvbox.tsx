import { RefreshCw } from "lucide-react";
import ModulePage from "@/components/layout/ModulePage";
import AdvboxFinancialSyncCmp from "@/components/financeiro/AdvboxFinancialSync";
import { AdvboxMappingPanel } from "@/components/financeiro/AdvboxMappingPanel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export default function SyncAdvbox() {
  return (
    <ModulePage
      title="Sincronizar ADVBox"
      description="Importa lançamentos do ADVBox e envia novos lançamentos do Intranet para o ADVBox (controle interno)"
      icon={RefreshCw}
    >
      <Tabs defaultValue="import" className="space-y-4">
        <TabsList>
          <TabsTrigger value="import">Importar do ADVBox</TabsTrigger>
          <TabsTrigger value="map">Mapeamento (Intranet → ADVBox)</TabsTrigger>
        </TabsList>
        <TabsContent value="import">
          <AdvboxFinancialSyncCmp />
        </TabsContent>
        <TabsContent value="map">
          <AdvboxMappingPanel />
        </TabsContent>
      </Tabs>
    </ModulePage>
  );
}
