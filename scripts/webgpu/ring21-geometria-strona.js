// Część strony narzędzia `ring21-geometria.mjs` (gra importuje ją przez Vite): czas karty passa gry w wariantach zmienianych
// co klatkę. Warianty odsiewu liczy procesor RAZ na stojący kadr z prawdziwej głębi sceny (te same testy, które ma robić
// kernel), więc widać zysk odsiewu na karcie, zanim powstanie jego kod.
import { BufferAttribute, BufferGeometry, Frustum, InstancedBufferAttribute, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Matrix4, StorageBufferAttribute } from 'three/webgpu';
import { Fn, Loop, float, instanceIndex, int, ivec2, max, storage, textureLoad, uniform } from 'three/tsl';
import { TROJKATY, POCZATKI, wczytajModele } from '../../src/3d/haloRing/terraNova/modele.js';

const H = window.__gra, C = H.wnetrze.Core3D, R = C.renderer, B = R.backend, kam = H.wnetrze.kam;
const klatka = () => new Promise((ok) => requestAnimationFrame(ok));
const tn2 = (await wczytajModele()).dane;

// ── Czas karty na pass i wariant: znacznik dostaje wariant i nazwę passa w chwili przydziału ────────────────────────────
let war = null, pass = '', zapis = false;
const klucze = new Map(), czasy = new Map();
{
  const init = B.initTimestampQuery, wynik = C._handleGpuTimestamp, bieg = C._runScenePass;
  B.initTimestampQuery = function (typ, uid, opis) {
    init.call(this, typ, uid, opis);
    if (!zapis || !this.trackTimestamp || typeof opis?.timestampWrites?.beginningOfPassWriteIndex !== 'number') return;
    const doSceny = R.getRenderTarget() === C.composerTarget;
    klucze.set(uid, { war, nr: C._gpuClock.fid, pass: typ === 'compute' ? 'compute' : pass ? (doSceny ? pass : 'cień') : 'post i reszta' });
  };
  C._handleGpuTimestamp = function (typ, ms) {
    const t = this.renderer.backend.timestampQueryPool[typ]?.timestamps;
    if (t) for (const [uid, k] of klucze) if (t.has(uid)) {
      klucze.delete(uid);
      const nazwa = k.war?.nazwa ?? '—', w = czasy.get(nazwa) ?? czasy.set(nazwa, new Map()).get(nazwa);
      const f = w.get(k.nr) ?? w.set(k.nr, {}).get(k.nr);
      f[k.pass] = (f[k.pass] ?? 0) + t.get(uid);
    }
    return wynik.call(this, typ, ms);
  };
  C._runScenePass = function (p, ...a) {
    pass = p.name;
    try {
      if (p !== this.renderPassOrtho || !war) return bieg.call(this, p, ...a);
      const cofnij = zastosuj(war), cel = this.composerTarget, tnij = war.noz;
      if (tnij) { cel.scissor.set(0, 0, 1, 1); R.setScissorTest(true); }
      try { bieg.call(this, p, ...a); if (war.drugi) { pass = 'gra 2'; bieg.call(this, p, ...a); } }
      finally { if (tnij) { cel.scissor.set(0, 0, cel.width, cel.height); R.setScissorTest(false); } cofnij(); }
    } finally { pass = ''; }
  };
}
/** Wariant w siatkach ringu na czas jednego passa: schowane grupy i podmienione geometrie. */
function zastosuj(w) {
  const cofka = [];
  for (const m of siatki()) {
    if (w.kolejnosc?.(m) !== undefined) { const k = m.renderOrder; m.renderOrder = w.kolejnosc(m); cofka.push(() => { m.renderOrder = k; }); }
    const ukryta = w.bez?.(m) || w.zostaje?.get(m) === null, g = w.zostaje?.get(m);
    if (ukryta) { const l = m.layers.mask; m.layers.mask = 0; cofka.push(() => { m.layers.mask = l; }); }
    else if (g) { const s = m.geometry; m.geometry = g; cofka.push(() => { m.geometry = s; }); }
  }
  return () => { for (const f of cofka) f(); };
}

