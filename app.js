import { Viewer } from './viewer.js?v=26';
import { paintList } from './paint.js?v=10';
import { itemPrice, canPrice, keyScrap, long, brief } from './prices.js?v=24';

const IMG = 'https://tf2content.loadout.tf/materials/';
const CLASS = ['Scout', 'Soldier', 'Pyro', 'Demoman', 'Heavy', 'Engineer', 'Medic', 'Sniper', 'Spy'];
const FILE = ['scout', 'soldier', 'pyro', 'demo', 'heavy', 'engineer', 'medic', 'sniper', 'spy'];
const KEY = ['scout', 'soldier', 'pyro', 'demoman', 'heavy', 'engineer', 'medic', 'sniper', 'spy'];
const SLOTS = ['primary', 'secondary', 'melee', 'c1', 'c2', 'c3'], LABEL = ['Primary', 'Secondary', 'Melee', 'Cosmetic 1', 'Cosmetic 2', 'Cosmetic 3'];
const PAINTS = `A Color Similar to Slate,2F4F4F|A Deep Commitment to Purple,7D4071|A Distinctive Lack of Hue,141414|A Mann's Mint,BCDDB3|After Eight,2D2D24|Aged Moustache Grey,7E7E7E|An Extraordinary Abundance of Tinge,E6E6E6|Australium Gold,E7B53B|Color No. 216-190-216,D8BED8|Dark Salmon Injustice,E9967A|Drably Olive,808000|Indubitably Green,729E42|Mann Co. Orange,CF7336|Muskelmannbraun,A57545|Noble Hatter's Violet,51384A|Peculiarly Drab Tincture,C5AF91|Pink as Hell,FF69B4|Radigan Conagher Brown,694D3A|The Bitter Taste of Defeat and Lime,32CD32|The Color of a Gentlemann's Business Pants,F0E68C|Ye Olde Rustic Colour,7C6C57|Zepheniah's Greed,424F3B|An Air of Debonair,654740,28394D|Balaclavas Are Forever,3B1F23,18233D|Cream Spirit,C36C2D,B88035|Operator's Overalls,483838,384248|Team Spirit,B8383B,5885A2|The Value of Teamwork,803020,256D8D|Waterlogged Lab Coat,A89A8C,839FA3`.split('|').map(p => p.split(','));
const AREAS = [['Hats', ['hat', 'whole_head', 'pyro_head_replacement', 'demo_head_replacement']], ['Face', ['face', 'glasses', 'beard', 'lenses', 'head_skin', 'ears', 'soldier_cigar', 'medic_pipe']],
  ['Outfits', ['shirt', 'spy_coat', 'soldier_coat', 'sniper_vest', 'sleeves', 'arms', 'zombie_body', 'arm_tattoos', 'demoman_collar', 'necklace', 'left_shoulder', 'right_shoulder']],
  ['Back', ['back', 'medigun_backpack', 'scout_backpack', 'sniper_quiver', 'pyro_wings']], ['Legs', ['pants', 'feet', 'scout_pants', 'soldier_legs', 'sniper_legs']], ['Medals', ['medal']]];
const CLASH = { glasses: ['face', 'lenses'], whole_head: ['hat', 'face', 'glasses'] };

