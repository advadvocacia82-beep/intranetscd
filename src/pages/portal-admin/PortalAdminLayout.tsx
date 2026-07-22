import { NavLink, Outlet, useLocation } from "react-router-dom";
import { Shield, Copy, ExternalLink, Send } from "lucide-react";
import ModulePage from "@/components/layout/ModulePage";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "sonner";

type SubTab = { label: string; path: string };
type Group = { label: string; path: string; children?: SubTab[] };

const groups: Group[] = [
  { label: "Visão Geral", path: "/portal-admin" },
  {
    label: "Clientes & Acesso",
    path: "/portal-admin/clientes",
    children: [
      { label: "Clientes", path: "/portal-admin/clientes" },
      { label: "Processos Vinculados", path: "/portal-admin/processos" },
      { label: "Convites e Links", path: "/portal-admin/convites" },
    ],
  },
  {
    label: "Comunicação",
    path: "/portal-admin/mensagens",
    children: [
      { label: "Mensagens", path: "/portal-admin/mensagens" },
      { label: "Atualizações Enviadas", path: "/portal-admin/atualizacoes" },
      { label: "Documentos", path: "/portal-admin/documentos" },
    ],
  },
  {
    label: "Sistema",
    path: "/portal-admin/configuracoes",
    children: [
      { label: "Configurações", path: "/portal-admin/configuracoes" },
      { label: "Logs", path: "/portal-admin/logs" },
    ],
  },
];

function isGroupActive(g: Group, pathname: string) {
  if (!g.children) return pathname === g.path;
  return g.children.some((c) => pathname === c.path);
}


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

      {/* Tabs principais (4 grupos) */}
      <div className="flex gap-1 border-b overflow-x-auto -mx-1 px-1">
        {groups.map((g) => {
          const active = isGroupActive(g, loc.pathname);
          return (
            <NavLink
              key={g.path}
              to={g.path}
              end={!g.children}
              className={`px-4 py-2.5 text-sm whitespace-nowrap border-b-2 transition-colors ${
                active ? "border-primary text-primary font-medium" : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {g.label}
            </NavLink>
          );
        })}
      </div>

      {/* Sub-tabs do grupo ativo */}
      {(() => {
        const active = groups.find((g) => isGroupActive(g, loc.pathname));
        if (!active?.children) return null;
        return (
          <div className="flex gap-1 flex-wrap -mt-2">
            {active.children.map((c) => {
              const isActive = loc.pathname === c.path;
              return (
                <NavLink
                  key={c.path}
                  to={c.path}
                  end
                  className={`px-3 py-1.5 text-xs rounded-full transition-colors ${
                    isActive
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                  }`}
                >
                  {c.label}
                </NavLink>
              );
            })}
          </div>
        );
      })()}

      <Outlet />
    </ModulePage>
  );
}