// ── Siatki ringu i grupy ───────────────────────────────────────────────────────────────────────────────────────────────
const korzen = C.scene.getObjectByName('RingStocznia'), wszystkie = [];
korzen.traverse((m) => { if (m.isMesh && !m.name.endsWith(':głębia')) wszystkie.push(m); });
const bryla = new Frustum(), wKadrze = (m) => !m.frustumCulled || bryla.setFromProjectionMatrix(new Matrix4().multiplyMatrices(C.cameraPersp.projectionMatrix, C.cameraPersp.matrixWorldInverse)).intersectsObject(m);
const siatki = () => wszystkie.filter((m) => m.visible && wKadrze(m) && (!m.geometry.isInstancedBufferGeometry || m.geometry.instanceCount > 0));
const GRUPY = [
  ['domy TN2', /:21:TN2-/], ['bryły', /:21:Daleka zabudowa/], ['duże budynki', /:21:(Wieza|Arkadia|Pierzeja|Skwer|Pawilon)-/],
  ['zieleń', /:21:(Gaj|Podszyt|Zieleńce)/], ['jezdnie', /:21:(Estakady|Ulice|Świetliki)$/], ['grunt', /:21:Skorupa/],
  ['taras i pasaż', /:21:(Konsola|Ogrod|Peron|Korona|Przystanek|Bulwar|Loggia)/],
  ['przęsła i bramy', /:21:(Brama|PasDna|Pylon|Nabrzeze|Taras|Wneka|Pasaz|Pochylnia|Chlodnia|Portal|Odprawa|Przelot|Hala|Zatoka|Kil|Warsztat|Zasilanie)/],
  ['R01-Arc', /:R01:kanal$/], ['R01', /:R01$/], ['R01-Tunel', /:R01:tunel$/], ['korpus i inne porty', /:(korpus|H02|M03|P04)$/], ['klocki', /:(bryly|pola|dach|ruch)$/]
];
const grupa = (m) => (GRUPY.find(([, w]) => w.test(m.name)) ?? ['ruch, tabor, reszta'])[0];
/** Przebieg głębi stoczni z gry (`glebiaStoczni.js`), tym samym przełącznikiem co w F2. */
const dok = (wl) => H.przelaczniki.ustaw('glebiaStoczni', wl ? 'nowe' : 'dawne');
const naKoncu = (m) => /:(korpus|H02|M03|P04|bryly)$/.test(m.name) ? 1.7 : undefined;
const trojkaty = (g) => (Math.min(g.drawRange.count, g.index?.count ?? g.attributes.position.count) / 3) * (g.isInstancedBufferGeometry ? g.instanceCount : 1);

// ── Głębia stojącego kadru: kafle 4 × 4 px, najdalsza głębia, piramida ─────────────────────────────────────────────────
const K = 4;
async function piramida() {
  const cel = C.composerTarget, w = Math.ceil(cel.width / K), h = Math.ceil(cel.height / K), n = w * h, kam3 = C.cameraPersp;
  const wy = new StorageBufferAttribute(new Float32Array(n), 1), bufor = storage(wy, 'float', n), szer = uniform(w, 'int'), sx = uniform(cel.width, 'int'), sy = uniform(cel.height, 'int');
  const probek = cel.samples > 0 ? 4 : 1;
  const kernel = Fn(() => {
    const kx = int(instanceIndex).mod(szer).toVar(), ky = int(instanceIndex).div(szer).toVar(), d = float(0).toVar();
    Loop({ start: int(0), end: int(K * K), type: 'int', condition: '<' }, ({ i }) => {
      const px = ivec2(kx.mul(K).add(i.mod(K)).min(sx.sub(1)), ky.mul(K).add(i.div(K)).min(sy.sub(1))).toVar();
      for (let s = 0; s < probek; s++) d.assign(max(d, textureLoad(cel.depthTexture, px, int(s))));
    });
    bufor.element(instanceIndex).assign(d);
  })().compute(n);
  R.compute(kernel);
  const d = new Float32Array(await R.getArrayBufferAsync(wy)), poziomy = [{ w, h, d: new Float32Array(n) }], { near, far } = kam3;
  for (let i = 0; i < n; i++) poziomy[0].d[i] = 1 / ((1 - d[i]) / near + d[i] / far);   // odległość wzdłuż osi widoku
  while (poziomy.at(-1).w > 1 || poziomy.at(-1).h > 1) {
    const p = poziomy.at(-1), q = { w: Math.ceil(p.w / 2), h: Math.ceil(p.h / 2) }; q.d = new Float32Array(q.w * q.h);
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) { const j = (y >> 1) * q.w + (x >> 1); if (p.d[y * p.w + x] > q.d[j]) q.d[j] = p.d[y * p.w + x]; }
    poziomy.push(q);
  }
  kernel.dispose();
  return poziomy;
}

