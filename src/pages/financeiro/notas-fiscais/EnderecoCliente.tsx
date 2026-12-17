/** Endereço do cliente que falta no Asaas: busca no ADVBox, deixa conferir/ajustar e só então grava no Asaas (apenas os campos vazios de lá). */
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2, MapPin } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { fetchAddressByCEP } from "@/lib/cep";
import { ENDERECO_VAZIO, SEM_NUMERO, cep8, formatarCep, type ClienteAdvbox, type Endereco } from "../../../../supabase/functions/_shared/nfse-endereco-regras";
import { chamar } from "./comum";

const resumo = (e: Endereco) => [e.logradouro, e.numero, e.bairro, [e.cidade, e.uf].filter(Boolean).join("/"), formatarCep(e.cep)].filter(Boolean).join(", ") || "sem endereço no ADVBox";
const fmtDoc = (d: string) => d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4") : d.length === 14 ? d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5") : d || "sem CPF/CNPJ";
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
  const [base, setBase] = useState<Endereco | null>(null); // o que veio do ADVBox (para saber se foi ajustado na tela)
  const [escolhido, setEscolhido] = useState<number | "digitar" | null>(null);
  const [buscandoCep, setBuscandoCep] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const atual: Endereco = data?.atual ?? ENDERECO_VAZIO;

  useEffect(() => {
    if (!data) return;
    const inicial = data.situacao === "encontrado" ? data.sugestao : juntar(data.atual, null);
    setForm(inicial); setBase(data.situacao === "encontrado" ? inicial : null);
    setEscolhido(data.situacao === "encontrado" ? data.advbox.id : null);
  }, [data]);

  const opcoes: ClienteAdvbox[] = data?.opcoes ?? [];
  const escolher = (o: ClienteAdvbox | null) => {
    const f = juntar(atual, o?.endereco); setForm(f); setBase(o ? f : null); setEscolhido(o ? o.advbox_id : "digitar");
  };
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

  const doAdvbox = typeof escolhido === "number";
  const pronto = !!form.logradouro.trim() && !!form.numero.trim() && !!form.bairro.trim() && !!cep;
  const ajustado = useMemo(() => !!base && (Object.keys(base) as (keyof Endereco)[]).some((k) => (base[k] ?? "").trim() !== (form[k] ?? "").trim()), [base, form]);

  const salvar = async () => {
    setSalvando(true);
    try {
      const r = await chamar("asaas-invoices", {
        action: "endereco_salvar", customer, endereco: { ...form, cep }, origem: doAdvbox ? "advbox" : "digitado",
        advbox_id: doAdvbox ? escolhido : null, ajustado: doAdvbox && ajustado, nota_id: notaId ?? null,
      });
      toast.success(r?.alterou === false ? "O endereço já estava completo no Asaas." : "Endereço atualizado no Asaas.");
      qc.invalidateQueries({ queryKey: ["nf-clientes"] });
      onSalvo();
    } catch (e: any) { toast.error(e.message, { duration: 9000 }); } finally { setSalvando(false); }
  };

  if (isLoading || isFetching) return <p className="flex items-center gap-2 rounded-lg border p-2.5 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Procurando o endereço deste cliente no ADVBox…</p>;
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

  const mostrarForm = data.situacao !== "varios" || escolhido !== null;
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
          {data.situacao === "encontrado" ? "Endereço encontrado no ADVBox"
            : data.situacao === "varios" ? "O ADVBox tem mais de um cliente possível" : "O ADVBox também não tem o endereço deste cliente"}</p>
        <p className="text-xs text-muted-foreground">Falta no Asaas: {data.faltando.join(", ")}. Só os campos vazios do Asaas são preenchidos; o que já está lá não muda.</p>
      </div>

      {data.situacao === "encontrado" && (
        data.por === "documento"
          ? <p className="text-xs">Cliente no ADVBox: <span className="font-medium">{data.advbox.nome}</span> · CPF/CNPJ confere.</p>
          : <p className="flex items-start gap-1.5 rounded-md border border-warning/40 bg-warning/10 p-2 text-xs"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Encontrado só pelo nome ({data.advbox.nome} · {fmtDoc(data.advbox.documento)}); o CPF/CNPJ não confere com o do Asaas. Confirme que é a mesma pessoa antes de usar.</p>
      )}

      {data.situacao === "varios" && (
        <fieldset className="space-y-1.5">
          <legend className="text-xs text-muted-foreground">{data.por === "nome" ? "Clientes com o mesmo nome" : "Cadastros com o mesmo CPF/CNPJ"} — escolha o certo:</legend>
          {opcoes.map((o) => (
            <label key={o.advbox_id} className="flex cursor-pointer items-start gap-2 rounded-md border bg-background p-2 text-xs">
              <input type="radio" name="end-opcao" className="mt-0.5" checked={escolhido === o.advbox_id} onChange={() => escolher(o)} />
              <span><span className="font-medium">{o.nome}</span> · {fmtDoc(o.documento)}<br /><span className="text-muted-foreground">{resumo(o.endereco)}</span></span>
            </label>
          ))}
          <label className="flex cursor-pointer items-center gap-2 rounded-md border bg-background p-2 text-xs">
            <input type="radio" name="end-opcao" checked={escolhido === "digitar"} onChange={() => escolher(null)} />Nenhum destes — vou digitar o endereço
          </label>
        </fieldset>
      )}

      {mostrarForm && <>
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
          {salvando && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}{doAdvbox ? "Usar este endereço e atualizar no Asaas" : "Salvar endereço no Asaas"}
        </Button>
      </>}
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
