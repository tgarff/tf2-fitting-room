// Mixes a war paint: follows the game's layer recipe (texture, multiply, lerp, add, select, sticker) into one texture.
import * as THREE from 'three';

const files = new Map();
const json = f => { if (!files.has(f)) { const p = fetch(`paints/${f}.json`).then(r => { if (!r.ok) throw new Error(f); return r.json(); }); files.set(f, p); p.catch(() => files.delete(f)); } return files.get(f); };

/* The game's own random stream (Park-Miller with a shuffle table), so a seed gives the same pattern. */
class Stream {
  constructor(seed) { this.s = seed < 0 ? seed : -seed; this.y = 0; this.v = []; }
  step() { const k = Math.trunc(this.s / 127773); this.s = 16807 * (this.s - k * 127773) - 2836 * k; if (this.s < 0) this.s += 2147483647; }
  next() {
    if (this.s <= 0 || !this.y) { this.s = Math.max(1, -this.s); for (let j = 39; j >= 0; j--) { this.step(); if (j < 32) this.v[j] = this.s; } this.y = this.v[0]; }
    this.step(); const j = Math.trunc(this.y / 67108864.9375) & 31; this.y = this.v[j]; this.v[j] = this.s; return this.y;
  }
  range([a, b]) { return Math.min(this.next() / 2147483647, 1 - 1.2e-7) * (b - a) + a; }
  coin() { let n; const top = 2147483647 - 2147483648 % 2; do n = this.next(); while (n > top); return n % 2; }
}
const split = seed => { let a = 0, b = 0; for (let n = 0; n < 16; n++) { a |= (seed >>> 2 * n & 1) << n; b |= (seed >>> 2 * n + 1 & 1) << n; } return [new Stream(a), new Stream(b)]; };

/* recent layer textures only: they are big, and phones are not */
const recent = new Map();
function layer(path, group, read) {
  const key = path + group; let p = recent.get(key);
  if (p) { recent.delete(key); recent.set(key, p); return p; }
  p = read(path, group ? 720000 : 360000, group).then(t => { if (group) { t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; } return t; });
  recent.set(key, p); p.catch(() => recent.delete(key)); return p;
}
const trim = () => { while (recent.size > 26) { const [k, p] = recent.entries().next().value; recent.delete(k); p.then(t => t.dispose(), () => {}); } };

const VS = `varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }`;
const HEAD = `varying vec2 u;
vec4 enc(vec4 c){ return mix(c*12.92, 1.055*pow(max(c,vec4(1e-6)),vec4(1./2.4))-.055, step(.0031308,c)); }
vec4 dec(vec4 c){ return mix(c/12.92, pow((c+.055)/1.055,vec4(2.4)), step(.04045,c)); }
vec4 lev(vec4 c, vec3 a){ return dec(pow(clamp((enc(c)-a.x)/(a.y-a.x),0.,1.),vec4(a.z))); }
`;
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), scene = new THREE.Scene(), cam = new THREE.Camera(); quad.frustumCulled = false; scene.add(quad);
const programs = new Map();

