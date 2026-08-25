import { AlertTriangle, Info } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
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
import { Textarea } from "@/components/ui/textarea";
import { aceitaResultados, rotuloTipo } from "@/lib/automacao/graph";
import { problemasDoBloco } from "@/lib/automacao/validacao";
import type { ApoioAdvbox } from "@/hooks/useAdvboxApoio";
import type {
  FlowNode,
  FlowNodeConfig,
  FlowOperador,
  FlowOutcome,
  FlowPrioridade,
} from "@/types/automacao";
import { DescricaoComVariaveis } from "./DescricaoComVariaveis";
import { ResultadosEditor } from "./ResultadosEditor";

const SEM_DESTINO = "__sem_destino__";
const SEM_TIPO = "__sem_tipo__";

const OPERADORES: { valor: FlowOperador; rotulo: string }[] = [
  { valor: "igual", rotulo: "é igual a" },
  { valor: "diferente", rotulo: "é diferente de" },
  { valor: "contem", rotulo: "contém" },
  { valor: "nao_contem", rotulo: "não contém" },
  { valor: "preenchido", rotulo: "está preenchido" },
  { valor: "vazio", rotulo: "está vazio" },
];

const CAMPOS_CONDICAO = [
  { valor: "processo.area", rotulo: "Área (grupo de ação)" },
  { valor: "processo.tipo", rotulo: "Tipo de processo" },
  { valor: "processo.fase", rotulo: "Fase atual" },
  { valor: "processo.numero", rotulo: "Número do processo" },
  { valor: "responsavel.nome", rotulo: "Responsável pelo processo" },
  { valor: "cliente.nome", rotulo: "Nome do cliente" },
];

interface Props {
  node: FlowNode | null;
  graph: { nodes: FlowNode[] };
  apoio: ApoioAdvbox;
  erroApoio: string | null;
  onPatchConfig: (patch: Partial<FlowNodeConfig>) => void;
  onPatchNode: (patch: Partial<Pick<FlowNode, "titulo" | "proximo_step_key">>) => void;
  onOutcomes: (outcomes: FlowOutcome[]) => void;
}