const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('fr.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('fr.' + k, JSON.stringify(v)); } catch {} } };
const FILTERS = [
  ['ev', 'Event', () => [['h', 'Halloween'], ['w', 'Smissmas'], ['s', 'Summer']]],
  ['gr', 'Rarity', () => [['r', 'Mercenary'], ['m', 'Commando'], ['l', 'Assassin'], ['a', 'Elite']]],
  ['yr', 'Year added', () => [...new Set(items.map(g => g.y).filter(Boolean))].sort((a, b) => b - a).map(y => [y, `20${y}`])],
  ['fits', 'Other', () => [[1, 'Works with my outfit']]], ['paint', '', () => [[1, 'Paintable']]], ['styles', '', () => [[1, 'Has styles']]], ['spooky', '', () => [[1, 'Halloween-only']]],
];
let showPrices = store.get('prices', false), rate = store.get('rate', 2.49);
let filt = {}, spooky = store.get('halloween', false);
const isSpooky = g => !!g.h; // only items the game restricts to Halloween and full moons
const allowed = g => spooky || !isSpooky(g);
function setSpooky(on) { spooky = on; store.set('halloween', on); if (!on) delete filt.spooky; }
// one-class, multi-class and all-class items: each switches on or off, for the lists and the dice
const KINDS = () => [['one', `${CLASS[st.cls]} only`], ['some', 'Multi-class'], ['all', 'All-class']];
const kindOf = g => { const c = Object.keys(g.c).length; return c === 1 ? 'one' : c === 9 ? 'all' : 'some'; };
let kinds = { one: true, some: true, all: true, ...store.get('kinds', {}) };
function setKind(k, on) {
  if (!on && !Object.entries(kinds).some(([x, v]) => v && x !== k)) { toast('Keep at least one of these on'); return; }
  kinds = { ...kinds, [k]: on }; store.set('kinds', kinds);
}
const allKinds = () => { kinds = { one: true, some: true, all: true }; store.set('kinds', kinds); };
const kindBox = () => `<h3>Cosmetics to include</h3><div class="styles kinds">${KINDS().map(([k, l]) => `<button class="chip" data-kind="${k}" aria-pressed="${kinds[k]}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${kinds[k] ? 'm5 12 5 5 9-10' : 'M12 6v12M6 12h12'}"/></svg>${esc(l)}</button>`).join('')}</div>`;
const spookyBox = () => `<label class="check"><input type="checkbox" data-hw ${spooky ? 'checked' : ''}><span>Include Halloween-only items<small>The game only shows these at Halloween or a full moon. The dice never picks them.</small></span></label>`;
const passes = (g, n) => {
  return kinds[kindOf(g)] && (!filt.ev || g.v === filt.ev) && (!filt.gr || g.g === filt.gr) && (!filt.yr || g.y === filt.yr)
    && (!filt.paint || g.p) && (!filt.styles || g.st.length > 1) && (!filt.spooky || g.h)
    && (!filt.fits || fit().on.every((w, k) => !w || k < 3 || k === n || w.id === g.id || !clash(byId.get(w.id), g)));
};
const active = () => FILTERS.flatMap(([k, , opts]) => { const o = filt[k] && opts().find(o => o[0] === filt[k]); return o ? [[k, o[1]]] : []; }).concat(KINDS().filter(([k]) => !kinds[k]).map(([k, l]) => ['kind-' + k, `No ${l === 'Multi-class' || l === 'All-class' ? l.toLowerCase() : l}`]));
const $ = q => document.querySelector(q), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const fresh = () => ({ cls: 0, team: 0, fits: CLASS.map(() => ({ held: 2, on: [null, null, null, null, null, null] })) });

let items = [], byId = new Map(), st = fresh(), past = [], view = null, viewer, opener;
const fit = () => st.fits[st.cls];
const slotOf = (g, c = st.cls) => { const v = g.c[c]; return typeof v === 'string' ? v : g.s; };
const kind = n => n < 3 ? SLOTS[n] : 'cosmetic';
const clash = (a, b) => a.e.some(x => b.e.some(y => x === y || CLASH[x]?.includes(y) || CLASH[y]?.includes(x)));
const short = n => n.replace(/^The /, '');
const icon = s => IMG + encodeURI(s.img) + '.png';
const look = w => { const g = byId.get(w.id); return [g, g.st[w.s] || g.st[0]]; };

/* ---------- state ---------- */
function change(fn, said) {
  past.push(JSON.stringify(st)); if (past.length > 60) past.shift();
  fn(); commit(); if (said) toast(said, 'Undo', undo);
}
function undo() { if (!past.length) return; st = JSON.parse(past.pop()); commit(); if (view) (view.kind === 'item' && !fit().on[view.n] ? closeSheet : view.kind === 'pick' ? () => { worn(); refreshPicks(); } : redraw)(); toast(''); }
function commit() { store.set('state', st); draw(); render3d(); }
function code() { const f = fit(); return `${KEY[st.cls]}-${st.team ? 'blu' : 'red'}-${f.held}-` + f.on.map(w => w ? [w.id, w.s, w.wp ? `w${w.wp.paint}_${w.wp.wear}_${w.wp.seed}` : w.p ?? ''].join('.') : '').join('-'); }
function decode(h) {
  const [c, t, held, ...on] = h.replace(/^#/, '').split('-'), cls = KEY.indexOf(c); if (cls < 0 || on.length !== 6) return false;
  st.cls = cls; st.team = t === 'blu' ? 1 : 0;
  st.fits[cls] = { held: [0, 1, 2].includes(+held) ? +held : 2, on: on.map((x, n) => { const [id, s, p] = x.split('.'), g = byId.get(id); return g && g.c[cls] && slotOf(g, cls) === kind(n) ? { id, s: g.st[+s] ? +s : 0, ...(p && PAINTS[+p] ? { p: +p } : {}), ...(g.wp && /^w\d+_[0-4]_\d+$/.test(p) ? { wp: Object.fromEntries(p.slice(1).split('_').map((x, k) => [['paint', 'wear', 'seed'][k], +x])) } : {}) } : null; }) };
  return true;
}
function wear(n, g) {
  const f = fit(), out = [], was = n > 2 && f.on[n];
  change(() => {
    if (n > 2) f.on.forEach((w, k) => { if (w && k > 2 && k !== n && (w.id === g.id || clash(byId.get(w.id), g))) { if (w.id !== g.id) out.push(short(byId.get(w.id).n)); f.on[k] = null; } });
    f.on[n] = { id: g.id, s: 0 }; if (n < 3 && !g.w) f.held = n;
  });
  if (was && !out.length) toast(`Swapped out ${short(byId.get(was.id).n)}`, 'Undo', undo);
  if (out.length) toast(`Took off ${out.join(' and ')}, which can't be worn with this`, 'Undo', undo);
}
const WEAR = ['Factory New', 'Minimal Wear', 'Field-Tested', 'Well-Worn', 'Battle Scarred'];
let war = [];
const warName = w => war.find(p => p[0] === w?.wp?.paint)?.[1];
const canPaint = () => fit().on.flatMap((w, n) => w && (byId.get(w.id).p || byId.get(w.id).wp) ? [n] : []);
const css = p => p[2] ? `linear-gradient(90deg,#${p[1]} 50%,#${p[2]} 50%)` : '#' + p[1];
const paints = w => `<div class="paints"><button class="paint no" data-paint="" aria-label="No paint" aria-pressed="${w.p == null}"></button>${PAINTS.map((p, k) => `<button class="paint" data-paint="${k}" aria-label="${esc(p[0])}" aria-pressed="${w.p === k}" style="background:${css(p)}"></button>`).join('')}</div>`;
const warTile = (p, w) => `<button class="item war" data-war="${p[0]}" aria-pressed="${w.wp?.paint === p[0]}">${p[2] ? `<img src="https://steamcommunity-a.akamaihd.net/economy/image/${esc(p[2])}/128fx128f" alt="" loading="lazy" width="84" height="64">` : ''}<span>${esc(p[1])}</span></button>`;
const warTop = w => w.wp ? `<h3>${esc(warName(w) || '')} <span>${WEAR[w.wp.wear]}</span></h3><div class="chips flush">${WEAR.map((n, k) => chip(n, w.wp.wear === k, `data-wear="${k}"`)).join('')}</div><div class="row"><button class="btn" data-shuffle>Shuffle pattern</button><button class="btn" data-nowar>Remove</button></div>` : '<h3>War paint</h3>';
const warPanel = w => `<div id="wartop">${warTop(w)}</div><div class="find"><input id="wq" type="search" placeholder="Search war paints" aria-label="Search war paints" autocomplete="off" enterkeyhint="search"></div><div class="grid wide3" id="wars">${war.map(p => warTile(p, w)).join('')}</div>`;
const takeOff = n => { const g = byId.get(fit().on[n].id); change(() => { fit().on[n] = null; }, `Removed ${short(g.n)}`); };

/* ---------- 3D ---------- */
function path(g, s) {
  const pc = (st.team ? s.pb : s.pr) || s.pc, raw = pc ? pc[KEY[st.cls]] || pc.basename || s.m : s.m;
  return raw ? raw.replace(/%s/g, FILE[st.cls]) : '';
}
function render3d() {
  const f = fit(), bodygroups = {}, pieces = []; let pose = 'MELEE';
  const held = f.on[f.held];
  if (held) { const g = byId.get(held.id); pose = g.a && g.a !== 'FORCE_NOT_USED' ? g.a : slotOf(g).toUpperCase(); }
  f.on.forEach((w, n) => {
    if (!w) return; const [g, s] = look(w); if (n < 3 && !g.w && n !== f.held && !s.x) return;
    const p = PAINTS[w.p], base = { name: short(g.n), paint: g.p && p ? '#' + (p[st.team + 1] || p[1]) : s.t?.[st.team], skin: st.team ? s.b ?? 1 : s.r ?? 0, // the game assumes BLU is skin 1
      override: s.mo };
    const main = path(g, s), shown = n > 2 || g.w || n === f.held;
    if (main && shown) pieces.push({ ...base, key: n + 'm', path: main, wp: g.wp ? w.wp : undefined, weapon: w.id, held: n === f.held });
    if (s.x && (shown || !/fob_/i.test(JSON.stringify(s.x)))) pieces.push({ ...base, key: n + 'x', path: (typeof s.x === 'string' ? s.x : Object.values(s.x)[0]).replace(/%s/g, FILE[st.cls]), override: undefined });
    if (s.am && shown) for (const [k, a] of Object.entries(typeof s.am === 'string' ? { a: s.am } : s.am)) { const q = typeof a === 'string' ? a : a?.model; if (q) pieces.push({ ...base, key: n + 'a' + k, path: q, override: undefined }); }
    if (shown) for (const [k, v] of Object.entries(s.bg || {})) bodygroups[k.toLowerCase()] = +v;
  });
  viewer?.show({ cls: st.cls, team: st.team, pose, bodygroups, pieces });
}

/* ---------- screen ---------- */
const hanger = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6v12M6 12h12"/></svg>';
const desk = matchMedia('(min-width:760px) and (min-height:521px)'); // room for a full side panel
function deskPanel() {
  const f = fit(), row = (w, n) => {
    if (st.cls === 8 && !n) return '';
    if (!w) return `<div class="lrow"><button class="slot empty" data-n="${n}"><span>${hanger}</span><em>Add ${n < 3 ? 'a ' + LABEL[n].toLowerCase() + ' weapon' : 'a cosmetic'}</em></button></div>`;
    const [g, s] = look(w), p = g.p && PAINTS[w.p], h = n < 3 && n === f.held && !g.w, note = w.wp && g.wp ? `${warName(w) || 'War paint'}, ${WEAR[w.wp.wear]}` : p ? p[0] : g.st.length > 1 && s.n ? s.n : h ? 'In hand' : LABEL[n].replace(/ \d/, '');
    return `<div class="lrow"><button class="slot${h ? ' held' : ''}" data-n="${n}"><span><img src="${esc(icon(s))}" alt=""></span><em>${esc(short(g.n))}<small>${p ? `<i style="background:${css(p)}"></i>` : ''}${esc(note)}</small></em>${showPrices ? `<b class="cost" data-cost="${n}"></b>` : ''}</button><button class="round flat" data-lk="${n}" aria-pressed="${!!w.l}" title="${w.l ? 'Unlock' : 'Lock for random outfits'}" aria-label="${w.l ? 'Unlock' : 'Lock'} ${esc(short(g.n))}">${lockIcon(w.l)}</button></div>`;
  };
  return `<h2>Loadout</h2><h3>Weapons</h3>${f.on.slice(0, 3).map(row).join('')}<h3>Cosmetics</h3>${f.on.slice(3).map((w, k) => row(w, k + 3)).join('')}
    <div class="quick"><button class="btn" data-do="bill">Price</button><button class="btn" data-do="photo">Photo</button><button class="btn" data-do="share">Share</button><button class="btn" data-do="save">Save</button><button class="btn" data-do="saved">Saved loadouts</button></div>
    <p class="keys"><span><kbd>R</kbd> random cosmetics</span><span><kbd>T</kbd> team</span><span><kbd>F</kbd> face</span><span><kbd>P</kbd> paint</span><span><kbd>/</kbd> search</span><span><kbd>Ctrl Z</kbd> undo</span></p>`;
}
function draw() {
  document.body.dataset.team = st.team; $('meta[name=theme-color]').content = st.team ? '#47718f' : '#a63a35';
  $('#class-name').textContent = CLASS[st.cls]; $('#undo').disabled = !past.length;
  document.querySelectorAll('#team button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.t === st.team));
  const f = fit();
  $('#dock').innerHTML = desk.matches ? deskPanel() : f.on.map((w, n) => {
    if (st.cls === 8 && !n) return ''; // Spy has no primary
    if (!w) return `<button class="slot empty" data-n="${n}" aria-label="Add ${LABEL[n].toLowerCase()}"><span>${hanger}</span><em>${LABEL[n]}</em></button>`;
    const [g, s] = look(w), h = n < 3 && n === f.held && !g.w;
    return `<button class="slot${h ? ' held' : ''}" data-n="${n}" aria-label="${esc(LABEL[n] + ': ' + g.n + (h ? ', in hand' : '') + (w.l ? ', locked' : ''))}"><span>${w.l ? `<u>${lockIcon(true)}</u>` : ''}<img src="${esc(icon(s))}" alt="" loading="lazy">${PAINTS[w.p] && g.p ? `<i style="background:${css(PAINTS[w.p])}"></i>` : ''}</span><em>${esc(short(g.n))}</em></button>`;
  }).join('');
  drawTotal();
}
let timer;
function toast(text, act, fn, ms = 5000) {
  clearTimeout(timer); const t = $('#toast'); t.innerHTML = ''; if (!text) return;
  const d = document.createElement('div'), s = document.createElement('span'); s.textContent = text; d.append(s);
  if (act) { const b = document.createElement('button'); b.textContent = act; b.onclick = fn; d.append(b); }
  t.append(d); timer = setTimeout(() => { t.innerHTML = ''; }, ms);
}
/* ---------- prices ---------- */
async function priceUp() { // every equipped item, then its paint
  const key = await keyScrap(), rows = await Promise.all(fit().on.map(async (w, n) => {
    if (!w || (st.cls === 8 && !n)) return null; const [g, s] = look(w), [item, can] = await Promise.all([itemPrice(g, w), g.p && w.p != null ? canPrice(w.p) : null]);
    return { n, name: short(g.n), img: icon(s), item, can, paint: g.p && w.p != null ? PAINTS[w.p][0] : '', war: w.wp && g.wp ? `${warName(w) || 'War paint'}, ${WEAR[w.wp.wear]}` : '', link: !item || item.free ? '' : w.wp && g.wp ? 'https://steamcommunity.com/market/listings/440/' + encodeURIComponent(item.name) : `https://backpack.tf/stats/${item.grade || 'Unique'}/${encodeURIComponent(item.grade ? item.name.replace(item.grade + ' ', '') : item.name)}/Tradable/Craftable` };
  }));
  const list = rows.filter(Boolean); return { key, list, total: list.reduce((t, x) => t + (x.item?.scrap || 0) + (x.can?.scrap || 0), 0), missing: list.filter(x => !x.item || (x.paint && !x.can)).length };
}
let bill = 0;
async function drawTotal() {
  const b = $('#total'); b.hidden = !showPrices; if (!showPrices) return; const turn = ++bill; b.classList.add('wait'); if (!b.textContent) b.textContent = 'Pricing...';
  try { const p = await priceUp(); if (turn !== bill) return; b.textContent = long(p.total, p.key) + (p.missing ? ' +' : ''); for (const x of p.list) { const c = $(`[data-cost="${x.n}"]`); if (c) c.textContent = x.item ? x.item.free ? 'Free' : brief(x.item.scrap + (x.can?.scrap || 0), p.key) : 'No price'; } b.setAttribute('aria-label', `Loadout price ${b.textContent}. Show details`); } catch { if (turn === bill) b.textContent = 'Prices unavailable'; }
  if (turn === bill) b.classList.remove('wait');
}
async function drawBill() {
  const v = view, box = () => view === v && $('#bill'); let p; try { p = await priceUp(); } catch { if (box()) box().innerHTML = '<div class="none">Couldn\u2019t load prices.<br><button class="btn" data-reprice>Try again</button></div>'; return; } if (!box()) return;
  const usd = s => '$' + (s / p.key * rate).toFixed(2), cost = x => x ? x.free ? 'Free' : long(x.scrap, p.key) : 'No price';
  box().innerHTML = `<div class="sum"><strong>${long(p.total, p.key)}</strong><span>About <b id="usd">${usd(p.total)}</b></span></div>${p.missing ? `<p class="fine">Not counting ${p.missing === 1 ? '1 item' : p.missing + ' items'} with no price.</p>` : ''}
    ${p.list.map(x => `<div class="line"><img src="${esc(x.img)}" alt=""><div><b>${x.link ? `<a href="${esc(x.link)}" target="_blank" rel="noopener">${esc(x.name)}</a>` : esc(x.name)}</b>${[x.war, x.item?.free ? 'Stock weapon' : '', x.item?.grade ? x.item.grade + ' is the cheapest listed' : '', x.item?.old ? 'Price is over 3 months old' : '', !x.item ? 'Can\u2019t be traded, or nobody lists it' : ''].filter(Boolean).map(t => `<small>${esc(t)}</small>`).join('')}</div><span>${cost(x.item)}</span></div>${x.paint ? `<div class="line sub"><i style="background:${css(PAINTS[fit().on[x.n].p])}"></i><div>${esc(x.paint)}</div><span>${cost(x.can)}</span></div>` : ''}`).join('') || '<p class="none">Nothing equipped yet.</p>'}
    <label class="rate">Price per key, in dollars<input id="rate" type="number" inputmode="decimal" min="0.1" max="20" step="0.01" value="${rate}"></label><p class="fine">1 key is ${long(p.key, 1e9)} right now. $2.49 is the usual in-game store price, and keys often cost less elsewhere. Prices are what sellers ask, from backpack.tf listings through <a href="https://pricedb.io" target="_blank" rel="noopener">PriceDB</a>.</p>`;
  $('#rate').oninput = e => { const x = parseFloat(e.target.value); if (x > 0) { rate = x; store.set('rate', x); $('#usd').textContent = usd(p.total); } };
}
async function tagPrices(list) {
  if (!showPrices) return; const key = await keyScrap().catch(() => 0); if (!key) return;
  list.forEach(g => itemPrice(g).then(p => { const t = document.querySelector(`#results [data-id="${CSS.escape(g.id)}"] .cost`); if (t) t.textContent = p ? p.free ? 'Free' : brief(p.scrap, key) : 'No price'; }, () => {}));
}
const priceBox = () => `<label class="check"><input type="checkbox" data-prices ${showPrices ? 'checked' : ''}><span>Show prices<small>On the main screen, item lists and photos</small></span></label>`;
function openSheet(v) {
  if (!view) { opener = document.activeElement; history.pushState({ sheet: 1 }, ''); }
  view = v; $('#sheet').hidden = false; document.body.classList.add('open'); redraw(true);
}
function closeSheet(fromBack) {
  if (!view) return; view = null; aim(); $('#sheet').hidden = true; $('#sheet').style.transform = ''; document.body.classList.remove('open');
  if (fromBack !== true && history.state?.sheet) history.back(); if (opener?.isConnected) opener.focus({ preventScroll: true });
}
const chip = (label, on, attr) => `<button class="chip" aria-pressed="${!!on}" ${attr}>${esc(label)}</button>`;
function aim() { // look at the gun while choosing its war paint, then go back
  if (!viewer) return; const gun = view?.kind === 'paint' && view.n < 3; if (gun !== (viewer.view === 'gun')) viewer.frame(false, gun ? 'gun' : 'body'); label();
}
const label = () => { $('#view').textContent = viewer?.view === 'body' ? 'Face' : 'Full body'; };
function redraw(top) {
  const body = $('#sheet-body'), v = view; $('#back').hidden = !v.from; let title = '', html = '';
  if (v.kind === 'class') {
    title = 'Choose a class';
    html = `<div class="classes">${CLASS.map((c, k) => { const n = st.fits[k].on.filter(Boolean).length; return `<button data-class="${k}" aria-pressed="${k === st.cls}">${c}<small>${n ? n + (n > 1 ? ' items' : ' item') : 'Empty'}</small></button>`; }).join('')}</div>`;
  } else if (v.kind === 'pick') {
    title = v.n < 3 ? `${LABEL[v.n]} weapon` : 'Cosmetics';
    html = `<div class="find"><div class="seek"><input id="q" type="search" placeholder="Search ${v.n < 3 ? 'weapons' : 'cosmetics'}" aria-label="Search" autocomplete="off" autocorrect="off" enterkeyhint="search" value="${esc(v.q || '')}">${v.n > 2 ? `<button class="btn" data-filters><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M7 12h10M10 17h4"/></svg>Filter${active().length ? ` <b>${active().length}</b>` : ''}</button>` : ''}</div>${v.n > 2 ? `<div class="chips">${active().map(([k, l]) => `<button class="chip on" data-drop="${k}" aria-label="Remove filter: ${esc(l)}">${esc(l)}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg></button>`).join('')}${['All', ...AREAS.filter(a => items.some(g => g.c[st.cls] && g.s === 'cosmetic' && g.e.some(e => a[1].includes(e)))).map(a => a[0])].map(a => chip(a, (v.area || 'All') === a, `data-area="${a}"`)).join('')}</div>` : ''}</div><div class="grid" id="results"></div>`;
  } else if (v.kind === 'item') {
    const w = fit().on[v.n]; if (!w) return closeSheet(); const [g] = look(w); title = short(g.n);
    html = `<div class="row">${v.n < 3 && !g.w ? `<button class="btn" data-hold ${fit().held === v.n ? 'disabled' : ''}>${fit().held === v.n ? 'In hand' : 'Hold'}</button>` : ''}<button class="btn main" data-swap>Change</button><button class="btn" data-off>Remove</button></div><button class="btn wide lock" data-locked aria-pressed="${!!w.l}">${lockIcon(w.l)}${w.l ? 'Locked: random outfits keep this' : 'Lock for random outfits'}</button>`;
    if (g.st.length > 1) html += `<h3>Style</h3><div class="styles">${g.st.map((s, k) => chip(s.n || (k ? `Style ${k + 1}` : 'Regular'), k === w.s, `data-style="${k}"`)).join('')}</div>`;
    if (g.wp) html += `<button class="btn wide" style="margin-top:0" data-warpaint>${w.wp ? `War paint: ${esc(warName(w) || '')}` : 'Add a war paint'}</button>`;
    if (g.p) html += `<h3>Paint <span>${esc(PAINTS[w.p]?.[0] || 'None')}</span></h3>${paints(w)}`;
    html += `<p style="margin-top:18px"><a href="https://wiki.teamfortress.com/wiki/${encodeURIComponent(g.n.replace(/ /g, '_'))}" target="_blank" rel="noopener">Read about it on the TF2 wiki</a></p>`;
  } else if (v.kind === 'filter') {
    title = 'Filter cosmetics';
    html = kindBox() + spookyBox() + FILTERS.map(([k, label, opts], n) => `${label ? `${n ? '</div>' : ''}<h3>${label}</h3><div class="styles">` : ''}${opts().map(o => chip(o[1], filt[k] === o[0], `data-f="${k}" data-v="${o[0]}"`)).join('')}`).join('') + `</div><div class="foot"><button class="btn" data-unfilter ${active().length ? '' : 'disabled'}>Clear</button><button class="btn main" data-show>Show ${matches(v.from).length} items</button></div>`;
  } else if (v.kind === 'paint') {
    title = 'Paint'; const L = canPaint(), first = L.find(n => n > 2) ?? (L.includes(fit().held) ? fit().held : L[0]);
    if (!L.length) html = `<div class="none">${fit().on.slice(3).some(Boolean) ? "Nothing you have on can be painted." : 'Put on a cosmetic first.'}<br><button class="btn main" data-find>Show paintable cosmetics</button></div>`;
    else {
      if (!L.includes(v.n)) v.n = L.includes(v.want) ? v.want : first; const w = fit().on[v.n];
      html = `<div class="tabs">${L.map(n => { const [g, q] = look(fit().on[n]), p = PAINTS[fit().on[n].p]; return `<button data-tab="${n}" aria-pressed="${n === v.n}"><img src="${esc(icon(q))}" alt=""><span>${esc(short(g.n))}</span>${p && n > 2 ? `<i style="background:${css(p)}"></i>` : ''}</button>`; }).join('')}</div>
        ${v.n < 3 ? warPanel(w) : `<h3>${esc(PAINTS[w.p]?.[0] || 'No paint')}</h3>${paints(w)}${L.filter(n => n > 2).length > 1 ? '<button class="btn wide" data-all>Use this color on everything</button>' : ''}`}`;
    }
  } else if (v.kind === 'menu') {
    title = 'Options';
    html = `<div class="list first"><button data-do="bill">Loadout price<small>What everything you have on would cost</small></button></div>${priceBox()}${kindBox()}${spookyBox()}<div class="list"><button data-do="share">Share this loadout<small>Sends a link that opens exactly this look</small></button><button data-do="photo">Save a photo<small>With a list of what you have on</small></button><button data-do="save">Save loadout</button><button data-do="saved">Saved loadouts<small>${store.get('saved', []).length || 'None'} on this device</small></button><button data-do="random">Surprise me<small>Random weapons, war paints and cosmetics</small></button><button data-do="clear">Clear ${CLASS[st.cls]}</button><button data-do="about">About</button></div>`;
  } else if (v.kind === 'bill') {
    title = 'Loadout price'; html = '<div id="bill"><p class="none">Checking prices...</p></div>';
  } else if (v.kind === 'photo') {
    title = 'Photo';
    html = `<div class="chips flush">${[['card', 'With item list'], ['plain', 'Character only'], ['clear', 'No background']].map(([k, l]) => chip(l, v.style === k, `data-shot="${k}"`)).join('')}</div><div class="shot"><img id="shot" alt="Preview of your photo"></div><div class="foot"><button class="btn main" id="save" data-save disabled>${matchMedia('(pointer:coarse)').matches ? 'Save or share' : 'Download'}</button>${navigator.clipboard?.write && !matchMedia('(pointer:coarse)').matches ? '<button class="btn" data-copyshot>Copy image</button>' : ''}</div>`;
  } else if (v.kind === 'saved') {
    title = 'Saved loadouts'; const L = store.get('saved', []);
    html = L.length ? `<div class="list">${L.map((s, k) => `<div class="saved"><button data-load="${k}">${esc(s.name)}<small>${esc(s.what)}</small></button><button class="round flat" data-forget="${k}" aria-label="Delete ${esc(s.name)}"><svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg></button></div>`).join('')}</div>` : '<p class="none">Nothing saved yet. Dress a class, then choose Save loadout in Options.</p>';
  } else if (v.kind === 'about') {
    title = 'About';
    html = `<p>Fitting Room is an unofficial, phone-first way to try on Team Fortress 2 items.</p><p>Item data and 3D models load from <a href="https://loadout.tf" target="_blank" rel="noopener">loadout.tf</a>, made by Baldurstod. It also has unusual effects and taunts, which this version doesn't. You can <a href="https://patreon.com/loadout" target="_blank" rel="noopener">support its creator on Patreon</a>.</p><p>Prices come from <a href="https://pricedb.io" target="_blank" rel="noopener">PriceDB</a>, which follows backpack.tf listings.</p><p>Not affiliated with loadout.tf, PriceDB, backpack.tf or Valve. Team Fortress 2 and its artwork belong to Valve Corporation.</p>`;
  }
  $('#sheet-title').textContent = title; worn(); aim(); body.innerHTML = html; if (top) body.scrollTop = 0;
  if (v.kind === 'bill') drawBill();
  if (v.kind === 'photo') showPhoto(v.style);
  if ($('#wq')) $('#wq').oninput = e => { const q = e.target.value.toLowerCase().trim(); document.querySelectorAll('#wars .item').forEach(b => { b.hidden = !b.textContent.toLowerCase().includes(q); }); };
  if (v.kind === 'pick' && top && desk.matches && matchMedia('(pointer:fine)').matches) setTimeout(() => $('#q')?.focus({ preventScroll: true }));
  if (v.kind === 'pick') { results(); $('#q').oninput = e => { v.q = e.target.value; body.scrollTop = 0; results(); }; $('#q').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); }; }
}
/* the three cosmetic slots, shown above the list; the outlined one gets the next pick */
function worn() {
  const box = $('#worn'); box.hidden = !(view?.kind === 'pick' && view.n > 2); if (box.hidden) { box.innerHTML = ''; return; }
  box.innerHTML = [3, 4, 5].map(n => { const w = fit().on[n], g = w && look(w); return `<button data-slot="${n}" class="${w ? '' : 'empty'}" aria-pressed="${n === view.n}" aria-label="${esc(LABEL[n] + ': ' + (w ? g[0].n : 'empty'))}">${w ? `<img src="${esc(icon(g[1]))}" alt="">` : n - 2}</button>`; }).join('');
}
let shown = [], count = 0;
function matches(v) {
  const words = (v.q || '').toLowerCase().split(/\s+/).filter(Boolean), set = AREAS.find(a => a[0] === v.area)?.[1];
  return items.filter(g => (v.all || allowed(g)) && g.c[st.cls] && slotOf(g) === kind(v.n) && words.every(w => g.find.includes(w))
    && (v.n < 3 || ((set ? g.e.some(e => set.includes(e)) : words.length || !g.e.includes('medal')) && passes(g, v.n))));
}
function results() {
  const v = view, words = (v.q || '').toLowerCase().split(/\s+/).filter(Boolean); shown = matches(v);
  if (words.length) { const q = words.join(' '); const r = g => short(g.n).toLowerCase().startsWith(q) ? 0 : 1; shown.sort((a, b) => r(a) - r(b)); }
  count = 0; const R = $('#results'); R.innerHTML = '';
  const hidden = !spooky && (words.length || !shown.length) ? matches({ ...v, all: true }).length - shown.length : 0;
  const extra = hidden ? `<div class="none" id="hid">${hidden} Halloween-only ${hidden > 1 ? 'items are' : 'item is'} hidden.<br><button class="btn" data-hwon>Include Halloween-only items</button></div>` : ''; $('#hid')?.remove();
  if (!shown.length) { R.className = ''; R.innerHTML = extra ? extra.replace(' id="hid"', '') : `<div class="none">No ${v.n < 3 ? 'weapons' : 'cosmetics'} match for ${CLASS[st.cls]}.<br><button class="btn" data-reset>${active().length ? 'Clear search and filters' : 'Clear search'}</button></div>`; return; }
  if (extra) R.insertAdjacentHTML('afterend', extra);
  if (R.className !== 'grid') R.className = 'grid'; more();
}
function more() {
  if (view?.kind !== 'pick' || count >= shown.length) return; const f = fit(), n = view.n;
  $('#results').insertAdjacentHTML('beforeend', shown.slice(count, count + 48).map(g => {
    const on = f.on.some(w => w?.id === g.id), hit = n > 2 && !on && f.on.find((w, k) => w && k > 2 && k !== n && clash(byId.get(w.id), g));
    return `<button class="item" data-id="${esc(g.id)}" aria-pressed="${on}"><img src="${esc(icon(g.st[0]))}" alt="" loading="lazy" width="72" height="72"><span>${esc(short(g.n))}</span>${g.p && !on ? '<b class="tag" title="Can be painted"></b>' : ''}${showPrices ? '<em class="cost"></em>' : ''}${hit ? `<small>Replaces ${esc(short(byId.get(hit.id).n))}</small>` : ''}</button>`;
  }).join('')); tagPrices(shown.slice(count, count + 48)); count += 48;
}
const refreshPicks = () => { const top = $('#sheet-body').scrollTop, need = count; results(); while (count < need && count < shown.length) more(); $('#sheet-body').scrollTop = top; };

/* ---------- actions ---------- */
async function share() {
  const url = location.href.split('#')[0] + '#' + code();
  if (navigator.share) { try { await navigator.share({ title: `${CLASS[st.cls]} loadout`, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch { toast(url); }
}
/* ---------- photo ---------- */
const picture = async url => { try { const r = await fetch(url + '?photo'); return r.ok ? await createImageBitmap(await r.blob()) : null; } catch { return null; } };
const toBlob = c => new Promise(r => c.toBlob(r, 'image/png'));
function backdrop(g, w, h) {
  const css = getComputedStyle(document.body), v = k => css.getPropertyValue(k).trim(), R = g.createRadialGradient(w / 2, h * 0.42, 0, w / 2, h * 0.42, h * 0.75);
  R.addColorStop(0, v('--lit')); R.addColorStop(0.55, v('--team')); R.addColorStop(1, v('--deep')); g.fillStyle = R; g.fillRect(0, 0, w, h);
}
function worded(g, text, x, y, wide, lines, step) { // wrap, and shorten what still does not fit
  const out = []; let line = '';
  for (const w of text.split(' ')) { const t = line ? line + ' ' + w : w; if (line && g.measureText(t).width > wide) { out.push(line); line = w; } else line = t; }
  out.push(line); if (out.length > lines) out.splice(lines - 1, 99, out.slice(lines - 1).join(' '));
  out.forEach((t, k) => { while (t.length > 1 && g.measureText(t).width > wide) t = t.replace(/\u2026$/, '').slice(0, -1).trimEnd() + '\u2026'; g.fillText(t, x, y + k * step); }); return out.length;
}
async function makePhoto(style) {
  if (style === 'clear') return toBlob(viewer.snap(1600, 2000, { shadow: false }));
  const W = 1080, H = 1350, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = W; c.height = H;
  if (style === 'plain') { backdrop(g, W, H); g.drawImage(viewer.snap(W, H, { top: 40, bottom: 50 }), 0, 0); return toBlob(c); }
  const f = fit(), row = w => { if (!w) return null; const [q, s] = look(w), p = q.p && PAINTS[w.p]; return { name: q.n, img: icon(s), dot: p, note: w.wp && q.wp ? `${warName(w) || 'War paint'}, ${WEAR[w.wp.wear]}` : p ? p[0] : q.st.length > 1 && s.n ? s.n : '' }; };
  let left = f.on.slice(0, 3).map(row).filter(Boolean), right = f.on.slice(3).map(row).filter(Boolean);
  if (!left.length || !right.length) { const all = [...left, ...right], half = Math.ceil(all.length / 2); left = all.slice(0, half); right = all.slice(half); }
  const rows = Math.max(left.length, right.length), step = 134, panel = rows ? rows * step + 44 : 0, stage = H - panel;
  const [pics] = await Promise.all([Promise.all([...left, ...right].map(x => picture(x.img))), document.fonts?.load("800 60px Archivo").catch(() => {}), document.fonts?.load("600 30px Archivo").catch(() => {})]);
  backdrop(g, W, stage); g.drawImage(viewer.snap(W, stage, { top: 122, bottom: 34 }), 0, 0);
  g.fillStyle = '#fff'; g.textBaseline = 'alphabetic'; if ('fontStretch' in g) g.fontStretch = 'condensed'; g.font = '800 76px Archivo, sans-serif'; g.fillText(CLASS[st.cls], 44, 98);
  if (showPrices) try { const p = await priceUp(); g.textAlign = 'right'; g.font = '700 40px Archivo, sans-serif'; g.fillText(long(p.total, p.key) + (p.missing ? ' +' : ''), W - 44, 92); g.textAlign = 'left'; } catch {}
  g.fillStyle = '#fbf4e9'; g.fillRect(0, stage, W, panel);
  [left, right].forEach((col, side) => col.forEach((x, k) => {
    const X = side ? 556 : 36, Y = stage + 22 + k * step, wide = 368, pic = pics[side ? left.length + k : k];
    g.fillStyle = '#efe4d3'; g.beginPath(); g.roundRect ? g.roundRect(X, Y + 7, 120, 120, 22) : g.rect(X, Y + 7, 120, 120); g.fill();
    if (pic) { const m = 104 / Math.max(pic.width, pic.height); g.drawImage(pic, X + 60 - pic.width * m / 2, Y + 67 - pic.height * m / 2, pic.width * m, pic.height * m); }
    if ('fontStretch' in g) g.fontStretch = 'semi-condensed'; g.fillStyle = '#2b211d'; g.font = '700 32px Archivo, sans-serif';
    const probe = g.measureText(x.name).width > wide ? 2 : 1, high = probe * 36 + (x.note ? 34 : 0), top = Y + 67 - high / 2;
    const n = worded(g, x.name, X + 138, top + 28, wide, 2, 36), ny = top + n * 36 + 24; if (!x.note) return;
    let nx = X + 138; if (x.dot) { const d = x.dot; g.save(); g.beginPath(); g.arc(nx + 12, ny - 9, 12, 0, 7); g.clip(); g.fillStyle = '#' + d[1]; g.fillRect(nx, ny - 21, 12, 24); g.fillStyle = '#' + (d[2] || d[1]); g.fillRect(nx + 12, ny - 21, 12, 24); g.restore(); nx += 34; }
    g.fillStyle = '#6d5c53'; g.font = '500 25px Archivo, sans-serif'; worded(g, x.note, nx, ny, wide - (nx - X - 138), 1, 30);
  }));
  return toBlob(c);
}
let shot = null;
async function showPhoto(style) {
  const v = view; if (v?.kind !== 'photo') return; v.style = style; shot = null; $('#save')?.setAttribute('disabled', ''); const turn = v.turn = (v.turn || 0) + 1;
  let blob = null; try { blob = await makePhoto(style); } catch (e) { console.error(e); }
  if (view !== v || v.turn !== turn) return; if (!blob) return toast("Couldn't make the photo. Try again once the model has loaded.");
  shot = new File([blob], `${KEY[st.cls]}-loadout.png`, { type: 'image/png' }); const img = $('#shot'), old = img.src; img.src = URL.createObjectURL(blob); if (old.startsWith('blob:')) URL.revokeObjectURL(old);
  img.className = style; $('#save').removeAttribute('disabled');
}
async function savePhoto() {
  if (!shot) return;
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [shot] })) { try { await navigator.share({ files: [shot] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(shot); a.download = shot.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000);
}
const any = L => L[Math.random() * L.length | 0];
const pool = k => items.filter(g => !isSpooky(g) && g.c[st.cls] && slotOf(g) === k && !g.e.includes('medal') && (k !== 'cosmetic' || kinds[kindOf(g)])) /* random picks never use Halloween-only items */;
function splash(list) { // half the time one matching color, otherwise a different one each
  const one = Math.random() < 0.5 ? Math.random() * PAINTS.length | 0 : null;
  for (const w of list) if (w && byId.get(w.id).p) w.p = one ?? (Math.random() * PAINTS.length | 0);
}
/* Random outfits follow the game's own conflict rules. g.q fills in items whose conflict info is missing or broken in the game files. */
const overlap = (a, b) => clash({ e: a.q || a.e }, { e: b.q || b.e });
/* w.l marks a locked item: random picks work around it */
const lockIcon = on => `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2.500"/><path d="${on ? 'M8 11V8a4 4 0 0 1 8 0v3' : 'M8 11V7a4 4 0 0 1 7.700-1.500'}"/></svg>`;
function setLock(n, on) { change(() => { const w = fit().on[n]; if (on) w.l = 1; else delete w.l; }); }
function threeCosmetics() {
  const kept = fit().on.slice(3).map(w => w?.l ? w : null), cos = pool('cosmetic'), got = kept.filter(Boolean).map(w => byId.get(w.id)), fresh = [];
  for (let k = 0; k < 900 && got.length < 3; k++) { const g = any(cos); if (!got.some(x => x === g || overlap(x, g))) { got.push(g); fresh.push({ id: g.id, s: Math.random() * g.st.length | 0 }); } }
  splash(fresh); return kept.map(w => w || fresh.shift() || null);
}
function roll() {
  if (fit().on.slice(3).every(w => w?.l)) return rolled('All three are locked. Tap one to unlock it.');
  change(() => { fit().on.splice(3, 3, ...threeCosmetics()); }); rolled();
}
function rolled(note) { // the three picks, each with its lock
  const cards = fit().on.slice(3).map((w, k) => w ? `<button class="pick" data-lock="${k + 3}" aria-pressed="${!!w.l}" aria-label="${w.l ? 'Unlock' : 'Lock'} ${esc(short(byId.get(w.id).n))}">${lockIcon(w.l)}<span>${esc(short(byId.get(w.id).n))}</span></button>` : '').join('');
  const open = fit().on.slice(3).some(w => w && !w.l && byId.get(w.id).p);
  toast(' ', null, null, 9000); const d = $('#toast div'); d.className = 'rolled';
  d.innerHTML = `${note ? `<p>${note}</p>` : ''}<div class="picks">${cards}${open ? '<button class="again" data-repaint aria-label="New paint colors"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3s6.500 6.600 6.500 11.200A6.500 6.500 0 0 1 12 21a6.500 6.500 0 0 1-6.500-6.800C5.500 9.600 12 3 12 3Z"/></svg><span>Repaint</span></button>' : ''}</div>`;
  d.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.lock) { const n = +b.dataset.lock; setLock(n, !fit().on[n].l); if (view?.kind === 'item') redraw(); } else change(() => splash(fit().on.slice(3).filter(w => w && !w.l))); rolled(); };
}
function random() {
  change(() => {
    const f = fit(), on = SLOTS.slice(0, 3).map((k, n) => { if (f.on[n]?.l) return f.on[n]; const g = any(pool(k)); return g ? { id: g.id, s: 0, ...(g.wp && war.length && Math.random() < 0.6 ? { wp: { paint: any(war)[0], wear: Math.random() * 5 | 0, seed: Math.random() * 1e9 | 0 } } : {}) } : null; });
    f.on = [...on, ...threeCosmetics()]; f.held = any([0, 1, 2].filter(n => on[n] && !byId.get(on[n].id).w)) ?? 2;
  });
}
const act = {
  bill() { openSheet({ kind: 'bill', from: view }); },
  share, photo() { if (viewer?.player) openSheet({ kind: 'photo', from: view, style: 'card' }); else toast('Wait for the model to load first'); }, random() { closeSheet(); random(); },
  save() { const L = store.get('saved', []), names = fit().on.filter(Boolean).map(w => short(byId.get(w.id).n)); if (!names.length) return toast('Add an item first');
    const n = L.filter(s => s.code.startsWith(KEY[st.cls])).length + 1; L.unshift({ name: `${CLASS[st.cls]} ${n}`, what: names.join(', '), code: code() }); store.set('saved', L); redraw(); toast('Saved on this device'); },
  saved() { openSheet({ kind: 'saved', from: view }); }, about() { openSheet({ kind: 'about', from: view }); },
  clear() { closeSheet(); change(() => { fit().on = [null, null, null, null, null, null]; }, `Cleared ${CLASS[st.cls]}`); },
};
$('#class').onclick = () => openSheet({ kind: 'class' }); $('#menu').onclick = () => openSheet({ kind: 'menu' }); $('#undo').onclick = undo; $('#dice').onclick = () => { closeSheet(); roll(); }; $('#paint').onclick = () => { if (view?.kind !== 'paint') openSheet({ kind: 'paint', want: view?.n, from: view?.kind === 'pick' || view?.kind === 'item' ? view : undefined }); }; $('#close').onclick = closeSheet;
$('#back').onclick = () => { view = view.from; redraw(true); };
$('#worn').onclick = e => { const b = e.target.closest('button'); if (b) { view.n = +b.dataset.slot; worn(); refreshPicks(); } };
$('#team').onclick = e => { const t = e.target.dataset.t; if (t !== undefined && +t !== st.team) change(() => { st.team = +t; }); };
$('#view').onclick = e => { viewer?.frame(false, viewer.view === 'body' ? 'head' : 'body'); label(); };
desk.addEventListener('change', () => draw());
$('#dock').onclick = e => { const x = e.target.closest('button')?.dataset; if (x?.lk) { setLock(+x.lk, !fit().on[+x.lk].l); $(`[data-lk="${x.lk}"]`)?.focus({ preventScroll: true }); return; } if (x?.do) return act[x.do]();
  const b = e.target.closest('.slot'); if (b) { const n = +b.dataset.n; openSheet({ kind: fit().on[n] ? 'item' : 'pick', n }); } };
$('#sheet-body').addEventListener('scroll', e => { const b = e.target; if (b.scrollTop + b.clientHeight > b.scrollHeight - 700) more(); }, { passive: true });
$('#sheet-body').onclick = e => {
  const b = e.target.closest('button'); if (!b || !view) return; const d = b.dataset, v = view, f = fit();
  if (d.class) { closeSheet(); if (+d.class !== st.cls) change(() => { st.cls = +d.class; }); }
  else if (d.area) { v.area = d.area; b.parentNode.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', c === b)); $('#sheet-body').scrollTop = 0; results(); }
  else if ('reset' in d) { v.q = ''; v.area = ''; filt = {}; allKinds(); redraw(true); }
  else if (d.shot) { b.parentNode.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', c === b)); showPhoto(d.shot); }
  else if ('save' in d) savePhoto();
  else if ('copyshot' in d) { if (shot) navigator.clipboard.write([new ClipboardItem({ 'image/png': shot })]).then(() => toast('Image copied'), () => toast("Couldn't copy the image. Try Download.")); }
  else if ('reprice' in d) redraw();
  else if ('hwon' in d) { setSpooky(true); refreshPicks(); }
  else if ('filters' in d) openSheet({ kind: 'filter', from: v });
  else if (d.f) { const top = $('#sheet-body').scrollTop, val = isNaN(d.v) ? d.v : +d.v; if (filt[d.f] === val) delete filt[d.f]; else { filt[d.f] = val; if (d.f === 'spooky') setSpooky(true); } redraw(); $('#sheet-body').scrollTop = top; }
  else if ('unfilter' in d) { filt = {}; allKinds(); redraw(); }
  else if ('show' in d) { view = v.from; redraw(true); }
  else if (d.drop) { if (d.drop.startsWith('kind-')) setKind(d.drop.slice(5), true); else delete filt[d.drop]; redraw(true); }
  else if (d.kind) { const top = $('#sheet-body').scrollTop; setKind(d.kind, !kinds[d.kind]); redraw(); $('#sheet-body').scrollTop = top; $(`[data-kind=${d.kind}]`)?.focus({ preventScroll: true }); }
  else if (d.id) { const at = f.on.findIndex(w => w?.id === d.id); $('#q').blur();
    if (at >= 0) { takeOff(at); if (v.n > 2) v.n = at; }
    else { toast(''); const add = v.n > 2 && !f.on[v.n]; wear(v.n, byId.get(d.id)); if (add) { const free = [3, 4, 5].find(n => !fit().on[n]); if (free) v.n = free; } }
    worn(); refreshPicks();
    if (at < 0 && byId.get(d.id).p && !$('#toast').textContent) toast(`${short(byId.get(d.id).n)} can be painted`, 'Paint', () => { toast(''); openSheet({ kind: 'paint', want: fit().on.findIndex(w => w?.id === d.id), from: v }); }); }
  else if ('hold' in d) { change(() => { f.held = v.n; }); redraw(); }
  else if ('swap' in d) openSheet({ kind: 'pick', n: v.n, from: v });
  else if ('locked' in d) { setLock(v.n, !f.on[v.n].l); redraw(); }
  else if ('off' in d) { closeSheet(); takeOff(v.n); }
  else if ('warpaint' in d) { if (f.held !== v.n) { f.held = v.n; commit(); } openSheet({ kind: 'paint', want: v.n, from: v }); }
  else if (d.style) { change(() => { f.on[v.n].s = +d.style; if (+d.style) delete f.on[v.n].wp; }); redraw(); }
  else if ('paint' in d) { change(() => { if (d.paint) f.on[v.n].p = +d.paint; else delete f.on[v.n].p; }); redraw(); }
  else if (d.tab) { v.n = +d.tab; if (v.n < 3 && f.held !== v.n && !byId.get(f.on[v.n].id).w) { f.held = v.n; commit(); } redraw(true); }
  else if (d.war || d.wear || 'shuffle' in d || 'nowar' in d) {
    const n = v.n; change(() => {
      const w = f.on[n]; f.held = n; if ('nowar' in d) { delete w.wp; return; }
      w.s = 0; w.wp = { paint: d.war ? +d.war : w.wp.paint, wear: d.wear ? +d.wear : w.wp?.wear ?? 0, seed: 'shuffle' in d ? Math.random() * 1e9 | 0 : w.wp?.seed ?? 1 };
    });
    const top = $('#wartop .chips')?.scrollLeft; $('#wartop').innerHTML = warTop(fit().on[n]); if ($('#wartop .chips')) $('#wartop .chips').scrollLeft = top || 0;
    document.querySelectorAll('#wars .item').forEach(b => b.setAttribute('aria-pressed', +b.dataset.war === fit().on[n].wp?.paint));
  }
  else if ('all' in d) { const p = f.on[v.n].p; change(() => { for (const n of canPaint().filter(n => n > 2)) if (p == null) delete f.on[n].p; else f.on[n].p = p; }); redraw(); }
  else if ('find' in d) { filt = { paint: 1 }; openSheet({ kind: 'pick', n: [3, 4, 5].find(n => !f.on[n]) ?? 5, from: v }); }
  else if (d.load) { const s = store.get('saved', [])[d.load]; closeSheet(); change(() => decode(s.code)); }
  else if (d.forget) { const L = store.get('saved', []), [gone] = L.splice(+d.forget, 1); store.set('saved', L); redraw(); toast(`Deleted ${gone.name}`, 'Undo', () => { const M = store.get('saved', []); M.splice(+d.forget, 0, gone); store.set('saved', M); if (view) redraw(); toast(''); }); }
  else if (d.do) act[d.do]();
};
$('#total').onclick = () => openSheet({ kind: 'bill' });
$('#sheet-body').addEventListener('change', e => { if ('prices' in e.target.dataset) { showPrices = e.target.checked; store.set('prices', showPrices); drawTotal(); } if ('hw' in e.target.dataset) { const top = $('#sheet-body').scrollTop; setSpooky(e.target.checked); redraw(); $('#sheet-body').scrollTop = top; $('[data-hw]')?.focus({ preventScroll: true }); } });
addEventListener('popstate', () => { if (view) closeSheet(true); });
addEventListener('hashchange', () => { if (items.length && location.hash.length > 1) { change(() => decode(location.hash)); history.replaceState(null, '', location.pathname); } });
addEventListener('keydown', e => {
  if (e.key === 'Escape') return closeSheet();
  if (!items.length || e.altKey || /^(input|textarea|select)$/i.test(e.target.tagName) && e.target.type !== 'checkbox') return;
  const k = e.key.toLowerCase(); if (e.ctrlKey || e.metaKey) { if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); } return; }
  const go = { r: () => $('#dice').click(), t: () => $(`[data-t="${1 - st.team}"]`).click(), f: () => $('#view').click(), p: () => $('#paint').click(), '/': () => { if (view?.kind !== 'pick') openSheet({ kind: 'pick', n: [3, 4, 5].find(n => !fit().on[n]) ?? 5 }); $('#q')?.focus(); } }[k];
  if (go) { e.preventDefault(); go(); }
});
{ // swipe the sheet down to close it
  let y0 = null, dy = 0; const S = $('#sheet');
  for (const h of [$('#grab'), $('#sheet-head')]) {
    h.addEventListener('pointerdown', e => { if (e.target.closest('button') || !matchMedia('(max-width:759px) and (orientation:portrait)').matches) return; y0 = e.clientY; dy = 0; h.setPointerCapture(e.pointerId); });
    h.addEventListener('pointermove', e => { if (y0 === null) return; dy = Math.max(0, e.clientY - y0); S.style.transform = `translateY(${dy}px)`; });
    const end = () => { if (y0 === null) return; y0 = null; dy > 90 ? closeSheet() : S.style.transform = ''; };
    h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end);
  }
}
document.addEventListener('error', e => { if (e.target.tagName === 'IMG') e.target.style.visibility = 'hidden'; }, true);

/* ---------- start ---------- */
let busy;
try {
  viewer = new Viewer($('#stage'), {
    onBusy: b => { clearTimeout(busy); if (b) busy = setTimeout(() => { $('#busy').hidden = false; }, 250); else $('#busy').hidden = true; },
    onFail: names => names ? toast(`Couldn't load ${names.join(' or ')} in 3D`) : toast("Couldn't load the character. Check your connection.", 'Retry', () => { toast(''); render3d(); }),
  });
} catch (e) { console.error(e); toast("This browser can't show 3D, so you can only build and share loadouts here."); }
try {
  items = await (await fetch('items.json?v=24')).json(); for (const g of items) { g.find = (g.n + ' ' + g.t + ' ' + g.st.map(s => s.n).join(' ')).toLowerCase(); byId.set(g.id, g); }
  const old = store.get('state'); if (old?.fits?.length === 9) { st = old; for (const f of st.fits) f.on = f.on.map(w => w && byId.has(w.id) ? w : null); }
  else {
    const STOCK = ['Scattergun,Pistol,Bat', 'Rocket Launcher,Shotgun,Shovel', 'Flame Thrower,Shotgun,Fire Axe', 'Grenade Launcher,Stickybomb Launcher,Bottle', 'Minigun,Shotgun,Fists', 'Shotgun,Pistol,Wrench', 'Syringe Gun,Medi Gun,Bonesaw', 'Sniper Rifle,SMG,Kukri', ',Revolver,Knife'];
    st.cls = 1; st.fits.forEach((f, c) => { STOCK[c].split(',').forEach((name, n) => { const g = items.find(g => short(g.n) === name && g.c[c] && slotOf(g, c) === kind(n)); if (g) f.on[n] = { id: g.id, s: 0 }; else if (name) console.warn('no stock', CLASS[c], name); }); f.held = c === 8 ? 2 : 0; });
    const hat = items.find(g => g.n === 'Team Captain'); if (hat) st.fits[1].on[3] = { id: hat.id, s: 0 };
  }
  if (location.hash.length > 1 && decode(location.hash)) history.replaceState(null, '', location.pathname);
  commit(); paintList().then(L => { war = L; if (view) redraw(); }, () => {}); window.app = { viewer, random, roll, kindOf, overlap, get state() { return st; }, set(c) { st.cls = c; commit(); } };
} catch (e) { console.error(e); toast("Couldn't load the item list.", 'Retry', () => location.reload()); }
