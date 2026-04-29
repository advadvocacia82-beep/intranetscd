import { Plug } from "lucide-react";
import { AdvboxIntegrationPanel } from "@/components/advbox/AdvboxIntegrationPanel";

export default function Integracoes() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
          <Plug className="w-7 h-7 text-primary" />
          Integrações
        </h1>
        <p className="text-sm text-muted-foreground mt-1">Central de integrações e conexões externas.</p>
      </div>
      <AdvboxIntegrationPanel />
    </div>
  );
}
