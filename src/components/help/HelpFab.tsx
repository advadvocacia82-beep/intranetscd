import { useLocation, Link } from "react-router-dom";
import { HelpCircle, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { getHelpForRoute } from "./helpContent";

/**
 * FAB de ajuda contextual. Aparece em todas as páginas (exceto rotas excluídas).
 * Mostra o conteúdo da rota atual em um Sheet lateral.
 */
export default function HelpFab() {
  const { pathname } = useLocation();
  const entry = getHelpForRoute(pathname);

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button
          size="icon"
          data-tour="help-fab"
          className="fixed bottom-6 right-6 z-40 h-12 w-12 rounded-full shadow-lg"
          title="Preciso de ajuda nesta página"
        >
          <HelpCircle size={22} />
        </Button>
      </SheetTrigger>
      <SheetContent className="overflow-y-auto">
        <div className="space-y-5 pt-6">
          {entry ? (
            <>
              <div>
                <h2 className="text-lg font-bold">{entry.title}</h2>
                <p className="text-sm text-muted-foreground mt-1">{entry.short}</p>
              </div>
              {entry.steps && (
                <div>
                  <h3 className="font-semibold text-sm mb-2">Passo a passo</h3>
                  <ol className="space-y-2 text-sm list-decimal pl-5">
                    {entry.steps.map((s, i) => <li key={i}>{s}</li>)}
                  </ol>
                </div>
              )}
              {entry.tips && (
                <div>
                  <h3 className="font-semibold text-sm mb-2">Dicas</h3>
                  <ul className="space-y-2 text-sm list-disc pl-5 text-muted-foreground">
                    {entry.tips.map((s, i) => <li key={i}>{s}</li>)}
                  </ul>
                </div>
              )}
            </>
          ) : (
            <div>
              <h2 className="text-lg font-bold">Ajuda</h2>
              <p className="text-sm text-muted-foreground mt-2">
                Esta página ainda não tem um guia específico. Se tiver dúvida, abra o Manual completo.
              </p>
            </div>
          )}
          <div className="pt-4 border-t">
            <Link to="/manual">
              <Button variant="outline" className="w-full">
                <BookOpen size={16} className="mr-2" />
                Abrir Manual completo
              </Button>
            </Link>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
