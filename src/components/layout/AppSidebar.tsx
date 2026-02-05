import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  Scale,
  Brain,
  DollarSign,
  Users,
  MessageSquare,
  FolderOpen,
  Settings,
  Shield,
  Plug,
  Wrench,
  ChevronDown,
  ChevronRight,
  LogOut,
  Bell,
  Search,
} from "lucide-react";
import logo from "@/assets/logo-scd.jpeg";

interface NavSection {
  label: string;
  icon: React.ElementType;
  path?: string;
  children?: { label: string; path: string }[];
}

const navSections: NavSection[] = [
  {
    label: "Dashboard",
    icon: LayoutDashboard,
    path: "/",
  },
  {
    label: "Jurídico",
    icon: Scale,
    children: [
      { label: "Processos", path: "/juridico/processos" },
      { label: "Prazos", path: "/juridico/prazos" },
      { label: "Tarefas", path: "/juridico/tarefas" },
      { label: "Calculadora", path: "/juridico/calculadora" },
      { label: "Analytics", path: "/juridico/analytics" },
    ],
  },
  {
    label: "Inteligência Artificial",
    icon: Brain,
    children: [
      { label: "Agentes de IA", path: "/ia/agentes" },
      { label: "Gerar Peças", path: "/ia/pecas" },
      { label: "Chatbot", path: "/ia/chatbot" },
      { label: "Sumarização", path: "/ia/sumarizacao" },
      { label: "Transcrição", path: "/ia/transcricao" },
    ],
  },
  {
    label: "Financeiro",
    icon: DollarSign,
    children: [
      { label: "Visão Geral", path: "/financeiro" },
      { label: "Contas a Pagar", path: "/financeiro/pagar" },
      { label: "Contas a Receber", path: "/financeiro/receber" },
      { label: "Cobranças", path: "/financeiro/cobrancas" },
    ],
  },
  {
    label: "CRM",
    icon: Users,
    children: [
      { label: "Clientes", path: "/crm/clientes" },
      { label: "Leads", path: "/crm/leads" },
      { label: "Pipeline", path: "/crm/pipeline" },
    ],
  },
  {
    label: "RH",
    icon: Users,
    children: [
      { label: "Equipe", path: "/rh/equipe" },
      { label: "Recrutamento", path: "/rh/recrutamento" },
      { label: "Treinamentos", path: "/rh/treinamentos" },
    ],
  },
  {
    label: "Comunicação",
    icon: MessageSquare,
    children: [
      { label: "Mensagens", path: "/comunicacao/mensagens" },
      { label: "Mural de Avisos", path: "/comunicacao/mural" },
      { label: "Portal do Cliente", path: "/comunicacao/portal" },
    ],
  },
  {
    label: "Documentos",
    icon: FolderOpen,
    children: [
      { label: "Templates", path: "/documentos/templates" },
      { label: "Biblioteca", path: "/documentos/biblioteca" },
    ],
  },
  {
    label: "Utilidades",
    icon: Wrench,
    path: "/utilidades",
  },
  {
    label: "Integrações",
    icon: Plug,
    path: "/integracoes",
  },
  {
    label: "Segurança",
    icon: Shield,
    path: "/seguranca",
  },
  {
    label: "Configurações",
    icon: Settings,
    path: "/configuracoes",
  },
];

