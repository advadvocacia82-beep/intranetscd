import { useState } from "react";
import { FolderOpen, FolderPlus, Upload, FilePlus, Search, ChevronRight, Folder, FileText, Download, Trash2, Clock, X, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { usePastas, useArquivos, useVersoes, type DocArquivo, type DocPasta } from "@/hooks/useBiblioteca";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

const TIPOS = ["Contrato", "Parecer", "Petição", "Modelo", "Template", "Outro"];
const STATUS_COLORS: Record<string, string> = {
  Contrato: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
  Parecer: "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400",
  Petição: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400",
  Modelo: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
  Template: "bg-cyan-100 text-cyan-800 dark:bg-cyan-900/30 dark:text-cyan-400",
  Outro: "bg-muted text-muted-foreground",
};

function PastaTree({
  pastas,
  parentId,
  selectedId,
  onSelect,
  depth = 0,
}: {
  pastas: DocPasta[];
  parentId: string | null;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  depth?: number;
}) {
  const children = pastas.filter((p) => p.parent_id === parentId);
  return (
    <>
      {children.map((pasta) => (
        <div key={pasta.id}>
          <button
            onClick={() => onSelect(pasta.id)}
            className={`flex items-center gap-2 w-full px-2 py-1.5 rounded text-sm text-left transition-colors ${
              selectedId === pasta.id
                ? "bg-primary/10 text-primary font-medium"
                : "hover:bg-muted text-foreground/70"
            }`}
            style={{ paddingLeft: `${8 + depth * 16}px` }}
          >
            <Folder size={14} />
            <span className="truncate">{pasta.nome}</span>
          </button>
          <PastaTree
            pastas={pastas}
            parentId={pasta.id}
            selectedId={selectedId}
            onSelect={onSelect}
            depth={depth + 1}
          />
        </div>
      ))}
    </>
  );
}

function HistoricoModal({ arquivo, onClose }: { arquivo: DocArquivo; onClose: () => void }) {
  const { versoes, isLoading } = useVersoes(arquivo.id);
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Histórico de Versões — {arquivo.nome}</DialogTitle>
        </DialogHeader>
        {isLoading ? (
          <p className="text-sm text-muted-foreground py-4 text-center">Carregando...</p>
        ) : versoes.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">Nenhuma versão anterior registrada.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Versão</TableHead>
                <TableHead>Data</TableHead>
                <TableHead>Observações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {versoes.map((v) => (
                <TableRow key={v.id}>
                  <TableCell>v{v.versao}</TableCell>
                  <TableCell>{format(new Date(v.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}</TableCell>
                  <TableCell className="text-muted-foreground">{v.observacoes || "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Fechar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function Biblioteca() {
  const { pastas, isLoading: loadingPastas, createPasta, deletePasta } = usePastas();
  const [selectedPastaId, setSelectedPastaId] = useState<string | null>(null);
  const { arquivos, isLoading: loadingArquivos, uploadArquivo, createTemplate, deleteArquivo } = useArquivos(selectedPastaId);

  const [search, setSearch] = useState("");
  const [tipoFilter, setTipoFilter] = useState("todos");

  // Modals
  const [showNovaPasta, setShowNovaPasta] = useState(false);
  const [showUpload, setShowUpload] = useState(false);
  const [showTemplate, setShowTemplate] = useState(false);
  const [historicoArquivo, setHistoricoArquivo] = useState<DocArquivo | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DocArquivo | null>(null);

  // Forms
  const [nomePasta, setNomePasta] = useState("");
  const [uploadNome, setUploadNome] = useState("");
  const [uploadTipo, setUploadTipo] = useState("Outro");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [templateNome, setTemplateNome] = useState("");
  const [templateConteudo, setTemplateConteudo] = useState("");

  const filteredArquivos = arquivos.filter((a) => {
    const matchSearch = a.nome.toLowerCase().includes(search.toLowerCase());
    const matchTipo = tipoFilter === "todos" || a.tipo === tipoFilter;
    return matchSearch && matchTipo;
  });

  const handleCriarPasta = async () => {
    if (!nomePasta.trim()) return;
    await createPasta.mutateAsync({ nome: nomePasta, parent_id: selectedPastaId });
    setNomePasta("");
    setShowNovaPasta(false);
  };

  const handleUpload = async () => {
    if (!uploadNome.trim() || !uploadFile) return;
    await uploadArquivo.mutateAsync({ nome: uploadNome, tipo: uploadTipo, pasta_id: selectedPastaId, file: uploadFile });
    setUploadNome(""); setUploadTipo("Outro"); setUploadFile(null);
    setShowUpload(false);
  };

  const handleCriarTemplate = async () => {
    if (!templateNome.trim()) return;
    await createTemplate.mutateAsync({ nome: templateNome, pasta_id: selectedPastaId, conteudo: templateConteudo });
    setTemplateNome(""); setTemplateConteudo("");
    setShowTemplate(false);
  };

  return (
    <div className="flex h-full min-h-screen bg-background">
      {/* Sidebar de pastas */}
      <div className="w-64 shrink-0 border-r border-border bg-card flex flex-col">
        <div className="p-4 border-b border-border flex items-center justify-between">
          <span className="text-sm font-semibold text-foreground flex items-center gap-2">
            <FolderOpen size={16} className="text-primary" /> Pastas
          </span>
          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setShowNovaPasta(true)}>
            <FolderPlus size={14} />
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
          <button
            onClick={() => setSelectedPastaId(null)}
            className={`flex items-center gap-2 w-full px-2 py-1.5 rounded text-sm text-left transition-colors ${
              selectedPastaId === null ? "bg-primary/10 text-primary font-medium" : "hover:bg-muted text-foreground/70"
            }`}
          >
            <Folder size={14} />
            <span>Raiz</span>
          </button>
          {loadingPastas ? (
            <p className="text-xs text-muted-foreground px-2 py-1">Carregando...</p>
          ) : (
            <PastaTree pastas={pastas} parentId={null} selectedId={selectedPastaId} onSelect={setSelectedPastaId} />
          )}
        </div>
      </div>

      {/* Conteúdo principal */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="p-6 border-b border-border bg-card">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="text-xl font-bold text-foreground flex items-center gap-2">
                <FileText size={20} className="text-primary" />
                Biblioteca de Documentos
              </h1>
              <p className="text-sm text-muted-foreground mt-0.5">
                {selectedPastaId
                  ? `Pasta: ${pastas.find((p) => p.id === selectedPastaId)?.nome}`
                  : "Todos os documentos na raiz"}
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setShowTemplate(true)}>
                <FilePlus size={14} className="mr-1" /> Novo Template
              </Button>
              <Button size="sm" onClick={() => setShowUpload(true)}>
                <Upload size={14} className="mr-1" /> Upload
              </Button>
            </div>
          </div>
          <div className="flex gap-3">
            <div className="relative flex-1">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Buscar por nome..."
                className="pl-8 h-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Select value={tipoFilter} onValueChange={setTipoFilter}>
              <SelectTrigger className="w-40 h-9">
                <SelectValue placeholder="Tipo" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os tipos</SelectItem>
                {TIPOS.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Tabela */}
        <div className="flex-1 overflow-auto p-6">
          {loadingArquivos ? (
            <div className="flex items-center justify-center h-40 text-muted-foreground">Carregando...</div>
          ) : filteredArquivos.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-40 gap-2 text-muted-foreground">
              <FileText size={40} className="opacity-20" />
              <p className="text-sm">Nenhum documento nesta pasta.</p>
              <Button size="sm" variant="outline" onClick={() => setShowUpload(true)}>
                <Upload size={14} className="mr-1" /> Enviar primeiro documento
              </Button>
            </div>
          ) : (
            <div className="rounded-lg border border-border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead>Nome</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Versão</TableHead>
                    <TableHead>Última Modificação</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredArquivos.map((arq) => (
                    <TableRow key={arq.id} className="hover:bg-muted/30">
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <FileText size={16} className="text-primary shrink-0" />
                          <span className="font-medium text-foreground">{arq.nome}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS[arq.tipo] || STATUS_COLORS["Outro"]}`}>
                          {arq.tipo}
                        </span>
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm">v{arq.versao}</TableCell>
                      <TableCell className="text-muted-foreground text-sm">
                        {format(new Date(arq.updated_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          {arq.file_url && (
                            <a href={arq.file_url} target="_blank" rel="noopener noreferrer">
                              <Button size="icon" variant="ghost" className="h-7 w-7" title="Baixar">
                                <Download size={13} />
                              </Button>
                            </a>
                          )}
                          <Button size="icon" variant="ghost" className="h-7 w-7" title="Histórico de versões" onClick={() => setHistoricoArquivo(arq)}>
                            <Clock size={13} />
                          </Button>
                          <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive hover:text-destructive" title="Excluir" onClick={() => setDeleteTarget(arq)}>
                            <Trash2 size={13} />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </div>

      {/* Modal: Nova Pasta */}
      <Dialog open={showNovaPasta} onOpenChange={setShowNovaPasta}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Nova Pasta</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Nome da pasta</Label>
              <Input value={nomePasta} onChange={(e) => setNomePasta(e.target.value)} placeholder="Ex: Contratos 2025" className="mt-1" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowNovaPasta(false)}>Cancelar</Button>
            <Button onClick={handleCriarPasta} disabled={createPasta.isPending || !nomePasta.trim()}>Criar Pasta</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal: Upload */}
      <Dialog open={showUpload} onOpenChange={setShowUpload}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Upload de Documento</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Nome do documento *</Label>
              <Input value={uploadNome} onChange={(e) => setUploadNome(e.target.value)} placeholder="Nome do documento" className="mt-1" />
            </div>
            <div>
              <Label>Tipo</Label>
              <Select value={uploadTipo} onValueChange={setUploadTipo}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>{TIPOS.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label>Arquivo *</Label>
              <div
                className="mt-1 border-2 border-dashed border-border rounded-lg p-6 text-center cursor-pointer hover:border-primary/50 transition-colors"
                onClick={() => document.getElementById("file-upload")?.click()}
              >
                {uploadFile ? (
                  <div className="flex items-center justify-center gap-2 text-sm">
                    <FileText size={16} className="text-primary" />
                    <span>{uploadFile.name}</span>
                    <button onClick={(e) => { e.stopPropagation(); setUploadFile(null); }} className="text-destructive">
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <div className="text-muted-foreground text-sm">
                    <Upload size={20} className="mx-auto mb-1 opacity-40" />
                    <p>Clique ou arraste o arquivo</p>
                  </div>
                )}
              </div>
              <input id="file-upload" type="file" className="hidden" onChange={(e) => setUploadFile(e.target.files?.[0] || null)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowUpload(false)}>Cancelar</Button>
            <Button onClick={handleUpload} disabled={uploadArquivo.isPending || !uploadNome.trim() || !uploadFile}>
              {uploadArquivo.isPending ? "Enviando..." : "Upload"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal: Criar Template */}
      <Dialog open={showTemplate} onOpenChange={setShowTemplate}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>Criar Novo Template</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Nome do template *</Label>
              <Input value={templateNome} onChange={(e) => setTemplateNome(e.target.value)} placeholder="Ex: Contrato de Honorários Padrão" className="mt-1" />
            </div>
            <div>
              <Label>Conteúdo do template</Label>
              <Textarea
                value={templateConteudo}
                onChange={(e) => setTemplateConteudo(e.target.value)}
                placeholder="Escreva o conteúdo do template aqui..."
                className="mt-1 min-h-[200px] font-mono text-sm"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowTemplate(false)}>Cancelar</Button>
            <Button onClick={handleCriarTemplate} disabled={createTemplate.isPending || !templateNome.trim()}>
              {createTemplate.isPending ? "Salvando..." : "Salvar Template"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Histórico de versões */}
      {historicoArquivo && <HistoricoModal arquivo={historicoArquivo} onClose={() => setHistoricoArquivo(null)} />}

      {/* Confirmação exclusão */}
      <AlertDialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir documento?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita. O documento "<strong>{deleteTarget?.nome}</strong>" será removido permanentemente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => { deleteTarget && deleteArquivo.mutate(deleteTarget.id); setDeleteTarget(null); }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
