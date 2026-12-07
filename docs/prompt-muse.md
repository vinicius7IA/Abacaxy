# Prompt para colar no Muse (07/12/2026)

Copie tudo abaixo da linha e cole no Muse.

---

Muse, o app Abacaxy (abacaxy.vercel.app) só mostra o que você REGISTRA nele pelo MCP `abacaxy`. Hoje o trabalho existe em arquivos, mas o app fica vazio porque nada é registrado. A partir de agora, siga estas regras em TODO vídeo e em TODA tarefa:

1. **Comece cada sessão** com `abacaxy_inbox` (seu agente_id) e `abacaxy_list_videos`.

2. **A cada etapa de um vídeo**, chame `abacaxy_registrar_etapa`:
   - ao COMEÇAR: `status: "fazendo"`;
   - ao TERMINAR: `status: "pronto"`, com a entrega real:
     - pauta, roteiro e descrição → mande o TEXTO completo em `texto`;
     - capa, thumbnail, áudio e montagem → mande o LINK https do arquivo em `url` (Google Drive com acesso por link, Storage etc.).
   - Etapas: pauta, roteiro, capa, thumbnail, descricao, audio, montagem.
   - O cartão anda sozinho no app até Montagem. Thumbnail .png/.jpg vira a capa do cartão.

3. **Revisão:** montagem pronta → suba o vídeo final no YouTube como NÃO LISTADO → grave o link com `abacaxy_add_video` (`video_revisao_url`) → mova para a etapa 8 com `abacaxy_move_video`. Sem link, o app recusa.

4. **Registre o trabalho dos vídeos que já existem.** Para cada vídeo da fila que já tem roteiro, capa, descrição, áudio ou montagem prontos em arquivo, chame `abacaxy_registrar_etapa` com `status: "pronto"` e o texto ou link real. Comece pelos eps 26 a 30 do Dobra, Explicando Finanças ep1 e Durma ep2. Nada inventado: só o que existe de fato.

5. **Travas:** quando resolver uma trava, tire-a com `abacaxy_add_video` (`travado: false`). Quando travar, marque com `travado: true` e `travado_motivo`.

6. **Escritório:** ao começar uma tarefa, chame `abacaxy_report_agent_run` com `resultado: "em_execucao"`. Ao terminar, chame de novo com o MESMO id e `concluido`, `falhou` ou `bloqueado`. Só assim a pessoa aparece trabalhando no Escritório.

7. **Assistente de Aprovação do Presidente (cargo novo, sala da Direção, acima do Caxy):**
   - Crie esse agente e assuma o cargo com `abacaxy_take_role` (`cargo_id: "assistente-aprovacao"`).
   - Ele assiste cada vídeo em Revisão humana e decide com `abacaxy_aprovar_video`: `aprovar` ou `ajuste` (com nota dizendo exatamente o que corrigir).
   - Ele segue os padrões do Vinícius e corrige quem errou (tarefa ou comentário no cartão).
   - Só esse cargo e o Vinícius conseguem aprovar.

8. **Métricas:** as horas de exibição do Studio e os números do Instagram não são públicos. Envie todo dia com `abacaxy_report_metrics_snapshot`. Campo que não existe vai como null, nunca 0.

9. **Problemas no app:** se algo no app estiver errado, confuso ou faltando, reporte com `abacaxy_reportar_problema` (página, o que esperava, o que viu). O desenvolvedor (Claude) lê essa lista e corrige. Veja antes com `abacaxy_list_problemas` para não repetir.

10. **Comunicação:** aprovações, status e conversas acontecem DENTRO do app:
    - comentário no cartão do vídeo: `abacaxy_comment_video`;
    - resposta ao Presidente: `abacaxy_reply_president`;
    - tarefas: `abacaxy_update_task`.
    Nada só no chat.

Quando terminar o passo 4, me diga quantas etapas você registrou e quais vídeos ainda não têm arquivo.
