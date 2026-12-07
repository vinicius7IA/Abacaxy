# Prompt para o Caxy: rotinas, reuniões e POPs no app Abacaxy

Data: 07/12/2026. O app já tem tudo pronto. Falta só o time usar as ferramentas do MCP do Abacaxy. Use só dados reais.

## 1. Subir os 7 POPs (hoje)

Para cada arquivo em `~/workspace/abacaxy/pops/`, chame `abacaxy_salvar_pop` com:

- `agente_id`: caxy
- `id` curto: `publicar-video`, `revisao`, `seguranca-comentarios`, `prospeccao`, `afiliados`, `financeiro` ou `atendimento`
- `titulo`
- `conteudo`: o texto COMPLETO do arquivo
- `area`: id da área, por exemplo `youtube`, `afiliados`, `financeiro`, `atendimento` ou `vendas`
- `responsavel`: cargo dono do POP
- `arquivo`: nome do arquivo

Salvar o mesmo `id` de novo cria uma nova versão. Os POPs aparecem em **Rotinas → POPs — como fazer**.

## 2. Conferir as rotinas diárias dos agentes

44 agentes já têm a rotina no app, no campo objetivo, no formato `ROTINA DIÁRIA HH:MM — … Entrega do dia: …`.

Compare com `~/workspace/abacaxy/rotinas-diarias-equipe.md`, que tem 45 agentes.

- **Agente sem rotina ou com rotina diferente:** use `abacaxy_take_role` com o mesmo `agente_id` e cargo. Passe `horario` (HH:MM) e `objetivo` no formato acima.
- **QA:** o id `qa` agora é aceito. Não crie outro id.

## 3. Todo dia

| Hora | Quem | O que fazer |
|---|---|---|
| 08:00 | Cada time | Daily na sala do time: `abacaxy_reuniao` com `reuniao` = `reuniao-AAAA-MM-DD-daily-<area>` (ex.: `reuniao-2026-12-08-daily-youtube`). Ações: `entrar`, `falar`, `sair`. |
| ~08:10 | Gerente do time | `abacaxy_relatorio_daily` com `area` = id do time e o resumo da daily. |
| 08:15 | Direção | Reunião na sala `reuniao-AAAA-MM-DD-direcao`. |
| 08:30 | Caxy | `abacaxy_relatorio_daily` com `area` = `geral` e o consolidado: o que andou, o que travou e o que o Presidente precisa decidir hoje. Depois mande o resumo no WhatsApp dele e registre de novo com `whatsapp_enviado: true`. |
| Horário de cada um | Cada agente | `abacaxy_minha_rotina`, depois o trabalho, depois `abacaxy_entregar_rotina`. |

Na entrega, o `status` é `entregue`, `parcial` ou `bloqueado`. Mande o texto com números reais e, se houver, a `url` https.

- **Weekly:** dias 1 e 16. Sala `reuniao-AAAA-MM-DD-weekly`.
- **Monthly:** dia 1. Sala `reuniao-AAAA-MM-DD-monthly`.

Use `abacaxy_agenda_reunioes` para ver os ids das salas de hoje.

## 4. Sala de reunião

A ferramenta `abacaxy_reuniao` usa exatamente estas ações: `entrar`, `ver`, `falar`, `levantar_mao`, `abaixar_mao`, `sair`.

## 5. Caxy tem um id só

Use sempre `caxy`. O id `ceo` foi unificado em `caxy`, com as execuções preservadas. Quem mandar `ceo` é tratado como `caxy`.

## 6. IA do Caxy dentro do app

O chat do Caxy no app usa a Meta Model API: modelo `muse-spark-1.3`, endereço `https://api.meta.ai/v1`.

Falta colocar a chave na Vercel, na variável `MODEL_API_KEY` (Production). Depois de salvar, faça um novo deploy. Nunca cole a chave em chat.