export function ConfigPanel({
  node,
  graph,
  apoio,
  erroApoio,
  onPatchConfig,
  onPatchNode,
  onOutcomes,
}: Props) {
  if (!node) {
    return (
      <Card className="h-full">
        <CardContent className="flex h-full items-center justify-center p-6 text-center">
          <p className="text-sm text-muted-foreground">
            Clique em um bloco do desenho para configurar os detalhes dele aqui.
          </p>
        </CardContent>
      </Card>
    );
  }

  const destinos = graph.nodes
    .filter((n) => n.step_key !== node.step_key)
    .map((n) => ({
      step_key: n.step_key,
      rotulo: n.titulo?.trim() || rotuloTipo(n.tipo, n.config.evento),
    }));

  const problemas = problemasDoBloco(node);
  const cfg = node.config;
  const operadorSemValor = ["preenchido", "vazio"].includes(cfg.operador ?? "");

  const SelectDestino = ({
    valor,
    onChange,
    label,
  }: {
    valor: string | null | undefined;
    onChange: (v: string | null) => void;
    label: string;
  }) => (
    <div className="space-y-1">
      <Label className="text-xs">{label}</Label>
      <Select
        value={valor ?? SEM_DESTINO}
        onValueChange={(v) => onChange(v === SEM_DESTINO ? null : v)}
      >
        <SelectTrigger>
          <SelectValue placeholder="Escolha a próxima etapa" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={SEM_DESTINO}>Ainda não definida</SelectItem>
          {destinos.map((d) => (
            <SelectItem key={d.step_key} value={d.step_key}>
              {d.rotulo}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );

  return (
    <Card className="flex h-full flex-col overflow-hidden">
      <CardHeader className="space-y-1 pb-3">
        <Badge variant="secondary" className="w-fit text-[10px]">
          {rotuloTipo(node.tipo, cfg.evento)}
        </Badge>
        <CardTitle className="text-base">Configuração do bloco</CardTitle>
      </CardHeader>

      <CardContent className="flex-1 space-y-4 overflow-y-auto">
        {problemas.length > 0 && (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>
              <ul className="list-inside list-disc space-y-0.5 text-xs">
                {problemas.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        )}

        {/* ───────── Gatilho ───────── */}
        {node.tipo === "gatilho" && (
          <>
            <Alert>
              <Info className="h-4 w-4" />
              <AlertDescription className="text-xs">
                {cfg.evento === "tarefa_concluida"
                  ? "O fluxo começa quando uma tarefa do processo é concluída no ADVBOX."
                  : "O fluxo começa quando um processo novo aparece no ADVBOX e combina com o vínculo escolhido na barra de cima."}
              </AlertDescription>
            </Alert>
            <SelectDestino
              label="Primeira etapa do fluxo"
              valor={node.proximo_step_key}
              onChange={(v) => onPatchNode({ proximo_step_key: v })}
            />
          </>
        )}

        {/* ───────── Criar tarefa ───────── */}
        {node.tipo === "criar_tarefa" && (
          <>
            {erroApoio && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription className="text-xs">
                  Não foi possível carregar as listas do ADVBOX: {erroApoio} Você ainda pode editar
                  os outros campos.
                </AlertDescription>
              </Alert>
            )}

            <div className="space-y-1">
              <Label className="text-xs">Nome da tarefa</Label>
              <Input
                value={node.titulo}
                placeholder="Ex.: Elaborar petição inicial"
                onChange={(e) => onPatchNode({ titulo: e.target.value })}
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Tipo de tarefa no ADVBOX (opcional)</Label>
              <Select
                value={cfg.advbox_task_type_id ? String(cfg.advbox_task_type_id) : SEM_TIPO}
                onValueChange={(v) => {
                  const id = v === SEM_TIPO ? null : Number(v);
                  onPatchConfig({
                    advbox_task_type_id: id,
                    advbox_task_nome: apoio.tiposTarefa.find((t) => t.id === id)?.task ?? null,
                  });
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Escolha um tipo cadastrado no ADVBOX" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={SEM_TIPO}>Sem tipo específico</SelectItem>
                  {apoio.tiposTarefa.map((t) => (
                    <SelectItem key={t.id} value={String(t.id)}>
                      {t.task}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {cfg.papel_template && (
              <p className="rounded-md bg-muted/60 px-2 py-1.5 text-[11px] text-muted-foreground">
                Papel do modelo: <strong>{cfg.papel_template.replace(/_/g, " ")}</strong>. Trocar o
                colaborador aqui não afeta os outros fluxos.
              </p>
            )}

            <div className="space-y-1">

              <Label className="text-xs">Quem fica responsável</Label>
              <Select
                value={cfg.responsavel_modo ?? "colaborador"}
                onValueChange={(v) =>
                  onPatchConfig({
                    responsavel_modo: v as FlowNodeConfig["responsavel_modo"],
                    ...(v === "responsavel_do_processo"
                      ? { responsavel_advbox_user_id: null, responsavel_nome: null }
                      : {}),
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="colaborador">Um colaborador específico</SelectItem>
                  <SelectItem value="responsavel_do_processo">
                    Quem já é responsável pelo processo
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {(cfg.responsavel_modo ?? "colaborador") === "colaborador" && (
              <div className="space-y-1">
                <Label className="text-xs">Colaborador</Label>
                <Select
                  value={
                    cfg.responsavel_advbox_user_id ? String(cfg.responsavel_advbox_user_id) : ""
                  }
                  onValueChange={(v) => {
                    const id = Number(v);
                    onPatchConfig({
                      responsavel_advbox_user_id: id,
                      responsavel_nome: apoio.colaboradores.find((c) => c.id === id)?.name ?? null,
                    });
                  }}
                >
                  <SelectTrigger>
                    <SelectValue
                      placeholder={
                        apoio.colaboradores.length
                          ? "Escolha o colaborador"
                          : "Lista do ADVBOX indisponível"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {apoio.colaboradores.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Prazo interno (dias)</Label>
                <Input
                  type="number"
                  min={1}
                  value={cfg.prazo_interno_dias ?? ""}
                  onChange={(e) =>
                    onPatchConfig({
                      prazo_interno_dias: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Prazo final (dias)</Label>
                <Input
                  type="number"
                  min={1}
                  value={cfg.prazo_final_dias ?? ""}
                  onChange={(e) =>
                    onPatchConfig({
                      prazo_final_dias: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                />
              </div>
            </div>
            <Alert>
              <Info className="h-4 w-4" />
              <AlertDescription className="text-xs">
                O ADVBOX guarda apenas um prazo por tarefa. Vai para lá o{" "}
                <strong>prazo interno</strong>, para a equipe trabalhar com folga. O{" "}
                <strong>prazo final</strong> fica registrado só aqui na Intranet, que é quem avisa
                quando ele se aproxima.
              </AlertDescription>
            </Alert>

            <div className="space-y-1">
              <Label className="text-xs">Limite de repetições desta etapa</Label>
              <Input
                type="number"
                min={1}
                placeholder="Sem limite"
                value={cfg.limite_ciclos ?? ""}
                onChange={(e) =>
                  onPatchConfig({
                    limite_ciclos: e.target.value ? Number(e.target.value) : null,
                  })
                }
              />
              <p className="text-[11px] text-muted-foreground">
                Obrigatório quando esta etapa faz o fluxo voltar atrás (ex.: pedir documento de
                novo). Ao estourar, o fluxo abre a pendência “Limite de repetições atingido”.
              </p>
            </div>


            <div className="space-y-1">
              <Label className="text-xs">Prioridade</Label>
              <Select
                value={cfg.prioridade ?? "normal"}
                onValueChange={(v) => onPatchConfig({ prioridade: v as FlowPrioridade })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="normal">Normal</SelectItem>
                  <SelectItem value="importante">Importante</SelectItem>
                  <SelectItem value="urgente">Urgente</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">
                Usada nos avisos da Intranet. O ADVBOX não tem campo de prioridade na criação de
                tarefas.
              </p>
            </div>

            <DescricaoComVariaveis
              valor={cfg.descricao ?? ""}
              onChange={(v) => onPatchConfig({ descricao: v })}
            />

            <SelectDestino
              label="Próxima etapa (quando não houver resultados)"
              valor={node.proximo_step_key}
              onChange={(v) => onPatchNode({ proximo_step_key: v })}
            />
          </>
        )}

        {/* ───────── Aguardar conclusão ───────── */}
        {node.tipo === "aguardar_conclusao" && (
          <>
            <div className="space-y-1">
              <Label className="text-xs">Nome desta espera</Label>
              <Input
                value={node.titulo}
                placeholder="Ex.: Aguardar conclusão da petição"
                onChange={(e) => onPatchNode({ titulo: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Avisar se passar de quantos dias</Label>
              <Input
                type="number"
                min={1}
                value={cfg.dias_alerta ?? ""}
                onChange={(e) =>
                  onPatchConfig({ dias_alerta: e.target.value ? Number(e.target.value) : null })
                }
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">O que fazer se o prazo estourar</Label>
              <Select
                value={cfg.acao_se_estourar ?? "abrir_excecao"}
                onValueChange={(v) =>
                  onPatchConfig({ acao_se_estourar: v as FlowNodeConfig["acao_se_estourar"] })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="abrir_excecao">Mandar para a lista de pendências</SelectItem>
                  <SelectItem value="notificar_responsavel">Avisar o responsável</SelectItem>
                  <SelectItem value="seguir">Seguir o fluxo mesmo assim</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <SelectDestino
              label="Próxima etapa (quando não houver resultados)"
              valor={node.proximo_step_key}
              onChange={(v) => onPatchNode({ proximo_step_key: v })}
            />
          </>
        )}

        {/* ───────── Condição ───────── */}
        {node.tipo === "condicao" && (
          <>
            <div className="space-y-1">
              <Label className="text-xs">Nome da condição</Label>
              <Input
                value={node.titulo}
                placeholder="Ex.: É processo previdenciário?"
                onChange={(e) => onPatchNode({ titulo: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">O que verificar</Label>
              <Select value={cfg.campo ?? ""} onValueChange={(v) => onPatchConfig({ campo: v })}>
                <SelectTrigger>
                  <SelectValue placeholder="Escolha o dado do processo" />
                </SelectTrigger>
                <SelectContent>
                  {CAMPOS_CONDICAO.map((c) => (
                    <SelectItem key={c.valor} value={c.valor}>
                      {c.rotulo}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Comparação</Label>
              <Select
                value={cfg.operador ?? "igual"}
                onValueChange={(v) => onPatchConfig({ operador: v as FlowOperador })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {OPERADORES.map((o) => (
                    <SelectItem key={o.valor} value={o.valor}>
                      {o.rotulo}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {!operadorSemValor && (
              <div className="space-y-1">
                <Label className="text-xs">Valor</Label>
                <Input
                  value={cfg.valor ?? ""}
                  placeholder="Ex.: PREVIDENCIÁRIO"
                  onChange={(e) => onPatchConfig({ valor: e.target.value })}
                />
              </div>
            )}
            <SelectDestino
              label="Caminho quando for Sim"
              valor={cfg.caminho_verdadeiro}
              onChange={(v) => onPatchConfig({ caminho_verdadeiro: v })}
            />
            <SelectDestino
              label="Caminho quando for Não"
              valor={cfg.caminho_falso}
              onChange={(v) => onPatchConfig({ caminho_falso: v })}
            />
          </>
        )}

        {/* ───────── Ramificação ───────── */}
        {node.tipo === "ramificacao" && (
          <div className="space-y-1">
            <Label className="text-xs">Nome da ramificação</Label>
            <Input
              value={node.titulo}
              placeholder="Ex.: Resultado da análise"
              onChange={(e) => onPatchNode({ titulo: e.target.value })}
            />
          </div>
        )}

        {/* ───────── Encerrar ───────── */}
        {node.tipo === "encerrar" && (
          <>
            <div className="space-y-1">
              <Label className="text-xs">Nome do encerramento</Label>
              <Input
                value={node.titulo}
                placeholder="Ex.: Fluxo concluído"
                onChange={(e) => onPatchNode({ titulo: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Motivo do encerramento</Label>
              <Textarea
                rows={3}
                value={cfg.motivo ?? ""}
                placeholder="Ex.: Petição protocolada e processo distribuído."
                onChange={(e) => onPatchConfig({ motivo: e.target.value })}
              />
            </div>
          </>
        )}

        {aceitaResultados(node.tipo) && (
          <ResultadosEditor
            node={node}
            destinos={destinos}
            onChange={onOutcomes}
            mostrarExemplos={node.tipo !== "ramificacao"}
          />
        )}

        {/* ───────── Quando a IA precisa decidir (Etapa 4) ───────── */}
        {aceitaResultados(node.tipo) && node.outcomes.length > 1 && (
          <div className="space-y-3 rounded-lg border bg-muted/30 p-3">
            <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Quando a IA precisa decidir
            </Label>
            <div className="space-y-1">
              <Label className="text-xs">Exigência de certeza desta etapa</Label>
              <Select
                value={cfg.limiar_confianca == null ? SEM_TIPO : String(cfg.limiar_confianca)}
                onValueChange={(v) =>
                  onPatchConfig({ limiar_confianca: v === SEM_TIPO ? null : Number(v) })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={SEM_TIPO}>Usar o padrão do motor</SelectItem>
                  <SelectItem value="0.6">Mais flexível (60%)</SelectItem>
                  <SelectItem value="0.75">Equilibrado (75%)</SelectItem>
                  <SelectItem value="0.9">Mais rigoroso (90%)</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Abaixo dessa certeza, a etapa vira uma pendência em Exceções para alguém confirmar.
              </p>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Se a IA não decidir</Label>
              <Select
                value={cfg.caminho_padrao ?? SEM_DESTINO}
                onValueChange={(v) => onPatchConfig({ caminho_padrao: v === SEM_DESTINO ? null : v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={SEM_DESTINO}>Abrir pendência em Exceções (recomendado)</SelectItem>
                  {node.outcomes
                    .filter((o) => o.outcome_key)
                    .map((o) => (
                      <SelectItem key={o.outcome_key} value={o.outcome_key}>
                        Seguir “{o.rotulo || o.outcome_key}”
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
