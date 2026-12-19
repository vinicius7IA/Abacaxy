# Monitoramento do Abacaxy

O `/api/health` responde **200** quando o banco responde e **503** quando o
banco está fora ou sem configuração — monitor de uptime alerta pelo status.

## Checagem com alerta

`scripts/monitorar-saude.js` consulta o health e, se estiver fora, manda
POST JSON `{texto, health}` para `ALERTA_WEBHOOK_URL` (qualquer receptor:
grupo, automação, serviço de alerta). A URL do webhook mora só na variável
de ambiente, nunca no código.

```bash
HEALTH_URL=https://abacaxy.vercel.app/api/health \
ALERTA_WEBHOOK_URL=<url do receptor> \
node scripts/monitorar-saude.js
# saída 0 = saudável · 1 = fora do ar (alerta tentado)
```

Agende a cada 5 minutos num cron externo (ou no cron do Muse) para o
alerta chegar sem ninguém olhar o painel. Sem `ALERTA_WEBHOOK_URL`, o script
só reporta o estado e sai com código 1 — quem chama decide o aviso.
