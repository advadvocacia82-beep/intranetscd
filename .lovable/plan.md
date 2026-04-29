## Objetivo

Habilitar em **todos os agentes** (existentes e futuros) na rota `/ia/agentes/:id`:
1. **Anexar arquivos** (PDF, imagens, TXT/MD/DOCX)
2. **Gravar áudio pelo microfone** ou anexar arquivo de áudio para o agente "ouvir"

Como é tudo no componente único `AgenteChat.tsx`, qualquer agente novo herda automaticamente.

---

## Arquitetura

```text
Usuário ─► [📎 Anexo] [🎤 Áudio] [Textarea]
            │           │
            │           └─► MediaRecorder (webm/opus) ─► Edge: transcribe-audio (Lovable AI Whisper-equivalente OU OpenAI)
            │                                            └─► retorna texto transcrito
            │
            └─► PDF/DOCX/TXT ─► extrai texto client-side (pdfjs-dist, mammoth)
                Imagem ─► converte para base64 e envia como `image_url` content part
                
        ▼
Mensagem enviada ao agente:
  - Texto digitado + [Transcrição: "..."] + [Anexo: nome.pdf — conteúdo extraído]
  - Para imagens (modelos multimodais): content multimodal `[{type:"text"}, {type:"image_url"}]`
```

---

## Mudanças

### 1. `src/pages/ia/AgenteChat.tsx`
- Adicionar estado: `attachedFiles: {name, type, textContent?, dataUrl?}[]`, `isRecording`, `isTranscribing`.
- Acima/à esquerda do botão Enviar, dois novos botões ícone:
  - **Paperclip** (📎) → abre `<input type="file" hidden>` aceitando `.pdf,.txt,.md,.docx,image/*`.
  - **Mic** (🎤) → toggle gravação via `MediaRecorder`. Pulsa vermelho quando gravando. Ao parar, envia blob para edge function `transcribe-audio` e mostra spinner "Transcrevendo…".
- Mostrar chips dos anexos pendentes acima do textarea (com X pra remover).
- No `handleSend`:
  - Extrair texto do PDF/DOCX/TXT no client (libs: `pdfjs-dist` para PDF, `mammoth` para DOCX, `FileReader` para TXT/MD).
  - Concatenar à mensagem do usuário: `texto + "\n\n[Anexo: nome.pdf]\n${textoExtraido}"`.
  - Se houver imagem **e** o modelo for multimodal (claude-*, gemini-*, gpt-5*), enviar como content array multimodal; caso contrário, avisar via toast que o modelo não suporta imagens.
  - Áudio transcrito vira parte do texto: `[Áudio transcrito]: "..."`.

### 2. Nova edge function: `supabase/functions/transcribe-audio/index.ts`
- Recebe `multipart/form-data` com `audio` (blob webm/ogg/mp3).
- Usa **OpenAI Whisper** via `OPENAI_API_KEY` (já comum) — endpoint `https://api.openai.com/v1/audio/transcriptions`, modelo `whisper-1`. Se não houver, fallback para Lovable AI (não suporta áudio nativo) — então requeremos `OPENAI_API_KEY`.
- Retorna `{ text: "..." }`.
- CORS habilitado, autenticação via JWT do usuário.
- Adicionar entrada em `supabase/config.toml` com `verify_jwt = true`.

### 3. `supabase/functions/chat-with-agent/index.ts`
- Aceitar `messages` cujo `content` seja **string OU array de content parts** (`{type:"text"|"image_url"}`).
- Roteamento Anthropic: converter `image_url` → `{type:"image", source:{type:"base64", media_type, data}}`.
- Roteamento Lovable AI Gateway / Perplexity: passar como está (formato OpenAI).
- Sem mudança no streaming.

### 4. Dependências (instalar)
- `pdfjs-dist` — extrair texto de PDF no browser
- `mammoth` — extrair texto de DOCX no browser

### 5. Persistência
- Salvar a mensagem completa (texto + anexos extraídos) em `intranet_agent_messages.content` como já é feito.
- **Não** vamos guardar o blob original do áudio nem do PDF nesta versão (apenas o texto), para manter simples e dentro do escopo.

---

## Secret necessário

`OPENAI_API_KEY` — para transcrição de áudio com Whisper. Se já estiver configurado, segue. Se não, vou pedir via `add_secret`.

> Alternativa se preferir: pular Whisper e gravar áudio apenas como anexo de arquivo (sem transcrição). Recomendo Whisper porque o pedido é "agente escutar o áudio".

---

## Fora de escopo (não mexer)

- `Pesquisa Jurisprudencial` (rota separada, não usa `AgenteChat`).
- Modelo/edge function dos agentes existentes.
- Visual do card e sidebar (já redesenhados).

---

## Resultado

Todo agente novo criado em `/ia/agentes` já vem com 📎 e 🎤 funcionando — zero configuração extra.