// ── Test pudła: osiem rogów w osiach oka ───────────────────────────────────────────────────────────────────────────────
const rogi = new Float64Array(24), oko = { R: [], U: [], P: [], poz: [] };
function kamera() {
  const c = C.cameraPersp, e = c.matrixWorld.elements, p = c.projectionMatrix.elements;
  oko.R = [e[0], e[1], e[2]]; oko.U = [e[4], e[5], e[6]]; oko.P = [-e[8], -e[9], -e[10]]; oko.poz = [e[12], e[13], e[14]];
  oko.tx = 1 / p[0]; oko.ty = 1 / p[5]; oko.near = c.near; oko.W = C.composerTarget.width / K; oko.H = C.composerTarget.height / K;
}
const rog = (i, x, y, z) => { const { R: r, U: u, P: p } = oko; rogi[3 * i] = x * r[0] + y * r[1] + z * r[2]; rogi[3 * i + 1] = x * u[0] + y * u[1] + z * u[2]; rogi[3 * i + 2] = x * p[0] + y * p[1] + z * p[2]; };
function pozaKadrem() {
  let l = 1, r = 1, g = 1, d = 1, b = 1;
  for (let i = 0; i < 8; i++) { const x = rogi[3 * i], y = rogi[3 * i + 1], z = rogi[3 * i + 2]; if (x >= -z * oko.tx) l = 0; if (x <= z * oko.tx) r = 0; if (y >= -z * oko.ty) d = 0; if (y <= z * oko.ty) g = 0; if (z >= oko.near) b = 0; }
  return l | r | g | d | b;
}
let P = null;
/** Pudło za głębią kadru: prostokąt pudła na poziomie piramidy z najwyżej 3 × 3 kaflami, najbliższy róg dalej niż najdalsza głębia. */
function zasloniete() {
  let xa = 1e9, xb = -1e9, ya = 1e9, yb = -1e9, zm = 1e30;
  for (let i = 0; i < 8; i++) {
    const z = rogi[3 * i + 2]; if (z < oko.near) return false;
    const x = (rogi[3 * i] / z / oko.tx + 1) * .5 * oko.W, y = (1 - rogi[3 * i + 1] / z / oko.ty) * .5 * oko.H;
    if (x < xa) xa = x; if (x > xb) xb = x; if (y < ya) ya = y; if (y > yb) yb = y; if (z < zm) zm = z;
  }
  xa = Math.max(0, xa - .25); ya = Math.max(0, ya - .25); xb = Math.min(oko.W - 1e-3, xb + .25); yb = Math.min(oko.H - 1e-3, yb + .25);
  const L = Math.min(P.length - 1, Math.max(0, Math.ceil(Math.log2(Math.max(xb - xa, yb - ya, 1))))), p = P[L];
  let gl = 0;
  for (let y = Math.min(p.h - 1, Math.floor(ya) >> L); y <= Math.min(p.h - 1, Math.floor(yb) >> L); y++) for (let x = Math.min(p.w - 1, Math.floor(xa) >> L); x <= Math.min(p.w - 1, Math.floor(xb) >> L); x++) if (p.d[y * p.w + x] > gl) gl = p.d[y * p.w + x];
  return zm > gl * 1.0005 + .5;
}

