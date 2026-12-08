# Abacaxy / Caxy

Repositório central do Caxy para gerenciar todos os conteúdos do Vinícius — os 4 canais de YouTube, as metas e a página de vendas do kit Caxy.

**Site no ar:** https://abacaxy.vercel.app — deploy automático a cada push na branch `main` (Vercel, projeto "abacaxy", time Meus Apps). Site 100% estático: sem servidor, sem banco, sem build.

## Identidade visual oficial — Abacaxy (manual v1.0, maio 2025)

Abacaxy = "o sistema operacional do gestor de tráfego". Tagline: **"Menos cliques. Mais campanhas."**

- **Cores:** verde principal `#A3E635` · amarelo `#FFD23F` · preto principal `#0B0F14` · cinza escuro `#161B22` · branco `#FFFFFF` · roxo secundário `#7C3AED`. **Fundo escuro é o preferencial.**
- **Tipografia:** Satoshi Bold (logo), General Sans Semibold (títulos), Inter Regular (corpo). Satoshi e General Sans não estão no Google Fonts — o site usa **Inter** (Google Fonts) para corpo e títulos, com fallbacks de sistema. Não usar Montserrat aqui (é a fonte do Dobra da Página).
- **Mascote: Caxy (com Y)** — abacaxi 3D de moletom preto, headset e óculos com `</>` verde. Imagem embutida como data URI (`assets/img/caxy-mascote.txt`, injetada pelo JS) — o upload binário não é suportado pelas ferramentas do GitHub.
- **Tom de voz:** inteligente e estratégico, direto e objetivo, próximo e parceiro, moderno e inovador, confiante e leve.

## Arquitetura (reestruturação 06/12/2026)

Um único shell + roteador por hash; cada área é um módulo JS próprio e **todos os dados vivem em JSONs** — nenhum número, link ou nome de episódio vive mais dentro de HTML/JS. Dois agentes podem trabalhar em áreas diferentes sem se sobrescrever (o problema que gerou esta reestruturação).

```
Abacaxy/
├── index.html                  # shell único: portão de senha + sidebar + <main id="app"> + roteador por hash
├── vendas.html                 # INTOCADA — pública, sem senha, preço a definir, código 7T4DYH
├── README.md                   # este arquivo
├── build/CONTRACT.md           # contrato de montagem: como registrar uma página, classes, vocabulários
├── assets/
│   ├── css/
│   │   └── design-system.css   # ÚNICO CSS: tokens + todos os componentes
│   ├── js/
│   │   ├── app.js              # bootstrap: senha, roteador, carregamento dos JSONs, sidebar, utilitários
│   │   ├── charts.js           # gráficos SVG inline (linha, área, barras) — sem CDN, sem lib
│   │   └── pages/
│   │       ├── visao-geral.js  # #/visao-geral — KPIs, gráficos, bloqueadores, metas
│   │       ├── canais.js       # #/canais e #/canais/:slug — lista + página por canal
│   │       ├── producao.js     # #/producao — Kanban 11 etapas + biblioteca de publicados
│   │       ├── agentes.js      # #/agentes — Central de Agentes
│   │       ├── chat.js         # #/chat — Chat Central (consulta aos JSONs)
│   │       ├── afiliados.js    # #/afiliados — links Shopee, vendas, comissões
│   │       ├── integracoes.js  # #/integracoes — catálogo de integrações
│   │       └── rotinas.js      # #/rotinas — crons/rotinas, metas, prospecção 7 dias
│   └── img/
│       └── caxy-mascote.txt    # data URI do mascote (texto)
└── data/
    ├── meta.json               # versão dos dados, última atualização geral
    ├── canais.json             # os 4 canais (status, links, identidade, métricas)
    ├── episodios.json          # 30 episódios do Dobra + ep1 dos outros canais
    ├── metricas.json           # snapshots de métricas (só 06/12/2026 por enquanto)
    ├── afiliados.json          # links Shopee (30), vendas, comissões, pendências
    ├── rotinas.json            # crons/rotinas, metas, prospecção 7 dias
    ├── agentes.json            # registro de execuções dos agentes
    ├── metas.json              # as 7 metas com alvo, atual, ritmo, marcos, prazo
    ├── integracoes.json        # catálogo de integrações e seu status
    ├── producao-extra.json     # campos da Central de Produção (biblioteca, arquivos, refações)
    └── historico/
        └── 2026-12-06.json     # snapshot do dia (cópia imutável; um arquivo por dia de checagem)
```

