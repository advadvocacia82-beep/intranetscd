// Cliente para edge function ai-legal.
// IMPORTANTE: usa o JWT do usuário logado (session.access_token), não a anon key.
// A função ai-legal agora exige verify_jwt + requireApprovedUser (Onda 1 de segurança).

import { supabase } from "@/integrations/supabase/client";

const AI_LEGAL_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/ai-legal`;

type Message = { role: "user" | "assistant"; content: string };

async function getUserAccessToken(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new Error("Sessão expirada. Faça login novamente.");
  }
  return token;
}

export async function callAI({
  type,
  content,
}: {
  type: string;
  content: string;
}): Promise<string> {
  // Chamada não-streaming: usa supabase.functions.invoke para enviar JWT automaticamente.
  const { data, error } = await supabase.functions.invoke("ai-legal", {
    body: { type, content },
  });

  if (error) {
    // Tenta extrair status para mapear mensagens amigáveis
    const ctx: any = (error as any).context;
    const status: number | undefined = ctx?.status;
    if (status === 429) {
      throw new Error("Limite de requisições excedido. Tente novamente em alguns minutos.");
    }
    if (status === 402) {
      throw new Error("Créditos insuficientes. Adicione créditos ao workspace.");
    }
    throw new Error(error.message || "Erro ao processar requisição de IA");
  }

  return (data as any)?.result;
}

export async function streamChat({
  messages,
  onDelta,
  onDone,
}: {
  messages: Message[];
  onDelta: (deltaText: string) => void;
  onDone: () => void;
}) {
  // Streaming SSE: invoke não suporta stream, então mantemos fetch nativo,
  // mas agora com o JWT real do usuário (e não a publishable/anon key).
  const accessToken = await getUserAccessToken();

  const resp = await fetch(AI_LEGAL_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    },
    body: JSON.stringify({ type: "chat", messages }),
  });

  if (resp.status === 429) {
    throw new Error("Limite de requisições excedido. Tente novamente em alguns minutos.");
  }
  if (resp.status === 402) {
    throw new Error("Créditos insuficientes. Adicione créditos ao workspace.");
  }
  if (!resp.ok || !resp.body) {
    throw new Error("Falha ao iniciar stream de chat");
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let textBuffer = "";
  let streamDone = false;

  while (!streamDone) {
    const { done, value } = await reader.read();
    if (done) break;
    textBuffer += decoder.decode(value, { stream: true });

    let newlineIndex: number;
    while ((newlineIndex = textBuffer.indexOf("\n")) !== -1) {
      let line = textBuffer.slice(0, newlineIndex);
      textBuffer = textBuffer.slice(newlineIndex + 1);

      if (line.endsWith("\r")) line = line.slice(0, -1);
      if (line.startsWith(":") || line.trim() === "") continue;
      if (!line.startsWith("data: ")) continue;

      const jsonStr = line.slice(6).trim();
      if (jsonStr === "[DONE]") {
        streamDone = true;
        break;
      }

      try {
        const parsed = JSON.parse(jsonStr);
        const content = parsed.choices?.[0]?.delta?.content as string | undefined;
        if (content) onDelta(content);
      } catch {
        textBuffer = line + "\n" + textBuffer;
        break;
      }
    }
  }

  if (textBuffer.trim()) {
    for (let raw of textBuffer.split("\n")) {
      if (!raw) continue;
      if (raw.endsWith("\r")) raw = raw.slice(0, -1);
      if (raw.startsWith(":") || raw.trim() === "") continue;
      if (!raw.startsWith("data: ")) continue;
      const jsonStr = raw.slice(6).trim();
      if (jsonStr === "[DONE]") continue;
      try {
        const parsed = JSON.parse(jsonStr);
        const content = parsed.choices?.[0]?.delta?.content as string | undefined;
        if (content) onDelta(content);
      } catch {
        /* ignore partial leftovers */
      }
    }
  }

  onDone();
}