// ── Pudło egzemplarza (wzory wierzchołków z materiałów ringu) ──────────────────────────────────────────────────────────
const pudla = new Map();
function pudlo(klucz, n, wsp) { let r = pudla.get(klucz); if (!r) { r = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { const x = wsp(i, c); if (x < r[c]) r[c] = x; if (x > r[c + 3]) r[c + 3] = x; } pudla.set(klucz, r); } return r; }
const pudloGeo = (g, klucz) => { const p = g.attributes.position; return pudlo(klucz, p.count, (i, c) => p.array[p.isInterleavedBufferAttribute ? p.data.stride * i + p.offset + c : 3 * i + c]); };
const ss = (x, y, v) => { const t = Math.min(1, Math.max(0, (v - x) / (y - x))); return t * t * (3 - 2 * t); };
const przen = (o, prog) => { const w = Math.max(prog * .07, 90); return ss(prog - w, prog + w, o); };
/** Ustawia `rogi` pudła egzemplarza; false = siatka nieznana (zostaje cała). `zwiniete.v` — postać zwinięta w wierzchołku. */
const zwiniete = { v: false };
function egzemplarz(m, i, progi) {
  const g = m.geometry, at = g.attributes, e = m.matrixWorld.elements, mx = e[12] - oko.poz[0], my = e[13] - oko.poz[1], mz = e[14] - oko.poz[2];
  zwiniete.v = false;
  const osiem = (r, sx, sy, sz, f) => { for (let c = 0; c < 8; c++) f(c, (c & 1 ? r[3] : r[0]) * sx, (c & 2 ? r[4] : r[1]) * sy, (c & 4 ? r[5] : r[2]) * sz); };
  if (/:21:ruch:/.test(m.name)) return false;   // tabor i tablice piszą swoje miejsca co klatkę
  if (at.osadzenie) {
    const t = at.osadzenie.array, k = 4 * i, c = Math.cos(t[k + 3]), s = Math.sin(t[k + 3]);
    osiem(pudloGeo(g, m), 1, 1, 1, (j, x, y, z) => rog(j, mx + t[k] + x * c - y * s, my + t[k + 1] + x * s + y * c, mz + t[k + 2] + z));
    return true;
  }
  if (at.drogaA) {
    const D = at.drogaA.data, d = D.array, k = D.stride * i, r = pudloGeo(g, m), wys = Math.max(Math.abs(d[k + 11]), Math.abs(d[k + 15]));
    const ex = d[k + 4] - d[k], ey = d[k + 5] - d[k + 1], ez = d[k + 6] - d[k + 2], lx = d[k + 8] + d[k + 12], ly = d[k + 9] + d[k + 13], lz = d[k + 10] + d[k + 14];
    let nx = ey * lz - ez * ly, ny = ez * lx - ex * lz, nz = ex * ly - ey * lx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (let c = 0; c < 8; c++) { const a = c & 1, b = c & 2 ? r[4] : r[1], h = c & 4 ? Math.max(6, r[5]) : -wys - 12, q = k + 4 * a, w = k + 8 + 4 * a; rog(c, mx + d[q] + d[w] * b + nx * h, my + d[q + 1] + d[w + 1] * b + ny * h, mz + d[q + 2] + d[w + 2] * b + nz * h); }
    return true;
  }
  if (!at.miejsceTN) return false;
  const D = at.miejsceTN.data, d = D.array, k = D.stride * i, ax = mx + d[k], ay = my + d[k + 1], az = mz + d[k + 2], aw = d[k + 3], X0 = d[k + 4], X1 = d[k + 5], X2 = d[k + 6], bw = d[k + 7], Z0 = d[k + 8], Z1 = d[k + 9], Z2 = d[k + 10], cw = d[k + 11];
  const Y0 = Z1 * X2 - Z2 * X1, Y1 = Z2 * X0 - Z0 * X2, Y2 = Z0 * X1 - Z1 * X0, odl = Math.hypot(ax, ay, az);
  const f = (j, x, y, z) => rog(j, ax + X0 * x + Y0 * y + Z0 * z, ay + X1 * x + Y1 * y + Z1 * z, az + X2 * x + Y2 * y + Z2 * z), bryly = (wys) => Math.max(progi.b0min, Math.min(9840, progi.k0 * wys));
  let q;
  if ((q = /:TN2-(\d)(-P)?$/.exec(m.name))) {
    const lod = +q[1], n = TROJKATY[lod] * 3, od = POCZATKI[lod] + Math.floor(aw) * n, kod = (aw - Math.floor(aw)) * 4;
    if (q[2] && kod >= 1.5) zwiniete.v = przen(odl, lod === 2 ? progi.b2 : lod === 1 ? progi.b1 : bryly(bw)) >= .9995;
    else if (q[2] && kod >= .5) zwiniete.v = przen(odl, lod === 0 ? progi.b1 : progi.b2) < .0005;
    osiem(pudlo(lod + '/' + Math.floor(aw), n, (j, c) => tn2[4 * (od + j) + c]), 1, 1, 1, f);
    return true;
  }
  if (/:Daleka zabudowa/.test(m.name)) {
    const wys = Math.abs(cw);
    if (/-P$/.test(m.name)) {
      if (aw < 0 && przen(odl, bryly(wys)) < .0005) zwiniete.v = true;
      const dom = Math.min(18300, 4230 + 213 * wys), E = (bw < 0 ? wys * 303 : cw < 0 ? Math.min(dom, 9650) : dom) - 260;
      if (ss(E * .94, E, odl) >= .9995) zwiniete.v = true;
    }
    osiem([-1, -1, 0, 1, 1, 1], Math.abs(aw) * .5, Math.abs(bw) * .5, wys, f);
    return true;
  }
  if (grupa(m) === 'ruch, tabor, reszta') return false;
  const drzewo = /:Gaj/.test(m.name), plaskie = /:(Podszyt|Zieleńce)/.test(m.name);
  if (m.userData.lodProg && !(aw > .002 && aw < .006)) { const t = przen(odl, m.userData.lodProg); zwiniete.v = m.userData.lodRola ? t >= .9995 : t < .0005; }
  if (drzewo) { const E = aw < -.01 ? 2030 : [2590, 1630, 2190, 3040][Math.min(3, Math.floor(aw / 32))]; zwiniete.v = ss(E * .88, E, odl) >= .9995; }
  // Zieleń ma stałe pudła: jej wierzchołek rozsuwa koronę, przesuwa cień od Słońca i podnosi klomb.
  if (drzewo) osiem([-.5, -.5, 0, .5, .5, 1], bw, bw, cw, f);
  else if (plaskie) osiem(/:Podszyt/.test(m.name) ? [-1.36, -1.36, 0, 1.36, 1.36, .7] : [-1, -1, -.31, 1, 1, 1.09], bw, /:Podszyt/.test(m.name) ? bw : cw, 1, f);
  else osiem(pudloGeo(g, m), Math.max(.03, bw), Math.max(.03, cw), aw >= .01 ? aw : 1, f);
  return true;
}

