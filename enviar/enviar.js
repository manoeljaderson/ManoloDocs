'use strict';
// A chave fica só nesta variável: nunca é gravada no navegador nem no site.
let chave = '';
const REPO = document.body.dataset.repo;
const PASTAS_PADRAO = (document.body.dataset.pastas || '').split('|').map(s => s.trim()).filter(Boolean);
const TIPOS = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp', 'txt', 'csv', 'jpg', 'jpeg', 'png', 'webp', 'zip'];
const LIMITE = 25 * 1024 * 1024;
const $ = id => document.getElementById(id);

let pastas = [...PASTAS_PADRAO];
let destinoAtivo = new URLSearchParams(window.location.search).get('pasta') || PASTAS_PADRAO[0] || '';
let filtroLista = '__todas__';
let fila = [], publicados = new Map(), ocupado = false;

function avisar(texto, erro = false) {
  $('msg').textContent = texto;
  $('msg').classList.toggle('erro', erro);
  $('msg').hidden = !texto;
}

function categoriaDe(ext) {
  if (['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg', 'avif'].includes(ext)) return 'img';
  if (ext === 'pdf') return 'pdf';
  if (['xls', 'xlsx', 'csv', 'ods'].includes(ext)) return 'sheet';
  if (['ppt', 'pptx', 'odp'].includes(ext)) return 'slide';
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) return 'zip';
  return 'doc';
}

function formatarTamanho(bytes) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0).replace('.', ',')} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

