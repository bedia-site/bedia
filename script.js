/* Bédia · lógica do site (Supabase) */
'use strict';

const SUPABASE_URL = 'https://xnrmfpuhktabeqlcraaw.supabase.co';
const SUPABASE_KEY = 'sb_publishable_u2dbIcCN2FqBLlvoutZslw_wEVlYGn8'; // chave pública
const SUPPORT_EMAIL = 'suporte@bedia.com';   // troca pelo teu e-mail real
const BUCKET = 'art';
const MIN_VOTES = 3, MIN_AVG = 4;            // igual ao supabase.sql
const PAGE = 20, MAX_PAGES = 80;
const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
const CATEGORIES = ['Mangá / Quadrinhos', 'Personagens Originais', 'Ilustração 2D', 'Esboços'];
const AUTHOR = 'author:profiles!posts_author_id_fkey(id,handle,color,avatar_url)';

const sb = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;

/* ---------- utilitários ---------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const app = $('#app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const must = (r) => { if (r.error) throw r.error; return r.data; };
const likeSafe = (s) => s.replace(/[\\%_]/g, '\\$&');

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
function fail(e) { console.error(e); toast('Algo correu mal. Verifica a ligação e tenta de novo.'); }

function avatar(u, size = '') {
  if (u?.avatar_url) return `<img class="avatar ${size}" src="${esc(u.avatar_url)}" alt="">`;
  const color = /^#[0-9a-f]{6}$/i.test(u?.color) ? u.color : '#e63b2e';
  return `<span class="avatar ${size}" style="background:${color}">${esc((u?.handle || '?')[0].toUpperCase())}</span>`;
}

function stars(p) {
  const avg = Number(p.rating_avg) || 0;
  const text = p.rating_count ? `${avg.toFixed(1)} (${p.rating_count})` : 'Sem votos';
  return `<span class="stars-view" aria-label="Avaliação: ${text}"><i style="--p:${avg * 20}%" aria-hidden="true">★★★★★</i>${text}</span>`;
}

function card(p, rank) {
  return `<article class="card">
    <a href="#/obra/${esc(p.id)}">
      <span class="cover ${p.nsfw ? 'blur' : ''}">
        <img src="${esc(p.thumb || p.images?.[0])}" alt="" loading="lazy">
        ${rank ? `<span class="rank">${rank}º</span>` : ''}
        ${p.featured && !rank ? '<span class="seal">★ Destaque</span>' : ''}
        <span class="tag">${p.nsfw ? 'Sensível · ' : ''}${p.images?.length || 1} pág.</span>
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

async function loadSession() {
  const { data: { session } } = await sb.auth.getSession();
  me = null; saved = new Set();
  if (session) {
    const id = session.user.id;
    me = must(await sb.from('profiles').select('*').eq('id', id).maybeSingle());
    if (me) saved = new Set(must(await sb.from('bookmarks').select('post_id').eq('user_id', id)).map(b => b.post_id));
  }
  await paintAccount();
}

async function paintAccount() {
  const box = $('#account');
  if (!me) { box.innerHTML = '<button class="btn" data-action="login">Entrar</button>'; return; }
  const { count } = await sb.from('notifications').select('id', { count: 'exact', head: true }).eq('to_id', me.id).eq('read', false);
  box.innerHTML = `
    <a class="icon" href="#/avisos" aria-label="Notificações" style="display:grid;place-items:center">🔔${count ? `<span class="badge">${count > 99 ? '99+' : count}</span>` : ''}</a>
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
  const views = { '': home, destaques: ranking, explorar: explore, seguindo: following, salvos: savedPage, obra: work, u: profile, avisos: notifications };
  const tab = name === '' ? 'home' : name;
  $$('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === tab));
  if (name !== 'explorar') $('#searchInput').value = '';
  const my = ++ticket;
  document.title = 'Bédia · Mangá e arte otaku';
  app.innerHTML = '<p class="muted">A carregar…</p>';
  window.scrollTo(0, 0);
  try {
    await (views[name] || home)(my, decodeURIComponent(arg), params);
  } catch (e) {
    if (my !== ticket) return;
    console.error(e);
    app.innerHTML = empty('Não foi possível carregar', 'Verifica a ligação. Se é a primeira vez, executa o ficheiro supabase.sql no Supabase.',
      '<button class="btn" data-action="reload">Tentar de novo</button>');
  }
}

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
async function home(my) {
  const [top, recent] = (await Promise.all([
    posts().eq('featured', true).eq('nsfw', false).order('rating_score', { ascending: false }).order('featured_at', { ascending: false }).limit(11),
    posts().order('created_at', { ascending: false }).limit(10)
  ])).map(must);
  if (my !== ticket) return;
  const [first, ...rest] = top;
  const hero = first ? `
    <section class="hero">
      <div>
        <span class="seal">★ Obra em destaque</span>
        <h1>${esc(first.title)}</h1>
        ${stars(first)}
        <p>${esc((first.description || 'Uma das obras mais bem avaliadas pela comunidade.').slice(0, 180))}</p>
        <a class="btn primary" href="#/obra/${esc(first.id)}">Ler agora</a>
      </div>
      <a class="cover" href="#/obra/${esc(first.id)}"><img src="${esc(first.thumb || first.images?.[0])}" alt="${esc(first.title)}"></a>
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
  app.innerHTML = `${hero}
    ${rest.length ? `<section><div class="head"><h2>Mais bem avaliadas</h2><a class="link" href="#/destaques">Ver ranking</a></div>
      <div class="rail">${rest.map(p => card(p)).join('')}</div></section>` : ''}
    <section><div class="head"><h2>Acabadas de chegar</h2><a class="link" href="#/explorar">Ver tudo</a></div>
      ${recent.length ? `<div class="grid">${recent.map(p => card(p)).join('')}</div>` : empty('Ainda não há obras', 'Sê o primeiro a publicar.')}
    </section>`;
}

async function ranking(my) {
  const rows = must(await posts().eq('featured', true).order('rating_score', { ascending: false }).order('rating_count', { ascending: false }).limit(50));
  if (my !== ticket) return;
  app.innerHTML = `<div class="head"><div><h2>★ Destaques</h2>
      <p class="muted">Entram aqui as obras com pelo menos ${MIN_VOTES} votos e média de ${MIN_AVG} estrelas ou mais.</p></div></div>
    ${rows.length ? `<div class="grid">${rows.map((p, i) => card(p, i + 1)).join('')}</div>`
      : empty('Ainda não há destaques', 'Avalia as obras de que gostas para as trazeres para aqui.', '<a class="btn primary" href="#/explorar">Explorar obras</a>')}`;
}

async function explore(my, _, params) {
  const q = params.get('q') || '';
  const cat = params.get('cat') || '';
  const sort = params.get('sort') || 'recent';
  $('#searchInput').value = q;
  const link = (patch) => {
    const p = new URLSearchParams({ q, cat, sort, ...patch });
    return '#/explorar?' + p;
  };
  app.innerHTML = `
    <div class="head"><h2>${q ? `Resultados para “${esc(q)}”` : 'Explorar'}</h2>
      <label class="muted">Ordenar <select id="sort">
        <option value="recent">Mais recentes</option><option value="rating">Melhor avaliadas</option><option value="talk">Mais comentadas</option>
      </select></label></div>
    <div class="chips">${['', ...CATEGORIES].map(c => `<a class="btn ${c === cat ? 'on' : ''}" href="${esc(link({ cat: c }))}">${esc(c || 'Todas')}</a>`).join('')}</div>
    <div id="results"></div>`;
  $('#sort').value = sort;
  $('#sort').onchange = (e) => { location.hash = link({ sort: e.target.value }); };
  const order = { recent: 'created_at', rating: 'rating_score', talk: 'comment_count' }[sort] || 'created_at';
  await list(my, $('#results'), () => {
    let query = posts();
    if (cat) query = query.eq('category', cat);
    if (q) query = query.ilike('search', `%${likeSafe(q.replace(/^[#@]/, '').toLowerCase())}%`);
    return query.order(order, { ascending: false });
  }, empty('Nada encontrado', 'Experimenta outra palavra ou categoria.'));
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
  const none = empty('Nada guardado', 'Carrega em “Guardar” numa obra para a leres depois.', '<a class="btn primary" href="#/explorar">Explorar</a>');
  if (!saved.size) { $('#results').innerHTML = none; return; }
  const ids = [...saved].slice(-200);
  await list(my, $('#results'), () => posts().in('id', ids).order('created_at', { ascending: false }), none);
}

/* ---------- página da obra ---------- */
let current = null, myStars = 0, replyTo = null, comments = [];