### Rotas (hash — funcionam em qualquer hospedagem estática)

| Rota | Área |
|---|---|
| `#/visao-geral` | Visão geral (padrão) |
| `#/canais` · `#/canais/:slug` | Canais — lista + página individual por canal |
| `#/producao` | Produção — Kanban 11 etapas + biblioteca |
| `#/agentes` | Central de Agentes |
| `#/chat` | Chat Central (responde a partir dos JSONs) |
| `#/afiliados` | Afiliados e Receitas |
| `#/integracoes` | Integrações |
| `#/rotinas` | Rotinas e Objetivos |

Rotas desconhecidas redirecionam para `#/visao-geral`. Links profundos (`#/canais/dobra`) funcionam ao abrir direto.

## Como abrir

O site é 100% estático — não precisa de servidor nem de banco de dados.

**Vercel (em produção):** https://abacaxy.vercel.app — o deploy é automático a cada push na branch `main` (projeto "abacaxy", time Meus Apps).

**GitHub Pages (alternativa, não ativado):** para ativar, vá em **Settings > Pages > Deploy from a branch > main > / (root) > Save**. O site ficaria em: **https://vinicius7IA.github.io/Abacaxy/**

## Login e segurança

- O painel (`index.html`) só abre com login conferido **no servidor** (`/api/login`). Nenhuma senha fica no código.
- Acesso por **e-mail + senha**: em *Conta e configurações*, o dono cria o próprio acesso. Na mesma hora a senha única antiga da Vercel (`ABACAXI_PASSWORD`) deixa de valer, e as sessões abertas com ela caem em até 5 minutos.
- Senhas ficam no banco só como hash scrypt. Segredos das conexões dos clientes ficam cifrados (AES-256-GCM).
- Erros de login, de token do MCP e excesso de pedidos são limitados por origem (bloqueio de 15 min).
- Os dados vêm só de `/api/data` com sessão válida. `data/`, `docs/`, `supabase/` e `scripts/` **não vão para o site publicado** (`.vercelignore`).
- Os nomes das variáveis de ambiente estão em `.env.example` (sem valores).
- A página de vendas (`vendas.html`) é pública.

## Como atualizar os dados

Não há edição pelo site. **Atualizar = editar o JSON + commit + push na `main`** (a Vercel publica sozinha).

| JSON | Quem atualiza | Quando | Fonte da atualização |
|---|---|---|---|
| `metricas.json` + `data/historico/YYYY-MM-DD.json` | Agente da checagem diária (cron 09:00) | Todo dia, junto com o relatório de WhatsApp | YouTube Studio + instagram-cli + painel Shopee |
| `episodios.json` | Agente coordenador de produção (cron 20:30) | Toda noite, após a produção noturna (21:00) | Arquivos em disco (`quadro-producao-dobra-da-pagina.md`) |
| `canais.json` | Agente coordenador / humano | Quando um status de canal mudar | Verificação em disco + Studio |
| `afiliados.json` | Agente da checagem diária | Quando houver venda ou novo link | Painel Shopee (nunca inventar link) |
| `rotinas.json` | Humano (Vinícius) ou agente | Quando uma rotina for criada/alterada | Arquivos em `crons/` |
| `agentes.json` | Cada agente, ao executar | Após cada execução (com `registro_fonte`) | Registro da própria execução |
| `metas.json` | Agente da checagem diária | Junto com o snapshot diário (marcos recalculam sozinhos) | Snapshot do dia |
| `integracoes.json` | Humano (Vinícius) | Quando uma integração for conectada/desconectada | O próprio ato de conectar |
| `producao-extra.json` | Agente coordenador de produção | Quando um item for publicado ou um arquivo for verificado | Arquivos em disco + plataformas |

### Regras de edição

- **Nunca editar um JSON "de cabeça":** o valor novo entra com `fonte` + `atualizado_em` do dia.
- **Snapshot diário:** todo dia de checagem, copiar o snapshot do dia para `data/historico/YYYY-MM-DD.json` (mesmo conteúdo do objeto em `metricas.json.snapshots`). Os gráficos só ganham um novo ponto quando um novo snapshot existe — nunca por projeção.
- **Snapshots em `data/historico/` são imutáveis:** nunca reescrever um dia passado; corrigir um erro criando um novo snapshot com nota, ou corrigindo o dia atual antes do próximo.
- **`meta.json.atualizado_em` muda a cada atualização de qualquer JSON.**
- **Campo desconhecido = `null`** — nunca `0` quando "não medido" (`0` significa "medido e zero"). Sem dado, a página mostra estado vazio profissional, nunca um número plausível.
- **Marcos das metas nunca são digitados:** o JS calcula `valor = min(alvo, atual + ritmo × dias)` a partir de `ritmo_necessario_dia` + `marcos_datas` em `metas.json`.
- O rodapé do site sempre mostra "Dados atualizados em DD/MM/AAAA" — lido de `meta.json`.

