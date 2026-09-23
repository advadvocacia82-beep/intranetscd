# Servidor de mídia — Transcrever Vídeos

Serviço com FFmpeg. Ele busca na fila da intranet os vídeos enviados, detecta o áudio e a duração, extrai o áudio (MP3 mono, 16 kHz, 32 kbps), corta em partes de 10 minutos com 3 segundos de sobreposição e envia cada parte para o armazenamento privado. A transcrição (OpenAI) roda na intranet.

## Publicar (Railway, Render ou Fly.io)
1. Crie um serviço a partir desta pasta. O `Dockerfile` já instala o FFmpeg.
2. Variáveis de ambiente:
   - `INTRANET_FUNCTIONS_URL` = `https://txopfbocqaznnirfvbvh.supabase.co/functions/v1`
   - `TRANSCRICAO_WORKER_SECRET` = o mesmo valor salvo nos Secrets da intranet
   - Opcionais: `CORTES_PARALELOS` (3), `SEGMENTO_SEGUNDOS` (600), `OVERLAP_SEGUNDOS` (3)
3. 1 GB de RAM e 1 vCPU são suficientes. Os arquivos temporários ficam em disco e são apagados após cada parte.

Com o serviço ligado, a tela mostra "Servidor de mídia ativo". Desligado, mostra "Servidor de mídia indisponível" e não inicia novas transcrições. Saúde: GET / na porta PORT.
