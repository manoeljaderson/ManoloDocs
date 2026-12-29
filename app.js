'use strict';
(function () {
  var grade = document.getElementById('grade');
  if (!grade) return;

  var itens = [].slice.call(grade.querySelectorAll(':scope > li'));
  var secaoPastas = document.getElementById('secao-pastas');
  var tituloArquivosRow = document.getElementById('titulo-arquivos-row');
  var tituloArquivos = document.getElementById('titulo-arquivos');
  var breadcrumbBar = document.getElementById('breadcrumb-bar');
  var crumbAtual = document.getElementById('crumb-atual');
  var btnVoltarRaiz = document.getElementById('voltar-raiz');
  var linkEnviarPasta = document.getElementById('enviar-pasta');
  var toolbar = document.getElementById('toolbar');
  var busca = document.getElementById('busca');
  var btnLimparBusca = document.getElementById('busca-limpar');
  var atalhoBusca = document.getElementById('busca-atalho');
  var filtrosWrap = document.getElementById('filtros');
  var btnGrade = document.getElementById('vista-grade');
  var btnLista = document.getElementById('vista-lista');
  var vazio = document.getElementById('vazio');
  var vazioTitulo = document.getElementById('vazio-titulo');
  var vazioTexto = document.getElementById('vazio-texto');
  var btnLimparFiltros = document.getElementById('limpar-filtros');
  var linkVazioEnviar = document.getElementById('vazio-enviar');
  var meta = document.getElementById('resultado-meta');

  var enviarBaseUrl = document.body.dataset.enviarUrl || './enviar/';
  var botoesPasta = [].slice.call(document.querySelectorAll('[data-abrir-pasta]'));
  var nomesPastas = botoesPasta.map(function (b) { return b.dataset.abrirPasta || ''; });

  var VIEW_KEY = 'meu-site-vista';
  var filtroAtivo = 'todos';
  var pastaAtiva = '';

  var limpa = function (texto) {
    return (texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  };

  function urlEnviar(pasta) {
    if (!pasta) return enviarBaseUrl;
    var sep = enviarBaseUrl.indexOf('?') === -1 ? '?' : '&';
    return enviarBaseUrl + sep + 'pasta=' + encodeURIComponent(pasta);
  }

  function lerPastaDaHash() {
    var h = (window.location.hash || '').replace(/^#/, '');
    if (!h) return '';
    if (h.indexOf('pasta=') === 0) {
      var nome = decodeURIComponent(h.slice(6));
      if (nomesPastas.indexOf(nome) !== -1) return nome;
      // Também aceita pasta existente nos arquivos
      if (itens.some(function (li) { return (li.dataset.pasta || '') === nome; })) return nome;
    }
    return '';
  }

  /* ----------------------------------------------------------------------
     Persistência de visualização (Grade / Lista)
     ---------------------------------------------------------------------- */
  function aplicarVista(vista) {
    var ehLista = vista === 'lista';
    grade.classList.toggle('is-lista', ehLista);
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
     Atualiza contagens dos botões de filtro para o escopo atual
     ---------------------------------------------------------------------- */
  var botoesFiltro = filtrosWrap ? [].slice.call(filtrosWrap.querySelectorAll('.filtro-btn')) : [];

  botoesFiltro.forEach(function (btn) {
    btn.addEventListener('click', function () {
      filtroAtivo = btn.dataset.filtro;
      botoesFiltro.forEach(function (b) {
        b.setAttribute('aria-pressed', String(b === btn));
      });
      renderizar();
    });
  });

  function atualizarFiltros(escopoItens) {
    if (!filtrosWrap) return;
    var contagens = { todos: escopoItens.length };
    escopoItens.forEach(function (li) {
      var cat = li.dataset.cat || 'doc';
      contagens[cat] = (contagens[cat] || 0) + 1;
    });

    // Se o filtro ativo não existe mais nesse escopo, volta para "todos"
    if (filtroAtivo !== 'todos' && !contagens[filtroAtivo]) {
      filtroAtivo = 'todos';
      botoesFiltro.forEach(function (b) {
        b.setAttribute('aria-pressed', String(b.dataset.filtro === 'todos'));
      });
    }

    var visiveisCats = 0;
    botoesFiltro.forEach(function (btn) {
      var cat = btn.dataset.filtro;
      var q = contagens[cat] || 0;
      var spanQtd = btn.querySelector('.filtro-qtd');
      if (spanQtd) spanQtd.textContent = String(q);
      if (cat !== 'todos' && q === 0) {
        btn.hidden = true;
      } else {
        btn.hidden = false;
        if (cat !== 'todos') visiveisCats++;
      }
    });

    filtrosWrap.hidden = visiveisCats < 2;
  }

  /* ----------------------------------------------------------------------
     Renderização principal (pastas, breadcrumb, busca e filtros)
     ---------------------------------------------------------------------- */
  function renderizar() {
    var termoBruto = busca ? busca.value.trim() : '';
    var q = limpa(termoBruto);
    var buscando = Boolean(q);
    var naPasta = Boolean(pastaAtiva);

    // Pastas aparecem na raiz quando não está buscando
    if (secaoPastas) {
      secaoPastas.hidden = naPasta || buscando;
    }

    // Breadcrumb aparece dentro de uma pasta
    if (breadcrumbBar) {
      breadcrumbBar.hidden = !naPasta;
      if (crumbAtual) crumbAtual.textContent = pastaAtiva;
      if (linkEnviarPasta) {
        linkEnviarPasta.href = urlEnviar(pastaAtiva);
        var spanTxt = linkEnviarPasta.querySelector('span');
        if (spanTxt) spanTxt.textContent = 'Enviar para ' + pastaAtiva;
      }
    }

    // Itens do escopo atual:
    // - dentro de uma pasta: apenas arquivos dessa pasta
    // - na raiz buscando: TODOS os arquivos de todas as pastas
    // - na raiz sem busca: apenas arquivos soltos na raiz (pasta === '')
    var escopoItens = itens.filter(function (li) {
      var p = li.dataset.pasta || '';
      if (naPasta) return p === pastaAtiva;
      if (buscando) return true;
      return p === '';
    });

    var itensRaiz = itens.filter(function (li) { return (li.dataset.pasta || '') === ''; });

    // Atualiza título da seção de arquivos
    if (tituloArquivosRow && tituloArquivos) {
      if (naPasta) {
        tituloArquivosRow.hidden = true;
      } else if (buscando) {
        tituloArquivosRow.hidden = false;
        tituloArquivos.textContent = 'Resultados da busca';
      } else if (itensRaiz.length > 0 && secaoPastas) {
        tituloArquivosRow.hidden = false;
        tituloArquivos.textContent = 'Arquivos gerais';
      } else {
        tituloArquivosRow.hidden = true;
      }
    }

    atualizarFiltros(escopoItens);

    // Exibe/oculta badge de pasta nos cards (útil apenas em busca global na raiz)
    itens.forEach(function (li) {
      var tag = li.querySelector('[data-pasta-tag]');
      if (tag) tag.hidden = naPasta || !buscando;
    });

    var visiveis = 0;
    itens.forEach(function (li) {
      var noEscopo = escopoItens.indexOf(li) !== -1;
      var matchCat = filtroAtivo === 'todos' || li.dataset.cat === filtroAtivo;
      var texto = limpa(li.dataset.busca || li.textContent);
      var matchBusca = !q || texto.indexOf(q) !== -1;
      var mostrar = noEscopo && matchCat && matchBusca;
      li.hidden = !mostrar;
      if (mostrar) visiveis++;
    });

    if (btnLimparBusca) btnLimparBusca.hidden = !termoBruto;
    if (atalhoBusca) atalhoBusca.hidden = Boolean(termoBruto);

    // Mostra toolbar se houver pastas ou arquivos para buscar/filtrar
    if (toolbar) {
      var semConteudoNaPasta = naPasta && escopoItens.length === 0 && !buscando;
      toolbar.hidden = semConteudoNaPasta;
    }

    // Grade e estado vazio
    grade.hidden = visiveis === 0;
    if (vazio) {
      var pastaVaziaSemBusca = naPasta && escopoItens.length === 0 && !buscando;
      var raizSemArquivosSoltos = !naPasta && !buscando && itensRaiz.length === 0 && Boolean(secaoPastas);
      vazio.hidden = visiveis > 0 || raizSemArquivosSoltos;

      if (pastaVaziaSemBusca) {
        if (vazioTitulo) vazioTitulo.textContent = 'Nenhum arquivo em ' + pastaAtiva;
        if (vazioTexto) vazioTexto.textContent = 'Envie arquivos pela área de envio ou direto em documentos/' + pastaAtiva + ' no GitHub.';
        if (btnLimparFiltros) btnLimparFiltros.hidden = true;
        if (linkVazioEnviar) {
          linkVazioEnviar.hidden = false;
          linkVazioEnviar.href = urlEnviar(pastaAtiva);
          linkVazioEnviar.textContent = 'Enviar para ' + pastaAtiva;
        }
      } else {
        if (vazioTitulo) vazioTitulo.textContent = 'Nenhum documento encontrado';
        if (vazioTexto) vazioTexto.textContent = 'Tente buscar por outro termo ou remova o filtro selecionado.';
        if (btnLimparFiltros) btnLimparFiltros.hidden = false;
        if (linkVazioEnviar) linkVazioEnviar.hidden = true;
      }
    }

    if (meta) {
      var filtrando = filtroAtivo !== 'todos' || buscando;
      meta.hidden = !filtrando || (naPasta && escopoItens.length === 0 && !buscando);
      if (!meta.hidden) {
        meta.textContent = 'Mostrando ' + visiveis + ' de ' + escopoItens.length + (escopoItens.length === 1 ? ' item' : ' itens');
      }
    }
  }

  function abrirPasta(nome) {
    pastaAtiva = nome || '';
    filtroAtivo = 'todos';
    botoesFiltro.forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.filtro === 'todos'));
    });
    if (busca) busca.value = '';
    var novoHash = pastaAtiva ? '#pasta=' + encodeURIComponent(pastaAtiva) : '';
    if (window.location.hash !== novoHash) {
      if (novoHash) {
        window.location.hash = novoHash;
      } else if (history.replaceState) {
        history.replaceState(null, '', window.location.pathname + window.location.search);
      } else {
        window.location.hash = '';
      }
    }
    renderizar();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  botoesPasta.forEach(function (btn) {
    btn.addEventListener('click', function () {
      abrirPasta(btn.dataset.abrirPasta || '');
    });
  });

  if (btnVoltarRaiz) {
    btnVoltarRaiz.addEventListener('click', function () {
      abrirPasta('');
    });
  }

  window.addEventListener('hashchange', function () {
    pastaAtiva = lerPastaDaHash();
    filtroAtivo = 'todos';
    if (busca) busca.value = '';
    renderizar();
  });

  /* ----------------------------------------------------------------------
     Busca em tempo real + atalho '/'
     ---------------------------------------------------------------------- */
  if (busca) {
    busca.addEventListener('input', renderizar);
    busca.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && busca.value) {
        ev.stopPropagation();
        busca.value = '';
        renderizar();
      }
    });
  }

  if (btnLimparBusca) {
    btnLimparBusca.addEventListener('click', function () {
      busca.value = '';
      renderizar();
      busca.focus();
    });
  }

  if (btnLimparFiltros) {
    btnLimparFiltros.addEventListener('click', function () {
      if (busca) busca.value = '';
      filtroAtivo = 'todos';
      botoesFiltro.forEach(function (b) {
        b.setAttribute('aria-pressed', String(b.dataset.filtro === 'todos'));
      });
      renderizar();
      if (busca) busca.focus();
    });
  }

  document.addEventListener('keydown', function (ev) {
    if (ev.key !== '/' || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    var tag = document.activeElement ? document.activeElement.tagName : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || (dialog && dialog.open)) return;
    if (busca && !toolbar.hidden) {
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
          var linhas = texto.split(/\r?\n/).length;
          dDim.textContent = linhas + (linhas === 1 ? ' linha' : ' linhas');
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

  grade.addEventListener('click', function (ev) {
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

  pastaAtiva = lerPastaDaHash();
  renderizar();
})();
