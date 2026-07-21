import { Outlet, Link, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { FolderOpen, MessageSquare, User, LogOut, Scale, LayoutDashboard } from "lucide-react";
import logo from "@/assets/logo-scd.jpeg";
import AccessibilityBar from "@/components/portal/AccessibilityBar";

const navItems = [
  { label: "Meus Processos", path: "/portal-cliente", icon: Scale },
  { label: "Documentos", path: "/portal-cliente/documentos", icon: FolderOpen },
  { label: "Mensagens", path: "/portal-cliente/mensagens", icon: MessageSquare },
  { label: "Meu Perfil", path: "/portal-cliente/perfil", icon: User },
];


export default function PortalLayout() {
  const { user, signOut } = useAuth();
  const location = useLocation();
  const name = user?.user_metadata?.full_name || user?.email?.split("@")[0] || "Cliente";
  const initials = name.split(" ").map((n: string) => n[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="min-h-screen bg-background">
      {/* Top navbar */}
      <header className="sticky top-0 z-50 bg-card border-b">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center gap-4">
          <Link to="/portal-cliente" className="flex items-center gap-3 shrink-0">
            <img src={logo} alt="ScD Advocacia" className="w-9 h-9 rounded-lg object-cover" />
            <div className="hidden sm:block">
              <h1 className="text-sm font-bold font-display text-foreground">Portal do Cliente</h1>
              <p className="text-[10px] text-muted-foreground">ScD Advocacia</p>
            </div>
          </Link>

          <nav className="flex-1 flex items-center gap-1 ml-6 overflow-x-auto">
            {navItems.map((item) => {
              const active = location.pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`flex items-center gap-2 px-3 py-2 rounded-md text-sm whitespace-nowrap transition-colors ${
                    active ? "bg-primary/10 text-primary font-medium" : "text-muted-foreground hover:text-foreground hover:bg-muted"
                  }`}
                >
                  <item.icon size={16} />
                  <span className="hidden md:inline">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <AccessibilityBar />
            <Avatar className="h-8 w-8">
              <AvatarFallback className="bg-primary text-primary-foreground text-xs font-bold">{initials}</AvatarFallback>
            </Avatar>
            <span className="text-sm text-foreground hidden md:inline">{name}</span>
            <Button variant="ghost" size="icon" onClick={signOut} title="Sair" className="text-muted-foreground hover:text-destructive">
              <LogOut size={16} />
            </Button>
          </div>
        </div>
      </header>

      {/* Content */}
      <main className="max-w-6xl mx-auto px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}
