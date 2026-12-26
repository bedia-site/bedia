/* Bédia · lógica do site (Supabase) */
'use strict';

const SUPABASE_URL = 'https://xnrmfpuhktabeqlcraaw.supabase.co';
const SUPABASE_KEY = 'sb_publishable_u2dbIcCN2FqBLlvoutZslw_wEVlYGn8'; // chave pública
const SUPPORT_EMAIL = 'bediaquadrinhos@gmail.com';
const BUCKET = 'art';
const MIN_VOTES = 3, MIN_AVG = 4;            // igual ao supabase.sql
const PAGE = 20, MAX_IMAGES = 80, MAX_PDF_MB = 50;
const PDFJS = './pdfjs/';   // PDF.js guardado no próprio site (pasta pdfjs)
const CATEGORIES = ['Mangá / Quadrinhos', 'Personagens Originais', 'Ilustração 2D', 'Esboços'];
const GENRES = ['Ação', 'Aventura', 'Comédia', 'Drama', 'Fantasia', 'Romance', 'Terror', 'Ficção científica', 'Slice of life', 'Esportes', 'Mistério', 'Sobrenatural', 'Shounen', 'Seinen', 'Isekai', 'Outro'];
const KINDS = { manga: 'Mangá', fanart: 'Fã arte', art: 'Arte própria' };
const AUTHOR = 'author:profiles!posts_author_id_fkey(id,handle,color,avatar_url)';

const sb = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;

/* ---------- utilitários ---------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const app = $('#app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const must = (r) => { if (r.error) throw r.error; return r.data; };
const likeSafe = (s) => s.replace(/[\\%_]/g, '\\$&');
/* só aceita ficheiros que estão no teu Storage (segurança) */
const safeUrl = (u) => (typeof u === 'string' && u.startsWith(SUPABASE_URL + '/storage/')) ? u : '';
const isArt = (p) => !!p.kind && p.kind !== 'manga';

const ICON = {
  bell: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>',
  moon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z"/></svg>',
  sun: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'
};

function ago(date) {
  const s = (Date.now() - new Date(date)) / 1000;
  if (s < 60) return 'agora';
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
  if (s < 2592000) return `há ${Math.floor(s / 86400)} d`;
  return new Date(date).toLocaleDateString('pt-PT');
}

let toastTimer;
function toast(text) {
  const t = $('#toast');
  t.textContent = text;
  if (t.showPopover) { if (t.matches(':popover-open')) t.hidePopover(); t.showPopover(); }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.hidePopover && t.matches(':popover-open') && t.hidePopover(), 3200);
}
function fail(e) { console.error(e); toast('Algo correu mal' + (e?.message ? ': ' + String(e.message).slice(0, 110) : '. Verifica a ligação e tenta de novo.')); }

function avatar(u, size = '') {
  const url = safeUrl(u?.avatar_url);
  if (url) return `<img class="avatar ${size}" src="${esc(url)}" alt="">`;
  const color = /^#[0-9a-f]{6}$/i.test(u?.color) ? u.color : '#e63b2e';
  return `<span class="avatar ${size}" style="background:${color}">${esc((u?.handle || '?')[0].toUpperCase())}</span>`;
}

function stars(p) {
  const avg = Number(p.rating_avg) || 0;
  const text = p.rating_count ? avg.toFixed(1) : 'Sem avaliação';
  return `<span class="stars-view" aria-label="Avaliação: ${text}"><i style="--p:${avg * 20}%" aria-hidden="true">★★★★★</i>${text}</span>`;
}

const thumbOf = (p) => esc(safeUrl(p.thumb) || safeUrl(p.images?.[0]));

function card(p, rank) {
  const label = KINDS[p.kind] || 'Mangá';
  return `<article class="card">
    <a href="#/obra/${esc(p.id)}">
      <span class="cover ${p.nsfw ? 'blur' : ''}">
        <img src="${thumbOf(p)}" alt="" loading="lazy">
        ${rank ? `<span class="rank">${rank}º</span>` : ''}
        ${p.featured && !rank ? '<span class="seal">★ Destaque</span>' : ''}
        <span class="tag ${owned.has(p.id) ? 'bought' : ''}">${p.nsfw ? 'Sensível · ' : ''}${owned.has(p.id) ? '✓ Comprado' : p.for_sale ? `À venda${p.price ? ' · ' + esc(p.price) : ''}` : label}</span>
      </span>
      <h3>${esc(p.title)}</h3>
    </a>
    ${stars(p)}
    <a class="by" href="#/u/${encodeURIComponent(p.author?.handle || '')}">${avatar(p.author, 'small')}<span>${esc(p.author?.handle)}</span></a>
  </article>`;
}

const empty = (title, text, button = '<button class="btn primary" data-action="publish">Publicar uma obra</button>', img = 'mascote4.png') =>
  `<div class="empty"><img src="${img}" alt="" onerror="this.remove()"><h3>${esc(title)}</h3><p>${esc(text)}</p>${button}</div>`;

/* ---------- sessão ---------- */
let me = null;            // perfil com sessão iniciada
let saved = new Set();    // obras guardadas
let owned = new Set();    // obras que esta conta comprou (leitura liberada)
let isAdmin = false;      // só para mostrar os botões: quem manda é a base de dados (admin.sql)
let isSuspended = false;
let pendingSales = 0;     // pedidos de compra por responder

async function loadSession() {
  const { data: { session } } = await sb.auth.getSession();
  me = null; saved = new Set(); owned = new Set(); isAdmin = false; isSuspended = false; pendingSales = 0;
  if (session) {
    const id = session.user.id;
    me = must(await sb.from('profiles').select('*').eq('id', id).maybeSingle());
    if (me) {
      saved = new Set(must(await sb.from('bookmarks').select('post_id').eq('user_id', id)).map(b => b.post_id));
      owned = new Set(((await sb.from('access').select('post_id').eq('user_id', id)).data || []).map(a => a.post_id));
      /* se o admin.sql ainda não foi executado, estas perguntas falham e ficam em "não" */
      const has = async (table) => !!(await sb.from(table).select('user_id').eq('user_id', id).maybeSingle()).data;
      [isAdmin, isSuspended] = await Promise.all([has('admins'), has('suspended')]);
      pendingSales = ((await sb.rpc('my_sales')).data || []).filter(r => r.status === 'pending').length;
      if (isSuspended) toast('A tua conta está suspensa. Contacta o suporte.');
    }
  }
  await paintAccount();
}

async function paintAccount() {
  paintMenu();
  const box = $('#account');
  if (!me) { box.innerHTML = '<button class="btn" data-action="login">Entrar</button>'; return; }
  const { count } = await sb.from('notifications').select('id', { count: 'exact', head: true }).eq('to_id', me.id).eq('read', false);
  unread = count || 0;
  const total = unread + pendingSales + newAnswers();
  box.innerHTML = `
    <a class="icon" href="#/avisos" aria-label="Notificações${total ? ` (${total} novas)` : ''}">${ICON.bell}${total ? `<span class="badge">${total > 99 ? '99+' : total}</span>` : ''}</a>
    <a href="#/u/${encodeURIComponent(me.handle)}" aria-label="O meu perfil">${avatar(me)}</a>`;
}

function needLogin() {
  if (me) return false;
  openAuth('login', 'Entra na tua conta para continuar.');
  return true;
}

/* ---------- navegação ---------- */
let ticket = 0;   // ignora respostas de páginas já abandonadas

