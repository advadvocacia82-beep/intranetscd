import { Outlet, useLocation } from "react-router-dom";
import AppSidebar from "./AppSidebar";
import TopBar from "./TopBar";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { useUnreadMessages } from "@/hooks/useUnreadMessages";
import { useDocumentTitleUnread } from "@/hooks/useDocumentTitleUnread";
import { useBrowserNotifications } from "@/hooks/useBrowserNotifications";
import BudgetBanner from "@/components/admin/BudgetBanner";
import { useActivityTracker } from "@/hooks/useActivityTracker";

export default function AppLayout() {
  const location = useLocation();
  const isWhatsappPage = location.pathname.startsWith("/whatsapp") || location.pathname.startsWith("/comercial/whatsapp");


  // Hooks globais de mensagens internas
  const { total } = useUnreadMessages();
  useDocumentTitleUnread(total);
  useBrowserNotifications();
  useActivityTracker();

  return (
    <div className="flex min-h-screen bg-background">
      {/* Sidebar isolada: um crash aqui (RLS, hook global) não pode derrubar todo o app. */}
      <ErrorBoundary>
        <AppSidebar />
      </ErrorBoundary>
      <div className="flex-1 flex flex-col min-w-0">
        <ErrorBoundary>
          <TopBar />
        </ErrorBoundary>
        <ErrorBoundary>
          <BudgetBanner />
        </ErrorBoundary>
        <main className={`flex-1 overflow-auto ${isWhatsappPage ? "p-0" : "p-6"}`}>
          {/* key={pathname}: reseta o ErrorBoundary a cada navegação, para que
              uma tela quebrada não trave o restante do app. */}
          <ErrorBoundary key={location.pathname}>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}
