import { useState, useMemo, useEffect, useRef, type ComponentType } from "react";
import {
  FolderOpen, Folder, FileText, Image as ImageIcon, FileSpreadsheet, File as FileIcon,
  Upload, FolderPlus, UserPlus, Search, Trash2, Download, ExternalLink, Pencil,
  Move, RotateCcw, X, ChevronRight, Home, Clock, Loader2, Plug, Unplug,
  LayoutGrid, List as ListIcon, Sparkles, FolderInput, History, RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import {
  useDriveStatus, startDriveAuth, useDriveDisconnect,
  useDriveList, useDriveRecent, useDriveTrash, useDriveSearch, useDriveFolderTree,
  useCreateFolder, useRenameFile, useMoveFile,
  useTrashFile, useRestoreFile, useDeleteForever, useEmptyTrash, useUploadFile,
  useOfficialFolder, useRefreshOfficialFolder, useClassifyFile, useFileCategoryBadges,
  downloadDriveFile, downloadDriveFolder, zipDriveFolder, FOLDER_MIME, MIME_FILTERS, type DriveFile, type MimeFilterKey,
  type Classification,
} from "@/hooks/useGoogleDrive";
import {
  ClassificationReviewDialog, MoveToCategoryDialog, OrganizeFolderDialog,
  ClassificationHistoryDialog, ConfidenceBadge,
} from "@/components/arquivos/DriveAiDialogs";
import { DOCUMENT_CATEGORIES, categoryLabel } from "@/lib/drive-categories";
import LocalizarClienteDialog from "@/components/arquivos/LocalizarClienteDialog";
import {
  CriarSubpastaDialog, SubpastasIADialog, AvisoEstruturaPasta,
} from "@/components/arquivos/SubpastasDialogs";

type View = "files" | "recent" | "trash";
type ViewMode = "grid" | "list";

const PASTA_MODELOS_INICIAIS = { id: "1uFMTHqONzcTrEwlQN8ReA-hVj4ga00wU", name: "MODELOS INICIAIS" };


function fileIcon(mime: string) {
  if (mime === FOLDER_MIME) return Folder;
  if (mime === "application/pdf") return FileText;
  if (mime.startsWith("image/")) return ImageIcon;
  if (mime.includes("spreadsheet") || mime.includes("excel")) return FileSpreadsheet;
  if (mime.includes("word") || mime.includes("document")) return FileText;
  return FileIcon;
}

function formatSize(bytes?: string) {
  if (!bytes) return "—";
  const n = Number(bytes);
  if (!n) return "—";
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}

function NavRow({
  icon: Icon, label, active, onClick,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string; active: boolean; onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors",
        active
          ? "bg-muted font-medium text-foreground"
          : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
      )}
    >
      <Icon className="h-4 w-4 shrink-0" />
      <span className="truncate">{label}</span>
    </button>
  );
}

