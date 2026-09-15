import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Search, FolderOpen, FolderPlus, AlertTriangle, MapPin, Scale } from "lucide-react";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useResolverPastaCliente, type ClienteEncontrado } from "@/hooks/useGoogleDrive";

/** Mostra o CPF/CNPJ parcialmente oculto: 123.***.***-45 */
export function cpfParcial(doc?: string | null) {
  const d = String(doc || "").replace(/\D/g, "");
  if (d.length === 11) return `${d.slice(0, 3)}.***.***-${d.slice(9)}`;
  if (d.length === 14) return `${d.slice(0, 2)}.***.***/****-${d.slice(12)}`;
  return null;
}

/** Número de processo legível (CNJ formatado quando tiver 20 dígitos). */
export function processoLegivel(numero?: string | null) {
  const n = String(numero || "").trim();
  if (!n) return null;
  const d = n.replace(/\D/g, "");
  if (d.length === 20) {
    return `${d.slice(0, 7)}-${d.slice(7, 9)}.${d.slice(9, 13)}.${d.slice(13, 14)}.${d.slice(14, 16)}.${d.slice(16)}`;
  }
  return n;
}

export default function LocalizarClienteDialog({
  open, onOpenChange, parentId, onAbrirPasta,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  /** Pasta oficial dos clientes — onde a pasta do cliente é criada. */
  parentId?: string;
  onAbrirPasta: (pasta: { id: string; name: string }) => void;
}) {
  const [termo, setTermo] = useState("");
  const [busca, setBusca] = useState("");
  const [resultados, setResultados] = useState<ClienteEncontrado[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [emAndamento, setEmAndamento] = useState<number | null>(null);
  const resolver = useResolverPastaCliente();
  const pedido = useRef(0);

  // Espera o usuário parar de digitar (debounce) — não consulta a cada tecla.
  useEffect(() => {
    const t = setTimeout(() => setBusca(termo.trim()), 350);
    return () => clearTimeout(t);
  }, [termo]);

  useEffect(() => {
    if (!open) return;
    if (busca.length < 2) {
      setResultados([]);
      setErro(null);
      setCarregando(false);
      return;
    }
    const id = ++pedido.current;
    setCarregando(true);
    setErro(null);
    supabase
      .rpc("docai_buscar_clientes", { p_termo: busca, p_limit: 25 })
      .then(({ data, error }) => {
        if (id !== pedido.current) return;
        if (error) {
          setErro(error.message || "Não foi possível consultar os clientes.");
          setResultados([]);
        } else {
          setResultados((data ?? []) as unknown as ClienteEncontrado[]);
        }
        setCarregando(false);
      });
  }, [busca, open]);

  useEffect(() => {
    if (!open) {
      setTermo("");
      setBusca("");
      setResultados([]);
      setErro(null);
      setEmAndamento(null);
    }
  }, [open]);

  const temHomonimo = useMemo(
    () => resultados.some((r) => (r.homonimos ?? 1) > 1),
    [resultados],
  );

  async function usarCliente(c: ClienteEncontrado) {
    if (emAndamento !== null) return; // trava contra cliques repetidos
    setEmAndamento(c.client_id);
    try {
      const pasta = await resolver.mutateAsync({ cliente: c, parentId });
      onAbrirPasta({ id: pasta.folderId, name: pasta.folderName });
      onOpenChange(false);
    } catch (e) {
      toast.error((e as Error).message || "Não foi possível abrir a pasta do cliente");
    } finally {
      setEmAndamento(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Pasta do cliente</DialogTitle>
          <DialogDescription>
            Busque pelo nome, CPF ou número do processo. Ao escolher o cliente, a pasta é aberta ou
            criada como <strong>Nome do cliente - CPF</strong>, já com as 8 subpastas padrão. Nenhum
            documento é movido e nenhuma pasta existente é apagada.
          </DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            autoFocus
            className="pl-9"
            placeholder="Digite o nome, CPF ou número do processo"
            value={termo}
            onChange={(e) => setTermo(e.target.value)}
          />
        </div>

        {temHomonimo && (
          <p className="flex items-start gap-2 rounded-lg bg-amber-500/10 p-2.5 text-xs text-amber-700 dark:text-amber-400">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Há mais de um cliente com o mesmo nome. Confira o CPF, a cidade e o processo antes de escolher.
          </p>
        )}

        <ScrollArea className="max-h-[46vh] w-full pr-3">
          {termo.trim().length > 0 && termo.trim().length < 2 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Digite pelo menos 2 letras.</p>
          ) : carregando ? (
            <p className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Buscando clientes…
            </p>
          ) : erro ? (
            <p className="py-6 text-center text-sm text-destructive">{erro}</p>
          ) : busca.length >= 2 && resultados.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-sm font-medium">Nenhum cliente encontrado para “{busca}”</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Confira a escrita do nome ou tente pelo CPF (só os números) ou pelo número do processo.
                A pasta só pode ser criada para clientes já cadastrados.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {resultados.map((c) => {
                const doc = cpfParcial(c.cpf);
                const proc = processoLegivel(c.processo);
                const tem = !!c.folder_id;
                const ocupado = emAndamento === c.client_id;
                return (
                  <div
                    key={c.client_id}
                    className="flex items-center gap-3 rounded-xl border p-3 transition-colors hover:bg-muted/50"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-medium">{c.nome}</span>
                        <Badge variant={tem ? "secondary" : "outline"} className="text-[10px]">
                          {tem ? "já tem pasta" : "sem pasta"}
                        </Badge>
                        {(c.homonimos ?? 1) > 1 && (
                          <Badge variant="outline" className="border-amber-500/50 text-[10px] text-amber-600">
                            nome repetido
                          </Badge>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                        <span className={doc ? "" : "text-destructive"}>
                          {doc ? `CPF ${doc}` : "CPF pendente"}
                        </span>
                        {c.cidade && (
                          <span className="flex items-center gap-1">
                            <MapPin className="h-3 w-3" /> {c.cidade}
                          </span>
                        )}
                        {proc && (
                          <span className="flex items-center gap-1">
                            <Scale className="h-3 w-3" /> {proc}
                          </span>
                        )}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      className="shrink-0"
                      variant={tem ? "default" : "outline"}
                      onClick={() => usarCliente(c)}
                      disabled={emAndamento !== null}
                    >
                      {ocupado ? (
                        <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                      ) : tem ? (
                        <FolderOpen className="mr-1.5 h-4 w-4" />
                      ) : (
                        <FolderPlus className="mr-1.5 h-4 w-4" />
                      )}
                      {tem ? "Abrir pasta" : "Criar pasta do cliente"}
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