async function work(my, id) {
  const p = must(await posts().eq('id', id).maybeSingle());
  if (my !== ticket) return;
  if (!p) { app.innerHTML = empty('Obra não encontrada', 'Pode ter sido apagada.', '<a class="btn" href="#/">Voltar ao início</a>'); return; }
  const [mine, follow] = me ? (await Promise.all([
    sb.from('ratings').select('stars').eq('post_id', id).eq('user_id', me.id).maybeSingle(),
    sb.from('follows').select('followed_id').eq('follower_id', me.id).eq('followed_id', p.author_id).maybeSingle()
  ])).map(must) : [null, null];
  if (my !== ticket) return;
  current = p; myStars = mine?.stars || 0; replyTo = null;
  document.title = `${p.title} · Bédia`;
  const own = me?.id === p.author_id;
  app.innerHTML = `<div class="work">
    <div class="reader ${p.nsfw ? 'gate' : ''}" id="reader"></div>
    <aside>
      <div class="panel">
        <div class="row between">
          <a class="row" href="#/u/${encodeURIComponent(p.author?.handle || '')}">${avatar(p.author)}<b>${esc(p.author?.handle)}</b></a>
          ${own || !p.author ? '' : `<button class="btn ${follow ? 'on' : ''}" data-action="follow" data-id="${esc(p.author_id)}">${follow ? 'A seguir' : 'Seguir'}</button>`}
        </div>
        <h1>${esc(p.title)}</h1>
        <p class="muted">${esc(p.category)} · ${ago(p.created_at)}${p.edited_at ? ' · editada' : ''}</p>
        ${p.description ? `<p class="desc">${esc(p.description)}</p>` : ''}
        <p class="row tags">${(p.tags || []).map(t => `<a href="#/explorar?q=${encodeURIComponent(t)}">#${esc(t)}</a>`).join('')}</p>
        <div class="row" style="margin-top:14px">
          <button class="btn ${saved.has(p.id) ? 'on' : ''}" data-action="save">${saved.has(p.id) ? 'Guardada' : 'Guardar'}</button>
          <button class="btn" data-action="share">Partilhar</button>
          ${own ? '<button class="btn" data-action="edit">Editar</button><button class="btn danger" data-action="delete">Apagar</button>'
                : '<button class="link" data-action="report">Denunciar</button>'}
        </div>
      </div>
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
  paintReader(!p.nsfw);
  paintRating();
  $('#commentForm').onsubmit = sendComment;
  await loadComments();
}