async function route() {
  if (!sb) { app.innerHTML = empty('Sem ligação', 'Não foi possível carregar o servidor. Verifica a internet e recarrega.', ''); return; }
  const hash = location.hash.startsWith('#/') ? location.hash.slice(2) : '';
  const [path, query = ''] = hash.split('?');
  const [name = '', arg = ''] = path.split('/');
  const params = new URLSearchParams(query);
  const views = { ler: read, venda: forSale, '': home, destaques: ranking, explorar: explore, seguindo: following, salvos: savedPage, obra: work, u: profile, avisos: notifications, admin: adminPage, vendas: salesPage, comprados: boughtPage };
  const tab = name === '' ? 'home' : name;
  document.body.classList.remove('no-scroll');
  if (observer) { observer.disconnect(); observer = null; }
  if (readerCleanup) { readerCleanup(); readerCleanup = null; }
  $$('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === tab));
  if (name !== 'explorar') $('#searchInput').value = '';
  const my = ++ticket;
  document.title = 'Bédia · Mangá e arte otaku';
  app.innerHTML = SKELETON;
  window.scrollTo(0, 0);
  onScroll();
  try {
    await (views[name] || home)(my, decodeURIComponent(arg), params, path.split('/')[2]);
  } catch (e) {
    if (my !== ticket) return;
    console.error(e);
    app.innerHTML = empty('Não foi possível carregar', 'Verifica a ligação. Se é a primeira vez, executa o ficheiro supabase.sql no Supabase.',
      '<button class="btn" data-action="reload">Tentar de novo</button>');
  }
}

const SKELETON = `<div class="skeleton" role="status" aria-label="A carregar"><div class="sk sk-title"></div>
  <div class="grid">${'<div><div class="sk sk-cover"></div><div class="sk sk-line"></div></div>'.repeat(5)}</div></div>`;

/* ---------- continuar a ler (guardado só neste aparelho) ---------- */
const HISTORY = 'bedia:history';
function readHistory() {
  try { const list = JSON.parse(localStorage.getItem(HISTORY)); return Array.isArray(list) ? list.filter(h => h && h.id) : []; }
  catch (e) { return []; }
}
function remember(p, n) {
  const item = { id: p.id, n, title: p.title, thumb: safeUrl(p.thumb) || safeUrl(p.images?.[0]), nsfw: !!p.nsfw };
  try { localStorage.setItem(HISTORY, JSON.stringify([item, ...readHistory().filter(h => h.id !== p.id)].slice(0, 8))); }
  catch (e) { /* sem armazenamento */ }
}
function historyHtml() {
  const list = readHistory();
  if (!list.length) return '';
  return `<section><div class="head"><h2>Continuar a ler</h2><button class="link" data-action="clear-history">Limpar</button></div>
    <div class="resume">${list.map(h => `<a href="#/ler/${esc(h.id)}/${Number(h.n) || 1}">
      <span class="cover ${h.nsfw ? 'blur' : ''}"><img src="${esc(safeUrl(h.thumb))}" alt="" loading="lazy"></span>
      <span><b>${esc(h.title)}</b><small>Capítulo ${Number(h.n) || 1}</small></span></a>`).join('')}</div></section>`;
}

/* "Como funciona": um quadro de cada vez, que muda sozinho (ou ao deslizar com o dedo) */
const STEPS = [
  ['Publica', 'Envia o teu mangá, fã arte ou personagens.'],
  ['Recebe estrelas', 'Os leitores avaliam, comentam e seguem-te.'],
  ['Sobe aos Destaques', 'As obras bem avaliadas aparecem primeiro.']
];
const HOW = `<section class="how" aria-label="Como funciona">
  <div class="how-track">${STEPS.map(([title, text], i) => `<div class="how-slide"><div class="how-card"><b>${i + 1}</b><h3>${title}</h3><p>${text}</p></div></div>`).join('')}</div>
  <div class="how-dots">${STEPS.map(([title], i) => `<button data-action="how-go" data-i="${i}" aria-label="${title}" ${i ? '' : 'aria-current="true"'}></button>`).join('')}</div>
</section>`;

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let howTouched = 0;   // depois de a pessoa mexer, espera um pouco antes de avançar
const howIndex = (track) => Math.round(track.scrollLeft / track.clientWidth);
function howGo(i) {
  const track = $('.how-track');
  if (track) track.scrollTo({ left: i * track.clientWidth, behavior: calm() ? 'auto' : 'smooth' });
}
document.addEventListener('scroll', (e) => {
  if (!e.target.classList?.contains('how-track')) return;
  const now = howIndex(e.target);
  $$('.how-dots button').forEach((d, i) => d.toggleAttribute('aria-current', i === now));
}, { capture: true, passive: true });
document.addEventListener('pointerdown', (e) => { if (e.target.closest?.('.how')) howTouched = Date.now(); }, { passive: true });
setInterval(() => {
  const track = $('.how-track');
  if (!track || !track.clientWidth || document.hidden || Date.now() - howTouched < 6000) return;
  const box = track.parentElement;
  if ((window.matchMedia('(hover: hover)').matches && box.matches(':hover')) || box.querySelector(':focus-visible')) return;
  howGo((howIndex(track) + 1) % STEPS.length);
}, 4000);

const posts = () => sb.from('posts').select('*,' + AUTHOR);

/* lista com "carregar mais" (make = consulta nova a cada página) */
async function list(my, box, make, emptyHtml) {
  let from = 0;
  const grid = document.createElement('div'); grid.className = 'grid';
  const more = document.createElement('div'); more.className = 'more';
  const button = document.createElement('button'); button.className = 'btn'; button.textContent = 'Carregar mais';
  more.append(button);
  const next = async () => {
    button.disabled = true;
    const rows = must(await make().order('id').range(from, from + PAGE - 1));
    if (my !== ticket || !box.isConnected) return;
    if (!from) { box.innerHTML = ''; if (!rows.length) { box.innerHTML = emptyHtml; return; } box.append(grid, more); }
    from += rows.length;
    grid.insertAdjacentHTML('beforeend', rows.map(p => card(p)).join(''));
    more.hidden = rows.length < PAGE;
    button.disabled = false;
  };
  button.onclick = () => next().catch(fail);
  await next();
}

/* ---------- páginas ---------- */
/* obras com 20 ou mais leitores (o mínimo está em vendas_leituras.sql) */
async function mostRead() {
  const { data } = await sb.rpc('most_read');   // sem o SQL novo, a secção simplesmente não aparece
  if (!data?.length) return [];
  const rows = must(await posts().in('id', data.map(r => r.post_id)));
  return data.map(r => rows.find(p => p.id === r.post_id)).filter(Boolean);
}

async function home(my) {
  const [top, recent] = (await Promise.all([
    posts().eq('featured', true).eq('nsfw', false).order('rating_score', { ascending: false }).order('featured_at', { ascending: false }).limit(11),
    posts().order('created_at', { ascending: false }).limit(10)
  ])).map(must);
  const popular = await mostRead();
  if (my !== ticket) return;
  const [first, ...rest] = top;
  const hero = first ? `
    <section class="hero">
      <div>
        <span class="seal">★ Obra em destaque</span>${owned.has(first.id) ? ' <span class="seal">✓ Comprado</span>' : ''}
        <h1>${esc(first.title)}</h1>
        ${stars(first)}
        <p>${esc((first.description || 'Uma das obras mais bem avaliadas pela comunidade.').slice(0, 180))}</p>
        <a class="btn primary" href="#/obra/${esc(first.id)}">${isArt(first) ? 'Ver agora' : 'Ler agora'}</a>
      </div>
      <a class="cover" href="#/obra/${esc(first.id)}"><img src="${thumbOf(first)}" alt="${esc(first.title)}"></a>
    </section>` : `
    <section class="hero">
      <div>
        <span class="seal">Bem-vindo à Bédia</span>
        <h1>O teu mangá merece leitores.</h1>
        <p>Publica as tuas páginas, recebe estrelas e comentários. As obras mais bem avaliadas sobem para os Destaques.</p>
        <button class="btn primary" data-action="publish">Publicar a primeira obra</button>
      </div>
      <img src="mascote3.png" alt="" onerror="this.remove()">
    </section>`;
  const popularHtml = popular.length ? `<section><div class="head"><h2>🔥 Mangás mais lidos</h2></div>
    <div class="rail">${popular.map((p, i) => card(p, i + 1)).join('')}</div></section>` : '';
  app.innerHTML = `${popularHtml}
    ${pendingSales ? `<p class="notice">Tens ${pendingSales} ${pendingSales === 1 ? 'pedido' : 'pedidos'} de compra à espera. <a class="link" href="#/vendas">Ver pedidos</a></p>` : ''}
    ${hero}
    ${me ? '' : HOW}
    ${historyHtml()}
    ${rest.length ? `<section><div class="head"><h2>Mais bem avaliadas</h2><a class="link" href="#/destaques">Ver ranking</a></div>
      <div class="rail">${rest.map(p => card(p)).join('')}</div></section>` : ''}
    <section><div class="head"><h2>Obras publicadas</h2><a class="link" href="#/explorar">Ver tudo</a></div>
      ${recent.length ? `<div class="grid">${recent.map(p => card(p)).join('')}</div>` : empty('Ainda não há obras', 'Sê o primeiro a publicar.')}
    </section>`;
}

async function ranking(my) {
  const rows = must(await posts().eq('featured', true).order('rating_score', { ascending: false }).order('rating_count', { ascending: false }).limit(50));
  if (my !== ticket) return;
  app.innerHTML = `<div class="head"><div><h2>★ Destaques</h2>
      <p class="muted">Entram aqui as obras com boa avaliação: média de ${MIN_AVG} estrelas ou mais.</p></div></div>
    ${rows.length ? `<div class="grid">${rows.map((p, i) => card(p, i + 1)).join('')}</div>`
      : empty('Ainda não há destaques', 'Avalia as obras de que gostas para as trazeres para aqui.', '<a class="btn primary" href="#/explorar">Explorar obras</a>')}`;
}

async function explore(my, _, params) {
  const q = params.get('q') || '';
  const kind = params.get('kind') || '';
  const sort = params.get('sort') || 'recent';
  const genre = params.get('genre') || '';
  $('#searchInput').value = q;
  const link = (patch) => {
    const p = new URLSearchParams({ q, kind, genre, sort, ...patch });
    return '#/explorar?' + p;
  };
  app.innerHTML = `
    <div class="head explore-head"><h2>${q ? `Resultados para “${esc(q)}”` : 'Explorar'}</h2>
      <label class="muted">Género <select id="genreSel"><option value="">Todos</option>${GENRES.map(g => `<option>${esc(g)}</option>`).join('')}</select></label>
      <label class="muted">Ordenar <select id="sort">
        <option value="recent">Mais recentes</option><option value="rating">Melhor avaliadas</option><option value="talk">Mais comentadas</option>
      </select></label></div>
    <div class="chips">${[['', 'Tudo'], ...Object.entries(KINDS)].map(([k, n]) => `<a class="btn ${k === kind ? 'on' : ''}" href="${esc(link({ kind: k }))}">${esc(n)}</a>`).join('')}</div>
    <div id="results"></div>`;
  $('#sort').value = sort;
  $('#genreSel').value = genre;
  $('#genreSel').onchange = (e) => { location.hash = link({ genre: e.target.value }); };
  $('#sort').onchange = (e) => { location.hash = link({ sort: e.target.value }); };
  const order = { recent: 'created_at', rating: 'rating_score', talk: 'comment_count' }[sort] || 'created_at';
  await list(my, $('#results'), () => {
    let query = posts();
    if (kind) query = query.eq('kind', kind);
    if (genre) query = query.contains('genres', [genre]);
    if (q) query = query.ilike('search', `%${likeSafe(q.replace(/^[#@]/, '').toLowerCase())}%`);
    return query.order(order, { ascending: false });
  }, empty('Nada encontrado', 'Experimenta outra palavra ou outro género.'));
}

async function following(my) {
  if (!me) { app.innerHTML = empty('Artistas que segues', 'Entra para veres as obras deles.', '<button class="btn primary" data-action="login">Entrar</button>'); return; }
  const ids = must(await sb.from('follows').select('followed_id').eq('follower_id', me.id)).map(f => f.followed_id);
  if (my !== ticket) return;
  app.innerHTML = '<div class="head"><h2>A seguir</h2></div><div id="results"></div>';
  const none = empty('Ainda nada por aqui', 'Segue artistas para veres as obras novas deles.', '<a class="btn primary" href="#/explorar">Encontrar artistas</a>');
  if (!ids.length) { $('#results').innerHTML = none; return; }
  await list(my, $('#results'), () => posts().in('author_id', ids).order('created_at', { ascending: false }), none);
}

async function savedPage(my) {
  if (!me) { app.innerHTML = empty('Obras guardadas', 'Entra para veres a tua lista.', '<button class="btn primary" data-action="login">Entrar</button>'); return; }
  app.innerHTML = '<div class="head"><h2>Guardados</h2></div><div id="results"></div>';
  const none = empty('Nada guardado', 'Carrega em “Guardar” numa obra para a veres depois.', '<a class="btn primary" href="#/explorar">Explorar</a>');
  if (!saved.size) { $('#results').innerHTML = none; return; }
  const ids = [...saved].slice(-200);
  await list(my, $('#results'), () => posts().in('id', ids).order('created_at', { ascending: false }), none);
}

/* ---------- página da obra ---------- */
let current = null, myStars = 0, replyTo = null, comments = [];

/* obras antigas não têm capítulos: as imagens contam como capítulo 1 */
async function chaptersOf(p) {
  const rows = must(await sb.from('chapters').select('*').eq('post_id', p.id).order('position').order('created_at'));
  if (rows.length) return rows;
  return p.images?.length ? [{ id: p.id, title: 'Capítulo 1', kind: 'images', images: p.images, legacy: true }] : [];
}

async function work(my, id) {
  const p = must(await posts().eq('id', id).maybeSingle());
  if (my !== ticket) return;
  if (!p) { app.innerHTML = empty('Obra não encontrada', 'Pode ter sido apagada.', '<a class="btn" href="#/">Voltar ao início</a>'); return; }
  const own0 = me?.id === p.author_id;
  const hasAccess = isAdmin || (me && p.for_sale && !own0) ? isAdmin || !!must(await sb.from('access').select('post_id').eq('post_id', id).eq('user_id', me.id).maybeSingle()) : false;
  const locked = p.for_sale && !own0 && !hasAccess;
  const chapters = locked ? [] : await chaptersOf(p);
  const asked = locked && me ? await requestStatus(id) : '';
  const readers = isArt(p) ? 0 : Number((await sb.rpc('read_count', { p: id })).data) || 0;
  const [mine, follow] = me ? (await Promise.all([
    sb.from('ratings').select('stars').eq('post_id', id).eq('user_id', me.id).maybeSingle(),
    sb.from('follows').select('followed_id').eq('follower_id', me.id).eq('followed_id', p.author_id).maybeSingle()
  ])).map(must) : [null, null];
  if (my !== ticket) return;
  p.liked = me ? !!must(await sb.from('likes').select('post_id').eq('post_id', id).eq('user_id', me.id).maybeSingle()) : false;
  if (my !== ticket) return;
  current = p; current.chapters = chapters; myStars = mine?.stars || 0; replyTo = null;
  document.title = `${p.title} · Bédia`;
  const own = me?.id === p.author_id;
  const art = isArt(p);
  const gallery = chapters.flatMap(c => c.images || []).map(safeUrl).filter(Boolean);
  const lockedHtml = `<span class="cover main-cover ${p.nsfw ? 'blur' : ''}"><img src="${thumbOf(p)}" alt="Capa de ${esc(p.title)}"></span>
    <div class="panel"><h3>Mangá à venda</h3><p class="muted">Os capítulos ficam disponíveis depois de comprares e de o vendedor liberar a tua leitura.</p>
      ${asked === 'pending' ? '<p class="notice">O teu pedido foi enviado. Aguarda a resposta do vendedor.</p>' : ''}
      ${asked === 'refused' ? '<p class="notice">O vendedor recusou o teu pedido. Se já pagaste, fala com ele e pede outra vez.</p>' : ''}</div>`;
  const left = locked ? lockedHtml : art
    ? `<div class="panel gallery ${p.nsfw ? '' : ''}">${gallery.map((s, i) => `<img src="${esc(s)}" alt="${esc(p.title)} ${i + 1}" ${i ? 'loading="lazy"' : ''}>`).join('') || '<p class="muted">Sem imagens.</p>'}</div>
       ${own ? '<button class="btn" data-action="edit" data-step="2">Editar imagens</button>' : ''}`
    : `<span class="cover main-cover ${p.nsfw ? 'blur' : ''}"><img src="${thumbOf(p)}" alt="Capa de ${esc(p.title)}"></span>
      <div class="panel">
        <h3>Capítulos (${chapters.length})</h3><br>
        <ol class="chapters">${chapters.map((c, i) => `<li><a href="#/ler/${esc(p.id)}/${i + 1}"><span>${i + 1}. ${esc(c.title)}</span><span>Ler ›</span></a></li>`).join('')
          || '<li class="muted">Ainda não há capítulos.</li>'}</ol>
        ${own ? '<br><button class="btn" data-action="edit" data-step="2">Organizar capítulos</button>' : ''}
      </div>`;
  app.innerHTML = `<div class="work">
    <div>${left}</div>
    <aside>
      <div class="panel">
        <div class="row between">
          <a class="row" href="#/u/${encodeURIComponent(p.author?.handle || '')}">${avatar(p.author)}<b>${esc(p.author?.handle)}</b></a>
          ${own || !p.author ? '' : `<button class="btn ${follow ? 'on' : ''}" data-action="follow" data-id="${esc(p.author_id)}">${follow ? 'A seguir' : 'Seguir'}</button>`}
        </div>
        <h1>${esc(p.title)}</h1>
        <p class="muted">${esc(KINDS[p.kind] || 'Mangá')} · ${esc(p.category)} · ${ago(p.created_at)}${p.edited_at ? ' · editada' : ''}${readers ? ` · ${readers} ${readers === 1 ? 'leitor' : 'leitores'}` : ''}</p>
        ${p.description ? `<p class="desc">${esc(p.description)}</p>` : ''}
        <p class="row tags">${(p.genres || []).map(g => `<a class="btn" href="#/explorar?genre=${encodeURIComponent(g)}">${esc(g)}</a>`).join('')}${(p.tags || []).map(t => `<a href="#/explorar?q=${encodeURIComponent(t)}">#${esc(t)}</a>`).join('')}</p>
        <div class="row" style="margin-top:14px">
          <button class="btn ${p.liked ? 'on' : ''}" data-action="like" aria-label="Gostar">♥ <span id="likeN">${p.like_count || 0}</span></button>
          <button class="btn ${saved.has(p.id) ? 'on' : ''}" data-action="save">${saved.has(p.id) ? 'Guardada' : 'Guardar'}</button>
          <button class="btn" data-action="share">Partilhar</button>
          ${own ? '<button class="btn" data-action="edit" data-step="3">Editar</button><button class="btn danger" data-action="delete">Apagar</button>'
                : '<button class="link" data-action="report">Denunciar</button>' + (isAdmin ? '<button class="btn danger" data-action="delete">Apagar (admin)</button>' : '')}
        </div>
      </div>
      ${p.for_sale && !own && owned.has(p.id) ? '<div class="panel"><p><b>✓ Já compraste esta obra.</b></p><br><a class="btn block" href="#/comprados">Ver os meus comprados</a></div>'
        : p.for_sale ? `<div class="panel"><p class="muted">Esta obra está à venda</p><p class="price">${esc(p.price || 'Preço a combinar')}</p>
        <button class="btn primary block" data-action="buy">${own ? 'Ver os meus dados de venda' : 'Comprar este mangá'}</button></div>` : ''}
      ${own && p.for_sale ? `<div class="panel"><h3>Pedidos de compra</h3><p class="muted">Vê quem pediu esta obra e libera só quem já pagou.</p><br>
        <a class="btn primary block" href="#/vendas">Abrir Minhas vendas</a></div>` : ''}
      <div class="panel" id="ratingBox"></div>
      <div class="panel">
        <h3 id="commentTitle">Comentários</h3>
        <form id="commentForm">
          <p class="muted" id="replying" hidden></p>
          <textarea id="commentInput" rows="2" maxlength="500" aria-label="Comentário" placeholder="${me ? 'O que achaste?' : 'Entra para comentar'}"></textarea>
          <button class="btn primary">Comentar</button>
        </form>
        <div id="comments"><p class="muted">A carregar…</p></div>
      </div>
    </aside></div>`;
  paintRating();
  $('#commentForm').onsubmit = sendComment;
  await loadComments();
}

/* ---------- minhas vendas ---------- */
async function requestStatus(postId) {
  const { data } = await sb.from('purchase_requests').select('status').eq('post_id', postId).eq('buyer_id', me.id).maybeSingle();
  return data?.status || '';
}

async function boughtPage(my) {
  if (!me) { app.innerHTML = empty('Comprados', 'Entra para veres o que compraste.', '<button class="btn primary" data-action="login">Entrar</button>'); return; }
  const rows = owned.size ? must(await posts().in('id', [...owned]).order('created_at', { ascending: false })) : [];
  if (my !== ticket) return;
  document.title = 'Comprados · Bédia';
  app.innerHTML = `<div class="head"><div><h2>Comprados</h2><p class="muted">As obras que compraste e já podes ler.</p></div></div>
    ${rows.length ? `<div class="grid">${rows.map(p => card(p)).join('')}</div>`
      : empty('Ainda não compraste nada', 'Quando o vendedor liberar uma compra, ela aparece aqui.', '<a class="btn primary" href="#/venda">Ver obras à venda</a>')}`;
}

async function salesPage(my) {
  if (!me) { app.innerHTML = empty('Minhas vendas', 'Entra para veres os teus pedidos.', '<button class="btn primary" data-action="login">Entrar</button>'); return; }
  const rows = must(await sb.rpc('my_sales')) || [];
  if (my !== ticket) return;
  pendingSales = rows.filter(r => r.status === 'pending').length;
  document.title = 'Minhas vendas · Bédia';
  const btn = (r, ok, label, cls = '') => `<button class="btn ${cls}" data-action="answer" data-post="${esc(r.post_id)}" data-buyer="${esc(r.buyer_id)}" data-name="${esc(r.handle)}" data-ok="${ok}">${label}</button>`;
  const block = (title, status, none, actions) => {
    const list = rows.filter(r => r.status === status);
    return `<div class="panel"><h3>${title} (${list.length})</h3>${list.map(r => `<div class="admin-row">
      <span><a class="link" href="#/u/${encodeURIComponent(r.handle)}">@${esc(r.handle)}</a> · <a class="link" href="#/obra/${esc(r.post_id)}">${esc(r.title)}</a>
      <small class="muted">${r.created_at ? ago(r.created_at) : ''}${r.note ? ' · ' + esc(r.note) : ''}</small></span>
      <span class="row">${actions(r)}</span></div>`).join('') || `<p class="muted">${none}</p>`}</div>`;
  };
  app.innerHTML = `<div class="head"><div><h2>Minhas vendas</h2><p class="muted">Vê o comprovativo no WhatsApp e confirma que o dinheiro chegou antes de liberar.</p></div></div>
    ${block('Pedidos à espera', 'pending', 'Sem pedidos novos.', r => btn(r, 1, 'Liberar', 'primary') + btn(r, 0, 'Recusar', 'danger'))}
    ${block('Com acesso', 'approved', 'Ainda ninguém tem acesso.', r => btn(r, 0, 'Retirar', 'danger'))}
    ${block('Recusados', 'refused', 'Nenhum pedido recusado.', () => '')}`;
}

async function forSale(my) {
  app.innerHTML = `<div class="head"><div><h2>À venda</h2><p class="muted">A Bédia não participa nos pagamentos. <button class="link" data-action="legal" data-doc="vendas">Lê antes de comprar.</button></p></div></div><div id="results"></div>`;
  await list(my, $('#results'), () => {
    const query = posts().eq('for_sale', true);
    return (owned.size ? query.not('id', 'in', `(${[...owned].join(',')})`) : query).order('created_at', { ascending: false });
  },
    empty('Nada à venda', 'Os artistas podem pôr as suas obras à venda ao publicar.'));
}

/* ---------- leitor ---------- */
let observer = null, readerCleanup = null;

/* mangá à venda: sem botão direito, sem imprimir, sem guardar, com marca de água e escondido se saíres da janela.
   Nota: nenhum site consegue impedir 100% as capturas de ecrã do telemóvel; a marca de água com o teu nome identifica quem partilhar. */
function guardReader() {
  const root = $('#readerRoot'), box = $('#pages');
  root.classList.add('protected');
  const tile = `<svg xmlns='http://www.w3.org/2000/svg' width='300' height='220'><text x='20' y='120' transform='rotate(-25 150 110)' font-size='18' font-family='sans-serif' font-weight='700' fill='rgba(128,128,128,0.32)'>@${me?.handle || ''} · Bédia</text></svg>`;
  box.classList.add('wmk');
  box.style.setProperty('--wm', `url("data:image/svg+xml,${encodeURIComponent(tile)}")`);
  const stop = (e) => e.preventDefault();
  const hideBox = () => box.classList.add('hide'), showBox = () => box.classList.remove('hide');
  const vis = () => document.hidden ? hideBox() : showBox();
  const keys = (e) => {
    const k = String(e.key).toLowerCase();
    if ((e.ctrlKey || e.metaKey) && ['s', 'p', 'u', 'c'].includes(k)) e.preventDefault();
    if (e.key === 'PrintScreen') { try { navigator.clipboard.writeText(' '); } catch (x) { /* ignora */ } hideBox(); setTimeout(showBox, 1500); }
  };
  root.addEventListener('contextmenu', stop); root.addEventListener('dragstart', stop);
  document.addEventListener('keydown', keys); document.addEventListener('keyup', keys);
  window.addEventListener('blur', hideBox); window.addEventListener('focus', showBox);
  document.addEventListener('visibilitychange', vis);
  readerCleanup = () => {
    root.removeEventListener('contextmenu', stop); root.removeEventListener('dragstart', stop);
    document.removeEventListener('keydown', keys); document.removeEventListener('keyup', keys);
    window.removeEventListener('blur', hideBox); window.removeEventListener('focus', showBox);
    document.removeEventListener('visibilitychange', vis);
  };
}

async function read(my, id, _, number) {
  const p = must(await posts().eq('id', id).maybeSingle());
  if (my !== ticket) return;
  if (!p) { location.hash = '#/'; return; }
  if (p.for_sale && me?.id !== p.author_id && !isAdmin) {
    const ok = me && must(await sb.from('access').select('post_id').eq('post_id', id).eq('user_id', me.id).maybeSingle());
    if (!ok) { location.hash = `#/obra/${id}`; return; }
  }
  const chapters = await chaptersOf(p);
  if (my !== ticket) return;
  const n = Math.min(Math.max(1, parseInt(number, 10) || 1), chapters.length);
  const chapter = chapters[n - 1];
  if (!chapter) { location.hash = `#/obra/${id}`; return; }
  if (p.nsfw && !await ask('Conteúdo sensível', 'Esta obra foi marcada como sensível. Queres continuar?', 'Ler')) { location.hash = `#/obra/${id}`; return; }
  if (my !== ticket) return;
  document.title = `${chapter.title} · ${p.title}`;
  remember(p, n);
  if (me) sb.rpc('register_read', { p: p.id }).then(() => {}, () => {});
  const nav = () => `<div class="row">
    ${n > 1 ? `<a class="btn" data-nav="prev" href="#/ler/${esc(id)}/${n - 1}">‹ Anterior</a>` : ''}
    ${n < chapters.length ? `<a class="btn primary" data-nav="next" href="#/ler/${esc(id)}/${n + 1}">Próximo ›</a>` : ''}</div>`;
  app.innerHTML = `<div id="readerRoot">
    <div class="reader-bar"><a class="btn" href="#/obra/${esc(id)}">← Capítulos</a><h2>${esc(p.title)} · ${esc(chapter.title)}</h2>
      <div class="row"><button class="btn" data-action="zoom" data-d="-1" aria-label="Diminuir">−</button><button class="btn" data-action="zoom" data-d="1" aria-label="Aumentar">+</button>
      <button class="btn" data-action="fullscreen">Ecrã inteiro</button></div></div>
    <div class="pages" id="pages"><p>A abrir o capítulo…</p></div>
    <div class="reader-bar" style="margin-top:12px"><span>Capítulo ${n} de ${chapters.length}</span>${nav()}</div>
  </div>`;
  if (p.for_sale) guardReader();
  zoom = 1;
  const box = $('#pages');
  redraw = null;
  if (chapter.kind !== 'pdf') {
    box.innerHTML = `<div class="zoomable">${(chapter.images || []).map(safeUrl).filter(Boolean).map((src, i) => `<img src="${esc(src)}" alt="Página ${i + 1}" ${i > 1 ? 'loading="lazy"' : ''}>`).join('')}</div>`;
    return;
  }
  const pdfUrl = safeUrl(chapter.pdf_url);
  if (!pdfUrl) { box.innerHTML = '<p>Este PDF não está disponível.</p>'; return; }
  try { await showPdf(my, box, pdfUrl); }
  catch (e) { console.error(e); if (my === ticket) box.innerHTML = `<p>Não foi possível mostrar o PDF aqui.<br><br><a class="btn primary" href="${esc(pdfUrl)}" target="_blank" rel="noopener">Abrir o PDF</a></p>`; }
}

