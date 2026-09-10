// Envio manual dos documentos de uma resposta para o Google Drive.
// Nunca cria pasta, nunca move arquivo e nunca vincula cliente sozinho:
// cada passo exige confirmação do usuário.
import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Loader2,
  Search,
  Folder,
  ChevronRight,
  UserCheck,
  AlertTriangle,
  CloudUpload,
  ArrowLeft,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useQuery } from "@tanstack/react-query";
import {
  usePrecatorioClienteBusca,
  mascararDoc,
  type ClienteBusca,
} from "@/hooks/usePrecatorioClienteBusca";
import { baixarArquivo } from "@/hooks/useFormularios";
import {
  filtrarEnvioDrive,
  formatarTamanho,
  type ArquivoResposta,
} from "@/lib/formularios/tipos";
import { toast } from "sonner";

const FOLDER_MIME = "application/vnd.google-apps.folder";

async function drive(op: string, params: Record<string, unknown> = {}) {
  const { data, error } = await supabase.functions.invoke("google-drive-proxy", {
    body: { op, params },
  });
  if (error) throw new Error(error.message || "Erro ao acessar o Google Drive");
  if ((data as any)?.error) throw new Error((data as any).error);
  return data as any;
}

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  respostaId: string;
  nomeResposta: string | null;
  cpfResposta: string | null;
  arquivos: ArquivoResposta[];
  onConcluido: () => void;
}

type Passo = "cliente" | "confirmar" | "pasta" | "arquivos";