async function api(caminho, opcoes = {}) {
  let r;
  try {
    r = await fetch(`https://api.github.com/repos/${REPO}${caminho}`, {
      ...opcoes, cache: 'no-store', credentials: 'omit',
      headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${chave}` },
    });
  } catch { throw new Error('Sem conexão com o GitHub. Verifique a internet e tente de novo.'); }
  if (r.ok) return r.json();
  const erro = new Error({
    401: 'Chave inválida ou vencida. Crie outra no GitHub.',
    403: 'O GitHub recusou. Verifique se a chave tem a permissão "Contents: Read and write" ou espere alguns minutos.',
    404: 'A chave não tem acesso a este repositório.',
    409: 'O repositório mudou durante a operação. Tente de novo.',
    422: 'O GitHub não aceitou este arquivo. Recarregue a página e tente de novo.',
  }[r.status] || `O GitHub respondeu com erro ${r.status}. Tente mais tarde.`);
  erro.status = r.status;
  throw erro;
}

const codificarRelativo = rel => rel.split('/').map(encodeURIComponent).join('/');
const caminhoDe = rel => `/contents/documentos/${codificarRelativo(rel)}`;
const urlPublicaDe = rel => `../documentos/${codificarRelativo(rel)}`;
const chaveDe = (pasta, nome) => pasta ? `${pasta}/${nome}` : nome;
const pastaDe = rel => rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '';
const nomeDe = rel => rel.includes('/') ? rel.slice(rel.lastIndexOf('/') + 1) : rel;
const extensao = nome => nome.includes('.') ? nome.split('.').pop().toLowerCase() : '';

function nomeSeguro(nome) {
  return nome.normalize('NFC').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ').replace(/^[\s._#~]+/, '').trim();
}

function problema(arquivo, nome) {
  if (!TIPOS.includes(extensao(nome)) || nome.length < 5) return 'tipo de arquivo não permitido';
  if (nome.length > 120) return 'nome muito longo';
  if (!arquivo.size) return 'arquivo vazio';
  if (arquivo.size > LIMITE) return 'maior que 25 MB';
  return '';
}

function criarBadge(nome) {
  const ext = extensao(nome) || 'arq';
  const badge = document.createElement('span');
  badge.className = 'badge';
  badge.dataset.cat = categoriaDe(ext);
  badge.textContent = ext.toUpperCase();
  return badge;
}

function criarTagPasta(pasta) {
  const tag = document.createElement('span');
  tag.className = 'badge-pasta';
  tag.textContent = pasta || 'Raiz';
  return tag;
}

function desenharDestinos() {
  const wrap = $('destino-opcoes');
  if (!wrap) return;
  const opcoes = [...pastas, ''];
  if (destinoAtivo && !pastas.includes(destinoAtivo)) destinoAtivo = PASTAS_PADRAO[0] || '';

  wrap.replaceChildren(...opcoes.map(pasta => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'destino-btn';
    b.disabled = ocupado;
    b.textContent = pasta || 'Raiz (geral)';
    b.setAttribute('aria-pressed', String(destinoAtivo === pasta));
    b.addEventListener('click', () => {
      destinoAtivo = pasta;
      desenharDestinos();
    });
    return b;
  }));

  if ($('destino-caminho')) {
    $('destino-caminho').textContent = destinoAtivo ? `documentos/${destinoAtivo}/` : 'documentos/';
  }
}

function desenharFiltrosLista() {
  const wrap = $('lista-filtros');
  if (!wrap) return;
  const opcoes = [
    { valor: '__todas__', rotulo: 'Todas' },
    ...pastas.map(p => ({ valor: p, rotulo: p })),
    { valor: '', rotulo: 'Raiz' },
  ];
  wrap.replaceChildren(...opcoes.map(o => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'filtro-btn';
    b.textContent = o.rotulo;
    b.setAttribute('aria-pressed', String(filtroLista === o.valor));
    b.addEventListener('click', () => {
      filtroLista = o.valor;
      desenhar();
    });
    return b;
  }));
}

function linha(rel, detalhe, rotulo, acao, opcoes = {}) {
  const nome = nomeDe(rel);
  const pasta = opcoes.pasta !== undefined ? opcoes.pasta : pastaDe(rel);
  const li = document.createElement('li');
  const info = document.createElement('div');
  info.className = 'linha-info';

  const texto = document.createElement('div');
  texto.className = 'linha-texto';

  const spanNome = document.createElement('span');
  spanNome.className = 'linha-nome';
  spanNome.textContent = nome;
  texto.append(spanNome);

  const meta = document.createElement('span');
  meta.className = `linha-meta${opcoes.aviso ? ' aviso-cor' : ''}`;
  meta.append(criarTagPasta(pasta));
  if (detalhe) meta.append(document.createTextNode(detalhe));
  texto.append(meta);

  info.append(criarBadge(nome), texto);

  const acoes = document.createElement('div');
  acoes.className = 'linha-acoes';

  if (opcoes.urlAbrir) {
    const a = document.createElement('a');
    a.className = 'botao leve pequeno';
    a.href = opcoes.urlAbrir;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = 'Abrir';
    acoes.append(a);
  }

  const b = document.createElement('button');
  b.type = 'button';
  b.className = `botao pequeno ${opcoes.perigo ? 'perigo' : 'leve'}`;
  b.textContent = rotulo;
  b.disabled = ocupado;
  b.setAttribute('aria-label', `${rotulo} ${rel}`);
  b.addEventListener('click', acao);
  acoes.append(b);

  li.append(info, acoes);
  return li;
}

function desenhar() {
  desenharDestinos();
  desenharFiltrosLista();

  $('fila').replaceChildren(...fila.map(f => {
    const rel = chaveDe(f.pasta, f.nome);
    const tamanho = formatarTamanho(f.arquivo.size);
    const detalhe = publicados.has(rel) ? `${tamanho} · Vai substituir o arquivo publicado` : tamanho;
    return linha(rel, detalhe, 'Tirar', () => {
      fila = fila.filter(x => x !== f); desenhar();
    }, { aviso: publicados.has(rel), pasta: f.pasta });
  }));

  const todosPublicados = [...publicados.keys()];
  if ($('publicados-qtd')) $('publicados-qtd').textContent = String(todosPublicados.length);

  const filtrados = todosPublicados.filter(rel => {
    if (filtroLista === '__todas__') return true;
    return pastaDe(rel) === filtroLista;
  });

  if (filtrados.length) {
    $('lista').replaceChildren(...filtrados.map(rel =>
      linha(rel, '', 'Apagar', () => apagar(rel), {
        perigo: true,
        urlAbrir: urlPublicaDe(rel),
      })
    ));
  } else {
    const li = document.createElement('li');
    li.className = 'vazio-lista';
    li.textContent = filtroLista === '__todas__'
      ? 'Nenhum documento publicado ainda.'
      : `Nenhum documento em ${filtroLista || 'Raiz'}.`;
    $('lista').replaceChildren(li);
  }

  $('enviar').disabled = ocupado || !fila.length || !$('aceite').checked;
  $('arquivos').disabled = $('sair').disabled = $('aceite').disabled = ocupado;
}

async function carregar() {
  const encontrados = new Map();
  const pastasSet = new Set(PASTAS_PADRAO);
  let itens = [];
  try { itens = await api('/contents/documentos'); } catch (e) { if (e.status !== 404) throw e; }

  for (const item of itens) {
    if (item.name.startsWith('.')) continue;
    if (item.type === 'file') {
      encontrados.set(item.name, item.sha);
    } else if (item.type === 'dir') {
      pastasSet.add(item.name);
      try {
        const sub = await api(`/contents/documentos/${encodeURIComponent(item.name)}`);
        for (const s of sub) {
          if (s.type === 'file' && !s.name.startsWith('.')) {
            encontrados.set(chaveDe(item.name, s.name), s.sha);
          }
        }
      } catch (e) { if (e.status !== 404) throw e; }
    }
  }

  pastas = [...pastasSet];
  if (destinoAtivo && !pastas.includes(destinoAtivo)) destinoAtivo = PASTAS_PADRAO[0] || '';
  publicados = encontrados;
}

function adicionar(arquivos) {
  if (ocupado) return;
  const recusados = [];
  for (const arquivo of arquivos) {
    const nome = nomeSeguro(arquivo.name), p = problema(arquivo, nome);
    if (p) { recusados.push(`${arquivo.name}: ${p}`); continue; }
    const pasta = destinoAtivo;
    const rel = chaveDe(pasta, nome);
    fila = fila.filter(f => chaveDe(f.pasta, f.nome) !== rel).concat({ pasta, nome, arquivo });
  }
  // Arquivos novos exigem nova confirmação de que são públicos.
  $('aceite').checked = false;
  avisar(recusados.length ? `Não incluído. ${recusados.join('; ')}.` : '', true);
  desenhar();
}

const base64 = arquivo => new Promise((ok, falha) => {
  const l = new FileReader();
  l.onload = () => ok(l.result.slice(l.result.indexOf(',') + 1));
  l.onerror = () => falha(new Error('Não consegui ler o arquivo.'));
  l.readAsDataURL(arquivo);
});

// Acompanha a publicação até a mudança aparecer de fato no site.
const pendentes = new Map();
let acompanhando = false;

function mostrarSituacao() {
  $('situacao').replaceChildren(...[...pendentes].map(([rel, p]) => {
    const nome = nomeDe(rel);
    const pasta = pastaDe(rel);
    const li = document.createElement('li');
    const info = document.createElement('div');
    info.className = 'linha-info';

    const texto = document.createElement('div');
    texto.className = 'linha-texto';

    const spanNome = document.createElement('span');
    spanNome.className = 'linha-nome';
    spanNome.textContent = nome;

    const s = document.createElement('span');
    s.className = `linha-meta${p.estado === 'pronto' ? ' ok' : p.estado === 'demorou' ? ' aviso-cor' : ''}`;
    s.append(criarTagPasta(pasta));
    if (p.estado === 'publicando') {
      const spin = document.createElement('span');
      spin.className = 'spinner';
      spin.setAttribute('aria-hidden', 'true');
      s.append(spin);
    }
    const statusTxt = p.estado === 'pronto' ? (p.sha ? 'Já está no site' : 'Saiu do site')
      : p.estado === 'demorou' ? 'Está demorando mais que o normal'
      : p.sha ? 'Publicando, espere um pouco...' : 'Removendo, espere um pouco...';
    s.append(document.createTextNode(statusTxt));

    texto.append(spanNome, s);
    info.append(criarBadge(nome), texto);
    li.append(info);

    if (p.estado === 'demorou' || (p.estado === 'pronto' && p.sha)) {
      const acoes = document.createElement('div');
      acoes.className = 'linha-acoes';
      const a = document.createElement('a');
      a.className = 'botao leve pequeno'; a.target = '_blank'; a.rel = 'noopener noreferrer';
      a.textContent = p.sha && p.estado === 'pronto' ? 'Abrir' : 'Ver andamento';
      a.href = p.estado === 'pronto' ? `${urlPublicaDe(rel)}?v=${p.sha.slice(0, 8)}` : `https://github.com/${REPO}/actions`;
      acoes.append(a);
      li.append(acoes);
    }
    return li;
  }));
}

