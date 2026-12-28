// Live prices from PriceDB (https://pricedb.io), which follows backpack.tf listings. No key needed.
const API = 'https://pricedb.io/api/items-bulk', KEEP = 6 * 3600e3, KEY = '5021;6';
const cans = `5052 5031 5040 5076 5077 5038 5039 5037 5030 5056 5053 5027 5032 5033 5029 5034 5051 5035 5054 5055 5036 5028 5063 5062 5065 5060 5046 5064 5061`.split(' '); // same order as PAINTS
let known = new Map();
try { const s = JSON.parse(localStorage.getItem('fr.priceCache')); if (s && Date.now() - s.at < KEEP) known = new Map(s.list); } catch {}
let started = 0;
const keep = () => { try { localStorage.setItem('fr.priceCache', JSON.stringify({ at: started ||= Date.now(), list: [...known].slice(-4000) })); } catch {} };

let queue = new Map(), timer;
function ask(sku) {
  if (known.has(sku)) return Promise.resolve(known.get(sku));
  if (!queue.has(sku)) { let done, fail; const p = new Promise((a, b) => { done = a; fail = b; }); p.catch(() => {}); queue.set(sku, { p, done, fail }); clearTimeout(timer); timer = setTimeout(flush, 40); }
  return queue.get(sku).p;
}
async function flush() {
  const all = [...queue]; queue = new Map();
  for (let i = 0; i < all.length; i += 100) {
    const part = all.slice(i, i + 100);
    try {
      let r; for (let n = 0; n < 3; n++) { r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ skus: part.map(x => x[0]) }) }); if (r.status !== 429 && r.status < 500) break; await new Promise(k => setTimeout(k, 1500 * (n + 1))); }
      if (!r.ok && r.status !== 404) throw new Error('prices ' + r.status);
      const got = new Map((r.ok ? await r.json() : []).map(x => [x.sku, x]));
      for (const [sku, q] of part) { const x = got.get(sku), v = x?.sell ? { k: x.sell.keys || 0, m: x.sell.metal || 0, t: x.time, n: x.name } : null; known.set(sku, v); q.done(v); }
    } catch (e) { for (const [, q] of part) q.fail(e); }
  }
  keep();
}
export const keyScrap = async () => { const k = await ask(KEY); if (!k) throw new Error('no key price'); return Math.round(k.m * 9); };
const scrap = (p, key) => p.k * key + Math.round(p.m * 9); // 9 scrap = 1 refined
const GRADE = { 1: 'Genuine', 3: 'Vintage', 5: 'Unusual', 11: 'Strange', 13: 'Haunted', 14: "Collector's", 15: '' };
async function best(skus, key) { // the first is what most people buy; otherwise the cheapest other quality
  const [first, ...rest] = await Promise.all(skus.map(ask)); if (first) return { ...first, sku: skus[0], scrap: scrap(first, key) };
  const other = rest.map((p, i) => p && { ...p, sku: skus[i + 1], scrap: scrap(p, key) }).filter(Boolean).sort((a, b) => a.scrap - b.scrap)[0]; return other || null;
}
/** One item without its paint: {scrap, grade, old} | {free:true} | null when nobody lists it */
export async function itemPrice(g, w = {}) {
  if (w.wp && g.wp) { const s = q => `${g.id};${q};w${w.wp.wear + 1};pk${w.wp.paint}`; return finish(await best([s(15), s(11)], await keyScrap())); }
  if (g.st[w.s]?.n === 'Australium') return finish(await best([`${g.id};11;australium`], await keyScrap()));
  if (g.s !== 'cosmetic' && +g.id >= 190 && +g.id <= 212) return { free: true, scrap: 0 };
  if (!/^\d+$/.test(g.id)) return null;
  return finish(await best([6, 1, 11, 3, 13].map(q => `${g.id};${q}`), await keyScrap()));
}
const finish = p => p && { scrap: p.scrap, name: p.n, grade: GRADE[p.sku.split(';')[1]] || '', old: Date.now() / 1000 - p.t > 90 * 86400 };
export const canPrice = async i => finish(await best([cans[i] + ';6'], await keyScrap()));
const ref = s => (Math.floor(s / 9 * 100 + 1e-6) / 100).toFixed(2).replace(/\.00$/, '');
export const long = (s, key) => { const k = Math.floor(s / key), r = s - k * key; return [k ? `${k} key${k > 1 ? 's' : ''}` : '', r || !k ? `${ref(r)} ref` : ''].filter(Boolean).join(', '); };
export const brief = (s, key) => s >= key ? `${(s / key).toFixed(1).replace(/\.0$/, '')} ${s / key < 1.05 ? 'key' : 'keys'}` : `${ref(s)} ref`;
