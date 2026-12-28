// Loads Source-engine models (MDL / VVD / VTX / VTF / VMT) and shows a dressed character.
import * as THREE from 'three';
import { bake } from './paint.js?v=10';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const HOST = 'https://tf2content.loadout.tf/';
const FILE = ['scout', 'soldier', 'pyro', 'demo', 'heavy', 'engineer', 'medic', 'sniper', 'spy'];

/* ---------- fetching ---------- */
const cache = new Map();
const once = (key, fn) => {
  if (!cache.has(key)) { const p = fn(); cache.set(key, p); p.catch(() => cache.delete(key)); }
  return cache.get(key);
};
async function get(path, range) {
  const url = HOST + encodeURI(path.toLowerCase().replace(/\\/g, '/').replace(/\/+/g, '/'));
  for (let n = 0; ; n++) {
    try {
      const r = await fetch(url, range ? { headers: { Range: `bytes=${range[0]}-${range[1]}` } } : undefined);
      if (r.status === 404 || r.status === 403) throw Object.assign(new Error('missing ' + path), { missing: true });
      if (!r.ok) throw new Error(r.status + ' ' + path);
      return r;
    } catch (e) { if (e.missing || n >= 2) throw e; await new Promise(k => setTimeout(k, 500 * 2 ** n)); }
  }
}
const buf = (path, range) => get(path, range).then(r => r.arrayBuffer());

