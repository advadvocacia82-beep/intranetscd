import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  FileText,
  Loader2,
  PencilLine,
  Settings2,
  User,
  UserCog,
  Wand2,
  ChevronDown,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ClienteCombobox, ProcessoCombobox } from "./SeletoresCadastro";
import type {
  AdvogadoResumo,
  ClienteResumo,
  ProcessoResumo,
} from "@/hooks/useContextoPreenchimento";
import { formatarMoedaExtenso, paraNumero } from "@/lib/modelos/formatar";
import { normalizarRotulo } from "@/lib/modelos/normalizar";
import type { Formato, Pendencia } from "@/lib/modelos/types";
import { cn } from "@/lib/utils";

export interface CampoManual {
  rotulo: string;
  formato: Formato;
  chave: string | null;
  /** false quando o rótulo não existe no catálogo (variável desconhecida). */
  conhecida: boolean;
}

interface Props {
  cliente: ClienteResumo | null;
  onCliente: (c: ClienteResumo | null) => void;
  processo: ProcessoResumo | null;
  onProcesso: (p: ProcessoResumo | null) => void;
  usuarioId: string | null;
  onUsuario: (id: string) => void;
  advogados: AdvogadoResumo[];
  camposManuais: CampoManual[];
  valores: Record<string, string>;
  onValores: (proximo: Record<string, string>) => void;
  pendencias: Pendencia[];
  podeCompletar: boolean;
  onCompletarCadastro: () => void;
  onIrPara: (rotulo: string) => void;
  isAdmin: boolean;
  carregando: boolean;
}

