'use strict';
(function () {
  var pastas = document.getElementById('pastas');
  if (!pastas) return;
  var grades = [].slice.call(pastas.querySelectorAll('.grade'));

  var itens = [].slice.call(pastas.querySelectorAll('.grade > li'));
  var busca = document.getElementById('busca');
  var btnLimparBusca = document.getElementById('busca-limpar');
  var atalhoBusca = document.getElementById('busca-atalho');
  var filtrosWrap = document.getElementById('filtros');
  var btnGrade = document.getElementById('vista-grade');
  var btnLista = document.getElementById('vista-lista');
  var vazio = document.getElementById('vazio');
  var btnLimparFiltros = document.getElementById('limpar-filtros');
  var meta = document.getElementById('resultado-meta');

  var VIEW_KEY = 'meu-site-vista';
  var filtroAtivo = 'todos';

  var limpa = function (texto) {
    return (texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  };

  /* ----------------------------------------------------------------------
     Persistência de visualização (Grade / Lista)
     ---------------------------------------------------------------------- */
  function aplicarVista(vista) {
    var ehLista = vista === 'lista';
    grades.forEach(function (g) { g.classList.toggle('is-lista', ehLista); });
    if (btnGrade) btnGrade.setAttribute('aria-pressed', String(!ehLista));
    if (btnLista) btnLista.setAttribute('aria-pressed', String(ehLista));
  }

  try {
    aplicarVista(localStorage.getItem(VIEW_KEY) === 'lista' ? 'lista' : 'grade');
  } catch (_) {
    aplicarVista('grade');
  }

  if (btnGrade) {
    btnGrade.addEventListener('click', function () {
      aplicarVista('grade');
      try { localStorage.setItem(VIEW_KEY, 'grade'); } catch (_) { /* ignora */ }
    });
  }

  if (btnLista) {
    btnLista.addEventListener('click', function () {
      aplicarVista('lista');
      try { localStorage.setItem(VIEW_KEY, 'lista'); } catch (_) { /* ignora */ }
    });
  }

  /* ----------------------------------------------------------------------
     Filtros dinâmicos (mostra apenas categorias com arquivos)
     ---------------------------------------------------------------------- */
  var contagens = { todos: itens.length };
  itens.forEach(function (li) {
    var cat = li.dataset.cat || 'doc';
    contagens[cat] = (contagens[cat] || 0) + 1;
  });

  if (filtrosWrap) {
    var botoesFiltro = [].slice.call(filtrosWrap.querySelectorAll('.filtro-btn'));
    var visiveisCats = 0;
    botoesFiltro.forEach(function (btn) {
      var cat = btn.dataset.filtro;
      var q = contagens[cat] || 0;
      var spanQtd = btn.querySelector('.filtro-qtd');
      if (spanQtd) spanQtd.textContent = String(q);
      if (cat !== 'todos' && q === 0) {
        btn.hidden = true;
      } else if (cat !== 'todos') {
        visiveisCats++;
      }
      btn.addEventListener('click', function () {
        filtroAtivo = cat;
        botoesFiltro.forEach(function (b) {
          b.setAttribute('aria-pressed', String(b === btn));
        });
        filtrar();
      });
    });
    // Se só existe uma categoria além de "Todos", esconde filtros redundantes
    if (visiveisCats < 2) {
      filtrosWrap.hidden = true;
    }
  }

  /* ----------------------------------------------------------------------
     Busca em tempo real + atalho '/'
     ---------------------------------------------------------------------- */
  function filtrar() {
    var termoBruto = busca ? busca.value.trim() : '';
    var q = limpa(termoBruto);
    var visiveis = 0;

    itens.forEach(function (li) {
      var matchCat = filtroAtivo === 'todos' || li.dataset.cat === filtroAtivo;
      var texto = limpa(li.dataset.busca || li.textContent);
      var matchBusca = !q || texto.indexOf(q) !== -1;
      var mostrar = matchCat && matchBusca;
      li.hidden = !mostrar;
      if (mostrar) visiveis++;
    });

    if (btnLimparBusca) btnLimparBusca.hidden = !termoBruto;
    if (atalhoBusca) atalhoBusca.hidden = Boolean(termoBruto);
    if (vazio) vazio.hidden = visiveis > 0 || !itens.length;
    pastas.hidden = itens.length > 0 && visiveis === 0;
    grades.forEach(function (g) {
      var algum = [].some.call(g.children, function (li) { return !li.hidden; });
      g.hidden = !algum;
      g.parentElement.querySelector('.pasta-vazia').hidden = algum;
    });

    if (meta) {
      var filtrando = filtroAtivo !== 'todos' || Boolean(q);
      meta.hidden = !filtrando;
      if (filtrando) {
        meta.textContent = 'Mostrando ' + visiveis + ' de ' + itens.length + (itens.length === 1 ? ' item' : ' itens');
      }
    }
  }

  if (busca) {
    busca.addEventListener('input', filtrar);
    busca.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && busca.value) {
        ev.stopPropagation();
        busca.value = '';
        filtrar();
      }
    });
  }

  if (btnLimparBusca) {
    btnLimparBusca.addEventListener('click', function () {
      busca.value = '';
      filtrar();
      busca.focus();
    });
  }

  if (btnLimparFiltros) {
    btnLimparFiltros.addEventListener('click', function () {
      if (busca) busca.value = '';
      filtroAtivo = 'todos';
      if (filtrosWrap) {
        [].slice.call(filtrosWrap.querySelectorAll('.filtro-btn')).forEach(function (b) {
          b.setAttribute('aria-pressed', String(b.dataset.filtro === 'todos'));
        });
      }
      filtrar();
      if (busca) busca.focus();
    });
  }

  document.addEventListener('keydown', function (ev) {
    if (ev.key !== '/' || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    var tag = document.activeElement ? document.activeElement.tagName : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || (dialog && dialog.open)) return;
    if (busca) {
      ev.preventDefault();
      busca.focus();
    }
  });

  /* ----------------------------------------------------------------------
     Pré-visualização rápida (<dialog>) para imagens e textos
     ---------------------------------------------------------------------- */
  var dialog = document.getElementById('preview-dialog');
  var dTitulo = document.getElementById('dialog-titulo');
  var dBadge = document.getElementById('dialog-badge');
  var dDim = document.getElementById('dialog-dim');
  var dBody = document.getElementById('dialog-body');
  var dAbrir = document.getElementById('dialog-abrir');
  var dBaixar = document.getElementById('dialog-baixar');
  var dAnt = document.getElementById('dialog-anterior');
  var dProx = document.getElementById('dialog-proximo');
  var dFechar = document.getElementById('dialog-fechar');
  var dFechar2 = document.getElementById('dialog-fechar-rodape');

  var tiposImg = { jpg: 1, jpeg: 1, png: 1, webp: 1, gif: 1, svg: 1, avif: 1 };
  var tiposTxt = { txt: 1, md: 1, log: 1, csv: 1, json: 1 };
  var listaPreview = [];
  var indiceAtual = -1;

  function podeVisualizar(tipo) {
    return Boolean(tiposImg[tipo] || tiposTxt[tipo]);
  }

  function atualizarListaPreview() {
    listaPreview = itens.filter(function (li) {
      return !li.hidden && podeVisualizar(li.dataset.tipo || '');
    });
  }

  function renderizarPreview(li) {
    if (!dialog || !li) return;
    var ancora = li.querySelector('a.folha');
    if (!ancora) return;

    var url = ancora.getAttribute('href');
    var tipo = (li.dataset.tipo || '').toLowerCase();
    var cat = li.dataset.cat || 'doc';
    var nome = li.dataset.nome || ancora.textContent.trim();

    dTitulo.textContent = nome;
    dBadge.textContent = tipo.toUpperCase();
    dBadge.dataset.cat = cat;
    dDim.textContent = '';
    dAbrir.href = url;
    dBaixar.href = url;
    dBaixar.setAttribute('download', li.dataset.arquivo || nome);

    dBody.classList.toggle('is-img-view', Boolean(tiposImg[tipo]));
    dBody.replaceChildren();

    if (tiposImg[tipo]) {
      var img = document.createElement('img');
      img.alt = nome;
      img.src = url;
      img.addEventListener('load', function () {
        if (img.naturalWidth && img.naturalHeight) {
          dDim.textContent = img.naturalWidth + ' × ' + img.naturalHeight + ' px';
        }
      });
      img.addEventListener('error', function () {
        dBody.classList.remove('is-img-view');
        var erro = document.createElement('p');
        erro.className = 'dialog-msg';
        erro.textContent = 'Não foi possível carregar a imagem aqui. Use o botão "Abrir original".';
        dBody.replaceChildren(erro);
      });
      dBody.appendChild(img);
    } else if (tiposTxt[tipo]) {
      var carregando = document.createElement('p');
      carregando.className = 'dialog-msg';
      carregando.textContent = 'Carregando conteúdo...';
      dBody.appendChild(carregando);

      var urlAtual = url;
      fetch(url, { cache: 'no-store' })
        .then(function (r) {
          if (!r.ok) throw new Error('erro');
          return r.text();
        })
        .then(function (texto) {
          if (dAbrir.getAttribute('href') !== urlAtual) return;
          var pre = document.createElement('pre');
          pre.className = 'dialog-txt';
          pre.textContent = texto.length > 200000 ? texto.slice(0, 200000) + '\n\n[Conteúdo truncado — use "Abrir original" para ver tudo.]' : texto;
          dBody.replaceChildren(pre);
          dDim.textContent = texto.split(/\r?\n/).length + (texto.split(/\r?\n/).length === 1 ? ' linha' : ' linhas');
        })
        .catch(function () {
          if (dAbrir.getAttribute('href') !== urlAtual) return;
          var erro = document.createElement('p');
          erro.className = 'dialog-msg';
          erro.textContent = 'Não foi possível exibir este arquivo aqui. Use "Abrir original".';
          dBody.replaceChildren(erro);
        });
    }

    var multi = listaPreview.length > 1;
    if (dAnt) { dAnt.hidden = !multi; dAnt.disabled = indiceAtual <= 0; }
    if (dProx) { dProx.hidden = !multi; dProx.disabled = indiceAtual >= listaPreview.length - 1; }
  }

  function abrirPreview(li) {
    if (!dialog || typeof dialog.showModal !== 'function') return false;
    atualizarListaPreview();
    indiceAtual = listaPreview.indexOf(li);
    if (indiceAtual === -1) return false;
    renderizarPreview(li);
    if (!dialog.open) dialog.showModal();
    return true;
  }

  function navegar(delta) {
    var novo = indiceAtual + delta;
    if (novo < 0 || novo >= listaPreview.length) return;
    indiceAtual = novo;
    renderizarPreview(listaPreview[indiceAtual]);
  }

  pastas.addEventListener('click', function (ev) {
    var trigger = ev.target.closest('a.folha, button[data-preview]');
    if (!trigger) return;
    if (trigger.tagName === 'A' && (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button !== 0)) {
      return;
    }
    var li = trigger.closest('li');
    if (!li || !podeVisualizar(li.dataset.tipo || '')) return;
    if (abrirPreview(li)) ev.preventDefault();
  });

  if (dAnt) dAnt.addEventListener('click', function () { navegar(-1); });
  if (dProx) dProx.addEventListener('click', function () { navegar(1); });
  if (dFechar) dFechar.addEventListener('click', function () { dialog.close(); });
  if (dFechar2) dFechar2.addEventListener('click', function () { dialog.close(); });

  if (dialog) {
    dialog.addEventListener('click', function (ev) {
      if (ev.target === dialog) dialog.close();
    });
    dialog.addEventListener('keydown', function (ev) {
      if (ev.key === 'ArrowLeft') navegar(-1);
      if (ev.key === 'ArrowRight') navegar(1);
    });
  }

  filtrar();
})();

