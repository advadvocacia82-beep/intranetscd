import React from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

interface State {
  hasError: boolean;
  error?: Error;
  /** chave usada para remontar os filhos ao clicar em "Tentar novamente" */
  tentativa: number;
}

/** Detecta falhas de carregamento de arquivo do site (versão nova publicada). */
function ehFalhaDeCarregamento(error?: Error) {
  const t = `${error?.name ?? ""} ${error?.message ?? ""}`.toLowerCase();
  return (
    t.includes("dynamically imported module") ||
    t.includes("failed to fetch dynamically") ||
    t.includes("loading chunk") ||
    t.includes("importing a module script failed") ||
    t.includes("unexpected token '<'")
  );
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, tentativa: 0 };
  }

  componentDidUpdate(_: unknown, prev: State) {
    // Tradutor do navegador / extensões mexem na página e derrubam a tela
    // (removeChild/insertBefore). Recupera sozinho uma vez, sem o usuário ver erro.
    const m = String(this.state.error?.message || "");
    if (this.state.hasError && !prev.hasError && /removeChild|insertBefore|not a child of this node/i.test(m) && this.state.tentativa < 2) {
      setTimeout(() => this.handleRetry(), 50);
    }
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    // Detalhes técnicos só em desenvolvimento; o usuário vê uma mensagem simples.
    if (import.meta.env.DEV) {
      console.error("[ErrorBoundary] Falha ao renderizar tela:", {
        message: error?.message,
        stack: error?.stack,
        componentStack: info?.componentStack,
        url: typeof window !== "undefined" ? window.location.href : undefined,
        timestamp: new Date().toISOString(),
      });
    }
  }

  handleRetry = () => {
    // Remonta apenas esta parte da tela — não recarrega a intranet inteira.
    this.setState((s) => ({ hasError: false, error: undefined, tentativa: s.tentativa + 1 }));
  };

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      const desatualizado = ehFalhaDeCarregamento(this.state.error);
      return (
        <div className="flex min-h-[60vh] items-center justify-center p-6">
          <div className="text-center max-w-md space-y-4">
            <div className="flex justify-center">
              <AlertTriangle className="w-14 h-14 text-destructive opacity-80" />
            </div>
            <h1 className="text-xl font-bold text-foreground">Não foi possível carregar esta tela</h1>
            <p className="text-muted-foreground text-sm leading-relaxed">
              {desatualizado
                ? "Há uma versão mais nova do sistema. Recarregue a página para continuar."
                : "Algo deu errado aqui. Clique em “Tentar novamente” — o resto da intranet continua funcionando."}
            </p>
            {import.meta.env.DEV && this.state.error && (
              <details className="text-left bg-muted rounded-lg p-3 text-xs text-muted-foreground">
                <summary className="cursor-pointer font-medium mb-1">Detalhes técnicos</summary>
                <pre className="whitespace-pre-wrap break-words">{this.state.error.message}</pre>
              </details>
            )}
            <div className="flex gap-2 justify-center">
              <Button onClick={this.handleRetry} variant="default" className="gap-2">
                <RefreshCw className="w-4 h-4" />
                Tentar novamente
              </Button>
              <Button onClick={this.handleReload} variant="outline">
                Recarregar página
              </Button>
            </div>
          </div>
        </div>
      );
    }

    return <React.Fragment key={this.state.tentativa}>{this.props.children}</React.Fragment>;
  }
}
