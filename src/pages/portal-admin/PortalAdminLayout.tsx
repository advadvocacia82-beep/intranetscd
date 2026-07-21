import { NavLink, Outlet, useLocation } from "react-router-dom";
import { Shield, Copy, ExternalLink, Send } from "lucide-react";
import ModulePage from "@/components/layout/ModulePage";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "sonner";

const tabs = [
  { label: "Visão Geral", path: "/portal-admin" },
  { label: "Clientes", path: "/portal-admin/clientes" },
  { label: "Processos Vinculados", path: "/portal-admin/processos" },
  { label: "Convites e Links", path: "/portal-admin/convites" },
  { label: "Atualizações Enviadas", path: "/portal-admin/atualizacoes" },
  { label: "Mensagens dos Clientes", path: "/portal-admin/mensagens" },
  { label: "Documentos", path: "/portal-admin/documentos" },
  { label: "Configurações", path: "/portal-admin/configuracoes" },
  { label: "Logs", path: "/portal-admin/logs" },
];

export default function PortalAdminLayout() {
  const loc = useLocation();
  const publicLink = `https://intranetscd.lovable.app/portal-cliente/login`;
  const cadastroLink = `https://intranetscd.lovable.app/portal-cliente/cadastro`;

  const copy = (url: string, label: string) => {
    navigator.clipboard.writeText(url);
    toast.success(`${label} copiado`);
  };

  return (
    <ModulePage
      title="Portal do Cliente — Administração"
      description="Gerencie clientes, convites, processos, atualizações e documentos do portal externo."
      icon={Shield}
    >
      {/* Link público destacado */}
      <Card className="border-primary/30 bg-primary/5">
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex-1 min-w-[240px]">
              <p className="text-xs text-muted-foreground">Link público do Portal do Cliente</p>
              <p className="font-mono text-sm break-all">{publicLink}</p>
            </div>
            <div className="flex gap-2 flex-wrap">
              <Button size="sm" variant="outline" onClick={() => copy(publicLink, "Link de login")}>
                <Copy className="w-4 h-4 mr-1" /> Copiar login
              </Button>
              <Button size="sm" variant="outline" onClick={() => copy(cadastroLink, "Link de cadastro")}>
                <Copy className="w-4 h-4 mr-1" /> Copiar cadastro
              </Button>
              <Button size="sm" variant="outline" asChild>
                <a href={publicLink} target="_blank" rel="noreferrer"><ExternalLink className="w-4 h-4 mr-1" /> Abrir</a>
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  const msg = encodeURIComponent(
                    `Olá! Aqui está o link para acessar o Portal do Cliente da ScD Advocacia:\n\n${publicLink}\n\nSe ainda não tem cadastro, faça em: ${cadastroLink}`
                  );
                  window.open(`https://wa.me/?text=${msg}`, "_blank");
                }}
              >
                <Send className="w-4 h-4 mr-1" /> Enviar por WhatsApp
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tabs internas */}
      <div className="flex gap-1 border-b overflow-x-auto -mx-1 px-1">
        {tabs.map((t) => {
          const active = loc.pathname === t.path;
          return (
            <NavLink
              key={t.path}
              to={t.path}
              end
              className={`px-3 py-2 text-sm whitespace-nowrap border-b-2 transition-colors ${
                active ? "border-primary text-primary font-medium" : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {t.label}
            </NavLink>
          );
        })}
      </div>

      <Outlet />
    </ModulePage>
  );
}
