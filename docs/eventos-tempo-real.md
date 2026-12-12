# Eventos em tempo real

Em vez de um agente ler tudo de 5 em 5 minutos, quem faz o fato avisa o app na hora.

## POST /api/eventos
`Authorization: Bearer <INGEST_TOKEN>` — sem token válido: 401.

```json
{"id":"uuid-do-emissor","tipo":"video.publicado","ocorreu_em":"2026-12-12T12:00:00Z","fonte":"upload-fila-youtube","dados":{}}
```

| tipo | dados (* obrigatório) | efeito |
|---|---|---|
| `video.publicado` | video_id*, canal_id, url_publica*, data_publicacao | etapa 12 No ar + url + data (aceita card da Revisão em diante) |
| `video.agendado` | video_id*, canal_id, agendado_para*, url_publica | etapa 11 Agendado (exige Aprovado com checklist de upload completo) |
| `video.aprovado` | video_id*, canal_id, agente_id, nota | etapa 10 Aprovado (agente_id precisa ser do cargo assistente-aprovacao, mesma regra do MCP) |
| `video.upload_revisao` | video_id*, canal_id, video_revisao_url*, thumb_url | etapa 9 Revisão + link (e thumb); exige Montagem 100% (arquivo do vídeo + vídeo Não listado) |
| `video.etapa_mudou` | video_id*, canal_id, etapa* (1–9) ou fase, nota | move o card |
| `metricas.snapshot` | data*, fonte_coleta, canais:{canal_id:{inscritos,views_total,videos_publicos}}, shopee:{vendas_brl,cliques_30d} | UPSERT por dia; null não apaga, ausente não mexe |
| `venda.registrada` | valor_brl*, origem, produto, data | receita realizada em Financeiro (dispara o aviso/celebração) |

Respostas: `200 {ok:true, aplicado:"..."}`, `200 {ok:true, duplicado:true}` (mesmo `id`), `422 {ok:false, erro}` (campo faltando, card inexistente, transição inválida). Tudo-ou-nada em transação; o evento fica em `eventos_recebidos` (com `erro` quando 422). Reenviar o mesmo `id` de um evento que **falhou** tenta de novo. Cada evento aplicado entra na timeline (`atividades`, ator = `fonte`).

## Webhook do YouTube (WebSub)
`GET|POST /api/webhooks/youtube` (público). GET devolve `hub.challenge`. POST lê o Atom, casa o videoId com `url_publica`/`video_revisao_url` de um card (senão, título exato) e marca publicado (fonte `youtube-websub`). Sem card: órfão em `eventos_recebidos` (`aplicado=false`, `erro='sem card correspondente'`), nada é criado. Com `YOUTUBE_WEBSUB_SECRET` definido, valida `X-Hub-Signature` (HMAC-SHA1) e recusa com 403.

**Renovação:** Vercel Cron (`vercel.json`, a cada 3 dias) chama `/api/webhooks/youtube/renovar`, que reassina os 4 canais (lease de 5 dias). Autenticação: `INGEST_TOKEN` ou `CRON_SECRET` (a Vercel envia `CRON_SECRET` no cron — defina a variável). Para assinar agora: `curl -H "Authorization: Bearer $INGEST_TOKEN" https://abacaxy.vercel.app/api/webhooks/youtube/renovar`.

## Painel em tempo real
Gatilhos no banco (datasets, metricas_snapshots, atividades, financeiro_lancamentos) mandam um broadcast `mudou` (só o nome da tabela, nenhum dado) no canal `abacaxy-painel`. O painel (`assets/js/app.js`) escuta por WebSocket e relê pelo caminho autenticado de sempre (`/api/data`), redesenhando só a tela atual. Por que não `postgres_changes`: o login do painel não é Supabase Auth e as tabelas têm RLS sem policies, então `postgres_changes` não entregaria nada ao navegador, e liberar SELECT ao `anon` exporia os dados. O polling de 12 s continua como rede de segurança (48 s com o canal aberto).
