import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { mcpPlugin } from "@lovable.dev/mcp-js/stacks/supabase/vite";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [react(), mcpPlugin(), mode === "development" && componentTagger()].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  // Pré-carrega as bibliotecas de áudio/upload da transcrição para o navegador
  // não recarregar a página no meio de um envio longo.
  optimizeDeps: {
    include: ["@ffmpeg/ffmpeg", "@ffmpeg/util", "tus-js-client"],
    exclude: ["@ffmpeg/core"],
  },
}));