/* ---------- models ---------- */
class Bin extends DataView {
  i(o) { return this.getInt32(o, true); } f(o) { return this.getFloat32(o, true); }
  s16(o) { return this.getInt16(o, true); } u16(o) { return this.getUint16(o, true); }
  v3(o) { return new THREE.Vector3(this.f(o), this.f(o + 4), this.f(o + 8)); }
  str(o) { let s = '', c; while ((c = this.getUint8(o++))) s += String.fromCharCode(c); return s; }
}
const loadModel = path => once('mdl:' + path, async () => {
  const stem = path.toLowerCase().replace(/\.mdl$/, '');
  const [a, b, c] = await Promise.all([buf(stem + '.mdl'), buf(stem + '.vvd'), buf(stem + '.dx90.vtx')]);
  return parseModel(new Bin(a), new Bin(b), new Bin(c));
});
function parseModel(m, v, x) {
  const bones = [];
  for (let k = 0, o = m.i(160); k < m.i(156); k++, o += 216) {
    const inv = new THREE.Matrix4(), e = [];
    for (let j = 0; j < 12; j++) e.push(m.f(o + 96 + j * 4));
    inv.set(...e, 0, 0, 0, 1);
    bones.push({ name: m.str(o + m.i(o)).toLowerCase(), parent: m.i(o + 4), inv, bind: inv.clone().invert(),
      pos: m.v3(o + 32), quat: new THREE.Quaternion(m.f(o + 44), m.f(o + 48), m.f(o + 52), m.f(o + 56)) });
  }
  const textures = [], dirs = [], skins = [];
  for (let k = 0, o = m.i(208); k < m.i(204); k++, o += 64) textures.push(m.str(o + m.i(o)));
  for (let k = 0; k < m.i(212); k++) dirs.push(m.str(m.i(m.i(216) + k * 4)));
  const refs = m.i(220);
  for (let k = 0; k < m.i(224); k++) skins.push(Array.from({ length: refs }, (_, j) => m.s16(m.i(228) + 2 * (k * refs + j))));

  // LOD 0 vertices, after fixups
  const order = [], fixups = v.i(48), total = v.i(16);
  if (fixups) for (let k = 0, o = v.i(52); k < fixups; k++, o += 12) for (let j = 0; j < v.i(o + 8); j++) order.push(v.i(o + 4) + j);
  else for (let k = 0; k < total; k++) order.push(k);
  const vdata = v.i(56), tdata = v.i(60), parts = [];

  for (let bp = 0; bp < m.i(232); bp++) {
    const mo = m.i(236) + 16 * bp, xo = x.i(32) + 8 * bp, part = { name: m.str(mo + m.i(mo)).toLowerCase(), models: [] };
    for (let k = 0; k < m.i(mo + 4); k++) {
      const model = mo + m.i(mo + 12) + 148 * k, xm = xo + x.i(xo + 4) + 8 * k, lod = xm + x.i(xm + 4), meshes = [];
      const base = m.i(model + 84) / 48;
      for (let j = 0; j < m.i(model + 72); j++) {
        const me = model + m.i(model + 76) + 116 * j, xme = lod + x.i(lod + 4) + 9 * j;
        const pos = [], nor = [], uv = [], tan = [], si = [], sw = [], idx = [];
        const vbase = base + m.i(me + 12);
        for (let g = 0; g < x.i(xme); g++) {
          const sg = xme + x.i(xme + 4) + 25 * g, start = pos.length / 3, vo = sg + x.i(sg + 4), io = sg + x.i(sg + 12);
          for (let q = 0; q < x.i(sg); q++) {
            const id = order[vbase + x.u16(vo + 9 * q + 4)], o = vdata + 48 * id, n = v.getUint8(o + 15), t = tdata + 16 * id;
            tan.push(v.f(t), v.f(t + 4), v.f(t + 8), v.f(t + 12));
            pos.push(v.f(o + 16), v.f(o + 20), v.f(o + 24)); nor.push(v.f(o + 28), v.f(o + 32), v.f(o + 36)); uv.push(v.f(o + 40), v.f(o + 44));
            for (let w = 0; w < 4; w++) { si.push(w < n ? v.getUint8(o + 12 + w) : 0); sw.push(w < n ? v.f(o + 4 * w) : 0); }
          }
          // Source winds triangles clockwise
          for (let q = 0; q + 2 < x.i(sg + 8); q += 3) idx.push(start + x.u16(io + 2 * q), start + x.u16(io + 2 * q + 4), start + x.u16(io + 2 * q + 2));
        }
        if (!idx.length) continue;
        const eye = m.i(me + 24) === 1;
        if (eye) { // eyes are textured by projecting the iris along the gaze direction
          const e = model + m.i(model + 104) + 172 * m.i(me + 28), bone = bones[m.i(e + 4)].bind;
          const org = m.v3(e + 8).applyMatrix4(bone), up = m.v3(e + 28).transformDirection(bone), fwd = m.v3(e + 40).transformDirection(bone);
          const right = new THREE.Vector3().crossVectors(fwd, up).normalize(), scale = m.f(e + 60), p = new THREE.Vector3();
          for (let q = 0; q < pos.length / 3; q++) {
            p.fromArray(pos, q * 3).sub(org);
            uv[q * 2] = 0.5 - p.dot(right) * scale; uv[q * 2 + 1] = 0.5 - p.dot(up) * scale;
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
        geo.setAttribute('tangent', new THREE.Float32BufferAttribute(tan, 4)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
        geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); geo.setIndex(idx);
        meshes.push({ geo, ref: m.i(me), eye });
      }
      part.models.push(meshes);
    }
    parts.push(part);
  }
  return { bones, textures, dirs, skins, parts };
}

/* ---------- materials ---------- */
function parseVMT(text) {
  const t = [...text.replace(/\/\/.*$/gm, '').matchAll(/"([^"]*)"|([{}])|([^\s{}"]+)/g)].map(q => q[2] ? { b: q[2] } : { s: q[1] ?? q[3] });
  let p = 0;
  const block = () => {
    const o = {};
    while (p < t.length) {
      const k = t[p++]; if (k.b) return o;
      const n = t[p++]; if (!n) return o;
      const key = k.s.toLowerCase();
      if (n.b === '{') o[key] = Object.assign(o[key] || {}, block()); else if (n.b) return o; else o[key] = n.s;
    }
    return o;
  };
  const shader = (t[p++]?.s || '').toLowerCase(); p++;
  const o = block();
  for (const k of Object.keys(o)) if (/^>=?dx(80|81|90)/.test(k) && typeof o[k] === 'object') Object.assign(o, o[k]);
  return { shader, ...o };
}
const loadVMT = path => once('vmt:' + path, async () => {
  const m = parseVMT(await (await get('materials/' + path + '.vmt')).text());
  if (m.shader !== 'patch' || !m.include) return m;
  const base = await loadVMT(m.include.toLowerCase().replace(/\\/g, '/').replace(/^materials\//, '').replace(/\.vmt$/, ''));
  return { ...base, ...(m.insert || {}), ...(m.replace || {}) };
});
async function findVMT(name, dirs) {
  for (const d of [...dirs, '']) {
    try { return await loadVMT((d + name).toLowerCase().replace(/\\/g, '/')); } catch (e) { if (!e.missing) throw e; }
  }
  return null;
}
const colour = s => {
  const n = (String(s).match(/-?[\d.]+/g) || []).map(Number); if (n.length < 3) return null;
  return n.slice(0, 3).map(c => String(s).includes('{') ? c / 255 : c);
};

/* VTF textures: mips are stored smallest first, so a byte cap simply stops at a smaller size. */
const loadVTF = (path, cap, data3 = false) => once('vtf:' + path + cap + data3, () => readVTF(path, cap, data3));
export async function readVTF(path, cap, data3 = false) {
  const data = await buf('materials/' + path.replace(/\.vtf$/i, '') + '.vtf', [0, cap - 1]), d = new Bin(data);
  const W = d.u16(16), H = d.u16(18), flags = d.i(20), frames = Math.max(1, d.u16(24)), fmt = d.i(52), mips = d.getUint8(56);
  let at = d.i(12);
  const size = (f, w, h) => f === 13 || f === 20 ? Math.ceil(w / 4) * Math.ceil(h / 4) * 8 : f === 14 || f === 15 ? Math.ceil(w / 4) * Math.ceil(h / 4) * 16
    : w * h * ({ 0: 4, 1: 4, 2: 3, 3: 3, 5: 1, 6: 2, 11: 4, 12: 4, 16: 4 }[f] || 4);
  if (d.i(8) >= 3) { for (let k = 0; k < d.i(68); k++) { const o = 80 + 8 * k; if (d.getUint8(o) === 0x30 && !d.getUint8(o + 1)) at = d.i(o + 4); } }
  else at += size(d.i(57), d.getUint8(61), d.getUint8(62));
  const cube = !!(flags & 0x4000), faces = cube ? (d.i(8) < 5 && d.u16(26) !== 0xffff ? 7 : 6) : 1;
  let best = null;
  for (let k = mips - 1; k >= 0; k--) {
    const w = Math.max(1, W >> k), h = Math.max(1, H >> k), n = size(fmt, w, h);
    if (at + n * (cube ? faces : 1) > data.byteLength) break;
    if (Math.max(w, h) <= (cube ? 128 : 1024)) best = { w, h, at, n };
    at += n * frames * faces;
  }
  if (!best) throw new Error('unreadable texture ' + path);
  if (cube) {
    const c = new THREE.CubeTexture(Array.from({ length: 6 }, (_, k) => { const f = new THREE.DataTexture(decode(new Uint8Array(data), best.at + k * best.n, best.w, best.h, fmt), best.w, best.h); f.needsUpdate = true; return f; }));
    c.format = THREE.RGBAFormat; c.colorSpace = THREE.SRGBColorSpace; c.generateMipmaps = true; c.minFilter = THREE.LinearMipmapLinearFilter; c.magFilter = THREE.LinearFilter; c.needsUpdate = true; return c;
  }
  const tex = new THREE.DataTexture(decode(new Uint8Array(data), best.at, best.w, best.h, fmt), best.w, best.h, THREE.RGBAFormat);
  tex.colorSpace = data3 ? THREE.NoColorSpace : THREE.SRGBColorSpace; tex.generateMipmaps = true; tex.anisotropy = 4;
  tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
  tex.wrapS = flags & 4 ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; tex.wrapT = flags & 8 ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.needsUpdate = true; return tex;
}
function decode(s, p, w, h, fmt) {
  const out = new Uint8Array(w * h * 4);
  if (fmt === 13 || fmt === 14 || fmt === 15 || fmt === 20) {
    const c = new Uint8Array(16), al = new Uint8Array(8);
    for (let by = 0; by < h; by += 4) for (let bx = 0; bx < w; bx += 4) {
      let a = -1;
      if (fmt === 14 || fmt === 15) { a = p; p += 8; }
      const c0 = s[p] | s[p + 1] << 8, c1 = s[p + 2] | s[p + 3] << 8;
      [c0, c1].forEach((q, k) => { c[k * 4] = (q >> 11) * 255 / 31; c[k * 4 + 1] = (q >> 5 & 63) * 255 / 63; c[k * 4 + 2] = (q & 31) * 255 / 31; c[k * 4 + 3] = 255; });
      const four = c0 > c1 || a >= 0;
      for (let k = 0; k < 3; k++) { c[8 + k] = four ? (2 * c[k] + c[4 + k]) / 3 : (c[k] + c[4 + k]) / 2; c[12 + k] = four ? (c[k] + 2 * c[4 + k]) / 3 : 0; }
      c[11] = 255; c[15] = four ? 255 : 0;
      if (fmt === 15) {
        const a0 = al[0] = s[a], a1 = al[1] = s[a + 1];
        for (let k = 1; k < 7; k++) al[k + 1] = a0 > a1 ? ((7 - k) * a0 + k * a1) / 7 : k < 5 ? ((5 - k) * a0 + k * a1) / 5 : k === 5 ? 0 : 255;
      }
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
        if (bx + x >= w || by + y >= h) continue;
        const o = ((by + y) * w + bx + x) * 4, q = (s[p + 4 + y] >> 2 * x & 3) * 4, n = y * 4 + x;
        out[o] = c[q]; out[o + 1] = c[q + 1]; out[o + 2] = c[q + 2];
        if (fmt === 15) { const bit = n * 3, b = a + 2 + (bit >> 3); out[o + 3] = al[(s[b] | (bit >> 3 < 5 ? s[b + 1] : 0) << 8) >> (bit & 7) & 7]; }
        else out[o + 3] = fmt === 14 ? (s[a + (n >> 1)] >> (n & 1) * 4 & 15) * 17 : c[q + 3];
      }
      p += 8;
    }
    return out;
  }
  const L = { 0: [0, 1, 2, 3, 4], 1: [3, 2, 1, 0, 4], 2: [0, 1, 2, -1, 3], 3: [2, 1, 0, -1, 3], 5: [0, 0, 0, -1, 1], 6: [0, 0, 0, 1, 2], 11: [1, 2, 3, 0, 4], 12: [2, 1, 0, 3, 4], 16: [2, 1, 0, -1, 4] }[fmt];
  if (!L) throw new Error('texture format ' + fmt);
  for (let k = 0; k < w * h; k++, p += L[4]) for (let j = 0; j < 4; j++) out[k * 4 + j] = L[j] < 0 ? 255 : s[p + L[j]];
  return out;
}

const VERT = `#include <common>
#include <skinning_pars_vertex>
attribute vec4 tangent; varying vec2 vUv; varying vec3 vN,vV,vT,vB;
void main(){ vUv=uv;
#include <skinbase_vertex>
#include <beginnormal_vertex>
#include <skinnormal_vertex>
#include <defaultnormal_vertex>
#include <begin_vertex>
#include <skinning_vertex>
vec3 tg=tangent.xyz;
#ifdef USE_SKINNING
tg=(skinMatrix*vec4(tg,0.)).xyz;
#endif
vec4 mv=modelViewMatrix*vec4(transformed,1.); vN=transformedNormal; vT=normalMatrix*tg; vB=cross(vN,vT)*tangent.w; vV=-mv.xyz; gl_Position=projectionMatrix*mv; }`;
/* Follows how Source lights phong models: half-lambert diffuse through the item's light ramp, masked
   specular with ranged fresnel, rim light, and tinted reflections. Lights stay fixed to the viewer,
   like the in-game loadout screen. */
const FRAG = `uniform sampler2D map,bump,warp,expo,illum; uniform samplerCube env;
uniform vec3 tint,ptint,etint,itint,franges; uniform float mask,over,cut,fade,blend,unlit;
uniform float hasBump,hasWarp,hasExpo,hasIllum,hasEnv,phong,pexp,pboost,albedo,baseMask,invMask,rim,rexp,rboost,rmask,half_,eye,selfi,eMask,eFres,efac; uniform vec3 sfres;
varying vec2 vUv; varying vec3 vN,vV,vT,vB;
vec3 ambient(vec3 n){ return mix(vec3(.17,.15,.15),vec3(.36,.40,.46),n.y*.5+.5)+vec3(.05,.045,.04)*max(n.z,0.); }
vec3 ramp(float d){ float h=half_>0.? d*.5+.5 : max(d,0.); return hasWarp>0.? 2.*texture2D(warp,vec2(clamp(h,.004,.996),.5)).rgb : vec3(half_>0.?h*h:h); }
vec3 studio(vec3 q){ return mix(vec3(.10,.09,.09),vec3(.75,.8,.88),smoothstep(-.35,.8,q.y))+vec3(1.1,1.,.85)*pow(max(dot(q,normalize(vec3(.5,.62,.6))),0.),10.); }
void main(){ vec4 t=texture2D(map,vUv); if(cut>0.&&t.a<cut) discard;
vec3 c=mix(t.rgb*tint, mix(t.rgb,mix(t.rgb*tint,tint,over),t.a), mask);
if(unlit>0.){ gl_FragColor=vec4(c, blend>0.? t.a*fade : 1.); }
else {
vec4 nt=hasBump>0.? texture2D(bump,vUv) : vec4(.5,.5,1.,hasBump<0.?1.:0.);
vec3 m=nt.xyz*2.-1., n=normalize(vN), v=normalize(vV);
if(hasBump>0.) n=normalize(m.x*normalize(vT+1e-5)+m.y*normalize(vB+1e-5)+m.z*n);
if(!gl_FrontFacing) n=-n;
float nv=clamp(dot(n,v),0.,1.), f=1.-nv, f2=f*f;
float fr=f2>.5? mix(franges.y,franges.z,2.*f2-1.) : mix(franges.x,franges.y,2.*f2);
vec4 et=hasExpo>0.? texture2D(expo,vUv) : vec4(0.,1.,1.,1.);
float ex=pexp>0.? pexp : hasExpo>0.? 1.+efac*et.r : 5., sm=mix(nt.a,t.a,baseMask); if(invMask>0.) sm=1.-sm;
vec3 r=reflect(-v,n), diff=ambient(n), sp=vec3(0.), rl=vec3(0.);
vec3 L[3]; L[0]=normalize(vec3(.5,.62,.6)); L[1]=normalize(vec3(-.85,.12,.35)); L[2]=normalize(vec3(-.35,.5,-.8));
vec3 C[3]; C[0]=vec3(.98,.90,.78); C[1]=vec3(.13,.17,.23); C[2]=vec3(.30,.33,.38);
for(int i=0;i<3;i++){ float d=dot(n,L[i]), rlv=max(dot(r,L[i]),0.), s=clamp(d,0.,1.);
diff+=ramp(d)*C[i]*(i==0?1.:.7); sp+=pow(rlv,ex)*s*C[i]; rl+=pow(rlv,rexp)*s*C[i]; }
vec3 o=c*diff;
if(phong>0.){ sp*=sm*pboost*fr;
float rf=f2*f2*mix(1.,et.a,rmask);
if(rim>0.){ sp=max(sp,rl*rf); }
sp*=mix(ptint,c,albedo*et.g);
if(rim>0.) sp+=ambient(-v)*rboost*rf*clamp(n.y,0.,1.);
o+=sp; }
if(hasEnv!=0.){ vec3 e=hasEnv>0.? textureCube(env,vec3(-r.z,-r.x,r.y)).rgb : studio(r)*.6;
o+=e*etint*(eMask>1.5? t.a : eMask>.5? nt.a : eMask<-.5? 1.-t.a : 1.)*mix(1.,phong>0.?fr:f2*f2*f,eFres); }
if(selfi>0.) o=mix(o,c*itint,clamp(mix(sfres.x,sfres.y,pow(nv,sfres.z)),0.,1.)*(hasIllum>0.? texture2D(illum,vUv).rgb : vec3(t.a*(1.-mask))));
if(eye>0.) o*=.82;
gl_FragColor=vec4(o, blend>0.? t.a*fade : 1.); }
#include <colorspace_fragment>
}`;
const NONE = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); NONE.needsUpdate = true;
const NOCUBE = new THREE.CubeTexture(Array.from({ length: 6 }, () => { const f = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); f.needsUpdate = true; return f; })); NOCUBE.needsUpdate = true;
async function makeMaterial(name, dirs, eye, cap, paint, team, skin) {
  let v = await findVMT(name, dirs);
  const wp = skin && v?.proxies?.weaponskin ? skin : null;
  if (wp?.override) { const o = await findVMT(wp.override, ['']); if (o) v = o; }
  if (!v || v['$no_draw'] === '1') return null;
  const tex = (eye && v['$iris']) || v['$basetexture'];
  const on = k => Number(v[k]) > 0;
  const num = (k, d) => { const n = parseFloat(v[k]); return Number.isFinite(n) ? n : d; };
  const vec = (k, d) => { const c = v[k] && colour(v[k]); return new THREE.Vector3(...(c || (Array.isArray(d) ? d : [num(k, d), num(k, d), num(k, d)]))); };
  let map;
  try { map = wp ? wp.texture : await loadVTF((tex || 'vgui/white').toLowerCase().replace(/\\/g, '/'), cap); }
  catch (e) { if (!e.missing && !/unreadable|format/.test(e.message)) throw e; map = new THREE.DataTexture(new Uint8Array([150, 150, 150, 255]), 1, 1); map.needsUpdate = true; }
  const tinted = !!v.proxies?.itemtintcolor, sub = tinted && on('$blendtintbybasealpha');
  let tint = [1, 1, 1];
  if (tinted && paint) tint = new THREE.Color(paint).toArray();
  else {
    const c = colour((tinted && v['$colortint_base']) || v['$color2'] || '');
    if (c && c.some(q => q > 0)) tint = String(tinted && v['$colortint_base'] || v['$color2']).includes('{') ? new THREE.Color().setRGB(...c, THREE.SRGBColorSpace).toArray() : c;
  }
  const additive = on('$additive'), blend = on('$translucent') || additive;
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: blend, depthWrite: !blend,
    side: on('$nocull') ? THREE.DoubleSide : THREE.FrontSide, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: Object.fromEntries(Object.entries({
      map, tint: new THREE.Vector3(...tint), mask: sub ? 1 : 0, over: sub ? num('$blendtintcoloroverbase', 0) : 0,
      cut: on('$alphatest') ? num('$alphatestreference', 0) || 0.5 : 0, fade: num('$alpha', 1), blend: blend ? 1 : 0, unlit: /unlit/.test(v.shader) ? 1 : 0,
      bump: NONE, warp: NONE, expo: NONE, illum: NONE, env: NOCUBE, hasBump: v['$bumpmap'] ? 0 : -1, hasWarp: 0, hasExpo: 0, hasIllum: 0, hasEnv: 0,
      phong: on('$phong') ? 1 : 0, pexp: num('$phongexponent', 0), pboost: num('$phongboost', 1), albedo: on('$phongalbedotint') ? 1 : 0,
      ptint: vec('$phongtint', 1), franges: vec('$phongfresnelranges', [0, 0.5, 1]), baseMask: on('$basemapalphaphongmask') ? 1 : 0, invMask: on('$invertphongmask') ? 1 : 0,
      rim: on('$rimlight') ? 1 : 0, rexp: num('$rimlightexponent', 4), rboost: num('$rimlightboost', 1), rmask: on('$rimmask') ? 1 : 0,
      half_: on('$phong') || on('$halflambert') || eye ? 1 : 0, selfi: on('$selfillum') ? 1 : 0, itint: vec('$selfillumtint', 1), eye: eye ? 1 : 0,
      etint: vec('$envmaptint', 1), eMask: on('$basealphaenvmapmask') ? -1 : on('$normalmapalphaenvmapmask') || on('$bumpmapalphaphongmask') ? 1 : 0, eFres: num('$envmapfresnel', 0), efac: num('$phongexponentfactor', 149), sfres: on('$selfillumfresnel') ? vec('$selfillumfresnelminmaxexp', [0, 1, 1]) : new THREE.Vector3(1, 1, 1),
    }).map(([k, value]) => [k, { value }])) });
  // Fine detail streams in afterwards, so the character shows up just as fast.
  const u = mat.uniforms, add = (key, slot, flag, cap, sharp = true) => {
    const p = v[key]; if (!p) return; const n = p.toLowerCase().replace(/\\/g, '/').replace(/\.vtf$/, '');
    if (key === '$envmap' && n === 'env_cubemap') { u.hasEnv.value = -1; return; }
    loadVTF(n, cap, sharp).then(x => { if (!!x.isCubeTexture !== (slot === 'env')) return; if (slot === 'warp') { x.wrapS = x.wrapT = THREE.ClampToEdgeWrapping; x.generateMipmaps = false; x.minFilter = THREE.LinearFilter; x.needsUpdate = true; } u[slot].value = x; u[flag].value = 1; }, () => {});
  };
  if (!u.unlit.value) {
    const big = cap > 1e6;
    add('$bumpmap', 'bump', 'hasBump', big ? 360000 : 180000); add('$lightwarptexture', 'warp', 'hasWarp', 200000);
    add('$phongexponenttexture', 'expo', 'hasExpo', big ? 180000 : 90000); add('$envmap', 'env', 'hasEnv', 700000, false);
    if (u.selfi.value) add('$selfillummask', 'illum', 'hasIllum', 90000);
  }
  mat.userData.vmt = v;
  return mat;
}