/* PDF desenhado à largura do ecrã; páginas altas são divididas em blocos para não perder nitidez */
let zoom = 1, redraw = null;
async function showPdf(my, box, url) {
  const pdf = await openPdf({ url });
  if (my !== ticket || !box.isConnected) return pdf.destroy();
  const BLOCK = 1200;   // altura de cada bloco, em píxeis CSS
  redraw = async () => {
    observer?.disconnect();
    const width = Math.min(1100, box.clientWidth) * zoom;
    const ratio = Math.min(3, Math.max(2, window.devicePixelRatio || 1));
    const holder = document.createElement('div');
    observer = new IntersectionObserver(entries => entries.forEach(async ({ target, isIntersecting }) => {
      if (!isIntersecting) { target.replaceChildren(); return; }
      if (target.firstChild) return;
      const canvas = document.createElement('canvas');
      target.append(canvas);
      const page = await pdf.getPage(+target.dataset.page);
      const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width * ratio });
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.max(1, Math.round(parseFloat(target.style.height) * ratio));
      await page.render({ canvasContext: canvas.getContext('2d'), viewport, transform: [1, 0, 0, 1, 0, -(+target.dataset.top) * ratio] })
        .promise.catch(() => {});
    }), { rootMargin: '900px 0px' });
    for (let n = 1; n <= pdf.numPages; n++) {
      const size = (await pdf.getPage(n)).getViewport({ scale: 1 });
      if (my !== ticket) return;
      const height = size.height * width / size.width;
      for (let top = 0; top < height; top += BLOCK) {
        const sheet = document.createElement('div');
        sheet.className = 'sheet';
        sheet.dataset.page = n; sheet.dataset.top = top;
        const last = top + BLOCK >= height;
        sheet.style.cssText = `width:${width}px;height:${last ? height - top : BLOCK}px;${last ? '' : 'margin-bottom:0'}`;
        holder.append(sheet);
      }
    }
    box.replaceChildren(holder);
    $$('.sheet', holder).forEach(el => observer.observe(el));
  };
  await redraw();
}

function setZoom(direction) {
  zoom = Math.min(2.5, Math.max(.5, zoom + direction * .25));
  const images = $('#pages .zoomable');
  if (images) images.style.width = `${zoom * 100}%`;
  else redraw?.().catch(fail);
}

function paintRating() {
  const p = current, own = me?.id === p.author_id, avg = Number(p.rating_avg) || 0;
  const status = p.featured ? '<span class="seal">★ Está nos Destaques</span>'
    : !p.rating_count ? '<p class="muted">Sê o primeiro a avaliar.</p>'
    : `<p class="muted">Obras com boa avaliação (média ${MIN_AVG.toFixed(1)} ou mais) entram nos Destaques.</p>`;
  $('#ratingBox').innerHTML = `
    <div class="score"><strong>${p.rating_count ? avg.toFixed(1) : '–'}</strong><div>${stars(p)}${status}</div></div>
    <p><b>${own ? 'Não podes avaliar a tua própria obra.' : myStars ? 'A tua avaliação' : 'Avalia esta obra'}</b></p>
    <div class="rate" role="group" aria-label="A tua avaliação">
      ${[1, 2, 3, 4, 5].map(n => `<button class="${n <= myStars ? 'on' : ''}" data-action="rate" data-n="${n}" aria-label="${n} estrela(s)" aria-pressed="${n === myStars}" ${own ? 'disabled' : ''}>★</button>`).join('')}
    </div>
    ${myStars ? '<button class="link" data-action="unrate">Retirar o meu voto</button>' : ''}`;
}