export default function SalvarNoDriveDialog({
  open,
  onOpenChange,
  respostaId,
  nomeResposta,
  cpfResposta,
  arquivos,
  onConcluido,
}: Props) {
  const { user } = useAuth();
  const [passo, setPasso] = useState<Passo>("cliente");
  const [termo, setTermo] = useState("");
  const [cliente, setCliente] = useState<ClienteBusca | null>(null);
  const [pastaAtual, setPastaAtual] = useState<{ id: string; nome: string } | null>(null);
  const [trilha, setTrilha] = useState<{ id: string; nome: string }[]>([]);
  const [selecionados, setSelecionados] = useState<string[]>([]);
  const [enviando, setEnviando] = useState(false);

  const busca = usePrecatorioClienteBusca(termo, open && passo === "cliente");

  useEffect(() => {
    if (!open) return;
    setPasso("cliente");
    setCliente(null);
    setPastaAtual(null);
    setTrilha([]);
    setSelecionados(arquivos.filter((a) => !a.drive_file_id).map((a) => a.id));
    setTermo(cpfResposta || nomeResposta || "");
  }, [open, cpfResposta, nomeResposta, arquivos]);

  // Pasta oficial + candidatas do cliente
  const pastaOficial = useQuery({
    queryKey: ["form-drive-oficial"],
    enabled: open && passo === "pasta",
    queryFn: async () => (await drive("getOfficialFolder")) as { folderId: string; folderName: string },
    staleTime: 10 * 60 * 1000,
  });

  const candidatas = useQuery({
    queryKey: ["form-drive-pastas-cliente", cliente?.advbox_id, pastaOficial.data?.folderId],
    enabled: open && passo === "pasta" && !!cliente && !!pastaOficial.data?.folderId,
    queryFn: async () => {
      const primeiroNome = (cliente!.name || "").split(" ")[0];
      const res = await drive("search", {
        query: primeiroNome,
        inParent: pastaOficial.data!.folderId,
        mimeType: FOLDER_MIME,
      });
      return (res?.files ?? []) as { id: string; name: string }[];
    },
  });

  const conteudo = useQuery({
    queryKey: ["form-drive-conteudo", pastaAtual?.id],
    enabled: open && !!pastaAtual?.id,
    queryFn: async () => {
      const res = await drive("list", { folderId: pastaAtual!.id });
      const files = (res?.files ?? []) as { id: string; name: string; mimeType: string }[];
      return {
        pastas: files.filter((f) => f.mimeType === FOLDER_MIME),
        nomes: files.filter((f) => f.mimeType !== FOLDER_MIME).map((f) => f.name),
      };
    },
  });

  const escolhidos = arquivos.filter((a) => selecionados.includes(a.id));
  const { enviar: paraEnviar, duplicados } = filtrarEnvioDrive(escolhidos, conteudo.data?.nomes ?? []);

  async function confirmarEnvio() {
    if (!cliente || !pastaAtual) return;
    if (!paraEnviar.length) {
      toast.error("Nenhum arquivo novo para enviar.");
      return;
    }
    setEnviando(true);
    const enviados: { id: string; nome: string; driveId: string }[] = [];
    try {
      for (const arq of paraEnviar) {
        const blob = await baixarArquivo(arq.storage_path);
        const form = new FormData();
        form.append("file", new File([blob], arq.nome, { type: arq.mime || "application/octet-stream" }));
        form.append("parentId", pastaAtual.id);
        const { data, error } = await supabase.functions.invoke("google-drive-upload", { body: form });
        if (error) throw new Error(error.message || `Falha ao enviar "${arq.nome}"`);
        if ((data as any)?.error) throw new Error((data as any).error);
        const driveId = (data as any)?.id ?? (data as any)?.file?.id;
        enviados.push({ id: arq.id, nome: arq.nome, driveId });

        await (supabase as any)
          .from("form_resposta_arquivos")
          .update({
            drive_file_id: driveId,
            drive_folder_id: pastaAtual.id,
            enviado_drive_em: new Date().toISOString(),
            enviado_drive_por: user?.id ?? null,
          })
          .eq("id", arq.id);
      }

      await (supabase as any).from("form_drive_envios").insert({
        resposta_id: respostaId,
        user_id: user?.id ?? null,
        user_email: user?.email ?? null,
        cliente_advbox_id: cliente.advbox_id,
        cliente_nome: cliente.name,
        cliente_documento: cliente.document ?? null,
        pasta_id: pastaAtual.id,
        pasta_nome: pastaAtual.nome,
        arquivos: enviados,
      });

      await (supabase as any).from("form_resposta_eventos").insert({
        resposta_id: respostaId,
        tipo: "drive",
        detalhe: `${enviados.length} documento(s) enviados para "${pastaAtual.nome}" — cliente ${cliente.name}.`,
        user_id: user?.id ?? null,
      });

      toast.success(`${enviados.length} documento(s) enviados ao Drive`);
      onConcluido();
      onOpenChange(false);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  function abrirPasta(p: { id: string; nome: string }) {
    setTrilha((t) => (pastaAtual ? [...t, pastaAtual] : t));
    setPastaAtual(p);
  }

  function voltarPasta() {
    setTrilha((t) => {
      const copia = [...t];
      const anterior = copia.pop();
      setPastaAtual(anterior ?? null);
      return copia;
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Salvar documentos no Drive</DialogTitle>
        </DialogHeader>

        {/* 1. Buscar cliente */}
        {passo === "cliente" && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Pesquise o cliente por CPF ou nome. Nada é enviado até você confirmar.
            </p>
            <div className="relative">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input className="pl-9" value={termo} onChange={(e) => setTermo(e.target.value)} placeholder="CPF ou nome" />
            </div>

            {busca.isFetching && (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="animate-spin" size={14} /> Buscando…
              </p>
            )}
            {busca.isError && (
              <Alert variant="destructive">
                <AlertDescription>Não foi possível consultar os clientes.</AlertDescription>
              </Alert>
            )}
            {!busca.isFetching && termo.trim().length >= 2 && (busca.data ?? []).length === 0 && (
              <Alert>
                <AlertTriangle size={16} />
                <AlertDescription>
                  Este cliente ainda não existe no cadastro. Você pode cancelar e fazer o cadastro antes de
                  enviar os documentos.
                </AlertDescription>
              </Alert>
            )}
            <div className="space-y-1.5">
              {(busca.data ?? []).map((c) => (
                <button
                  key={c.advbox_id}
                  type="button"
                  onClick={() => {
                    setCliente(c);
                    setPasso("confirmar");
                  }}
                  className="flex w-full items-center justify-between rounded-lg border border-border bg-card px-3 py-2 text-left text-sm hover:border-primary/50"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{c.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {mascararDoc(c.document) ?? "documento pendente"}
                      {c.processo ? ` · ${c.processo}` : ""}
                    </span>
                  </span>
                  {c.homonimos > 1 && (
                    <Badge variant="outline" className="ml-2 shrink-0 text-[10px]">
                      nome repetido
                    </Badge>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 2. Confirmar cliente */}
        {passo === "confirmar" && cliente && (
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-muted/40 p-4">
              <div className="flex items-center gap-2 text-sm font-medium">
                <UserCheck size={16} className="text-primary" /> Confirma que é este cliente?
              </div>
              <p className="mt-2 text-sm">{cliente.name}</p>
              <p className="text-xs text-muted-foreground">
                {mascararDoc(cliente.document) ?? "documento pendente"}
                {cliente.processo ? ` · processo ${cliente.processo}` : ""}
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setPasso("cliente")}>
                <ArrowLeft size={15} className="mr-1.5" /> Escolher outro
              </Button>
              <Button onClick={() => setPasso("pasta")}>Confirmar cliente</Button>
            </div>
          </div>
        )}

        {/* 3. Escolher pasta */}
        {passo === "pasta" && (
          <div className="space-y-3">
            {(pastaOficial.isLoading || candidatas.isLoading) && (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="animate-spin" size={14} /> Consultando o Drive…
              </p>
            )}
            {pastaOficial.isError && (
              <Alert variant="destructive">
                <AlertDescription>Não foi possível acessar a pasta oficial do escritório.</AlertDescription>
              </Alert>
            )}

            {!pastaAtual && (
              <>
                <p className="text-sm text-muted-foreground">
                  Pastas encontradas para <strong>{cliente?.name}</strong>. Escolha e navegue até a pasta de
                  destino. Nenhuma pasta nova é criada.
                </p>
                {(candidatas.data ?? []).length === 0 && !candidatas.isLoading && (
                  <Alert>
                    <AlertTriangle size={16} />
                    <AlertDescription>
                      Nenhuma pasta deste cliente foi encontrada. Você pode abrir a pasta do escritório e
                      escolher o destino manualmente.
                    </AlertDescription>
                  </Alert>
                )}
                <div className="space-y-1.5">
                  {(candidatas.data ?? []).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => abrirPasta({ id: p.id, nome: p.name })}
                      className="flex w-full items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-left text-sm hover:border-primary/50"
                    >
                      <Folder size={15} className="text-primary" />
                      <span className="truncate">{p.name}</span>
                      <ChevronRight size={14} className="ml-auto text-muted-foreground" />
                    </button>
                  ))}
                  {pastaOficial.data && (
                    <button
                      type="button"
                      onClick={() =>
                        abrirPasta({ id: pastaOficial.data.folderId, nome: pastaOficial.data.folderName })
                      }
                      className="flex w-full items-center gap-2 rounded-lg border border-dashed border-border px-3 py-2 text-left text-sm hover:border-primary/50"
                    >
                      <Folder size={15} /> Abrir {pastaOficial.data.folderName}
                    </button>
                  )}
                </div>
              </>
            )}

            {pastaAtual && (
              <>
                <div className="flex items-center gap-2 text-sm">
                  <Button variant="ghost" size="sm" onClick={voltarPasta}>
                    <ArrowLeft size={15} />
                  </Button>
                  <Folder size={15} className="text-primary" />
                  <span className="truncate font-medium">{pastaAtual.nome}</span>
                </div>
                {conteudo.isLoading ? (
                  <p className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="animate-spin" size={14} /> Abrindo pasta…
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {(conteudo.data?.pastas ?? []).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => abrirPasta({ id: p.id, nome: p.name })}
                        className="flex w-full items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-left text-sm hover:border-primary/50"
                      >
                        <Folder size={15} className="text-muted-foreground" />
                        <span className="truncate">{p.name}</span>
                        <ChevronRight size={14} className="ml-auto text-muted-foreground" />
                      </button>
                    ))}
                    {!conteudo.data?.pastas.length && (
                      <p className="text-xs text-muted-foreground">Esta pasta não tem subpastas.</p>
                    )}
                  </div>
                )}
                <Button onClick={() => setPasso("arquivos")}>
                  Usar esta pasta como destino
                </Button>
              </>
            )}
          </div>
        )}

        {/* 4. Escolher arquivos e enviar */}
        {passo === "arquivos" && pastaAtual && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Destino: <strong>{pastaAtual.nome}</strong> · Cliente: <strong>{cliente?.name}</strong>
            </p>
            <div className="space-y-1.5">
              {arquivos.map((a) => {
                const jaEnviado = !!a.drive_file_id;
                return (
                  <label
                    key={a.id}
                    className="flex items-center gap-3 rounded-lg border border-border bg-card px-3 py-2 text-sm"
                  >
                    <Checkbox
                      checked={selecionados.includes(a.id)}
                      disabled={jaEnviado}
                      onCheckedChange={(c) =>
                        setSelecionados((s) => (c ? [...s, a.id] : s.filter((x) => x !== a.id)))
                      }
                    />
                    <span className="min-w-0 flex-1 truncate">{a.nome}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {formatarTamanho(a.tamanho)}
                    </span>
                    {jaEnviado && (
                      <Badge variant="outline" className="shrink-0 text-[10px]">
                        já no Drive
                      </Badge>
                    )}
                  </label>
                );
              })}
            </div>

            {duplicados.length > 0 && (
              <Alert>
                <AlertTriangle size={16} />
                <AlertDescription>
                  <span className="font-medium">Bloqueados por duplicidade:</span>
                  <ul className="mt-1 list-disc pl-4 text-xs">
                    {duplicados.map((d) => (
                      <li key={d.nome}>
                        {d.nome} — {d.motivo}
                      </li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            )}

            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setPasso("pasta")}>
                <ArrowLeft size={15} className="mr-1.5" /> Trocar pasta
              </Button>
              <Button onClick={confirmarEnvio} disabled={enviando || !paraEnviar.length}>
                {enviando ? (
                  <Loader2 className="mr-2 animate-spin" size={15} />
                ) : (
                  <CloudUpload className="mr-2" size={15} />
                )}
                Enviar {paraEnviar.length} documento(s)
              </Button>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
