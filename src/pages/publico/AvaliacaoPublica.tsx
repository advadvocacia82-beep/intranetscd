import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { Star, Loader2, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

const FUNCTION_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/avaliacao-publica`;

type Pergunta = {
  id: string;
  tipo: "estrelas" | "sim_nao" | "multipla" | "texto";
  titulo: string;
  obrigatoria: boolean;
  opcoes: string[];
};

type Config = {
  nome_empresa: string;
  logo_url: string | null;
  google_review_url: string | null;
  mensagem_agradecimento: string;
};

type Payload = {
  formulario: { titulo: string; descricao: string | null; cor_primaria: string };
  perguntas: Pergunta[];
  config: Config;
};

function Estrelas({
  valor,
  onChange,
  cor,
}: {
  valor: number;
  onChange: (v: number) => void;
  cor: string;
}) {
  const [hover, setHover] = useState(0);
  return (
    <div className="flex gap-1.5" role="radiogroup" aria-label="Avaliação de 1 a 5 estrelas">
      {[1, 2, 3, 4, 5].map((n) => {
        const ativa = (hover || valor) >= n;
        return (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={valor === n}
            aria-label={`${n} estrela${n > 1 ? "s" : ""}`}
            className="p-1 transition-transform active:scale-90"
            onMouseEnter={() => setHover(n)}
            onMouseLeave={() => setHover(0)}
            onClick={() => onChange(n)}
          >
            <Star
              className="h-9 w-9 transition-colors"
              style={ativa ? { fill: cor, color: cor } : { color: "#cbd5e1" }}
            />
          </button>
        );
      })}
    </div>
  );
}

export default function AvaliacaoPublica() {
  const { token: tokenBruto } = useParams<{ token: string }>();
  const token = (tokenBruto ?? "").toLowerCase().replace(/[^a-z0-9-]/g, "");
  const [dados, setDados] = useState<Payload | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [respostas, setRespostas] = useState<Record<string, string | number>>({});
  const [nome, setNome] = useState("");

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const res = await fetch(`${FUNCTION_URL}?token=${encodeURIComponent(token ?? "")}`);
        const body = await res.json();
        if (!vivo) return;
        if (!res.ok) {
          setErro(body?.erro ?? "Avaliação não encontrada.");
          return;
        }
        setDados(body);
      } catch {
        if (vivo) setErro("Não foi possível carregar. Verifique sua conexão e tente novamente.");
      } finally {
        if (vivo) setCarregando(false);
      }
    })();
    return () => {
      vivo = false;
    };
  }, [token]);

  const cor = dados?.formulario.cor_primaria || "#1e40af";

  const progresso = useMemo(() => {
    if (!dados?.perguntas.length) return 0;
    const respondidas = dados.perguntas.filter((p) => {
      const v = respostas[p.id];
      return v !== undefined && v !== "";
    }).length;
    return Math.round((respondidas / dados.perguntas.length) * 100);
  }, [dados, respostas]);

  async function enviar() {
    if (!dados) return;
    if (nome.trim().length < 3) {
      setErro("Informe seu nome completo.");
      return;
    }
    for (const p of dados.perguntas) {
      const v = respostas[p.id];
      if (p.obrigatoria && (v === undefined || v === "")) {
        setErro(`Responda: "${p.titulo}"`);
        return;
      }
    }
    setErro(null);
    setEnviando(true);
    try {
      const res = await fetch(FUNCTION_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acao: "responder", token, nome: nome.trim(), respostas }),
      });
      const body = await res.json();
      if (!res.ok) {
        setErro(body?.erro ?? "Não foi possível enviar. Tente novamente.");
        return;
      }
      if (body?.config) setDados((d) => (d ? { ...d, config: body.config } : d));
      setEnviado(true);
      const urlGoogle = body?.config?.google_review_url ?? dados?.config.google_review_url;
      if (urlGoogle) {
        fetch(FUNCTION_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ acao: "evento", tipo: "google_click", token }),
          keepalive: true,
        }).catch(() => undefined);
        window.location.assign(urlGoogle);
        return;
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setErro("Falha de conexão. Tente novamente.");
    } finally {
      setEnviando(false);
    }
  }


  if (carregando) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
      </div>
    );
  }

  if (erro && !dados) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="w-full max-w-md rounded-2xl bg-white p-8 text-center shadow-sm">
          <p className="text-lg font-semibold text-slate-800">Avaliação indisponível</p>
          <p className="mt-2 text-sm text-slate-500">{erro}</p>
        </div>
      </div>
    );
  }

  if (!dados) return null;

  if (enviado) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="w-full max-w-md rounded-2xl bg-white p-8 text-center shadow-sm">
          {dados.config.logo_url && (
            <img src={dados.config.logo_url} alt={dados.config.nome_empresa} className="mx-auto mb-4 h-14 object-contain" />
          )}
          <CheckCircle2 className="mx-auto h-14 w-14" style={{ color: cor }} />
          <h1 className="mt-4 text-xl font-bold text-slate-900">Obrigado por compartilhar sua experiência!</h1>
          <p className="mt-2 text-sm text-slate-600">{dados.config.mensagem_agradecimento}</p>
          {dados.config.google_review_url && (
            <p className="mt-6 flex items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Abrindo o Google...
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <div className="mx-auto w-full max-w-lg px-4 pt-8">
        <div className="rounded-2xl bg-white p-6 shadow-sm sm:p-8">
          {dados.config.logo_url && (
            <img src={dados.config.logo_url} alt={dados.config.nome_empresa} className="mb-4 h-12 object-contain" />
          )}
          <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: cor }}>
            {dados.config.nome_empresa}
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">{dados.formulario.titulo}</h1>
          {dados.formulario.descricao && (
            <p className="mt-2 text-sm text-slate-600">{dados.formulario.descricao}</p>
          )}

          <div className="mt-5">
            <Progress value={progresso} className="h-1.5" />
          </div>

          <div className="mt-6 space-y-7">
            <div className="space-y-3">
              <p className="text-sm font-semibold text-slate-800">
                Seu nome completo <span className="ml-1 text-red-500">*</span>
              </p>
              <Input
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex.: Maria da Silva Santos"
                maxLength={120}
                autoComplete="name"
                className="h-12 text-base"
              />
            </div>

            {dados.perguntas.map((p, i) => (
              <div key={p.id} className="space-y-3">
                <p className="text-sm font-semibold text-slate-800">
                  {i + 1}. {p.titulo}
                  {p.obrigatoria && <span className="ml-1 text-red-500">*</span>}
                </p>

                {p.tipo === "estrelas" && (
                  <Estrelas
                    cor={cor}
                    valor={Number(respostas[p.id] ?? 0)}
                    onChange={(v) => setRespostas((r) => ({ ...r, [p.id]: v }))}
                  />
                )}

                {p.tipo === "sim_nao" && (
                  <div className="flex flex-wrap gap-2">
                    {[
                      { v: "sim", label: "Sim" },
                      { v: "parcialmente", label: "Parcialmente" },
                      { v: "nao", label: "Não" },
                    ].map((o) => (
                      <button
                        key={o.v}
                        type="button"
                        onClick={() => setRespostas((r) => ({ ...r, [p.id]: o.v }))}
                        className={cn(
                          "rounded-full border px-5 py-2.5 text-sm font-medium transition-colors",
                          respostas[p.id] === o.v
                            ? "border-transparent text-white"
                            : "border-slate-300 text-slate-600 hover:border-slate-400",
                        )}
                        style={respostas[p.id] === o.v ? { backgroundColor: cor } : undefined}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                )}

                {p.tipo === "multipla" && (
                  <div className="flex flex-col gap-2">
                    {p.opcoes.map((o) => (
                      <button
                        key={o}
                        type="button"
                        onClick={() => setRespostas((r) => ({ ...r, [p.id]: o }))}
                        className={cn(
                          "rounded-xl border px-4 py-3 text-left text-sm font-medium transition-colors",
                          respostas[p.id] === o
                            ? "border-transparent text-white"
                            : "border-slate-300 text-slate-600 hover:border-slate-400",
                        )}
                        style={respostas[p.id] === o ? { backgroundColor: cor } : undefined}
                      >
                        {o}
                      </button>
                    ))}
                  </div>
                )}

                {p.tipo === "texto" && (
                  <Textarea
                    value={String(respostas[p.id] ?? "")}
                    onChange={(e) => setRespostas((r) => ({ ...r, [p.id]: e.target.value }))}
                    placeholder="Escreva aqui..."
                    maxLength={2000}
                    className="min-h-[96px] text-base"
                  />
                )}
              </div>
            ))}
          </div>

          {erro && <p className="mt-4 text-sm font-medium text-red-600">{erro}</p>}

          <Button
            className="mt-8 h-12 w-full text-base"
            style={{ backgroundColor: cor }}
            disabled={enviando}
            onClick={enviar}
          >
            {enviando ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : null}
            Finalizar avaliação
          </Button>

          <p className="mt-4 text-center text-xs text-slate-400">
            Suas respostas são usadas apenas para melhorar nossos serviços (LGPD).
          </p>
        </div>
      </div>
    </div>
  );
}
