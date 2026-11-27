// Página pública de captação (aberta apenas pelo link com token longo).
// Não usa a sessão da intranet e não lê nenhuma resposta: só envia.
// Fluxo em etapas curtas, pensado para o celular, com retomada e revisão.
import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import {
  Loader2,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Send,
  ArrowLeft,
  ArrowRight,
  Pencil,
} from "lucide-react";
import CamposRender, { type ArquivoSelecionado } from "@/components/formularios/CamposRender";
import {
  etapasVisiveis,
  normalizarCampo,
  validarRespostas,
  validarArquivo,
  ehCampoArquivo,
  type CampoFormulario,
  type RegrasArquivo,
} from "@/lib/formularios/tipos";
import { toast } from "sonner";
import logoScd from "@/assets/logo-scd.jpeg";
import { ehDominioPreview, urlCanonicaDoLocal } from "@/config/publicAppUrl";

const TEXTO_INICIAL_PADRAO =
  "Olá! Seja bem-vindo à ScD Advocacia. Responda às perguntas abaixo com suas próprias palavras. Essas informações ajudarão nossa equipe a entender melhor como podemos ajudar.";
const TEXTO_FINAL_PADRAO =
  "Informações enviadas com sucesso. Nossa equipe analisará seu atendimento e entrará em contato.";

