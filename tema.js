/* ==========================================================================
   Tema e alternância claro/escuro (sem piscar ao carregar)
   ========================================================================== */
(function () {
  'use strict';

  var STORAGE_KEY = 'meu-site-tema';
  var root = document.documentElement;

  function lerPreferencia() {
    try {
      var salvo = localStorage.getItem(STORAGE_KEY);
      if (salvo === 'light' || salvo === 'dark') return salvo;
    } catch (_) {
      /* armazenamento indisponível */
    }
    return '';
  }

  function aplicar(tema) {
    if (tema === 'light' || tema === 'dark') {
      root.dataset.theme = tema;
    } else {
      delete root.dataset.theme;
    }
  }

  function temaAtivo() {
    if (root.dataset.theme === 'light' || root.dataset.theme === 'dark') {
      return root.dataset.theme;
    }
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function atualizarBotao() {
    var btn = document.getElementById('btn-tema');
    if (!btn) return;
    var ativo = temaAtivo();
    var proximo = ativo === 'dark' ? 'claro' : 'escuro';
    btn.setAttribute('aria-label', 'Mudar para tema ' + proximo);
    btn.setAttribute('title', 'Mudar para tema ' + proximo);
    btn.dataset.activeTheme = ativo;
  }

  aplicar(lerPreferencia());

  document.addEventListener('DOMContentLoaded', function () {
    atualizarBotao();
    var btn = document.getElementById('btn-tema');
    if (btn) {
      btn.addEventListener('click', function () {
        var novo = temaAtivo() === 'dark' ? 'light' : 'dark';
        aplicar(novo);
        try { localStorage.setItem(STORAGE_KEY, novo); } catch (_) { /* ignora */ }
        atualizarBotao();
      });
    }
    var media = window.matchMedia('(prefers-color-scheme: dark)');
    if (media.addEventListener) {
      media.addEventListener('change', function () {
        if (!lerPreferencia()) atualizarBotao();
      });
    }
  });
})();
