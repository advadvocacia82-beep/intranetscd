import { useMemo, useState } from "react";
import { Download, Loader2, Search, Type } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useDocConfigGlobal } from "@/hooks/useDocConfigGlobal";
import { useSalvarFormatacao, useVariaveisMapa } from "@/hooks/useDocVariaveisMapa";
import { GRUPOS_ORDEM, GRUPOS_ROTULO } from "@/lib/modelos/tabelas";
import { normalizarRotulo } from "@/lib/modelos/normalizar";
import type { Caixa, PapelDocumento, Variavel } from "@/lib/modelos/types";

const SEM_PAPEL = "__nenhum__";

const CAIXAS: { valor: Caixa; rotulo: string }[] = [
  { valor: "nenhuma", rotulo: "como está" },
  { valor: "maiuscula", rotulo: "MAIÚSCULA" },
  { valor: "minuscula", rotulo: "minúscula" },
  { valor: "titulo", rotulo: "Título" },
];

const PAPEIS: PapelDocumento[] = [
  "outorgante",
  "outorgado",
  "contratante",
  "contratado",
  "requerente",
  "requerido",
  "autor",
  "reu",
  "exequente",
  "executado",
  "inventariante",
  "representante",
  "representado",
  "advogado",
  "sociedade",
];

/**
 * Catálogo de formatação: quem decide o negrito, a caixa, o prefixo/sufixo, o
 * valor padrão e o papel de cada variável. Antes isso era adivinhado por um
 * regex no nome da variável; agora é dado explícito, editado aqui.
 */