export default function ArquivosEscritorio() {
  const status = useDriveStatus();
  const connected = !!status.data?.connected;
  const disconnect = useDriveDisconnect();

  const [view, setView] = useState<View>("files");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [stack, setStack] = useState<{ id: string; name: string }[]>([{ id: "__oficial__", name: "Documentos dos Clientes" }]);
  const currentFolder = stack[stack.length - 1];
  const [mimeKey, setMimeKey] = useState<MimeFilterKey>("todos");
  const [search, setSearch] = useState("");
  const [searchActive, setSearchActive] = useState("");

  // Pasta oficial + IA
  const official = useOfficialFolder(connected);
  const refreshOfficial = useRefreshOfficialFolder();

  const list = useDriveList(currentFolder.id, mimeKey, "", connected && currentFolder.id !== "__oficial__");
  const recent = useDriveRecent(connected);
  const trash = useDriveTrash(connected);
  const searched = useDriveSearch(searchActive, mimeKey, connected,
    stack[0]?.id === PASTA_MODELOS_INICIAIS.id ? PASTA_MODELOS_INICIAIS.id : official.data?.folderId);
  const trashMut = useTrashFile();
  const deleteMut = useDeleteForever();
  const emptyMut = useEmptyTrash();

  // Abre diretamente na pasta oficial (Documentos dos Clientes) — sem expor o Drive inteiro.
  const bootedRef = useRef(false);
  useEffect(() => {
    const id = official.data?.folderId;
    if (!id || bootedRef.current) return;
    bootedRef.current = true;
    setStack((s) =>
      s[0]?.id === "__oficial__"
        ? [{ id, name: official.data?.folderName || "Documentos dos Clientes" }, ...s.slice(1)]
        : s,
    );
  }, [official.data?.folderId, official.data?.folderName]);
  const classify = useClassifyFile();
  const [categoryFilter, setCategoryFilter] = useState<string>("__all__");
  const [reviewState, setReviewState] = useState<{ file: DriveFile; result: Classification } | null>(null);
  const [moveCategoryTarget, setMoveCategoryTarget] = useState<DriveFile | null>(null);
  const [organizeOpen, setOrganizeOpen] = useState(false);
  const [zipping, setZipping] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  // Diálogos
  const [openNewFolder, setOpenNewFolder] = useState(false);
  const [openNewClient, setOpenNewClient] = useState(false);
  const [openSubpasta, setOpenSubpasta] = useState(false);
  const [openSubpastasIA, setOpenSubpastasIA] = useState(false);
  // Pasta de cliente = qualquer pasta aberta dentro da pasta oficial do escritório.
  const ehPastaDeCliente = stack.length >= 2 && stack[0]?.id !== PASTA_MODELOS_INICIAIS.id &&
    currentFolder.id !== "root" && currentFolder.id !== "__oficial__";
  const [openUpload, setOpenUpload] = useState(false);
  const [renameTarget, setRenameTarget] = useState<DriveFile | null>(null);
  const [moveTarget, setMoveTarget] = useState<DriveFile | null>(null);
  const [trashTarget, setTrashTarget] = useState<DriveFile | null>(null);
  const [deleteForeverTarget, setDeleteForeverTarget] = useState<DriveFile | null>(null);
  const [emptyTrashOpen, setEmptyTrashOpen] = useState(false);

  async function handleClassify(f: DriveFile) {
    try {
      const res = await classify.mutateAsync({
        fileId: f.id,
        clientFolderId: currentFolder.id,
        clientFolderName: currentFolder.name,
      });
      if (res.moved) toast.success(`"${f.name}" organizado em ${res.destinationFolderName}`);
      else if (res.needsReview) setReviewState({ file: f, result: res });
      else if (res.pending) toast.info("A IA não conseguiu identificar este documento — ele permanece onde está.");
      else if (res.busy) toast.info("Classificação em andamento para este arquivo.");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }


  // ─── Tela de conectar ─────────────────────────────────
  if (status.isLoading) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!status.data?.connected) {
    const isAdmin = !!status.data?.is_admin;
    return (
      <div className="p-6 max-w-3xl mx-auto">
        <Card className="rounded-2xl shadow-sm">
          <CardContent className="p-10 text-center space-y-4">
            <div className="mx-auto w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center">
              <FolderOpen className="h-8 w-8 text-primary" />
            </div>
            <h1 className="text-2xl font-semibold">Documentos dos Clientes</h1>
            {isAdmin ? (
              <>
                <p className="text-muted-foreground max-w-md mx-auto">
                  Conecte a conta Google do escritório. Essa conexão é <strong>global</strong>: todos os usuários
                  passam a acessar os mesmos arquivos sem precisar logar no Google.
                </p>
                <Button size="lg" onClick={() => startDriveAuth()} className="mt-2">
                  <Plug className="mr-2 h-4 w-4" /> Conectar Google Drive (global)
                </Button>
                <p className="text-xs text-muted-foreground pt-4">
                  Use a conta oficial do escritório (ex: contato@escritorioscd.com). Os tokens ficam armazenados
                  com segurança no servidor — o navegador nunca recebe o segredo da aplicação.
                </p>
              </>
            ) : (
              <>
                <p className="text-muted-foreground max-w-md mx-auto">
                  O Google Drive do escritório ainda não foi conectado. Peça a um administrador para
                  conectar a conta global em <em>Documentos dos Clientes</em>.
                </p>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  const files: DriveFile[] = searchActive
    ? (searched.data?.files ?? [])
    : view === "files"
      ? (list.data?.files ?? [])
      : view === "recent"
        ? (recent.data?.files ?? [])
        : (trash.data?.files ?? []);

  const isLoading = searchActive ? searched.isLoading
    : view === "files" ? list.isLoading
    : view === "recent" ? recent.isLoading
    : trash.isLoading;

  async function baixarPasta(folder: { id: string; name: string }, asZip = false) {
    if (folder.id === "root") {
      toast.error("Abra uma pasta (ex.: a do cliente) para baixar tudo");
      return;
    }
    setZipping("Preparando...");
    const t = toast.loading(`Baixando "${folder.name}"...`);
    try {
      const fn = asZip ? zipDriveFolder : downloadDriveFolder;
      const { arquivos, ignorados } = await fn(folder, ({ done, total }) => {
        setZipping(total ? `${done}/${total}` : "Lendo...");
      });
      toast.success(
        `${arquivos} arquivo(s) baixados${asZip ? " em .zip" : ""}` +
          (ignorados.length ? ` · ${ignorados.length} ignorado(s)` : ""),
        { id: t },
      );
    } catch (e: any) {
      toast.error(e?.message || "Falha ao baixar a pasta", { id: t });
    } finally {
      setZipping(null);
    }
  }

  function openFile(f: DriveFile) {
    if (f.mimeType === FOLDER_MIME) {
      // Se a pasta já está no caminho, volta até ela — nunca repete no breadcrumb.
      setStack((s) => {
        const idx = s.findIndex((p) => p.id === f.id);
        return idx >= 0 ? s.slice(0, idx + 1) : [...s, { id: f.id, name: f.name }];
      });
      setSearchActive("");
      setSearch("");
      setView("files");
    } else if (f.webViewLink) {
      window.open(f.webViewLink, "_blank");
    }
  }

  function navigateBreadcrumb(idx: number) {
    setStack((s) => s.slice(0, idx + 1));
    setSearchActive("");
    setSearch("");
  }

  return (
    <div className="flex h-[calc(100vh-4rem)]">
      {/* Sidebar interna — minimalista */}
      <aside className="w-60 border-r bg-card/40 p-4 flex flex-col gap-3 shrink-0">
        {/* 📁 Pasta do Escritório — destaque verde */}
        <button
          type="button"
          disabled={official.isLoading}
          onClick={() => {
            const id = official.data?.folderId;
            if (!id) { refreshOfficial.mutate(); return; }
            setView("files");
            setSearchActive("");
            setSearch("");
            setStack([{ id, name: official.data?.folderName || "ESCRITÓRIO SCD" }]);
          }}
          className={cn(
            "group relative w-full rounded-2xl p-3.5 text-left transition-all",
            "border border-emerald-500/30 bg-gradient-to-br from-emerald-500/10 to-emerald-600/5",
            "hover:border-emerald-500/50 hover:from-emerald-500/15 hover:to-emerald-600/10",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40",
            view === "files" && currentFolder.id === official.data?.folderId &&
              "ring-2 ring-emerald-500/40 border-emerald-500/50",
          )}
        >
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <FolderOpen className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-semibold leading-tight text-emerald-700 dark:text-emerald-300">
                Pasta do Escritório
              </div>
              <div className="truncate text-[11px] text-muted-foreground">
                {official.isLoading ? "verificando…" : official.data?.configured
                  ? official.data.folderName
                  : "clique para localizar"}
              </div>
            </div>
          </div>
        </button>

        <Button
          variant="ghost"
          type="button"
          onClick={() => {
            setView("files");
            setSearchActive("");
            setSearch("");
            setStack([PASTA_MODELOS_INICIAIS]);
          }}
          className={cn(
            "h-auto w-full justify-start whitespace-normal rounded-2xl border border-primary/25 bg-primary/5 p-3.5 text-left transition-all hover:bg-primary/10",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            view === "files" && stack[0]?.id === PASTA_MODELOS_INICIAIS.id && "ring-2 ring-primary/30",
          )}
        >
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <FolderOpen className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-semibold leading-tight text-primary">Modelos Iniciais</div>
              <div className="truncate text-[11px] text-muted-foreground">MODELOS INICIAIS</div>
            </div>
          </div>
        </Button>

        {/* Navegação minimalista */}
        <nav className="mt-1 flex flex-col gap-0.5">
          <NavRow icon={Folder} label="Arquivos" active={view === "files" && !searchActive}
            onClick={() => { setView("files"); setSearchActive(""); setSearch(""); }} />
          <NavRow icon={Clock} label="Recentes" active={view === "recent"}
            onClick={() => { setView("recent"); setSearchActive(""); }} />
          <NavRow icon={Trash2} label="Lixeira" active={view === "trash"}
            onClick={() => { setView("trash"); setSearchActive(""); }} />
          <NavRow icon={History} label="Histórico IA" active={false}
            onClick={() => setHistoryOpen(true)} />
        </nav>

        <div className="mt-auto pt-3">
          {view === "trash" && files.length > 0 && (
            <Button variant="outline" size="sm" className="w-full" onClick={() => setEmptyTrashOpen(true)}>
              Esvaziar Lixeira
            </Button>
          )}
        </div>
      </aside>


      {/* Área central */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <div className="border-b bg-card px-4 py-3 space-y-3">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar arquivos por nome..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") setSearchActive(search.trim());
                  if (e.key === "Escape") { setSearch(""); setSearchActive(""); }
                }}
                className="pl-9 pr-9"
              />
              {searchActive && (
                <button
                  onClick={() => { setSearch(""); setSearchActive(""); }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <Select value={mimeKey} onValueChange={(v) => setMimeKey(v as MimeFilterKey)}>
              <SelectTrigger className="w-[160px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os tipos</SelectItem>
                <SelectItem value="pdf">PDF</SelectItem>
                <SelectItem value="word">Word</SelectItem>
                <SelectItem value="imagem">Imagens</SelectItem>
                <SelectItem value="planilha">Planilhas</SelectItem>
              </SelectContent>
            </Select>

            <Tabs value={viewMode} onValueChange={(v) => setViewMode(v as ViewMode)}>
              <TabsList>
                <TabsTrigger value="grid"><LayoutGrid className="h-4 w-4" /></TabsTrigger>
                <TabsTrigger value="list"><ListIcon className="h-4 w-4" /></TabsTrigger>
              </TabsList>
            </Tabs>

            {view === "files" && !searchActive && (
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="w-[170px]">
                  <SelectValue placeholder="Categoria IA" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">Todas as categorias</SelectItem>
                  {DOCUMENT_CATEGORIES.map((c) => (
                    <SelectItem key={c.key} value={c.key}>{c.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            {view === "files" && !searchActive && (
              <>
                <Button variant="outline" onClick={() => setOpenNewFolder(true)}>
                  <FolderPlus className="mr-2 h-4 w-4" /> Nova pasta
                </Button>
                <Button variant="outline" onClick={() => setOpenNewClient(true)}>
                  <UserPlus className="mr-2 h-4 w-4" /> Pasta de cliente
                </Button>
                {ehPastaDeCliente && (
                  <>
                    <Button variant="outline" onClick={() => setOpenSubpasta(true)}>
                      <FolderPlus className="mr-2 h-4 w-4" /> Criar subpasta
                    </Button>
                    <Button
                      variant="outline"
                      className="border-primary/40 text-primary hover:bg-primary/10"
                      onClick={() => setOpenSubpastasIA(true)}
                    >
                      <Sparkles className="mr-2 h-4 w-4" /> Gerar subpastas com IA
                    </Button>
                  </>
                )}
                <Button
                  variant="outline"
                  className="border-primary/40 text-primary hover:bg-primary/10"
                  disabled={currentFolder.id === "root"}
                  title={currentFolder.id === "root" ? "Abra a pasta do cliente para organizar" : undefined}
                  onClick={() => setOrganizeOpen(true)}
                >
                  <Sparkles className="mr-2 h-4 w-4" /> Organizar com IA
                </Button>
                {stack.length === 2 && (
                  <Button
                    variant="outline"
                    disabled={!!zipping}
                    title="Baixa todos os arquivos deste cliente (incluindo subpastas), do jeito que estão no Drive"
                    onClick={() => baixarPasta(currentFolder)}
                  >
                    {zipping ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Download className="mr-2 h-4 w-4" />
                    )}
                    {zipping ? zipping : `Baixar tudo de ${currentFolder.name}`}
                  </Button>
                )}
                <Button onClick={() => setOpenUpload(true)}>
                  <Upload className="mr-2 h-4 w-4" /> Upload
                </Button>
              </>
            )}

            {/* Status Drive compacto + ações admin */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="ml-auto flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15"
                  title={status.data?.email || "Drive conectado"}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Drive
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <div className="px-2 py-1.5 text-xs text-muted-foreground">
                  <div className="flex items-center gap-1.5 font-medium text-emerald-600">
                    <Plug className="h-3 w-3" /> Conectado
                  </div>
                  {status.data?.email && (
                    <div className="mt-0.5 truncate" title={status.data.email}>{status.data.email}</div>
                  )}
                </div>
                {status.data?.is_admin && !official.data?.configured && !official.isLoading && (
                  <DropdownMenuItem onClick={() => refreshOfficial.mutate()} disabled={refreshOfficial.isPending}>
                    <RefreshCw className={cn("mr-2 h-3.5 w-3.5", refreshOfficial.isPending && "animate-spin")} />
                    Revalidar pasta oficial
                  </DropdownMenuItem>
                )}
                {status.data?.is_admin && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => disconnect.mutate()} disabled={disconnect.isPending}>
                      <Unplug className="mr-2 h-3.5 w-3.5" /> Desconectar (admin)
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>

          </div>

          {/* Breadcrumbs */}
          {view === "files" && !searchActive && (
            <div className="flex items-center gap-1 text-sm text-muted-foreground flex-wrap">
              <Home className="h-3.5 w-3.5" />
              {stack.map((s, idx) => (
                <span key={s.id} className="flex items-center gap-1">
                  <button
                    onClick={() => navigateBreadcrumb(idx)}
                    className={cn(
                      "hover:text-foreground hover:underline",
                      idx === stack.length - 1 && "text-foreground font-medium",
                    )}
                  >
                    {s.name}
                  </button>
                  {idx < stack.length - 1 && <ChevronRight className="h-3 w-3" />}
                </span>
              ))}
            </div>
          )}
          {view === "files" && !searchActive && ehPastaDeCliente && (
            <AvisoEstruturaPasta
              folderId={currentFolder.id}
              folderName={currentFolder.name}
              parentId={official.data?.folderId || stack[0]?.id}
              onGerarIA={() => setOpenSubpastasIA(true)}
            />
          )}
          {searchActive && (
            <div className="text-sm text-muted-foreground">
              Resultados para <span className="font-medium text-foreground">"{searchActive}"</span>
            </div>
          )}
        </div>

        {/* Conteúdo */}
        <ScrollArea className="flex-1">
          <div className="p-6">
            {isLoading ? (
              <div className="flex items-center justify-center h-40">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : files.length === 0 ? (
              <div className="mx-auto max-w-md py-16 text-center">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-muted">
                  <FolderOpen className="h-7 w-7 text-muted-foreground" />
                </div>
                {view === "trash" ? (
                  <p className="text-sm text-muted-foreground">A lixeira está vazia.</p>
                ) : searchActive ? (
                  <>
                    <p className="text-sm font-medium">Nada encontrado para “{searchActive}”</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Tente o nome do cliente, o CPF ou parte do nome do arquivo.
                    </p>
                    <Button variant="outline" size="sm" className="mt-4"
                      onClick={() => { setSearch(""); setSearchActive(""); }}>
                      Limpar busca
                    </Button>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-medium">Esta pasta está vazia</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {ehPastaDeCliente
                        ? "Crie as subpastas do cliente ou envie os primeiros documentos."
                        : "Abra a pasta de um cliente ou envie documentos para começar."}
                    </p>
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                      <Button size="sm" onClick={() => setOpenUpload(true)}>
                        <Upload className="mr-2 h-4 w-4" /> Enviar documentos
                      </Button>
                      {ehPastaDeCliente ? (
                        <>
                          <Button size="sm" variant="outline" onClick={() => setOpenSubpasta(true)}>
                            <FolderPlus className="mr-2 h-4 w-4" /> Criar subpasta
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => setOpenSubpastasIA(true)}>
                            <Sparkles className="mr-2 h-4 w-4" /> Gerar subpastas com IA
                          </Button>
                        </>
                      ) : (
                        <Button size="sm" variant="outline" onClick={() => setOpenNewClient(true)}>
                          <UserPlus className="mr-2 h-4 w-4" /> Pasta de cliente
                        </Button>
                      )}
                    </div>
                  </>
                )}
              </div>
            ) : (
              <FilesArea
                files={files}
                viewMode={viewMode}
                inTrash={view === "trash"}
                categoryFilter={view === "files" && !searchActive ? categoryFilter : "__all__"}
                classifyingId={classify.isPending ? (classify.variables?.fileId ?? null) : null}
                onOpen={openFile}
                onRename={setRenameTarget}
                onMove={setMoveTarget}
                onTrash={setTrashTarget}
                onDeleteForever={setDeleteForeverTarget}
                onClassify={handleClassify}
                onMoveCategory={setMoveCategoryTarget}
                onZipFolder={baixarPasta}
              />
            )}
          </div>
        </ScrollArea>
      </div>

      {/* Diálogos */}
      <NewFolderDialog open={openNewFolder} onOpenChange={setOpenNewFolder} parentId={currentFolder.id} />
      <LocalizarClienteDialog
        open={openNewClient}
        onOpenChange={setOpenNewClient}
        parentId={official.data?.folderId || currentFolder.id}
        onAbrirPasta={(pasta) => {
          setView("files");
          setSearch("");
          setSearchActive("");
          // Caminho sempre igual: pasta oficial › pasta do cliente (sem repetições)
          setStack((s) => [s[0], pasta].filter(Boolean) as { id: string; name: string }[]);
        }}
      />
      <CriarSubpastaDialog
        open={openSubpasta}
        onOpenChange={setOpenSubpasta}
        folderId={currentFolder.id}
        folderName={currentFolder.name}
      />
      <SubpastasIADialog
        open={openSubpastasIA}
        onOpenChange={setOpenSubpastasIA}
        folderId={currentFolder.id}
        folderName={currentFolder.name}
      />
      <UploadDialog
        open={openUpload}
        onOpenChange={setOpenUpload}
        parentId={currentFolder.id}
        parentName={currentFolder.name}
      />
      {reviewState && (
        <ClassificationReviewDialog
          file={reviewState.file}
          result={reviewState.result}
          clientFolderId={currentFolder.id}
          clientFolderName={currentFolder.name}
          onClose={() => setReviewState(null)}
        />
      )}
      {moveCategoryTarget && (
        <MoveToCategoryDialog
          file={moveCategoryTarget}
          clientFolderId={currentFolder.id}
          clientFolderName={currentFolder.name}
          onClose={() => setMoveCategoryTarget(null)}
        />
      )}
      {organizeOpen && (
        <OrganizeFolderDialog
          folderId={currentFolder.id}
          folderName={currentFolder.name}
          onClose={() => setOrganizeOpen(false)}
        />
      )}
      {historyOpen && <ClassificationHistoryDialog onClose={() => setHistoryOpen(false)} />}

      {renameTarget && <RenameDialog file={renameTarget} onClose={() => setRenameTarget(null)} />}
      {moveTarget && <MoveDialog file={moveTarget} onClose={() => setMoveTarget(null)} />}
      <ConfirmDialog
        open={!!trashTarget}
        title="Mover para a Lixeira?"
        description={`"${trashTarget?.name}" será movido para a Lixeira.`}
        onConfirm={async () => { if (trashTarget) { await trashMut.mutateAsync(trashTarget.id); setTrashTarget(null); } }}
        onCancel={() => setTrashTarget(null)}
      />
      <ConfirmDialog
        open={!!deleteForeverTarget}
        title="Excluir permanentemente?"
        description="Esta ação não pode ser desfeita."
        destructive
        onConfirm={async () => { if (deleteForeverTarget) { await deleteMut.mutateAsync(deleteForeverTarget.id); setDeleteForeverTarget(null); } }}
        onCancel={() => setDeleteForeverTarget(null)}
      />
      <ConfirmDialog
        open={emptyTrashOpen}
        title="Esvaziar lixeira?"
        description="Todos os arquivos da lixeira serão excluídos permanentemente."
        destructive
        onConfirm={async () => { await emptyMut.mutateAsync(); setEmptyTrashOpen(false); }}
        onCancel={() => setEmptyTrashOpen(false)}
      />
    </div>
  );
}

// ────────────────────────────────────────────────────────
// Área de arquivos (com badges de categoria da IA)
// ────────────────────────────────────────────────────────
interface FilesAreaProps {
  files: DriveFile[];
  viewMode: ViewMode;
  inTrash: boolean;
  categoryFilter: string;
  classifyingId: string | null;
  onOpen: (f: DriveFile) => void;
  onRename: (f: DriveFile) => void;
  onMove: (f: DriveFile) => void;
  onTrash: (f: DriveFile) => void;
  onDeleteForever: (f: DriveFile) => void;
  onClassify: (f: DriveFile) => void;
  onMoveCategory: (f: DriveFile) => void;
  onZipFolder: (f: DriveFile, asZip?: boolean) => void;
}

function FilesArea(props: FilesAreaProps) {
  const { files, viewMode, inTrash, categoryFilter, classifyingId } = props;
  const ids = useMemo(() => files.filter((f) => f.mimeType !== FOLDER_MIME).map((f) => f.id), [files]);
  const badges = useFileCategoryBadges(ids);

  const visible = useMemo(() => {
    if (categoryFilter === "__all__") return files;
    return files.filter((f) => badges.data?.[f.id]?.category === categoryFilter);
  }, [files, categoryFilter, badges.data]);

  if (!visible.length) {
    return (
      <div className="text-center text-muted-foreground py-20 text-sm">
        Nenhum documento nesta categoria.
      </div>
    );
  }

  const common = (f: DriveFile) => ({
    file: f,
    inTrash,
    badge: badges.data?.[f.id],
    classifying: classifyingId === f.id,
    onOpen: () => props.onOpen(f),
    onRename: () => props.onRename(f),
    onMove: () => props.onMove(f),
    onTrash: () => props.onTrash(f),
    onDeleteForever: () => props.onDeleteForever(f),
    onClassify: () => props.onClassify(f),
    onMoveCategory: () => props.onMoveCategory(f),
    onZipFolder: (asZip?: boolean) => props.onZipFolder(f, asZip),
  });

  if (viewMode === "grid") {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
        {visible.map((f) => <FileCard key={f.id} {...common(f)} />)}
      </div>
    );
  }
  return (
    <div className="border rounded-2xl divide-y">
      {visible.map((f) => <FileRow key={f.id} {...common(f)} />)}
    </div>
  );
}

// ────────────────────────────────────────────────────────
// Cards/linhas de arquivo
// ────────────────────────────────────────────────────────
interface FileItemProps {
  file: DriveFile;
  inTrash: boolean;
  badge?: { category: string; confidence: number | null; performed_by: string };
  classifying?: boolean;
  onOpen: () => void;
  onRename: () => void;
  onMove: () => void;
  onTrash: () => void;
  onDeleteForever: () => void;
  onClassify: () => void;
  onMoveCategory: () => void;
  onZipFolder: (asZip?: boolean) => void;
}

function FileCard({
  file, inTrash, badge, classifying, onOpen, onRename, onMove, onTrash, onDeleteForever,
  onClassify, onMoveCategory, onZipFolder,
}: FileItemProps) {

  const Icon = fileIcon(file.mimeType);
  const isFolder = file.mimeType === FOLDER_MIME;
  const restore = useRestoreFile();

  return (
    <Card className="rounded-2xl group cursor-pointer hover:shadow-md transition-shadow relative">
      <CardContent className="p-3 space-y-2" onClick={onOpen}>
        <div className="aspect-square rounded-xl bg-muted flex items-center justify-center overflow-hidden">
          {file.thumbnailLink ? (
            <img src={file.thumbnailLink} alt={file.name} className="object-cover w-full h-full" />
          ) : (
            <Icon className={cn("h-12 w-12", isFolder ? "text-primary" : "text-muted-foreground")} />
          )}
        </div>
        <div className="text-xs font-medium truncate" title={file.name}>{file.name}</div>
        {!isFolder && (badge || classifying) && (
          <div className="flex items-center gap-1 flex-wrap">
            {classifying ? (
              <Badge variant="outline" className="text-[10px] gap-1">
                <Loader2 className="h-2.5 w-2.5 animate-spin" /> analisando
              </Badge>
            ) : badge ? (
              <>
                <Badge variant="secondary" className="text-[10px]">{categoryLabel(badge.category)}</Badge>
                {badge.performed_by !== "manual" && <ConfidenceBadge value={badge.confidence} />}
              </>
            ) : null}
          </div>
        )}
        <div className="text-[10px] text-muted-foreground">
          {file.modifiedTime ? format(new Date(file.modifiedTime), "dd/MM/yy", { locale: ptBR }) : ""}
          {!isFolder && file.size && <> · {formatSize(file.size)}</>}
        </div>
      </CardContent>
      <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon" variant="secondary" className="h-7 w-7 rounded-full" onClick={(e) => e.stopPropagation()}>
              <span className="text-xs">⋯</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
            {!inTrash && file.webViewLink && (
              <DropdownMenuItem onClick={() => window.open(file.webViewLink!, "_blank")}>
                <ExternalLink className="mr-2 h-4 w-4" /> Abrir no Drive
              </DropdownMenuItem>
            )}
            {!inTrash && !isFolder && (
              <DropdownMenuItem onClick={() => downloadDriveFile(file)}>
                <Download className="mr-2 h-4 w-4" /> Baixar
              </DropdownMenuItem>
            )}
            {!inTrash && isFolder && (
              <>
                <DropdownMenuItem onClick={() => onZipFolder(false)}>
                  <Download className="mr-2 h-4 w-4" /> Baixar pasta
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onZipFolder(true)}>
                  <Download className="mr-2 h-4 w-4" /> Baixar pasta (.zip)
                </DropdownMenuItem>
              </>
            )}
            {!inTrash && !isFolder && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onClassify} disabled={classifying}>
                  <Sparkles className="mr-2 h-4 w-4 text-primary" /> Classificar com IA
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onMoveCategory}>
                  <FolderInput className="mr-2 h-4 w-4" /> Mover para categoria
                </DropdownMenuItem>
              </>
            )}
            {!inTrash && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onRename}>
                  <Pencil className="mr-2 h-4 w-4" /> Renomear
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onMove}>
                  <Move className="mr-2 h-4 w-4" /> Mover
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onTrash} className="text-destructive">
                  <Trash2 className="mr-2 h-4 w-4" /> Mover p/ Lixeira
                </DropdownMenuItem>
              </>
            )}

            {inTrash && (
              <>
                <DropdownMenuItem onClick={() => restore.mutate(file.id)}>
                  <RotateCcw className="mr-2 h-4 w-4" /> Restaurar
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onDeleteForever} className="text-destructive">
                  <Trash2 className="mr-2 h-4 w-4" /> Excluir permanentemente
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </Card>
  );
}

function FileRow({
  file, inTrash, badge, classifying, onOpen, onRename, onMove, onTrash, onDeleteForever,
  onClassify, onMoveCategory, onZipFolder,
}: FileItemProps) {
  const Icon = fileIcon(file.mimeType);
  const isFolder = file.mimeType === FOLDER_MIME;
  const restore = useRestoreFile();
  return (
    <div className="flex items-center gap-3 px-3 py-2 hover:bg-muted/50 cursor-pointer" onClick={onOpen}>
      <Icon className={cn("h-5 w-5 shrink-0", isFolder ? "text-primary" : "text-muted-foreground")} />
      <div className="flex-1 min-w-0">
        <div className="text-sm font-medium truncate flex items-center gap-1.5">
          <span className="truncate">{file.name}</span>
          {classifying && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground shrink-0" />}
          {!isFolder && badge && !classifying && (
            <>
              <Badge variant="secondary" className="text-[10px] shrink-0">{categoryLabel(badge.category)}</Badge>
              {badge.performed_by !== "manual" && <ConfidenceBadge value={badge.confidence} />}
            </>
          )}
        </div>
        <div className="text-xs text-muted-foreground">
          {file.modifiedTime && format(new Date(file.modifiedTime), "dd/MM/yyyy HH:mm", { locale: ptBR })}
          {!isFolder && file.size && <> · {formatSize(file.size)}</>}
        </div>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" variant="ghost" onClick={(e) => e.stopPropagation()}>Ações</Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
          {!inTrash && file.webViewLink && (
            <DropdownMenuItem onClick={() => window.open(file.webViewLink!, "_blank")}>
              <ExternalLink className="mr-2 h-4 w-4" /> Abrir no Drive
            </DropdownMenuItem>
          )}
          {!inTrash && !isFolder && (
            <DropdownMenuItem onClick={() => downloadDriveFile(file)}>
              <Download className="mr-2 h-4 w-4" /> Baixar
            </DropdownMenuItem>
          )}
          {!inTrash && isFolder && (
            <>
              <DropdownMenuItem onClick={() => onZipFolder(false)}>
                <Download className="mr-2 h-4 w-4" /> Baixar pasta
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onZipFolder(true)}>
                <Download className="mr-2 h-4 w-4" /> Baixar pasta (.zip)
              </DropdownMenuItem>
            </>
          )}
          {!inTrash && !isFolder && <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onClassify} disabled={classifying}>
              <Sparkles className="mr-2 h-4 w-4 text-primary" /> Classificar com IA
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onMoveCategory}>
              <FolderInput className="mr-2 h-4 w-4" /> Mover para categoria
            </DropdownMenuItem>
          </>}
          {!inTrash && <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onRename}><Pencil className="mr-2 h-4 w-4" /> Renomear</DropdownMenuItem>
            <DropdownMenuItem onClick={onMove}><Move className="mr-2 h-4 w-4" /> Mover</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onTrash} className="text-destructive">
              <Trash2 className="mr-2 h-4 w-4" /> Mover p/ Lixeira
            </DropdownMenuItem>
          </>}

          {inTrash && <>
            <DropdownMenuItem onClick={() => restore.mutate(file.id)}>
              <RotateCcw className="mr-2 h-4 w-4" /> Restaurar
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onDeleteForever} className="text-destructive">
              <Trash2 className="mr-2 h-4 w-4" /> Excluir permanentemente
            </DropdownMenuItem>
          </>}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

