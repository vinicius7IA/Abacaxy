# Notificações painel → Caxy

Quando o Presidente aprova (ou pede ajuste) no painel, ou o agente `assistente-aprovacao` usa `abacaxy_aprovar_video` (aprovar **e** ajuste), o servidor cria **na mesma transação da decisão** uma linha em `notificacoes_caxy` (ponto único: `abacaxi_video_etapa`). Não depende de front nem de polling.

- Tipos: `aprovacao` | `ajuste`. Payload: `{tipo, video_id, canal_id, titulo, aprovador, decidido_em, nota, agendado_para}`.
- Idempotência: `chave_idempotencia = video_id | decidido_em | tipo` (única).
- Status: `pendente` → `enviado` | `falhou`. `tentativas`, `ultimo_erro` e `tentativas_log` (cada tentativa: hora, HTTP, ok, erro).

## Entrega 1 — MCP (já funciona)
`abacaxy_notificacoes_caxy` — `acao=listar` (pendentes + falhas; `incluir_enviadas=true` para o histórico) e `acao=marcar_entregue` com `id`/`ids`. O Caxy chama no início de cada execução.

## Entrega 2 — Webhook (liga quando a env existir)
Vercel → Environment Variables: `CAXY_WEBHOOK_URL` (https) e `CAXY_WEBHOOK_SECRET`. Sem as duas, a notificação fica `pendente` (nada se perde). POST JSON com cabeçalhos `X-Abacaxy-Signature: sha256=<HMAC-SHA256(secret, corpo bruto)>`, `X-Abacaxy-Timestamp`, `X-Abacaxy-Notificacao`, `X-Abacaxy-Evento`. 3 tentativas (0 s, 0,3 s, 0,9 s); cada uma registrada; falhou = 3 tentativas sem 2xx, e as próximas chamadas (aprovação, MCP, polling do painel a cada ~20 s) tentam de novo até 6 no total. Receptor: recalcular o HMAC do corpo bruto e comparar em tempo constante.

## Observação sobre a migration 039 (etapas únicas)
O gancho está em `abacaxi_video_etapa` (migration 040). Se a 039 for reaplicada, a nova `abacaxi_video_etapa` precisa manter este trecho antes do `return`:
`if v_acao in ('aprovar','ajuste') then perform private.caxy_notificar(case when v_acao='aprovar' then 'aprovacao' else 'ajuste' end, v_ep, v_ator, v_nota, v_agora); end if;`

---
# Fato externo: agendado / no ar sem aprovação registrada
Regra (migration 043, `abacaxi_video_etapa`): um cartão que ainda não passou pela aprovação (ex.: preso em Montagem) pode ir **direto** para Agendado ou No ar quando o vídeo **já foi agendado/publicado fora do app** e quem move informa a evidência:
- `abacaxy_move_video` com `fase=no_ar` + `url_publica` (link público real, https; `data_publicacao` se souber, padrão = hoje), ou
- `fase=agendado` + `agendado_para` (data/hora reais, ISO 8601).

Sem a evidência o banco recusa (P0001, mensagem diz o que informar). O que **não** acontece: nenhuma revisão/aprovador é criada (`revisao` segue `null`), **nenhuma notificação de aprovação** em `notificacoes_caxy` (só aprovar/ajuste geram), e **aprovar continua exigindo o caminho atual** (Presidente no painel ou `assistente-aprovacao` via `abacaxy_aprovar_video`, a partir da Revisão). O cartão fica marcado com `fato_externo {tipo: publicado|agendado, por, ator_tipo, em, da_etapa, nota}` para auditoria. Cartões já aprovados seguem o fluxo normal (sem exigir evidência extra). Esta regra não substitui a aprovação de vídeos novos: é só para regularizar o que já aconteceu.