## Como adicionar uma integração

Basta acrescentar um objeto a `data/integracoes.json` — a página `#/integracoes` renderiza a lista a partir do JSON, sem tocar em HTML ou JS. Contrato do objeto (campos obrigatórios):

```json
{
  "id": "slug-unico",
  "nome": "Nome exibido",
  "categoria": "metricas | afiliados | publicacao | comunicacao | prospeccao | pagamentos",
  "status": "conectada | manual | pendente | nao_conectada | erro",
  "conta": "qual conta/handle (ou null)",
  "ultima_sync": "YYYY-MM-DDTHH:MM:SS-03:00 ou null",
  "permissoes": ["ler métricas", "publicar"],
  "erros": [ { "data": "YYYY-MM-DD", "mensagem": "..." } ],
  "nota": "texto curto e honesto sobre o estado real"
}
```

**Status (vocabulário fechado):**

| Status | Significado |
|---|---|
| `conectada` | API/ferramenta ligada, sincroniza sozinha (nenhuma hoje) |
| `manual` | Existe, mas os dados entram à mão (YouTube Studio, Instagram, Shopee, planilha, WhatsApp) |
| `pendente` | Aguardando ação do Vinícius (ex.: verificação de identidade do YouTube) |
| `nao_conectada` | Sem dados, sem link, sem conta (ex.: Mercado Livre, Amazon) |
| `erro` | Estava ligada e falhou |

Uma integração `conectada` de verdade (ex.: API do YouTube) exigiria, além do registro, um passo de sincronização (script ou função serverless) — trabalho futuro, decisão do Vinícius, não é só um campo no JSON.

## Canais

1. **Dobra da Página** — resumos de livros de negócios em conversa (Rafael e Carol), 1 vídeo/dia às 9h. YouTube: https://www.youtube.com/@dobradapagina — **no ar** (7 inscritos, 52 views, 2,7h em 06/12/2026).
2. **Explicando Finanças** — finanças, negócios, dinheiro e investimento, cartoon 2D. Em criação — ep1 v1 pronto (8min25s); canal ainda não criado (aguardando verificação de identidade do YouTube).
3. **GOAT Momentos GTA 6** — cortes de GTA VI (Leonida), Shorts 30-60s, 3/dia + compilação semanal. Plano pronto; 1º lote (9 Shorts) não iniciado; canal a criar.
4. **Durma com a Bíblia (Kids)** — histórias da Bíblia para dormir, canal dark, vídeos de no mínimo 10 minutos, narração Carol. Em criação — ep1 (A Arca de Noé) sendo refeito no formato final; canal a criar.

## Metas

- Monetizar o Dobra da Página: 1.000 inscritos + 4.000 horas (hoje: 7 inscritos, 2,7h)
- YouTube 10 mil inscritos até 05/02/2027 (data a confirmar com o Vinícius — no GOAL.md a data explícita é do IG)
- Instagram 50 mil seguidores até 05/02/2027 (hoje: 1 seguidor; ritmo ~820/dia; marcos 31/12 = 20.501, 31/01 = 45.921)
- Shopee: R$ 100 mil em 6 meses, até 06/06/2027 (hoje: R$ 0)
- Meta do Caxy: R$ 539 por mês (hoje: R$ 0)
- Plano Maximum: R$ 1.141 até 04/02/2027 (hoje: R$ 0)
- 1 milhão de visualizações + 100+ Reels (Dobra) (hoje: 52 views, 3 Reels)

## Regras

- Todos os vídeos têm narração/áudio — nada mudo.
- Nunca marcar conteúdo como gerado por IA no YouTube.
- Nunca inventar números, links, handles ou preços.
- Os números do dashboard são atualizados manualmente — confira a data de atualização no rodapé da página antes de confiar neles.
- Todo número exibido carrega fonte + data. Sem histórico inventado: existe um único snapshot real (06/12/2026) — os gráficos mostram 1 ponto + linha da meta, nunca projeção desenhada como dado.
- `vendas.html` não é tocada por esta reestruturação: pública, sem senha, preço "a definir", código de indicação Muse `7T4DYH`.
