import { useEffect, useState } from "react";
import { Loader2, Save } from "lucide-react";

import { useDocConfigGlobal } from "@/hooks/useDocConfigGlobal";
import {
  CONFIG_PADRAO,
  MARGENS_PADRAO,
  type ConfigDocumento,
  type MargensCm,
} from "@/lib/modelos/configDocumento";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface ConfigModeloEditavel {
  usar_config_global: boolean;
  cabecalho_html: string;
  rodape_html: string;
  fonte_padrao: string;
  tamanho_fonte: string;
  numerar_paginas: boolean;
  margens: MargensCm;
  orientacao: "retrato" | "paisagem";
  papel_timbrado: boolean;
  marca_dagua: string;
}

interface Props {
  aberto: boolean;
  onAberto: (v: boolean) => void;
  modelo: ConfigModeloEditavel;
  onModelo: (valores: Partial<ConfigModeloEditavel>) => void;
  podeEditarGlobal: boolean;
}

const FONTES = [
  "Times New Roman, serif",
  "Arial, sans-serif",
  "Calibri, sans-serif",
  "Georgia, serif",
  "Verdana, sans-serif",
];
const TAMANHOS = ["10pt", "11pt", "12pt", "13pt", "14pt"];

function CamposMargens({
  valor,
  onValor,
}: {
  valor: MargensCm;
  onValor: (m: MargensCm) => void;
}) {
  const campos: Array<{ chave: keyof MargensCm; nome: string }> = [
    { chave: "top", nome: "Superior" },
    { chave: "bottom", nome: "Inferior" },
    { chave: "left", nome: "Esquerda" },
    { chave: "right", nome: "Direita" },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {campos.map((c) => (
        <div key={c.chave} className="space-y-1">
          <Label className="text-[11px]">{c.nome} (cm)</Label>
          <Input
            type="number"
            step="0.1"
            min="0"
            max="8"
            value={valor[c.chave]}
            onChange={(e) =>
              onValor({ ...valor, [c.chave]: Math.max(0, Number(e.target.value) || 0) })
            }
            className="h-8 text-xs"
          />
        </div>
      ))}
    </div>
  );
}