/** Máscara de moeda pt-BR conforme a advogada digita (centavos à direita). */
function mascaraMoeda(valor: string): string {
  const digitos = valor.replace(/\D/g, "").slice(0, 15);
  if (!digitos) return "";
  const numero = Number(digitos) / 100;
  return numero.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function mascaraData(valor: string): string {
  const d = valor.replace(/\D/g, "").slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

/**
 * Casa "Valor X" com "Valor por Extenso de X": digitar o número escreve o
 * extenso sozinho, que é onde a procuração costuma sair errada.
 */
function resto(rotulo: string, prefixos: string[]): string | null {
  let norm = normalizarRotulo(rotulo);
  for (const p of prefixos) {
    if (norm.startsWith(p)) {
      norm = norm.slice(p.length);
      return norm.replace(/^(do|da|de|dos|das)\s+/, "").trim();
    }
  }
  return null;
}

export function paresMoedaExtenso(campos: CampoManual[]): Map<string, string> {
  const extensos = campos.filter((c) => c.formato === "moeda_extenso");
  const pares = new Map<string, string>();
  for (const moeda of campos.filter((c) => c.formato === "moeda")) {
    const chaveMoeda = resto(moeda.rotulo, ["valor "]);
    if (!chaveMoeda) continue;
    const par = extensos.find((e) => {
      const chaveExtenso = resto(e.rotulo, ["valor por extenso ", "valor em extenso "]);
      return chaveExtenso !== null && chaveExtenso === chaveMoeda;
    });
    if (par) pares.set(moeda.rotulo, par.rotulo);
  }
  return pares;
}

const MOTIVOS_SEM_MAPA = new Set(["sem_mapeamento", "desconhecida"]);

export default function PainelPreenchimento({
  cliente,
  onCliente,
  processo,
  onProcesso,
  usuarioId,
  onUsuario,
  advogados,
  camposManuais,
  valores,
  onValores,
  pendencias,
  podeCompletar,
  onCompletarCadastro,
  onIrPara,
  isAdmin,
  carregando,
}: Props) {
  const pares = useMemo(() => paresMoedaExtenso(camposManuais), [camposManuais]);
  const [recolhido, setRecolhido] = useState(false);

  const semMapeamento = pendencias.filter((p) => MOTIVOS_SEM_MAPA.has(p.motivo));
  const cadastroIncompleto = pendencias.filter((p) => p.motivo === "sem_dado");
  const manuaisVazios = pendencias.filter((p) => p.motivo === "manual");

  const definir = (rotulo: string, valor: string, formato: Formato) => {
    const proximo = { ...valores, [rotulo]: valor };
    if (formato === "moeda") {
      const extenso = pares.get(rotulo);
      if (extenso) {
        const n = paraNumero(valor);
        proximo[extenso] = n === null ? "" : formatarMoedaExtenso(valor);
      }
    }
    onValores(proximo);
  };

  return (
    <aside className="order-first w-full shrink-0 rounded-2xl border bg-card xl:order-none xl:sticky xl:top-[5.5rem] xl:w-[370px]">
      <div className="flex items-center gap-2 border-b px-4 py-3">
        <Wand2 className="size-4 text-primary" />
        <h2 className="text-sm font-semibold">Preenchimento automático</h2>
        {carregando && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto h-7 px-2 text-xs xl:hidden"
          onClick={() => setRecolhido((v) => !v)}
        >
          {recolhido ? "Mostrar" : "Recolher"}
          <ChevronDown
            className={cn("ml-1 size-3.5 transition-transform", recolhido && "-rotate-90")}
          />
        </Button>
      </div>

      <ScrollArea className={cn("max-h-[19rem] xl:max-h-[calc(100vh-16rem)]", recolhido && "hidden xl:block")}>
        <div className="space-y-6 p-4">
          {/* --------------------------------------------------- Cadastros */}
          <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-1">
            <div className="space-y-1.5">
              <Label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <User className="size-3.5" /> Cliente
              </Label>
              <ClienteCombobox selecionado={cliente} onSelecionar={onCliente} />
            </div>

            <div className="space-y-1.5">
              <Label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <FileText className="size-3.5" /> Processo
              </Label>
              <ProcessoCombobox
                clienteId={cliente?.advbox_id ?? null}
                selecionado={processo}
                onSelecionar={onProcesso}
              />
            </div>

            <div className="space-y-1.5">
              <Label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <UserCog className="size-3.5" /> Usuário que assina
              </Label>
              <Select value={usuarioId ?? undefined} onValueChange={onUsuario}>
                <SelectTrigger>
                  <SelectValue placeholder="Escolher advogado" />
                </SelectTrigger>
                <SelectContent>
                  {advogados.map((a) => (
                    <SelectItem key={a.user_id} value={a.user_id}>
                      {a.full_name || "Sem nome"}
                      {a.oab ? ` — OAB ${a.oab}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <p className="flex items-start gap-1.5 rounded-xl bg-muted/60 p-2.5 text-xs text-muted-foreground sm:col-span-3 xl:col-span-1">
              <Building2 className="mt-0.5 size-3.5 shrink-0" />
              Dados do escritório entram automaticamente da identidade cadastrada.
            </p>
          </div>

          {/* ---------------------------------------------- Campos manuais */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <PencilLine className="size-3.5 text-muted-foreground" />
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Campos manuais
              </h3>
              {camposManuais.length > 0 && (
                <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">
                  {camposManuais.length}
                </Badge>
              )}
            </div>

            {camposManuais.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Este modelo não pede nenhum campo digitado à mão.
              </p>
            ) : (
              camposManuais.map((campo) => {
                const valor = valores[campo.rotulo] ?? "";
                const vazio = !valor.trim();
                const geradoAuto = [...pares.values()].includes(campo.rotulo);
                return (
                  <div key={campo.rotulo} className="space-y-1.5">
                    <Label
                      htmlFor={`manual-${campo.rotulo}`}
                      className="flex items-center gap-1.5 text-sm"
                    >
                      <span className="min-w-0 flex-1">{campo.rotulo}</span>
                      {!campo.conhecida && (
                        <Badge variant="destructive" className="h-4 px-1 text-[10px]">
                          fora do catálogo
                        </Badge>
                      )}
                      {vazio && campo.conhecida && (
                        <Badge variant="outline" className="h-4 px-1 text-[10px]">
                          em branco
                        </Badge>
                      )}
                    </Label>
                    {campo.formato === "bloco" || campo.formato === "moeda_extenso" ? (
                      <Textarea
                        id={`manual-${campo.rotulo}`}
                        rows={campo.formato === "bloco" ? 4 : 2}
                        value={valor}
                        placeholder={geradoAuto ? "Preenchido a partir do valor numérico" : undefined}
                        onChange={(e) => definir(campo.rotulo, e.target.value, campo.formato)}
                        className={cn(vazio && "border-amber-300")}
                      />
                    ) : (
                      <Input
                        id={`manual-${campo.rotulo}`}
                        value={valor}
                        inputMode={
                          campo.formato === "moeda" || campo.formato === "numero"
                            ? "decimal"
                            : undefined
                        }
                        placeholder={
                          campo.formato === "moeda"
                            ? "0,00"
                            : campo.formato === "data"
                              ? "dd/mm/aaaa"
                              : undefined
                        }
                        onChange={(e) => {
                          const bruto = e.target.value;
                          const tratado =
                            campo.formato === "moeda"
                              ? mascaraMoeda(bruto)
                              : campo.formato === "data"
                                ? mascaraData(bruto)
                                : bruto;
                          definir(campo.rotulo, tratado, campo.formato);
                        }}
                        className={cn(vazio && "border-amber-300")}
                      />
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* -------------------------------------------------- Pendências */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="size-3.5 text-amber-500" />
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Pendências
              </h3>
              <Badge
                variant={pendencias.length ? "destructive" : "secondary"}
                className="h-5 px-1.5 text-[10px]"
              >
                {pendencias.length}
              </Badge>
            </div>

            {pendencias.length === 0 && (
              <p className="rounded-xl bg-emerald-500/10 p-2.5 text-xs text-emerald-700 dark:text-emerald-400">
                Documento completo: nenhuma variável ficou em branco.
              </p>
            )}

            {cadastroIncompleto.length > 0 && (
              <div className="space-y-2 rounded-xl border border-amber-300/60 bg-amber-500/5 p-3">
                <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                  Cadastro incompleto ({cadastroIncompleto.length})
                </p>
                <ul className="space-y-1">
                  {cadastroIncompleto.map((p) => (
                    <li key={p.rotulo}>
                      <button
                        type="button"
                        onClick={() => onIrPara(p.rotulo)}
                        className="flex w-full items-center gap-1 text-left text-xs text-muted-foreground hover:text-foreground hover:underline"
                      >
                        <ArrowRight className="size-3 shrink-0" />
                        {p.rotulo}
                      </button>
                    </li>
                  ))}
                </ul>
                <Button
                  size="sm"
                  variant="outline"
                  className="w-full"
                  onClick={onCompletarCadastro}
                  disabled={!podeCompletar}
                >
                  Completar cadastro
                </Button>
                {!podeCompletar && (
                  <p className="text-[11px] text-muted-foreground">
                    Escolha o cliente (e o processo, se o campo for dele) para completar.
                  </p>
                )}
              </div>
            )}

            {manuaisVazios.length > 0 && (
              <div className="space-y-1 rounded-xl border bg-muted/40 p-3">
                <p className="text-xs font-semibold">Campos manuais em branco ({manuaisVazios.length})</p>
                <ul className="space-y-1">
                  {manuaisVazios.map((p) => (
                    <li key={p.rotulo}>
                      <button
                        type="button"
                        onClick={() => onIrPara(p.rotulo)}
                        className="flex w-full items-center gap-1 text-left text-xs text-muted-foreground hover:text-foreground hover:underline"
                      >
                        <ArrowRight className="size-3 shrink-0" />
                        {p.rotulo}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {semMapeamento.length > 0 && (
              <div className="space-y-2 rounded-xl border border-destructive/40 bg-destructive/5 p-3">
                <p className="text-xs font-semibold text-destructive">
                  Sem mapeamento ({semMapeamento.length})
                </p>
                <ul className="space-y-1">
                  {semMapeamento.map((p) => (
                    <li key={`${p.rotulo}-${p.motivo}`}>
                      <button
                        type="button"
                        onClick={() => onIrPara(p.rotulo)}
                        className="flex w-full items-center gap-1 text-left text-xs text-muted-foreground hover:text-foreground hover:underline"
                      >
                        <ArrowRight className="size-3 shrink-0" />
                        {p.rotulo}
                      </button>
                    </li>
                  ))}
                </ul>
                {isAdmin ? (
                  <Button asChild size="sm" variant="outline" className="w-full">
                    <Link to="/modelos/variaveis">
                      <Settings2 className="mr-2 size-3.5" />
                      Abrir gestor de variáveis
                    </Link>
                  </Button>
                ) : (
                  <p className="text-[11px] text-muted-foreground">
                    Peça ao gestor do módulo para mapear estas variáveis. Você pode digitar o valor
                    nos campos manuais acima.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </ScrollArea>
    </aside>
  );
}
