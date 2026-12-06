# Abacaxy / Caxy

Repositório central do Caxy para gerenciar todos os conteúdos do Vinícius — os 4 canais de YouTube, as metas e a página de vendas do kit Caxy.

## O app (site estático, pronto para GitHub Pages)

| Arquivo | O que é |
|---|---|
| `index.html` | Dashboard principal: KPIs, metas com progresso, status dos 4 canais, próximos passos e links reais |
| `vendas.html` | Página de vendas do kit Caxy, linkada no final do dashboard |
| `README.md` | Este arquivo |

Visual: limpo, Montserrat, branco/preto e vermelho `#E93F40` (identidade do Dobra da Página).

## Como abrir (GitHub Pages)

O site é 100% estático — não precisa de servidor nem de banco de dados.

**Para ativar o GitHub Pages (só precisa fazer uma vez):**

1. Abra o repositório no GitHub: https://github.com/vinicius7IA/Abacaxy
2. Vá em **Settings > Pages**
3. Em **Build and deployment > Source**, escolha **Deploy from a branch**
4. Em **Branch**, escolha **main** e a pasta **/ (root)**
5. Clique em **Save**
6. Depois de 1 a 2 minutos, o site estará no ar em: **https://vinicius7IA.github.io/Abacaxy/**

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
