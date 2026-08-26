import { NavLink, Outlet } from "react-router-dom";
import { Library, FileStack, FolderOpen, Settings2, UploadCloud } from "lucide-react";
import { cn } from "@/lib/utils";

const abas = [
  { to: "/modelos", label: "Meus modelos", icon: FileStack, end: true },
  { to: "/modelos/publicos", label: "Biblioteca da equipe", icon: Library, end: false },
  { to: "/modelos/gerados", label: "Documentos gerados", icon: FolderOpen, end: false },
  { to: "/modelos/variaveis", label: "Variáveis", icon: Settings2, end: false },
  { to: "/modelos/upload", label: "Upload de Modelo", icon: UploadCloud, end: false },
];


export default function ModelosLayout() {
  return (
    <div className="mx-auto flex max-w-[1500px] flex-col gap-5">
      <nav aria-label="Seções de modelos">
        <ul className="flex gap-1 overflow-x-auto rounded-full border border-border bg-card p-1 shadow-sm">
          {abas.map((aba) => (
            <li key={aba.to} className="flex-1">
              <NavLink
                to={aba.to}
                end={aba.end}
                className={({ isActive }) =>
                  cn(
                    "flex items-center justify-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    isActive
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )
                }
              >
                <aba.icon size={15} />
                {aba.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <div className="min-w-0">
        <Outlet />
      </div>
    </div>
  );
}
