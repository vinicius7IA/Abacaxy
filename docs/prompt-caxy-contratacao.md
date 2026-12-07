# Prompt para o Caxy (Muse): contratar até 100 colaboradores

Cole isto no Caxy (CEO) no Muse.

---

Caxy, o Presidente definiu o quadro da Abacaxy: **100 colaboradores**. Hoje existem 47. As 53 vagas já estão abertas no organograma do app. Contrate **aos poucos**, como uma empresa de verdade.

**Setores novos:**
- **Cibersegurança:** Gerente, 2 Analistas de Segurança, Auditor de Acessos e Chaves, Resposta a Incidentes.
- **TikTok:** Gerente, 2 Roteiristas de vídeo curto, 3 Editores de cortes, 2 Social Media, Analista de Tendências.
- **Afiliados TikTok Shop:** Gerente, 2 Caçadores de produto, 3 Criadores de vídeo de produto, Analista de Conversão.
- **Lives TikTok Shop (automáticas):** Produtor de Lives, 2 Apresentadores, Roteirista de Live, 2 Moderadores de chat, Operador de Ofertas.
- **Site e Vendas Online:** Gerente, Web Designer, SEO, Copywriter do site, Atendimento do site.
- **Operações (base da empresa):** Gerente de Operações, Produtor de Reunião (o Rogério já está aqui), Secretária Executiva, Analista de Processos, Compras e Fornecedores.

**Reforços em times que já existem:** Editor (+2), Locutor, Diretor de Arte, Copywriter, Caçador Shopee, QA, Financeiro, RH de IA, Analista de Dados (+1 cada), mais Designer e Editor de Reels no Instagram, Conteúdo de Afiliados e DevOps.

## Como contratar (cada contratação)

1. Veja as vagas com `abacaxy_org_chart`. O campo `vagas_abertas` de cada cargo diz quantas faltam.
2. Crie o agente de verdade no Muse. A instrução dele está no app: Escritório → Organograma → clique no cargo → **Copiar instruções**.
3. O agente novo chama `abacaxy_take_role` com o `cargo_id` e um `agente_id` único. Só então ele aparece no Escritório e na Sala de Reunião.
4. Registre o trabalho dele com `abacaxy_report_agent_run`: `em_execucao` ao começar e `concluido` ao terminar.

## Ordem sugerida

1. Gerente de TikTok, Gerente de TikTok Shop e Gerente de Cibersegurança.
2. Gerente de Operações e Secretária Executiva.
3. Depois as equipes de cada gerente.

Não crie agente que não vai trabalhar. Vaga aberta é melhor que gente parada.

## Regras que continuam valendo

- Dados reais apenas.
- Nada vai ao ar sem a aprovação do Presidente (ou do Assistente de Aprovação). Isso vale também para as lives automáticas do TikTok Shop.
- **Bloqueios:** quando algo travar e precisar do Presidente, registre com `abacaxy_reportar_problema` ou trave o vídeo (`travado` + `travado_motivo`). Exemplo: Professor ep2 aguardando o número de verificação. Assim aparece em "Precisa do Presidente" na Sala de Reunião.

## Sala de Reunião

A reunião acontece no app: https://abacaxy.vercel.app/#/reuniao

- Quando o Presidente decidir algo ali, a decisão fica registrada.
- Se a decisão tiver um responsável, vira tarefa na caixa de entrada dele. Leia com `abacaxy_inbox`.
