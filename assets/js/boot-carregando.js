/* mensagens do carregamento: mudam enquanto o painel abre (some sozinho quando #boot sai) */
  (function(){var f=['Carregando seus canais…','Buscando as visualizações…','Contando os inscritos…','Conferindo a fila de produção…','Vendo o que está pronto para aprovar…','Abrindo o escritório…'],i=0,t=document.getElementById('boot-txt');
  var iv=setInterval(function(){if(!document.getElementById('boot')){clearInterval(iv);return}i=(i+1)%f.length;t.style.opacity=0;setTimeout(function(){t.textContent=f[i];t.style.opacity=1},200)},1300);})();