function paintReader(show) {
  const box = $('#reader');
  box.classList.toggle('gate', !show);
  box.innerHTML = show
    ? `<button class="btn full" data-action="fullscreen">Ecrã inteiro</button>` +
      (current.images || []).map((src, i) => `<img src="${esc(src)}" alt="${esc(current.title)}, página ${i + 1}" ${i > 1 ? 'loading="lazy"' : ''}>`).join('')
    : '<p>Esta obra tem conteúdo sensível.</p><button class="btn" data-action="reveal">Mostrar</button>';
}

function paintRating() {
  const p = current, own = me?.id === p.author_id, avg = Number(p.rating_avg) || 0;
  const missing = MIN_VOTES - p.rating_count;
  const status = p.featured ? '<span class="seal">★ Está nos Destaques</span>'
    : missing > 0 ? `<p class="muted">Faltam ${missing} voto(s) para poder entrar nos Destaques.</p>`
    : `<p class="muted">Precisa de média ${MIN_AVG.toFixed(1)} para entrar nos Destaques.</p>`;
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
      ${me && (me.id === c.author_id || me.id === current.author_id) ? `<button class="link danger" data-action="del-comment" data-id="${esc(c.id)}">Apagar</button>` : ''}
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
        : `<button class="btn ${follow ? 'on' : 'primary'}" data-action="follow" data-id="${esc(u.id)}">${follow ? 'A seguir' : 'Seguir'}</button>`}</div>
    </section><div id="results"></div>`;
  await list(my, $('#results'), () => posts().eq('author_id', u.id).order('created_at', { ascending: false }),
    empty('Sem obras ainda', own ? 'Publica a tua primeira.' : 'Volta mais tarde.', own ? undefined : ''));
}

async function notifications(my) {
  if (!me) { app.innerHTML = empty('Notificações', 'Entra para as veres.', '<button class="btn primary" data-action="login">Entrar</button>'); return; }
  const rows = must(await sb.from('notifications')
    .select('*,from:profiles!notifications_from_id_fkey(handle,color,avatar_url),post:posts!notifications_post_id_fkey(title)')
    .eq('to_id', me.id).order('created_at', { ascending: false }).limit(60));
  if (my !== ticket) return;
  const text = { rating: 'avaliou', comment: 'comentou', reply: 'respondeu-te em', follow: 'começou a seguir-te', like: 'gostou de' };
  app.innerHTML = '<div class="head"><h2>Notificações</h2></div>' + (rows.length ? `<div class="panel">${rows.map(n => {
    const title = n.post ? `“${esc(n.post.title)}”` : '';
    const body = n.type === 'featured' ? `🎉 A tua obra ${title} entrou nos Destaques!`
      : `<b>${esc(n.from?.handle || 'Alguém')}</b> ${text[n.type] || 'interagiu com'} ${n.type === 'follow' ? '' : title}`;
    const to = n.post_id ? `#/obra/${esc(n.post_id)}` : `#/u/${encodeURIComponent(n.from?.handle || '')}`;
    return `<a class="notif ${n.read ? '' : 'new'}" href="${to}">${n.from ? avatar(n.from) : ''}<span>${body} <small class="muted">${ago(n.created_at)}</small></span></a>`;
  }).join('')}</div>` : empty('Tudo calmo', 'As estrelas e os comentários aparecem aqui.', ''));
  if (rows.some(n => !n.read)) {
    await sb.from('notifications').update({ read: true }).eq('to_id', me.id).eq('read', false);
    await paintAccount();
  }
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
  if (!d.open) d.showModal();
}

$('#authForm').onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target, msg = $('#authMsg'), button = $('#authSubmit');
  const email = f.email.value.trim().toLowerCase(), password = f.password.value, handle = f.handle.value.trim();
  const say = (t) => { msg.textContent = t; };
  const redirect = location.origin + location.pathname;
  if (['login', 'signup', 'forgot'].includes(authMode) && !/^\S+@\S+\.\S+$/.test(email)) return say('Escreve um e-mail válido.');
  if (['login', 'signup', 'newpass'].includes(authMode) && password.length < 6) return say('A senha precisa de 6 caracteres ou mais.');
  if (authMode === 'signup' && !/^[A-Za-z0-9_.]{3,20}$/.test(handle)) return say('Nome: 3 a 20 letras sem acentos, números, _ ou .');
  button.disabled = true; say('');
  try {
    if (authMode === 'login') {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) {
        if (/confirm/i.test(error.message)) { pendingEmail = email; openAuth('code', 'Confirma primeiro o e-mail: usa o link ou o código que recebeste.'); }
        else say('E-mail ou senha incorretos.');
      } else await enter();
    } else if (authMode === 'signup') {
      if (!must(await sb.rpc('handle_free', { h: handle }))) return say('Esse nome já está em uso.');
      const colors = ['#e63b2e', '#2746c7', '#0f8a6a', '#8b3fd1'];
      const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: redirect, data: { handle, color: colors[handle.length % colors.length] } } });
      if (error) return say(/already|registered/i.test(error.message) ? 'Esse e-mail já tem conta.' : 'Não foi possível criar a conta. Tenta mais tarde.');
      if (data.session) await enter();
      else { pendingEmail = email; openAuth('code', 'Enviámos um e-mail. Abre o link ou escreve aqui o código.'); }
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

/* ---------- publicar ---------- */
let draft = [], editing = null, busy = false;
$('#publishForm').category.innerHTML = CATEGORIES.map(c => `<option>${esc(c)}</option>`).join('');

function openPublish(post = null) {
  if (needLogin()) return;
  if (busy) { $('#publishDialog').showModal(); return; }
  const f = $('#publishForm'); f.reset();
  editing = post; draft = [];
  $('#publishTitle').textContent = post ? 'Editar obra' : 'Nova obra';
  $('#publishSubmit').textContent = post ? 'Guardar alterações' : 'Publicar';
  $('#filesBox').hidden = $('#termsBox').hidden = !!post;
  $('#publishMsg').textContent = '';
  if (post) {
    f.elements.title.value = post.title; f.category.value = post.category; f.description.value = post.description || '';
    f.tags.value = (post.tags || []).join(', '); f.nsfw.checked = !!post.nsfw;
  }
  paintThumbs();
  $('#publishDialog').showModal();
}

function paintThumbs() {
  $('#thumbs').innerHTML = draft.map((src, i) => `<div class="thumb"><img src="${src}" alt="Página ${i + 1}">
    <div><button type="button" data-action="cover" data-i="${i}" aria-label="Usar como capa">${i ? '☆' : '★'}</button>
    <button type="button" data-action="remove-page" data-i="${i}" aria-label="Remover página">×</button></div></div>`).join('');
}

/* reduz uma imagem ou canvas para JPEG */
function toJpeg(source, max) {
  const scale = Math.min(1, max / Math.max(source.width, source.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(source.width * scale));
  c.height = Math.max(1, Math.round(source.height * scale));
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(source, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.84);
}
const loadImage = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

async function imageFile(file, max) {
  const url = URL.createObjectURL(file);
  try { return toJpeg(await loadImage(url), max); } finally { URL.revokeObjectURL(url); }
}

let pdfLib;
function loadPdf() {
  return pdfLib ||= new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = PDFJS + 'pdf.min.js';
    s.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js'; ok(window.pdfjsLib); };
    s.onerror = () => { pdfLib = null; no(new Error('pdf')); };
    document.head.append(s);
  });
}

async function addFiles(files) {
  if (busy) return;
  const msg = $('#publishMsg'), button = $('#publishSubmit');
  busy = true; button.disabled = true; msg.textContent = 'A preparar as páginas…';
  const problems = [];
  for (const file of files) {
    if (draft.length >= MAX_PAGES) { problems.push(`Só cabem ${MAX_PAGES} páginas.`); break; }
    try {
      const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
      if (file.size > (isPdf ? 50 : 20) * 1048576) { problems.push(`${file.name} é grande demais.`); continue; }
      if (!isPdf) { draft.push(await imageFile(file, 1600)); continue; }
      const pdf = await (await loadPdf()).getDocument({ data: await file.arrayBuffer() }).promise;
      for (let n = 1; n <= pdf.numPages && draft.length < MAX_PAGES; n++) {
        msg.textContent = `A ler o PDF: página ${n} de ${pdf.numPages}`;
        const page = await pdf.getPage(n);
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: Math.min(2, 1400 / Math.max(base.width, base.height)) });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width; canvas.height = viewport.height;
        await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
        draft.push(toJpeg(canvas, 1400));
      }
      pdf.destroy();
    } catch (e) { console.error(e); problems.push(`Não consegui ler ${file.name}.`); }
    paintThumbs();
  }
  paintThumbs();
  busy = false; button.disabled = false; msg.textContent = problems.join(' ');
}

const pathOf = (url) => {
  const m = String(url || '').split(`/object/public/${BUCKET}/`)[1];
  return m ? decodeURIComponent(m.split('?')[0]) : null;
};
async function upload(path, dataUrl) {
  const blob = await (await fetch(dataUrl)).blob();
  must(await sb.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }));
  return sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

$('#publishForm').onsubmit = async (e) => {
  e.preventDefault();
  if (busy) return;
  const f = e.target, msg = $('#publishMsg'), button = $('#publishSubmit');
  const meta = {
    title: f.elements.title.value.trim(), category: f.category.value, description: f.description.value.trim(), nsfw: f.nsfw.checked,
    tags: [...new Set(f.tags.value.split(',').map(t => t.trim().replace(/^#/, '').toLowerCase()).filter(Boolean))].slice(0, 8)
  };
  if (!meta.title) return msg.textContent = 'Falta o título.';
  if (!editing && !draft.length) return msg.textContent = 'Escolhe pelo menos uma página.';
  if (!editing && !f.terms.checked) return msg.textContent = 'Tens de aceitar os Termos.';
  busy = true; button.disabled = true;
  const done = [];
  try {
    let id = editing?.id;
    if (editing) {
      must(await sb.from('posts').update({ ...meta, edited_at: new Date().toISOString() }).eq('id', id));
    } else {
      id = crypto.randomUUID();
      const base = `${me.id}/${id}`, images = [];
      for (let i = 0; i < draft.length; i++) {
        msg.textContent = `A enviar página ${i + 1} de ${draft.length}…`;
        images.push(await upload(`${base}/${i}.jpg`, draft[i]));
        done.push(`${base}/${i}.jpg`);
      }
      const thumb = await upload(`${base}/thumb.jpg`, toJpeg(await loadImage(draft[0]), 600));
      done.push(`${base}/thumb.jpg`);
      must(await sb.from('posts').insert({ id, author_id: me.id, ...meta, images, thumb }));
    }
    $('#publishDialog').close();
    toast(editing ? 'Obra atualizada.' : 'Obra publicada!');
    draft = [];
    if (location.hash === `#/obra/${id}`) await route(); else location.hash = `#/obra/${id}`;
  } catch (err) {
    console.error(err);
    if (done.length) await sb.storage.from(BUCKET).remove(done);
    msg.textContent = 'Não foi possível guardar. Verifica a ligação e tenta de novo.';
  }
  busy = false; button.disabled = false;
};