export default function AppSidebar() {
  const location = useLocation();
  const [expandedSections, setExpandedSections] = useState<string[]>(["Jurídico", "Inteligência Artificial"]);
  const [collapsed, setCollapsed] = useState(false);

  const toggleSection = (label: string) => {
    setExpandedSections((prev) =>
      prev.includes(label) ? prev.filter((s) => s !== label) : [...prev, label]
    );
  };

  const isActive = (path?: string) => path === location.pathname;
  const isSectionActive = (section: NavSection) => {
    if (section.path) return isActive(section.path);
    return section.children?.some((c) => location.pathname.startsWith(c.path));
  };

  return (
    <aside className={`sidebar-gradient flex flex-col h-screen sticky top-0 transition-all duration-300 ${collapsed ? "w-[72px]" : "w-[260px]"} shrink-0`}>
      {/* Logo */}
      <div className="flex items-center gap-3 px-4 py-5 border-b border-sidebar-border">
        <img src={logo} alt="ScD Advocacia" className="w-10 h-10 rounded-lg object-cover" />
        {!collapsed && (
          <div className="overflow-hidden">
            <h1 className="text-sm font-bold text-sidebar-accent-foreground tracking-wide font-display">ScD Advocacia</h1>
            <p className="text-[10px] text-sidebar-foreground/60 uppercase tracking-widest">Intranet</p>
          </div>
        )}
      </div>

      {/* Search */}
      {!collapsed && (
        <div className="px-3 pt-4 pb-2">
          <div className="flex items-center gap-2 bg-sidebar-accent/50 rounded-md px-3 py-2 text-sidebar-foreground/50 text-xs cursor-pointer hover:bg-sidebar-accent transition-colors">
            <Search size={14} />
            <span>Buscar...</span>
            <span className="ml-auto text-[10px] bg-sidebar-border px-1.5 py-0.5 rounded">⌘K</span>
          </div>
        </div>
      )}

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-2 py-2 space-y-0.5 scrollbar-thin">
        {navSections.map((section) => {
          const Icon = section.icon;
          const active = isSectionActive(section);
          const expanded = expandedSections.includes(section.label);

          if (section.path) {
            return (
              <Link
                key={section.label}
                to={section.path}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-md text-[13px] font-medium transition-all duration-150 ${
                  active
                    ? "bg-sidebar-primary/15 text-sidebar-primary"
                    : "text-sidebar-foreground/70 hover:bg-sidebar-accent/40 hover:text-sidebar-accent-foreground"
                }`}
              >
                <Icon size={18} className={active ? "text-sidebar-primary" : ""} />
                {!collapsed && <span>{section.label}</span>}
              </Link>
            );
          }

          return (
            <div key={section.label}>
              <button
                onClick={() => toggleSection(section.label)}
                className={`flex items-center gap-3 w-full px-3 py-2.5 rounded-md text-[13px] font-medium transition-all duration-150 ${
                  active
                    ? "bg-sidebar-accent/50 text-sidebar-accent-foreground"
                    : "text-sidebar-foreground/70 hover:bg-sidebar-accent/40 hover:text-sidebar-accent-foreground"
                }`}
              >
                <Icon size={18} className={active ? "text-sidebar-primary" : ""} />
                {!collapsed && (
                  <>
                    <span className="flex-1 text-left">{section.label}</span>
                    {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                  </>
                )}
              </button>
              {!collapsed && expanded && section.children && (
                <div className="ml-5 pl-4 border-l border-sidebar-border/50 mt-1 space-y-0.5">
                  {section.children.map((child) => (
                    <Link
                      key={child.path}
                      to={child.path}
                      className={`block px-3 py-2 rounded-md text-[12px] transition-all duration-150 ${
                        isActive(child.path)
                          ? "bg-sidebar-primary/15 text-sidebar-primary font-semibold"
                          : "text-sidebar-foreground/55 hover:text-sidebar-accent-foreground hover:bg-sidebar-accent/30"
                      }`}
                    >
                      {child.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* User */}
      <div className="border-t border-sidebar-border p-3">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-sidebar-primary flex items-center justify-center text-sidebar-primary-foreground text-xs font-bold">
            SP
          </div>
          {!collapsed && (
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-sidebar-accent-foreground truncate">Sueli Pereira</p>
              <p className="text-[10px] text-sidebar-foreground/50">Administradora</p>
            </div>
          )}
          {!collapsed && (
            <button className="text-sidebar-foreground/40 hover:text-sidebar-foreground transition-colors">
              <LogOut size={16} />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