async function shaPublicado(rel) {
  const r = await fetch(`${urlPublicaDe(rel)}?t=${Date.now()}`, { cache: 'no-store' });
  if (!r.ok) return '';
  const dados = new Uint8Array(await r.arrayBuffer()), topo = new TextEncoder().encode(`blob ${dados.length}\0`);
  const tudo = new Uint8Array(topo.length + dados.length);
  tudo.set(topo); tudo.set(dados, topo.length);
  return [...new Uint8Array(await crypto.subtle.digest('SHA-1', tudo))].map(b => b.toString(16).padStart(2, '0')).join('');
}

function extrairRelativo(href) {
  const marcador = '/documentos/';
  const idx = href.indexOf(marcador);
  if (idx === -1) return '';
  const bruto = href.slice(idx + marcador.length).split('?')[0].split('#')[0];
  return bruto.split('/').map(decodeURIComponent).join('/').normalize('NFC');
}

async function acompanhar(rel, sha, trocado = false) {
  pendentes.delete(rel);
  pendentes.set(rel, { sha, trocado, estado: 'publicando', limite: Date.now() + 5 * 60000 });
  mostrarSituacao();
  if (acompanhando) return;
  acompanhando = true;
  const abertos = () => [...pendentes].filter(([, p]) => p.estado === 'publicando');
  while (abertos().length) {
    await new Promise(ok => setTimeout(ok, 6000));
    try {
      const r = await fetch(`../?t=${Date.now()}`, { cache: 'no-store' });
      if (r.ok) {
        const pagina = new DOMParser().parseFromString(await r.text(), 'text/html');
        const nomes = new Set([...pagina.querySelectorAll('a.folha')].map(a => extrairRelativo(a.getAttribute('href') || '')));
        for (const [n, p] of abertos()) {
          const visivel = nomes.has(n.normalize('NFC'));
          if (p.sha ? visivel && (!p.trocado || await shaPublicado(n) === p.sha) : !visivel) p.estado = 'pronto';
        }
      }
    } catch { /* falha passageira: tenta na próxima volta */ }
    for (const [, p] of abertos()) if (Date.now() > p.limite) p.estado = 'demorou';
    mostrarSituacao();
  }
  acompanhando = false;
  // Evita que o navegador mostre a cópia antiga da página inicial.
  $('voltar').href = `../?v=${Date.now()}`;
}