/* ---------- a posed model in the scene ---------- */
class Actor {
  constructor(model) {
    this.model = model; this.group = new THREE.Group(); this.meshes = [];
    this.bones = model.bones.map(b => { const o = new THREE.Bone(); o.matrixAutoUpdate = false; o.matrix.copy(b.bind); this.group.add(o); return o; });
    this.skeleton = new THREE.Skeleton(this.bones, model.bones.map(b => b.inv));
    this.index = new Map(model.bones.map((b, k) => [b.name, k]));
    this.local = model.bones.map(b => new THREE.Matrix4().compose(b.pos, b.quat, new THREE.Vector3(1, 1, 1)));
  }
  async build({ skin = 0, override, cap = 360000, paint, team, wp, weapon, renderer }) {
    if (wp) this.wp = await bake(renderer, wp, weapon, team, readVTF);
    const m = this.model, fam = m.skins[skin] || m.skins[0] || [], jobs = new Map();
    const mat = (ref, eye) => { const name = m.textures[fam[ref] ?? ref], k = name + eye; if (!jobs.has(k)) jobs.set(k, makeMaterial(override || name, override ? [''] : m.dirs, eye, cap, paint, team, this.wp)); return jobs.get(k); };
    for (const part of m.parts) part.models.forEach((meshes, n) => meshes.forEach(q => this.meshes.push({ ...q, part: part.name, n, mat: mat(q.ref, q.eye) })));
    await Promise.all(this.meshes.map(async q => {
      const material = await q.mat; if (!material) return;
      q.mesh = new THREE.SkinnedMesh(q.geo, material); q.mesh.frustumCulled = false; q.mesh.visible = q.n === 0;
      q.mesh.bind(this.skeleton, new THREE.Matrix4()); q.mesh.bindMode = 'attached';
      this.group.add(q.mesh);
    }));
    return this;
  }
  bodygroups(set) { for (const q of this.meshes) if (q.mesh) q.mesh.visible = q.n === (set[q.part] ?? 0); }
  follow(master) { // bonemerge: shared bones copy the wearer, the rest keep their own offset
    this.model.bones.forEach((b, k) => {
      const j = master.index.get(b.name), M = this.bones[k].matrix;
      if (j !== undefined) M.copy(master.bones[j].matrix);
      else if (b.parent >= 0) M.multiplyMatrices(this.bones[b.parent].matrix, this.local[k]);
      else M.copy(this.local[k]);
    });
  }
  dispose() { this.group.removeFromParent(); this.skeleton.dispose(); this.wp?.dispose(); for (const q of this.meshes) q.mesh?.material.dispose(); }
}

