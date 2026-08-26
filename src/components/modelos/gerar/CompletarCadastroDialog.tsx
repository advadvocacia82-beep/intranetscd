import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { TABELA_CLIENTE_COMPL, TABELA_PROCESSO_COMPL } from "@/lib/modelos/resolver";
import type { Formato } from "@/lib/modelos/types";
import { paraData } from "@/lib/modelos/formatar";

export interface CampoComplemento {
  rotulo: string;
  tabela: string;
  coluna: string;
  formato: Formato;
}

interface Props {
  aberto: boolean;
  onFechar: () => void;
  campos: CampoComplemento[];
  clienteId: number | null;
  processoId: number | null;
  /** Valores já gravados, para o formulário abrir preenchido. */
  atuais: Record<string, unknown>;
}

function paraInputData(valor: unknown): string {
  const d = paraData(valor);
  if (!d) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

/**
 * Completa o cadastro sem sair do documento: grava nas tabelas de complemento
 * (`doc_cliente_complemento` / `doc_processo_complemento`) e o motor recalcula.
 * Nada é escrito de volta no ADVBOX — o complemento é a camada da casa.
 */
export default function CompletarCadastroDialog({
  aberto,
  onFechar,
  campos,
  clienteId,
  processoId,
  atuais,
}: Props) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [valores, setValores] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);

  const chaveCampo = (c: CampoComplemento) => `${c.tabela}.${c.coluna}`;

  useEffect(() => {
    if (!aberto) return;
    const iniciais: Record<string, string> = {};
    for (const c of campos) {
      const bruto = atuais[chaveCampo(c)];
      iniciais[chaveCampo(c)] =
        c.formato === "data" ? paraInputData(bruto) : bruto == null ? "" : String(bruto);
    }
    setValores(iniciais);
  }, [aberto, campos, atuais]);

  const grupos = useMemo(() => {
    const porTabela = new Map<string, CampoComplemento[]>();
    for (const c of campos) {
      const lista = porTabela.get(c.tabela) ?? [];
      lista.push(c);
      porTabela.set(c.tabela, lista);
    }
    return [...porTabela.entries()];
  }, [campos]);

  const salvar = async () => {
    setSalvando(true);
    try {
      const porTabela = new Map<string, Record<string, string | null>>();
      for (const c of campos) {
        const valor = (valores[chaveCampo(c)] ?? "").trim();
        const linha = porTabela.get(c.tabela) ?? {};
        linha[c.coluna] = valor === "" ? null : valor;
        porTabela.set(c.tabela, linha);
      }

      for (const [tabela, linha] of porTabela) {
        const temAlgo = Object.values(linha).some((v) => v !== null);
        if (!temAlgo) continue;

        if (tabela === TABELA_CLIENTE_COMPL) {
          if (!clienteId) throw new Error("Escolha um cliente antes de completar o cadastro.");
          const { error } = await supabase
            .from("doc_cliente_complemento")
            .upsert(
              { advbox_client_id: clienteId, ...linha, atualizado_por: user?.id ?? null } as any,
              { onConflict: "advbox_client_id" }
            );
          if (error) throw error;
        } else if (tabela === TABELA_PROCESSO_COMPL) {
          if (!processoId) throw new Error("Escolha um processo antes de completar o cadastro.");
          const { error } = await supabase
            .from("doc_processo_complemento")
            .upsert(
              { advbox_lawsuit_id: processoId, ...linha, atualizado_por: user?.id ?? null } as any,
              { onConflict: "advbox_lawsuit_id" }
            );
          if (error) throw error;
        }
      }

      await queryClient.invalidateQueries({ queryKey: ["gerar-contexto"] });
      toast.success("Cadastro completado. O documento foi recalculado.");
      onFechar();
    } catch (e) {
      toast.error("Não foi possível salvar", { description: (e as Error).message });
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Dialog open={aberto} onOpenChange={(v) => !v && onFechar()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Completar cadastro</DialogTitle>
          <DialogDescription>
            Estes campos faltam no cadastro e o documento precisa deles. O que você gravar aqui vale
            para todos os próximos documentos deste cliente ou processo.
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="max-h-[55vh] pr-3">
          <div className="space-y-5">
            {grupos.map(([tabela, lista]) => (
              <div key={tabela} className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {tabela === TABELA_CLIENTE_COMPL ? "Dados do cliente" : "Dados do processo"}
                </p>
                {lista.map((campo) => {
                  const id = chaveCampo(campo);
                  return (
                    <div key={id} className="space-y-1.5">
                      <Label htmlFor={id} className="text-sm">
                        {campo.rotulo}
                      </Label>
                      {campo.formato === "bloco" ? (
                        <Textarea
                          id={id}
                          rows={4}
                          value={valores[id] ?? ""}
                          onChange={(e) => setValores((v) => ({ ...v, [id]: e.target.value }))}
                        />
                      ) : (
                        <Input
                          id={id}
                          type={campo.formato === "data" ? "date" : "text"}
                          value={valores[id] ?? ""}
                          onChange={(e) => setValores((v) => ({ ...v, [id]: e.target.value }))}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
            {campos.length === 0 && (
              <p className="text-sm text-muted-foreground">
                Nenhuma pendência de cadastro para completar.
              </p>
            )}
          </div>
        </ScrollArea>

        <DialogFooter>
          <Button variant="outline" onClick={onFechar} disabled={salvando}>
            Cancelar
          </Button>
          <Button onClick={salvar} disabled={salvando || campos.length === 0}>
            {salvando ? (
              <Loader2 className="mr-2 size-4 animate-spin" />
            ) : (
              <Save className="mr-2 size-4" />
            )}
            Salvar no cadastro
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