let rating = false;
async function rate(n) {
  if (needLogin() || rating) return;
  rating = true;
  const id = current.id, wasFeatured = current.featured;
  try {
    const q = sb.from('ratings');
    must(n ? await q.upsert({ post_id: id, user_id: me.id, stars: n }, { onConflict: 'post_id,user_id' })
           : await q.delete().eq('post_id', id).eq('user_id', me.id));
    const fresh = must(await sb.from('posts').select('rating_count,rating_avg,featured').eq('id', id).single());
    if (current?.id !== id || !$('#ratingBox')) return;
    Object.assign(current, fresh); myStars = n; paintRating();
    toast(fresh.featured && !wasFeatured ? 'Com o teu voto, esta obra entrou nos Destaques!' : n ? 'Avaliação guardada.' : 'Voto retirado.');
  } catch (e) { fail(e); }
  finally { rating = false; }
}

async function loadComments() {
  const id = current.id;
  const rows = must(await sb.from('comments').select('*,author:profiles!comments_author_id_fkey(handle,color,avatar_url)')
    .eq('post_id', id).order('created_at', { ascending: false }).limit(500)).reverse();
  if (current.id !== id || !$('#comments')) return;
  comments = rows;
  const ids = new Set(rows.map(c => c.id));
  const root = (c) => { let x = c; while (x.reply_to && ids.has(x.reply_to)) x = rows.find(r => r.id === x.reply_to); return x.id; };
  const one = (c, isReply) => `<div class="comment ${isReply ? 'reply' : ''}">${avatar(c.author, 'small')}<div>
      <a href="#/u/${encodeURIComponent(c.author?.handle || '')}"><b>${esc(c.author?.handle)}</b></a> <small>${ago(c.created_at)}</small>
      <p>${esc(c.text)}</p>
      <button class="link" data-action="reply" data-id="${esc(c.id)}">Responder</button>
      ${me && (isAdmin || me.id === c.author_id || me.id === current.author_id) ? `<button class="link danger" data-action="del-comment" data-id="${esc(c.id)}">Apagar</button>` : ''}
    </div></div>`;
  const tops = rows.filter(c => root(c) === c.id);
  $('#commentTitle').textContent = `Comentários (${rows.length})`;
  $('#comments').innerHTML = tops.map(t => one(t) + rows.filter(c => c.id !== t.id && root(c) === t.id).map(c => one(c, true)).join('')).join('')
    || '<p class="muted">Ainda sem comentários. Começa a conversa.</p>';
}

async function sendComment(e) {
  e.preventDefault();
  if (needLogin()) return;
  const input = $('#commentInput'), button = $('button', e.target), text = input.value.trim();
  if (!text) return;
  button.disabled = true;
  try {
    must(await sb.from('comments').insert({ post_id: current.id, author_id: me.id, text, reply_to: replyTo }));
    input.value = ''; replyTo = null; $('#replying').hidden = true;
    await loadComments();
  } catch (err) { fail(err); }
  button.disabled = false;
}

/* ---------- perfil e avisos ---------- */
async function profile(my, handle) {
  const u = must(await sb.from('profiles').select('*').ilike('handle', likeSafe(handle)).maybeSingle());
  if (my !== ticket) return;
  if (!u) { app.innerHTML = empty('Artista não encontrado', 'Confere o nome.', '<a class="btn" href="#/">Voltar</a>'); return; }
  const count = (q) => q.then(r => { if (r.error) throw r.error; return r.count || 0; });
  const head = { count: 'exact', head: true };
  const [works, followers, featured] = await Promise.all([
    count(sb.from('posts').select('id', head).eq('author_id', u.id)),
    count(sb.from('follows').select('follower_id', head).eq('followed_id', u.id)),
    count(sb.from('posts').select('id', head).eq('author_id', u.id).eq('featured', true))
  ]);
  const own = me?.id === u.id;
  const follow = me && !own ? must(await sb.from('follows').select('followed_id').eq('follower_id', me.id).eq('followed_id', u.id).maybeSingle()) : null;
  const banned = isAdmin && !own ? !!must(await sb.from('suspended').select('user_id').eq('user_id', u.id).maybeSingle()) : false;
  if (my !== ticket) return;
  document.title = `${u.handle} · Bédia`;
  app.innerHTML = `
    <section class="panel profile">${avatar(u, 'big')}
      <div class="info"><h1>${esc(u.handle)}</h1>
        ${u.bio ? `<p class="desc">${esc(u.bio)}</p>` : ''}
        ${/^https?:\/\//i.test(u.link) ? `<a class="link" href="${esc(u.link)}" target="_blank" rel="noopener nofollow ugc">${esc(u.link)}</a>` : ''}
        <div class="stats"><span><b>${works}</b>obras</span><span><b>${followers}</b>seguidores</span><span><b>${featured}</b>em destaque</span></div>
      </div>
      <div class="row">${own ? '<button class="btn" data-action="edit-profile">Editar perfil</button><button class="btn" data-action="logout">Sair</button>'
        : `<button class="btn ${follow ? 'on' : 'primary'}" data-action="follow" data-id="${esc(u.id)}">${follow ? 'A seguir' : 'Seguir'}</button>`}
        ${isAdmin && !own ? adminButtons(u, banned) : ''}</div>
    </section><div id="results"></div>`;
  await list(my, $('#results'), () => posts().eq('author_id', u.id).order('created_at', { ascending: false }),
    empty('Sem obras ainda', own ? 'Publica a tua primeira.' : 'Volta mais tarde.', own ? undefined : ''));
}

async function notifications(my) {
  if (!me) { app.innerHTML = empty('Notificações', 'Entra para as veres.', '<button class="btn primary" data-action="login">Entrar</button>'); return; }
  const rows = must(await sb.from('notifications')
    .select('*,from:profiles!notifications_from_id_fkey(handle,color,avatar_url),post:posts!notifications_post_id_fkey(title)')
    .eq('to_id', me.id).order('created_at', { ascending: false }).limit(60));
  await checkNews();
  if (my !== ticket) return;
  const sales = buys.filter(b => b.status !== 'pending').map(b => `<a class="notif" href="#/obra/${esc(b.post_id)}"><span>${answerText(b)}</span></a>`);
  if (pendingSales) sales.unshift(`<a class="notif new" href="#/vendas"><span>💰 Tens ${pendingSales} ${pendingSales === 1 ? 'pedido' : 'pedidos'} de compra à espera.</span></a>`);
  const salesHtml = sales.length ? `<div class="panel"><h3>Compras e vendas</h3>${sales.join('')}</div>` : '';
  markAnswersRead();
  await paintAccount();
  if (my !== ticket) return;
  const text = { rating: 'avaliou', comment: 'comentou', reply: 'respondeu-te em', follow: 'começou a seguir-te', like: 'gostou de' };
  app.innerHTML = '<div class="head"><h2>Notificações</h2></div>' + salesHtml + (rows.length ? `<div class="panel">${rows.map(n => {
    const title = n.post ? `“${esc(n.post.title)}”` : '';
    const body = n.type === 'featured' ? `🎉 A tua obra ${title} entrou nos Destaques!`
      : `<b>${esc(n.from?.handle || 'Alguém')}</b> ${text[n.type] || 'interagiu com'} ${n.type === 'follow' ? '' : title}`;
    const to = n.post_id ? `#/obra/${esc(n.post_id)}` : `#/u/${encodeURIComponent(n.from?.handle || '')}`;
    return `<a class="notif ${n.read ? '' : 'new'}" href="${to}">${n.from ? avatar(n.from) : ''}<span>${body} <small class="muted">${ago(n.created_at)}</small></span></a>`;
  }).join('')}</div>` : salesHtml ? '' : empty('Tudo calmo', 'As estrelas e os comentários aparecem aqui.', ''));
  if (rows.some(n => !n.read)) {
    await sb.from('notifications').update({ read: true }).eq('to_id', me.id).eq('read', false);
    await paintAccount();
  }
}

/* ---------- avisos na hora (compras, vendas e notificações) ---------- */
const CHECK_EVERY = 5000;
let unread = 0;
let buys = [];          // os meus pedidos como comprador
let newsFor = null, newsBusy = false, lastUnread = null;
const memory = new Map();
function stored(kind) {
  const key = `bedia:${kind}:${me?.id}`;
  try { return new Set(JSON.parse(localStorage.getItem(key)) || []); } catch (e) { return new Set(memory.get(key)); }
}
function store(kind, set) {
  const key = `bedia:${kind}:${me?.id}`, list = [...set].slice(-200);
  memory.set(key, list);
  try { localStorage.setItem(key, JSON.stringify(list)); } catch (e) { /* sem armazenamento */ }
}
const answerKey = (b) => `${b.post_id}:${b.status}:${b.created_at}`;
const newAnswers = () => { const read = stored('read'); return buys.filter(b => b.status !== 'pending' && !read.has(answerKey(b))).length; };
const markAnswersRead = () => store('read', new Set([...stored('read'), ...buys.filter(b => b.status !== 'pending').map(answerKey)]));
const answerText = (b) => b.status === 'approved'
  ? `✅ Leitura liberada: <b>${esc(b.post?.title || 'obra')}</b>. Já podes ler.`
  : `❌ O vendedor não liberou <b>${esc(b.post?.title || 'obra')}</b>. Se já pagaste, fala com ele no WhatsApp.`;

function popup(html, href) {
  let box = $('#alert');
  if (!box) {
    box = document.createElement('div');
    box.id = 'alert'; box.setAttribute('role', 'alert'); box.setAttribute('popover', 'manual');
    document.body.append(box);
  }
  box.innerHTML = `<a href="${esc(href)}">${html}</a><button aria-label="Fechar aviso">✕</button>`;
  const close = () => { clearTimeout(box.timer); if (box.matches(':popover-open')) box.hidePopover(); };
  box.onclick = close;
  close(); box.showPopover?.();
  box.timer = setTimeout(close, 12000);
}

async function checkNews() {
  if (!me || newsBusy) return;
  newsBusy = true;
  const user = me.id;
  try {
    const [sales, mine, notes, access] = await Promise.all([
      sb.rpc('my_sales'),
      sb.from('purchase_requests').select('post_id,status,created_at,post:posts(title)').eq('buyer_id', user),
      sb.from('notifications').select('id', { count: 'exact', head: true }).eq('to_id', user).eq('read', false),
      sb.from('access').select('post_id').eq('user_id', user)
    ]);
    if (me?.id !== user) return;
    const got = access.error ? owned : new Set((access.data || []).map(a => a.post_id));
    const ownedChanged = got.size !== owned.size || [...got].some(id => !owned.has(id));
    owned = got;
    if (newsFor !== user) { newsFor = user; lastUnread = null; buys = []; }
    const seen = stored('seen');
    const asks = (sales.data || []).filter(r => r.status === 'pending');
    const newAsks = sales.error ? [] : asks.filter(r => !seen.has(`ask:${r.post_id}:${r.buyer_id}:${r.created_at}`));
    if (!mine.error) buys = mine.data || [];
    const newOnes = buys.filter(b => b.status !== 'pending' && !seen.has(answerKey(b)));
    const count = notes.error ? unread : notes.count || 0;
    const changed = newAsks.length || newOnes.length || count !== unread || (!sales.error && asks.length !== pendingSales);
    if (!sales.error) pendingSales = asks.length;

    if (newOnes.length) popup(answerText(newOnes[0]), `#/obra/${newOnes[0].post_id}`);
    else if (newAsks.length) popup(`💰 <b>@${esc(newAsks[0].handle)}</b> pediu <b>${esc(newAsks[0].title)}</b>. Toca para responder.`, '#/vendas');
    else if (lastUnread !== null && count > lastUnread) popup('🔔 Tens uma notificação nova.', '#/avisos');
    lastUnread = count;
    newAsks.forEach(r => seen.add(`ask:${r.post_id}:${r.buyer_id}:${r.created_at}`));
    newOnes.forEach(b => seen.add(answerKey(b)));
    store('seen', seen);
    if (changed) await paintAccount();

    /* atualiza a página aberta, sem interromper quem está a escrever ou com uma janela aberta */
    const approved = newOnes.find(b => location.hash === `#/obra/${b.post_id}`);
    if (approved && $('#buyDialog').open) $('#buyDialog').close();
    if ($('dialog[open]') || document.activeElement?.matches?.('input,textarea,select')) return;
    if (approved || (ownedChanged && !location.hash.startsWith('#/ler/')) || (newAsks.length && location.hash === '#/vendas')) {
      const y = window.scrollY;
      await route();
      window.scrollTo(0, y);
    }
  } finally { newsBusy = false; }
}
const pollNews = () => { if (me && !document.hidden) checkNews().catch(console.error); };
setInterval(pollNews, CHECK_EVERY);
document.addEventListener('visibilitychange', pollNews);

/* ---------- administração ---------- */
const adminButtons = (u, banned) => `
  <button class="btn" data-action="admin-suspend" data-id="${esc(u.id)}" data-name="${esc(u.handle)}" data-on="${banned ? 0 : 1}">${banned ? 'Reativar' : 'Suspender'}</button>
  <button class="btn danger" data-action="admin-delete-user" data-id="${esc(u.id)}" data-name="${esc(u.handle)}">Apagar conta</button>`;

