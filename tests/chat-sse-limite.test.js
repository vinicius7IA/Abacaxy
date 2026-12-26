// Chat: fluxo SSE da IA tem teto de memoria (evento pendente e total) e
// aceita separador CRLF — sem isso, resposta que nunca fecha evento faz o
// buffer crescer ate estourar a funcao. Sem rede (fetch mockado).
const assert = require('assert');
process.env.MODEL_API_KEY = 'chave-teste';
delete require.cache[require.resolve('../api/_lib')]; delete require.cache[require.resolve('../api/chat')];
const chat = require('../api/chat');
const resposta = (pedacos) => ({
  ok: true, status: 200,
  headers: { get: () => 'text/event-stream' },
  body: (async function* () { for (const p of pedacos) yield Buffer.from(p); })(),
});
(async () => { const fetchReal = global.fetch; try {
  const args = { system: '', tools: [], messages: [] };
  // 1) evento normal com CRLF: texto chega e a mensagem fecha
  let texto = '';
  global.fetch = async () => resposta([
    'data: {"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}}\r\n\r\n',
    'data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"ola"}}\r\n\r\n',
    'data: {"type":"message_delta","delta":{"stop_reason":"end_turn"}}\r\n\r\n',
  ]);
  const msg = await chat.voltaIA(args, (t) => { texto += t; });
  assert.strictEqual(texto, 'ola');
  assert.strictEqual(msg.stop_reason, 'end_turn');
  // 2) evento que nunca fecha: corta no teto do evento, sem esperar o fim
  global.fetch = async () => resposta(['data: ' + 'x'.repeat(chat.MAX_SSE_EVENTO + 10)]);
  await assert.rejects(() => chat.voltaIA(args, () => {}), /grande demais/);
  // 3) muitos eventos pequenos sem parar: corta no teto total
  const ev = 'data: {"type":"ping"}\n\n';
  global.fetch = async () => resposta(Array(Math.ceil(chat.MAX_SSE_TOTAL / ev.length) + 2).fill(ev));
  await assert.rejects(() => chat.voltaIA(args, () => {}), /grande demais/);
  console.log('chat-sse-limite OK');
} finally { global.fetch = fetchReal; } })().catch((e) => { console.error(e); process.exit(1); });
