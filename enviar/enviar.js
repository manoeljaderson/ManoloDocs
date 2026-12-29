'use strict';
// A chave fica só nesta variável: nunca é gravada no navegador nem no site.
let chave = '';
const REPO = document.body.dataset.repo;
const TIPOS = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp', 'txt', 'csv', 'jpg', 'jpeg', 'png', 'webp', 'zip'];
const LIMITE = 25 * 1024 * 1024;
const $ = id => document.getElementById(id);
let fila = [], publicados = new Map(), ocupado = false;

function avisar(texto, erro = false) {
  $('msg').textContent = texto;
  $('msg').classList.toggle('erro', erro);
  $('msg').hidden = !texto;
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

const caminhoDe = nome => `/contents/documentos/${encodeURIComponent(nome)}`;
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

function linha(nome, detalhe, rotulo, acao) {
  const li = document.createElement('li'), texto = document.createElement('span'), b = document.createElement('button');
  texto.textContent = nome;
  if (detalhe) { const s = document.createElement('small'); s.textContent = detalhe; texto.append(s); }
  b.type = 'button'; b.className = 'botao leve'; b.textContent = rotulo; b.disabled = ocupado;
  b.setAttribute('aria-label', `${rotulo} ${nome}`);
  b.addEventListener('click', acao);
  li.append(texto, b);
  return li;
}

function desenhar() {
  $('fila').replaceChildren(...fila.map(f => linha(f.nome, publicados.has(f.nome) ? 'Vai substituir o arquivo publicado' : '', 'Tirar', () => {
    fila = fila.filter(x => x !== f); desenhar();
  })));
  $('lista').replaceChildren(...[...publicados.keys()].map(n => linha(n, '', 'Apagar', () => apagar(n))));
  if (!publicados.size) { const li = document.createElement('li'); li.textContent = 'Nenhum documento publicado.'; $('lista').append(li); }
  $('enviar').disabled = ocupado || !fila.length || !$('aceite').checked;
  $('arquivos').disabled = $('sair').disabled = $('aceite').disabled = ocupado;
}

async function carregar() {
  let itens = [];
  try { itens = await api('/contents/documentos'); } catch (e) { if (e.status !== 404) throw e; }
  publicados = new Map(itens.filter(i => i.type === 'file').map(i => [i.name, i.sha]));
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
    const li = document.createElement('li'), texto = document.createElement('span'), s = document.createElement('small');
    texto.textContent = nome;
    s.textContent = p.estado === 'pronto' ? (p.sha ? 'Já está no site' : 'Saiu do site')
      : p.estado === 'demorou' ? 'Está demorando mais que o normal' : p.sha ? 'Publicando, espere um pouco...' : 'Removendo, espere um pouco...';
    s.classList.toggle('ok', p.estado === 'pronto');
    texto.append(s); li.append(texto);
    if (p.estado === 'demorou' || (p.estado === 'pronto' && p.sha)) {
      const a = document.createElement('a');
      a.className = 'botao leve'; a.target = '_blank'; a.rel = 'noopener noreferrer';
      a.textContent = p.sha && p.estado === 'pronto' ? 'Abrir' : 'Ver andamento';
      a.href = p.estado === 'pronto' ? `../documentos/${encodeURIComponent(nome)}?v=${p.sha.slice(0, 8)}` : `https://github.com/${REPO}/actions`;
      li.append(a);
    }
    return li;
  }));
}

async function shaPublicado(nome) {
  const r = await fetch(`../documentos/${encodeURIComponent(nome)}?t=${Date.now()}`, { cache: 'no-store' });
  if (!r.ok) return '';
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
        const nomes = new Set([...pagina.querySelectorAll('a.folha')].map(a => decodeURIComponent(a.getAttribute('href').split('/').pop()).normalize('NFC')));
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
      const { nome, arquivo } = fila[0];
      avisar(`Enviando ${nome}...`);
      const corpo = { message: `Publica ${nome}`, content: await base64(arquivo) };
      if (publicados.has(nome)) corpo.sha = publicados.get(nome);
      const r = await api(caminhoDe(nome), { method: 'PUT', body: JSON.stringify(corpo) });
      acompanhar(nome, r.content.sha, publicados.has(nome) || pendentes.has(nome));
      publicados.set(nome, r.content.sha);
      fila.shift(); n++; desenhar();
    }
    $('aceite').checked = false;
    avisar(`${n === 1 ? '1 documento enviado' : `${n} documentos enviados`}. Acompanhe abaixo quando aparecer no site.`);
  } catch (e) { avisar(`${n ? `${n} enviado(s). ` : ''}${fila[0].nome} não foi enviado. ${e.message}`, true); }
  ocupado = false; desenhar();
}

async function apagar(nome) {
  if (ocupado || !confirm(`Apagar "${nome}" do site?\n\nUma cópia continua no histórico público do repositório.`)) return;
  ocupado = true; desenhar();
  try {
    await api(caminhoDe(nome), { method: 'DELETE', body: JSON.stringify({ message: `Remove ${nome}`, sha: publicados.get(nome) }) });
    publicados.delete(nome);
    acompanhar(nome, '');
    avisar(`${nome} foi apagado. Acompanhe abaixo quando sair do site.`);
  } catch (e) { avisar(`${nome} não foi apagado. ${e.message}`, true); }
  ocupado = false; desenhar();
}

function sair() {
  chave = ''; fila = []; publicados = new Map();
  $('chave').value = ''; $('aceite').checked = false;
  desenhar();
  $('painel').hidden = true; $('entrar').hidden = false;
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
    $('chave').value = ''; $('entrar').hidden = true; $('painel').hidden = false; avisar('');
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
if (window.top === window.self) $('entrar').hidden = false;
else avisar('Abra esta página diretamente, fora de outro site.', true);