export async function bake(renderer, { paint, wear, seed }, weapon, team, read, size = 1024) {
  const [base, P] = await Promise.all([json('base'), json(paint)]), W = P.w[weapon]; if (!W) throw new Error('no war paint for ' + weapon);
  const I = base.items[W.d], vars = { ...(W.v || {}), ...(I.d[wear] || {}) };
  for (const h of [I.h, P.h]) for (const [n, v, keep] of h) if (!keep || !(n in vars)) vars[n] = v;
  const val = s => { if (s?.[0] !== '$') return s; const [n, d] = s.slice(1).split('|'); return vars[n] || d; };
  const span = (s, d, f = x => x) => { const v = val(s); if (v == null || v === '') return [d, d]; const n = v.trim().split(/\s+/).map(Number); return [f(n[0]), f(n[1] ?? n[0])]; };
  const point = s => (val(s) || '0 0').trim().split(/\s+/).map(Number);
  const open = n => typeof n === 'number' ? base.ops[n].flatMap(open) : [{ ...n, c: (n.c || []).flatMap(open) }];
  const root = open(typeof W.o === 'number' ? W.o : W.o[wear])[0];

  // random values, in the game's order
  const streams = split(seed >>> 0); let turn = 0;
  const by = x => x / 255, inv = x => x ? 1 / x : x;
  (function roll(n) {
    if (n.o !== 's') {
      const r = streams[turn]; turn = 1 - turn;
      if (n.o === 't') {
        const fu = Number(val(n.fu)) ? r.coin() : 0, fv = Number(val(n.fv)) ? r.coin() : 0, tu = r.range(span(n.tu, 0)), tv = r.range(span(n.tv, 0)), a = r.range(span(n.ro, 0)) * Math.PI / 180, k = r.range(span(n.sc, 1));
        n.lev = levels(r, n); const c = Math.cos(a), s = Math.sin(a), su = fu ? -k : k, sv = fv ? -k : k;
        n.mat = new THREE.Matrix3().set(c * su, -s * sv, c * su * tu - s * sv * tv, s * su, c * sv, s * su * tu + c * sv * tv, 0, 0, 1);
        n.path = (team ? val(n.b) : val(n.r)) || val(n.x) || '';
      } else if (n.o === 'k') {
        const all = n.st.map(([f, w]) => [val(f), Number(val(w)) || 0]); let q = r.range([0, all.reduce((t, x) => t + x[1], 0)]);
        n.path = (all.find(x => q < x[1] || (q -= x[1], false)) || all[0])[0]; n.lev = levels(r, n);
        const bl = point(n.bl), tl = point(n.tl), tr = point(n.tr);
        n.mat = new THREE.Matrix3().set(tr[0] - tl[0], bl[0] - tl[0], tl[0], tr[1] - tl[1], bl[1] - tl[1], tl[1], 0, 0, 1).invert();
      } else levels(r, n);
    }
    n.c.forEach(roll);
  })(root);
  function levels(r, n) { const b = r.range(span(n.ab, 0, by)), o = r.range(span(n.ao, 1, by)), g = r.range(span(n.ag, 1, inv)); return new THREE.Vector3(b, b + (o || 1e-4), g); }

  // gather textures
  const tidy = p => p.toLowerCase().replace(/\\/g, '/').replace(/\.(tga|vtf)$/, ''), jobs = [];
  (function gather(n) {
    const want = (k, p, group, soft) => { p = tidy(p); if (p === 'patterns/blank_white') return; jobs.push(layer(p, group, read).then(t => { n[k] = t; }, e => { if (!soft) console.warn('layer', p, e.message); })); };
    if (n.o === 't' && n.path) want('tex', n.path, false); if (n.o === 's') want('tex', val(n.g), true);
    if (n.o === 'k') { want('tex', n.path, false); want('spec', tidy(n.path) + '_s', false, true); }
    n.c.forEach(gather);
  })(root);
  await Promise.all(jobs);

  const spare = [];
  const count = n => { const s = new Set(); (function w(q) { if (q.tex) s.add(q.tex); if (q.spec) s.add(q.spec); q.c.forEach(w); })(n); return s.size; };
  const target = mips => new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, colorSpace: THREE.SRGBColorSpace, generateMipmaps: mips, minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 });
  function render(n, mips) {
    // phones allow 16 textures at once: bake the biggest branch first if a recipe needs more
    while (count(n) > 15) { let big = null; (function f(q) { q.c.forEach(k => { const m = count(k); if (m <= 15 && m > 2 && (!big || m > count(big))) big = k; f(k); }); })(n); if (!big) break; const t = render(big, false); spare.push(t); Object.assign(big, { o: 't', c: [], tex: t.texture, spec: null, mat: new THREE.Matrix3(), lev: new THREE.Vector3(0, 1, 1) }); }
    const uni = {}, ids = new Map(); let decl = '', k = 0;
    const id = t => { if (!ids.has(t)) { const q = 's' + ids.size; ids.set(t, q); uni[q] = { value: t }; decl += `uniform sampler2D ${q};\n`; } return ids.get(t); };
    const add = (type, value) => { const q = 'p' + k++; uni[q] = { value }; decl += `uniform ${type} ${q};\n`; return q; };
    const flat = l => l.x === 0 && l.y === 1 && l.z === 1;
    const look = q => { if (!q.tex) return 'vec4(1.)'; const c = `texture2D(${id(q.tex)},(${add('mat3', q.mat)}*vec3(u,1.)).xy)`; return `lev2(${c},${add('vec3', q.lev)},${add('float', flat(q.lev) ? 0 : 1)})`; };
    const code = q => {
      if (q.o === 't') return look(q);
      if (q.o === 'm') return q.c.length ? '(' + q.c.map(code).join('*') + ')' : 'vec4(1.)';
      if (q.o === 'a') return '(' + q.c.map(code).join('+') + ')';
      if (q.o === 'l') return `mix(${code(q.c[0])},${code(q.c[1])},vec4(clamp((${code(q.c[2])}).r,0.,1.)))`;
      if (q.o === 's') { if (!q.tex) return 'vec4(0.)'; const on = q.sel.map(v => Number(val(v)) || 0).filter(v => v > 0).slice(0, 16); while (on.length < 16) on.push(-99); return `pick(texture2D(${id(q.tex)},u).r*255.,${add('float', on)})`.replace(/p(\d+)\)$/, 'p$1)'); }
      if (q.o === 'k') { const inner = q.c[0] ? code(q.c[0]) : 'vec4(0.)'; if (!q.tex) return inner; const m = add('mat3', q.mat); return `stick(${inner},${look(q)},${q.spec ? `texture2D(${id(q.spec)},(${m}*vec3(u,1.)).xy).r` : '0.'})`; }
      return 'vec4(1.)';
    };
    const body = code(n); decl = decl.replace(/uniform float (p\d+);/g, (m, q) => Array.isArray(uni[q].value) ? `uniform float ${q}[16];` : m);
    const src = HEAD + `vec4 lev2(vec4 c, vec3 a, float on){ return on>0.? lev(c,a) : c; }
vec4 pick(float v, float s[16]){ float r=0.; for(int i=0;i<16;i++) if(abs(v-s[i])<8.) r=1.; return vec4(r); }
vec4 stick(vec4 a, vec4 b, float sp){ return vec4(mix(a.rgb,b.rgb,b.a), mix(a.a,sp,b.a)); }
` + decl + `void main(){ gl_FragColor=clamp(${body},0.,1.); }`;
    let mat = programs.get(src); if (!mat) { mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: src, depthTest: false, depthWrite: false, uniforms: {} }); programs.set(src, mat); }
    // three.js holds on to the first uniforms object, so refill it instead of swapping it
    for (const q in uni) if (mat.uniforms[q]) mat.uniforms[q].value = uni[q].value; else mat.uniforms[q] = uni[q];
    mat.uniformsNeedUpdate = true; quad.material = mat;
    const rt = target(mips), old = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(old); return rt;
  }
  const rt = render(root, true); spare.forEach(t => t.dispose()); trim();
  return { texture: rt.texture, override: W.m, dispose: () => rt.dispose() };
}
export const paintList = () => json('index');
