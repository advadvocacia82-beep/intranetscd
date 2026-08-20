import { useEffect, useRef, useState } from "react";
import { Stamp, Upload, Loader2, Eye, FileUp, Download, Users } from "lucide-react";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useIdentidadeVisual } from "@/hooks/useIdentidadeVisual";
import { aplicarPlaceholders } from "@/lib/papelTimbrado";
import RichTextEditor from "@/components/ui/rich-text-editor";
import {
  enviarTimbre,
  copiarTimbre,
  timbrePathDoAgente,
  urlAssinadaTimbre,
  TIMBRE_PADRAO_PATH,
} from "@/lib/timbreDocx";
import { montarTimbrePadraoScD } from "@/lib/timbreScdPadrao";

export default function IdentidadeVisualPage() {
  const qc = useQueryClient();
  const { identidade, isLoading } = useIdentidadeVisual();
  const [form, setForm] = useState<any>({});
  const [uploading, setUploading] = useState(false);
  const [enviandoTimbre, setEnviandoTimbre] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const timbreRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (identidade) setForm(identidade);
  }, [identidade]);

  const timbrePadrao = (form as any).timbre_docx_path as string | null | undefined;

  /** Envia o .docx timbrado padrão do escritório (timbres/_padrao.docx). */
  const enviarTimbrePadrao = async (file: File) => {
    if (!/\.docx$/i.test(file.name)) {
      toast.error("Envie o papel timbrado em .docx");
      return;
    }
    setEnviandoTimbre(true);
    try {
      await enviarTimbre(TIMBRE_PADRAO_PATH, file);
      if (identidade?.id) {
        const { error } = await supabase
          .from("escritorio_identidade_visual")
          .update({ timbre_docx_path: TIMBRE_PADRAO_PATH } as any)
          .eq("id", identidade.id);
        if (error) throw error;
      }
      setForm((f: any) => ({ ...f, timbre_docx_path: TIMBRE_PADRAO_PATH }));
      qc.invalidateQueries({ queryKey: ["escritorio-identidade-visual"] });
      toast.success("Timbre padrão do escritório atualizado");
    } catch (e: any) {
      toast.error(e?.message || "Falha ao enviar o timbre");
    } finally {
      setEnviandoTimbre(false);
    }
  };

  /** Copia o timbre padrão para todos os agentes (arquivo físico por agente). */
  const aplicarATodos = useMutation({
    mutationFn: async () => {
      if (!timbrePadrao) throw new Error("Envie o timbre padrão antes de aplicar");
      const { data: agentes, error } = await supabase.from("intranet_agents").select("id");
      if (error) throw error;
      let ok = 0;
      const falhas: string[] = [];
      for (const a of agentes ?? []) {
        try {
          const destino = timbrePathDoAgente(a.id as string);
          await copiarTimbre(timbrePadrao, destino);
          const { error: upErr } = await supabase
            .from("intranet_agents")
            .update({ peticao_timbre_path: destino } as any)
            .eq("id", a.id);
          if (upErr) throw upErr;
          ok++;
        } catch (e: any) {
          console.error("[IdentidadeVisual] aplicar timbre", a.id, e);
          falhas.push(a.id as string);
        }
      }
      return { ok, falhas: falhas.length };
    },
    onSuccess: (r) =>
      toast.success(`Timbre aplicado a ${r.ok} agente(s)${r.falhas ? ` — ${r.falhas} falha(s)` : ""}`),
    onError: (e: any) => toast.error(e?.message || "Falha ao aplicar o timbre"),
  });

  /**
   * Instala o timbrado oficial embutido no código (idempotente): gera o .docx,
   * grava como padrão e replica para todos os agentes.
   */
  const instalarOficial = useMutation({
    mutationFn: async () => {
      const blob = await montarTimbrePadraoScD();
      await enviarTimbre(TIMBRE_PADRAO_PATH, blob);
      if (identidade?.id) {
        const { error } = await supabase
          .from("escritorio_identidade_visual")
          .update({ timbre_docx_path: TIMBRE_PADRAO_PATH } as any)
          .eq("id", identidade.id);
        if (error) throw error;
      }
      const { data: agentes, error: agErr } = await supabase.from("intranet_agents").select("id");
      if (agErr) throw agErr;
      let ok = 0;
      for (const a of agentes ?? []) {
        try {
          const destino = timbrePathDoAgente(a.id as string);
          await copiarTimbre(TIMBRE_PADRAO_PATH, destino);
          const { error: upErr } = await supabase
            .from("intranet_agents")
            .update({ peticao_timbre_path: destino } as any)
            .eq("id", a.id);
          if (upErr) throw upErr;
          ok++;
        } catch (e) {
          console.error("[IdentidadeVisual] timbre oficial no agente", a.id, e);
        }
      }
      return { ok, total: agentes?.length ?? 0 };
    },
    onSuccess: (r, _v, ctx: any) => {
      setForm((f: any) => ({ ...f, timbre_docx_path: TIMBRE_PADRAO_PATH }));
      qc.invalidateQueries({ queryKey: ["escritorio-identidade-visual"] });
      toast.success(
        `Timbrado oficial instalado — aplicado a ${r.ok} de ${r.total} agente(s)`,
      );
    },
    onError: (e: any) => toast.error(e?.message || "Falha ao instalar o timbrado oficial"),
  });

  // Instalação automática única quando não há timbre padrão configurado
  const autoInstalado = useRef(false);
  useEffect(() => {
    if (isLoading || autoInstalado.current) return;
    if (identidade?.id && !(identidade as any).timbre_docx_path) {
      autoInstalado.current = true;
      instalarOficial.mutate();
    }
  }, [isLoading, identidade]);




  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        nome_escritorio: form.nome_escritorio ?? "",
        logo_url: form.logo_url ?? null,
        cabecalho_html: form.cabecalho_html ?? "",
        rodape_html: form.rodape_html ?? "",
        endereco: form.endereco ?? null,
        telefone: form.telefone ?? null,
        email: form.email ?? null,
        oab_responsavel: form.oab_responsavel ?? null,
        cidade_uf: form.cidade_uf ?? null,
        ativo: true,
      };
      if (identidade?.id) {
        const { error } = await supabase
          .from("escritorio_identidade_visual")
          .update(payload)
          .eq("id", identidade.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("escritorio_identidade_visual").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success("Papel timbrado salvo");
      qc.invalidateQueries({ queryKey: ["escritorio-identidade-visual"] });
    },
    onError: (e: any) => toast.error(e.message || "Falha ao salvar"),
  });

  const handleLogo = async (file: File) => {
    if (file.size > 5 * 1024 * 1024) {
      toast.error("A logomarca deve ter no máximo 5 MB");
      return;
    }
    setUploading(true);
    try {
      const ext = (file.name.split(".").pop() || "png").toLowerCase();
      const path = `logo/logo-${Date.now()}.${ext}`;
      const { error } = await supabase.storage
        .from("identidade-visual")
        .upload(path, file, { contentType: file.type, upsert: true });
      if (error) throw error;
      const { data: signed } = await supabase.storage
        .from("identidade-visual")
        .createSignedUrl(path, 60 * 60 * 24 * 365 * 5);
      setForm((f: any) => ({ ...f, logo_url: signed?.signedUrl ?? null }));
      toast.success("Logomarca enviada. Clique em Salvar para aplicar.");
    } catch (e: any) {
      toast.error(e.message || "Falha ao enviar logomarca");
    } finally {
      setUploading(false);
    }
  };

  return (
    <ModulePage
      title="Identidade Visual / Papel Timbrado"
      description="Cabeçalho, rodapé e logomarca aplicados nos documentos gerados pela IA e nas atas de reunião"
      icon={Stamp}
    >
      {isLoading ? (
        <Skeleton className="h-96 w-full" />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Dados do escritório</CardTitle>
                <CardDescription>Usados no cabeçalho e no bloco de assinatura</CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <Label>Nome do escritório / advogado(a)</Label>
                  <Input
                    value={form.nome_escritorio ?? ""}
                    onChange={(e) => setForm({ ...form, nome_escritorio: e.target.value })}
                  />
                </div>
                <div>
                  <Label>OAB do responsável</Label>
                  <Input
                    value={form.oab_responsavel ?? ""}
                    onChange={(e) => setForm({ ...form, oab_responsavel: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Cidade/UF</Label>
                  <Input
                    value={form.cidade_uf ?? ""}
                    onChange={(e) => setForm({ ...form, cidade_uf: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Telefone</Label>
                  <Input value={form.telefone ?? ""} onChange={(e) => setForm({ ...form, telefone: e.target.value })} />
                </div>
                <div>
                  <Label>E-mail</Label>
                  <Input value={form.email ?? ""} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                </div>
                <div className="md:col-span-2">
                  <Label>Endereço</Label>
                  <Input value={form.endereco ?? ""} onChange={(e) => setForm({ ...form, endereco: e.target.value })} />
                </div>
                <div className="md:col-span-2 space-y-2">
                  <Label>Logomarca</Label>
                  <div className="flex items-center gap-3">
                    {form.logo_url && (
                      <img
                        src={form.logo_url}
                        alt="Logomarca do escritório"
                        className="h-16 w-16 object-contain rounded border bg-muted/30"
                      />
                    )}
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/png,image/jpeg"
                      className="hidden"
                      onChange={(e) => e.target.files?.[0] && handleLogo(e.target.files[0])}
                    />
                    <Button type="button" variant="outline" onClick={() => fileRef.current?.click()} disabled={uploading}>
                      {uploading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Upload className="h-4 w-4 mr-2" />}
                      Enviar logomarca
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Cabeçalho</CardTitle>
                <CardDescription>Aparece no topo de todas as páginas</CardDescription>
              </CardHeader>
              <CardContent>
                <RichTextEditor
                  value={form.cabecalho_html ?? ""}
                  onChange={(html) => setForm({ ...form, cabecalho_html: html })}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Rodapé / bloco de assinatura</CardTitle>
                <CardDescription>
                  Use <code>[DATA POR EXTENSO]</code> para inserir a data automaticamente
                </CardDescription>
              </CardHeader>
              <CardContent>
                <RichTextEditor
                  value={form.rodape_html ?? ""}
                  onChange={(html) => setForm({ ...form, rodape_html: html })}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileUp className="h-4 w-4 text-primary" /> Papel timbrado padrão (.docx)
                </CardTitle>
                <CardDescription>
                  Envie o papel timbrado real do escritório em .docx. Ele é usado como molde: o texto da peça é injetado
                  dentro do arquivo, preservando faixa, logomarca, rodapé e margens originais.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <input
                  ref={timbreRef}
                  type="file"
                  accept=".docx"
                  className="hidden"
                  onChange={(e) => e.target.files?.[0] && enviarTimbrePadrao(e.target.files[0])}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    disabled={instalarOficial.isPending}
                    onClick={() => instalarOficial.mutate()}
                  >
                    {instalarOficial.isPending ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <Stamp className="h-4 w-4 mr-2" />
                    )}
                    Instalar timbrado oficial ScD
                  </Button>

                  <Button type="button" variant="outline" disabled={enviandoTimbre} onClick={() => timbreRef.current?.click()}>
                    {enviandoTimbre ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <FileUp className="h-4 w-4 mr-2" />
                    )}
                    {timbrePadrao ? "Substituir timbre padrão" : "Enviar timbre padrão"}
                  </Button>
                  {timbrePadrao && (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={async () => {
                        try {
                          window.open(await urlAssinadaTimbre(timbrePadrao), "_blank");
                        } catch (e: any) {
                          toast.error(e?.message || "Falha ao gerar o link");
                        }
                      }}
                    >
                      <Download className="h-4 w-4 mr-2" /> Baixar para conferência
                    </Button>
                  )}
                </div>
                {timbrePadrao ? (
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button type="button" variant="secondary" disabled={aplicarATodos.isPending}>
                        {aplicarATodos.isPending ? (
                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        ) : (
                          <Users className="h-4 w-4 mr-2" />
                        )}
                        Aplicar este timbre a todos os agentes
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Aplicar o timbre padrão a todos os agentes?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Cada agente receberá uma cópia própria deste arquivo. Timbres específicos já configurados serão
                          substituídos.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction onClick={() => aplicarATodos.mutate()}>Aplicar a todos</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Sem timbre padrão: os agentes sem timbre próprio exportam sem cabeçalho/rodapé.
                  </p>
                )}
              </CardContent>
            </Card>


            <Button onClick={() => save.mutate()} disabled={save.isPending} size="lg">
              {save.isPending ? "Salvando..." : "Salvar papel timbrado"}
            </Button>
          </div>

          <Card className="h-fit sticky top-4">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Eye className="h-4 w-4" /> Pré-visualização da página
              </CardTitle>
              <CardDescription>Como o documento vai sair em Word e PDF</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="bg-white text-black rounded-lg border shadow-sm mx-auto p-8 text-[13px] leading-relaxed max-w-[520px]">
                <div className="text-center space-y-1 border-b pb-3">
                  {form.logo_url && (
                    <img src={form.logo_url} alt="" className="h-14 mx-auto object-contain" />
                  )}
                  <div dangerouslySetInnerHTML={{ __html: aplicarPlaceholders(form.cabecalho_html ?? "", form) }} />
                  <p className="text-[10px] text-gray-500">
                    {[form.endereco, form.telefone, form.email].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <div className="py-6 text-justify text-gray-700">
                  <p className="font-semibold mb-2">EXCELENTÍSSIMO(A) SENHOR(A) DOUTOR(A) JUIZ(A)…</p>
                  <p>
                    Este é um exemplo de corpo de petição para você conferir como o cabeçalho e o rodapé
                    ficam posicionados na página gerada pela intranet.
                  </p>
                </div>
                <div
                  className="text-center pt-4 border-t"
                  dangerouslySetInnerHTML={{ __html: aplicarPlaceholders(form.rodape_html ?? "", form) }}
                />
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </ModulePage>
  );
}
