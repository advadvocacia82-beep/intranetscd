import { Outlet, useLocation } from "react-router-dom";
import AppSidebar from "./AppSidebar";
import TopBar from "./TopBar";
import ChatWidget from "@/components/ia/ChatWidget";
import { ErrorBoundary } from "@/components/ErrorBoundary";

export default function AppLayout() {
  const location = useLocation();
  const isWhatsappPage = location.pathname.startsWith("/whatsapp");

  return (
    <div className="flex min-h-screen bg-background">
      <AppSidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar />
        <main className="flex-1 p-6 overflow-auto">
          <ErrorBoundary>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>
      {!isWhatsappPage && <ChatWidget />}
    </div>
  );
}

