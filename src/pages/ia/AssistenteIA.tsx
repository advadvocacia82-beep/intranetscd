import { useState, useRef, useEffect } from "react";
import { Bot, Send, PenTool, MessageCircle, Trash2, Copy, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import MarkdownRenderer from "@/components/ia/MarkdownRenderer";
import { streamChat, callAI } from "@/lib/ai-client";
import { toast } from "@/hooks/use-toast";

type Message = { role: "user" | "assistant"; content: string };

const promptSuggestions = [
  "Resumir este documento jurídico",
  "Gerar e-mail de acompanhamento ao cliente",
  "Explicar o conceito de usucapião",
  "Redigir cláusula contratual de rescisão",
  "Comparar doutrinas sobre responsabilidade civil",
  "Listar requisitos para aposentadoria especial",
];

export default function AssistenteIA() {
  const [tab, setTab] = useState("chat");

  // Chat state
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content: "Olá! Sou o **Assistente de IA** da ScD Advocacia. Posso ajudar com:\n\n- 💬 Responder perguntas jurídicas\n- ✍️ Redigir textos e peças\n- 📋 Resumir documentos\n- 🔍 Pesquisar conceitos\n\nComo posso ajudá-lo?",
    },
  ]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Writing state
  const [writingInstructions, setWritingInstructions] = useState("");
  const [writingResult, setWritingResult] = useState("");
  const [writingLoading, setWritingLoading] = useState(false);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  const sendChat = async (text?: string) => {
    const msg = (text || chatInput).trim();
    if (!msg || chatLoading) return;

    const userMsg: Message = { role: "user", content: msg };
    setMessages((prev) => [...prev, userMsg]);
    setChatInput("");
    setChatLoading(true);

    let assistantSoFar = "";
    const upsert = (chunk: string) => {
      assistantSoFar += chunk;
      setMessages((prev) => {
        const last = prev[prev.length - 1];
        if (last?.role === "assistant" && prev.length > 1 && prev[prev.length - 2]?.role === "user") {
          return prev.map((m, i) => (i === prev.length - 1 ? { ...m, content: assistantSoFar } : m));
        }
        return [...prev, { role: "assistant", content: assistantSoFar }];
      });
    };

    try {
      await streamChat({
        messages: [...messages, userMsg],
        onDelta: upsert,
        onDone: () => setChatLoading(false),
      });
    } catch (err) {
      setChatLoading(false);
      toast({ title: "Erro", description: err instanceof Error ? err.message : "Erro no chat.", variant: "destructive" });
    }
  };

  const clearChat = () => {
    setMessages([
      { role: "assistant", content: "Chat limpo. Como posso ajudar?" },
    ]);
  };

  const generateDraft = async () => {
    if (!writingInstructions.trim()) {
      toast({ title: "Instruções necessárias", description: "Descreva o que deseja redigir.", variant: "destructive" });
      return;
    }
    setWritingLoading(true);
    setWritingResult("");
    try {
      const res = await callAI({ type: "draft-text", content: writingInstructions });
      setWritingResult(res);
    } catch (err) {
      toast({ title: "Erro", description: err instanceof Error ? err.message : "Falha ao gerar rascunho.", variant: "destructive" });
    } finally {
      setWritingLoading(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast({ title: "Copiado!", description: "Texto copiado para a área de transferência." });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground flex items-center gap-3">
          <Bot className="w-7 h-7 text-primary" />
          Assistente de IA
        </h1>
        <p className="text-muted-foreground mt-1">
          Chat inteligente e modo redação para auxílio jurídico
        </p>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="chat" className="gap-1.5">
            <MessageCircle className="w-4 h-4" /> Chat
          </TabsTrigger>
          <TabsTrigger value="redacao" className="gap-1.5">
            <PenTool className="w-4 h-4" /> Modo Redação
          </TabsTrigger>
        </TabsList>

        {/* CHAT TAB */}
        <TabsContent value="chat" className="mt-4">
          <Card className="h-[calc(100vh-300px)] flex flex-col">
            <CardHeader className="pb-3 border-b flex-row items-center justify-between">
              <CardTitle className="text-base flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-green-500" />
                Assistente Online
              </CardTitle>
              <Button variant="ghost" size="sm" onClick={clearChat}>
                <Trash2 className="w-4 h-4 mr-1" /> Novo Chat
              </Button>
            </CardHeader>
            <CardContent className="flex-1 flex flex-col p-0 overflow-hidden">
              <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
                {messages.map((msg, i) => (
                  <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                    <div className={`max-w-[80%] rounded-lg px-4 py-3 ${msg.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"}`}>
                      {msg.role === "assistant" ? (
                        <MarkdownRenderer content={msg.content} />
                      ) : (
                        <p className="text-sm">{msg.content}</p>
                      )}
                    </div>
                  </div>
                ))}
                {chatLoading && messages[messages.length - 1]?.role === "user" && (
                  <div className="flex justify-start">
                    <div className="bg-muted rounded-lg px-4 py-3">
                      <div className="flex gap-1">
                        <span className="w-2 h-2 bg-muted-foreground/50 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                        <span className="w-2 h-2 bg-muted-foreground/50 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                        <span className="w-2 h-2 bg-muted-foreground/50 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Prompt Suggestions */}
              {messages.length <= 1 && (
                <div className="px-4 pb-2">
                  <p className="text-xs text-muted-foreground mb-2">Sugestões:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {promptSuggestions.map((s) => (
                      <button
                        key={s}
                        onClick={() => sendChat(s)}
                        className="text-xs px-2.5 py-1.5 rounded-full border border-border hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="border-t border-border p-4">
                <div className="flex gap-2">
                  <Textarea
                    placeholder="Digite sua mensagem..."
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendChat(); } }}
                    disabled={chatLoading}
                    className="min-h-[44px] max-h-[120px] resize-none"
                    rows={1}
                  />
                  <Button onClick={() => sendChat()} disabled={chatLoading || !chatInput.trim()} size="icon" className="shrink-0 h-11 w-11">
                    <Send className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* WRITING TAB */}
        <TabsContent value="redacao" className="mt-4">
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Instruções para Redação</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <Textarea
                  placeholder="Descreva o que deseja redigir... Ex: 'Redigir uma petição inicial de indenização por danos morais contra empresa de telecomunicações'"
                  value={writingInstructions}
                  onChange={(e) => setWritingInstructions(e.target.value)}
                  className="min-h-[200px]"
                />
                <Button onClick={generateDraft} disabled={writingLoading} className="w-full">
                  {writingLoading ? (
                    <><Loader2 className="w-4 h-4 animate-spin mr-2" /> Gerando Rascunho...</>
                  ) : (
                    <><PenTool className="w-4 h-4 mr-2" /> Gerar Rascunho</>
                  )}
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row items-center justify-between">
                <CardTitle className="text-base">Resultado</CardTitle>
                {writingResult && (
                  <Button variant="ghost" size="sm" onClick={() => copyToClipboard(writingResult)}>
                    <Copy className="w-4 h-4 mr-1" /> Copiar
                  </Button>
                )}
              </CardHeader>
              <CardContent>
                {writingLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="w-6 h-6 animate-spin text-primary mr-2" />
                    <span className="text-sm text-muted-foreground">Gerando rascunho...</span>
                  </div>
                ) : writingResult ? (
                  <div className="max-h-[400px] overflow-y-auto">
                    <MarkdownRenderer content={writingResult} />
                  </div>
                ) : (
                  <p className="text-muted-foreground text-sm text-center py-12">
                    Descreva as instruções e clique em "Gerar Rascunho".
                  </p>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