async function adminPage(my) {
  if (!isAdmin) { app.innerHTML = empty('Área reservada', 'Só o administrador pode entrar aqui.', '<a class="btn" href="#/">Voltar ao início</a>'); return; }
  const count = async (table) => { const r = await sb.from(table).select('*', { count: 'exact', head: true }); if (r.error) throw r.error; return r.count || 0; };
  const [users, works, talk] = await Promise.all([count('profiles'), count('posts'), count('comments')]);
  const reports = must(await sb.from('reports').select('*').limit(100));
  const bans = must(await sb.from('suspended').select('user_id')).map(b => b.user_id);
  const ids = (list) => [...new Set(list.filter(Boolean))];
  const reported = reports.length ? must(await sb.from('posts').select('id,title,author_id').in('id', ids(reports.map(r => r.post_id)))) : [];
  const people = ids([...bans, ...reports.map(r => r.by_id), ...reported.map(p => p.author_id)]);
  const names = people.length ? must(await sb.from('profiles').select('id,handle').in('id', people)) : [];
  if (my !== ticket) return;
  const name = (id) => names.find(n => n.id === id)?.handle || 'desconhecido';
  const userLink = (handle) => `<a class="link" href="#/u/${encodeURIComponent(handle)}">@${esc(handle)}</a>`;
  document.title = 'Administração · Bédia';
  app.innerHTML = `<div class="head"><h2>Administração</h2></div>
    <div class="panel stats"><span><b>${users}</b>contas</span><span><b>${works}</b>obras</span><span><b>${talk}</b>comentários</span><span><b>${reports.length}</b>denúncias</span></div>
    <div class="panel"><h3>Denúncias</h3>${reports.map(r => {
      const p = reported.find(x => x.id === r.post_id);
      return `<div class="admin-row"><span>${p ? `<a class="link" href="#/obra/${esc(p.id)}">${esc(p.title)}</a> de ${userLink(name(p.author_id))}` : 'Obra apagada'}
        <small class="muted">Motivo: ${esc(r.reason)}${r.details ? ' · ' + esc(r.details) : ''} · por @${esc(name(r.by_id))}</small></span>
        <button class="btn" data-action="admin-dismiss" data-post="${esc(r.post_id)}" data-by="${esc(r.by_id)}">Arquivar</button></div>`;
    }).join('') || '<p class="muted">Sem denúncias.</p>'}</div>
    <div class="panel"><h3>Contas</h3>
      <form id="adminSearch" class="row"><input id="adminQuery" maxlength="20" placeholder="Nome de utilizador" aria-label="Procurar conta" style="flex:1;min-width:0"><button class="btn primary">Procurar</button></form>
      <div id="adminUsers"></div></div>`;
  const find = async (q) => {
    let query = sb.from('profiles').select('id,handle').order('handle').limit(30);
    if (q) query = query.ilike('handle', `%${likeSafe(q)}%`);
    else if (bans.length) query = query.in('id', bans);
    else { $('#adminUsers').innerHTML = '<p class="muted">Procura um nome para suspender ou apagar.</p>'; return; }
    const rows = must(await query);
    if (my !== ticket || !$('#adminUsers')) return;
    $('#adminUsers').innerHTML = rows.map(u => `<div class="admin-row"><span>${userLink(u.handle)}${bans.includes(u.id) ? ' <span class="seal">Suspensa</span>' : ''}</span>
      <span class="row">${u.id === me.id ? '<small class="muted">és tu</small>' : adminButtons(u, bans.includes(u.id))}</span></div>`).join('')
      || '<p class="muted">Nenhuma conta encontrada.</p>';
  };
  $('#adminSearch').onsubmit = (e) => { e.preventDefault(); find($('#adminQuery').value.trim()).catch(fail); };
  await find('');
}

/* ---------- conta ---------- */
let authMode = 'login', pendingEmail = '';
const AUTH = {
  login:   ['Entrar', 'Entrar', 'mascote1.png'],
  signup:  ['Criar conta', 'Criar conta', 'mascote3.png'],
  forgot:  ['Recuperar senha', 'Enviar e-mail', 'mascote4.png'],
  code:    ['Confirma o e-mail', 'Confirmar', 'mascote2.png'],
  newpass: ['Nova senha', 'Guardar senha', 'mascote7.png']
};

function openAuth(mode = 'login', message = '') {
  authMode = mode;
  const [title, button, img] = AUTH[mode];
  const d = $('#authDialog');
  $('#authTitle').textContent = title;
  $('#authSubmit').textContent = button;
  const m = $('#authMascot'); m.hidden = false; m.src = img;
  $$('[data-for]', d).forEach(el => { el.hidden = !el.dataset.for.split(' ').includes(mode); });
  $('#authMsg').textContent = message;
  showPassword(false);
  if (!d.open) d.showModal();
}

$('#authForm').onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target, msg = $('#authMsg'), button = $('#authSubmit');
  const email = f.email.value.trim().toLowerCase(), password = f.password.value, handle = f.handle.value.trim();
  const say = (t) => { msg.textContent = t; };
  const redirect = location.origin + location.pathname;
  if (['login', 'signup', 'forgot'].includes(authMode) && !/^\S+@\S+\.\S+$/.test(email)) return say('Escreve um e-mail válido.');
  if (['signup', 'newpass'].includes(authMode) && password.length < 8) return say('A senha precisa de 8 caracteres ou mais.');
  if (authMode === 'login' && !password) return say('Escreve a senha.');
  if (authMode === 'signup' && !/^[A-Za-z0-9_.]{3,20}$/.test(handle)) return say('Nome: 3 a 20 letras sem acentos, números, _ ou .');
  button.disabled = true; say('');
  try {
    if (authMode === 'login') {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) {
        if (/confirm/i.test(error.message)) { pendingEmail = email; openAuth('code', 'Enviámos um código para o teu e-mail. Escreve-o aqui para confirmar a conta.'); }
        else say('E-mail ou senha incorretos.');
      } else await enter();
    } else if (authMode === 'signup') {
      if (!must(await sb.rpc('handle_free', { h: handle }))) return say('Esse nome já está em uso.');
      const colors = ['#e63b2e', '#2746c7', '#0f8a6a', '#8b3fd1'];
      const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: redirect, data: { handle, color: colors[handle.length % colors.length] } } });
      if (error) return say(/already|registered/i.test(error.message) ? 'Esse e-mail já tem conta.' : 'Não foi possível criar a conta. Tenta mais tarde.');
      if (data.session) await enter();
      else { pendingEmail = email; openAuth('code', 'Enviámos um código para o teu e-mail. Escreve-o aqui para continuar.'); }
    } else if (authMode === 'code') {
      const { error } = await sb.auth.verifyOtp({ email: pendingEmail, token: f.code.value.trim(), type: 'signup' });
      if (error) say('Código errado ou expirado.'); else await enter();
    } else if (authMode === 'forgot') {
      must(await sb.auth.resetPasswordForEmail(email, { redirectTo: redirect }));
      say('Se a conta existir, vais receber um e-mail com o link.');
    } else {
      must(await sb.auth.updateUser({ password }));
      $('#authDialog').close(); toast('Senha alterada.');
    }
  } catch (err) { console.error(err); say('Sem ligação ao servidor. Tenta de novo.'); }
  finally { button.disabled = false; }
};

async function enter() {
  await loadSession();
  $('#authForm').reset();
  $('#authDialog').close();
  toast(me ? `Olá, ${me.handle}!` : 'Sessão iniciada.');
  await route();
}

/* ---------- janelas próprias (nada de avisos do navegador) ---------- */
function ask(title, text, ok = 'Confirmar') {
  const d = $('#confirmDialog');
  $('#confirmTitle').textContent = title;
  $('#confirmText').textContent = text;
  $('#confirmYes').textContent = ok;
  d.returnValue = '';
  d.showModal();
  return new Promise(resolve => d.addEventListener('close', () => resolve(d.returnValue === 'yes'), { once: true }));
}

function showPassword(show) {
  $('#password').type = show ? 'text' : 'password';
  const b = $('[data-action=eye]');
  b.setAttribute('aria-pressed', show);
  b.setAttribute('aria-label', show ? 'Esconder a senha' : 'Mostrar a senha');
}

/* ---------- tema e menu ---------- */
function setTheme(theme, save = true) {
  document.documentElement.dataset.theme = theme;
  const b = $('#themeBtn');
  b.innerHTML = theme === 'dark' ? ICON.sun : ICON.moon;
  b.setAttribute('aria-label', theme === 'dark' ? 'Mudar para o modo claro' : 'Mudar para o modo escuro');
  $('meta[name=theme-color]').content = theme === 'dark' ? '#1c1924' : '#fffdf8';
  if (save) { try { localStorage.setItem('bedia:theme', theme); } catch (e) { /* sem armazenamento */ } paintMenu(); }
}

function paintMenu() {
  const go = (hash, label) => `<button data-action="menu-go" data-hash="${esc(hash)}">${label}</button>`;
  const dark = document.documentElement.dataset.theme === 'dark';
  $('#menuNav').innerHTML = [
    go('#/', 'Início'), go('#/destaques', '★ Destaques'), go('#/explorar', 'Explorar'), go('#/venda', 'À venda'),
    go('#/seguindo', 'A seguir'), go('#/salvos', 'Guardados'),
    isAdmin ? go('#/admin', '🛡️ Administração') : '',
    me ? go('#/comprados', '📚 Comprados') : '',
    me ? go('#/vendas', `💰 Minhas vendas${pendingSales ? ` (${pendingSales})` : ''}`) : '',
    me ? go('#/avisos', 'Notificações') + go('#/u/' + encodeURIComponent(me.handle), 'O meu perfil') + '<button data-action="edit-profile">Editar perfil</button>' : '',
    `<button data-action="theme">${dark ? '☀️ Modo claro' : '🌙 Modo escuro'}</button>`,
    '<button data-action="legal" data-doc="vendas">Compras e vendas</button>',
    '<button data-action="legal" data-doc="suporte">Suporte</button>',
    me ? '<button data-action="logout">Sair</button>' : '<button data-action="menu-login">Entrar</button>'
  ].join('');
}

/* ---------- partilhar ---------- */
function openShare() {
  const url = location.href, u = encodeURIComponent(url), t = encodeURIComponent(`Vê “${current.title}” na Bédia`);
  $('#shareUrl').value = url;
  $('#shareLinks').innerHTML = [
    ['WhatsApp', `https://wa.me/?text=${t}%20${u}`],
    ['Facebook', `https://www.facebook.com/sharer/sharer.php?u=${u}`],
    ['Telegram', `https://t.me/share/url?url=${u}&text=${t}`],
    ['X', `https://twitter.com/intent/tweet?url=${u}&text=${t}`]
  ].map(([name, href]) => `<a class="btn" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${name}</a>`).join('');
  $('#shareDialog').showModal();
}

async function copyLink() {
  const input = $('#shareUrl');
  try { await navigator.clipboard.writeText(input.value); }
  catch (e) {
    input.select();
    if (!document.execCommand('copy')) return toast('Seleciona o link e copia.');
  }
  $('#shareDialog').close();
  toast('Link copiado.');
}

/* ---------- comprar ---------- */
function openBuy() {
  if (needLogin()) return;
  if (me.id === current.author_id) return showSale();
  if (owned.has(current.id)) return toast('Já compraste esta obra.');
  $('#buyBody').innerHTML = `<h2>Antes de comprar</h2>${DISCLAIMER()}
    <label class="check"><input type="checkbox" id="buyOk"> Li e compreendi que a Bédia não se responsabiliza por esta compra.</label>
    <p class="msg" id="buyMsg" role="alert"></p>
    <button class="btn primary block" data-action="buy-accept">Ver dados de pagamento</button>`;
  $('#buyDialog').showModal();
}

function waLink(contact, text = '', label = 'Falar no WhatsApp') {
  const t = String(contact).trim();
  if (!/^\+?[\d\s]{9,}$/.test(t)) return '';
  const d = t.replace(/\D/g, '');
  return `<a class="btn primary block" href="https://wa.me/${d.length === 9 ? '244' + d : d}${text ? '?text=' + encodeURIComponent(text) : ''}" target="_blank" rel="noopener noreferrer">${label}</a>`;
}

async function showSale() {
  const box = $('#buyOk');
  if (box && !box.checked) { $('#buyMsg').textContent = 'Marca a caixa para continuar.'; return; }
  const sale = must(await sb.from('sales').select('*').eq('post_id', current.id).maybeSingle());
  if (!sale) return toast('O vendedor ainda não preencheu os dados.');
  const own = me.id === current.author_id;
  const asked = own ? '' : await requestStatus(current.id);
  const wa = waLink(sale.contact, own ? '' : `Olá! Paguei pela obra “${current.title}” na Bédia. O meu utilizador é @${me.handle}. Segue o comprovativo.`,
    own ? 'Falar no WhatsApp' : 'Enviar comprovativo no WhatsApp');
  const proof = own ? '' : `<p class="notice">📎 O comprovativo de pagamento deve ser enviado ${wa ? 'no WhatsApp' : 'ao contacto'} do vendedor.</p>`;
  const request = own ? '' : asked === 'pending' ? '<p class="notice">Pedido enviado. Vais receber um aviso aqui quando o vendedor responder.</p>'
    : asked === 'approved' ? '<p class="notice">A tua leitura já está liberada.</p>'
    : '<button class="btn primary block" data-action="buy-request">Já paguei: pedir acesso</button>';
  $('#buyBody').innerHTML = `<h2>${esc(current.title)}</h2><p class="price">${esc(current.price || 'Preço a combinar')}</p>
    <b>O que recebes</b><p class="data">${esc(sale.offer)}</p>
    <b>Pagamento</b><p class="data">${esc(sale.payment)}</p>
    <b>Contacto do vendedor</b><p class="data">${esc(sale.contact)}</p>
    <p class="notice">A Bédia não recebe este pagamento nem se responsabiliza pela entrega ou por reembolsos.</p>
    ${proof}
    ${wa}
    ${request}`;
  if (!$('#buyDialog').open) $('#buyDialog').showModal();
}

/* ---------- ficheiros e imagens ---------- */
const loadImage = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

