import { useEffect, useRef, useState } from "react";
import { Outlet, Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { usePortalCliente } from "@/hooks/usePortalCliente";
import { supabase } from "@/integrations/supabase/client";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  FolderOpen, MessageSquare, User, LogOut, Scale, Menu, Home, Settings,
} from "lucide-react";
import logo from "@/assets/logo-scd.jpeg";
import AccessibilityBar from "@/components/portal/AccessibilityBar";
import ChatFab from "@/components/portal/ChatFab";
import { ErrorBoundary } from "@/components/ErrorBoundary";

const navItems = [
  { label: "Início", path: "/portal-cliente", icon: Home, end: true },
  { label: "Meus Processos", path: "/portal-cliente/processos", icon: Scale },
  { label: "Documentos", path: "/portal-cliente/documentos", icon: FolderOpen },
  { label: "Mensagens", path: "/portal-cliente/mensagens", icon: MessageSquare },
  { label: "Meu Perfil", path: "/portal-cliente/perfil", icon: User },
  { label: "Configurações", path: "/portal-cliente/perfil", icon: Settings },
];

export default function PortalLayout() {
  const { user, signOut } = useAuth();
  const { cliente } = usePortalCliente();
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const name = user?.user_metadata?.full_name || user?.email?.split("@")[0] || "Cliente";
  const initials = name.split(" ").map((n: string) => n[0]).slice(0, 2).join("").toUpperCase();

  // Auto-sync ADVBox: dispara em background no primeiro acesso ou se a última sync > 6h.
  const autoSyncRef = useRef(false);
  useEffect(() => {
    if (!cliente?.id || autoSyncRef.current) return;
    const ultima = cliente.ultima_sincronizacao_advbox ? new Date(cliente.ultima_sincronizacao_advbox).getTime() : 0;
    const stale = !ultima || Date.now() - ultima > 6 * 60 * 60 * 1000;
    if (!stale) return;
    autoSyncRef.current = true;
    supabase.functions.invoke("portal-sync-processos", { body: { portal_cliente_id: cliente.id } }).catch(() => {});
  }, [cliente?.id, cliente?.ultima_sincronizacao_advbox]);

  const isActive = (path: string, end?: boolean) =>
    end ? location.pathname === path : location.pathname.startsWith(path);

  const go = (path: string) => {
    setOpen(false);
    navigate(path);
  };

  return (
    <div className="min-h-screen bg-background overflow-x-hidden">
      {/* Compact mobile-first header */}
      <header className="sticky top-0 z-40 bg-card border-b">
        <div className="mx-auto max-w-3xl px-4 h-14 flex items-center gap-3">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="h-11 w-11" aria-label="Abrir menu">
                <Menu className="w-6 h-6" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-[80vw] max-w-sm p-0 flex flex-col">
              <SheetHeader className="p-4 border-b text-left">
                <div className="flex items-center gap-3">
                  <img src={logo} alt="ScD Advocacia" className="w-10 h-10 rounded-lg object-cover" />
                  <div>
                    <SheetTitle className="text-base">Portal do Cliente</SheetTitle>
                    <p className="text-xs text-muted-foreground">ScD Advocacia</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 pt-3">
                  <Avatar className="h-10 w-10">
                    <AvatarFallback className="bg-primary text-primary-foreground text-sm font-bold">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{name}</p>
                    <p className="text-xs text-muted-foreground truncate">{user?.email}</p>
                  </div>
                </div>
              </SheetHeader>

              <nav className="flex-1 overflow-y-auto py-2">
                {navItems.map((item) => {
                  const active = isActive(item.path, item.end);
                  return (
                    <button
                      key={item.label}
                      onClick={() => go(item.path)}
                      className={`w-full flex items-center gap-4 px-5 py-4 text-base text-left transition-colors ${
                        active
                          ? "bg-primary/10 text-primary font-semibold"
                          : "text-foreground hover:bg-muted"
                      }`}
                      style={{ minHeight: 56 }}
                    >
                      <item.icon className="w-6 h-6 shrink-0" aria-hidden />
                      {item.label}
                    </button>
                  );
                })}
              </nav>

              <div className="border-t p-4 space-y-3">
                <AccessibilityBar />
                <Button
                  variant="outline"
                  className="w-full justify-start h-12 text-base text-destructive hover:text-destructive"
                  onClick={() => { setOpen(false); signOut(); }}
                >
                  <LogOut className="w-5 h-5 mr-3" /> Sair
                </Button>
              </div>
            </SheetContent>
          </Sheet>

          <Link to="/portal-cliente" className="flex items-center gap-2 min-w-0 flex-1">
            <img src={logo} alt="" className="w-8 h-8 rounded-md object-cover shrink-0" />
            <div className="min-w-0">
              <h1 className="text-sm font-bold font-display text-foreground leading-tight truncate">
                Portal do Cliente
              </h1>
              <p className="text-[10px] text-muted-foreground leading-tight truncate">ScD Advocacia</p>
            </div>
          </Link>

          <Link to="/portal-cliente/perfil" aria-label="Meu perfil" className="shrink-0">
            <Avatar className="h-10 w-10">
              <AvatarFallback className="bg-primary text-primary-foreground text-sm font-bold">
                {initials}
              </AvatarFallback>
            </Avatar>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-5 pb-28">
        <ErrorBoundary key={location.pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>

      <ChatFab />
    </div>
  );
}