/* ---------- idle poses ---------- */
let poseIndex;
const loadPose = (cls, name) => once(`pose:${cls}:${name}`, async () => {
  poseIndex ||= fetch('poses.json').then(r => r.json());
  const P = (await poseIndex)[cls], [at, len, frames] = P.seq[name] || P.seq.MELEE;
  const d = new Bin(await buf(`models/player/${cls}_animations.mdl`, [at, at + len - 1]));
  const tracks = new Map(P.bones.map(([n, pos, q]) => [n, { pos: [new THREE.Vector3(...pos)], rot: [new THREE.Quaternion(...q)] }]));
  const f16 = h => { const e = h >> 10 & 31, f = h & 1023; return (h & 32768 ? -1 : 1) * (e ? 2 ** (e - 15) * (1 + f / 1024) : 2 ** -14 * f / 1024); };
  const value = (o, axis, frame) => {
    const off = d.s16(o + 2 * axis); if (!off) return 0;
    let q = o + off, k = frame, valid, total;
    while ((valid = d.getUint8(q), total = d.getUint8(q + 1)) <= k) { if (!total) return 0; k -= total; q += 2 + 2 * valid; }
    return d.s16(q + 2 * (k < valid ? k + 1 : valid));
  };
  for (let o = 0; ;) {
    const id = d.getUint8(o); if (id === 255 || !P.bones[id]) break;
    const fl = d.getUint8(o + 1), next = d.s16(o + 2), [n, pos, , rot, ps, rs] = P.bones[id], t = tracks.get(n);
    let p = o + 4;
    if (fl & 2) { const x = (d.u16(p) - 32768) / 32768, y = (d.u16(p + 2) - 32768) / 32768, z = ((d.u16(p + 4) & 32767) - 16384) / 16384;
      const w = Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z)); t.rot = [new THREE.Quaternion(x, y, z, d.u16(p + 4) & 32768 ? -w : w)]; p += 6; }
    if (fl & 32) { const b = d.getBigUint64(p, true), g = s => (Number(b >> BigInt(s) & 0x1fffffn) - 1048576) / 1048576.5, x = g(0), y = g(21), z = g(42);
      const w = Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z)); t.rot = [new THREE.Quaternion(x, y, z, b >> 63n ? -w : w)]; p += 8; }
    if (fl & 1) { t.pos = [new THREE.Vector3(f16(d.u16(p)), f16(d.u16(p + 2)), f16(d.u16(p + 4)))]; p += 6; }
    if (fl & 8) { const at = p; t.rot = Array.from({ length: frames }, (_, f) => new THREE.Quaternion().setFromEuler(new THREE.Euler(...[0, 1, 2].map(a => value(at, a, f) * rs[a] + rot[a]), 'ZYX'))); p += 6; }
    if (fl & 4) { const at = p; t.pos = Array.from({ length: frames }, (_, f) => new THREE.Vector3(...[0, 1, 2].map(a => value(at, a, f) * ps[a] + pos[a]))); }
    if (!next) break; o += next;
  }
  return { tracks, frames };
});
const ONE = new THREE.Vector3(1, 1, 1), tp = new THREE.Vector3(), tq = new THREE.Quaternion(), tm = new THREE.Matrix4();
function applyPose(actor, pose, time) {
  const span = pose.frames - 1, f = span > 0 ? time * 30 % span : 0, a = Math.floor(f), t = f - a;
  actor.model.bones.forEach((b, k) => {
    const tr = pose.tracks.get(b.name), M = actor.bones[k].matrix;
    if (tr) {
      tr.pos.length > 1 ? tp.lerpVectors(tr.pos[a], tr.pos[a + 1], t) : tp.copy(tr.pos[0]);
      tr.rot.length > 1 ? tq.slerpQuaternions(tr.rot[a], tr.rot[a + 1], t) : tq.copy(tr.rot[0]);
      tm.compose(tp, tq, ONE);
    } else tm.copy(actor.local[k]);
    b.parent >= 0 ? M.multiplyMatrices(actor.bones[b.parent].matrix, tm) : M.copy(tm);
  });
}

