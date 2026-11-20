import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, Star, ArrowLeft, ArrowRight, Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { AREAS, COMO_CONHECEU, MOTIVOS, ehIndicacao } from "@/lib/satisfacao/opcoes";

const URL_FN = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/satisfacao-publica`;
const HEAD = { "Content-Type": "application/json", apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY };

function Escala({ valor, onChange, rotulo }: { valor: number | null; onChange: (n: number) => void; rotulo: string }) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-foreground">{rotulo} <span className="text-destructive">*</span></legend>
      <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-11" role="radiogroup" aria-label={rotulo}>
        {Array.from({ length: 11 }, (_, n) => (
          <button key={n} type="button" role="radio" aria-checked={valor === n} onClick={() => onChange(n)}
            className={cn("h-10 rounded-xl border text-sm font-semibold transition-colors",
              valor === n ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-foreground hover:border-primary/60")}>
            {n}
          </button>
        ))}
      </div>
      <div className="flex justify-between text-[11px] text-muted-foreground"><span>0 · Nada satisfeito</span><span>10 · Muito satisfeito</span></div>
    </fieldset>
  );
}

function Opcoes({ opcoes, valor, onToggle, multi }: { opcoes: readonly string[]; valor: string[]; onToggle: (o: string) => void; multi?: boolean }) {
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" role={multi ? "group" : "radiogroup"}>
      {opcoes.map((o) => {
        const sel = valor.includes(o);
        return (
          <button key={o} type="button" role={multi ? "checkbox" : "radio"} aria-checked={sel} onClick={() => onToggle(o)}
            className={cn("rounded-xl border px-3 py-2.5 text-left text-sm transition-colors",
              sel ? "border-primary bg-primary/10 font-medium text-foreground" : "border-border bg-background text-foreground hover:border-primary/60")}>
            {o}
          </button>
        );
      })}
    </div>
  );
}

export default function SatisfacaoPublica() {
  const [etapa, setEtapa] = useState(0);
  const [google, setGoogle] = useState<string | null>(null);
  const [empresa, setEmpresa] = useState("SCD Advocacia");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [enviado, setEnviado] = useState(false);
  const [r, setR] = useState({ nome_cliente: "", como_conheceu: "", quem_indicou: "", motivos: [] as string[], area_juridica: "",
    nota_atendimento: null as number | null, nota_comunicacao: null as number | null, nota_geral: null as number | null, nota_indicaria: null as number | null, sugestoes: "" });
  const set = (p: Partial<typeof r>) => { setErro(null); setR((x) => ({ ...x, ...p })); };

  useEffect(() => {
    document.title = "Pesquisa de Satisfação · SCD Advocacia";
    fetch(URL_FN, { method: "POST", headers: HEAD, body: "{}" }).then((x) => x.json()).then((d) => {
      setGoogle(d?.config?.google_review_url ?? null); if (d?.config?.nome_empresa) setEmpresa(d.config.nome_empresa);
    }).catch(() => {});
  }, []);

  const okEtapa = [
    !!r.como_conheceu && r.motivos.length > 0,
    !!r.area_juridica && r.nota_atendimento !== null && r.nota_comunicacao !== null,
    r.nota_geral !== null && r.nota_indicaria !== null,
  ];

  const avancar = () => { if (!okEtapa[etapa]) { setErro("Responda as perguntas marcadas com * para continuar."); return; } setEtapa(etapa + 1); window.scrollTo({ top: 0 }); };

  const enviar = async () => {
    if (!okEtapa[2]) { setErro("Responda as perguntas marcadas com * para enviar."); return; }
    setEnviando(true); setErro(null);
    try {
      const res = await fetch(URL_FN, { method: "POST", headers: HEAD, body: JSON.stringify({ acao: "enviar", resposta: r }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d?.error || "Não foi possível enviar.");
      if (d?.config?.google_review_url) setGoogle(d.config.google_review_url);
      setEnviado(true); window.scrollTo({ top: 0 });
    } catch (e) { setErro((e as Error).message); } finally { setEnviando(false); }
  };

  return (
    <main className="min-h-screen bg-gradient-to-b from-primary/10 via-background to-background px-4 py-8">
      <div className="mx-auto max-w-2xl space-y-5">
        <header className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary text-primary-foreground"><Scale className="h-5 w-5" /></div>
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-primary">{empresa}</p>
            <h1 className="text-xl font-bold text-foreground sm:text-2xl">Pesquisa de Satisfação</h1>
          </div>
        </header>

        <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-7">
          {enviado ? (
            <div className="space-y-5 py-6 text-center">
              <CheckCircle2 className="mx-auto h-14 w-14 text-primary" />
              <div className="space-y-2">
                <h2 className="text-2xl font-bold text-foreground">Muito obrigado!</h2>
                <p className="text-muted-foreground">Sua avaliação foi recebida. Ela nos ajuda a cuidar ainda melhor de você e da sua família.</p>
              </div>
              {google && (
                <div className="space-y-3 rounded-2xl bg-muted/50 p-4">
                  <p className="text-sm text-foreground">Que tal compartilhar sua experiência? Leva menos de 1 minuto.</p>
                  <Button asChild size="lg" className="w-full rounded-xl sm:w-auto">
                    <a href={google} target="_blank" rel="noopener noreferrer"><Star className="mr-2 h-4 w-4" />Avaliar nosso escritório no Google</a>
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-muted-foreground"><span>Etapa {etapa + 1} de 3</span><span>Cerca de 1 minuto</span></div>
                <Progress value={((etapa + 1) / 3) * 100} className="h-1.5" />
              </div>

              {etapa === 0 && (<>
                <div className="space-y-2">
                  <label htmlFor="nome" className="text-sm font-medium text-foreground">Seu nome (opcional)</label>
                  <Input id="nome" maxLength={120} value={r.nome_cliente} onChange={(e) => set({ nome_cliente: e.target.value })} placeholder="Como podemos te chamar?" className="h-11 rounded-xl" />
                </div>
                <div className="space-y-2">
                  <p className="text-sm font-medium text-foreground">Como você conheceu o escritório? <span className="text-destructive">*</span></p>
                  <Opcoes opcoes={COMO_CONHECEU} valor={[r.como_conheceu]} onToggle={(o) => set({ como_conheceu: o, quem_indicou: ehIndicacao(o) ? r.quem_indicou : "" })} />
                </div>
                {ehIndicacao(r.como_conheceu) && (
                  <div className="space-y-2">
                    <label htmlFor="indicou" className="text-sm font-medium text-foreground">Quem indicou você? (opcional)</label>
                    <Input id="indicou" maxLength={120} value={r.quem_indicou} onChange={(e) => set({ quem_indicou: e.target.value })} placeholder="Nome de quem indicou" className="h-11 rounded-xl" />
                  </div>
                )}
                <div className="space-y-2">
                  <p className="text-sm font-medium text-foreground">Por que escolheu nosso escritório? <span className="text-destructive">*</span> <span className="font-normal text-muted-foreground">(pode marcar mais de um)</span></p>
                  <Opcoes multi opcoes={MOTIVOS} valor={r.motivos} onToggle={(o) => set({ motivos: r.motivos.includes(o) ? r.motivos.filter((m) => m !== o) : [...r.motivos, o] })} />
                </div>
              </>)}

              {etapa === 1 && (<>
                <div className="space-y-2">
                  <p className="text-sm font-medium text-foreground">Qual área jurídica cuidou do seu caso? <span className="text-destructive">*</span></p>
                  <Opcoes opcoes={AREAS} valor={[r.area_juridica]} onToggle={(o) => set({ area_juridica: o })} />
                </div>
                <Escala rotulo="Qualidade do atendimento" valor={r.nota_atendimento} onChange={(n) => set({ nota_atendimento: n })} />
                <Escala rotulo="Comunicação com a equipe (clareza e retorno)" valor={r.nota_comunicacao} onChange={(n) => set({ nota_comunicacao: n })} />
              </>)}

              {etapa === 2 && (<>
                <Escala rotulo="Satisfação geral com o escritório" valor={r.nota_geral} onChange={(n) => set({ nota_geral: n })} />
                <Escala rotulo="De 0 a 10, quanto você indicaria nossos serviços?" valor={r.nota_indicaria} onChange={(n) => set({ nota_indicaria: n })} />
                <div className="space-y-2">
                  <label htmlFor="sug" className="text-sm font-medium text-foreground">Sugestões ou comentários (opcional)</label>
                  <Textarea id="sug" maxLength={2000} rows={4} value={r.sugestoes} onChange={(e) => set({ sugestoes: e.target.value })} placeholder="Conte o que podemos melhorar" className="rounded-xl" />
                </div>
              </>)}

              {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
              <div className="flex gap-2">
                {etapa > 0 && <Button variant="outline" className="h-11 rounded-xl" onClick={() => setEtapa(etapa - 1)}><ArrowLeft className="mr-1 h-4 w-4" />Voltar</Button>}
                {etapa < 2
                  ? <Button className="h-11 flex-1 rounded-xl" onClick={avancar}>Continuar<ArrowRight className="ml-1 h-4 w-4" /></Button>
                  : <Button className="h-11 flex-1 rounded-xl" onClick={enviar} disabled={enviando}>{enviando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Enviar avaliação</Button>}
              </div>
            </div>
          )}
        </section>
        <p className="text-center text-xs text-muted-foreground">Suas respostas são usadas apenas para melhorar nosso atendimento.</p>
      </div>
    </main>
  );
}