/** Ta sama siatka z wybranymi egzemplarzami. */
function wybrane(m, lista) {
  if (!lista.length) return null;
  const s = m.geometry, g = new InstancedBufferGeometry(), nowe = new Map();
  g.setIndex(s.index); g.userData = s.userData; g.boundingSphere = s.boundingSphere;
  g.setDrawRange(s.drawRange.start, s.drawRange.count);   // partia „Ulice” rysuje tylko 2 z 44 trójkątów
  for (const [nazwa, a] of Object.entries(s.attributes)) {
    if (a.isInterleavedBufferAttribute && a.data.isInstancedInterleavedBuffer) {
      let b = nowe.get(a.data);
      if (!b) { const w = a.data.stride, t = new Float32Array(w * lista.length); lista.forEach((i, j) => t.set(a.data.array.subarray(w * i, w * i + w), w * j)); nowe.set(a.data, b = new InstancedInterleavedBuffer(t, w)); }
      g.setAttribute(nazwa, new InterleavedBufferAttribute(b, a.itemSize, a.offset));
    } else if (a.isInstancedBufferAttribute) {
      const w = a.itemSize, t = new Float32Array(w * lista.length); lista.forEach((i, j) => t.set(a.array.subarray(w * i, w * i + w), w * j));
      g.setAttribute(nazwa, new InstancedBufferAttribute(t, w));
    } else g.setAttribute(nazwa, a);
  }
  g.instanceCount = lista.length;
  return g;
}