/* PDF.js: usa a pasta pdfjs do site; se ela faltar, usa a cópia pública do cdnjs */
const PDF_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/';
const addScript = (src) => new Promise((ok, no) => {
  const s = document.createElement('script');
  s.src = src;
  s.onload = ok;
  s.onerror = () => { s.remove(); no(new Error('pdf')); };
  document.head.append(s);
});
let pdfLib;
function loadPdfLib() {
  return pdfLib ||= (async () => {
    const local = () => new URL(PDFJS + 'pdf.worker.min.js', location.href).href;
    let worker;
    try {
      if (!window.pdfjsLib) await addScript(PDFJS + 'pdf.min.js');
      worker = local();
    } catch (e) {
      await addScript(PDF_CDN + 'pdf.js/3.11.174/pdf.min.js');
      /* o navegador não aceita um worker de outro site: descarrega e cria uma cópia local */
      const res = await fetch(PDF_CDN + 'pdf.js/3.11.174/pdf.worker.min.js');
      if (!res.ok) throw new Error('pdf');
      worker = URL.createObjectURL(new Blob([await res.text()], { type: 'text/javascript' }));
    }
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = worker;
    return window.pdfjsLib;
  })().catch((e) => { pdfLib = null; throw e; });
}
/* isEvalSupported: false impede que um PDF malicioso execute código */
const openPdf = async (source) => (await loadPdfLib()).getDocument({ ...source, isEvalSupported: false }).promise;

function canvasOf(width, height) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(width)); c.height = Math.max(1, Math.round(height));
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  return [c, g];
}

/* páginas de imagem: limita a largura e corta as tiras muito altas, sem as encolher */
async function imagePages(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const scale = Math.min(1, 4000 / img.width), height = img.height * scale, pages = [];
    for (let top = 0; top < height; top += 5000) {
      const [c, g] = canvasOf(img.width * scale, Math.min(5000, height - top));
      g.drawImage(img, 0, -top, c.width, height);
      pages.push(c.toDataURL('image/jpeg', .96));
    }
    return pages;
  } finally { URL.revokeObjectURL(url); }
}

/* ---------- ajustar foto / capa ---------- */
let crop = null;
function cropImage(source, width, height, title, round = false) {
  const canvas = $('#cropCanvas');
  canvas.width = width; canvas.height = height;
  canvas.style.width = `${round ? 260 : 270}px`;
  canvas.style.borderRadius = round ? '50%' : '8px';
  $('#cropTitle').textContent = title;
  $('#cropZoom').value = 1;
  const base = Math.max(width / source.width, height / source.height);
  crop = { source, base, zoom: 1, x: (width - source.width * base) / 2, y: (height - source.height * base) / 2 };
  drawCrop();
  $('#cropDialog').showModal();
  return new Promise(resolve => { crop.resolve = resolve; });
}

function drawCrop() {
  const canvas = $('#cropCanvas'), g = canvas.getContext('2d');
  const w = crop.source.width * crop.base * crop.zoom, h = crop.source.height * crop.base * crop.zoom;
  crop.x = Math.min(0, Math.max(canvas.width - w, crop.x));
  crop.y = Math.min(0, Math.max(canvas.height - h, crop.y));
  g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(crop.source, crop.x, crop.y, w, h);
}

function finishCrop(ok) {
  if (!crop) return;
  const { resolve } = crop;
  crop = null;
  const result = ok ? $('#cropCanvas').toDataURL('image/jpeg', .92) : null;
  $('#cropDialog').close();
  resolve(result);
}

(function cropControls() {
  const canvas = $('#cropCanvas');
  let last = null;
  canvas.onpointerdown = (e) => { last = e; canvas.setPointerCapture(e.pointerId); };
  canvas.onpointerup = canvas.onpointercancel = () => { last = null; };
  canvas.onpointermove = (e) => {
    if (!last || !crop) return;
    const k = canvas.width / canvas.clientWidth;
    crop.x += (e.clientX - last.clientX) * k; crop.y += (e.clientY - last.clientY) * k;
    last = e; drawCrop();
  };
  canvas.onkeydown = (e) => {
    const move = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[e.key];
    if (!move || !crop) return;
    e.preventDefault(); crop.x += move[0]; crop.y += move[1]; drawCrop();
  };
  $('#cropZoom').oninput = (e) => {
    if (!crop) return;
    const zoom = +e.target.value, k = zoom / crop.zoom;
    crop.x = canvas.width / 2 - (canvas.width / 2 - crop.x) * k;
    crop.y = canvas.height / 2 - (canvas.height / 2 - crop.y) * k;
    crop.zoom = zoom; drawCrop();
  };
  $('#cropDialog').addEventListener('cancel', (e) => { e.preventDefault(); finishCrop(false); });
})();

async function pickAndCrop(file, width, height, title, round) {
  let source, url;
  try {
    if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
      const pdf = await openPdf({ data: await file.arrayBuffer() });
      const page = await pdf.getPage(1), size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(3, 1400 / size.width) });
      // nas páginas muito altas basta a parte de cima
      const [c, g] = canvasOf(viewport.width, Math.min(viewport.height, 2400));
      await page.render({ canvasContext: g, viewport }).promise;
      pdf.destroy();
      source = c;
    } else {
      url = URL.createObjectURL(file);
      source = await loadImage(url);
    }
    return await cropImage(source, width, height, title, round);
  } finally { if (url) URL.revokeObjectURL(url); }
}

/* ---------- envio e remoção ---------- */
/* converte "data:image/jpeg;base64,..." em ficheiro sem usar fetch */
function blobOf(dataUrl) {
  const [head, b64] = dataUrl.split(',');
  const type = /:(.*?);/.exec(head)?.[1] || 'image/jpeg';
  const bin = atob(b64), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}
async function upload(path, body, type = 'image/jpeg') {
  const blob = typeof body === 'string' ? blobOf(body) : body;
  must(await sb.storage.from(BUCKET).upload(path, blob, { contentType: type, upsert: true, cacheControl: '31536000' }));
  return sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}
const pathOf = (url) => {
  const m = String(url || '').split(`/object/public/${BUCKET}/`)[1];
  return m ? decodeURIComponent(m.split('?')[0]) : null;
};
async function removeFiles(paths) {
  for (let i = 0; i < paths.length; i += 100) must(await sb.storage.from(BUCKET).remove(paths.slice(i, i + 100)));
}
async function removeFolder(folder) {
  const paths = [];
  const walk = async (dir) => {
    for (const f of must(await sb.storage.from(BUCKET).list(dir, { limit: 1000 }))) {
      if (f.id) paths.push(`${dir}/${f.name}`); else await walk(`${dir}/${f.name}`);
    }
  };
  await walk(folder);
  await removeFiles(paths);
}

/* ---------- publicar (tipo e capa → capítulos/imagens → detalhes) ---------- */
let step = 1, editing = null, busy = false, cover = null, chapters = [], removed = [];
const publishForm = $('#publishForm');
$('#genreList').innerHTML = GENRES.map(g => `<label class="g"><input type="checkbox" name="genre" value="${esc(g)}"><span>${esc(g)}</span></label>`).join('');
$('#genreList').addEventListener('change', (e) => { if ($$('#genreList input:checked').length > 5) { e.target.checked = false; say('Escolhe no máximo 5 géneros.'); } });
publishForm.elements.category.innerHTML = CATEGORIES.map(c => `<option>${esc(c)}</option>`).join('');
const say = (text) => { $('#publishMsg').textContent = text; };
let kind = 'manga';
const kindOf = () => kind;

/* ajusta o formulário ao tipo: mangá tem capítulos (PDF ou imagens), arte só tem imagens */
function applyKind() {
  const art = kind !== 'manga';
  $('#pdfBtn').hidden = art;
  $('#step2Hint').textContent = art
    ? 'Escolhe as fotos da tua arte. Podes juntar várias e ordenar com as setas.'
    : 'Cada PDF é um capítulo. Também podes juntar imagens num capítulo. Usa as setas para ordenar.';
  $('#imgBtnText').textContent = art ? '+ Escolher fotos' : '+ Capítulo com imagens';
  $('#steps li:first-child').hidden = art;
  $('#steps [data-step="2"]').textContent = art ? '1. Fotos' : '2. Capítulos';
  $('#steps [data-step="3"]').textContent = art ? '2. Detalhes' : '3. Detalhes';
  $('#forSale').closest('label').hidden = art;   // só mangás se vendem
  if (art) { $('#forSale').checked = false; $('#saleBox').hidden = true; }
}
const firstStep = () => kind === 'manga' ? 1 : 2;
function showPicker() {
  $('#kindPick').hidden = false; publishForm.hidden = true; $('#steps').hidden = true;
  $('#publishTitle').textContent = 'Nova obra';
}
function pickKind(k) {
  kind = k; cover = null; chapters = [];
  applyKind(); paintCover(); paintChapters();
  $('#kindPick').hidden = true; publishForm.hidden = false; $('#steps').hidden = false;
  showStep(firstStep());
}

async function openPublish(post = null, startAt = 1) {
  if (needLogin()) return;
  if (isSuspended) return toast('A tua conta está suspensa. Não podes publicar.');
  if (busy) { $('#publishDialog').showModal(); return; }
  const f = publishForm.elements;
  let sale = null, existing = [];
  if (post) {
    existing = post.chapters || await chaptersOf(post);
    sale = must(await sb.from('sales').select('*').eq('post_id', post.id).maybeSingle());
  }
  publishForm.reset();
  editing = post; removed = [];
  cover = post ? { url: post.thumb || post.images?.[0] } : null;
  chapters = existing.map(c => ({ ...c, id: c.legacy ? crypto.randomUUID() : c.id, saved: !c.legacy }));
  if (post) {
    kind = post.kind || 'manga';
    f.title.value = post.title; f.category.value = post.category; f.description.value = post.description || '';
    f.tags.value = (post.tags || []).join(', '); f.nsfw.checked = !!post.nsfw;
    f.forSale.checked = !!post.for_sale; f.price.value = post.price || '';
    f.offer.value = sale?.offer || ''; f.payment.value = sale?.payment || ''; f.contact.value = sale?.contact || '';
    f.sellerTerms.checked = !!post.for_sale;
  }
  if (!post) kind = 'manga';
  $$('#genreList input').forEach(i => { i.checked = (post?.genres || []).includes(i.value); });
  applyKind();
  $('#publishTitle').textContent = post ? 'Editar obra' : 'Nova obra';
  $('#publishSubmit').textContent = post ? 'Guardar alterações' : 'Publicar';
  $('#termsBox').hidden = !!post;
  $('#saleBox').hidden = !f.forSale.checked;
  paintCover(); paintChapters();
  if (post) { $('#kindPick').hidden = true; publishForm.hidden = false; $('#steps').hidden = false; showStep(Math.max(startAt, firstStep())); }
  else showPicker();
  $('#publishDialog').showModal();
}

function showStep(n) {
  step = n; say('');
  $$('.step', publishForm).forEach(el => { el.hidden = +el.dataset.step !== n; });
  $$('#steps button').forEach(b => b.classList.toggle('on', +b.dataset.step === n));
  $('#backBtn').style.visibility = (n > firstStep() || !editing) ? 'visible' : 'hidden';
  $('#nextBtn').hidden = n === 3;
  $('#publishSubmit').hidden = n !== 3 && !editing;
}

function goStep(n) {
  if (busy || n > 3) return;
  if (n < firstStep()) { if (!editing) showPicker(); return; }
  if (n > 1 && !cover && kindOf() === 'manga') { showStep(1); return say('Escolhe primeiro a capa.'); }
  if (n > 2 && !chapters.length) { showStep(2); return say(kindOf() === 'manga' ? 'Adiciona pelo menos um capítulo.' : 'Adiciona pelo menos uma imagem.'); }
  showStep(n);
}

function paintCover() {
  $('#coverPreview').innerHTML = cover ? `<img src="${esc(safeUrl(cover.url) || cover.data || '')}" alt="Capa escolhida">` : 'Sem capa';
}

function paintChapters() {
  const art = kindOf() !== 'manga';
  $('#chapterList').innerHTML = chapters.map((c, i) => `<li><div>
      <input data-chapter="${i}" value="${esc(c.title)}" maxlength="80" aria-label="Nome do grupo ${i + 1}">
      <small>${c.kind === 'pdf' ? 'PDF' : `${(c.images || c.pages || []).length} imagem(ns)`}${c.name ? ' · ' + esc(c.name) : ''}</small></div>
    <button type="button" class="icon" data-action="chapter-up" data-i="${i}" aria-label="Subir" ${i ? '' : 'disabled'}>↑</button>
    <button type="button" class="icon" data-action="chapter-down" data-i="${i}" aria-label="Descer" ${i < chapters.length - 1 ? '' : 'disabled'}>↓</button>
    <button type="button" class="icon" data-action="chapter-remove" data-i="${i}" aria-label="Remover">×</button></li>`).join('');
  void art;
}

$('#chapterList').oninput = (e) => { const c = chapters[e.target.dataset.chapter]; if (c) c.title = e.target.value; };
function moveChapter(i, d) {
  if (busy) return;
  [chapters[i], chapters[i + d]] = [chapters[i + d], chapters[i]];
  // os nomes automáticos acompanham a nova ordem
  chapters.forEach((c, k) => { if (/^Capítulo \d+$/.test(c.title)) c.title = `Capítulo ${k + 1}`; });
  paintChapters();
}
async function removeChapter(i) {
  if (busy) return;
  const c = chapters[i];
  if (c.saved && !await ask('Remover?', `“${c.title}” será apagado quando guardares.`, 'Remover')) return;
  chapters.splice(chapters.indexOf(c), 1);
  if (c.saved) removed.push(c);
  paintChapters();
}

