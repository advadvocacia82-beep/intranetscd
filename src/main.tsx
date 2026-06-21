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

createRoot(document.getElementById("root")!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
