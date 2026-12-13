# Escritas e leituras pesadas (57014)

**Causa medida:** `datasets.episodios` guardava os 275 cartões numa única linha de 5,3 MB (87,5% texto longo). Cada escrita reescrevia a linha inteira (0,6–2,2 s), os escritores se enfileiravam nela e o papel `anon` tinha `statement_timeout` de 3 s — cabiam ~3–5 escritores simultâneos; o resto recebia `57014`. `abacaxi_read` (overview/queue/list) custava ~370 ms. Os gatilhos (normalizar, push) pesavam pouco; compressão `EXTERNAL` piorou; `lz4` ajudou (705 → 441 ms por escrita sozinho).

**Correção (migration 042):** textos > 800 caracteres vão para `episodio_textos` (o cartão guarda 600 caracteres + `texto_parcial`/`texto_tam`/`texto_em_tabela`; `abacaxi_entrega_texto` devolve o texto inteiro). `abacaxi_video_producao` grava assim novos textos longos. Linha de 5,3 → 1,1 MB; `registrar_etapa` ~50 ms (máx. 92); leitura geral ~75–125 ms. Compressão `lz4`; `statement_timeout` do `anon`/`authenticated` 8 s. `rpc()` (api/_lib.js) tenta até 3x em 57014 com pausa aleatória curta e dentro do orçamento da função.

**Limite restante:** todos os cartões ainda moram numa linha só (1,1 MB), então escritas continuam em fila (~20/s de capacidade; 20 simultâneas ≈ 1 s no total). Acima de dezenas de escritores simultâneos por segundo, ou se a linha voltar a crescer (outros campos grandes), o gargalo reaparece: o passo seguinte é uma linha por cartão.

---
# abacaxy_report_agent_run: 23514 em `resultado` (13/12)
Constraint **`agente_execucoes_resultado_check`**: `resultado` só aceita `em_execucao | concluido | parcial | falhou | bloqueado` (é o *estado*). Os payloads de 02:00 e 02:05 do `sincronizar-abacaxy` traziam uma frase ("275 cartoes conferidos; …") nesse campo; isolado campo a campo no banco, **trocar só `resultado` por `concluido` basta**, nenhum outro campo importa. Não é intermitente no banco: toda frase livre é recusada; "passou" nas 01:45/01:50 porque o agente mandou o estado. Sem relação com `sincronizador` duplicado nem com `cargo_id` null. O check está certo e não foi afrouxado.
Ajuste na sincronização: `resultado: "concluido"` e a frase em `resumo`. O servidor agora declara o enum no esquema da ferramenta e devolve um erro claro (sem gravar) antes do banco, também em `/api/ingest`.
