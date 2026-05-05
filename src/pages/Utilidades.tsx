import { Wrench, QrCode, Image, Calendar, Building2, FileSignature, Coffee, Handshake, DoorOpen, Package, BookOpen } from "lucide-react";
import { Link } from "react-router-dom";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent } from "@/components/ui/card";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

// Onda 4 — Hub de Utilidades com cards e contadores dinâmicos
const cards = [
  { to: "/utilidades/qr-code", icon: QrCode, title: "QR Code Generator", desc: "Gerar códigos QR para links e contatos", table: null },
  { to: "/utilidades/galeria", icon: Image, title: "Galeria de Eventos", desc: "Fotos e mídias dos eventos do escritório", table: "galeria_eventos" },
  { to: "/utilidades/agenda", icon: Calendar, title: "Agenda / Calendário", desc: "Agenda integrada Intranet + Google", table: "agendamentos" },
  { to: "/utilidades/sobre", icon: Building2, title: "Sobre o Escritório", desc: "História, missão, valores e prêmios", table: null },
  { to: "/utilidades/solicitacoes", icon: FileSignature, title: "Solicitações Admin", desc: "Tickets para a administração", table: "solicitacoes_admin" },
  { to: "/utilidades/copa", icon: Coffee, title: "Copa & Cozinha", desc: "Estoque, limpeza e suprimentos", table: "copa_itens" },
  { to: "/utilidades/parceiros", icon: Handshake, title: "Parceiros & Fornecedores", desc: "Catálogo de parceiros", table: "parceiros" },
  { to: "/utilidades/reservas", icon: DoorOpen, title: "Reservas de Salas", desc: "Reservar salas e auditórios", table: "reservas_salas" },
  { to: "/utilidades/patrimonio", icon: Package, title: "Patrimônio", desc: "Inventário de ativos do escritório", table: "patrimonio" },
  { to: "/utilidades/wiki", icon: BookOpen, title: "Base de Conhecimento", desc: "Wiki interno e procedimentos", table: "wiki_articles" },
];

function CardItem({ to, icon: Icon, title, desc, table }: typeof cards[number]) {
  const { data: count } = useQuery({
    queryKey: ["util-count", table],
    enabled: !!table,
    queryFn: async () => {
      const { count, error } = await supabase.from(table as any).select("*", { count: "exact", head: true });
      if (error) return null;
      return count ?? 0;
    },
  });
  return (
    <Link to={to}>
      <Card className="hover:shadow-md transition-shadow cursor-pointer h-full">
        <CardContent className="p-5 flex items-start gap-4">
          <div className="p-3 rounded-xl bg-primary/10 text-primary"><Icon size={22} /></div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-semibold text-foreground truncate">{title}</h3>
              {typeof count === "number" && <span className="text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded-full">{count}</span>}
            </div>
            <p className="text-xs text-muted-foreground mt-1">{desc}</p>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

export default function Utilidades() {
  return (
    <ModulePage title="Utilidades" description="Ferramentas e serviços administrativos" icon={Wrench}>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {cards.map(c => <CardItem key={c.to} {...c} />)}
      </div>
    </ModulePage>
  );
}
