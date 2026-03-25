

## Plano: Vídeo + Mensagens Personalizadas — Aniversariantes

### Escopo

Expandir o submenu Aniversariantes com upload de vídeo, editor de mensagens com templates salvos, e envio de vídeo+texto via Z-API. Requer: 1 migration, 1 update na edge function, 1 rewrite do frontend.

---

### Parte 1 — Banco de Dados

**Migration:** Criar tabela `birthday_message_templates` e bucket de storage.

```sql
-- Tabela de templates de mensagem
CREATE TABLE public.birthday_message_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  message TEXT NOT NULL,
  video_url TEXT,
  is_default BOOLEAN DEFAULT false,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.birthday_message_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can manage templates"
  ON public.birthday_message_templates FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Bucket para vídeos de aniversário
INSERT INTO storage.buckets (id, name, public) VALUES ('birthday-videos', 'birthday-videos', true);

CREATE POLICY "Authenticated users can upload birthday videos"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'birthday-videos');

CREATE POLICY "Anyone can view birthday videos"
  ON storage.objects FOR SELECT TO public
  USING (bucket_id = 'birthday-videos');

CREATE POLICY "Authenticated users can delete birthday videos"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'birthday-videos');
```

---

### Parte 2 — Edge Function: Envio com Vídeo

**Arquivo:** `supabase/functions/send-birthday-greetings/index.ts`

Atualizar para:
1. Buscar template padrão (`is_default = true`) da tabela `birthday_message_templates`
2. Se template tem `video_url`, enviar vídeo via Z-API endpoint `/send-video` com mensagem como caption
3. Se não tem vídeo, manter comportamento atual (só texto)
4. Fallback: se envio de vídeo falhar, tentar enviar só texto

A edge function `zapi-send-message` já suporta `messageType: "image"` — adicionar suporte a `"video"` usando endpoint `/send-video` do Z-API (body: `{ phone, video: url, caption }`).

---

### Parte 3 — Frontend: AdvboxAniversariantes.tsx

**Arquivo:** `src/pages/advbox/AdvboxAniversariantes.tsx`

Adicionar nova aba **"Configurações"** ao `Tabs` existente (ao lado de Aniversariantes e Histórico):

**Seção 1 — Upload de Vídeo:**
- Upload para bucket `birthday-videos` via Supabase Storage
- Preview do vídeo (tag `<video>`) quando URL existe
- Botão substituir / remover vídeo
- Validação: `.mp4`, `.mov`, max 20MB

**Seção 2 — Editor de Mensagem:**
- Lista de templates salvos (cards)
- Campo de texto editável com variáveis `{{NOME_DO_CLIENTE}}`, `{{DATA}}`
- Campo "Nome do modelo"
- Botão "Salvar modelo" — insert na tabela
- Botão "Definir como padrão" — toggle `is_default`
- Preview da mensagem com variáveis substituídas

**Seção 3 — Envio:**
- Envio manual agora usa template padrão + vídeo (se configurado)
- Envio de teste também envia vídeo quando disponível
- Envio automático busca template padrão da tabela

**Mudanças no `handleSendGreeting`:**
- Buscar template padrão
- Se tem `video_url`: `messageType: "video"`, `fileUrl: video_url`, `content: message`
- Se não tem: `messageType: "text"`, `content: message`

**Mudanças no `TestSendDialog`:**
- Adicionar checkbox "Incluir vídeo" (se vídeo configurado)
- Enviar com ou sem vídeo conforme seleção

---

### Parte 4 — Edge Function: Suporte a Vídeo

**Arquivo:** `supabase/functions/zapi-send-message/index.ts`

Adicionar bloco para `type === "video"`:
```typescript
} else if (type === "video") {
  zapiEndpoint = "/send-video";
  zapiBody = { phone: recipient, video: fileUrl, caption: content || "" };
}
```

---

### Resumo de Arquivos

| Acao | Arquivo |
|------|---------|
| Migration | Tabela `birthday_message_templates` + bucket `birthday-videos` |
| Editar | `supabase/functions/zapi-send-message/index.ts` — suporte a vídeo |
| Editar | `supabase/functions/send-birthday-greetings/index.ts` — usar template + vídeo |
| Reescrever | `src/pages/advbox/AdvboxAniversariantes.tsx` — aba config, upload, editor, envio com vídeo |

