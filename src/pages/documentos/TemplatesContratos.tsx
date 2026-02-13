import { useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FileText, Download, Trash2, Eye, ArrowRight } from "lucide-react";
import { useTemplatesContratos } from "@/hooks/useDocumentosJuridicos";
import { format } from "date-fns";

interface Campo {
  nome: string;
  label: string;
  tipo: string;
  obrigatorio: boolean;
}

export default function TemplatesContratos() {
  const { templates, isLoading, contratosGerados, isLoadingGerados, createContratoGerado, deleteContratoGerado } = useTemplatesContratos();
  const [selectedTemplate, setSelectedTemplate] = useState<any>(null);
  const [formData, setFormData] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<string | null>(null);

  const handleSelectTemplate = (template: any) => {
    const campos: Campo[] = typeof template.campos === "string" ? JSON.parse(template.campos) : template.campos;
    const initial: Record<string, string> = {};
    campos.forEach((c) => (initial[c.nome] = ""));
    setFormData(initial);
    setSelectedTemplate(template);
    setPreview(null);
  };

  const getCampos = (): Campo[] => {
    if (!selectedTemplate) return [];
    return typeof selectedTemplate.campos === "string" ? JSON.parse(selectedTemplate.campos) : selectedTemplate.campos;
  };

  const gerarConteudo = () => {
    let conteudo = selectedTemplate.conteudo_template;
    Object.entries(formData).forEach(([key, value]) => {
      conteudo = conteudo.replace(new RegExp(`\\{\\{${key}\\}\\}`, "g"), value || "_______________");
    });
    conteudo = conteudo.replace(/\{\{data\}\}/g, format(new Date(), "dd/MM/yyyy"));
    return conteudo;
  };

  const handlePreview = () => setPreview(gerarConteudo());

  const handleGerar = () => {
    const conteudo = gerarConteudo();
    createContratoGerado.mutate(
      {
        template_id: selectedTemplate.id,
        template_nome: selectedTemplate.nome,
        dados: formData,
        conteudo_final: conteudo,
      },
      {
        onSuccess: () => {
          setSelectedTemplate(null);
          setFormData({});
          setPreview(null);
        },
      }
    );
  };

  const downloadDoc = (c: any) => {
    const content = c.conteudo_final || "Documento sem conteúdo";
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${c.template_nome.replace(/\s+/g, "_")}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <ModulePage title="Templates de Contratos" description="Biblioteca de modelos de contratos para preenchimento e geração" icon={FileText}>
      <Tabs defaultValue="templates">
        <TabsList>
          <TabsTrigger value="templates">Templates Disponíveis</TabsTrigger>
          <TabsTrigger value="gerados">Contratos Gerados</TabsTrigger>
        </TabsList>

        <TabsContent value="templates" className="space-y-4 mt-4">
          {isLoading ? (
            <p className="text-muted-foreground text-center py-8">Carregando...</p>
          ) : templates.length === 0 ? (
            <p className="text-muted-foreground text-center py-8">Nenhum template disponível</p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {templates.map((t: any) => {
                const campos: Campo[] = typeof t.campos === "string" ? JSON.parse(t.campos) : t.campos;
                return (
                  <Card key={t.id} className="hover:border-primary/50 transition-colors">
                    <CardHeader>
                      <CardTitle className="text-base flex items-center gap-2"><FileText className="h-4 w-4 text-primary" /> {t.nome}</CardTitle>
                      {t.descricao && <CardDescription>{t.descricao}</CardDescription>}
                    </CardHeader>
                    <CardContent>
                      <p className="text-xs text-muted-foreground mb-3">{campos.length} campo(s) a preencher</p>
                      <Button size="sm" onClick={() => handleSelectTemplate(t)}><ArrowRight className="mr-2 h-4 w-4" /> Usar Template</Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="gerados" className="mt-4">
          <Card>
            <CardHeader><CardTitle>Contratos Gerados</CardTitle></CardHeader>
            <CardContent>
              {isLoadingGerados ? (
                <p className="text-muted-foreground text-center py-8">Carregando...</p>
              ) : contratosGerados.length === 0 ? (
                <p className="text-muted-foreground text-center py-8">Nenhum contrato gerado</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Template</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Data</TableHead>
                      <TableHead>Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {contratosGerados.map((c: any) => (
                      <TableRow key={c.id}>
                        <TableCell className="font-medium">{c.template_nome}</TableCell>
                        <TableCell><Badge>Gerado</Badge></TableCell>
                        <TableCell>{format(new Date(c.created_at), "dd/MM/yyyy")}</TableCell>
                        <TableCell>
                          <div className="flex gap-1">
                            <Button variant="ghost" size="icon" onClick={() => downloadDoc(c)}><Download className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon" onClick={() => deleteContratoGerado.mutate(c.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Dialog para preenchimento */}
      <Dialog open={!!selectedTemplate} onOpenChange={(v) => { if (!v) { setSelectedTemplate(null); setPreview(null); } }}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{selectedTemplate?.nome}</DialogTitle>
          </DialogHeader>
          {preview ? (
            <div className="space-y-4">
              <pre className="whitespace-pre-wrap text-sm bg-muted p-4 rounded-lg font-mono">{preview}</pre>
              <div className="flex gap-2 justify-end">
                <Button variant="outline" onClick={() => setPreview(null)}>Voltar</Button>
                <Button onClick={handleGerar} disabled={createContratoGerado.isPending}>Gerar Contrato</Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {getCampos().map((campo) => (
                <div key={campo.nome}>
                  <Label>{campo.label} {campo.obrigatorio && "*"}</Label>
                  {campo.tipo === "textarea" ? (
                    <Textarea value={formData[campo.nome] || ""} onChange={(e) => setFormData((f) => ({ ...f, [campo.nome]: e.target.value }))} />
                  ) : (
                    <Input type={campo.tipo === "number" ? "number" : "text"} value={formData[campo.nome] || ""} onChange={(e) => setFormData((f) => ({ ...f, [campo.nome]: e.target.value }))} />
                  )}
                </div>
              ))}
              <div className="flex gap-2 justify-end">
                <Button variant="outline" onClick={handlePreview}><Eye className="mr-2 h-4 w-4" /> Pré-visualizar</Button>
                <Button onClick={handleGerar} disabled={createContratoGerado.isPending}>Gerar Contrato</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </ModulePage>
  );
}