/* ---------- viewer ---------- */
function fitPoints(pts, f, aspect) { // grow the distance until every point is inside the frame, then center what is seen
  const span = k => { let a = 1e9, b = -1e9; for (const q of pts) { a = Math.min(a, q[k]); b = Math.max(b, q[k]); } return (a + b) / 2; };
  let cx = span(0), cy = span(1), dist = 60;
  for (let pass = 0; pass < 3; pass++) {
    dist = 0; for (const [x, y, z] of pts) dist = Math.max(dist, z + Math.abs(y - cy) / f * 1.05, z + Math.abs(x - cx) / f / aspect * 1.05);
    let l = 1e9, r = -1e9, t = -1e9, b = 1e9; for (const [x, y, z] of pts) { const d = dist - z; l = Math.min(l, (x - cx) / d); r = Math.max(r, (x - cx) / d); t = Math.max(t, (y - cy) / d); b = Math.min(b, (y - cy) / d); }
    cx += (l + r) / 2 * dist; cy += (t + b) / 2 * dist;
  }
  return { cx, cy, dist };
}
export class Viewer {
  constructor(el, { onBusy = () => {}, onFail = () => {} } = {}) {
    Object.assign(this, { el, onBusy, onFail });
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); el.append(this.renderer.domElement);
    this.scene = new THREE.Scene(); this.root = new THREE.Group(); this.root.rotation.set(-Math.PI / 2, 0, -Math.PI / 2); this.scene.add(this.root);
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(0,0,0,.55)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(70, 70), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); sh.rotation.x = -Math.PI / 2; this.scene.add(sh); this.shadow = sh;
    this.camera = new THREE.PerspectiveCamera(28, 1, 5, 800);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.12, minDistance: 20, maxDistance: 480, maxPolarAngle: 1.75, rotateSpeed: 0.8 });
    this.actors = new Map(); this.pose = null; this.time = 0; this.still = matchMedia('(prefers-reduced-motion:reduce)').matches;
    this.view = 'body'; this.controls.addEventListener('start', () => { this.goal = null; this.touched = true; }); this.gap = matchMedia('(pointer:fine)').matches ? 7 : 30; // smoother on computers, easier on phone batteries
    new ResizeObserver(() => this.resize()).observe(el); this.resize(); this.frame(true);
    let last = 0; const loop = t => { requestAnimationFrame(loop); if (document.hidden || t - last < this.gap) return; const dt = Math.min(0.1, (t - last) / 1000); last = t; this.tick(dt); };
    requestAnimationFrame(loop);
  }
  resize() {
    const w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h) return;
    this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.frame(false); this.draw();
  }
  points(right, up, dir) { // sampled surface points, measured along the camera's axes
    const pts = [], p = new THREE.Vector3();
    for (const a of this.actors.values()) for (const { mesh } of a.meshes) if (mesh?.visible) { const n = mesh.geometry.attributes.position.count, step = Math.max(1, n / 200 | 0); for (let k = 0; k < n; k += step) { mesh.getVertexPosition(k, p).applyMatrix4(mesh.matrixWorld); pts.push([p.dot(right), p.dot(up), p.dot(dir)]); } }
    return pts;
  }
  frameWide(now, dir) { // roomy screens: fit exactly what is worn, tall hats and long guns included
    this.draw(); this.root.updateMatrixWorld(true); const W = this.el.clientWidth, H = this.el.clientHeight, top = 34, bottom = 46;
    const right = new THREE.Vector3(0, 1, 0).cross(dir).normalize(), up = dir.clone().cross(right), pts = this.points(right, up, dir); if (!pts.length) return;
    const { cx, cy, dist } = fitPoints(pts, Math.tan(this.camera.fov * Math.PI / 360) * (H - top - bottom) / H, W / (H - top - bottom));
    const t = right.clone().multiplyScalar(cx).addScaledVector(up, cy + (top - bottom) / 2 / H * 2 * Math.tan(this.camera.fov * Math.PI / 360) * dist);
    this.camera.clearViewOffset(); this.goal = { t, p: t.clone().addScaledVector(dir, dist) };
    if (now || this.still) { this.controls.target.copy(t); this.camera.position.copy(this.goal.p); this.goal = null; this.controls.update(); }
  }
  frameGun(now) { // side-on to whatever is in hand
    const a = [...this.actors].find(([k, q]) => k[0] < 3 && k[1] === 'm' && q.held)?.[1]; if (!a) return this.frame(now, 'body');
    this.view = 'gun'; this.draw(); this.root.updateMatrixWorld(true); const pts = [], p = new THREE.Vector3();
    for (const { mesh } of a.meshes) if (mesh?.visible) { const n = mesh.geometry.attributes.position.count, step = Math.max(1, n / 250 | 0); for (let k = 0; k < n; k += step) pts.push(mesh.getVertexPosition(k, p).clone().applyMatrix4(mesh.matrixWorld)); }
    if (!pts.length) return this.frame(now, 'body');
    const mid = new THREE.Box3().setFromPoints(pts).getCenter(new THREE.Vector3());
    let xx = 0, zz = 0, xz = 0; for (const q of pts) { const x = q.x - mid.x, z = q.z - mid.z; xx += x * x; zz += z * z; xz += x * z; }
    const ang = 0.5 * Math.atan2(2 * xz, xx - zz), long = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang)), dir = new THREE.Vector3(long.z, 0, -long.x); if (dir.x > 0) dir.negate();
    dir.addScaledVector(long, long.z > 0 ? 0.22 : -0.22); dir.y = 0.16; dir.normalize();
    let wide = 0, high = 0; for (const q of pts) { wide = Math.max(wide, Math.abs((q.x - mid.x) * long.x + (q.z - mid.z) * long.z)); high = Math.max(high, Math.abs(q.y - mid.y)); }
    const H = this.el.clientHeight || 1, padT = 66, padB = H > 480 ? 54 : 40, free = Math.max(80, H - padT - padB), f = Math.tan(this.camera.fov * Math.PI / 360) * 2;
    const dist = Math.max(high * 2.3 / f * H / free, wide * 2.25 / f / this.camera.aspect, 62); mid.y += (padT - padB) / 2 / H * dist * f; this.camera.clearViewOffset();
    this.goal = { t: mid, p: mid.clone().addScaledVector(dir, dist) };
    if (now || this.still) { this.controls.target.copy(mid); this.camera.position.copy(this.goal.p); this.goal = null; this.controls.update(); }
  }
  frame(now, view = this.view) {
    if (view === 'gun') return this.frameGun(now);
    const fresh = now || this.view === 'gun'; // fit the whole body, or the head, whatever the screen shape
    this.view = view; const head = this.player?.index.get('bip_head'), top = head !== undefined ? this.player.bones[head].matrix.elements[14] : 68;
    const at = new THREE.Vector3();
    if (view === 'head' && head !== undefined) { this.root.updateMatrixWorld(); at.setFromMatrixPosition(this.player.bones[head].matrix); this.root.localToWorld(at); }
    const y = view === 'head' ? top + 5 : (top + 10) / 2, high = view === 'head' ? 36 : top + 14, wide = view === 'head' ? 34 : 62;
    // leave room for the buttons that float over the top and bottom edges
    const H = this.el.clientHeight || 1, padT = 66, padB = view === 'head' ? 20 : H > 480 ? 54 : 40, free = Math.max(80, H - padT - padB);
    const f = Math.tan(this.camera.fov * Math.PI / 360) * 2, dist = Math.max(high / f * H / free, wide / f / this.camera.aspect);
    const mid = y + (padT - padB) / 2 / H * dist * f;
    const dir = fresh ? new THREE.Vector3(0.28, 0.06, 1).normalize() : this.camera.position.clone().sub(this.controls.target).normalize();
    this.touched = false; if (view === 'body' && this.player && this.el.clientHeight > 520 && this.el.clientWidth > 420) return this.frameWide(now, dir);
    const t = new THREE.Vector3(at.x, mid, at.z);
    this.goal = { t, p: t.clone().addScaledVector(dir, dist) };
    const w = this.el.clientWidth; if (w && view === 'body') this.camera.setViewOffset(w, H, -0.07 * w, 0, w, H); else this.camera.clearViewOffset(); // guns point left
    if (now || this.still) { this.controls.target.copy(this.goal.t); this.camera.position.copy(this.goal.p); this.goal = null; this.controls.update(); }
  }
  tick(dt) {
    if (this.goal) { const k = 1 - Math.exp(-9 * dt); this.controls.target.lerp(this.goal.t, k); this.camera.position.lerp(this.goal.p, k); if (this.camera.position.distanceTo(this.goal.p) < 0.2) this.goal = null; }
    this.controls.update(); if (!this.still) this.time += dt; this.draw();
  }
  draw() {
    if (this.player && this.pose) { applyPose(this.player, this.pose, this.time); for (const [k, a] of this.actors) if (k !== 'player') a.follow(this.player); }
    this.renderer.render(this.scene, this.camera);
  }
  /** spec: {cls, team, pose, bodygroups, pieces:[{key, path, skin, paint, override}]} */
  async show(spec) {
    const turn = this.turn = (this.turn || 0) + 1, cls = FILE[spec.cls], pk = `player|${cls}|${spec.team}`; this.onBusy(true);
    const want = new Map(), failed = [];
    const make = async (key, path, opts) => { const a = new Actor(await loadModel(path)); await a.build({ ...opts, team: spec.team, renderer: this.renderer }); a.key = key; a.held = opts.held; return a; };
    const reuse = (slot, key) => { const a = this.actors.get(slot); return a?.key === key ? a : null; };
    const jobs = [(async () => { want.set('player', reuse('player', pk) || await make(pk, `models/player/${cls}.mdl`, { skin: spec.team, cap: 1500000 })); })()];
    for (const p of spec.pieces) {
      const key = [p.path, p.skin, p.paint, p.override, spec.team, p.wp && Object.values(p.wp).join()].join('|');
      jobs.push((async () => { try { want.set(p.key, reuse(p.key, key) || await make(key, p.path, p)); } catch (e) { console.warn(p.path, e); if (!failed.includes(p.name)) failed.push(p.name); } })());
    }
    let pose = null;
    jobs.push(loadPose(cls, spec.pose).then(p => { pose = p; }, e => console.warn('pose', e)));
    try { await Promise.all(jobs); } catch (e) { if (turn === this.turn) { this.onBusy(false); this.onFail(null, e); } return; }
    if (turn !== this.turn) { for (const a of want.values()) if (![...this.actors.values()].includes(a)) a.dispose(); return; }
    const keep = new Set(want.values()), newPlayer = this.player !== want.get('player') && this.player?.model !== want.get('player').model;
    for (const a of this.actors.values()) if (!keep.has(a)) a.dispose();
    this.actors = want; this.player = want.get('player'); this.pose = pose;
    for (const a of want.values()) if (!a.group.parent) this.root.add(a.group);
    this.player.bodygroups(spec.bodygroups); this.draw(); if (this.view === 'gun') this.frame(false); else if (newPlayer) this.frame(true); else if (!this.touched && this.view === 'body' && this.el.clientWidth > 420 && this.el.clientHeight > 520) this.frame(false); this.onBusy(false); if (failed.length) this.onFail(failed);
  }
  /** The character alone on a clear background, fitted to w x h from the current angle. */
  snap(w, h, { shadow = true, top = 24, bottom = 24 } = {}) {
    const cam = new THREE.PerspectiveCamera(this.camera.fov, w / (h - top - bottom), 1, 2000), dir = this.camera.position.clone().sub(this.controls.target).normalize(), f = Math.tan(cam.fov * Math.PI / 360);
    this.draw(); this.root.updateMatrixWorld(true);
    const right = new THREE.Vector3(0, 1, 0).cross(dir).normalize(), up = dir.clone().cross(right), pts = this.points(right, up, dir);
    if (!pts.length) return null;
    const { cx, cy, dist } = fitPoints(pts, f, cam.aspect);
    cam.position.copy(right).multiplyScalar(cx).addScaledVector(up, cy).addScaledVector(dir, dist); cam.up.set(0, 1, 0); cam.lookAt(cam.position.clone().sub(dir)); cam.updateMatrixWorld(); cam.setViewOffset(w, h - top - bottom, 0, -top, w, h); // the padding still shows floor and shadow
    const c = document.createElement('canvas'); c.width = w; c.height = h; const R = this.renderer;
    this.shadow.visible = shadow; R.setPixelRatio(1); R.setSize(w, h, false); R.render(this.scene, cam); c.getContext('2d').drawImage(R.domElement, 0, 0, w, h);
    this.shadow.visible = true; R.setPixelRatio(Math.min(devicePixelRatio, 2)); R.setSize(this.el.clientWidth, this.el.clientHeight); this.draw(); return c;
  }
}