/* ------------------------------------------------------------------------
   Campo de código da página inicial: leva ao link curto correspondente
   ------------------------------------------------------------------------ */
(function () {
  var form = document.getElementById('codigo-form');
  if (!form) return;
  var campo = document.getElementById('codigo');
  var botao = document.getElementById('codigo-ir');
  var msg = document.getElementById('codigo-msg');

  function avisar(texto) {
    msg.textContent = texto;
    msg.hidden = !texto;
    campo.setAttribute('aria-invalid', String(Boolean(texto)));
  }

  campo.addEventListener('input', function () { avisar(''); });

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var codigo = campo.value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    if (!codigo) return avisar('Digite o código que você recebeu.');
    var url = form.dataset.base + codigo;
    avisar('');
    botao.disabled = true;
    fetch(url, { cache: 'no-store' })
      .then(function (r) {
        if (r.status === 404) return '';
        if (!r.ok) throw new Error('erro');
        return r.text();
      })
      .then(function (html) {
        // Só segue para páginas de link curto, não para outras partes do site.
        var pagina = new DOMParser().parseFromString(html, 'text/html');
        if (pagina.body.dataset.arquivo) location.href = url;
        else { avisar('Código não encontrado. Confira e tente de novo.'); campo.focus(); }
      })
      .catch(function () { avisar('Não foi possível verificar o código. Confira sua internet e tente de novo.'); })
      .then(function () { botao.disabled = false; });
  });
})();
