# CONTRACT.md — Contrato de montagem do Abacaxi (Caxy)

**Versão:** fundação 1.0.0 — Fase 4 (parte 1), 06/12/2026
**Atualização:** montagem final (Fases 5–7), 06/12/2026 — desvios dos módulos e
correções de dados registrados na §10; tabela de rotas do §2 alinhada com os
`data:` reais dos módulos.
**O que é:** este documento é o contrato que todos os módulos da Fase 4 seguem.
A fundação (shell + roteador + JSONs + CSS) já existe em `~/workspace/caxy-app/reestruturacao/build/fundacao/`
e será copiada para o repo `vinicius7IA/Abacaxy` (branch `main`) na hora do deploy.
**Nada aqui foi escrito no GitHub ainda.**

---

## 1. O que a fundação entrega (não reescrever)

| Arquivo | Papel |
|---|---|
| `index.html` | Shell único: portão de senha + sidebar + `<main id="app">` + rodapé. Contém o resumo estático mínimo (KPIs 06/12) para o caso de JS desabilitado. |
| `assets/css/design-system.css` | Único CSS. Todos os tokens e componentes (ver `design-system.md`). |
| `assets/js/app.js` | Bootstrap: gate, roteador por hash, carregamento dos JSONs, sidebar, utilitários. Expõe `window.Abacaxi`. |
| `assets/img/caxy-mascote.txt` | Data URI do mascote (extraído do `index.html` atual do repo). O `app.js` injeta em todo `[data-mascote]`. |
| `data/*.json` | A única fonte de verdade. Nenhum número, link ou nome de episódio vive em HTML/JS. |
| `data/historico/2026-12-06.json` | Snapshot imutável do dia. |

---

## 2. Como uma página se registra

Cada área é um módulo JS próprio em `assets/js/pages/<area>.js`, carregado pelo
`index.html` com `<script src="assets/js/pages/<area>.js"></script>` **depois** do
`app.js` (o registro depende de `window.Abacaxi` já existir). Não há corrida:
o `render()` do roteador é assíncrono (busca os JSONs antes de chamar
`page.render`), e os scripts dos módulos executam de forma síncrona antes de
qualquer `fetch` resolver — ou seja, todos os `registerPage` já aconteceram
quando o primeiro render chama a página.

```js
Abacaxi.registerPage({
  id: 'producao',                 // único, igual ao id da área na sidebar
  rota: '/producao',              // rota hash (sem '#'); ':param' casa 1 segmento
  titulo: 'Produção',             // título da página (usado no placeholder/erro)
  data: ['episodios'],            // JSONs que a página precisa (carregados antes do render)
  render: function (params, mount) {
    // params: {} ou { slug: 'dobra' } para rotas com :param
    // mount: elemento #app — substituir mount.innerHTML pelo conteúdo da página
    var eps = Abacaxi.data.episodios.episodios;
    mount.innerHTML = /* ... */;
  }
});
```

Regras do registro:

- **Uma página por rota.** Rotas com parâmetro: `/canais/:slug` (o módulo `canais.js`
  registra `/canais` e `/canais/:slug` — duas chamadas de `registerPage`, ou uma
  rota `/canais` + tratamento do slug dentro do render; preferir duas chamadas,
  uma por rota, para o roteador casar exatamente).
- **O render é síncrono sobre dados já carregados.** Nunca fazer `fetch` dentro
  do render: declare os JSONs em `data:` e leia de `Abacaxi.data`.
- **Rotas desconhecidas** redirecionam para `#/visao-geral`. Slug de canal
  desconhecido (`#/canais/xyz`) redireciona para `#/canais`.
- **Render provisório da fundação:** até o módulo se registrar, `#/visao-geral`
  mostra um resumo provisório (KPIs + bloqueadores) e as demais rotas mostram
  "Módulo em construção". Ao se registrar, o módulo **substitui** o provisório
  automaticamente — não é preciso apagar nada do `app.js`.
- **Não registrar duas vezes o mesmo `id`:** o último registro vence (o roteador
  itera `Object.keys(pages)` na ordem de registro).

### Rotas (fechadas — não criar outras sem atualizar este contrato)

| Rota | Módulo | JSONs |
|---|---|---|
| `#/visao-geral` | `pages/visao-geral.js` | `metricas`, `metas`, `canais`, `episodios` |
| `#/canais` | `pages/canais.js` | `canais`, `episodios`, `metricas` |
| `#/canais/:slug` | `pages/canais.js` | `canais`, `episodios`, `metricas` |
| `#/producao` | `pages/producao.js` | `episodios` |
| `#/agentes` | `pages/agentes.js` | `agentes` |
| `#/chat` | `pages/chat.js` | `metricas`, `episodios`, `metas`, `afiliados`, `agentes`, `rotinas`, `canais`, `integracoes` |
| `#/afiliados` | `pages/afiliados.js` | `afiliados`, `episodios`, `metricas`, `metas` |
| `#/integracoes` | `pages/integracoes.js` | `integracoes` |
| `#/rotinas` | `pages/rotinas.js` | `rotinas`, `metas`, `agentes` |