/** Identidade documental: padrão do escritório e ajuste próprio do modelo. */
export default function ConfigDocumentoDialog({
  aberto,
  onAberto,
  modelo,
  onModelo,
  podeEditarGlobal,
}: Props) {
  const { config, carregando, salvar } = useDocConfigGlobal();
  const [rascunho, setRascunho] = useState<ConfigDocumento>(CONFIG_PADRAO);
  const [aplicarATodos, setAplicarATodos] = useState(false);

  useEffect(() => {
    if (config) {
      setRascunho({
        formatacao_v2: config.formatacao_v2,
        alinhamento_padrao: config.alinhamento_padrao,
        entrelinha_padrao: config.entrelinha_padrao,
        espaco_antes_pt: config.espaco_antes_pt,
        espaco_depois_pt: config.espaco_depois_pt,
        recuo_primeira_linha_cm: config.recuo_primeira_linha_cm,
        cabecalho_html: config.cabecalho_html,
        rodape_html: config.rodape_html,
        timbre_url: config.timbre_url,
        logo_url: config.logo_url,
        margens: config.margens,
        fonte_padrao: config.fonte_padrao,
        tamanho_fonte: config.tamanho_fonte,
        numerar_paginas: config.numerar_paginas,
      });
    }
  }, [config]);

  return (
    <Dialog open={aberto} onOpenChange={onAberto}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Identidade documental</DialogTitle>
          <DialogDescription className="text-xs">
            Cabeçalho, rodapé, timbre, margens e fonte ficam fora do texto. Trocar o padrão do
            escritório atualiza todos os modelos que seguem o padrão.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="modelo">
          <TabsList>
            <TabsTrigger value="modelo">Este modelo</TabsTrigger>
            <TabsTrigger value="global">Padrão do escritório</TabsTrigger>
          </TabsList>

          <TabsContent value="modelo" className="space-y-4 pt-3">
            <div className="flex items-center justify-between rounded-xl border p-3">
              <div>
                <Label className="text-sm">Usar o padrão do escritório</Label>
                <p className="text-[11px] text-muted-foreground">
                  Desligue para dar a este modelo cabeçalho, rodapé, fonte e margens próprios.
                </p>
              </div>
              <Switch
                checked={modelo.usar_config_global}
                onCheckedChange={(v) => onModelo({ usar_config_global: v })}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex items-center justify-between rounded-xl border p-3">
                <Label className="text-xs">Papel timbrado</Label>
                <Switch
                  checked={modelo.papel_timbrado}
                  onCheckedChange={(v) => onModelo({ papel_timbrado: v })}
                />
              </div>
              <div className="flex items-center justify-between rounded-xl border p-3">
                <Label className="text-xs">Numerar páginas</Label>
                <Switch
                  checked={modelo.numerar_paginas}
                  onCheckedChange={(v) => onModelo({ numerar_paginas: v })}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label className="text-[11px]">Orientação</Label>
                <Select
                  value={modelo.orientacao}
                  onValueChange={(v) => onModelo({ orientacao: v as "retrato" | "paisagem" })}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="retrato">Retrato</SelectItem>
                    <SelectItem value="paisagem">Paisagem</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Fonte</Label>
                <Select
                  value={modelo.fonte_padrao || CONFIG_PADRAO.fonte_padrao}
                  onValueChange={(v) => onModelo({ fonte_padrao: v })}
                  disabled={modelo.usar_config_global}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FONTES.map((f) => (
                      <SelectItem key={f} value={f}>
                        {f.split(",")[0]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Tamanho</Label>
                <Select
                  value={modelo.tamanho_fonte || CONFIG_PADRAO.tamanho_fonte}
                  onValueChange={(v) => onModelo({ tamanho_fonte: v })}
                  disabled={modelo.usar_config_global}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TAMANHOS.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <CamposMargens valor={modelo.margens} onValor={(m) => onModelo({ margens: m })} />

            <div className="space-y-1">
              <Label className="text-[11px]">Marca d'água (opcional)</Label>
              <Input
                value={modelo.marca_dagua}
                onChange={(e) => onModelo({ marca_dagua: e.target.value })}
                placeholder="Ex.: MINUTA"
                className="h-8 text-xs"
              />
            </div>

            {!modelo.usar_config_global && (
              <>
                <Separator />
                <div className="space-y-1">
                  <Label className="text-[11px]">Cabeçalho deste modelo (HTML)</Label>
                  <Textarea
                    value={modelo.cabecalho_html}
                    onChange={(e) => onModelo({ cabecalho_html: e.target.value })}
                    rows={3}
                    className="text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Rodapé deste modelo (HTML)</Label>
                  <Textarea
                    value={modelo.rodape_html}
                    onChange={(e) => onModelo({ rodape_html: e.target.value })}
                    rows={3}
                    className="text-xs"
                  />
                </div>
              </>
            )}
          </TabsContent>

          <TabsContent value="global" className="space-y-4 pt-3">
            {carregando ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 size={13} className="animate-spin" /> Carregando padrão…
              </div>
            ) : !podeEditarGlobal ? (
              <p className="text-xs text-muted-foreground">
                Somente administradores alteram o padrão do escritório.
              </p>
            ) : (
              <>
                <div className="space-y-1">
                  <Label className="text-[11px]">Cabeçalho (HTML)</Label>
                  <Textarea
                    value={rascunho.cabecalho_html}
                    onChange={(e) =>
                      setRascunho((r) => ({ ...r, cabecalho_html: e.target.value }))
                    }
                    rows={3}
                    className="text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Rodapé (HTML)</Label>
                  <Textarea
                    value={rascunho.rodape_html}
                    onChange={(e) => setRascunho((r) => ({ ...r, rodape_html: e.target.value }))}
                    rows={3}
                    className="text-xs"
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-[11px]">Logo (URL)</Label>
                    <Input
                      value={rascunho.logo_url ?? ""}
                      onChange={(e) => setRascunho((r) => ({ ...r, logo_url: e.target.value }))}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">Timbre de fundo (URL)</Label>
                    <Input
                      value={rascunho.timbre_url ?? ""}
                      onChange={(e) => setRascunho((r) => ({ ...r, timbre_url: e.target.value }))}
                      className="h-8 text-xs"
                    />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label className="text-[11px]">Fonte</Label>
                    <Select
                      value={rascunho.fonte_padrao}
                      onValueChange={(v) => setRascunho((r) => ({ ...r, fonte_padrao: v }))}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {FONTES.map((f) => (
                          <SelectItem key={f} value={f}>
                            {f.split(",")[0]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">Tamanho</Label>
                    <Select
                      value={rascunho.tamanho_fonte}
                      onValueChange={(v) => setRascunho((r) => ({ ...r, tamanho_fonte: v }))}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TAMANHOS.map((t) => (
                          <SelectItem key={t} value={t}>
                            {t}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex items-center justify-between rounded-xl border px-3">
                    <Label className="text-[11px]">Numerar páginas</Label>
                    <Switch
                      checked={rascunho.numerar_paginas}
                      onCheckedChange={(v) =>
                        setRascunho((r) => ({ ...r, numerar_paginas: v }))
                      }
                    />
                  </div>
                </div>

                <CamposMargens
                  valor={rascunho.margens ?? MARGENS_PADRAO}
                  onValor={(m) => setRascunho((r) => ({ ...r, margens: m }))}
                />

                {/* Padrão de parágrafo do escritório: vale como herança, nunca
                    reescreve o conteúdo dos modelos já gravados. */}
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <div className="space-y-1">
                    <Label className="text-[11px]">Alinhamento</Label>
                    <Select
                      value={rascunho.alinhamento_padrao}
                      onValueChange={(v) =>
                        setRascunho((r) => ({
                          ...r,
                          alinhamento_padrao: v as ConfigDocumento["alinhamento_padrao"],
                        }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="justify">Justificado</SelectItem>
                        <SelectItem value="left">Esquerda</SelectItem>
                        <SelectItem value="center">Centro</SelectItem>
                        <SelectItem value="right">Direita</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">Entrelinha</Label>
                    <Select
                      value={String(rascunho.entrelinha_padrao)}
                      onValueChange={(v) =>
                        setRascunho((r) => ({ ...r, entrelinha_padrao: Number(v) }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {["1", "1.15", "1.5", "2"].map((e) => (
                          <SelectItem key={e} value={e}>
                            {e.replace(".", ",")}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">Espaço antes (pt)</Label>
                    <Input
                      type="number"
                      min="0"
                      max="72"
                      step="1"
                      value={rascunho.espaco_antes_pt}
                      onChange={(e) =>
                        setRascunho((r) => ({
                          ...r,
                          espaco_antes_pt: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">Espaço depois (pt)</Label>
                    <Input
                      type="number"
                      min="0"
                      max="72"
                      step="1"
                      value={rascunho.espaco_depois_pt}
                      onChange={(e) =>
                        setRascunho((r) => ({
                          ...r,
                          espaco_depois_pt: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">Recuo 1ª linha (cm)</Label>
                    <Input
                      type="number"
                      min="0"
                      max="5"
                      step="0.25"
                      value={rascunho.recuo_primeira_linha_cm}
                      onChange={(e) =>
                        setRascunho((r) => ({
                          ...r,
                          recuo_primeira_linha_cm: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="h-8 text-xs"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-amber-500/40 bg-amber-500/5 p-3">
                  <div>
                    <Label className="text-xs">Aplicar a todos os modelos</Label>
                    <p className="text-[11px] text-muted-foreground">
                      Todos os modelos passam a seguir este padrão automaticamente.
                    </p>
                  </div>
                  <Switch checked={aplicarATodos} onCheckedChange={setAplicarATodos} />
                </div>

                <DialogFooter>
                  <Button
                    size="sm"
                    disabled={salvar.isPending}
                    onClick={() => salvar.mutate({ ...rascunho, aplicarATodos })}
                  >
                    {salvar.isPending ? (
                      <Loader2 size={14} className="mr-1.5 animate-spin" />
                    ) : (
                      <Save size={14} className="mr-1.5" />
                    )}
                    Salvar padrão
                  </Button>
                </DialogFooter>
              </>
            )}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
