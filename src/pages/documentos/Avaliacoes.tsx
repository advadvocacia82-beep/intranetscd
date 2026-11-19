import { useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Star } from "lucide-react";
import AbaPainel from "@/components/avaliacoes/AbaPainel";
import AbaAvaliacaoFormularios from "@/components/avaliacoes/AbaAvaliacaoFormularios";
import AbaAvaliacaoRespostas from "@/components/avaliacoes/AbaAvaliacaoRespostas";
import AbaSatisfacao from "@/components/avaliacoes/AbaSatisfacao";
import AbaAvaliacaoConfig from "@/components/avaliacoes/AbaAvaliacaoConfig";

export default function Avaliacoes() {
  const [aba, setAba] = useState("painel");

  return (
    <ModulePage
      title="Avaliações de Clientes"
      description="Formulários de satisfação, link público com QR Code e convite para avaliar no Google."
      icon={Star}
    >
      <Tabs value={aba} onValueChange={setAba} className="space-y-5">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="painel">Painel</TabsTrigger>
          <TabsTrigger value="formularios">Formulários</TabsTrigger>
          <TabsTrigger value="respostas">Respostas</TabsTrigger>
          <TabsTrigger value="satisfacao">Pesquisa de Satisfação</TabsTrigger>
          <TabsTrigger value="config">Configurações</TabsTrigger>
        </TabsList>

        <TabsContent value="painel">
          <AbaPainel />
        </TabsContent>
        <TabsContent value="formularios">
          <AbaAvaliacaoFormularios />
        </TabsContent>
        <TabsContent value="respostas">
          <AbaAvaliacaoRespostas />
        </TabsContent>
        <TabsContent value="satisfacao">
          <AbaSatisfacao />
        </TabsContent>
        <TabsContent value="config">
          <AbaAvaliacaoConfig />
        </TabsContent>
      </Tabs>
    </ModulePage>
  );
}