async function publicar() {
  if (ocupado || !fila.length || !$('aceite').checked) return;
  ocupado = true; desenhar();
  let n = 0;
  try {
    while (fila.length) {
      const { pasta, nome, arquivo } = fila[0];
      const rel = chaveDe(pasta, nome);
      avisar(`Enviando ${nome} para ${pasta ? `documentos/${pasta}/` : 'documentos/'}...`);
      const corpo = { message: `Publica ${rel}`, content: await base64(arquivo) };
      if (publicados.has(rel)) corpo.sha = publicados.get(rel);
      const r = await api(caminhoDe(rel), { method: 'PUT', body: JSON.stringify(corpo) });
      acompanhar(rel, r.content.sha, publicados.has(rel) || pendentes.has(rel));
      publicados.set(rel, r.content.sha);
      fila.shift(); n++; desenhar();
    }
    $('aceite').checked = false;
    avisar(`${n === 1 ? '1 documento enviado' : `${n} documentos enviados`}. Acompanhe abaixo quando aparecer no site.`);
  } catch (e) {
    const f = fila[0];
    avisar(`${n ? `${n} enviado(s). ` : ''}${f.nome} não foi enviado. ${e.message}`, true);
  }
  ocupado = false; desenhar();
}

async function apagar(rel) {
  if (ocupado || !confirm(`Apagar "${rel}" do site?\n\nUma cópia continua no histórico público do repositório.`)) return;
  ocupado = true; desenhar();
  try {
    await api(caminhoDe(rel), { method: 'DELETE', body: JSON.stringify({ message: `Remove ${rel}`, sha: publicados.get(rel) }) });
    publicados.delete(rel);
    acompanhar(rel, '');
    avisar(`${nomeDe(rel)} foi apagado. Acompanhe abaixo quando sair do site.`);
  } catch (e) { avisar(`${nomeDe(rel)} não foi apagado. ${e.message}`, true); }
  ocupado = false; desenhar();
}

