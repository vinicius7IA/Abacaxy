# Escritório pixel (Habblaud)

O prédio pixel da página **Escritório** (`assets/js/pages/escritorio.js`) é o cliente do
[Habblaud](https://github.com/marmottajr/habblaud) (MIT, © 2026 Márcio Junior — licença em `habblaud/LICENSE.txt`),
compilado com `abacaxy.patch` e embutido na página como iframe (`/habblaud/index.html`, mesma origem).

- A página do Escritório lê os dados REAIS do painel (agentes, cargos, execuções) e manda para o prédio por
  `postMessage` (`abx-dados`). O prédio não busca nada sozinho.
- `client/src/net/abacaxy.ts` transforma esses dados em personagens: "trabalhando" só com execução em andamento
  há menos de 6 h; bloqueado/falhou = esperando; o resto circula pelo prédio. Execução nova concluída = confete.
- `client/src/embed.ts` liga o prédio à página: clicar numa pessoa → `abx-agente` (abre o perfil);
  clicar numa sala → `abx-sala`; arrastar (no celular: segurar e arrastar) → `abx-mover`.
  A página manda `abx-foco-agente`, `abx-foco-sala`, `abx-inicio`, `abx-zoom`, `abx-visao`.
- Abrir `/habblaud/` direto redireciona para `/#/escritorio`. Sem service worker, sempre em português, Natal discreto.

Recompilar: clonar o Habblaud, `git apply abacaxy.patch`, `npm install --ignore-scripts`,
`npx vite build --config vite.config.ts`, copiar `dist/client/index.html` e `dist/client/bundle` para `habblaud/`
(trocando `/habblaud/assets/` por `/assets/` e `/habblaud/manifest.webmanifest` por `/manifest.webmanifest` no index.html)
e trocar `HB_VERSAO` em `escritorio.js`.
