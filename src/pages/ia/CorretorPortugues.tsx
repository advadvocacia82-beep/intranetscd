import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { SpellCheck, Loader2, Copy, Wand2 } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

const SYSTEM_PROMPT = `Você é um corretor profissional de português brasileiro (PT-BR), revisor experiente em textos jurídicos e corporativos.

Tarefa: revisar o texto enviado pelo usuário e devolver uma resposta em Markdown estruturada exatamente assim:

## Texto corrigido
> (versão final corrigida, mantendo o sentido original e o tom formal)

## Correções feitas
- (lista objetiva de cada correção: tipo do erro → trecho original → correção)

## Sugestões de melhoria (opcional)
- (estilo, clareza, concisão; só inclua se realmente agregar)

Regras: respeite o estilo do autor, não invente conteúdo, não traduza, mantenha nomes próprios e termos técnicos jurídicos. Se o texto já estiver correto, diga isso e apenas sugira melhorias estilísticas.`;

export default function CorretorPortugues() {
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const [loading, setLoading] = useState(false);

  const handleRevisar = async () => {
    if (!input.trim()) return;
    setLoading(true);
    setOutput("");

    try {
      const session = await supabase.auth.getSession();
      const token = session.data.session?.access_token;

      const resp = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/corretor-portugues`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ text: input, systemPrompt: SYSTEM_PROMPT }),
        }
      );

      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        if (resp.status === 429) toast.error("Muitas requisições. Tente em alguns instantes.");
        else if (resp.status === 402) toast.error("Créditos da IA esgotados.");
        else toast.error(err.error || "Falha ao revisar");
        return;
      }

      const reader = resp.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let acc = "";
      let done = false;
      while (!done) {
        const { value, done: d } = await reader.read();
        if (d) break;
        buffer += decoder.decode(value, { stream: true });
        let idx: number;
        while ((idx = buffer.indexOf("\n")) !== -1) {
          let line = buffer.slice(0, idx);
          buffer = buffer.slice(idx + 1);
          if (line.endsWith("\r")) line = line.slice(0, -1);
          if (!line.startsWith("data: ")) continue;
          const json = line.slice(6).trim();
          if (json === "[DONE]") { done = true; break; }
          try {
            const parsed = JSON.parse(json);
            const delta = parsed.choices?.[0]?.delta?.content;
            if (delta) {
              acc += delta;
              setOutput(acc);
            }
          } catch {
            buffer = line + "\n" + buffer;
            break;
          }
        }
      }
    } catch (e: any) {
      toast.error(e.message || "Erro inesperado");
    } finally {
      setLoading(false);
    }
  };

  const copyOutput = async () => {
    try {
      await navigator.clipboard.writeText(output);
      toast.success("Copiado");
    } catch {
      toast.error("Não foi possível copiar");
    }
  };

  return (
    <div className="container mx-auto p-6 space-y-6 max-w-5xl">
      <div>
        <h1 className="text-3xl font-bold flex items-center gap-2">
          <SpellCheck className="h-8 w-8 text-primary" />
          Corretor de Português
        </h1>
        <p className="text-muted-foreground mt-1">
          Revisão ortográfica, gramatical e de estilo para textos PT-BR.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4 space-y-3">
          <h2 className="font-semibold text-sm uppercase tracking-wide text-muted-foreground">
            Texto original
          </h2>
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Cole ou digite o texto que deseja revisar..."
            className="min-h-[360px] resize-none"
            disabled={loading}
          />
          <Button onClick={handleRevisar} disabled={loading || !input.trim()} className="w-full">
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Revisando...
              </>
            ) : (
              <>
                <Wand2 className="h-4 w-4 mr-2" /> Revisar com IA
              </>
            )}
          </Button>
        </Card>

        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-sm uppercase tracking-wide text-muted-foreground">
              Resultado
            </h2>
            {output && (
              <Button size="sm" variant="ghost" onClick={copyOutput}>
                <Copy className="h-3.5 w-3.5 mr-1" /> Copiar
              </Button>
            )}
          </div>
          <div className="min-h-[360px] rounded-md border bg-muted/20 p-4 overflow-auto">
            {output ? (
              <div className="prose prose-sm dark:prose-invert max-w-none">
                <ReactMarkdown>{output}</ReactMarkdown>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground text-center mt-32">
                {loading ? "Aguarde, a IA está revisando..." : "O texto corrigido aparecerá aqui."}
              </p>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