async function prepare(task) {
  if (busy) return;
  busy = true; $('#publishSubmit').disabled = true; say('A preparar…');
  try { say(await task() || ''); }
  catch (e) { console.error(e); say('Não consegui ler o ficheiro (' + (e?.message || 'erro') + ').'); }
  busy = false; $('#publishSubmit').disabled = false;
}

$('#coverInput').onchange = (e) => {
  const file = e.target.files[0]; e.target.value = '';
  if (file) prepare(async () => {
    const data = await pickAndCrop(file, 750, 1000, 'Ajustar a capa');
    if (data) { cover = { data }; paintCover(); }
  });
};

const nextTitle = () => kindOf() === 'manga' ? `Capítulo ${chapters.length + 1}` : `Imagens ${chapters.length + 1}`;

/* PDFs grandes: redesenha as páginas com boa qualidade e volta a montar um PDF mais pequeno */
async function shrinkPdf(file) {
  if (file.size < 10 * 1048576) return file;   // os pequenos ficam como estão
  if (!window.PDFLib) await addScript(PDF_CDN + 'pdf-lib/1.17.1/pdf-lib.min.js').catch(() => {});
  if (!window.PDFLib) return file;
  const pdf = await openPdf({ data: await file.arrayBuffer() });
  try {
    // PDF com texto verdadeiro: não mexe (para não o transformar em imagem)
    let letters = 0;
    for (let n = 1; n <= Math.min(3, pdf.numPages); n++) {
      const t = await (await pdf.getPage(n)).getTextContent();
      letters += t.items.reduce((a, i) => a + (i.str || '').length, 0);
    }
    if (letters > 200) return file;
    const out = await PDFLib.PDFDocument.create();
    for (let n = 1; n <= pdf.numPages; n++) {
      say(`A reduzir ${file.name}: página ${n} de ${pdf.numPages}…`);
      const page = await pdf.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const k = Math.min(4, 2000 / base.width);
      let vp = page.getViewport({ scale: k });
      if (vp.height > 10000) vp = page.getViewport({ scale: k * 10000 / vp.height });
      const [c, g] = canvasOf(vp.width, vp.height);
      await page.render({ canvasContext: g, viewport: vp }).promise;
      const jpg = await new Promise(r => c.toBlob(r, 'image/jpeg', .88));
      const img = await out.embedJpg(await jpg.arrayBuffer());
      out.addPage([base.width, base.height]).drawImage(img, { x: 0, y: 0, width: base.width, height: base.height });
      c.width = c.height = 0; page.cleanup();
    }
    const bytes = await out.save();
    return bytes.length < file.size * .9 ? new Blob([bytes], { type: 'application/pdf' }) : file;
  } finally { pdf.destroy(); }
}

$('#pdfInput').onchange = (e) => {
  const files = [...e.target.files].sort((a, b) => a.name.localeCompare(b.name, 'pt', { numeric: true })); e.target.value = '';
  prepare(async () => {
    const problems = [];
    for (const file of files) {
      if (file.size > MAX_PDF_MB * 1048576) { problems.push(`${file.name} passa dos ${MAX_PDF_MB} MB.`); continue; }
      try {
        const head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
        if (String.fromCharCode(...head) !== '%PDF-') throw new Error('não é um PDF');
        let use = file;
        try { use = await shrinkPdf(file); }
        catch (err) { console.error(err); problems.push(`${file.name}: enviado sem reduzir (${err?.message || 'erro'}).`); }
        const info = use !== file ? ` · reduzido de ${(file.size / 1048576).toFixed(1)} para ${(use.size / 1048576).toFixed(1)} MB` : '';
        chapters.push({ id: crypto.randomUUID(), kind: 'pdf', title: nextTitle(), name: file.name + info, file: use });
        paintChapters();
      } catch (err) { console.error(err); problems.push(`Não consegui abrir ${file.name}.`); }
    }
    return problems.join(' ');
  });
};

$('#imagesInput').onchange = (e) => {
  const files = [...e.target.files].sort((a, b) => a.name.localeCompare(b.name, 'pt', { numeric: true })); e.target.value = '';
  if (files.length) prepare(async () => {
    if (files.length > MAX_IMAGES) return `Cada grupo aceita até ${MAX_IMAGES} imagens.`;
    const pages = [];
    for (const file of files) pages.push(...await imagePages(file));
    chapters.push({ id: crypto.randomUUID(), kind: 'images', title: nextTitle(), pages });
    paintChapters();
  });
};

publishForm.elements.price.inputMode = 'numeric';
publishForm.elements.price.addEventListener('input', (e) => {
  const d = e.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 12);
  e.target.value = d ? d.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' Kz' : '';
  if (d) e.target.setSelectionRange(e.target.value.length - 3, e.target.value.length - 3);
});
$('#forSale').onchange = (e) => { $('#saleBox').hidden = !e.target.checked; };