// ── Grupy trójkątów stoczni: kolejność trójkątów i zakresy liczy Node (`ring21-geometria.mjs`) ─────────────────────────
let grupyModeli = null;
export async function wczytajGrupy(adres) {
  const o = await (await fetch(adres + '.json')).json(), b = await (await fetch(adres + '.bin')).arrayBuffer();
  grupyModeli = {};
  for (const [nazwa, { od, ile, zakresy }] of Object.entries(o)) grupyModeli[nazwa] = { kol: new Uint32Array(b, od, ile), zakresy };
  return Object.keys(o);
}
const MODEL = [[/:R01:kanal$/, 'R01-Arc'], [/:R01$/, 'R01'], [/:R01:tunel$/, 'R01-Tunel']], ramkiGrup = new Map();
function ramki(m, G) {
  let r = ramkiGrup.get(m);
  if (r) return r;
  const ix = m.geometry.index.array, p = m.geometry.attributes.position.array, n = G.zakresy.length - 1; r = new Float32Array(6 * n);
  for (let k = 0; k < n; k++) {
    r.set([1e9, 1e9, 1e9, -1e9, -1e9, -1e9], 6 * k);
    for (let t = G.zakresy[k]; t < G.zakresy[k + 1]; t++) for (let v = 0; v < 3; v++) for (let c = 0; c < 3; c++) { const x = p[3 * ix[3 * G.kol[t] + v] + c]; if (x < r[6 * k + c]) r[6 * k + c] = x; if (x > r[6 * k + 3 + c]) r[6 * k + 3 + c] = x; }
  }
  ramkiGrup.set(m, r);
  return r;
}
function wybraneGrupy(m, G, test, odPrzodu = false) {
  const r = ramki(m, G), e = m.matrixWorld.elements, mx = e[12] - oko.poz[0], my = e[13] - oko.poz[1], mz = e[14] - oko.poz[2], ix = m.geometry.index.array, wy = [];
  let zostalo = 0, lista = [];
  for (let k = 0; k < G.zakresy.length - 1; k++) {
    for (let c = 0; c < 8; c++) rog(c, mx + r[6 * k + (c & 1 ? 3 : 0)], my + r[6 * k + (c & 2 ? 4 : 1)], mz + r[6 * k + (c & 4 ? 5 : 2)]);
    if (!test()) continue;
    zostalo++; let z = 1e30; for (let c = 0; c < 8; c++) z = Math.min(z, rogi[3 * c + 2]);
    lista.push([k, z]);
  }
  if (odPrzodu) lista.sort((a, b) => a[1] - b[1]);
  for (const [k] of lista) {
    for (let t = G.zakresy[k]; t < G.zakresy[k + 1]; t++) wy.push(ix[3 * G.kol[t]], ix[3 * G.kol[t] + 1], ix[3 * G.kol[t] + 2]);
  }
  if (!wy.length) return { g: null, zostalo };
  const g = new BufferGeometry();
  for (const [n, a] of Object.entries(m.geometry.attributes)) g.setAttribute(n, a);
  g.setIndex(new BufferAttribute(new Uint32Array(wy), 1)); g.userData = m.geometry.userData; g.boundingSphere = m.geometry.boundingSphere;
  return { g, zostalo };
}

/** Geometrie po odsiewie stojącego kadru: { kadr, glebia } → Map(siatka → geometria | null) i rachunek na grupę. */
async function odsiej() {
  kamera(); P = await piramida();
  const progi = H.stocznia.miasto().lod.progi(), kadr = new Map(), glebia = new Map(), bezZmian = new Map(), wszystkieOd = new Map(), kadrOd = new Map(), glebiaOd = new Map(), rachunek = {};
  for (const m of siatki()) {
    const g = m.geometry, w = rachunek[grupa(m)] ??= { siatek: 0, egz: 0, tr: 0, zwinTr: 0, kadrEgz: 0, kadrTr: 0, glebiaEgz: 0, glebiaTr: 0 }, naEgz = trojkaty(g) / (g.isInstancedBufferGeometry ? g.instanceCount : 1);
    w.siatek++; w.tr += trojkaty(g);
    const G = grupyModeli?.[MODEL.find(([r]) => r.test(m.name))?.[1]];
    if (G) {
      w.egz += G.zakresy.length - 1;
      const a = wybraneGrupy(m, G, () => !pozaKadrem()), b = wybraneGrupy(m, G, () => !pozaKadrem() && !zasloniete());
      kadr.set(m, a.g); glebia.set(m, b.g);
      bezZmian.set(m, wybraneGrupy(m, G, () => true).g); wszystkieOd.set(m, wybraneGrupy(m, G, () => true, true).g); kadrOd.set(m, wybraneGrupy(m, G, () => !pozaKadrem(), true).g); glebiaOd.set(m, wybraneGrupy(m, G, () => !pozaKadrem() && !zasloniete(), true).g);
      w.kadrEgz += a.zostalo; w.glebiaEgz += b.zostalo; w.kadrTr += (a.g?.index.count ?? 0) / 3; w.glebiaTr += (b.g?.index.count ?? 0) / 3;
      continue;
    }
    if (!g.isInstancedBufferGeometry || !egzemplarz(m, 0, progi)) { w.egz += g.isInstancedBufferGeometry ? g.instanceCount : 1; w.kadrTr += trojkaty(g); w.glebiaTr += trojkaty(g); continue; }
    const a = [], b = [];
    for (let i = 0; i < g.instanceCount; i++) { egzemplarz(m, i, progi); if (zwiniete.v) { w.zwinTr += naEgz; continue; } if (pozaKadrem()) continue; a.push(i); if (!zasloniete()) b.push(i); }
    w.egz += g.instanceCount; w.kadrEgz += a.length; w.glebiaEgz += b.length; w.kadrTr += naEgz * a.length; w.glebiaTr += naEgz * b.length;
    const x = wybrane(m, a), y = wybrane(m, b); kadr.set(m, x); glebia.set(m, y); kadrOd.set(m, x); glebiaOd.set(m, y);
  }
  return { kadr, glebia, bezZmian, wszystkieOd, kadrOd, glebiaOd, rachunek };
}