function sair() {
  chave = ''; fila = []; publicados = new Map(); filtroLista = '__todas__';
  $('chave').value = ''; $('chave').type = 'password'; $('aceite').checked = false;
  if ($('toggle-chave')) {
    $('toggle-chave').setAttribute('aria-pressed', 'false');
    $('toggle-chave').setAttribute('aria-label', 'Mostrar chave');
  }
  desenhar();
  $('painel').hidden = true; $('entrar-wrap').hidden = false;
}

if ($('toggle-chave')) {
  $('toggle-chave').addEventListener('click', () => {
    const mostrar = $('chave').type === 'password';
    $('chave').type = mostrar ? 'text' : 'password';
    $('toggle-chave').setAttribute('aria-pressed', String(mostrar));
    $('toggle-chave').setAttribute('aria-label', mostrar ? 'Ocultar chave' : 'Mostrar chave');
  });
}

$('entrar').addEventListener('submit', async ev => {
  ev.preventDefault();
  if (ocupado) return;
  const valor = $('chave').value.trim();
  if (!/^github_pat_\w+$/.test(valor)) {
    $('chave').value = '';
    return avisar('Use uma chave do tipo "Fine-grained", que começa com github_pat_. Senhas e chaves antigas dão acesso demais e não são aceitas.', true);
  }
  ocupado = true; chave = valor; avisar('Conferindo com o GitHub...');
  try {
    const r = await api('');
    if (!r.permissions || !r.permissions.push) throw new Error('Esta conta não pode publicar neste site.');
    await carregar();
    $('chave').value = ''; $('entrar-wrap').hidden = true; $('painel').hidden = false; avisar('');
  } catch (e) { chave = ''; avisar(e.message, true); }
  ocupado = false; desenhar();
});
$('sair').addEventListener('click', () => { sair(); avisar('Você saiu.'); });
$('enviar').addEventListener('click', publicar);
$('aceite').addEventListener('change', desenhar);
$('arquivos').accept = TIPOS.map(t => `.${t}`).join(',');
$('arquivos').addEventListener('change', e => { adicionar(e.target.files); e.target.value = ''; });
for (const t of ['dragover', 'drop']) document.addEventListener(t, e => e.preventDefault());
$('solta').addEventListener('dragover', () => $('solta').classList.add('ativa'));
$('solta').addEventListener('dragleave', () => $('solta').classList.remove('ativa'));
$('solta').addEventListener('drop', e => { $('solta').classList.remove('ativa'); adicionar(e.dataTransfer.files); });

// Sai sozinho após 15 minutos sem uso.
let relogio;
const renovar = () => { clearTimeout(relogio); relogio = setTimeout(function fim() {
  if (!chave) return;
  if (ocupado) { relogio = setTimeout(fim, 60000); return; }
  sair(); avisar('Você saiu por inatividade.');
}, 15 * 60000); };
for (const t of ['pointerdown', 'keydown']) document.addEventListener(t, renovar);
window.addEventListener('pagehide', sair);

// Não funciona dentro de outra página, para evitar cliques enganosos.
if (window.top === window.self) $('entrar-wrap').hidden = false;
else avisar('Abra esta página diretamente, fora de outro site.', true);
