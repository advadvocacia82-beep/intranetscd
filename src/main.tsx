import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { ErrorBoundary } from "./components/ErrorBoundary";

// Build/version banner — útil para confirmar em prod qual bundle está rodando.
// Cole no console: console.log(window.__INTRANET_BUILD__)
const BUILD_TAG = `R10-${new Date().toISOString().slice(0, 16)}`;
// @ts-ignore
window.__INTRANET_BUILD__ = BUILD_TAG;
// eslint-disable-next-line no-console
console.log(
  `%c[Intranet build] ${BUILD_TAG}`,
  "background:#0f172a;color:#22c55e;padding:2px 6px;border-radius:3px;font-weight:bold",
);

// Depois de uma nova publicação os arquivos (chunks) antigos deixam de existir e a tela quebrava com
// "Failed to fetch dynamically imported module". O Vite avisa com "vite:preloadError": recarregamos a
// página UMA vez (no máximo a cada 60 s) para buscar a versão nova, em vez de deixar o menu quebrado.
window.addEventListener("vite:preloadError", (event) => {
  try {
    const chave = "__reload_chunk_at";
    const ultimo = Number(sessionStorage.getItem(chave) || 0);
    if (Date.now() - ultimo < 60_000) return; // já tentou há pouco: deixa o erro aparecer
    // Processamento em andamento (RotaDoc etc.): recarregar apagaria os arquivos enviados. A tela mostra o erro.
    if (((window as unknown as { __processandoArquivos?: number }).__processandoArquivos || 0) > 0) return;
    sessionStorage.setItem(chave, String(Date.now()));
    event.preventDefault();
    window.location.reload();
  } catch {
    /* sem sessionStorage: segue o fluxo normal de erro */
  }
});

createRoot(document.getElementById("root")!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
