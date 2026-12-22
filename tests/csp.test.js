// CSP sem unsafe-inline em script: nenhuma pagina do lote pode ter
// <script> inline nem handler inline (onclick etc.), e o CSP global
// do vercel.json nao pode voltar a liberar script inline.
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');
let falhas = 0;
function ok(cond, nome) { if (!cond) { falhas++; console.error('FALHA', nome); } }

for (const pagina of ['index.html', 'vendas.html', 'obrigado.html', 'termos.html', 'privacidade.html']) {
  const html = fs.readFileSync(path.join(raiz, pagina), 'utf8');
  ok(!/<script(?![^>]*\bsrc=)[^>]*>/.test(html), pagina + ' sem script inline');
  ok(!/\son(click|load|error|submit|change|input)=/.test(html), pagina + ' sem handler inline');
  ok(!/href="javascript:/.test(html), pagina + ' sem javascript:');
}
// os scripts externalizados existem e sao referenciados
for (const [pagina, src] of [['index.html','assets/js/boot-tema.js'],['index.html','assets/js/tema-inicial.js'],['index.html','assets/js/boot-carregando.js'],['vendas.html','/assets/js/vendas.js']]) {
  ok(fs.readFileSync(path.join(raiz,pagina),'utf8').includes('src="'+src+'"'), pagina+' referencia '+src);
  ok(fs.existsSync(path.join(raiz, src.replace(/^\//,''))), src+' existe');
}
// olho da senha segue funcionando por delegacao, nao onclick
ok(fs.readFileSync(path.join(raiz,'assets/js/boot-tema.js'),'utf8').includes("closest('.senha-olho')"), 'senha-olho por delegacao');
// CSP global: script-src so self; habblaud mantem o dele (bundle proprio)
const vercel = JSON.parse(fs.readFileSync(path.join(raiz,'vercel.json'),'utf8'));
const csps = vercel.headers.flatMap(h => h.headers.filter(x => x.key==='Content-Security-Policy').map(x => ({source:h.source, valor:x.value})));
const global_ = csps.find(c => c.source === '/(.*)');
ok(!!global_, 'CSP global existe');
ok(/script-src 'self';/.test(global_.valor), 'script-src so self no global');
ok(!/script-src[^;]*unsafe-inline/.test(global_.valor), 'sem unsafe-inline em script no global');
ok(!/script-src[^;]*unsafe-eval/.test(global_.valor), 'sem unsafe-eval no global');

// estilo: nenhuma pagina tem <style> nem style= ; CSS vive em arquivo.
// O dinamico do painel (largura/cor/top via innerHTML) usa data-estilo
// aplicado via CSSOM por assets/js/estilo-dinamico.js, entao o
// style-src-attr global e 'none'.
for (const pagina of ['index.html', 'vendas.html', 'obrigado.html', 'termos.html', 'privacidade.html', '404.html']) {
  const html = fs.readFileSync(path.join(raiz, pagina), 'utf8');
  ok(!/<style[\s>]/.test(html), pagina + ' sem bloco style');
  ok(!/\sstyle="/.test(html), pagina + ' sem atributo style');
}
for (const [pagina, href] of [['index.html','assets/css/boot.css'],['index.html','assets/css/videos.css'],['vendas.html','/assets/css/vendas.css'],['obrigado.html','/assets/css/obrigado.css'],['obrigado.html','/assets/css/videos.css'],['termos.html','assets/css/legal.css'],['privacidade.html','assets/css/legal.css'],['404.html','/assets/css/404.css']]) {
  ok(fs.readFileSync(path.join(raiz,pagina),'utf8').includes('href="'+href+'"'), pagina+' referencia '+href);
  ok(fs.existsSync(path.join(raiz, href.replace(/^\//,''))), href+' existe');
}
ok(!/createElement\('style'\)/.test(fs.readFileSync(path.join(raiz,'assets/js/videos.js'),'utf8')), 'videos.js sem injecao de style');
ok(/style-src 'self' https:\/\/fonts\.googleapis\.com;/.test(global_.valor), 'style-src sem unsafe-inline no global');
ok(/style-src-elem 'self' https:\/\/fonts\.googleapis\.com;/.test(global_.valor), 'style-src-elem sem unsafe-inline');
ok(!/style-src-elem[^;]*unsafe-inline/.test(global_.valor), 'elem sem unsafe-inline');
ok(/style-src-attr 'none';/.test(global_.valor), 'style-src-attr none no global');
// nenhum JS do painel/cliente gera atributo style= (seria bloqueado)
function jsDe(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? jsDe(path.join(dir, e.name)) : (e.name.endsWith('.js') ? [path.join(dir, e.name)] : []));
}
for (const arquivo of jsDe(path.join(raiz, 'assets/js'))) {
  ok(!/\sstyle=\\?"/.test(fs.readFileSync(arquivo, 'utf8')), path.relative(raiz, arquivo) + ' sem style=" gerado');
}
for (const pagina of ['index.html', 'comecar.html']) {
  ok(fs.readFileSync(path.join(raiz, pagina), 'utf8').includes('src="assets/js/estilo-dinamico.js"'), pagina + ' carrega estilo-dinamico');
}
// parser do aplicador: largura/cor/custom/url com ; interno; lixo fora
const { analisar } = require(path.join(raiz, 'assets/js/estilo-dinamico.js'));
ok(JSON.stringify(analisar('width:40.0%;background:#abc')) === '[["width","40.0%"],["background","#abc"]]', 'analisar largura+cor');
ok(JSON.stringify(analisar('--c:#fff;top:12px;')) === '[["--c","#fff"],["top","12px"]]', 'analisar custom+top');
ok(JSON.stringify(analisar('background-image:url("https://x/y;a.png")')) === '[["background-image","url(\\"https://x/y;a.png\\")"]]', 'analisar url com ; interno');
ok(analisar('width:expression(alert(1));1x:y;sem-dois-pontos').length === 0, 'analisar descarta expression/invalido');
// excecoes standalone documentadas: habblaud e brand-book
for (const fonte of ['/habblaud/(.*)', '/brand-book(.*)']) {
  ok(csps.some(c => c.source === fonte), 'excecao CSP ' + fonte);
}

if (falhas) { console.error('csp.test.js:', falhas, 'falhas'); process.exit(1); }
console.log('csp.test.js: OK');
