import { useEffect, useMemo, useState } from "react";
import { Check, ChevronsUpDown, ClipboardCheck, Copy, Info, ListChecks, Loader2 } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import CatalogoFormatacao from "@/components/modelos/CatalogoFormatacao";
import { useToast } from "@/hooks/use-toast";
import { useUserRole } from "@/hooks/useUserRole";
import {
  useClientesAmostra,
  useContextoAmostra,
  useProcessosAmostra,
  useResumoMapeamento,
  useSalvarOrigem,
  useUsoVariaveis,
  useVariaveisMapa,
} from "@/hooks/useDocVariaveisMapa";
import { GRUPOS_ORDEM, GRUPOS_ROTULO, TABELAS_MAPEAVEIS } from "@/lib/modelos/tabelas";
import { resolverDetalhado } from "@/lib/modelos/resolver";
import type { ContextoPreenchimento, Variavel } from "@/lib/modelos/types";

const CHAVE_CLIENTE = "modelos.amostra.cliente";
const CHAVE_PROCESSO = "modelos.amostra.processo";

function Combobox({
  valor,
  opcoes,
  placeholder,
  vazio,
  disabled,
  busca,
  onBusca,
  onSelecionar,
}: {
  valor: string | null;
  opcoes: { valor: string; rotulo: string }[];
  placeholder: string;
  vazio: string;
  disabled?: boolean;
  busca?: string;
  onBusca?: (v: string) => void;
  onSelecionar: (valor: string | null) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const atual = opcoes.find((o) => o.valor === valor);
  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          disabled={disabled}
          className="h-8 w-full justify-between text-xs font-normal"
        >
          <span className="truncate">{atual?.rotulo ?? valor ?? placeholder}</span>
          <ChevronsUpDown className="ml-1 h-3 w-3 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[320px] p-0" align="start">
        <Command shouldFilter={!onBusca}>
          <CommandInput placeholder="Buscar..." value={busca} onValueChange={onBusca} />
          <CommandList>
            <CommandEmpty>{vazio}</CommandEmpty>
            <CommandGroup>
              <CommandItem
                onSelect={() => {
                  onSelecionar(null);
                  setAberto(false);
                }}
              >
                <span className="text-muted-foreground">— limpar —</span>
              </CommandItem>
              {opcoes.map((o) => (
                <CommandItem
                  key={o.valor}
                  value={o.rotulo}
                  onSelect={() => {
                    onSelecionar(o.valor);
                    setAberto(false);
                  }}
                >
                  <Check
                    className={`mr-2 h-3.5 w-3.5 ${o.valor === valor ? "opacity-100" : "opacity-0"}`}
                  />
                  <span className="truncate">{o.rotulo}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

export default function VariaveisMapeamento() {
  const { isAdmin, loading: carregandoPapel } = useUserRole();
  const { toast } = useToast();

  const { data: variaveis, isLoading } = useVariaveisMapa();
  const { data: uso } = useUsoVariaveis();
  const salvar = useSalvarOrigem();
  const resumo = useResumoMapeamento(variaveis);

  const [buscaCliente, setBuscaCliente] = useState("");
  const [buscaProcesso, setBuscaProcesso] = useState("");
  const { data: clientes } = useClientesAmostra(buscaCliente);
  const { data: processos } = useProcessosAmostra(buscaProcesso);

  const [clienteId, setClienteId] = useState<number | null>(() => {
    const v = localStorage.getItem(CHAVE_CLIENTE);
    return v ? Number(v) : null;
  });
  const [processoId, setProcessoId] = useState<number | null>(() => {
    const v = localStorage.getItem(CHAVE_PROCESSO);
    return v ? Number(v) : null;
  });

  useEffect(() => {
    if (clienteId) localStorage.setItem(CHAVE_CLIENTE, String(clienteId));
    else localStorage.removeItem(CHAVE_CLIENTE);
  }, [clienteId]);
  useEffect(() => {
    if (processoId) localStorage.setItem(CHAVE_PROCESSO, String(processoId));
    else localStorage.removeItem(CHAVE_PROCESSO);
  }, [processoId]);

  const { data: contexto } = useContextoAmostra(clienteId, processoId);
  const ctx: ContextoPreenchimento = contexto ?? { registros: {}, manuais: {} };

  const [revisao, setRevisao] = useState<
    { semMapeamento: Variavel[]; cadastroVazio: Variavel[] } | null
  >(null);

  const porGrupo = useMemo(() => {
    const mapa = new Map<string, Variavel[]>();
    for (const v of variaveis ?? []) {
      const lista = mapa.get(v.grupo) ?? [];
      lista.push(v);
      mapa.set(v.grupo, lista);
    }
    return mapa;
  }, [variaveis]);

  const copiar = async (rotulo: string) => {
    await navigator.clipboard.writeText(`[[${rotulo}]]`);
    toast({ title: "Copiado", description: `[[${rotulo}]]` });
  };

  const aplicar = (
    variavel: Variavel,
    tabela: string | null,
    coluna: string | null,
    silencioso = false
  ) => {
    const antes = { tabela: variavel.origem_tabela, coluna: variavel.origem_coluna };
    salvar.mutate(
      { id: variavel.id, origem_tabela: tabela, origem_coluna: coluna },
      {
        onSuccess: () => {
          if (silencioso) return;
          toast({
            title: "Mapeamento salvo",
            description: tabela && coluna ? `${variavel.rotulo} → ${tabela}.${coluna}` : variavel.rotulo,
            action: (
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  salvar.mutate({
                    id: variavel.id,
                    origem_tabela: antes.tabela,
                    origem_coluna: antes.coluna,
                  })
                }
              >
                Desfazer
              </Button>
            ),
          });
        },
        onError: (e: Error) =>
          toast({ variant: "destructive", title: "Erro ao salvar", description: e?.message }),
      }
    );
  };

  const revisarTudo = () => {
    const automaticas = (variaveis ?? []).filter((v) => v.automatica);
    const semMapeamento: Variavel[] = [];
    const cadastroVazio: Variavel[] = [];
    for (const v of automaticas) {
      const r = resolverDetalhado(v, ctx);
      if (r.valor) continue;
      if (r.mapeada) cadastroVazio.push(v);
      else semMapeamento.push(v);
    }
    setRevisao({ semMapeamento, cadastroVazio });
  };

  if (carregandoPapel) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <Card className="mx-auto max-w-lg">
        <CardHeader>
          <CardTitle className="text-lg">Acesso restrito</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          O mapeamento de variáveis é editado apenas por usuários com papel de gestor.
        </CardContent>
      </Card>
    );
  }

  return (
    <TooltipProvider>
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold">Variáveis dos modelos</h1>
          <p className="text-sm text-muted-foreground">
            De qual campo do cadastro cada variável é lida. Variável sem origem vira pendência honesta,
            nunca um chute dentro do documento.
          </p>
        </div>

        <Card className="rounded-2xl">
          <CardContent className="grid gap-6 pt-6 sm:grid-cols-3">
            <div>
              <p className="text-3xl font-bold">{resumo.total}</p>
              <p className="text-xs text-muted-foreground">variáveis no catálogo</p>
            </div>
            <div>
              <p className="text-3xl font-bold text-emerald-600">{resumo.mapeadas}</p>
              <p className="text-xs text-muted-foreground">automáticas mapeadas</p>
            </div>
            <div>
              <p className="text-3xl font-bold text-amber-600">{resumo.pendentes}</p>
              <p className="text-xs text-muted-foreground">automáticas pendentes</p>
            </div>
            <div className="sm:col-span-3">
              <Progress value={resumo.percentual} className="h-2" />
              <p className="mt-1.5 text-xs text-muted-foreground">
                {resumo.percentual}% das {resumo.automaticas} automáticas com origem definida ·{" "}
                {resumo.manuais} campos manuais
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl">
          <CardContent className="flex flex-col gap-3 pt-6 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">Cliente de amostra</p>
              <Combobox
                valor={clienteId ? String(clienteId) : null}
                opcoes={(clientes ?? []).map((c) => ({ valor: String(c.id), rotulo: c.rotulo }))}
                placeholder="Escolher cliente"
                vazio="Nenhum cliente encontrado"
                busca={buscaCliente}
                onBusca={setBuscaCliente}
                onSelecionar={(v) => setClienteId(v ? Number(v) : null)}
              />
            </div>
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">Processo de amostra</p>
              <Combobox
                valor={processoId ? String(processoId) : null}
                opcoes={(processos ?? []).map((p) => ({ valor: String(p.id), rotulo: p.rotulo }))}
                placeholder="Escolher processo"
                vazio="Nenhum processo encontrado"
                busca={buscaProcesso}
                onBusca={setBuscaProcesso}
                onSelecionar={(v) => setProcessoId(v ? Number(v) : null)}
              />
            </div>
            <Button onClick={revisarTudo} className="sm:w-auto">
              <ListChecks size={16} className="mr-2" />
              Revisar tudo
            </Button>
          </CardContent>
        </Card>

        <CatalogoFormatacao />

        {isLoading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <Accordion type="multiple" defaultValue={["cliente"]} className="space-y-2">
            {GRUPOS_ORDEM.filter((g) => porGrupo.has(g)).map((grupo) => {
              const lista = porGrupo.get(grupo)!;
              const mapeadas = lista.filter(
                (v) => !v.automatica || v.origem_expressao || (v.origem_tabela && v.origem_coluna)
              ).length;
              return (
                <AccordionItem
                  key={grupo}
                  value={grupo}
                  className="rounded-2xl border bg-card px-4 shadow-sm"
                >
                  <AccordionTrigger className="hover:no-underline">
                    <span className="flex items-center gap-3">
                      <span className="font-semibold">{GRUPOS_ROTULO[grupo] ?? grupo}</span>
                      <span className="text-xs font-normal text-muted-foreground">
                        {mapeadas} de {lista.length} mapeadas
                      </span>
                    </span>
                  </AccordionTrigger>
                  <AccordionContent>
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="min-w-[220px]">Variável</TableHead>
                            <TableHead className="min-w-[200px]">Tabela</TableHead>
                            <TableHead className="min-w-[200px]">Coluna</TableHead>
                            <TableHead>Formato</TableHead>
                            <TableHead className="min-w-[180px]">Exemplo</TableHead>
                            <TableHead>Usada em</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {lista.map((v) => {
                            const tabelaAtual = TABELAS_MAPEAVEIS.find(
                              (t) => t.nome === v.origem_tabela
                            );
                            const resolvido = resolverDetalhado(v, ctx);
                            const modelos = uso?.get(v.rotulo_norm) ?? [];
                            const bloqueado = !v.automatica || !!v.origem_expressao;
                            return (
                              <TableRow key={v.id}>
                                <TableCell className="align-top">
                                  <p className="font-medium">{v.rotulo}</p>
                                  <div className="mt-1 flex items-center gap-1">
                                    <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">
                                      [[{v.rotulo}]]
                                    </code>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-6 w-6"
                                      onClick={() => copiar(v.rotulo)}
                                      aria-label={`Copiar marcador de ${v.rotulo}`}
                                    >
                                      <Copy size={12} />
                                    </Button>
                                  </div>
                                </TableCell>

                                {bloqueado ? (
                                  <TableCell colSpan={2} className="align-top">
                                    {v.origem_expressao ? (
                                      <Tooltip>
                                        <TooltipTrigger asChild>
                                          <Badge variant="secondary" className="cursor-help gap-1">
                                            <Info size={11} /> expressão do sistema
                                          </Badge>
                                        </TooltipTrigger>
                                        <TooltipContent>
                                          <code className="font-mono text-xs">
                                            {v.origem_expressao}
                                          </code>
                                        </TooltipContent>
                                      </Tooltip>
                                    ) : (
                                      <Badge variant="outline">preenchida no momento de gerar</Badge>
                                    )}
                                  </TableCell>
                                ) : (
                                  <>
                                    <TableCell className="align-top">
                                      <Combobox
                                        valor={v.origem_tabela}
                                        opcoes={TABELAS_MAPEAVEIS.map((t) => ({
                                          valor: t.nome,
                                          rotulo: t.rotulo,
                                        }))}
                                        placeholder="sem tabela"
                                        vazio="Nenhuma tabela"
                                        onSelecionar={(t) => aplicar(v, t, null)}
                                      />
                                    </TableCell>
                                    <TableCell className="align-top">
                                      <Combobox
                                        valor={v.origem_coluna}
                                        disabled={!tabelaAtual}
                                        opcoes={tabelaAtual?.colunas ?? []}
                                        placeholder={tabelaAtual ? "sem coluna" : "escolha a tabela"}
                                        vazio="Nenhuma coluna"
                                        onSelecionar={(c) => aplicar(v, v.origem_tabela, c)}
                                      />
                                    </TableCell>
                                  </>
                                )}

                                <TableCell className="align-top">
                                  <Badge variant="outline" className="font-normal">
                                    {v.formato}
                                  </Badge>
                                </TableCell>

                                <TableCell className="align-top">
                                  {resolvido.valor ? (
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span
                                        className="line-clamp-2 max-w-[240px] text-sm"
                                        dangerouslySetInnerHTML={{ __html: resolvido.valor }}
                                      />
                                      {resolvido.origem === "complemento" && (
                                        <Badge variant="secondary" className="text-[10px]">
                                          complemento
                                        </Badge>
                                      )}
                                    </div>
                                  ) : (
                                    <span className="text-sm text-muted-foreground">vazio</span>
                                  )}
                                </TableCell>

                                <TableCell className="align-top">
                                  {modelos.length ? (
                                    <Popover>
                                      <PopoverTrigger asChild>
                                        <Button variant="link" size="sm" className="h-auto p-0">
                                          {modelos.length}
                                        </Button>
                                      </PopoverTrigger>
                                      <PopoverContent className="max-h-64 w-72 overflow-y-auto">
                                        <p className="mb-2 text-xs font-medium text-muted-foreground">
                                          Modelos que usam este rótulo
                                        </p>
                                        <ul className="space-y-1 text-sm">
                                          {modelos.map((m) => (
                                            <li key={m.id}>{m.nome}</li>
                                          ))}
                                        </ul>
                                      </PopoverContent>
                                    </Popover>
                                  ) : (
                                    <span className="text-sm text-muted-foreground">0</span>
                                  )}
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>
                  </AccordionContent>
                </AccordionItem>
              );
            })}
          </Accordion>
        )}

        <Dialog open={!!revisao} onOpenChange={(o) => !o && setRevisao(null)}>
          <DialogContent className="max-h-[80vh] max-w-2xl overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <ClipboardCheck size={18} /> Revisão contra a amostra
              </DialogTitle>
            </DialogHeader>
            {revisao && (
              <div className="space-y-6">
                <section>
                  <h3 className="text-sm font-semibold">
                    Sem mapeamento ({revisao.semMapeamento.length})
                  </h3>
                  <p className="mb-2 text-xs text-muted-foreground">
                    Falta dizer de qual tabela e coluna o dado vem.
                  </p>
                  {revisao.semMapeamento.length ? (
                    <ul className="space-y-1 text-sm">
                      {revisao.semMapeamento.map((v) => (
                        <li key={v.id}>
                          {v.rotulo}{" "}
                          <span className="text-xs text-muted-foreground">
                            ({GRUPOS_ROTULO[v.grupo] ?? v.grupo})
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted-foreground">Nenhuma.</p>
                  )}
                </section>
                <section>
                  <h3 className="text-sm font-semibold">
                    Mapeada, mas o cadastro está vazio ({revisao.cadastroVazio.length})
                  </h3>
                  <p className="mb-2 text-xs text-muted-foreground">
                    O caminho existe; falta o dado no cliente, no processo ou no complemento.
                  </p>
                  {revisao.cadastroVazio.length ? (
                    <ul className="space-y-1 text-sm">
                      {revisao.cadastroVazio.map((v) => (
                        <li key={v.id}>
                          {v.rotulo}{" "}
                          <code className="font-mono text-xs text-muted-foreground">
                            {v.origem_expressao ?? `${v.origem_tabela}.${v.origem_coluna}`}
                          </code>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted-foreground">Nenhuma.</p>
                  )}
                </section>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </TooltipProvider>
  );
}
