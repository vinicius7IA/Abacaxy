# Rotação do SESSION_SECRET

O `SESSION_SECRET` (variável da Vercel) assina as sessões, marca o hash da senha nos
tokens, assina o código por e-mail e deriva a chave que cifra os segredos das conexões
dos clientes (chave do Muse, tokens de YouTube/Instagram, Shopee). Trocar o valor de
uma vez derrubaria todas as sessões e tornaria os segredos guardados ilegíveis. A
rotação segura usa a janela com `SESSION_SECRET_ANTERIOR`:

1. Gere um segredo novo, longo e aleatório.
2. Na Vercel (Settings → Environment Variables), copie o valor atual de
   `SESSION_SECRET` para uma variável nova `SESSION_SECRET_ANTERIOR`, troque
   `SESSION_SECRET` pelo valor novo e faça um redeploy.
3. Durante a janela: sessões, códigos por e-mail e segredos antigos continuam valendo;
   tudo que nasce (login novo, conexão nova) já usa o segredo novo. Quando uma conexão
   antiga é lida para produzir, o servidor regrava o segredo recifrado com o novo
   (`api/_producao.js`), sem o cliente precisar reconectar.
4. Espere as sessões antigas expirarem (7 dias) e as conexões ativas serem lidas ao
   menos uma vez. Conexão que nunca é lida continua cifrada com o antigo: se ela for
   usada depois, o cliente reconecta no passo dela.
5. Apague `SESSION_SECRET_ANTERIOR` na Vercel e faça um redeploy. A partir daí, token
   ou segredo do segredo antigo não vale mais — é o ponto da rotação.

Nunca coloque os valores em arquivo, chat ou commit: eles vivem só nas variáveis da
Vercel. Se o segredo vazar, faça a rotação na hora e apague o anterior assim que as
conexões forem recifradas/reconectadas, aceitando derrubar as sessões antigas.
