# Áudio + transcrição na Sugestão por IA das Mensagens Internas

## Situação atual

Em `src/pages/comunicacao/Mensagens.tsx`, o popover "Sugerir mensagem com IA" (linhas 1076-1136) só permite **digitar** o contexto e gerar. Não há gravação de áudio nem transcrição.

A infraestrutura backend **já existe**:
- `voice-to-text` edge function (transcreve via Lovable AI / Gemini multimodal) → retorna `{ text }`.
- `ai-suggest-message` edge function → recebe `{ context, tone, conversationHistory }` e retorna `{ suggestion }`.

Falta apenas a **UI de gravação** dentro do popover de IA (idêntica ao projeto de referência), reaproveitando essas duas funções.

## Mudanças (todas em `src/pages/comunicacao/Mensagens.tsx`)

### 1. Imports
- Adicionar ícones do lucide-react: `MicOff`, `Square`.

### 2. Estado novo
```ts
const [isRecordingAi, setIsRecordingAi] = useState(false);
const [aiRecordingTime, setAiRecordingTime] = useState(0);
const [aiTranscribing, setAiTranscribing] = useState(false);

const aiMediaRecorderRef = useRef<MediaRecorder | null>(null);
const aiAudioChunksRef = useRef<Blob[]>([]);
const aiRecordingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
```

### 3. Funções novas (próximo a `handleAiSuggest`)
- `startAiRecording()`: pede microfone, escolhe MIME suportado (mesma lógica do `startRecording` existente), inicia MediaRecorder dedicado para IA, dispara timer.
- `stopAiRecording()`: chama `requestData()` + `stop()`. No `onstop`, monta o Blob, faz `arrayBuffer → base64`, invoca `voice-to-text`, preenche `aiContext` com o texto retornado e dispara `handleAiSuggest()` automaticamente para já gerar a mensagem.
- `cancelAiRecording()`: limpa chunks, remove handler `onstop`, para o recorder e o stream, zera estado/timer.
- Cleanup de timers em `useEffect` quando o popover fechar.

### 4. UI do popover (substituir o bloco entre linhas 1097-1134)

Adicionar antes do `Textarea`/dos botões de tom:

- **Quando NÃO está gravando nem transcrevendo:** mostrar o textarea + chips de tom + botão "Gerar" (atual) **e** um botão extra "Gravar áudio" (ícone `Mic`) acima ou ao lado do textarea, com legenda "ou descreva por áudio".
- **Quando gravando:** ocultar textarea/chips/Gerar; mostrar barra com ícone `Mic` pulsando, contador `mm:ss`, botão vermelho "Parar e transcrever" (ícone `Square`) e botão "Cancelar" (ícone `X`).
- **Quando transcrevendo / gerando:** mostrar `Loader2` + texto "Transcrevendo áudio..." ou "Gerando mensagem...".

O fluxo é: gravar → parar → transcrever (preenche `aiContext`) → automaticamente chama `handleAiSuggest()` → joga a sugestão no `newMessage` (comportamento atual já preserva isso e fecha o popover).

### 5. Pequeno ajuste em `handleAiSuggest`
Aceitar receber o contexto opcionalmente como argumento (`handleAiSuggest(ctxOverride?: string)`) para permitir o disparo automático após a transcrição sem depender de re-render assíncrono do `setAiContext`.

## Backend

Nenhuma alteração — `voice-to-text` e `ai-suggest-message` já estão prontos e usam a estratégia Claude-first / Lovable AI já configurada no projeto.

## Resultado esperado

No popover roxo de IA das mensagens internas, o usuário poderá:
1. Digitar a descrição do que quer dizer **ou**
2. Clicar em "Gravar áudio", falar, parar — a IA transcreve automaticamente e já gera a mensagem sugerida no campo de envio, pronta para editar/enviar.

Equivalente ao comportamento do projeto de referência.
