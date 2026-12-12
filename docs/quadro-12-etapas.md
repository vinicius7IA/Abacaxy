# Quadro de Produção: 12 etapas ÚNICAS

**Nenhuma etapa combina duas coisas.** `etapa` = posição 1–12 = coluna do quadro:

| # | fase | responsável | campo | pronto quando |
|---|---|---|---|---|
| 1 | pauta | pauteiro | `producao.pauta` | entrega pronta com o texto da pauta |
| 2 | roteiro | roteirista do canal | `producao.roteiro` | entrega pronta com o texto do roteiro |
| 3 | capa | diretor de arte | `capa_url` | imagem https da **capa do livro/produto**, diferente da thumbnail |
| 4 | thumbnail | diretor de arte | `thumb_url` | imagem https da **miniatura do YouTube**, diferente da capa |
| 5 | descricao | Sofia (social) | `producao.descricao` | título, descrição e tags (texto) |
| 6 | afiliado | gerente de afiliados | `afiliado` | `afiliado.url` + `sub_id` + `comissao_pct` |
| 7 | audio | locutor | `producao.audio` | **link https do arquivo** (pronto sem arquivo não vale) |
| 8 | montagem | editor | `producao.montagem` + `video_revisao_url` | **arquivo** do vídeo final + vídeo Não listado no YouTube |
| 9 | revisao | Presidente / Assistente de Aprovação | `revisao` | vídeo assistido e aprovado (ajuste devolve para Montagem) |
| 10 | aprovado | Presidente | checklist de upload | aprovação + vídeo + thumbnail + descrição + afiliado |
| 11 | agendado | publicador | `agendado_para` | data/hora **reais** do agendamento no Studio |
| 12 | no_ar | publicador | `url_publica` + `data_publicacao` | link público e data |

## Regras (no banco: `private.etapa_falta`, `abacaxi_video_etapa`, `abacaxi_video_producao`)
- **O cartão só avança quando a etapa de onde sai está 100% concluída.** Se não está, o banco recusa e lista o que falta (também em `falta` de cada cartão, no painel e no MCP). Voltar etapa é livre nas 8 primeiras; ajuste na Revisão volta para Montagem com nota.
- **Entrega conferível:** pauta/roteiro/descrição = texto; capa/thumbnail = imagem https (e diferentes entre si); afiliado = url + sub_id + comissão; áudio/montagem = url https do arquivo. `registrar_etapa` com "pronto" sem isso é recusado.
- Registrar a entrega de uma etapa só vale quando o cartão está nela (ou além, para refazer): não dá para pular. Quando a etapa fecha 100% o cartão avança sozinho (e segue enquanto a próxima já estiver completa, até Revisão).
- Aprovado ≠ Agendado ≠ No ar: Agendado exige `agendado_para`; No ar exige `url_publica` (+ data).
- Cada cartão traz `etapa_pronta`, `falta`, `responsavel_etapa`, `etapas_status` (de cada etapa: `pronta | fazendo | pendente | sem_prova`) e `alertas` de auditoria (`capa_igual_thumb`, `aprovado_sem_agendamento`, `audio_pronto_sem_arquivo`, `montagem_pronta_sem_arquivo`, `sem_afiliado`). `sem_prova` = o cartão já passou da etapa sem a entrega conferível (herança que a auditoria expôs; nada foi apagado nem regredido).

## MCP
- **A numeração antiga (1–11) acabou.** Números soltos em `abacaxy_move_video` / `abacaxy_add_video` são recusados com a tabela das etapas; use `fase`.
- `abacaxy_etapas`: as 12 etapas com responsável, campo e critério. `abacaxy_production_queue`: `colunas` com as 12 (cada vídeo com `falta`). `abacaxy_list_videos`: filtros `fase`, `etapa` (1–12), `alerta`. `abacaxy_registrar_etapa`: `afiliado` e critérios acima. `abacaxy_overview`: `videos_por_fase` e `auditoria_quadro`.
- `abacaxy_aprovar_video`: aprovar → etapa 10; ajuste → etapa 8 (Montagem).

## Migração (`20261212000039_etapas_unicas.sql`)
Backups: `episodios_backup_etapas_unicas` e `video_eventos_backup_etapas_unicas`. Etapa antiga ≤4 e 5 não mudam; 6–11 viram 7–12 (a antiga "5 = Descrição + afiliado" ficou na Descrição). Histórico de movimentos renumerado igual. O link de afiliado que vivia dentro do texto da descrição virou `afiliado.url` (`origem: extraido_da_descricao`); `sub_id` e comissão seguem pendentes. Nenhum comentário, trava ou link foi alterado.

## Animações
`assets/js/cenas.js`: cada etapa mostra o agente dela fazendo a tarefa (reusa os retratos do Escritório). Nos cartões, os 3 primeiros de cada coluna animam; os demais animam ao passar o mouse.