const FUNCTION_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/formulario-publico`;
const ANON = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

interface Carregado {
  formulario: { nome: string; area: string; descricao: string | null };
  campos: CampoFormulario[];
  config: {
    consentimento_texto: string;
    formatos_permitidos: string[];
    tamanho_max_mb: number;
    max_arquivos: number;
    mensagem_inicial?: string;
  };
}

export default function FormularioPublico() {
  const { token = "" } = useParams();
  const chaveLocal = `form-rascunho-${token}`;
  const redirecionando = ehDominioPreview(window.location.hostname);

  const [dados, setDados] = useState<Carregado | null>(null);
  const [erroCarregar, setErroCarregar] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);

  const [aceitou, setAceitou] = useState(false);
  // Link enviado pelo WhatsApp já vem com telefone/nome (?telefone=...&nome=...): pré-preenche para o cliente não digitar
  // de novo e para a equipe conseguir ligar a resposta ao lead.
  const [respostas, setRespostas] = useState<Record<string, unknown>>(() => {
    try {
      const q = new URLSearchParams(window.location.search);
      const ini: Record<string, unknown> = {};
      const tel = (q.get("telefone") || "").replace(/[^\d()\-\s+]/g, "").slice(0, 20);
      const nome = (q.get("nome") || "").trim().slice(0, 80);
      if (tel.replace(/\D/g, "").length >= 10) ini.telefone = tel;
      if (nome) ini.nome = nome;
      return ini;
    } catch {
      return {};
    }
  });
  const [arquivos, setArquivos] = useState<ArquivoSelecionado[]>([]);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [passo, setPasso] = useState(0);
  const [revisando, setRevisando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [concluido, setConcluido] = useState<string | null>(null);
  const [temRascunho, setTemRascunho] = useState(false);

  useEffect(() => {
    if (!redirecionando) return;
    window.location.replace(urlCanonicaDoLocal(window.location));
  }, [redirecionando]);

  useEffect(() => {
    if (redirecionando) return;
    (async () => {
      try {
        const res = await fetch(FUNCTION_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: ANON },
          body: JSON.stringify({ token }),
        });
        const body = await res.json();
        if (!res.ok) throw new Error(body?.error || "Formulário indisponível.");
        setDados({ ...body, campos: (body.campos ?? []).map(normalizarCampo) } as Carregado);
      } catch (e) {
        const msg = (e as Error).message;
        setErroCarregar(
          msg === "Failed to fetch" || msg.includes("NetworkError")
            ? "Não conseguimos abrir o formulário agora. Verifique sua internet e tente novamente."
            : msg
        );
      } finally {
        setCarregando(false);
      }
    })();
  }, [token, redirecionando]);

  // Retomada: guarda as respostas de texto no próprio aparelho (fotos não).
  useEffect(() => {
    try {
      const salvo = localStorage.getItem(chaveLocal);
      if (salvo) {
        const { respostas: r } = JSON.parse(salvo);
        if (r && Object.keys(r).length) setTemRascunho(true);
      }
    } catch {
      /* aparelho sem armazenamento local */
    }
  }, [chaveLocal]);

  useEffect(() => {
    if (concluido || !aceitou) return;
    try {
      localStorage.setItem(chaveLocal, JSON.stringify({ respostas, passo }));
    } catch {
      /* sem espaço: segue sem retomada */
    }
  }, [respostas, passo, aceitou, concluido, chaveLocal]);

  const etapas = useMemo(
    () => (dados ? etapasVisiveis(dados.campos, respostas) : []),
    [dados, respostas]
  );
  const indice = Math.min(passo, Math.max(etapas.length - 1, 0));
  const etapaAtual = etapas[indice];
  const progresso = etapas.length ? ((indice + 1) / etapas.length) * 100 : 0;

  const regras: RegrasArquivo | null = useMemo(
    () =>
      dados
        ? {
            formatos: dados.config.formatos_permitidos,
            tamanhoMaxMb: dados.config.tamanho_max_mb,
            maxArquivos: dados.config.max_arquivos,
          }
        : null,
    [dados]
  );

  function retomar() {
    try {
      const salvo = localStorage.getItem(chaveLocal);
      if (salvo) {
        const { respostas: r, passo: p } = JSON.parse(salvo);
        setRespostas(r ?? {});
        setPasso(typeof p === "number" ? p : 0);
      }
    } catch {
      /* ignora */
    }
    setTemRascunho(false);
    setAceitou(true);
  }

  function adicionar(campo: string, files: File[]) {
    if (!regras) return;
    const novos: ArquivoSelecionado[] = [];
    for (const file of files) {
      const erro = validarArquivo(file, regras);
      if (erro) {
        toast.error(erro);
        continue;
      }
      novos.push({ campo, file });
    }
    if (arquivos.length + novos.length > regras.maxArquivos) {
      toast.error(`Você pode enviar até ${regras.maxArquivos} arquivos.`);
      return;
    }
    setArquivos((a) => [...a, ...novos]);
  }

  function contagemPorCampo() {
    const porCampo: Record<string, number> = {};
    arquivos.forEach((a) => (porCampo[a.campo] = (porCampo[a.campo] ?? 0) + 1));
    return porCampo;
  }

  function avancar() {
    if (!dados || !etapaAtual) return;
    const problemas = validarRespostas(
      dados.campos,
      respostas,
      contagemPorCampo(),
      etapaAtual.campos.map((c) => c.chave)
    );
    setErros(problemas);
    if (Object.keys(problemas).length) {
      toast.error("Revise o que está marcado em vermelho.");
      return;
    }
    if (indice >= etapas.length - 1) {
      setRevisando(true);
      window.scrollTo({ top: 0 });
      return;
    }
    setPasso(indice + 1);
    window.scrollTo({ top: 0 });
  }

  function voltar() {
    if (revisando) {
      setRevisando(false);
      return;
    }
    setPasso(Math.max(0, indice - 1));
    window.scrollTo({ top: 0 });
  }

  function irParaEtapa(numero: number) {
    const i = etapas.findIndex((e) => e.numero === numero);
    setRevisando(false);
    setPasso(i < 0 ? 0 : i);
    window.scrollTo({ top: 0 });
  }

  async function enviar() {
    if (!dados) return;
    const problemas = validarRespostas(dados.campos, respostas, contagemPorCampo());
    setErros(problemas);
    if (Object.keys(problemas).length) {
      setRevisando(false);
      toast.error("Faltou responder algo. Confira as etapas destacadas.");
      return;
    }
    setEnviando(true);
    try {
      const form = new FormData();
      form.append("token", token);
      form.append("consentimento", "true");
      form.append("respostas", JSON.stringify(respostas));
      arquivos.forEach((a, i) => {
        form.append("arquivos", a.file, a.file.name);
        form.append(`campo_${i}`, a.campo);
      });
      const res = await fetch(FUNCTION_URL, {
        method: "POST",
        headers: { apikey: ANON },
        body: form,
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error || "Não foi possível enviar.");
      setConcluido(body.mensagem_final || TEXTO_FINAL_PADRAO);
      try {
        localStorage.removeItem(chaveLocal);
      } catch {
        /* ignora */
      }
    } catch {
      toast.error(
        "Não conseguimos enviar agora. Verifique sua internet e toque em enviar novamente — suas respostas continuam salvas."
      );
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-muted/40">
      {/* Faixa superior nas cores da marca */}
      <div className="h-1.5 w-full bg-primary" aria-hidden="true" />

      <header className="border-b border-border bg-background px-4 py-6 text-center shadow-sm">
        <img
          src={logoScd}
          alt="ScD Advocacia"
          className="mx-auto mb-3 h-16 w-16 rounded-2xl object-cover shadow-md"
        />
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          ScD Advocacia
        </h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Sueli Pereira Dias Sociedade Individual de Advocacia
        </p>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 space-y-5 px-4 py-8">

        {carregando && (
          <Card className="rounded-2xl border-border/60 shadow-sm">
            <CardContent className="flex items-center justify-center gap-2 py-14 text-sm text-muted-foreground">
              <Loader2 className="animate-spin" size={18} /> Carregando formulário…
            </CardContent>
          </Card>
        )}

        {!carregando && erroCarregar && (
          <Card className="rounded-2xl border-border/60 shadow-sm">
            <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
              <AlertTriangle className="text-amber-500" size={30} />
              <p className="text-sm text-muted-foreground">{erroCarregar}</p>
              <p className="text-xs text-muted-foreground">
                Fale com o escritório para receber um novo link.
              </p>
            </CardContent>
          </Card>
        )}

        {!carregando && concluido && (
          <Card className="rounded-2xl border-border/60 shadow-sm">
            <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
              <CheckCircle2 className="text-emerald-500" size={34} />
              <p className="font-display text-lg font-semibold">Envio concluído</p>
              <p className="max-w-md text-sm text-muted-foreground">{concluido}</p>
            </CardContent>
          </Card>
        )}

        {!carregando && dados && !concluido && !aceitou && (
          <Card className="rounded-2xl border-border/60 shadow-sm">
            <CardContent className="space-y-4 py-7">
              <h2 className="font-display text-lg font-semibold">{dados.formulario.nome}</h2>
              <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                {dados.config.mensagem_inicial?.trim() || TEXTO_INICIAL_PADRAO}
              </p>
              <div className="flex items-center gap-2 text-sm font-medium">
                <ShieldCheck size={18} className="text-primary" /> Uso das suas informações
              </div>
              <p className="whitespace-pre-line text-sm text-muted-foreground">
                {dados.config.consentimento_texto}
              </p>
              <label className="flex items-start gap-3 rounded-xl border border-border p-3 text-sm">
                <Checkbox
                  checked={false}
                  onCheckedChange={(c) => c && setAceitou(true)}
                  aria-label="Concordar e começar"
                />
                Li e concordo com o uso dos meus dados para analisar meu atendimento.
              </label>
              {temRascunho && (
                <Button variant="outline" className="h-12 w-full" onClick={retomar}>
                  Continuar de onde parei
                </Button>
              )}
            </CardContent>
          </Card>
        )}

        {!carregando && dados && !concluido && aceitou && !revisando && (
          <Card className="rounded-2xl border-border/60 shadow-sm">
            <CardContent className="space-y-6 py-6">
              <div className="space-y-2">
                <h2 className="font-display text-lg font-semibold">{dados.formulario.nome}</h2>
                {etapas.length > 1 && (
                  <>
                    <Progress value={progresso} className="h-2" />
                    <p className="text-xs text-muted-foreground">
                      {etapaAtual?.titulo} · etapa {indice + 1} de {etapas.length}
                    </p>
                  </>
                )}
              </div>

              {etapaAtual && (
                <CamposRender
                  campos={dados.campos}
                  apenas={etapaAtual.campos}
                  respostas={respostas}
                  erros={erros}
                  arquivos={arquivos}
                  grande
                  onChange={(chave, valor) => setRespostas((r) => ({ ...r, [chave]: valor }))}
                  onAddArquivos={adicionar}
                  onRemoveArquivo={(i) => setArquivos((a) => a.filter((_, idx) => idx !== i))}
                />
              )}

              <div className="flex gap-2">
                {indice > 0 && (
                  <Button variant="outline" className="h-12 flex-1" onClick={voltar}>
                    <ArrowLeft size={16} className="mr-1.5" /> Voltar
                  </Button>
                )}
                <Button className="h-12 flex-1" onClick={avancar}>
                  {indice >= etapas.length - 1 ? "Revisar respostas" : "Continuar"}
                  <ArrowRight size={16} className="ml-1.5" />
                </Button>
              </div>
              <p className="text-center text-xs text-muted-foreground">
                Suas respostas ficam guardadas neste aparelho até você enviar.
              </p>
            </CardContent>
          </Card>
        )}

        {!carregando && dados && !concluido && aceitou && revisando && (
          <Card className="rounded-2xl border-border/60 shadow-sm">
            <CardContent className="space-y-5 py-6">
              <div>
                <h2 className="font-display text-lg font-semibold">Confira antes de enviar</h2>
                <p className="text-sm text-muted-foreground">
                  Toque em “Corrigir” se quiser mudar alguma resposta.
                </p>
              </div>

              {etapas.map((etapa) => (
                <div key={etapa.numero} className="rounded-xl border border-border p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">{etapa.titulo}</h3>
                    <Button size="sm" variant="ghost" onClick={() => irParaEtapa(etapa.numero)}>
                      <Pencil size={14} className="mr-1" /> Corrigir
                    </Button>
                  </div>
                  <dl className="space-y-2 text-sm">
                    {etapa.campos.map((campo) => {
                      const valor = respostas[campo.chave];
                      const anexos = arquivos.filter((a) => a.campo === campo.chave).length;
                      const texto = ehCampoArquivo(campo.tipo)
                        ? anexos
                          ? `${anexos} arquivo(s)`
                          : "Nada enviado"
                        : Array.isArray(valor)
                          ? valor.join(", ")
                          : String(valor ?? "");
                      return (
                        <div key={campo.chave}>
                          <dt className="text-xs text-muted-foreground">{campo.rotulo}</dt>
                          <dd className={texto ? "" : "text-muted-foreground"}>
                            {texto || "Não respondido"}
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                </div>
              ))}

              <div className="flex gap-2">
                <Button variant="outline" className="h-12 flex-1" onClick={voltar}>
                  <ArrowLeft size={16} className="mr-1.5" /> Voltar
                </Button>
                <Button className="h-12 flex-1" onClick={enviar} disabled={enviando}>
                  {enviando ? (
                    <Loader2 className="mr-2 animate-spin" size={16} />
                  ) : (
                    <Send className="mr-2" size={16} />
                  )}
                  Enviar informações
                </Button>
              </div>
              {enviando && (
                <p className="text-center text-xs text-muted-foreground">
                  Enviando… se a internet estiver lenta, isso pode levar alguns minutos. Não feche esta
                  página.
                </p>
              )}
              <p className="text-center text-xs text-muted-foreground">
                Seus documentos ficam guardados em área privada do escritório.
              </p>
            </CardContent>
          </Card>
        )}
      </main>

      <footer className="border-t border-border bg-background px-4 py-5 text-center">
        <div className="mx-auto flex max-w-2xl flex-col items-center gap-1.5">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <ShieldCheck size={14} className="text-primary" />
            Suas informações são tratadas com segurança e privacidade.
          </p>
          <p className="text-xs text-muted-foreground">
            ScD Advocacia · Sueli Pereira Dias Sociedade Individual de Advocacia
          </p>
        </div>
      </footer>
    </div>
  );
}
