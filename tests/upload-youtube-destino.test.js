// Upload resumível: o PUT do vídeo só vai p/ https em googleapis.com.
// Antes o Location da resposta era seguido cegamente (arquivo do cliente
// p/ qualquer destino, inclusive rede interna, se o header viesse errado).
const assert = require('assert');
const { urlUploadYouTube } = require('../api/_producao');
assert.ok(urlUploadYouTube('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&upload_id=abc'));
assert.ok(urlUploadYouTube('https://youtube.googleapis.com/upload/abc'));
for (const u of ['https://127.0.0.1/upload', 'https://169.254.169.254/latest/meta-data/',
  'https://evilgoogleapis.com/upload', 'https://googleapis.com.evil.com/upload',
  'http://www.googleapis.com/upload', 'https://usuario:senha@www.googleapis.com/upload',
  '', null, undefined, 'lixo'])
  assert.strictEqual(urlUploadYouTube(u), null, String(u));
console.log('upload-youtube-destino.test.js: OK');