export default function CatalogoFormatacao() {
  const { toast } = useToast();
  const { data: variaveis, isLoading } = useVariaveisMapa();
  const salvar = useSalvarFormatacao();
  const { config, salvar: salvarConfig } = useDocConfigGlobal();
  const [busca, setBusca] = useState("");
  const [baixando, setBaixando] = useState(false);

  /**
   * Backup administrativo: todos os modelos ativos em JSON, do jeito que estão
   * no banco. Rede de segurança antes de mexer em formatação — o histórico de
   * versões do modelo continua sendo gravado automaticamente a cada alteração.
   */
  const baixarBackup = async () => {
    setBaixando(true);
    try {
      const { data, error } = await supabase
        .from("doc_templates")
        .select("*")
        .is("deleted_at", null)
        .order("nome");
      if (error) throw error;
      const arquivo = new Blob([JSON.stringify(data ?? [], null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(arquivo);
      const link = document.createElement("a");
      link.href = url;
      link.download = `backup-modelos-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      toast({ title: "Backup gerado", description: `${(data ?? []).length} modelos exportados.` });
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Não foi possível gerar o backup",
        description: e instanceof Error ? e.message : undefined,
      });
    } finally {
      setBaixando(false);
    }
  };

  const filtradas = useMemo(() => {
    const termo = normalizarRotulo(busca.trim());
    const lista = variaveis ?? [];
    if (!termo) return lista;
    return lista.filter(
      (v) =>
        v.rotulo_norm.includes(termo) ||
        normalizarRotulo(v.chave).includes(termo) ||
        normalizarRotulo(v.grupo).includes(termo)
    );
  }, [variaveis, busca]);

  const porGrupo = useMemo(() => {
    const mapa = new Map<string, Variavel[]>();
    for (const v of filtradas) {
      const lista = mapa.get(v.grupo) ?? [];
      lista.push(v);
      mapa.set(v.grupo, lista);
    }
    return mapa;
  }, [filtradas]);

  const aplicar = (v: Variavel, campos: Record<string, unknown>, descricao: string) => {
    salvar.mutate(
      { id: v.id, ...campos },
      {
        onSuccess: () => toast({ title: v.rotulo, description: descricao }),
        onError: (e: Error) =>
          toast({ variant: "destructive", title: "Erro ao salvar", description: e?.message }),
      }
    );
  };

  const emNegrito = (variaveis ?? []).filter((v) => v.negrito).length;
  const grupos: string[] = GRUPOS_ORDEM.filter((g) => porGrupo.has(g));
  const extras = [...porGrupo.keys()].filter((g) => !grupos.includes(g));

  return (
    <Card className="rounded-2xl">
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Type size={18} /> Formatação das variáveis
          </CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={baixarBackup} disabled={baixando}>
              {baixando ? (
                <Loader2 size={14} className="mr-2 animate-spin" />
              ) : (
                <Download size={14} className="mr-2" />
              )}
              Backup dos modelos (JSON)
            </Button>
          <div className="flex items-center gap-2 rounded-xl border px-3 py-2">
            <Switch
              id="formatacao-v2"
              checked={config?.formatacao_v2 === true}
              onCheckedChange={(v) => {
                if (!config) return;
                salvarConfig.mutate({ ...config, formatacao_v2: v });
              }}
            />
            <Label htmlFor="formatacao-v2" className="text-xs font-medium">
              Usar catálogo de formatação nos documentos
            </Label>
          </div>
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          {(variaveis ?? []).length} variáveis no catálogo · {emNegrito} saem em negrito. O negrito do
          documento vem daqui — nunca de adivinhação pelo nome da variável. A ocorrência dentro de um
          modelo pode sobrescrever pela pílula, no editor.
        </p>
        <div className="relative max-w-sm">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar variável, chave ou grupo"
            className="pl-8"
          />
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <Accordion type="multiple" defaultValue={["cliente"]} className="space-y-2">
            {[...grupos, ...extras].map((grupo) => {
              const lista = porGrupo.get(grupo)!;
              return (
                <AccordionItem key={grupo} value={grupo} className="rounded-xl border px-3">
                  <AccordionTrigger className="hover:no-underline">
                    <span className="flex items-center gap-3">
                      <span className="font-semibold">{GRUPOS_ROTULO[grupo] ?? grupo}</span>
                      <span className="text-xs font-normal text-muted-foreground">
                        {lista.filter((v) => v.negrito).length} em negrito de {lista.length}
                      </span>
                    </span>
                  </AccordionTrigger>
                  <AccordionContent>
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="min-w-[240px]">Variável</TableHead>
                            <TableHead>Negrito</TableHead>
                            <TableHead className="min-w-[150px]">Caixa</TableHead>
                            <TableHead className="min-w-[110px]">Prefixo</TableHead>
                            <TableHead className="min-w-[110px]">Sufixo</TableHead>
                            <TableHead className="min-w-[150px]">Valor padrão</TableHead>
                            <TableHead>Obrigatória</TableHead>
                            <TableHead className="min-w-[160px]">Papel</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {lista.map((v) => (
                            <TableRow key={v.id}>
                              <TableCell className="align-top">
                                <p className="font-medium">{v.rotulo}</p>
                                <div className="mt-1 flex flex-wrap items-center gap-1">
                                  <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">
                                    {v.chave}
                                  </code>
                                  <Badge variant="outline" className="text-[10px] font-normal">
                                    {v.formato}
                                  </Badge>
                                  {v.origem_tabela && v.origem_coluna && (
                                    <span className="font-mono text-[10px] text-muted-foreground">
                                      {v.origem_tabela}.{v.origem_coluna}
                                    </span>
                                  )}
                                </div>
                              </TableCell>

                              <TableCell className="align-top">
                                <Switch
                                  checked={v.negrito}
                                  aria-label={`Negrito em ${v.rotulo}`}
                                  onCheckedChange={(marcado) =>
                                    aplicar(
                                      v,
                                      { negrito: marcado },
                                      marcado ? "sai em negrito" : "sai sem negrito"
                                    )
                                  }
                                />
                              </TableCell>

                              <TableCell className="align-top">
                                <Select
                                  value={v.caixa}
                                  onValueChange={(caixa) =>
                                    aplicar(v, { caixa: caixa as Caixa }, `caixa: ${caixa}`)
                                  }
                                >
                                  <SelectTrigger className="h-8 text-xs">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {CAIXAS.map((c) => (
                                      <SelectItem key={c.valor} value={c.valor}>
                                        {c.rotulo}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </TableCell>

                              <TableCell className="align-top">
                                <CampoTexto
                                  valor={v.prefixo ?? ""}
                                  aria-label={`Prefixo de ${v.rotulo}`}
                                  onConfirmar={(texto) =>
                                    aplicar(v, { prefixo: texto || null }, "prefixo salvo")
                                  }
                                />
                              </TableCell>
                              <TableCell className="align-top">
                                <CampoTexto
                                  valor={v.sufixo ?? ""}
                                  aria-label={`Sufixo de ${v.rotulo}`}
                                  onConfirmar={(texto) =>
                                    aplicar(v, { sufixo: texto || null }, "sufixo salvo")
                                  }
                                />
                              </TableCell>
                              <TableCell className="align-top">
                                <CampoTexto
                                  valor={v.fallback ?? ""}
                                  aria-label={`Valor padrão de ${v.rotulo}`}
                                  onConfirmar={(texto) =>
                                    aplicar(v, { fallback: texto || null }, "valor padrão salvo")
                                  }
                                />
                              </TableCell>

                              <TableCell className="align-top">
                                <Switch
                                  checked={v.obrigatoria}
                                  aria-label={`Obrigatória: ${v.rotulo}`}
                                  onCheckedChange={(marcado) =>
                                    aplicar(
                                      v,
                                      { obrigatoria: marcado },
                                      marcado ? "marcada como obrigatória" : "deixou de ser obrigatória"
                                    )
                                  }
                                />
                              </TableCell>

                              <TableCell className="align-top">
                                <Select
                                  value={v.papel ?? SEM_PAPEL}
                                  onValueChange={(papel) =>
                                    aplicar(
                                      v,
                                      { papel: papel === SEM_PAPEL ? null : (papel as PapelDocumento) },
                                      papel === SEM_PAPEL ? "sem papel" : `papel: ${papel}`
                                    )
                                  }
                                >
                                  <SelectTrigger className="h-8 text-xs">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value={SEM_PAPEL}>— nenhum —</SelectItem>
                                    {PAPEIS.map((p) => (
                                      <SelectItem key={p} value={p}>
                                        {p}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </AccordionContent>
                </AccordionItem>
              );
            })}
          </Accordion>
        )}
      </CardContent>
    </Card>
  );
}

/** Campo que só grava ao sair do foco ou no Enter — evita salvar por tecla. */
function CampoTexto({
  valor,
  onConfirmar,
  ...resto
}: {
  valor: string;
  onConfirmar: (texto: string) => void;
} & React.ComponentProps<typeof Input>) {
  const [texto, setTexto] = useState(valor);
  const [tocado, setTocado] = useState(false);
  const atual = tocado ? texto : valor;

  return (
    <Input
      {...resto}
      value={atual}
      className="h-8 text-xs"
      onChange={(e) => {
        setTocado(true);
        setTexto(e.target.value);
      }}
      onBlur={() => {
        if (!tocado || texto === valor) return;
        setTocado(false);
        onConfirmar(texto.trim());
      }}
      onKeyDown={(e) => {
        if (e.key !== "Enter") return;
        e.currentTarget.blur();
      }}
    />
  );
}
