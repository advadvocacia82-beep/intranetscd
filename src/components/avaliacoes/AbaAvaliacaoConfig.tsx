import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Loader2, Save } from "lucide-react";

export default function AbaAvaliacaoConfig() {
  const queryClient = useQueryClient();
  const [nomeEmpresa, setNomeEmpresa] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [googleUrl, setGoogleUrl] = useState("");
  const [mensagem, setMensagem] = useState("");

  const { data: config, isLoading } = useQuery({
    queryKey: ["avaliacao-config"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("avaliacao_config")
        .select("*")
        .eq("id", true)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    if (!config) return;
    setNomeEmpresa(config.nome_empresa ?? "");
    setLogoUrl(config.logo_url ?? "");
    setGoogleUrl(config.google_review_url ?? "");
    setMensagem(config.mensagem_agradecimento ?? "");
  }, [config]);

  const salvar = useMutation({
    mutationFn: async () => {
      const url = googleUrl.trim();
      if (url && !/^https:\/\/.+/.test(url)) {
        throw new Error("O link de avaliação do Google precisa começar com https://");
      }
      const { error } = await supabase.from("avaliacao_config").upsert({
        id: true,
        nome_empresa: nomeEmpresa.trim() || "SCD Advocacia",
        logo_url: logoUrl.trim() || null,
        google_review_url: url || null,
        mensagem_agradecimento: mensagem.trim() || null,
        updated_at: new Date().toISOString(),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["avaliacao-config"] });
      toast.success("Configurações salvas.");
    },
    onError: (e: Error) => toast.error(e.message || "Não foi possível salvar."),
  });

  if (isLoading) {
    return <p className="py-10 text-center text-sm text-muted-foreground">Carregando…</p>;
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="text-base">Identidade da empresa</CardTitle>
          <CardDescription>Aparece na página pública de avaliação.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label>Nome da empresa</Label>
            <Input value={nomeEmpresa} onChange={(e) => setNomeEmpresa(e.target.value)} maxLength={80} />
          </div>
          <div className="space-y-1.5">
            <Label>URL do logotipo (opcional)</Label>
            <Input
              value={logoUrl}
              onChange={(e) => setLogoUrl(e.target.value)}
              placeholder="https://..."
              maxLength={500}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Mensagem de agradecimento</Label>
            <Textarea value={mensagem} onChange={(e) => setMensagem(e.target.value)} maxLength={300} />
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="text-base">Avaliação no Google</CardTitle>
          <CardDescription>
            Link oficial de avaliação do Perfil da Empresa no Google. Ele aparece para todos os clientes na
            tela de agradecimento, independentemente da nota.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label>Link de avaliação do Google</Label>
            <Input
              value={googleUrl}
              onChange={(e) => setGoogleUrl(e.target.value)}
              placeholder="https://g.page/r/..."
              maxLength={500}
            />
            <p className="text-xs text-muted-foreground">
              No Google Maps, abra o perfil da empresa → "Pedir avaliações" → copie o link.
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="lg:col-span-2">
        <Button onClick={() => salvar.mutate()} disabled={salvar.isPending}>
          {salvar.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Salvar configurações
        </Button>
      </div>
    </div>
  );
}
