# Quadro de Produção em 12 etapas

Ordem: **Pauta → Roteiro → Capa → Thumbnail → Descrição → Link de afiliado → Áudio → Montagem → Revisão → Aprovado → Agendado → No ar**

## Modelo (compatível com agentes antigos)
- `etapa` (1–11) **não mudou de significado**: 7 Montagem, 8 Revisão, 9 Aprovado, 10 Agendado, 11 Publicado/No ar. Quem já manda `etapa` continua igual.
- A única etapa antiga que virou duas colunas é a 5 ("Descrição + afiliado"): `fase = descricao` e `fase = afiliado` (as duas têm `etapa = 5`).
- Campos novos no cartão: `fase` (id da coluna), `fase_ordem` (1–12), `capa_url` (capa do livro/produto, **≠** `thumb_url`, a miniatura do YouTube), `afiliado {url, sub_id, comissao_pct, comissao_por_venda_brl, loja, preco_brl, plataforma}`, `etapa_sub` (ex.: "Pronto p/ upload"). `agendado_para` aparece no card de Agendado; `url_publica` no de No ar.
- Um gatilho no banco (`normalizar_episodios`) mantém `fase`, `fase_ordem` e `etapa_label` coerentes com `etapa` em qualquer gravação, inclusive de código antigo.
- Entregas por etapa (`producao.<chave>`): ganhou `afiliado`. `capa` pronta com imagem grava `capa_url`; `thumbnail` pronta grava `thumb_url`.
- Descrição pronta **sem** link de afiliado deixa o cartão na coluna Link de afiliado até alguém registrar o afiliado. Se o cartão já tem `afiliado.url`, ou o texto da descrição traz link Shopee/Amazon, a etapa do afiliado fecha junto e o cartão segue para o Áudio (agentes antigos não param).

## MCP (tudo que existia continua; só acrescenta)
- `abacaxy_move_video`: `etapa` (1–11) **ou** `fase`.
- `abacaxy_production_queue`: `colunas` com as 12 etapas (ordem, total, vídeos; `agendado_para` em Agendado, `url_publica` em No ar) + os 6 grupos antigos.
- `abacaxy_list_videos`: filtro `fase`; devolve `fase`, `fase_ordem`, `capa_url`, `afiliado`, `etapa_sub`.
- `abacaxy_registrar_etapa`: `etapa` aceita `afiliado` (com `url` e/ou `afiliado:{sub_id, comissao_pct...}`).
- `abacaxy_add_video`: `capa_url`, `afiliado`, `fase` (ao criar).
- `abacaxy_overview`: `videos_por_fase`.

## Migração
`20261212000037_quadro_12_etapas.sql`: cópia de segurança em `episodios_backup_20261212`; só acrescenta `fase`/`fase_ordem` e troca rótulos; os 17 cartões "Pronto p/ upload" ganharam `etapa_sub` com o rótulo antigo. Nenhuma etapa, comentário, link de revisão ou trava foi alterado.

## Animações
`assets/js/cenas.js` + `assets/css/cenas.css`: cada etapa mostra o agente dela fazendo a tarefa (reusa os retratos do Escritório; só muda a pose/ação). Cabeçalho de cada coluna anima; nos cartões, os 3 primeiros de cada coluna animam e os outros animam ao passar o mouse. Respeita "reduzir movimento".
