// Página pública de captação (aberta apenas pelo link com token longo).
// Não usa a sessão da intranet e não lê nenhuma resposta: só envia.
import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Loader2, ShieldCheck, CheckCircle2, AlertTriangle, Send } from "lucide-react";
import CamposRender, { type ArquivoSelecionado } from "@/components/formularios/CamposRender";
import {
  validarRespostas,
  validarArquivo,
  type CampoFormulario,
  type RegrasArquivo,
} from "@/lib/formularios/tipos";
import { toast } from "sonner";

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
  };
}

export default function FormularioPublico() {
  const { token = "" } = useParams();
  const [dados, setDados] = useState<Carregado | null>(null);
  const [erroCarregar, setErroCarregar] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);

  const [aceitou, setAceitou] = useState(false);
  const [respostas, setRespostas] = useState<Record<string, unknown>>({});
  const [arquivos, setArquivos] = useState<ArquivoSelecionado[]>([]);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);
  const [concluido, setConcluido] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(FUNCTION_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: ANON },
          body: JSON.stringify({ token }),
        });
        const body = await res.json();
        if (!res.ok) throw new Error(body?.error || "Formulário indisponível.");
        setDados(body as Carregado);
      } catch (e) {
        setErroCarregar((e as Error).message);
      } finally {
        setCarregando(false);
      }
    })();
  }, [token]);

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
      toast.error(`Máximo de ${regras.maxArquivos} arquivos.`);
      return;
    }
    setArquivos((a) => [...a, ...novos]);
  }

  async function enviar() {
    if (!dados) return;
    const porCampo: Record<string, number> = {};
    arquivos.forEach((a) => (porCampo[a.campo] = (porCampo[a.campo] ?? 0) + 1));
    const problemas = validarRespostas(dados.campos, respostas, porCampo);
    setErros(problemas);
    if (Object.keys(problemas).length) {
      toast.error("Revise os campos destacados.");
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
      setConcluido(body.mensagem_final || "Recebemos suas informações.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="min-h-screen bg-muted/30 px-4 py-8">
      <div className="mx-auto w-full max-w-2xl space-y-5">
        <header className="text-center">
          <h1 className="font-display text-2xl font-bold text-foreground">SCD Advocacia</h1>
          <p className="text-sm text-muted-foreground">Atendimento inicial</p>
        </header>

        {carregando && (
          <Card>
            <CardContent className="flex items-center justify-center gap-2 py-14 text-sm text-muted-foreground">
              <Loader2 className="animate-spin" size={18} /> Carregando formulário…
            </CardContent>
          </Card>
        )}

        {!carregando && erroCarregar && (
          <Card>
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
          <Card>
            <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
              <CheckCircle2 className="text-emerald-500" size={34} />
              <p className="font-display text-lg font-semibold">Envio concluído</p>
              <p className="max-w-md text-sm text-muted-foreground">{concluido}</p>
            </CardContent>
          </Card>
        )}

        {!carregando && dados && !concluido && !aceitou && (
          <Card>
            <CardContent className="space-y-4 py-6">
              <div className="flex items-center gap-2 text-sm font-medium">
                <ShieldCheck size={18} className="text-primary" /> Consentimento (LGPD)
              </div>
              <p className="whitespace-pre-line text-sm text-muted-foreground">
                {dados.config.consentimento_texto}
              </p>
              <label className="flex items-start gap-2 text-sm">
                <Checkbox
                  checked={false}
                  onCheckedChange={(c) => c && setAceitou(true)}
                  aria-label="Aceitar consentimento"
                />
                Li e concordo com o tratamento dos meus dados.
              </label>
            </CardContent>
          </Card>
        )}

        {!carregando && dados && !concluido && aceitou && (
          <Card>
            <CardContent className="space-y-6 py-6">
              <div>
                <h2 className="font-display text-lg font-semibold">{dados.formulario.nome}</h2>
                {dados.formulario.descricao && (
                  <p className="text-sm text-muted-foreground">{dados.formulario.descricao}</p>
                )}
              </div>

              <CamposRender
                campos={dados.campos}
                respostas={respostas}
                erros={erros}
                arquivos={arquivos}
                onChange={(chave, valor) => setRespostas((r) => ({ ...r, [chave]: valor }))}
                onAddArquivos={adicionar}
                onRemoveArquivo={(i) => setArquivos((a) => a.filter((_, idx) => idx !== i))}
              />

              <Button className="w-full" onClick={enviar} disabled={enviando}>
                {enviando ? (
                  <Loader2 className="mr-2 animate-spin" size={16} />
                ) : (
                  <Send className="mr-2" size={16} />
                )}
                Enviar informações
              </Button>
              <p className="text-center text-xs text-muted-foreground">
                Seus documentos ficam guardados em área privada do escritório.
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
