import { Link, useLocation } from "react-router-dom";
import {
  BriefcaseBusiness,
  Cake,
  CalendarDays,
  GraduationCap,
  LayoutDashboard,
  Network,
  UserRoundSearch,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";

const groups = [
  {
    label: "Pessoas",
    items: [
      { label: "Colaboradores", path: "/rh/colaboradores", icon: Users },
      { label: "Equipe", path: "/rh/equipe", icon: LayoutDashboard },
      { label: "Diretório", path: "/rh/diretorio", icon: UserRoundSearch },
      { label: "Organograma", path: "/rh/organograma", icon: Network },
    ],
  },
  {
    label: "Talentos",
    items: [
      { label: "Recrutamento", path: "/rh/recrutamento", icon: BriefcaseBusiness },
      { label: "Vagas", path: "/rh/vagas", icon: BriefcaseBusiness },
      { label: "Banco de talentos", path: "/rh/banco-talentos", icon: UserRoundSearch },
      { label: "Onboarding", path: "/rh/onboarding", icon: GraduationCap },
    ],
  },
  {
    label: "Rotina",
    items: [
      { label: "Aniversários", path: "/rh/aniversarios", icon: Cake },
      { label: "Férias e ausências", path: "/rh/ferias-ausencias", icon: CalendarDays },
      { label: "Treinamentos", path: "/rh/treinamentos", icon: GraduationCap },
      { label: "Avaliação", path: "/rh/avaliacao-desempenho", icon: LayoutDashboard },
      { label: "Home office", path: "/rh/home-office", icon: CalendarDays },
    ],
  },
];

export function RHModuleNav() {
  const location = useLocation();

  return (
    <aside className="hidden w-52 shrink-0 border-r border-border bg-foreground px-3 py-5 text-background xl:block">
      <div className="mb-6 flex items-center gap-2 px-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-xs font-bold text-primary-foreground">RH</div>
        <div>
          <p className="font-display text-sm font-semibold">Gestão de pessoas</p>
          <p className="text-[11px] text-background/55">ScD Advocacia</p>
        </div>
      </div>

      <nav className="space-y-5" aria-label="Navegação do RH">
        {groups.map((group) => (
          <div key={group.label}>
            <p className="mb-1.5 px-2 text-[10px] font-bold uppercase text-background/45">{group.label}</p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const active = location.pathname === item.path;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    className={cn(
                      "flex min-h-9 items-center gap-2 rounded-md px-2.5 text-xs font-medium transition-colors",
                      active
                        ? "bg-primary text-primary-foreground"
                        : "text-background/65 hover:bg-background/10 hover:text-background",
                    )}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    </aside>
  );
}