// ────────────────────────────────────────────────────────
// Diálogos
// ────────────────────────────────────────────────────────
function NewFolderDialog({ open, onOpenChange, parentId }: { open: boolean; onOpenChange: (v: boolean) => void; parentId: string }) {
  const [name, setName] = useState("");
  const create = useCreateFolder();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Nova pasta</DialogTitle></DialogHeader>
        <Input placeholder="Nome da pasta" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button
            onClick={async () => {
              if (!name.trim()) return;
              await create.mutateAsync({ name: name.trim(), parentId });
              setName(""); onOpenChange(false);
            }}
            disabled={create.isPending}
          >
            {create.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Criar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* A pasta de cliente agora é resolvida pelo diálogo "Localizar cliente"
   (src/components/arquivos/LocalizarClienteDialog.tsx). */

type UploadItem = {
  name: string;
  status: "aguardando" | "enviando" | "classificando" | "movido" | "revisar" | "mantido" | "erro";
  detail?: string;
  file?: DriveFile;
  result?: Classification;
};

function UploadDialog({ open, onOpenChange, parentId: parentIdAtual, parentName: parentNameAtual }: {
  open: boolean; onOpenChange: (v: boolean) => void; parentId: string; parentName: string;
}) {
  // Destino travado no momento em que a janela abre: mudar de pasta durante o envio
  // nunca redireciona os arquivos para outra pasta.
  const [destino, setDestino] = useState({ id: parentIdAtual, name: parentNameAtual });
  useEffect(() => {
    if (open) setDestino({ id: parentIdAtual, name: parentNameAtual });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const parentId = destino.id;
  const parentName = destino.name;
  const [files, setFiles] = useState<File[]>([]);
  const upload = useUploadFile();
  const classify = useClassifyFile();
  const [items, setItems] = useState<UploadItem[]>([]);
  const [running, setRunning] = useState(false);
  const [review, setReview] = useState<{ file: DriveFile; result: Classification } | null>(null);
  // A pasta escolhida pelo usuário é definitiva: nenhuma subpasta é criada e nenhum
  // arquivo é movido, a não ser que a organização automática seja marcada aqui.
  const [organizar, setOrganizar] = useState(false);
  const podeOrganizar = parentId !== "root";

  function patch(i: number, p: Partial<UploadItem>) {
    setItems((prev) => prev.map((it, idx) => (idx === i ? { ...it, ...p } : it)));
  }

  async function handleUpload() {
    if (!files.length) return;
    if (!parentId || parentId === "__oficial__" || parentId === "root") {
      toast.error("Abra a pasta do cliente antes de enviar os arquivos.");
      return;
    }
    const sugerir = podeOrganizar && organizar;
    setRunning(true);
    setItems(files.map((f) => ({ name: f.name, status: "aguardando" as const })));
    for (let i = 0; i < files.length; i++) {
      try {
        patch(i, { status: "enviando" });
        const uploaded = await upload.mutateAsync({ file: files[i], parentId });
        if (!sugerir || !uploaded?.id) {
          patch(i, { status: "mantido", detail: `salvo em ${parentName}` });
          continue;
        }
        patch(i, { status: "classificando", file: uploaded });
        // apply: false — a IA apenas sugere; mover exige confirmação do usuário.
        const res = await classify.mutateAsync({
          fileId: uploaded.id, clientFolderId: parentId, clientFolderName: parentName, apply: false,
        });
        if (res.category) patch(i, { status: "revisar", detail: categoryLabel(res.category), result: res });
        else patch(i, { status: "mantido", detail: `salvo em ${parentName}`, result: res });
      } catch (e) {
        patch(i, { status: "erro", detail: (e as Error).message });
      }
    }
    setRunning(false);
    setFiles([]);
  }

  function close() {
    setItems([]); setFiles([]); onOpenChange(false);
  }

  const statusTone: Record<UploadItem["status"], string> = {
    aguardando: "text-muted-foreground",
    enviando: "text-muted-foreground",
    classificando: "text-primary",
    movido: "text-emerald-600",
    revisar: "text-amber-600",
    mantido: "text-muted-foreground",
    erro: "text-destructive",
  };

  return (
    <Dialog open={open} onOpenChange={(v) => (v ? onOpenChange(true) : close())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Enviar arquivos</DialogTitle>
          <DialogDescription>
            Os arquivos ficam exatamente em <strong>{parentName}</strong>. Nenhuma subpasta é
            criada e nada é movido sem a sua confirmação.
          </DialogDescription>
        </DialogHeader>
        {!items.length && (
          <label className="border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer hover:bg-muted/50 transition-colors block">
            <Upload className="h-8 w-8 mx-auto mb-2 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Clique para selecionar ou arraste os arquivos</p>
            <input
              type="file"
              multiple
              className="hidden"
              onChange={(e) => setFiles(Array.from(e.target.files || []))}
            />
          </label>
        )}
        {!items.length && files.length > 0 && (
          <div className="text-xs text-muted-foreground space-y-1 max-h-40 overflow-auto">
            {files.map((f, i) => (
              <div key={i} className="flex items-center justify-between">
                <span className="truncate">{f.name}</span>
                <span className="ml-2 shrink-0">{formatSize(String(f.size))}</span>
              </div>
            ))}
          </div>
        )}
        {items.length > 0 && (
          <div className="space-y-1.5 max-h-64 overflow-auto text-xs">
            {items.map((it, i) => (
              <div key={i} className="flex items-center gap-2 border rounded-lg px-2.5 py-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{it.name}</div>
                  <div className={cn("text-[11px]", statusTone[it.status])}>
                    {it.status === "enviando" && "enviando..."}
                    {it.status === "classificando" && "analisando com IA..."}
                    {it.status === "movido" && `organizado em ${it.detail}`}
                    {it.status === "revisar" && `sugestão: ${it.detail} — confirmação necessária`}
                    {it.status === "mantido" && it.detail}
                    {it.status === "erro" && it.detail}
                    {it.status === "aguardando" && "na fila"}
                  </div>
                </div>
                {(it.status === "enviando" || it.status === "classificando") && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
                )}
                {it.status === "revisar" && it.file && it.result && (
                  <Button size="sm" variant="outline" onClick={() => setReview({ file: it.file!, result: it.result! })}>
                    Revisar
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
        {!items.length && podeOrganizar && (
          <label className="flex items-start gap-2 rounded-xl border border-border/60 bg-muted/20 px-3 py-2.5 text-xs cursor-pointer">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={organizar}
              onChange={(e) => setOrganizar(e.target.checked)}
            />
            <span>
              <span className="font-medium">Organizar automaticamente</span>
              <span className="block text-[11px] text-muted-foreground">
                A IA sugere uma subpasta para cada documento. Você confere e confirma antes de
                qualquer movimentação.
              </span>
            </span>
          </label>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={close}>{items.length ? "Fechar" : "Cancelar"}</Button>
          {!items.length && (
            <Button onClick={handleUpload} disabled={!files.length || running}>
              {running && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Enviar {files.length ? `(${files.length})` : ""}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
      {review && (
        <ClassificationReviewDialog
          file={review.file}
          result={review.result}
          clientFolderId={parentId}
          clientFolderName={parentName}
          onClose={() => setReview(null)}
        />
      )}
    </Dialog>
  );
}


function RenameDialog({ file, onClose }: { file: DriveFile; onClose: () => void }) {
  const [name, setName] = useState(file.name);
  const rename = useRenameFile();
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader><DialogTitle>Renomear</DialogTitle></DialogHeader>
        <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button
            onClick={async () => { await rename.mutateAsync({ fileId: file.id, name: name.trim() }); onClose(); }}
            disabled={rename.isPending}
          >
            {rename.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function MoveDialog({ file, onClose }: { file: DriveFile; onClose: () => void }) {
  const tree = useDriveFolderTree();
  const move = useMoveFile();
  const [targetId, setTargetId] = useState<string>("");

  const folders = useMemo(() => {
    return (tree.data?.files ?? []).filter((f) => f.id !== file.id);
  }, [tree.data, file.id]);

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Mover "{file.name}"</DialogTitle>
          <DialogDescription>Selecione a pasta de destino.</DialogDescription>
        </DialogHeader>
        {tree.isLoading ? (
          <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        ) : (
          <ScrollArea className="max-h-72 border rounded-md">
            <div className="p-2 space-y-1">
              <button
                className={cn("w-full text-left px-2 py-1.5 rounded text-sm hover:bg-muted",
                  targetId === "root" && "bg-primary/10 text-primary font-medium")}
                onClick={() => setTargetId("root")}
              >
                <Home className="inline h-3 w-3 mr-1" /> Meu Drive (raiz)
              </button>
              {folders.map((f) => (
                <button
                  key={f.id}
                  className={cn("w-full text-left px-2 py-1.5 rounded text-sm hover:bg-muted truncate",
                    targetId === f.id && "bg-primary/10 text-primary font-medium")}
                  onClick={() => setTargetId(f.id)}
                  title={f.name}
                >
                  <Folder className="inline h-3 w-3 mr-1" /> {f.name}
                </button>
              ))}
            </div>
          </ScrollArea>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button
            disabled={!targetId || move.isPending}
            onClick={async () => {
              const removeParents = (file.parents || []).join(",") || "root";
              await move.mutateAsync({ fileId: file.id, addParents: targetId, removeParents });
              onClose();
            }}
          >
            {move.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Mover
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ConfirmDialog({
  open, title, description, destructive, onConfirm, onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={(v) => !v && onCancel()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={onCancel}>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            className={destructive ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : ""}
            onClick={onConfirm}
          >
            Confirmar
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