---

## 3. Mount points (ids que existem no shell — não renomear)

| id | O que é | Quem mexe |
|---|---|---|
| `#login-gate` | Portão de senha | só `app.js` |
| `#shell` | Todo o app após o portão | só `app.js` |
| `#sidebar-nav` | Navegação (8 áreas + submenu Canais) | só `app.js` (renderiza a partir de `NAV` + `canais.json`; badges de atenção calculados dos dados) |
| `#app` | Área de conteúdo — **é aqui que cada página renderiza** | o módulo da rota ativa |
| `#footer-updated`, `#sidebar-updated` | "Dados atualizados em DD/MM/AAAA" (lido de `meta.json`) | só `app.js` |
| `#menu-btn`, `#sidebar-overlay` | Menu mobile off-canvas | só `app.js` |
| `[data-mascote]` | Slots de imagem do mascote | só `app.js` (injeta o data URI) |

---

## 4. Como acessar os dados

```js
Abacaxi.data              // cache: { meta: {...}, canais: {...}, ... } (só o que foi carregado)
Abacaxi.loadJSON('metas') // Promise — busca data/metas.json (com cache)
Abacaxi.loadAll(['episodios', 'metas']) // Promise — carrega vários
Abacaxi.retryData(['episodios'])        // limpa o cache/erro e recarrega
```

- **Nunca duplicar dados** entre JSONs: os 30 links Shopee vivem em
  `episodios.json` (campo `afiliado` de cada episódio); `afiliados.json` referencia
  essa fonte em `links_fonte` e não repete os links.
