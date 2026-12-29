'use strict';
// A chave fica só nesta variável: nunca é gravada no navegador nem no site.
let chave = '';
const REPO = document.body.dataset.repo;
const TIPOS = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp', 'txt', 'csv', 'jpg', 'jpeg', 'png', 'webp', 'zip', 'apk'];
const limiteMB = nome => extensao(nome) === 'apk' ? 50 : 25;
const $ = id => document.getElementById(id);
const opcoesPasta = [...document.querySelectorAll('input[name=pasta]')];
const PASTAS = opcoesPasta.map(o => o.value);
const pastaEscolhida = () => (opcoesPasta.find(o => o.checked) || {}).value || '';
// Os documentos são identificados por "pasta/nome"; os antigos, sem pasta, só por "nome".
const codificar = rel => rel.split('/').map(encodeURIComponent).join('/');
const nomeDe = rel => rel.split('/').pop();
const pastaDe = rel => rel.split('/').slice(0, -1).join('/') || 'Sem pasta';
let fila = [], publicados = new Map(), ocupado = false;

function avisar(texto, erro = false) {
  $('msg').textContent = texto;
  $('msg').classList.toggle('erro', erro);
  $('msg').hidden = !texto;
}

function categoriaDe(ext) {
  if (['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg', 'avif'].includes(ext)) return 'img';
  if (ext === 'pdf') return 'pdf';
  if (ext === 'apk') return 'app';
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
    413: 'O arquivo é grande demais para o GitHub.',
    422: 'O GitHub não aceitou este arquivo. Recarregue a página e tente de novo.',
  }[r.status] || `O GitHub respondeu com erro ${r.status}. Tente mais tarde.`);
  erro.status = r.status;
  throw erro;
}

const caminhoDe = rel => `/contents/documentos/${codificar(rel)}`;
const extensao = nome => nome.includes('.') ? nome.split('.').pop().toLowerCase() : '';

function nomeSeguro(nome) {
  return nome.normalize('NFC').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ').replace(/^[\s._#~]+/, '').trim();
}