$('#files').onchange = (e) => { const files = [...e.target.files]; e.target.value = ''; addFiles(files); };
const drop = $('#drop');
['dragover', 'dragleave', 'drop'].forEach(type => drop.addEventListener(type, (e) => {
  e.preventDefault();
  drop.classList.toggle('over', type === 'dragover');
  if (type === 'drop') addFiles([...e.dataTransfer.files]);
}));

/* ---------- editar perfil e denúncias ---------- */
function openProfile() {
  const f = $('#profileForm'); f.reset();
  f.color.value = /^#[0-9a-f]{6}$/i.test(me.color) ? me.color : '#e63b2e';
  f.bio.value = me.bio || ''; f.link.value = me.link || '';
  $('#profileMsg').textContent = '';
  $('#profileDialog').showModal();
}

$('#profileForm').onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target, button = $('button', f), msg = $('#profileMsg');
  const link = f.link.value.trim();
  if (link && !/^https?:\/\//i.test(link)) return msg.textContent = 'O link tem de começar por https://';
  button.disabled = true;
  try {
    const patch = { bio: f.bio.value.trim(), link, color: f.color.value };
    const file = f.avatar.files[0];
    if (file) patch.avatar_url = await upload(`${me.id}/avatar-${Date.now()}.jpg`, await imageFile(file, 400));
    else if (f.noAvatar.checked) patch.avatar_url = null;
    must(await sb.from('profiles').update(patch).eq('id', me.id));
    if ('avatar_url' in patch && pathOf(me.avatar_url)) await sb.storage.from(BUCKET).remove([pathOf(me.avatar_url)]);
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
  if (!confirm('Apagar a tua conta, obras e comentários? Não há como voltar atrás.')) return;
  const bucket = sb.storage.from(BUCKET), paths = [];
  const walk = async (dir) => {
    for (const f of must(await bucket.list(dir, { limit: 1000 }))) {
      if (f.id) paths.push(`${dir}/${f.name}`); else await walk(`${dir}/${f.name}`);
    }
  };
  await walk(me.id);
  for (let i = 0; i < paths.length; i += 100) must(await bucket.remove(paths.slice(i, i + 100)));
  must(await sb.rpc('delete_me'));
  await sb.auth.signOut({ scope: 'local' });
  $('#profileDialog').close();
  await loadSession(); location.hash = '#/'; await route(); toast('Conta apagada.');
}

const LEGAL = {
  termos: `<h2>Termos de Uso</h2>
    <p><b>1. A tua arte é tua.</b> Publica só o que criaste ou tens autorização para partilhar.</p>
    <p><b>2. Respeito.</b> Não é permitido ódio, assédio, ameaças, conteúdo ilegal ou que envolva menores de forma imprópria.</p>
    <p><b>3. Conteúdo sensível.</b> Nudez ou violência explícita têm de ser marcadas.</p>
    <p><b>4. Direitos.</b> Manténs os direitos sobre a tua arte e autorizas o Bédia a exibi-la.</p>
    <p><b>5. Avaliações.</b> Não é permitido criar contas falsas para votar.</p>`,
  privacidade: `<h2>Privacidade</h2>
    <p>Guardamos o nome de utilizador, e-mail, bio, foto, obras, avaliações e comentários, para o site funcionar.</p>
    <p>Não vendemos dados. O e-mail não é mostrado a outras pessoas.</p>
    <p>Podes apagar as tuas obras e a tua conta quando quiseres.</p>`,
  suporte: `<h2>Suporte</h2><p>Escreve para <a class="link" href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>.</p>`
};

/* ---------- cliques ---------- */
const actions = {
  skip: () => app.focus(),
  close: (el) => el.closest('dialog').close(),
  login: () => openAuth('login'),
  'auth-mode': (el) => openAuth(el.dataset.mode),
  logout: async () => { await sb.auth.signOut(); await loadSession(); location.hash = '#/'; await route(); },
  publish: () => openPublish(),
  edit: () => openPublish(current),
  cover: (el) => { if (busy) return; draft.unshift(...draft.splice(+el.dataset.i, 1)); paintThumbs(); },
  'remove-page': (el) => { if (busy) return; draft.splice(+el.dataset.i, 1); paintThumbs(); },
  legal: (el) => { $('#infoBody').innerHTML = LEGAL[el.dataset.doc]; $('#infoDialog').showModal(); },
  reload: () => location.reload(),
  reveal: () => paintReader(true),
  fullscreen: () => document.fullscreenElement ? document.exitFullscreen() : $('#reader').requestFullscreen?.(),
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
    if (!confirm('Apagar este comentário?')) return;
    must(await sb.from('comments').delete().eq('id', el.dataset.id));
    await loadComments();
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
  share: async () => {
    const data = { title: current.title, url: location.href };
    try {
      if (navigator.share) await navigator.share(data);
      else { await navigator.clipboard.writeText(data.url); toast('Link copiado.'); }
    } catch (e) { /* partilha cancelada */ }
  },
  report: () => { if (needLogin()) return; $('#reportMsg').textContent = ''; $('#reportDialog').showModal(); },
  delete: async () => {
    if (!confirm(`Apagar “${current.title}”?`)) return;
    const paths = [...(current.images || []), current.thumb].map(pathOf).filter(Boolean);
    must(await sb.from('posts').delete().eq('id', current.id));
    if (paths.length) await sb.storage.from(BUCKET).remove(paths);
    saved.delete(current.id);
    toast('Obra apagada.'); location.hash = '#/';
  },
  'edit-profile': () => openProfile(),
  'delete-account': () => deleteAccount()
};

document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  e.preventDefault();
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
  $$('dialog[open]').forEach(d => d.close());
  route();
});

(async function init() {
  if (sb) {
    sb.auth.onAuthStateChange((event) => { if (event === 'PASSWORD_RECOVERY') setTimeout(() => openAuth('newpass'), 0); });
    try { await loadSession(); } catch (e) { fail(e); }
  }
  await route();
})();