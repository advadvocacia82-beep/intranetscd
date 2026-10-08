import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Loader2,
  CloudUpload,
  Eye,
  Save,
  FileText,
  History,
  MailQuestion,
  UserSearch,
} from "lucide-react";
import {
  useRespostaDetalhe,
  useAtualizarResposta,
  usePossiveisClientes,
  urlAssinada,
} from "@/hooks/useFormularios";
import {
  STATUS_RESPOSTA,
  classeStatus,
  rotuloStatus,
  podeMudarStatus,
  formatarTamanho,
  camposVisiveis,
  ehCampoArquivo,
  type StatusResposta,
} from "@/lib/formularios/tipos";
import { rotuloArea } from "@/lib/formularios/modelos";
import SalvarNoDriveDialog from "./SalvarNoDriveDialog";
import GerarDocumentosSection from "./GerarDocumentosSection";
import CadastrarAdvboxSection from "./CadastrarAdvboxSection";
import { toast } from "sonner";

interface Props {
  respostaId: string | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

export default function RespostaDetalheDialog({ respostaId, open, onOpenChange }: Props) {
  const { data, isLoading, refetch } = useRespostaDetalhe(respostaId ?? undefined);
  const atualizar = useAtualizarResposta();
  const [obs, setObs] = useState<string | null>(null);
  const [driveAberto, setDriveAberto] = useState(false);
  const [kitSinal, setKitSinal] = useState(0);

  const resposta = data?.resposta;
  const statusAtual = (resposta?.status ?? "novo") as StatusResposta;
  const proximos = STATUS_RESPOSTA.filter((s) => podeMudarStatus(statusAtual, s.valor));
  const possiveis = usePossiveisClientes({
    respostaId: respostaId ?? undefined,
    nome: resposta?.nome,
    cpf: resposta?.cpf,
    telefone: resposta?.telefone,
  });

  async function abrirArquivo(path: string) {
    try {
      const url = await urlAssinada(path);
      window.open(url, "_blank", "noopener");
    } catch {
      toast.error("Não foi possível abrir o documento.");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Atendimento</DialogTitle>
        </DialogHeader>

        {isLoading || !data || !resposta ? (
          <div className="flex items-center gap-2 py-12 text-sm text-muted-foreground">
            <Loader2 className="animate-spin" size={16} /> Carregando…
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-semibold">{resposta.nome ?? "Sem nome"}</h2>
              <Badge variant="outline" className={classeStatus(statusAtual)}>
                {rotuloStatus(statusAtual)}
              </Badge>
              <Badge variant="outline">{rotuloArea(resposta.area)}</Badge>
              <span className="text-xs text-muted-foreground">
                {new Date(resposta.created_at).toLocaleString("pt-BR")}
              </span>
            </div>

            {/* Dados respondidos */}
            <section className="space-y-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold">
                <FileText size={15} /> Dados informados
              </h3>
              <dl className="grid gap-x-6 gap-y-2 rounded-xl border border-border bg-muted/30 p-4 sm:grid-cols-2">
                {camposVisiveis(data.campos, resposta.dados)
                  .filter((c) => !ehCampoArquivo(c.tipo))
                  .map((campo) => {
                    const valor = resposta.dados?.[campo.chave];
                    const texto = Array.isArray(valor) ? valor.join(", ") : String(valor ?? "");
                    return (
                      <div key={campo.chave} className="min-w-0">
                        <dt className="text-xs text-muted-foreground">{campo.rotulo}</dt>
                        <dd className="break-words text-sm">{texto || "—"}</dd>
                      </div>
                    );
                  })}
              </dl>
              <p className="text-xs text-muted-foreground">
                Consentimento LGPD aceito em{" "}
                {resposta.consentimento_em
                  ? new Date(resposta.consentimento_em).toLocaleString("pt-BR")
                  : "—"}
                .
              </p>
            </section>

            {/* Possíveis cadastros parecidos — confirmação sempre humana */}
            <section className="space-y-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold">
                <UserSearch size={15} /> Pode ser alguém já cadastrado?
              </h3>
              {possiveis.isLoading ? (
                <p className="text-sm text-muted-foreground">Procurando cadastros parecidos…</p>
              ) : !possiveis.data?.length ? (
                <p className="text-sm text-muted-foreground">
                  Nenhum cadastro parecido encontrado. Trate como pessoa nova.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {possiveis.data.map((p, i) => (
                    <li
                      key={`${p.advbox_id ?? p.nome}-${i}`}
                      className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm"
                    >
                      <span className="min-w-0 flex-1 truncate">{p.nome}</span>
                      <Badge variant="outline" className="text-[10px]">
                        {p.motivo}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-xs text-muted-foreground">
                A conferência é sempre manual: nada é vinculado automaticamente a um cliente.
              </p>
            </section>

            <CadastrarAdvboxSection
              respostaId={resposta.id}
              dados={resposta.dados}
              nome={resposta.nome}
              cpf={resposta.cpf}
              telefone={resposta.telefone}
              onCadastradoKit={() => setKitSinal((n) => n + 1)}
            />

            <GerarDocumentosSection
              kitSinal={kitSinal}
              respostaId={resposta.id}
              dados={resposta.dados}
              nome={resposta.nome}
              cpf={resposta.cpf}
            />

            {/* Documentos */}
            <section className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">Documentos ({data.arquivos.length})</h3>
                <Button
                  size="sm"
                  onClick={() => setDriveAberto(true)}
                  disabled={!data.arquivos.length}
                >
                  <CloudUpload size={15} className="mr-1.5" /> Salvar documentos no Drive
                </Button>
              </div>
              {data.arquivos.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum documento enviado.</p>
              ) : (
                <ul className="space-y-1.5">
                  {data.arquivos.map((a) => (
                    <li
                      key={a.id}
                      className="flex items-center gap-3 rounded-lg border border-border bg-card px-3 py-2 text-sm"
                    >
                      <span className="min-w-0 flex-1 truncate">{a.nome}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {formatarTamanho(a.tamanho)}
                      </span>
                      {a.drive_file_id && (
                        <Badge variant="outline" className="shrink-0 text-[10px]">
                          no Drive
                        </Badge>
                      )}
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label="Visualizar documento"
                        onClick={() => abrirArquivo(a.storage_path)}
                      >
                        <Eye size={15} />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Andamento */}
            <section className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label className="text-sm font-semibold">Mudar situação</Label>
                <Select
                  value=""
                  onValueChange={(v) =>
                    atualizar.mutate({
                      id: resposta.id,
                      status: v as StatusResposta,
                      statusAnterior: statusAtual,
                    })
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Escolher próxima situação" />
                  </SelectTrigger>
                  <SelectContent>
                    {proximos.map((s) => (
                      <SelectItem key={s.valor} value={s.valor}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Button
                  size="sm"
                  variant="outline"
                  disabled={statusAtual === "aguardando_documentos" || atualizar.isPending}
                  onClick={() =>
                    atualizar.mutate({
                      id: resposta.id,
                      status: "aguardando_documentos",
                      statusAnterior: statusAtual,
                      evento: {
                        tipo: "solicitacao",
                        detalhe: "Equipe registrou pedido de documentos ou informações que faltam.",
                      },
                    })
                  }
                >
                  <MailQuestion size={15} className="mr-1.5" /> Registrar pedido de documentos
                </Button>



                <Label className="text-sm font-semibold">Observações internas</Label>
                <Textarea
                  rows={4}
                  value={obs ?? resposta.observacoes ?? ""}
                  onChange={(e) => setObs(e.target.value)}
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => atualizar.mutate({ id: resposta.id, observacoes: obs ?? "" })}
                  disabled={obs === null || atualizar.isPending}
                >
                  <Save size={15} className="mr-1.5" /> Salvar observações
                </Button>
              </div>

              <div className="space-y-2">
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  <History size={15} /> Andamento
                </h3>
                <ol className="space-y-2">
                  {data.eventos.map((ev) => (
                    <li key={ev.id} className="rounded-lg border border-border bg-muted/30 p-2.5 text-xs">
                      <p className="font-medium">
                        {ev.tipo === "status"
                          ? `Situação: ${rotuloStatus(ev.para_status ?? "")}`
                          : ev.tipo === "drive"
                            ? "Envio ao Drive"
                            : ev.tipo === "solicitacao"
                              ? "Pedido de documentos"
                              : ev.tipo === "documento"
                                ? "Documento gerado"
                                : "Recebido"}
                      </p>
                      {ev.detalhe && <p className="text-muted-foreground">{ev.detalhe}</p>}
                      <p className="text-muted-foreground">
                        {new Date(ev.created_at).toLocaleString("pt-BR")}
                      </p>
                    </li>
                  ))}
                </ol>
              </div>
            </section>

            <SalvarNoDriveDialog
              open={driveAberto}
              onOpenChange={setDriveAberto}
              respostaId={resposta.id}
              nomeResposta={resposta.nome}
              cpfResposta={resposta.cpf}
              arquivos={data.arquivos}
              onConcluido={() => refetch()}
            />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