function problema(arquivo, nome) {
  if (!TIPOS.includes(extensao(nome)) || nome.length < 5) return 'tipo de arquivo não permitido';
  if (nome.length > 120) return 'nome muito longo';
  if (!arquivo.size) return 'arquivo vazio';
  if (arquivo.size > limiteMB(nome) * 1024 * 1024) return `maior que ${limiteMB(nome)} MB`;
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

function linha(nome, detalhe, rotulo, acao, opcoes = {}) {
  const li = document.createElement('li');
  const info = document.createElement('div');
  info.className = 'linha-info';

  const texto = document.createElement('div');
  texto.className = 'linha-texto';

  const spanNome = document.createElement('span');
  spanNome.className = 'linha-nome';
  spanNome.textContent = nome;
  texto.append(spanNome);

  if (detalhe) {
    const s = document.createElement('span');
    s.className = `linha-meta${opcoes.aviso ? ' aviso-cor' : ''}`;
    s.textContent = detalhe;
    texto.append(s);
  }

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
  b.setAttribute('aria-label', `${rotulo} ${nome}${opcoes.pasta ? ` de ${opcoes.pasta}` : ''}`);
  b.addEventListener('click', acao);
  acoes.append(b);

  li.append(info, acoes);
  return li;
}

function desenhar() {
  const pasta = pastaEscolhida();
  $('fila').replaceChildren(...fila.map(f => {
    const tamanho = formatarTamanho(f.arquivo.size);
    const troca = pasta && publicados.has(`${pasta}/${f.nome}`);
    const detalhe = troca ? `${tamanho} · Vai substituir o arquivo publicado` : tamanho;
    return linha(f.nome, detalhe, 'Tirar', () => {
      fila = fila.filter(x => x !== f); desenhar();
    }, { aviso: troca });
  }));

  const nomesPublicados = [...publicados.keys()];
  if ($('publicados-qtd')) $('publicados-qtd').textContent = String(nomesPublicados.length);

  if (nomesPublicados.length) {
    $('lista').replaceChildren(...nomesPublicados.map(n =>
      linha(nomeDe(n), pastaDe(n), 'Apagar', () => apagar(n), {
        perigo: true,
        pasta: pastaDe(n),
        urlAbrir: `../documentos/${codificar(n)}`,
      })
    ));
  } else {
    const li = document.createElement('li');
    li.className = 'vazio-lista';
    li.textContent = 'Nenhum documento publicado ainda.';
    $('lista').replaceChildren(li);
  }

  const falta = !pasta ? 'Escolha a pasta de destino.' : !fila.length ? 'Escolha os arquivos.' : !$('aceite').checked ? 'Marque a confirmação acima.' : '';
  $('falta').textContent = falta || `Vai para a pasta ${pasta} e ficará público.`;
  $('enviar').disabled = ocupado || Boolean(falta);
  for (const o of opcoesPasta) o.disabled = ocupado;
  $('arquivos').disabled = $('sair').disabled = $('aceite').disabled = ocupado;
}

async function carregar() {
  const listar = async pasta => {
    let itens = [];
    try { itens = await api(`/contents/documentos${pasta && `/${codificar(pasta)}`}`); } catch (e) { if (e.status !== 404) throw e; }
    return itens.filter(i => i.type === 'file' && !i.name.startsWith('.')).map(i => [pasta ? `${pasta}/${i.name}` : i.name, i.sha]);
  };
  publicados = new Map((await Promise.all([...PASTAS, ''].map(listar))).flat());
}

function adicionar(arquivos) {
  if (ocupado) return;
  const recusados = [];
  for (const arquivo of arquivos) {
    const nome = nomeSeguro(arquivo.name), p = problema(arquivo, nome);
    if (p) { recusados.push(`${arquivo.name}: ${p}`); continue; }
    fila = fila.filter(f => f.nome !== nome).concat({ nome, arquivo });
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
  $('situacao').replaceChildren(...[...pendentes].map(([nome, p]) => {
    const li = document.createElement('li');
    const info = document.createElement('div');
    info.className = 'linha-info';

    const texto = document.createElement('div');
    texto.className = 'linha-texto';

    const spanNome = document.createElement('span');
    spanNome.className = 'linha-nome';
    spanNome.textContent = nomeDe(nome);

    const s = document.createElement('span');
    s.className = `linha-meta${p.estado === 'pronto' ? ' ok' : p.estado === 'demorou' ? ' aviso-cor' : ''}`;
    if (p.estado === 'publicando') {
      const spin = document.createElement('span');
      spin.className = 'spinner';
      spin.setAttribute('aria-hidden', 'true');
      s.append(spin);
    }
    const statusTxt = p.estado === 'pronto' ? (p.sha ? 'Já está no site' : 'Saiu do site')
      : p.estado === 'demorou' ? 'Está demorando mais que o normal'
      : p.sha ? 'Publicando, espere um pouco...' : 'Removendo, espere um pouco...';
    s.append(document.createTextNode(`${pastaDe(nome)} · ${statusTxt}`));

    texto.append(spanNome, s);
    info.append(criarBadge(nomeDe(nome)), texto);
    li.append(info);

    if (p.estado === 'demorou' || (p.estado === 'pronto' && p.sha)) {
      const acoes = document.createElement('div');
      acoes.className = 'linha-acoes';
      const a = document.createElement('a');
      a.className = 'botao leve pequeno'; a.target = '_blank'; a.rel = 'noopener noreferrer';
      a.textContent = p.sha && p.estado === 'pronto' ? 'Abrir' : 'Ver andamento';
      a.href = p.estado === 'pronto' ? `../documentos/${codificar(nome)}?v=${p.sha.slice(0, 8)}` : `https://github.com/${REPO}/actions`;
      acoes.append(a);
      li.append(acoes);
    }
    return li;
  }));
}

async function shaPublicado(nome, p) {
  const url = `../documentos/${codificar(nome)}?t=${Date.now()}`;
  // Só baixa o arquivo de novo quando o servidor indica que ele mudou.
  const etag = (await fetch(url, { method: 'HEAD', cache: 'no-store' })).headers.get('etag');
  if (etag && etag === p.etag) return '';
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) return '';
  p.etag = etag;
  const dados = new Uint8Array(await r.arrayBuffer()), topo = new TextEncoder().encode(`blob ${dados.length}\0`);
  const tudo = new Uint8Array(topo.length + dados.length);
  tudo.set(topo); tudo.set(dados, topo.length);
  return [...new Uint8Array(await crypto.subtle.digest('SHA-1', tudo))].map(b => b.toString(16).padStart(2, '0')).join('');
}

async function acompanhar(nome, sha, trocado = false) {
  pendentes.delete(nome);
  pendentes.set(nome, { sha, trocado, estado: 'publicando', limite: Date.now() + 5 * 60000 });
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
        const nomes = new Set([...pagina.querySelectorAll('a.folha')].map(a => decodeURIComponent(a.getAttribute('href').split('/documentos/')[1]).normalize('NFC')));
        for (const [n, p] of abertos()) {
          const visivel = nomes.has(n.normalize('NFC'));
          if (p.sha ? visivel && (!p.trocado || await shaPublicado(n, p) === p.sha) : !visivel) p.estado = 'pronto';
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
  const pasta = pastaEscolhida();
  if (ocupado || !pasta || !fila.length || !$('aceite').checked) return;
  ocupado = true; desenhar();
  let n = 0;
  try {
    while (fila.length) {
      const { nome, arquivo } = fila[0], rel = `${pasta}/${nome}`;
      avisar(`Enviando ${nome}...`);
      const corpo = { message: `Publica ${rel}`, content: await base64(arquivo) };
      if (publicados.has(rel)) corpo.sha = publicados.get(rel);
      const r = await api(caminhoDe(rel), { method: 'PUT', body: JSON.stringify(corpo) });
      acompanhar(rel, r.content.sha, publicados.has(rel) || pendentes.has(rel));
      publicados.set(rel, r.content.sha);
      fila.shift(); n++; desenhar();
    }
    $('aceite').checked = false;
    avisar(`${n === 1 ? '1 documento enviado' : `${n} documentos enviados`} para ${pasta}. Acompanhe abaixo quando aparecer no site.`);
  } catch (e) { avisar(`${n ? `${n} enviado(s). ` : ''}${fila[0].nome} não foi enviado. ${e.message}`, true); }
  ocupado = false; desenhar();
}

async function apagar(nome) {
  if (ocupado || !confirm(`Apagar "${nomeDe(nome)}" (${pastaDe(nome)}) do site?\n\nUma cópia continua no histórico público do repositório.`)) return;
  ocupado = true; desenhar();
  try {
    await api(caminhoDe(nome), { method: 'DELETE', body: JSON.stringify({ message: `Remove ${nome}`, sha: publicados.get(nome) }) });
    publicados.delete(nome);
    acompanhar(nome, '');
    avisar(`${nomeDe(nome)} foi apagado. Acompanhe abaixo quando sair do site.`);
  } catch (e) { avisar(`${nomeDe(nome)} não foi apagado. ${e.message}`, true); }
  ocupado = false; desenhar();
}

function sair() {
  chave = ''; fila = []; publicados = new Map();
  $('chave').value = ''; $('chave').type = 'password'; $('aceite').checked = false;
  for (const o of opcoesPasta) o.checked = false;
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
for (const o of opcoesPasta) o.addEventListener('change', desenhar);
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
