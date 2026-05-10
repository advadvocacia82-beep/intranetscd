import { useLocation } from "react-router-dom";
import PageGuide from "./PageGuide";
import { getHelpForRoute } from "./helpContent";

/**
 * Renderiza automaticamente um PageGuide com base na rota atual.
 * Plugado no AppLayout — não precisa importar em cada página.
 */
export default function RoutePageGuide() {
  const { pathname } = useLocation();
  const entry = getHelpForRoute(pathname);
  if (!entry) return null;
  // id estável por rota — dismiss persistente por página
  return <PageGuide id={`route:${pathname}`} entry={entry} />;
}