const kw = (t, q) => { const s = [...t].sort((a, b) => a - b); return +s[Math.floor(q * (s.length - 1))].toFixed(4); };
let warianty = null, gotowe = null;
/** Warianty stojącego kadru. `grupami` — także koszt każdej grupy siatek osobno. */
export async function przygotuj(grupami = true) {
  C.fxNowMs = C.frameNowMs();   // pauza nie zatrzymuje zegara obrazu: auta, piesi i spawanie stoją dopiero tu
  war = null; await klatka(); await klatka();
  gotowe = await odsiej();
  const { kadr, glebia, bezZmian, wszystkieOd, kadrOd, glebiaOd, rachunek } = gotowe;
  warianty = [{ nazwa: 'pełny' }, { nazwa: 'same wierzchołki', noz: true }, { nazwa: 'drugi raz', drugi: true },
    { nazwa: 'kadr', zostaje: kadr }, { nazwa: 'kadr i głębia', zostaje: glebia }, { nazwa: 'wierzchołki: kadr', zostaje: kadr, noz: true }, { nazwa: 'wierzchołki: kadr i głębia', zostaje: glebia, noz: true },
    { nazwa: 'korpus na końcu', kolejnosc: naKoncu }, { nazwa: 'przebieg głębi', dok: true }, { nazwa: 'wierzchołki: przebieg głębi', dok: true, noz: true },
    { nazwa: 'grupy bez odsiewu', zostaje: bezZmian }, { nazwa: 'grupy od przodu', zostaje: wszystkieOd }, { nazwa: 'od przodu, kadr', zostaje: kadrOd, kolejnosc: naKoncu }, { nazwa: 'od przodu, kadr i głębia', zostaje: glebiaOd, kolejnosc: naKoncu },
    { nazwa: 'bez ringu', bez: () => true }, { nazwa: 'wierzchołki: bez ringu', bez: () => true, noz: true }];
  if (grupami) for (const n of Object.keys(rachunek)) {
    warianty.push({ nazwa: 'bez: ' + n, bez: (m) => grupa(m) === n }, { nazwa: 'wierzchołki: bez: ' + n, bez: (m) => grupa(m) === n, noz: true });
  }
  return rachunek;
}
/** Pokaż stale jeden wariant (zrzut) albo zwykły obraz (`null`). */
export async function pokaz(nazwa) { war = nazwa ? warianty.find((w) => w.nazwa === nazwa) : null; dok(war?.dok); for (let i = 0; i < 4; i++) await klatka(); return !!war; }
/** Kartę dzielą inne procesy: cudza praca może czas passa tylko wydłużyć. Czas własny = mediana próbek w granicach 5% od najkrótszej. */
function wlasny(t) { const s = [...t].sort((x, y) => x - y), d = s.filter((x) => x <= s[0] * 1.05 + .004); return { ms: +d[d.length >> 1].toFixed(4), czystych: d.length }; }
/** Wariant co klatkę inny, aż każdy ma `prob` czystych próbek passa gry (albo minie `limit` ms). Zwraca czasy karty [ms] na pass. */
export async function mierz(prob = 8, nazwy = null, limit = 40000) {
  const lista = nazwy ? warianty.filter((w) => nazwy.includes(w.nazwa)) : [...warianty], co = C.gpuTimerSampleEvery;
  czasy.clear(); C.gpuTimerSampleEvery = 1;
  for (const w of lista) { war = w; dok(w.dok); await klatka(); await klatka(); }   // geometrie i pipeline'y wariantów przed pomiarem
  zapis = true;
  const t0 = performance.now(), glowny = (w) => w.drugi ? 'gra 2' : 'ortho';
  const probki = (w, p = glowny(w)) => [...(czasy.get(w.nazwa)?.values() ?? [])].map((f) => f[p]).filter((x) => x !== undefined);
  let zostaja = [...lista];
  for (let runda = 0; zostaja.length && performance.now() - t0 < limit; runda++) {
    zostaja.sort(() => .5 - Math.random());   // sąsiad w rundzie nie jest stale ten sam
    for (const w of zostaja) { war = w; dok(w.dok); await klatka(); }
    if (runda % 6 === 5) zostaja = lista.filter((w) => { const t = probki(w); return t.length < 2 * prob || wlasny(t).czystych < prob; });
  }
  zapis = false; war = null; C.gpuTimerSampleEvery = co;
  for (let i = 0; i < 40; i++) await klatka();
  klucze.clear();
  const wy = {};
  for (const w of lista) {
    const passy = new Set([...(czasy.get(w.nazwa)?.values() ?? [])].flatMap(Object.keys)), o = wy[w.nazwa] = {};
    for (const p of passy) { const t = probki(w, p), q = wlasny(t); o[p] = { ...q, prob: t.length, mediana: kw(t, .5) }; }
    o.razem = +Object.values(o).reduce((x, q) => x + q.ms, 0).toFixed(4);
  }
  return wy;
}
export const stan = () => ({ cel: [C.composerTarget.width, C.composerTarget.height, C.composerTarget.samples], kamera: { near: C.cameraPersp.near, far: C.cameraPersp.far, zoom: kam.zoom, tryb: kam.tryb },
  nieznane: siatki().filter((m) => grupa(m) === 'ruch, tabor, reszta').map((m) => m.name + ' ' + trojkaty(m.geometry)) });
