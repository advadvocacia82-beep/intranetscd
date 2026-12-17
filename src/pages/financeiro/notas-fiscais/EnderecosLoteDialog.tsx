/** "Puxar endereços do ADVBox": mostra o que vai mudar em cada cliente do Asaas sem endereço e só grava o que for aprovado. */
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Selo, chamar } from "./comum";

type Item = { customer: string; nome: string | null; cpf_cnpj: string | null; faltando: string[]; situacao: string; mudancas: { campo: string; para: string }[]; motivo: string | null };
const POR_VEZ = 5;

export default function EnderecosLoteDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["nf-enderecos-lote"], staleTime: 0, gcTime: 0, retry: false, refetchOnWindowFocus: false,
    queryFn: () => chamar("asaas-invoices", { action: "enderecos_previa" }),
  });
  const itens: Item[] = data?.itens ?? [];
  const prontos = itens.filter((i) => i.situacao === "pronto");
  const outros = itens.filter((i) => i.situacao !== "pronto");
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [andamento, setAndamento] = useState<{ feitos: number; total: number } | null>(null);
  const [resultado, setResultado] = useState<Record<string, { ok: boolean; motivo?: string }>>({});
  useEffect(() => { setMarcados(new Set((data?.itens ?? []).filter((i: Item) => i.situacao === "pronto").map((i: Item) => i.customer))); }, [data]);

  const alternar = (id: string) => setMarcados((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const aplicar = async () => {
    const ids = prontos.map((i) => i.customer).filter((id) => marcados.has(id) && !resultado[id]?.ok);
    setAndamento({ feitos: 0, total: ids.length });
    const res: Record<string, { ok: boolean; motivo?: string }> = { ...resultado };
    try {
      for (let i = 0; i < ids.length; i += POR_VEZ) {
        const r = await chamar("asaas-invoices", { action: "enderecos_aplicar", customers: ids.slice(i, i + POR_VEZ) });
        for (const x of r?.resultados ?? []) res[x.customer] = { ok: x.ok, motivo: x.motivo };
        setResultado({ ...res }); setAndamento({ feitos: Math.min(i + POR_VEZ, ids.length), total: ids.length });
      }
      const ok = ids.filter((id) => res[id]?.ok).length;
      toast.success(`${ok} cliente(s) atualizado(s) no Asaas${ok < ids.length ? `; ${ids.length - ok} não atualizado(s).` : "."}`);
    } catch (e: any) { toast.error(e.message, { duration: 9000 }); }
    finally { setAndamento(null); qc.invalidateQueries({ queryKey: ["nf-clientes"] }); }
  };
  const aAplicar = prontos.filter((i) => marcados.has(i.customer) && !resultado[i.customer]?.ok).length;

  return (
    <Dialog open onOpenChange={(o) => !o && !andamento && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto text-sm">
        <DialogHeader><DialogTitle>Puxar endereços do ADVBox</DialogTitle>
          <DialogDescription>Clientes do Asaas sem endereço completo. Nada é alterado antes de você aprovar; só os campos vazios do Asaas são preenchidos.</DialogDescription></DialogHeader>

        {isLoading && <p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Comparando os clientes do Asaas com o ADVBox…</p>}
        {error && <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-destructive"><p className="break-words">{(error as Error).message}</p>
          <Button size="sm" variant="outline" className="mt-2" onClick={() => refetch()}>Tentar novamente</Button></div>}
        {data && itens.length === 0 && <p className="text-muted-foreground">Todos os clientes do Asaas já estão com o endereço completo.</p>}

        {prontos.length > 0 && (
          <section className="space-y-2">
            <h3 className="font-medium">Prontos para atualizar ({prontos.length}) — CPF/CNPJ igual e endereço completo no ADVBox</h3>
            <ul className="divide-y rounded-xl border">
              {prontos.map((i) => {
                const r = resultado[i.customer];
                return (
                  <li key={i.customer} className="flex items-start gap-2 p-2.5">
                    <Checkbox className="mt-0.5" aria-label={`Atualizar ${i.nome ?? "cliente"}`} checked={marcados.has(i.customer)} disabled={!!andamento || r?.ok} onCheckedChange={() => alternar(i.customer)} />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium break-words">{i.nome ?? "Cliente sem nome"} <span className="font-normal text-muted-foreground">· {i.cpf_cnpj}</span></p>
                      <p className="text-xs text-muted-foreground break-words">Vai preencher: {i.mudancas.map((m) => `${m.campo}: ${m.para}`).join(" · ")}</p>
                      {r && !r.ok && <p className="text-xs text-destructive break-words">{r.motivo}</p>}
                    </div>
                    {r?.ok && <Selo cor="verde">Atualizado</Selo>}{r && !r.ok && <Selo cor="vermelho">Não atualizado</Selo>}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        {outros.length > 0 && (
          <section className="space-y-2">
            <h3 className="font-medium">Precisam ser completados um a um ({outros.length})</h3>
            <p className="text-xs text-muted-foreground">Estes não são alterados aqui. O endereço é pedido na hora de emitir a nota do cliente.</p>
            <ul className="divide-y rounded-xl border">
              {outros.map((i) => (
                <li key={i.customer} className="p-2.5">
                  <p className="break-words">{i.nome ?? "Cliente sem nome"} <span className="text-muted-foreground">· {i.cpf_cnpj ?? "sem CPF/CNPJ"}</span></p>
                  <p className="text-xs text-muted-foreground break-words">{i.motivo} · falta no Asaas: {i.faltando.join(", ")}</p>
                </li>
              ))}
            </ul>
          </section>
        )}

        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" disabled={!!andamento} onClick={onClose}>Fechar</Button>
          {prontos.length > 0 && (
            <Button disabled={!!andamento || aAplicar === 0} onClick={aplicar}>
              {andamento && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
              {andamento ? `Atualizando ${andamento.feitos} de ${andamento.total}…` : `Aprovar e atualizar ${aAplicar} cliente(s) no Asaas`}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