publishForm.onsubmit = async (e) => {
  e.preventDefault();
  if (busy) return;
  if (step < 3 && !editing) return goStep(step + 1);
  const art = kindOf() !== 'manga';
  const f = publishForm.elements;
  const stop = (text) => { showStep(3); say(text); };
  if (!chapters.length) { showStep(2); return say(art ? 'Adiciona pelo menos uma imagem.' : 'Adiciona pelo menos um capítulo.'); }
  if (art && chapters.some(c => c.kind === 'pdf')) { showStep(2); return say('Arte só aceita imagens. Remove os PDF ou escolhe “Mangá”.'); }
  if (!cover) {
    if (art) {   // sem capa escolhida: usa a primeira imagem
      const first = chapters[0].pages?.[0] || chapters[0].images?.[0];
      cover = String(first).startsWith('data:') ? { data: first } : { url: first };
    } else { showStep(1); return say('Escolhe primeiro a capa.'); }
  }
  const sell = kindOf() === 'manga' && f.forSale.checked;
  const meta = {
    kind: kindOf(),
    genres: $$('#genreList input:checked').map(i => i.value),
    title: f.title.value.trim(), category: f.category.value, description: f.description.value.trim(), nsfw: f.nsfw.checked,
    tags: [...new Set(f.tags.value.split(',').map(t => t.trim().replace(/^#/, '').toLowerCase()).filter(Boolean))].slice(0, 8),
    for_sale: sell, price: sell ? f.price.value.trim() : null
  };
  const sale = { offer: f.offer.value.trim(), payment: f.payment.value.trim(), contact: f.contact.value.trim() };
  if (!meta.title) return stop('Falta o título.');
  if (chapters.some(c => !c.title.trim())) { showStep(2); return say('Há um item sem nome.'); }
  if (meta.for_sale && !(meta.price && sale.offer && sale.payment && sale.contact)) return stop('Preenche o preço, o que vendes, o pagamento e o contacto.');
  if (meta.for_sale && !f.sellerTerms.checked) return stop('Aceita as regras de venda.');
  if (!editing && !f.terms.checked) return stop('Tens de aceitar os Termos.');

  busy = true; $('#publishSubmit').disabled = true;
  const id = editing?.id || crypto.randomUUID(), base = `${me.id}/${id}`;
  let created = false;
  try {
    // 1) enviar ficheiros
    for (let i = 0; i < chapters.length; i++) {
      const c = chapters[i];
      say(`A enviar ${i + 1} de ${chapters.length}…`);
      if (c.file && !c.pdf_url) c.pdf_url = await upload(`${base}/${c.id}.pdf`, c.file, 'application/pdf');
      if (c.pages && !c.images?.length) {
        const urls = new Array(c.pages.length);
        for (let k = 0; k < c.pages.length; k += 4) {
          await Promise.all(c.pages.slice(k, k + 4).map((pg, j) =>
            upload(`${base}/${c.id}-${k + j}.jpg`, pg).then(u => { urls[k + j] = u; })));
          say(`A enviar ${i + 1} de ${chapters.length}: ${Math.min(k + 4, c.pages.length)}/${c.pages.length}…`);
        }
        c.images = urls;
      }
    }
    const thumb = cover.data ? await upload(`${base}/capa-${Date.now()}.jpg`, cover.data) : null;
    // 2) gravar os dados
    say('A guardar…');
    if (editing) {
      must(await sb.from('posts').update({ ...meta, ...(thumb && { thumb }), edited_at: new Date().toISOString() }).eq('id', id));
    } else {
      must(await sb.from('posts').insert({ id, author_id: me.id, ...meta, images: [], thumb }));
      created = true;
    }
    for (let i = 0; i < chapters.length; i++) {
      const c = chapters[i], row = { position: i, title: c.title.trim() };
      if (c.saved) must(await sb.from('chapters').update(row).eq('id', c.id));
      else {
        must(await sb.from('chapters').insert({ id: c.id, post_id: id, ...row, kind: c.kind, pdf_url: c.pdf_url || null, images: c.images || [] }));
        c.saved = true;
      }
    }
    if (meta.for_sale) must(await sb.from('sales').upsert({ post_id: id, ...sale, updated_at: new Date().toISOString() }, { onConflict: 'post_id' }));
    else if (editing) must(await sb.from('sales').delete().eq('post_id', id));
    for (const c of removed) {
      must(await sb.from('chapters').delete().eq('id', c.id));
      // as imagens das obras antigas podem ser também a capa
      const keep = editing?.thumb;
      await removeFiles([c.pdf_url, ...(c.images || [])].filter(u => u && u !== keep).map(pathOf).filter(Boolean)).catch(console.error);
    }
    if (thumb && pathOf(editing?.thumb)) await removeFiles([pathOf(editing.thumb)]).catch(console.error);
    $('#publishDialog').close();
    toast(editing ? 'Obra atualizada.' : 'Obra publicada!');
    chapters = []; removed = [];
    if (location.hash === `#/obra/${id}`) await route(); else location.hash = `#/obra/${id}`;
  } catch (err) {
    console.error(err);
    if (created) {
      await sb.from('posts').delete().eq('id', id);
      chapters.forEach(c => { c.saved = false; delete c.pdf_url; if (c.pages) delete c.images; });
    }
    if (!editing) await removeFolder(base).catch(console.error);
    if (!editing) chapters.forEach(c => { delete c.pdf_url; if (c.pages) delete c.images; });
    say('Não foi possível guardar: ' + (err?.message || 'erro desconhecido'));
  }
  busy = false; $('#publishSubmit').disabled = false;
};

/* ---------- editar perfil ---------- */
const COLORS = ['#e63b2e', '#2746c7', '#0f8a6a', '#8b3fd1', '#d9480f', '#c2255c'];
let newAvatar, newColor;   // newAvatar: undefined = igual, null = remover

function paintAvatarPreview() {
  const url = newAvatar === undefined ? me.avatar_url : newAvatar;
  const shown = typeof url === 'string' && url.startsWith('data:') ? `<img class="avatar big" src="${esc(url)}" alt="">` : avatar({ handle: me.handle, color: newColor, avatar_url: url }, 'big');
  $('#avatarPreview').innerHTML = shown;
}
function paintSwatches() {
  $('#swatches').innerHTML = COLORS.map(c => `<button type="button" data-action="swatch" data-color="${c}" style="background:${c}" aria-label="Cor ${c}" aria-pressed="${c === newColor}"></button>`).join('');
}

function openProfile() {
  if (needLogin()) return;
  $('#menuDialog').close();
  const f = $('#profileForm'); f.reset();
  newAvatar = undefined;
  newColor = /^#[0-9a-f]{6}$/i.test(me.color) ? me.color : COLORS[0];
  f.elements.bio.value = me.bio || ''; f.elements.link.value = me.link || '';
  $('#profileMsg').textContent = '';
  paintAvatarPreview(); paintSwatches();
  $('#profileDialog').showModal();
}

$('#avatarInput').onchange = async (e) => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  try {
    const data = await pickAndCrop(file, 400, 400, 'Ajustar a foto', true);
    if (data) { newAvatar = data; paintAvatarPreview(); $('#profileMsg').textContent = ''; }
  } catch (err) { console.error(err); $('#profileMsg').textContent = 'Não consegui ler essa imagem.'; }
};

$('#profileForm').onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target, button = $('button.block', f), msg = $('#profileMsg');
  const link = f.elements.link.value.trim();
  if (link && !/^https?:\/\//i.test(link)) return msg.textContent = 'O link tem de começar por https://';
  button.disabled = true;
  try {
    const patch = { bio: f.elements.bio.value.trim(), link, color: newColor };
    if (newAvatar) patch.avatar_url = await upload(`${me.id}/avatar-${Date.now()}.jpg`, newAvatar);
    else if (newAvatar === null) patch.avatar_url = null;
    const old = pathOf(me.avatar_url);
    must(await sb.from('profiles').update(patch).eq('id', me.id));
    if ('avatar_url' in patch && old) await removeFiles([old]).catch(console.error);
    $('#profileDialog').close();
    await loadSession(); await route(); toast('Perfil atualizado.');
  } catch (err) { console.error(err); msg.textContent = 'Não foi possível guardar.'; }
  button.disabled = false;
};

$('#reportForm').onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target;
  try {
    must(await sb.from('reports').insert({ post_id: current.id, by_id: me.id, reason: f.reason.value, details: f.details.value.trim() }));
    f.reset(); $('#reportDialog').close(); toast('Denúncia enviada. Obrigado.');
  } catch (err) { console.error(err); $('#reportMsg').textContent = 'Não foi possível enviar.'; }
};

async function deleteAccount() {
  if (!await ask('Apagar a conta?', 'As tuas obras e comentários serão apagados. Não há como voltar atrás.', 'Apagar conta')) return;
  await removeFolder(me.id);
  must(await sb.rpc('delete_me'));
  await sb.auth.signOut({ scope: 'local' });
  $('#profileDialog').close();
  await loadSession(); location.hash = '#/'; await route(); toast('Conta apagada.');
}

const DISCLAIMER = () => `
  <p>A Bédia apenas mostra o anúncio. O negócio é feito diretamente entre o comprador e o vendedor. A Bédia:</p>
  <p>• <b>não recebe, não guarda e não transfere dinheiro</b>, nem cobra comissão;<br>
  • <b>não confirma a identidade</b> do vendedor nem se as coordenadas bancárias são dele;<br>
  • <b>não garante</b> a entrega, os prazos, a qualidade, a autenticidade ou o direito de vender a obra;<br>
  • <b>não faz reembolsos</b> nem responde por perdas, burlas ou desacordos entre as partes.</p>
  <p><b>Antes de pagar:</b> fala com o vendedor, confirma que o nome do titular da conta é o dele, combina por escrito o que vais receber e guarda o comprovativo. Nunca envies senhas, PIN ou códigos recebidos por SMS. Se suspeitares de burla, denuncia a obra e contacta o teu banco e as autoridades.</p>`;

const LEGAL = {
  termos: `<h2>Termos de Uso</h2>
    <p><b>1. A tua arte é tua.</b> Publica só o que criaste ou tens autorização para partilhar. Fã arte deve ser marcada como tal.</p>
    <p><b>2. Respeito.</b> Não é permitido ódio, assédio, ameaças, conteúdo ilegal ou que envolva menores de forma imprópria.</p>
    <p><b>3. Conteúdo sensível.</b> Nudez ou violência explícita têm de ser marcadas.</p>
    <p><b>4. Direitos.</b> Manténs os direitos sobre a tua arte e autorizas a Bédia a exibi-la.</p>
    <p><b>5. Avaliações.</b> Não é permitido criar contas falsas para votar.</p>
    <p><b>6. Vendas.</b> Aplicam-se as regras de “Compras e vendas”.</p>`,
  vendas: `<h2>Compras e vendas</h2>${DISCLAIMER()}
    <p><b>Para quem vende:</b> só podes vender obras tuas ou que tens autorização para vender. Tens de entregar o que anunciaste, pelo preço anunciado, e és responsável por impostos e obrigações legais da venda. Anúncios falsos levam à remoção da obra e da conta.</p>`,
  privacidade: `<h2>Privacidade</h2>
    <p>Guardamos o nome de utilizador, e-mail, bio, foto, obras, avaliações e comentários, para o site funcionar.</p>
    <p>Não vendemos dados. O e-mail de registo não é mostrado a outras pessoas.</p>
    <p>Se puseres uma obra à venda, o preço fica público e as coordenadas de pagamento e o contacto ficam visíveis para quem tiver conta.</p>
    <p>Podes apagar as tuas obras e a tua conta quando quiseres.</p>`,
  suporte: `<h2>Suporte</h2><p>Escreve para <a class="link" href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>.</p>`
};

/* ---------- cliques ---------- */
const actions = {
  skip: () => app.focus(),
  'admin-suspend': async (el) => {
    const on = el.dataset.on === '1', name = el.dataset.name;
    if (!await ask(on ? 'Suspender conta?' : 'Reativar conta?',
      on ? `${name} deixa de poder publicar e comentar, e as obras ficam escondidas.` : `${name} volta a poder usar o site.`,
      on ? 'Suspender' : 'Reativar')) return;
    must(on ? await sb.from('suspended').insert({ user_id: el.dataset.id })
            : await sb.from('suspended').delete().eq('user_id', el.dataset.id));
    toast(on ? 'Conta suspensa.' : 'Conta reativada.'); await route();
  },
  'admin-delete-user': async (el) => {
    const { id, name } = el.dataset;
    if (!await ask('Apagar esta conta?', `A conta ${name} e todas as obras serão apagadas. Não há como voltar atrás.`, 'Apagar conta')) return;
    await removeFolder(id);
    must(await sb.rpc('admin_delete_user', { target: id }));
    toast('Conta apagada.');
    if (location.hash === '#/admin') await route(); else location.hash = '#/admin';
  },
  'admin-dismiss': async (el) => {
    must(await sb.from('reports').delete().eq('post_id', el.dataset.post).eq('by_id', el.dataset.by));
    toast('Denúncia arquivada.'); await route();
  },
  'how-go': (el) => howGo(+el.dataset.i),
  'to-top': () => { const full = $('#readerRoot.reading-full'); (full || window).scrollTo({ top: 0, behavior: 'smooth' }); },
  'clear-history': (el) => { try { localStorage.removeItem(HISTORY); } catch (e) { /* sem armazenamento */ } el.closest('section').remove(); },
  close: (el) => el.closest('dialog').close(),
  login: () => openAuth('login'),
  'auth-mode': (el) => openAuth(el.dataset.mode),
  logout: async () => {
    if (!await ask('Sair da conta?', 'Tens a certeza que queres sair da tua conta?', 'Sim, sair')) return;
    $('#menuDialog').close();
    await sb.auth.signOut(); await loadSession(); location.hash = '#/'; await route();
  },
  publish: () => openPublish(),
  edit: (el) => openPublish(current, +el.dataset.step || 1),
  step: (el) => goStep(+el.dataset.step),
  next: () => goStep(step + 1),
  back: () => goStep(step - 1),
  'pick-kind': (el) => pickKind(el.dataset.kind),
  'chapter-up': (el) => moveChapter(+el.dataset.i, -1),
  'chapter-down': (el) => moveChapter(+el.dataset.i, 1),
  'chapter-remove': (el) => removeChapter(+el.dataset.i),
  eye: () => showPassword($('#password').type === 'password'),
  theme: () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'),
  menu: () => { paintMenu(); $('#menuDialog').showModal(); },
  'menu-go': (el) => { $('#menuDialog').close(); if (location.hash === el.dataset.hash) return route(); location.hash = el.dataset.hash; },
  'menu-login': () => { $('#menuDialog').close(); openAuth('login'); },
  'confirm-yes': () => $('#confirmDialog').close('yes'),
  'confirm-no': () => $('#confirmDialog').close(''),
  'crop-ok': () => finishCrop(true),
  'crop-cancel': () => finishCrop(false),
  'remove-avatar': () => { newAvatar = null; paintAvatarPreview(); },
  swatch: (el) => { newColor = el.dataset.color; paintSwatches(); paintAvatarPreview(); },
  zoom: (el) => setZoom(+el.dataset.d),
  buy: () => openBuy(),
  'buy-accept': () => showSale(),
  copy: () => copyLink(),
  legal: (el) => { $('#infoBody').innerHTML = LEGAL[el.dataset.doc]; $('#infoDialog').showModal(); },
  reload: () => location.reload(),
  fullscreen: (el) => {
    const on = $('#readerRoot').classList.toggle('reading-full');
    document.body.classList.toggle('no-scroll', on);
    el.textContent = on ? 'Sair do ecrã inteiro' : 'Ecrã inteiro';
    redraw && !$('#pages .zoomable') && redraw().catch(fail);
  },
  rate: (el) => rate(+el.dataset.n),
  unrate: () => rate(0),
  reply: (el) => {
    if (needLogin()) return;
    const c = comments.find(x => String(x.id) === el.dataset.id);
    replyTo = c.id;
    $('#replying').hidden = false;
    $('#replying').innerHTML = `A responder a <b>${esc(c.author?.handle)}</b> <button type="button" class="link" data-action="cancel-reply">Cancelar</button>`;
    $('#commentInput').focus();
  },
  'cancel-reply': () => { replyTo = null; $('#replying').hidden = true; },
  'del-comment': async (el) => {
    if (!await ask('Apagar comentário?', 'O comentário e as respostas serão apagados.', 'Apagar')) return;
    must(await sb.from('comments').delete().eq('id', el.dataset.id));
    await loadComments();
  },
  like: async (el) => {
    if (needLogin()) return;
    const id = current.id, on = !current.liked;
    el.disabled = true;
    const q = sb.from('likes');
    must(on ? await q.insert({ post_id: id, user_id: me.id }) : await q.delete().eq('post_id', id).eq('user_id', me.id));
    current.liked = on; current.like_count = Math.max(0, (current.like_count || 0) + (on ? 1 : -1));
    el.classList.toggle('on', on); $('#likeN').textContent = current.like_count; el.disabled = false;
  },
  answer: async (el) => {
    const ok = el.dataset.ok === '1', name = el.dataset.name;
    if (!await ask(ok ? 'Liberar leitura?' : 'Recusar este acesso?',
      ok ? `Confirma que @${name} já te pagou.` : `@${name} não vai poder ler a obra.`, ok ? 'Liberar' : 'Recusar')) return;
    must(await sb.rpc('answer_request', { p: el.dataset.post, buyer: el.dataset.buyer, approve: ok }));
    toast(ok ? `Leitura liberada para @${name}.` : 'Pedido recusado.'); await route();
  },
  'buy-request': async (el) => {
    el.disabled = true;
    const { error } = await sb.rpc('request_access', { p: current.id, n: '' });
    if (error) { el.disabled = false; throw error; }
    toast('Pedido enviado. Envia agora o comprovativo.'); await showSale(); await route();
  },
  save: async (el) => {
    if (needLogin()) return;
    const id = current.id, on = !saved.has(id);
    el.disabled = true;
    const q = sb.from('bookmarks');
    must(on ? await q.insert({ post_id: id, user_id: me.id }) : await q.delete().eq('post_id', id).eq('user_id', me.id));
    on ? saved.add(id) : saved.delete(id);
    el.classList.toggle('on', on); el.textContent = on ? 'Guardada' : 'Guardar'; el.disabled = false;
  },
  follow: async (el) => {
    if (needLogin()) return;
    const id = el.dataset.id, on = el.textContent === 'Seguir';
    el.disabled = true;
    const q = sb.from('follows');
    must(on ? await q.insert({ follower_id: me.id, followed_id: id }) : await q.delete().eq('follower_id', me.id).eq('followed_id', id));
    el.textContent = on ? 'A seguir' : 'Seguir'; el.classList.toggle('on', on); el.classList.remove('primary'); el.disabled = false;
  },
  share: () => openShare(),
  report: () => { if (needLogin()) return; $('#reportMsg').textContent = ''; $('#reportDialog').showModal(); },
  delete: async () => {
    const post = current;
    if (!await ask('Apagar obra?', `“${post.title}” e todo o conteúdo serão apagados.`, 'Apagar')) return;
    const gone = must(await sb.from('posts').delete().eq('id', post.id).select('id'));
    if (!gone.length) return toast('Não tens permissão para apagar esta obra.');
    await removeFolder(`${post.author_id}/${post.id}`).catch(console.error);
    saved.delete(post.id);
    toast('Obra apagada.'); location.hash = '#/';
  },
  'edit-profile': () => openProfile(),
  'delete-account': () => deleteAccount()
};

document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  if (el.tagName !== 'A') e.preventDefault();
  try { await actions[el.dataset.action]?.(el); }
  catch (err) { el.disabled = false; fail(err); }
});

$('#searchForm').onsubmit = (e) => {
  e.preventDefault();
  const q = $('#searchInput').value.trim();
  const hash = '#/explorar' + (q ? '?q=' + encodeURIComponent(q) : '');
  if (location.hash === hash) route(); else location.hash = hash;
};

window.addEventListener('hashchange', () => {
  if (!location.hash.startsWith('#/')) return;
  finishCrop(false);
  $$('dialog[open]').forEach(d => d.close());
  route();
});

/* Esc sai do ecrã inteiro; rodar o telemóvel redesenha o PDF */
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('dialog[open]') && $('#readerRoot.reading-full')) $('[data-action=fullscreen]').click();
});
let resizeTimer, lastWidth = window.innerWidth;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (window.innerWidth === lastWidth) return;
    lastWidth = window.innerWidth;
    if (redraw && $('#pages .sheet')) redraw().catch(fail);
  }, 300);
});

['menuDialog', 'infoDialog', 'shareDialog', 'buyDialog'].forEach(id => $('#' + id).addEventListener('click', (e) => {
  const d = e.currentTarget;
  if (e.target !== d) return;
  const r = d.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
}));

/* barra de progresso no leitor e botão de voltar ao topo */
function onScroll() {
  const full = $('#readerRoot.reading-full');
  const el = full || document.documentElement;
  const y = full ? full.scrollTop : window.scrollY;
  const max = el.scrollHeight - el.clientHeight;
  const bar = $('#readProgress');
  bar.hidden = !location.hash.startsWith('#/ler/');
  bar.style.width = `${max > 0 ? Math.min(100, y / max * 100) : 0}%`;
  $('.to-top').hidden = y < 700;
}
document.addEventListener('scroll', onScroll, { capture: true, passive: true });

/* no leitor, as setas do teclado mudam de capítulo (sem zoom) */
document.addEventListener('keydown', (e) => {
  if (!location.hash.startsWith('#/ler/') || zoom !== 1 || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if ($('dialog[open]') || e.target.closest?.('input,textarea,select')) return;
  const dir = { ArrowLeft: 'prev', ArrowRight: 'next' }[e.key];
  if (dir) $(`[data-nav=${dir}]`)?.click();
});

(async function init() {
  setTheme(document.documentElement.dataset.theme || 'light', false);
  if (sb) {
    sb.auth.onAuthStateChange((event) => { if (event === 'PASSWORD_RECOVERY') setTimeout(() => openAuth('newpass'), 0); });
    try { await loadSession(); } catch (e) { fail(e); }
    pollNews();
  }
  await route();
})();