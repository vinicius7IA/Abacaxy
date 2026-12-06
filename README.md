# Abacaxy / Caxy

Repositório central do Caxy para gerenciar todos os conteúdos do Vinícius — os 4 canais de YouTube, as metas e a página de vendas do kit Caxy.

## Identidade visual oficial — Abacaxy (manual v1.0, maio 2025)

Abacaxy = "o sistema operacional do gestor de tráfego". Tagline: **"Menos cliques. Mais campanhas."**

- **Cores:** verde principal `#A3E635` · amarelo `#FFD23F` · preto principal `#0B0F14` · cinza escuro `#161B22` · branco `#FFFFFF` · roxo secundário `#7C3AED`. **Fundo escuro é o preferencial.**
- **Tipografia:** Satoshi Bold (logo), General Sans Semibold (títulos), Inter Regular (corpo). Satoshi e General Sans não estão no Google Fonts — o site usa **Inter** (Google Fonts) para corpo e títulos, com fallbacks de sistema. Não usar Montserrat aqui (é a fonte do Dobra da Página).
- **Mascote: Caxy (com Y)** — abacaxi 3D de moletom preto, headset e óculos com `</>` verde. Imagem embutida como data URI no dashboard e na página de vendas (upload binário não é suportado pelas ferramentas do GitHub).
- **Tom de voz:** inteligente e estratégico, direto e objetivo, próximo e parceiro, moderno e inovador, confiante e leve.

## O app (site estático)

| Arquivo | O que é |
|---|---|
| `index.html` | Dashboard principal: KPIs, metas com progresso, status dos 4 canais, próximos passos e links reais |
| `vendas.html` | Página de vendas do kit Caxy (hero, dor, o que inclui, o que não inclui, para quem é, preço a definir, FAQ) |
| — | Imagem do mascote Caxy embutida como data URI nos HTMLs (as ferramentas do GitHub não aceitam upload de arquivo binário) |
| `README.md` | Este arquivo |

## Como abrir

O site é 100% estático — não precisa de servidor nem de banco de dados.

**Vercel (em produção):** https://abacaxy.vercel.app — o deploy é automático a cada push na branch `main` (projeto "abacaxy", time Meus Apps).

**GitHub Pages (alternativa, não ativado):** para ativar, vá em **Settings > Pages > Deploy from a branch > main > / (root) > Save**. O site ficaria em: **https://vinicius7IA.github.io/Abacaxy/**

## Login / senha

O dashboard (`index.html`) tem um portão de senha simples: ao abrir a página, é preciso digitar a senha para ver o conteúdo. A página de vendas (`vendas.html`) é pública e não pede senha.

- **Senha inicial: `caxy123`**

### Como trocar a senha

1. Abra o arquivo `index.html` neste repositório
2. Procure a linha `var SENHA = 'caxy123';` (no `<script>` no fim da página)
3. Troque `caxy123` pela nova senha, entre as aspas
4. Faça o commit — a nova senha passa a valer no próximo acesso

**Atenção — leia isto:** site estático não tem backend, então a senha fica visível no código-fonte para quem souber procurar. É um **portão simples, não segurança real**. Não coloque nenhuma informação sensível neste repositório.

## Canais

1. **Dobra da Página** — resumos de livros de negócios em conversa (Rafael e Carol), 1 vídeo/dia às 9h. YouTube: https://www.youtube.com/@dobradapagina
2. **Explicando Finanças** — finanças, negócios, dinheiro e investimento, cartoon 2D. Canal em criação (aguardando verificação de identidade do YouTube).
3. **GOAT Momentos GTA 6** — cortes de streamer de GTA 6, só os melhores momentos. Nome escolhido, canal a criar.
4. **Infantil Cristão** — histórias da Bíblia para crianças, 3D cartoon. Em planejamento, sem nome ainda.

## Metas

- Monetizar o Dobra da Página: 1.000 inscritos + 4.000 horas (hoje: 7 inscritos, 2,7h)
- Shopee: R$ 100 mil em 6 meses, até 06/06/2027 (hoje: R$ 0)
- Meta do Caxy: R$ 539 por mês (hoje: R$ 0)
- Plano Maximum: R$ 1.141 até 04/02/2027 (hoje: R$ 0)

## Regras

- Todos os vídeos têm narração/áudio — nada mudo.
- Nunca marcar conteúdo como gerado por IA no YouTube.
- Nunca inventar números, links, handles ou preços.
- Os números do dashboard são atualizados manualmente — confira a data de atualização no topo da página antes de confiar neles.
