# Abacaxy

Central de controle dos canais dark no YouTube, ligada ao Muse. Tem o painel do dono, a área do cliente e a página de vendas do aulão.

**No ar:** https://abacaxy.vercel.app. A Vercel publica sozinha a cada push na branch `main`.

## Como funciona

- **Frontend:** HTML, CSS e JS puros, sem build e sem framework. `index.html` é o app inteiro: login, barra lateral e `<main id="app">`, com rotas por hash (`#/visao-geral`, `#/producao`...).
- **Backend:** funções serverless da Vercel em `api/`. O plano grátis permite 12 funções; hoje são 11. Arquivos que começam com `_` são bibliotecas, não funções.
- **Banco:** Supabase (Postgres + Storage). As migrações ficam em `supabase/migrations/`.
- **IA:** o Caxy do chat usa a Meta Model API (Muse). Os agentes do Muse falam com o app pelo MCP.
- **Notificações:** Web Push com VAPID, sem serviço pago. O service worker fica em `sw.js`.

```
Abacaxy/
├── index.html              # o app (dono e equipe)
├── comecar.html            # área do cliente: onboarding e produção (/entrar)
├── vendas.html             # página de vendas oficial (pública, indexada)
├── vendas-v2.html          # versão azul da página de vendas (fora do Google)
├── obrigado.html           # depois da compra (fora do Google)
├── termos.html · privacidade.html
├── 404.html · robots.txt · sitemap.xml
├── brand-book.html         # identidade visual (fora do Google)
├── sw.js                   # service worker: atualização do app e notificações
├── manifest.webmanifest    # instalar na tela de início
├── vercel.json             # cabeçalhos de segurança, rewrites e funções
├── api/                    # funções serverless (ver tabela abaixo)
├── assets/
│   ├── css/                # design-system → theme → marca-app → tema-claro → escala
│   ├── js/app.js           # núcleo: login, sessão, roteador, dados, atualização, rascunhos
│   ├── js/pages/*.js       # uma tela por arquivo (registerPage)
│   ├── img/ · video/ · art/ · brand/ · fonts/
├── scripts/                # geradores de CSS e utilitários (não vão para o site)
├── supabase/migrations/    # estrutura do banco
├── docs/                   # prompts e estratégia (não vão para o site)
└── build/CONTRACT.md       # como registrar uma página nova
```

### Funções (`api/`)

| Rota | Para que serve |
|---|---|
| `/api/login` | Entrar com e-mail e senha, código por e-mail, Face ID (passkey) |
| `/api/data` | Todos os dados do painel (com sessão válida) |
| `/api/acao` | Ações do painel: aprovar, mover, comentar, reunião, financeiro |
| `/api/conta` | Acessos da equipe, foto, notificações |
| `/api/chat` | Conversa com o Caxy |
| `/api/cliente` | Área do cliente; também atende `/api/oauth` e `/api/mcp-cliente` |
| `/api/mcp` | Servidor MCP do Abacaxy para os agentes |
| `/api/ingest` | Entrada de eventos reais de agentes e rotinas |
| `/api/sync` | Lê números públicos do YouTube e grava no banco |
| `/api/upload` | Logos, banners e thumbs para o Supabase Storage |
| `/api/health` | Diz se a configuração e o banco estão ok (sem dados) |

## Rodar no computador

Qualquer servidor estático serve para as telas. Para usar o login e os dados de verdade, use `vercel dev` com as variáveis de ambiente. Os nomes delas estão em `.env.example`, sem valores.

## CSS gerado

Dois arquivos são gerados por script. Rode os dois depois de mudar qualquer CSS:

```
python3 scripts/tema-claro.py   # gera assets/css/tema-claro.css (tema claro azul)
python3 scripts/escala.py       # gera assets/css/escala.css (escala 90% no PC, com vh compensado)
```

No celular, a escala vem do `viewport` do `index.html` (`initial-scale=0.86`).

## Segurança

- Nenhuma senha, chave ou token fica no código. Os segredos vivem só nas variáveis de ambiente da Vercel.
- Senhas ficam no banco só como hash scrypt. Segredos das conexões dos clientes ficam cifrados (AES-256-GCM).
- Login, token do MCP e excesso de pedidos têm limite por origem (bloqueio de 15 min).
- Sessão vencida volta ao login com aviso. Nenhuma tela quebra.
- `data/`, `docs/`, `supabase/`, `scripts/` e `build/` não vão para o site publicado (`.vercelignore`).
- Cabeçalhos de segurança (CSP, HSTS, X-Frame-Options...) ficam em `vercel.json`.

## SEO

- Só a página de vendas, os termos e a privacidade entram no Google (`robots.txt`, `sitemap.xml`).
- O app, o brand book, a versão azul de vendas, `comecar` e `obrigado` têm `noindex`.
- `vendas.html` tem canonical, Open Graph, Twitter e dados estruturados (evento do aulão, FAQ e organização). Os dados vêm só do que está escrito na própria página.

## Regras

- Nunca inventar números, links, nomes ou depoimentos. Sem dado, a tela mostra "não disponível".
- Nada é publicado sem a aprovação do dono ou do cliente. Todo vídeo sobe primeiro como não listado.
- O cliente nunca escreve prompt: o Abacaxy entrega os prompts prontos (`api/_prompts.js`).
- Todos os vídeos têm narração. Nunca marcar conteúdo como gerado por IA no YouTube.
- Só recursos gratuitos (Vercel free, Supabase free).
