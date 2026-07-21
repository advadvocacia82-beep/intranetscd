import { Outlet, useLocation } from "react-router-dom";
import AppSidebar from "./AppSidebar";
import TopBar from "./TopBar";
import ChatWidget from "@/components/ia/ChatWidget";
import HelpFab from "@/components/help/HelpFab";
import RoutePageGuide from "@/components/help/RoutePageGuide";
import OnboardingTour from "@/components/OnboardingTour";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { useUnreadMessages } from "@/hooks/useUnreadMessages";
import { useDocumentTitleUnread } from "@/hooks/useDocumentTitleUnread";
import { useBrowserNotifications } from "@/hooks/useBrowserNotifications";
import BudgetBanner from "@/components/admin/BudgetBanner";
import { useActivityTracker } from "@/hooks/useActivityTracker";

export default function AppLayout() {
  const location = useLocation();
  const isWhatsappPage = location.pathname.startsWith("/whatsapp") || location.pathname.startsWith("/comercial/whatsapp");
  // Esconder widget em páginas onde atrapalha (chat de agente em tela cheia)
  const isAgentChatPage = /^\/ia\/agentes\/[^/]+/.test(location.pathname);
  const hideChatWidget = isWhatsappPage || isAgentChatPage;

  // Hooks globais de mensagens internas
  const { total } = useUnreadMessages();
  useDocumentTitleUnread(total);
  useBrowserNotifications();
  useActivityTracker();

  return (
    <div className="flex min-h-screen bg-background">
      <AppSidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar />
        <BudgetBanner />
        <main className={`flex-1 overflow-auto ${isWhatsappPage ? "p-0" : "p-6"}`}>
          <ErrorBoundary>
            {!isWhatsappPage && <RoutePageGuide />}
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>
      {!hideChatWidget && <ChatWidget />}
      {!isWhatsappPage && <HelpFab />}
      <OnboardingTour />
    </div>
  );
}
