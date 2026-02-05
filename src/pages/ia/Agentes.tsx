import { Bot, FileSearch, BookOpen, PenTool, FileCheck } from "lucide-react";
import AgentCard from "@/components/ia/AgentCard";

const agents = [
  {
    title: "Análise de Contratos",
    description: "Upload de documentos para identificar cláusulas abusivas, riscos e sugestões de melhoria.",
    icon: FileSearch,
    href: "/ia/agentes/analise-contratos",
  },
  {
    title: "Pesquisa Jurisprudencial",
    description: "Busca inteligente de jurisprudência por tribunal, data e tipo de ação.",
    icon: BookOpen,
    href: "/ia/agentes/pesquisa-jurisprudencial",
  },
  {
    title: "Elaboração de Pareceres",
    description: "Geração de pareceres jurídicos completos com fundamentação legal e doutrinária.",
    icon: PenTool,
    href: "/ia/agentes/elaboracao-pareceres",
  },
  {
    title: "Revisão de Peças",
    description: "Análise de peças jurídicas com identificação de erros, inconsistências e sugestões.",
    icon: FileCheck,
    href: "/ia/agentes/revisao-pecas",
  },
];

export default function IAAgentes() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground flex items-center gap-3">
          <Bot className="w-7 h-7 text-primary" />
          Agentes de IA
        </h1>
        <p className="text-muted-foreground mt-1">
          Agentes especializados para análise e pesquisa jurídica com inteligência artificial
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {agents.map((agent) => (
          <AgentCard key={agent.href} {...agent} />
        ))}
      </div>
    </div>
  );
}
