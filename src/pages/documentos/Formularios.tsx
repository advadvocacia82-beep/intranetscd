import { useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ClipboardList } from "lucide-react";
import AbaFormularios from "@/components/formularios/AbaFormularios";
import AbaRespostas from "@/components/formularios/AbaRespostas";
import AbaConfiguracoes from "@/components/formularios/AbaConfiguracoes";

export default function Formularios() {
  const [aba, setAba] = useState("formularios");

  return (
    <ModulePage
      title="Formulários"
      description="Captação de clientes novos: link público, respostas recebidas e configurações."
      icon={ClipboardList}
    >
      <Tabs value={aba} onValueChange={setAba} className="space-y-5">
        <TabsList>
          <TabsTrigger value="formularios">Formulários</TabsTrigger>
          <TabsTrigger value="respostas">Respostas recebidas</TabsTrigger>
          <TabsTrigger value="config">Configurações</TabsTrigger>
        </TabsList>

        <TabsContent value="formularios">
          <AbaFormularios />
        </TabsContent>
        <TabsContent value="respostas">
          <AbaRespostas />
        </TabsContent>
        <TabsContent value="config">
          <AbaConfiguracoes />
        </TabsContent>
      </Tabs>
    </ModulePage>
  );
}
