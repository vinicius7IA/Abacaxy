# Escritório pixel (Habblaud)

`/habblaud/` é o cliente do [Habblaud](https://github.com/marmottajr/habblaud) (MIT, © 2026 Márcio Junior — licença em `habblaud/LICENSE.txt`), compilado com `abacaxy.patch`:

- `client/src/net/abacaxy.ts` troca o simulador pelos agentes REAIS do Abacaxy (`/api/data`, mesma sessão do painel).
  Só aparece quem tem execução registrada; "trabalhando" só com execução em andamento há menos de 6 h.
- Mensagem para o agente vai para `/api/acao` (`agente_msg`); o agente lê pelo MCP (`abacaxy_inbox`).
- Sem cidade/World, sem service worker, sempre em português.

Recompilar: clonar o Habblaud, `git apply abacaxy.patch`, `npm install --ignore-scripts`, `npx vite build --config vite.config.ts`,
copiar `dist/client/index.html` e `dist/client/bundle` para `habblaud/` (trocando `/habblaud/assets/` por `/assets/` no index.html)
e `dist/client/assets/*` para `assets/`.
