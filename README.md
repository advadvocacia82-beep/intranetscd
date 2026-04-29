# Welcome to your Lovable project

## Project info

**URL**: https://lovable.dev/projects/REPLACE_WITH_PROJECT_ID

## How can I edit this code?

There are several ways of editing your application.

**Use Lovable**

Simply visit the [Lovable Project](https://lovable.dev/projects/REPLACE_WITH_PROJECT_ID) and start prompting.

Changes made via Lovable will be committed automatically to this repo.

**Use your preferred IDE**

If you want to work locally using your own IDE, you can clone this repo and push changes. Pushed changes will also be reflected in Lovable.

The only requirement is having Node.js & npm installed - [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating)

Follow these steps:

```sh
# Step 1: Clone the repository using the project's Git URL.
git clone <YOUR_GIT_URL>

# Step 2: Navigate to the project directory.
cd <YOUR_PROJECT_NAME>

# Step 3: Install the necessary dependencies.
npm i

# Step 4: Start the development server with auto-reloading and an instant preview.
npm run dev
```

**Edit a file directly in GitHub**

- Navigate to the desired file(s).
- Click the "Edit" button (pencil icon) at the top right of the file view.
- Make your changes and commit the changes.

**Use GitHub Codespaces**

- Navigate to the main page of your repository.
- Click on the "Code" button (green button) near the top right.
- Select the "Codespaces" tab.
- Click on "New codespace" to launch a new Codespace environment.
- Edit files directly within the Codespace and commit and push your changes once you're done.

## What technologies are used for this project?

This project is built with:

- Vite
- TypeScript
- React
- shadcn-ui
- Tailwind CSS

## How can I deploy this project?

Simply open [Lovable](https://lovable.dev/projects/REPLACE_WITH_PROJECT_ID) and click on Share -> Publish.

## Can I connect a custom domain to my Lovable project?

Yes, you can!

To connect a domain, navigate to Project > Settings > Domains and click Connect Domain.

Read more here: [Setting up a custom domain](https://docs.lovable.dev/features/custom-domain#custom-domain)

---

## Integração ADVBox — Agendamento Automático (Scheduled Functions)

O `pg_cron` está bloqueado neste projeto (permission denied no schema `cron`). Para automatizar a sincronização ADVBox, configure manualmente no painel Supabase:

1. Acesse **Edge Functions** → `advbox-orchestrator-tick` → **Schedule**.
2. Cron sugerido: `*/15 * * * *` (a cada 15 minutos).
3. O orquestrador decide internamente o que rodar:
   - **Toda chamada (~15min)**: `advbox-movements-sync` (incremental).
   - **A cada 1h** (minuto < 15): `advbox-lawsuits-sync`, `advbox-tasks-sync`, `advbox-clients-sync`.
   - **A cada 6h** (00, 06, 12, 18 UTC): `advbox-backfill-movements` (1 janela de 150 processos).

### Sincronização manual
Acesse **Configurações → Integrações** na intranet e use os botões de "Sincronizar Agora".

### Testar Conexão
Mesma tela tem o botão **Testar Conexão** que consulta `/lawsuits?limit=1` (não usa `/users` porque retorna 401) e mostra latência + total de processos.

### Tabelas locais espelhadas
- `advbox_lawsuits` · `advbox_movements` · `advbox_tasks` · `advbox_clients`
- `advbox_dashboard_cache` (singleton com contadores e progresso de backfill)
- `advbox_sync_runs` (auditoria de cada execução)

### Hard-block 9.900 do `/last_movements`
A API ADVBox limita o offset máximo em ~9.900. A função `advbox-backfill-movements` itera por processos individuais (`?lawsuit_id=`) para cobrir o histórico completo, em janelas de 150 processos por execução, com sleep(2s) entre cada batch (rate limit ~30 GETs/min).
