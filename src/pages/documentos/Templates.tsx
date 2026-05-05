import { useState } from "react";
import { FileStack, Search, FileText } from "lucide-react";
import { Link } from "react-router-dom";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

// Onda 4 — Meta-hub de templates: indexa todas as rotas de modelos existentes
const templates = [
  { to: "/documentos/contratos", title: "Contratos de Honorários", categoria: "contratos", desc: "Modelos de contratos de prestação de serviços" },
  { to: "/documentos/templates-contratos", title: "Templates de Contratos", categoria: "contratos", desc: "Variações de contratos por área" },
  { to: "/documentos/procuracoes", title: "Procurações", categoria: "peticoes", desc: "Modelos de procurações ad judicia" },
  { to: "/documentos/substabelecimentos", title: "Substabelecimentos", categoria: "peticoes", desc: "Termos de substabelecimento" },
  { to: "/documentos/cartas", title: "Cartas e Notificações", categoria: "comunicacao", desc: "Cartas extrajudiciais e notificações" },
  { to: "/documentos/recibos", title: "Recibos e Notas", categoria: "financeiro", desc: "Recibos de honorários e custas" },
  { to: "/documentos/justica-gratuita", title: "Justiça Gratuita", categoria: "peticoes", desc: "Declarações de hipossuficiência" },
  { to: "/documentos/termos-acordo", title: "Termos de Acordo", categoria: "acordos", desc: "Termos de acordo extrajudicial" },
  { to: "/documentos/biblioteca", title: "Biblioteca", categoria: "biblioteca", desc: "Repositório completo de documentos" },
];

const categorias = [
  { value: "all", label: "Todos" },
  { value: "contratos", label: "Contratos" },
  { value: "peticoes", label: "Peças" },
  { value: "comunicacao", label: "Comunicação" },
  { value: "financeiro", label: "Financeiro" },
  { value: "acordos", label: "Acordos" },
  { value: "biblioteca", label: "Biblioteca" },
];

export default function Templates() {
  const [busca, setBusca] = useState("");
  const [cat, setCat] = useState("all");
  const filtered = templates.filter(t =>
    (cat === "all" || t.categoria === cat) &&
    (t.title.toLowerCase().includes(busca.toLowerCase()) || t.desc.toLowerCase().includes(busca.toLowerCase()))
  );

  return (
    <ModulePage title="Templates" description="Índice de modelos de documentos e peças jurídicas" icon={FileStack}>
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Buscar template..." value={busca} onChange={e => setBusca(e.target.value)} className="pl-9" />
        </div>
        <Tabs value={cat} onValueChange={setCat}>
          <TabsList>
            {categorias.map(c => <TabsTrigger key={c.value} value={c.value}>{c.label}</TabsTrigger>)}
          </TabsList>
        </Tabs>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map(t => (
          <Link key={t.to} to={t.to}>
            <Card className="hover:shadow-md transition-shadow h-full">
              <CardContent className="p-5 flex items-start gap-3">
                <div className="p-2 rounded-lg bg-primary/10 text-primary"><FileText size={20} /></div>
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold">{t.title}</h3>
                    <Badge variant="secondary" className="text-xs">{t.categoria}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">{t.desc}</p>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
        {!filtered.length && <p className="col-span-full text-center text-muted-foreground py-8">Nenhum template encontrado.</p>}
      </div>
    </ModulePage>
  );
}