export const zegar = () => { C.fxNowMs = NaN; return true; };
/** Ujęcie `k` z `n` lotu przez kadr: przesuw celu, obrót i zbliżenie wolnej kamery. Co drugie z włączonym rozmyciem ruchu
 *  (pass gry dzieli się wtedy na dwa). Obraz obu trybów porównuje narzędzie na zrzutach tej samej, zatrzymanej klatki. */
let start = null;
export async function ujecie(k, n) {
  if (!k) { H.kamera({ tryb: 'wolna' }); await klatka(); start = { przes: [...kam.przesCel], az: kam.azCel, kat: kam.katCel, zoom: kam.zoomCel }; }
  const t = k / n, a = start.az * Math.PI / 180, dl = 5200 * (t - .35);
  C.fxNowMs = NaN;
  H.kamera({ przes: [start.przes[0] - Math.sin(a) * dl, start.przes[1] + Math.cos(a) * dl, start.przes[2] + 260 * Math.sin(9 * t)], az: start.az + 70 * Math.sin(5 * t), kat: Math.min(88, start.kat - 22 * t), zoom: start.zoom * (1 + 1.4 * t) });
  if (C.rozmycie) { delete C.rozmycie.czynne; if (k % 2) C.rozmycie.czynne = () => true; }
  for (let i = 0; i < 30; i++) await klatka();
  C.fxNowMs = C.frameNowMs(); war = null;
  return { rozmycie: k % 2 === 1 };
}
export async function doku(wl) { dok(wl); for (let i = 0; i < 4; i++) await klatka(); return korzen.children.filter((m) => m.name.endsWith(':głębia') && m.visible).length; }
export function koniecLotu() { if (C.rozmycie) delete C.rozmycie.czynne; C.fxNowMs = NaN; return true; }
export async function skala(s) { C.setRenderScale(s); for (let i = 0; i < 20; i++) await klatka(); return stan().cel; }
