(function () {
  var form = document.getElementById('comprar');
  var botao = document.getElementById('botao');
  var estado = document.getElementById('estado');
  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var nome = document.getElementById('nome').value.trim();
    var email = document.getElementById('email').value.trim();
    var whatsapp = document.getElementById('whatsapp').value.trim();
    if (!nome || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      estado.textContent = 'Preencha seu nome e um e-mail válido para continuar.';
      return;
    }
    botao.disabled = true;
    estado.textContent = 'Abrindo o checkout seguro…';
    fetch('/api/checkout/infinitepay', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ produto: 'abacaxy-997', nome: nome, email: email, whatsapp: whatsapp })
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) { return { status: r.status, dados: d }; });
    }).then(function (r) {
      if (r.dados && r.dados.checkout_url) { window.location.href = r.dados.checkout_url; return; }
      botao.disabled = false;
      estado.textContent = r.status === 503
        ? 'O checkout está sendo ligado e abre em breve. Nada foi cobrado.'
        : 'Não consegui abrir o checkout agora. Tente de novo em instantes; nada foi cobrado.';
    }).catch(function () {
      botao.disabled = false;
      estado.textContent = 'Sem conexão para abrir o checkout. Tente de novo; nada foi cobrado.';
    });
  });
})();
