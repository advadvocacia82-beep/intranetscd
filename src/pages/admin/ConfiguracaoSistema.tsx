import ModulePage from "@/components/layout/ModulePage";
import { useSystemModules } from "@/hooks/useSystemModules";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Settings, Loader2 } from "lucide-react";

export default function ConfiguracaoSistema() {
  const { modules, isLoading, toggleModule } = useSystemModules();

  const activeCount = modules.filter((m) => m.enabled).length;

  return (
    <ModulePage
      title="Configuração do Sistema"
      description="Ative ou desative módulos do sistema. Módulos desativados não aparecem no menu para nenhum usuário."
      icon={Settings}
    >
      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <>
          <div className="flex items-center gap-3 mb-6">
            <Badge variant="secondary" className="text-sm">
              {activeCount} de {modules.length} módulos ativos
            </Badge>
          </div>

          <div className="grid gap-3">
            {modules.map((mod) => (
              <Card key={mod.id} className={!mod.enabled ? "opacity-60" : ""}>
                <CardHeader className="flex flex-row items-center justify-between py-4 px-5 space-y-0">
                  <div className="space-y-0.5">
                    <CardTitle className="text-sm font-medium">{mod.label}</CardTitle>
                    <CardDescription className="text-xs">
                      {mod.enabled ? "Visível no menu" : "Oculto do menu"}
                    </CardDescription>
                  </div>
                  <Switch
                    checked={mod.enabled}
                    onCheckedChange={(checked) =>
                      toggleModule.mutate({ id: mod.id, enabled: checked })
                    }
                    disabled={toggleModule.isPending}
                  />
                </CardHeader>
              </Card>
            ))}
          </div>
        </>
      )}
    </ModulePage>
  );
}
