import { NavLink, Outlet } from "react-router-dom";
import { Library, FileStack, FolderOpen, Settings2 } from "lucide-react";
import { cn } from "@/lib/utils";

const abas = [
  { to: "/modelos", label: "Meus modelos", icon: FileStack, end: true },
  { to: "/modelos/publicos", label: "Biblioteca pública", icon: Library, end: false },
  { to: "/modelos/gerados", label: "Documentos gerados", icon: FolderOpen, end: false },
  { to: "/modelos/variaveis", label: "Variáveis (gestor)", icon: Settings2, end: false },
];

export default function ModelosLayout() {
  return (
    <div className="mx-auto flex max-w-[1500px] flex-col gap-6 lg:flex-row">
      <nav aria-label="Seções de modelos" className="lg:w-56 lg:shrink-0">
        <ul className="flex gap-2 overflow-x-auto lg:sticky lg:top-4 lg:flex-col lg:overflow-visible">
          {abas.map((aba) => (
            <li key={aba.to}>
              <NavLink
                to={aba.to}
                end={aba.end}
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    isActive
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )
                }
              >
                <aba.icon size={16} />
                {aba.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <div className="min-w-0 flex-1">
        <Outlet />
      </div>
    </div>
  );
}