- **Nunca inventar números.** Campo desconhecido = `null` (nunca `0` quando "não
  medido" — `0` significa "medido e zero"). Sem dado, a página mostra estado
  vazio profissional (`.empty-state`), nunca um número plausível.
- **Todo número exibido carrega fonte + data.** Use o campo `fonte` /
  `atualizado_em` do JSON e a linha `.source-line` ("Fonte: … · DD/MM/AAAA").
- **Dinheiro em reais com 2 casas** nos JSONs (`preco_brl: 39.90`); formatação no JS.
- **Snapshots em `data/historico/` são imutáveis.** Nunca reescrever um dia passado.
- **`meta.json.atualizado_em` muda a cada atualização de qualquer JSON.**

### Utilitários (`Abacaxi.utils`)

```js
fmtInt(1000)            // '1.000'
fmtBRL(9.64)            // 'R$ 9,64'
fmtPct(24.15)           // '24,15%'
fmtDate('2026-12-06')   // '06/12/2026'
fmtDateTime('2026-12-06T09:00:00-03:00') // '06/12/2026 09:00'
fmtDuration(1892)       // '31:32'  (segundos -> mm:ss ou h:mm:ss)
fmtHoras(2.7)           // '2,7 h'
escapeHtml(valor)       // obrigatório em todo dado inserido via innerHTML
diasEntre('2026-12-06', '2026-12-31') // 25
calcularMarcos(meta, '2026-12-06')    // [{ data, valor }] — ver §5
filtrarSnapshots(snapshots, { tipo }) // ver §6
criarFiltroPeriodo(onChange, inicial) // botões Hoje/7/30/90/Personalizado
```

### §5 — Marcos: cálculo vive no JS, nunca digitado

`metas.json` guarda `ritmo_necessario_dia` + `marcos_datas` (e `marcos: []` vazio).
`Abacaxi.utils.calcularMarcos(meta, dataDoSnapshot)` devolve os marcos como
`valor = min(alvo, atual + ritmo × dias)`, arredondado para baixo; o marco na
data do prazo é o próprio alvo. Exemplo verificado: IG 50 mil → 31/12 = 20.501,
31/01 = 45.921, 05/02 = 50.000. **Os valores antigos do dashboard (20.968 /
45.968) eram inconsistentes com o ritmo e não aparecem em lugar nenhum.**

### §6 — Filtros de período: nunca inventar pontos

`filtrarSnapshots(snapshots, { tipo: 'hoje'|'7'|'30'|'90'|'custom', inicio, fim })`
devolve só os snapshots reais no intervalo (referência = data do snapshot mais
recente, pois os dados são manuais). Com 1 snapshot, todos os períodos mostram o
mesmo ponto + a nota "Série histórica começa em 06/12/2026 — 1 ponto". Se o
intervalo não contiver nenhum snapshot, o gráfico mostra o estado vazio
("Sem snapshots neste período."). "Personalizado" usa dois inputs de data — o
módulo dono do gráfico os exibe quando o tipo for `custom`.

---

## 5. Convenções de CSS (classes do design system)

Usar só as classes de `assets/css/design-system.css`. Não criar CSS por módulo
sem antes verificar se a classe já existe; se precisar de algo novo, criar o
token/componente no `design-system.css` (e documentar aqui).

| Elemento | Classe(s) |
|---|---|
| Título da página | `.page-title` (+ `.page-head` com subtítulo) |
| Seção | `.section` + `.section-title` |
| Cartão | `.card` (+ `.card-head` / `.card-title` / `.card-action`) |
| KPI | `.kpi-grid` > `.card` + `.kpi-label` / `.kpi-value num` / `.kpi-sub` / `.source-line` |
| Bloqueador | `.card-blocker-danger` (travado) ou `.card-blocker-warning` (pendente) |
| Tabela | `.table-wrap` (+ `.table-cards` para virar cartões no mobile) + `th.num`/`td.num` à direita |
| Badge | `.badge` + `.badge-success` / `.badge-warning` / `.badge-danger` / `.badge-info` / `.badge-neutral` / `.badge-neutral-dim` |
| Botão | `.btn` + `.btn-primary` (um por tela, no máximo) / `.btn-secondary` / `.btn-ghost` / `.btn-danger` / `.btn-sm` |
| Input/select | `.input` / `.select` / `.textarea` + `.field` com `<label>` acima |
| Filtro de período | `.period-filter` (via `Abacaxi.utils.criarFiltroPeriodo`) |
| Gráfico | `.chart-card` > `.chart-wrap` > `svg.chart` + `.chart-tooltip` (ver `design-system.md` §5) |
| Notice | `.notice` + `.notice-success` / `.notice-warning` / `.notice-danger` / `.notice-info` / `.notice-neutral` |
| Estado vazio | `.empty-state` (ícone SVG 48px em `--text-3` + título + frase + ação) |
| Loading | `.skeleton` (+ `.skeleton-title` / `.skeleton-kpi` / `.skeleton-text`) |
| Kanban | `.kanban` > `.kanban-column` > `.kanban-card` |
| Chat | `.chat-wrap` > `.chat-messages` > `.chat-msg.system|.user` + `.chat-bubble` + `.chat-chips` + `.chat-input-row` |
| Tooltip | atributo `data-tooltip="texto"` em qualquer elemento (o `app.js` mostra o balão) |
| Lista chave/valor | `.kv-list` > `.kv-row` (`.kv-key` / `.kv-value`) |
| Progresso | `.progress` > `.progress-bar` |

Vocabulários fechados (não inventar valores):

- **Status de canal:** `no_ar` · `em_criacao` · `plano_pronto` · `ep1_pronto`
- **Etapas de produção (11):** 1 Livro escolhido · 2 Roteiro · 3 Capa 3D · 4 Thumbnail ·
  5 Descrição + afiliado · 6 Áudio (TTS) · 7 Montagem do vídeo · 8 Revisão ·
  9 Pronto p/ upload · 10 Agendado · 11 Publicado. Travamento é badge, não etapa.
- **Status de integração:** `conectada` · `manual` · `pendente` · `nao_conectada` · `erro`
- **Resultado de execução de agente:** `concluido` · `parcial` · `falhou` · `bloqueado`
- **Status de rotina/agente sem registro:** `sem dados` (o cron existe e foi
  verificado, mas nenhuma execução deixou registro — ver `agentes.json`)

---

## 6. O que NÃO fazer

- [ ] Não reescrever o shell (`index.html`), o roteador ou a sidebar.
- [ ] Não duplicar dados entre JSONs nem entre JSON e HTML/JS.
- [ ] Não inventar números, links, handles, preços ou execuções de agente.
- [ ] Não usar Montserrat no Abacaxi (só Inter; Montserrat é a fonte do Dobra e
      só aparece nos campos `identidade` dos canais, como dado — nunca no CSS).
- [ ] Não usar CDN de JS/CSS (só o Google Fonts Inter, já no shell). SVG inline.
- [ ] Não usar gradiente, sombra em cartão parado, sombra colorida ou emoji como ícone.
- [ ] Não expor tokens/chaves. Não tocar em `vendas.html` (não é desta fase).
- [ ] Não criar rota fora da tabela do §2 sem atualizar este contrato.
- [ ] Não desenhar gráfico com ponto inventado: só snapshots reais + linha da
      meta tracejada cinza.
- [ ] Não preencher estado vazio com dado de exemplo.
- [ ] Não introduzir rolagem horizontal na página (`overflow-x: hidden` no `body`;
      tabelas/Kanban com rolagem contida).
- [ ] Não usar cor de canal (amarelo do Explicando Finanças, neon do GTA etc.)
      no chrome do Abacaxi — cores de canal só dentro das páginas dos canais.

---

## 7. Decisões da fundação (pontos subespecificados no planejamento)

1. **Cron `dobra-prospeccao-7-dias` existe e está ativo** — diário 10:02:52, owner
   `goal:prospec-o-7-dias-cl-nicas-e-empresas-salvador`, arquivo verificado em
   `goals/prospec-o-7-dias-cl-nicas-e-empresas-salvador/crons/daily/`. Entra em
   `rotinas.json` com `status: "ativa"` (a auditoria procurou na pasta errada).
2. **6 agentes** = 5 crons do goal Dobra (check diário, caça, coordenador,
   produção noturna, verificação) + tendências IA 08:00. A prospecção vive em
   `rotinas.json` (é rotina + fila de 7 dias), não em `agentes.json`.
3. **Nomes dos canais atualizados após o snapshot da auditoria** (decisões do
   Vinícius em 06/12, registradas em MEMORY.md): GTA 6 = **"GOAT Momentos GTA 6"**
   (escolhido 11:31; "Cortes de Leonida" fica como opção recomendada); infantil =
   **"Durma com a Bíblia (Kids)"** (escolhido 12:43, canal dark, vídeos mín. 10 min;
   "(Kids)" acrescentado pelo Vinícius 12:50) — o ep1 (4min21s) está sendo refeito
   nesse formato, por isso o status do canal voltou a `em_criacao` (a versão antiga
   existe, mas não é a publicável). O nome "Pequenos Heróis da Fé" era só uma
   recomendação anterior à escolha e **nunca foi o nome do canal**: no deploy
   (Fases 5–7) ele saiu de `nomes_verificados` e ficou registrado apenas em
   `nome_anterior_descartado` em `data/canais.json`.
   **Trailer (corrigido no deploy, Fases 5–7):** o trailer atual é o **v7**
   (`https://youtu.be/rxuQVIkBHmw`, publicado 05/12 21:41–21:49, 0:54); o v6
   foi EXCLUÍDO em 05/12 e suas 5 views não foram transferidas para o v7
   (views do v7: não disponível). `data/canais.json` (`trailer`) e
   `data/metricas.json` (`views_por_video.trailer: null` +
   `views_trailer_v6_excluido: 5`) foram corrigidos; o total segue 52 views
   (26 ep1 + 5 v6 + 21 sem origem identificada). O módulo `canais.js` lê o
   link do trailer de `canais.json` (`c.trailer.url`) e trata views `null`
   como "não disponível".
4. **Comissões calculadas com arredondamento comercial** (meio para cima):
   R$ 11,985 → R$ 11,99 (o `round()` do Python arredonda para baixo nesses casos
   e divergia da fonte; ex.: ep5/ep8 R$ 11,99, ep7 R$ 13,49, ep11 R$ 14,99).
5. **Ritmos com precisão para reproduzir os marcos que batiam:** Shopee 549.45
   e Maximum 19.02 (o dashboard exibia "~549" e "~19"; o valor exato reproduz
   os marcos 13.736 / 475 / 1.065). IG e YouTube usam os ritmos inteiros da fonte
   (820, 164). O marco na data do prazo é o alvo, por definição.
6. **Status `sem dados` vs cron ativo:** `agentes.json` tem `status` (evidência de
   execução) + `cron_verificado: true` (arquivo do cron existe). Coordenador
   (20:30) e produção noturna (21:00) estão `sem dados` porque ainda não
   executaram em 06/12 (são 12:40 no build) — não porque o cron não exista.
   O mesmo vale para os 5 runonce de 06/12 em `rotinas.json`.
7. **Execução da verificação de identidade (11:19–11:21)** registrada no agente
   `dobra-verificacao-identidade-check` com `resultado: "concluido"` (a checagem
   em si concluiu; a verificação segue pendente — o resumo deixa isso claro).
8. **`data.js` e `charts.js` / `components.js` do planejamento não foram criados
   como arquivos separados nesta parte:** a camada de dados vive dentro do
   `app.js` (`Abacaxi.loadJSON/loadAll` + cache) e os componentes base já estão
   no CSS; `charts.js` e `components.js` ficam para as partes que precisarem
   deles (Visão geral / Produção), seguindo as regras de `design-system.md` §5.
   Se criados, devem usar só `Abacaxi.data` e `Abacaxi.utils`.

---

## 8. Como atualizar os dados (resumo do planejamento §6)

## 10. Desvios registrados no deploy (Fases 5–7, 06/12/2026)

Dois módulos declaram mais JSONs em `data:` do que a tabela do §2 previa.
A tabela do §2 já foi atualizada com os JSONs reais; os desvios ficam
registrados aqui para não se perder o motivo:

1. **`afiliados.js` declara `data: ['afiliados', 'episodios', 'metricas', 'metas']`**
   — o CONTRACT listava só `afiliados, episodios`. `metricas` alimenta o
   gráfico "Receita por período" (snapshots) e `metas` a meta Shopee R$ 100 mil
   (linha de referência tracejada).
2. **`chat.js` declara `data: [..., 'canais', 'integracoes']`** além dos 6 JSONs
   do CONTRACT — `canais` alimenta "quantos canais temos monetizados?" (os 4
   canais) e `integracoes` a intenção sobre verificação de identidade.

Outras correções aplicadas na montagem (não são desvios de contrato, são
correções de dados — ver os JSONs):

- `data/canais.json`: 4º canal = "Durma com a Bíblia (Kids)" (nome +
  `nome_status` com as datas 12:43 e 12:50); "Pequenos Heróis da Fé" só em
  `nome_anterior_descartado`; trailer = v7 (`rxuQVIkBHmw`, views `null`).
- `data/metricas.json`: `views_por_video.trailer: null` + campo
  `views_trailer_v6_excluido: 5`; total segue 52 com a nota das 21 sem origem.
- `data/metas.json`: `nota_ritmo` do IG reescrita com os marcos certos
  (31/12 = 20.501, 31/01 = 45.921) e sem citar os valores errados do dashboard
  antigo (20.968 / 45.968); a nota geral do arquivo foi reescrita no mesmo
  sentido.
- `data/producao-extra.json`: removida a URL do trailer v6 dos campos
  renderizados (`fonte` e `views_nota` do item do trailer) e atualizada a
  fonte do override de nome do canal infantil.
- `assets/js/pages/canais.js` e `visao-geral.js`: o link do trailer passou a
  ser lido de `canais.json` e views `null` do trailer rendem "não disponível
  (v7)"; os avisos "a correção será aplicada no deploy" foram atualizados,
  porque a correção já está nos JSONs.
- `assets/js/app.js`: `DATA_FILES` ganhou `'producao-extra'`; `ROUTE_DATA`
  de `/producao`, `/afiliados` e `/chat` alinhado com o `data:` declarado
  pelos módulos; `CANAIS_FALLBACK` com "(Kids)".
- `assets/css/design-system.css`: adições de Agentes/Rotinas
  (`.agent-initial`, `.timeline`, `.filters-row`, `.mono` etc.) mescladas
  aqui; não existe mais CSS separado por módulo.

## 8. Como atualizar os dados (resumo do planejamento §6)

Editar o JSON + commit + push na `main` (Vercel publica sozinho). Nunca editar
"de cabeça": valor novo entra com `fonte` + `atualizado_em` do dia. Snapshots em
`data/historico/` são imutáveis. `meta.json.atualizado_em` muda a cada atualização.

| JSON | Quem atualiza | Quando |
|---|---|---|
| `metricas.json` + `historico/` | Check diário (09:00) | Todo dia |
| `episodios.json` | Coordenador de produção (20:30) | Toda noite |
| `canais.json` | Coordenador / humano | Quando um status mudar |
| `afiliados.json` | Check diário | Venda nova ou link novo |
| `rotinas.json` | Humano (Vinícius) ou agente | Rotina criada/alterada |
| `agentes.json` | Cada agente, ao executar | Após cada execução (com `registro_fonte`) |
| `metas.json` | Check diário | Junto com o snapshot (marcos recalculam sozinhos) |
| `integracoes.json` | Humano (Vinícius) | Integração conectada/desconectada |

## 9. Checklist antes de entregar um módulo

- [ ] Página registrada via `registerPage` com `data:` declarado (sem fetch no render).
- [ ] Nenhum número sem fonte visível + data.
- [ ] Estados vazio/loading/erro implementados com as classes do §5.
- [ ] Testado em desktop (≥1024px) e mobile (<768px), sem rolagem horizontal.
- [ ] Sem Montserrat, sem CDN, sem gradiente, sem emoji, sem dado inventado.
- [ ] `vendas.html` intocada.
