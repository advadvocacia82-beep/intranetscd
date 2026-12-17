/**
 * Endereço do cliente que a intranet NÃO conseguiu completar sozinha (CPF/CNPJ fora do ADVBox ou ADVBox sem o endereço).
 * Quando dá, o endereço é completado na emissão sem passar por aqui. Este quadro só permite digitar o que falta;
 * grava no Asaas apenas os campos vazios de lá.
 */
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, MapPin } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { fetchAddressByCEP } from "@/lib/cep";
import { ENDERECO_VAZIO, SEM_NUMERO, cep8, formatarCep, type Endereco } from "../../../../supabase/functions/_shared/nfse-endereco-regras";
import { chamar } from "./comum";

const juntar = (atual: Endereco, novo?: Partial<Endereco> | null): Endereco => {
  const r = { ...ENDERECO_VAZIO };
  for (const k of Object.keys(r) as (keyof Endereco)[]) r[k] = atual[k] || String(novo?.[k] ?? "");
  return r;
};

export function EnderecoPendente({ customer, notaId, onSalvo }: { customer: string; notaId?: string | null; onSalvo: () => void }) {
  const qc = useQueryClient();
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["nf-endereco", customer], staleTime: 0, gcTime: 0, retry: false, refetchOnWindowFocus: false,
    queryFn: () => chamar("asaas-invoices", { action: "endereco_buscar", customer }),
  });
  const [form, setForm] = useState<Endereco>(ENDERECO_VAZIO);
  const [base, setBase] = useState<Endereco | null>(null); // o que o ADVBox tinha (para saber se foi completado na tela)
  const [buscandoCep, setBuscandoCep] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const atual: Endereco = data?.atual ?? ENDERECO_VAZIO;

  useEffect(() => {
    if (!data) return;
    const inicial = data.situacao === "encontrado" ? juntar(data.atual, data.sugestao) : juntar(data.atual, null);
    setForm(inicial); setBase(data.situacao === "encontrado" ? inicial : null);
  }, [data]);

  const mudar = (k: keyof Endereco, v: string) => setForm((f) => ({ ...f, [k]: v }));

  // Busca pelo CEP: preenche só o que está em branco e define a cidade/UF.
  const cep = cep8(form.cep);
  useEffect(() => {
    if (!cep || atual.cep) return;
    let vivo = true; setBuscandoCep(true);
    void fetchAddressByCEP(cep).then((a) => {
      if (!vivo) return;
      if (a) setForm((f) => ({ ...f, logradouro: f.logradouro || a.address || "", bairro: f.bairro || a.neighborhood || "", cidade: atual.cidade || a.city || f.cidade, uf: atual.uf || a.state || f.uf }));
    }).finally(() => vivo && setBuscandoCep(false));
    return () => { vivo = false; };
  }, [cep, atual.cep, atual.cidade, atual.uf]);

  // Parte do endereço veio do ADVBox (CPF/CNPJ igual) e o resto foi digitado aqui.
  const doAdvbox = data?.situacao === "encontrado" && !!base && Object.values(base).some((v) => String(v ?? "").trim());
  const pronto = !!form.logradouro.trim() && !!form.numero.trim() && !!form.bairro.trim() && !!cep;
  const ajustado = useMemo(() => !!base && (Object.keys(base) as (keyof Endereco)[]).some((k) => (base[k] ?? "").trim() !== (form[k] ?? "").trim()), [base, form]);

  const salvar = async () => {
    setSalvando(true);
    try {
      const r = await chamar("asaas-invoices", {
        action: "endereco_salvar", customer, endereco: { ...form, cep }, origem: doAdvbox ? "advbox" : "digitado",
        advbox_id: doAdvbox ? data.advbox.id : null, ajustado: doAdvbox && ajustado, nota_id: notaId ?? null,
      });
      toast.success(r?.alterou === false ? "O endereço já estava completo no Asaas." : "Endereço atualizado no Asaas.");
      qc.invalidateQueries({ queryKey: ["nf-clientes"] });
      onSalvo();
    } catch (e: any) { toast.error(e.message, { duration: 9000 }); } finally { setSalvando(false); }
  };

  if (isLoading || isFetching) return <p className="flex items-center gap-2 rounded-lg border p-2.5 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Conferindo o endereço deste cliente…</p>;
  if (error || !data) return (
    <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-2.5">
      <p className="font-medium text-destructive">Não foi possível buscar o endereço.</p><p className="break-words">{(error as Error)?.message}</p>
      <Button size="sm" variant="outline" className="mt-2" onClick={() => refetch()}>Tentar novamente</Button>
    </div>
  );
  if (data.situacao === "completo") return (
    <div className="rounded-lg border p-2.5"><p>O endereço deste cliente já está completo no Asaas.</p>
      <Button size="sm" variant="outline" className="mt-2" onClick={onSalvo}>Conferir de novo</Button></div>
  );

  const campo = (k: keyof Endereco, rotulo: string, extra?: { placeholder?: string; className?: string }) => (
    <div className={extra?.className}>
      <Label htmlFor={`end-${k}`} className="text-xs">{rotulo}{atual[k] ? <span className="font-normal text-muted-foreground"> · já está no Asaas</span> : null}</Label>
      <Input id={`end-${k}`} value={form[k]} disabled={!!atual[k] || salvando} placeholder={extra?.placeholder} onChange={(e) => mudar(k, e.target.value)} />
    </div>
  );

  return (
    <div className="space-y-3 rounded-lg border border-primary/40 bg-primary/5 p-3" data-testid="endereco-pendente">
      <div>
        <p className="flex items-center gap-1.5 font-medium"><MapPin className="h-4 w-4" />
          Não foi possível completar o endereço sozinho</p>
        <p className="text-xs">{data.detalhe ?? "O CPF/CNPJ do cliente não foi encontrado no ADVBox."}</p>
        <p className="text-xs text-muted-foreground">Falta no Asaas: {data.faltando.join(", ")}. Digite o que falta; só os campos vazios do Asaas são preenchidos e o que já está lá não muda.</p>
      </div>

      <>
        <div className="grid grid-cols-6 gap-2">
          <div className="col-span-6 sm:col-span-2">
            <Label htmlFor="end-cep" className="text-xs">CEP{atual.cep ? <span className="font-normal text-muted-foreground"> · já está no Asaas</span> : null}</Label>
            <Input id="end-cep" inputMode="numeric" maxLength={9} value={formatarCep(form.cep) || form.cep} disabled={!!atual.cep || salvando} placeholder="00000-000"
              onChange={(e) => mudar("cep", e.target.value.replace(/\D/g, "").slice(0, 8))} />
            {buscandoCep && <p className="mt-0.5 text-[11px] text-muted-foreground">Buscando o endereço pelo CEP…</p>}
            {!!form.cep && !cep && <p className="mt-0.5 text-[11px] text-destructive">O CEP precisa ter 8 dígitos.</p>}
          </div>
          {campo("logradouro", "Logradouro", { className: "col-span-6 sm:col-span-4", placeholder: "Rua, avenida, travessa…" })}
          <div className="col-span-3 sm:col-span-2">
            <Label htmlFor="end-numero" className="text-xs">Número{atual.numero ? <span className="font-normal text-muted-foreground"> · já está no Asaas</span> : null}</Label>
            <div className="flex gap-1">
              <Input id="end-numero" value={form.numero} disabled={!!atual.numero || salvando} onChange={(e) => mudar("numero", e.target.value)} />
              {!atual.numero && <Button type="button" size="sm" variant="outline" className="h-10 shrink-0 px-2" disabled={salvando} onClick={() => mudar("numero", SEM_NUMERO)}>S/N</Button>}
            </div>
          </div>
          {campo("complemento", "Complemento", { className: "col-span-3 sm:col-span-2", placeholder: "Opcional" })}
          {campo("bairro", "Bairro", { className: "col-span-6 sm:col-span-2" })}
          <div className="col-span-6">
            <Label htmlFor="end-cidade" className="text-xs">Cidade/UF <span className="font-normal text-muted-foreground">· definida pelo CEP</span></Label>
            <Input id="end-cidade" readOnly disabled value={[form.cidade, form.uf].filter(Boolean).join("/")} placeholder="Informe o CEP" />
          </div>
        </div>
        {!form.numero.trim() && !atual.numero && <p className="text-xs text-muted-foreground">Sem número no cadastro? Use o botão "S/N".</p>}
        <Button size="sm" onClick={salvar} disabled={!pronto || salvando}>
          {salvando && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}Salvar endereço no Asaas
        </Button>
      </>
    </div>
  );
}

export function CompletarEnderecoDialog({ customer, notaId, nome, onClose, onSalvo }: { customer: string; notaId?: string | null; nome: string | null; onClose: () => void; onSalvo: () => void }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto text-sm">
        <DialogHeader><DialogTitle>Completar endereço do cliente</DialogTitle>
          <DialogDescription>{nome ?? "Cliente"} — a nota só pode ser emitida com o endereço completo no Asaas.</DialogDescription></DialogHeader>
        <EnderecoPendente customer={customer} notaId={notaId} onSalvo={onSalvo} />
      </DialogContent>
    </Dialog>
  );
}
