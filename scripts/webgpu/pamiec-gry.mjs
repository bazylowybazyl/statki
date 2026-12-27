// PAMIĘĆ NOWEJ GRY (gra.html): co ją zajmuje na karcie i w zwykłej pamięci, z miejscem w kodzie, w którym powstało.
//   node scripts/webgpu/pamiec-gry.mjs [--scena start|bitwa|ziemia|pusta|potoki] [--haki pelne|nie] [--postoj 60] [--bitwy 3 --czas 90 --naStrone 10]
//     [--migawka 1] [--shadery 1] [--ekrany 2560x1440,5120x1440] [--width 1920 --height 1080] [--przelicz 1] [--slad 1] [--query okretGracza=supercapital-tn] [--out .tmp/pamiec-gry/audyt]
// JEDNO uruchomienie = JEDNO wczytanie gry (druga gra w tej samej karcie zawyżałaby wynik). Chrome przez kolejkę, domyślnie jeden naraz.
// start  — wczytanie, postój, spis; `--ekrany` przestawia na końcu okno i mierzy, które tekstury rosną z ekranem.
// bitwa  — kolejne bitwy N na N z panelu flot (G), spis po każdej i po F9: czy pamięć staje, czy rośnie.
// ziemia — TRAVEL TO na Ziemię, zejście na grunt i odlot, spis po każdym etapie.
// pusta  — bez gry: ile bierze sama strona z urządzeniem WebGPU i co zostaje po wgraniu i zwolnieniu 1 GB (tło do reszty liczb).
// potoki — bez gry: same shadery i potoki gry z pliku, który zapisuje `--scena start --shadery 1` (ile bierze ich budowa).
// --haki nie — ta sama scena bez haków w stronie: sprawdzenie, że haki nie zmieniają pamięci.
// --slad 1 — skoki pamięci karty przy wczytywaniu zestawione ze zgłoszeniami do karty (co ok. 50 ms).
// --przelicz 1 — tekst od nowa z zapisanego pliku JSON, bez uruchamiania gry.
// Wynik: <out>/<scena>[-bez-hakow].json (pełne listy) i .txt (najważniejsze pozycje). Liczby opisane jako „policzone” pochodzą
// z wymiarów i formatu, „zmierzone” z systemu, przeglądarki albo rozmiaru istniejącego obiektu.
//
// Skąd liczby: haki strony i workerów (`HAK`: tekstury i bufory karty, wgrywanie, miejsce utworzenia tablic), CDP `Runtime.queryObjects`
// (wszystkie żywe obrazy, kanwy i dźwięki po sprzątnięciu śmieci), zrzut `memory-infra` przeglądarki,
// migawka sterty (kto trzyma tablicę), liczniki Windows (proces, karta) i mapa pamięci procesu (VirtualQueryEx).
process.env.HULLFALL_CHROME_MAX ??= '1';
import { mkdirSync, writeFileSync, openSync, writeSync, closeSync, readFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import { startVite, startChrome, evaluate, attachLogs, waitFor, sleep, parseArgs } from './wspolne.mjs';

const args = parseArgs(), scena = args.scena || 'start', haki = args.haki || 'pelne', out = args.out || '.tmp/pamiec-gry/audyt';
const nazwa = (args.nazwa || scena) + (haki === 'nie' ? '-bez-hakow' : ''), MB = 1048576, PROG = 65536;
const mb = (n) => +(n / MB).toFixed(1);
mkdirSync(out, { recursive: true });

// ---------------------------------------------------------------------------------------------- haki (kod wykonywany w stronie i w workerach)
/** Haki tylko zapisują, co i gdzie powstało: wołają prawdziwą funkcję i oddają jej wynik. Obiektów gry nie trzymają (WeakRef / WeakMap). */
function HAK(PROG, SLAD) {
  const G = globalThis;
  if (G.__pam) return;
  const P = { ab: new WeakMap(), abLista: [], blob: new WeakMap(), wgsl: [], potoki: [], obraz: new WeakMap(), kanwa: new WeakMap(), rodzajKanwy: new WeakMap(), tri: new WeakMap(), triLista: [], atrybuty: [],
    gpu: new Map(), nr: 0, T: 0, B: 0, os: [], wgrane: new Map(), liczniki: { potoki: 0, moduly: 0, kod: 0, bitmapy: 0, zGc: 0, usuniete: 0 }, etapy: [], biezacy: null };
  Object.defineProperty(G, '__pam', { value: P, enumerable: false });
  const napisy = new Map(), wspolny = (s) => { const w = napisy.get(s); if (w) return w; napisy.set(s, s); return s; };
  /** Pierwsze ramki spoza three, Vite i haków: `funkcja (plik:linia)`. */
  const slad = P.slad = (ile = 3) => {
    const d = Error.stackTraceLimit; Error.stackTraceLimit = 90;
    const s = String(new Error().stack); Error.stackTraceLimit = d;
    const w = [], tri = [];
    for (const l of s.split('\n')) {
      if (!l.includes(' at ') || l.includes('pam-hak') || l.includes('<anonymous>')) continue;
      if (/vite-deps|node_modules|\/@vite|\/three/.test(l)) { if (tri.length < 3) tri.push(l.trim().split(' ')[1]); continue; }
      const m = /at (?:(async )?(.*?) \()?(?:https?:\/\/[^/]+\/)?([^?():]+)(?:\?[^:]*)?:(\d+):\d+\)?$/.exec(l.trim());
      w.push(m ? `${m[2] ? m[2].replace(/^Object\./, '') + ' ' : ''}(${m[3]}:${m[4]})` : l.trim().slice(3, 160));
      if (w.length >= ile) break;
    }
    return wspolny(w.join(' < ') || (tri.length ? 'tylko three: ' + tri.join(' < ') : 'bez śladu'));
  };
  const zapamietaj = (b, s) => { if (b && b.byteLength >= PROG && !P.ab.has(b)) { P.ab.set(b, s ?? slad()); P.abLista.push(new WeakRef(b)); } };

  // --- tablice: konstruktory jako Proxy (instanceof, .constructor, slice i map działają jak dotąd)
  for (const k of ['ArrayBuffer', 'SharedArrayBuffer', 'Int8Array', 'Uint8Array', 'Uint8ClampedArray', 'Int16Array', 'Uint16Array', 'Int32Array', 'Uint32Array',
    'Float16Array', 'Float32Array', 'Float64Array', 'BigInt64Array', 'BigUint64Array']) {
    const O = G[k]; if (!O) continue;
    const bufor = k.endsWith('ArrayBuffer');
    const Px = new Proxy(O, { construct(T, a, nt) { const r = Reflect.construct(T, a, nt === Px ? T : nt); if (r.byteLength >= PROG) zapamietaj(bufor ? r : r.buffer); return r; } });
    Object.defineProperty(O.prototype, 'constructor', { value: Px, writable: true, configurable: true, enumerable: false });
    G[k] = Px;
  }
  const poWyniku = (proto, k, po) => { const f = proto?.[k]; if (typeof f !== 'function') return; proto[k] = function (...a) { const r = f.apply(this, a); po(r, this, a); return r; }; };
  const poObietnicy = (proto, k, po) => { const f = proto?.[k]; if (typeof f !== 'function') return; proto[k] = function (...a) { const s = slad(), r = f.apply(this, a); return r?.then ? r.then((w) => { po(w, s, a, this); return w; }) : r; }; };
  for (const k of ['slice', 'transfer', 'transferToFixedLength']) poWyniku(ArrayBuffer.prototype, k, (r) => zapamietaj(r));
  const plik = (o) => { const u = o?.url; return u ? ' ← ' + String(u).replace(/^https?:\/\/[^/]+\//, '').split('?')[0] : ''; };
  for (const K of [G.Response, G.Blob]) if (K) { poObietnicy(K.prototype, 'arrayBuffer', (b, s, a, o) => zapamietaj(b, s + plik(o))); poObietnicy(K.prototype, 'bytes', (b, s, a, o) => zapamietaj(b?.buffer, s + plik(o))); }
  poObietnicy(G.Response?.prototype, 'blob', (b, s, a, o) => P.blob.set(b, plik(o)));
  for (const K of [G.CanvasRenderingContext2D, G.OffscreenCanvasRenderingContext2D]) if (K) for (const k of ['getImageData', 'createImageData']) poWyniku(K.prototype, k, (r) => zapamietaj(r?.data?.buffer));
  // wiadomości między wątkami: tablice przychodzą gotowe, więc zapamiętuje je pierwszy odczyt `data`
  const md = Object.getOwnPropertyDescriptor(MessageEvent.prototype, 'data'), czytane = new WeakSet();
  Object.defineProperty(MessageEvent.prototype, 'data', { ...md, get() {
    const d = md.get.call(this);
    if (d && typeof d === 'object' && !czytane.has(this)) {
      czytane.add(this);
      let s = null, budzet = 1500;
      const idz = (o, g) => {
        if (!o || typeof o !== 'object' || g > 6 || --budzet < 0) return;
        const b = ArrayBuffer.isView(o) ? o.buffer : o;
        if (b instanceof ArrayBuffer || (G.SharedArrayBuffer && b instanceof SharedArrayBuffer)) { zapamietaj(b, b.byteLength >= PROG ? (s ??= 'wiadomość z innego wątku → ' + slad()) : ''); return; }
        if (Array.isArray(o)) { for (let i = 0; i < Math.min(o.length, 300); i++) idz(o[i], g + 1); return; }
        const p = Object.getPrototypeOf(o); if (p === Object.prototype || p === null) for (const k in o) idz(o[k], g + 1);
      };
      idz(d, 0);
    }
    return d;
  } });

  // --- obrazy i kanwy
  const cib = G.createImageBitmap;
  if (cib) G.createImageBitmap = function (...a) { const s = slad(); return cib.apply(this, a).then((b) => { P.liczniki.bitmapy++; P.obraz.set(b, s + (P.blob.get(a[0]) || '')); return b; }); };
  if (G.OffscreenCanvas) { const O = G.OffscreenCanvas; G.OffscreenCanvas = new Proxy(O, { construct(T, a, nt) { const r = Reflect.construct(T, a, nt === G.OffscreenCanvas ? T : nt); P.kanwa.set(r, slad()); return r; } }); }
  for (const K of [G.HTMLCanvasElement, G.OffscreenCanvas]) if (K) { const f = K.prototype.getContext; K.prototype.getContext = function (t, ...a) { const r = f.call(this, t, ...a); if (r) P.rodzajKanwy.set(this, t); return r; }; }
  if (typeof document !== 'undefined') {
    for (const k of ['createElement', 'createElementNS']) poWyniku(Document.prototype, k, (e) => { if (/^(canvas|img|video)$/i.test(e?.localName)) P.kanwa.set(e, slad()); });
    const I = G.Image; G.Image = new Proxy(I, { construct(T, a) { const r = Reflect.construct(T, a); P.kanwa.set(r, slad()); return r; } });
  }
  if (G.BaseAudioContext) { poObietnicy(BaseAudioContext.prototype, 'decodeAudioData', (b, s) => P.kanwa.set(b, s)); poWyniku(BaseAudioContext.prototype, 'createBuffer', (b) => P.kanwa.set(b, slad())); }

  // --- obiekty three: miejsce utworzenia tekstury i geometrii (konstruktory three nadają `id` przez Object.defineProperty)
  const dp = Object.defineProperty;
  Object.defineProperty = function (o, k, d) {
    if (k === 'id' && (o?.isTexture || o?.isBufferGeometry)) { P.tri.set(o, slad()); P.triLista.push(new WeakRef(o)); }
    return dp(o, k, d);
  };

  // --- karta
  if (!G.GPUDevice) return;
  const TEKSEL = { r8: 1, rg8: 2, r16: 2, rg16: 4, r32: 4, rg32: 8, rgba16: 8, rgba32: 16, depth16unorm: 2, stencil8: 1, 'depth32float-stencil8': 8, 'depth24plus-stencil8': 8 };
  const bajty = P.bajty = (t) => {
    const f = t.format, bc = /^bc(\d)/.exec(f), n3 = t.dimension === '3d'; let s = 0;
    const tk = bc ? (bc[1] === '1' || bc[1] === '4' ? 8 : 16) : TEKSEL[f] ?? TEKSEL[/^(rgba|rg|r)\d+(?=[a-z])/.exec(f)?.[0]] ?? 4;
    for (let m = 0; m < t.mipLevelCount; m++) {
      let w = Math.max(1, t.width >> m), h = Math.max(1, t.height >> m); if (bc) { w = Math.ceil(w / 4); h = Math.ceil(h / 4); }
      s += w * h * tk * (n3 ? Math.max(1, t.depthOrArrayLayers >> m) : t.depthOrArrayLayers);
    }
    return s * t.sampleCount;
  };
  // co sekundę: 0 tekstury, 1 bufory (stan), 2 bufory z mapowaniem przy tworzeniu, 3 writeBuffer, 4 writeTexture, 5 copyExternalImage, 6 potoki, 7 moduły, 8 utworzone tekstury
  const sek = (k, n) => { const i = performance.now() / 1000 | 0, w = P.os[i] ??= [0, 0, 0, 0, 0, 0, 0, 0, 0]; if (k !== undefined) w[k] += n; w[0] = P.T; w[1] = P.B; };
  const numer = new WeakMap();
  const zdejmij = (id, gc) => { const r = P.gpu.get(id); if (!r) return; P.gpu.delete(id); P[r.typ] -= r.n; P.liczniki[gc ? 'zGc' : 'usuniete']++; sek(); };
  const poGc = new FinalizationRegistry((id) => zdejmij(id, true));
  const dodaj = (o, r) => { const id = ++P.nr; r.t = performance.now(); r.s = slad(4); r.o = P.biezacy ? new WeakRef(P.biezacy) : null; P.gpu.set(id, r); numer.set(o, id); poGc.register(o, id); P[r.typ] += r.n; };
  const D = GPUDevice.prototype, ct = D.createTexture, cb = D.createBuffer;
  D.createTexture = function (d) { const t = ct.call(this, d), n = bajty(t); dodaj(t, { typ: 'T', n, l: d.label || '', w: t.width, h: t.height, d: t.depthOrArrayLayers, f: t.format, m: t.mipLevelCount, p: t.sampleCount, u: t.usage, x: t.dimension }); sek(8, n); return t; };
  D.createBuffer = function (d) { const b = cb.call(this, d); dodaj(b, { typ: 'B', n: d.size, l: d.label || '', u: d.usage, z: !!d.mappedAtCreation }); sek(2, d.mappedAtCreation ? d.size : 0); return b; };
  for (const K of [GPUTexture, GPUBuffer]) { const de = K.prototype.destroy; K.prototype.destroy = function () { zdejmij(numer.get(this)); return de.call(this); }; }
  // kod WGSL (ten sam napis, który trzyma three) i opisy potoków: `--scena potoki` buduje je potem na pustej stronie
  const csm = D.createShaderModule, nrModulu = new WeakMap();
  D.createShaderModule = function (d) { P.liczniki.moduly++; P.liczniki.kod += d.code.length; sek(7, 1); const m = csm.call(this, d); nrModulu.set(m, P.wgsl.length); P.wgsl.push([d.label || '', d.code]); return m; };
  const etapPotoku = (e) => e && { m: nrModulu.get(e.module), e: e.entryPoint, buffers: e.buffers, targets: e.targets, constants: e.constants };
  for (const k of ['createRenderPipelineAsync', 'createComputePipelineAsync', 'createRenderPipeline', 'createComputePipeline']) { const f = D[k]; D[k] = function (d) { P.liczniki.potoki++; sek(6, 1); P.potoki.push(k.includes('Render') ? { r: 1, l: d.label, v: etapPotoku(d.vertex), f: etapPotoku(d.fragment), primitive: d.primitive, depthStencil: d.depthStencil, multisample: d.multisample } : { l: d.label, c: etapPotoku(d.compute) }); return f.call(this, d); }; }
  const wgr = (rodzaj, k, n, prog) => { sek(k, n); if (n < prog) { const w = P.wgrane.get(rodzaj) || [0, 0]; w[0]++; w[1] += n; P.wgrane.set(rodzaj, w); return; } const s = rodzaj + ' | ' + slad(), w = P.wgrane.get(s) || [0, 0]; w[0]++; w[1] += n; P.wgrane.set(s, w); };
  // --slad 1: każde zgłoszenie do karty z miejscem w kodzie i chwilą, gdy karta je skończyła (do skoków pamięci karty)
  if (SLAD) { P.zgloszenia = []; const su = GPUQueue.prototype.submit; GPUQueue.prototype.submit = function (l) { const z = [Date.now(), 0, slad(4), P.liczniki.potoki]; P.zgloszenia.push(z); const w = su.call(this, l); this.onSubmittedWorkDone().then(() => { z[1] = Date.now(); }); return w; }; }
  const Q = GPUQueue.prototype, wb = Q.writeBuffer, wt = Q.writeTexture, ce = Q.copyExternalImageToTexture;
  Q.writeBuffer = function (b, o, d, od, n) { wgr('writeBuffer', 3, n !== undefined ? n * (d.BYTES_PER_ELEMENT || 1) : d.byteLength - (od || 0) * (d.BYTES_PER_ELEMENT || 1), 262144); return wb.apply(this, arguments); };
  Q.writeTexture = function (c, d, u, s) { const h = s.height ?? s[1] ?? 1, l = s.depthOrArrayLayers ?? s[2] ?? 1, r = u.bytesPerRow; wgr('writeTexture', 4, r ? Math.min(d.byteLength, r * (u.rowsPerImage && l > 1 ? u.rowsPerImage * l : h * l)) : d.byteLength, 262144); return wt.apply(this, arguments); };
  Q.copyExternalImageToTexture = function (z, c, s) { wgr('copyExternalImageToTexture', 5, (s.width ?? s[0]) * (s.height ?? s[1] ?? 1) * 4, 262144); return ce.apply(this, arguments); };
  // obiekt three, dla którego backend tworzy zasób (nazwa, plik obrazu, miejsce utworzenia)
  const podepnij = (b) => {
    for (const k of ['createTexture', 'createAttribute', 'createIndexAttribute', 'createStorageAttribute', 'createIndirectStorageAttribute']) {
      const f = b?.[k]; if (typeof f !== 'function') continue;
      b[k] = function (o, ...a) { const p = P.biezacy; P.biezacy = o; if (k !== 'createTexture') P.atrybuty.push(new WeakRef(o)); try { return f.call(this, o, ...a); } finally { P.biezacy = p; } };
    }
  };
  // `Core3D.renderer` powstaje już po `window.Core3D = …` (urządzenie karty przychodzi później), więc pilnują tego dwa jednorazowe zapisy
  const przyZapisie = (o, k, po) => { if (o[k]) { po(o[k]); return; } Object.defineProperty(o, k, { configurable: true, enumerable: true, get() { return undefined; }, set(v) { Object.defineProperty(o, k, { value: v, writable: true, configurable: true, enumerable: true }); po(v); } }); };
  if (typeof document !== 'undefined') przyZapisie(G, 'Core3D', (c) => przyZapisie(c, 'renderer', (w) => podepnij(w?.backend)));
}

/** Etapy ekranu ładowania (tekst kurtyny co 100 ms) — jedyny dodatek także w przebiegu bez haków. */
function ETAPY() {
  const E = []; Object.defineProperty(window, '__etapy', { value: E, enumerable: false });
  const z = setInterval(() => { const t = document.getElementById('kurtyna-tekst')?.textContent; if (t && E[E.length - 1]?.[1] !== t) E.push([Math.round(performance.timeOrigin + performance.now()), t]);
    if (window.__gra?.ready || window.__gra?.error) { E.push([Math.round(performance.timeOrigin + performance.now()), 'gra gotowa']); clearInterval(z); } }, 100);
}

/** Spis żywych zasobów karty (w stronie). Tekstura ma nazwę, plik i miejsce utworzenia obiektu three, bufor — miejsce utworzenia jego tablicy. */
function SPIS_KARTY() {
  const P = globalThis.__pam, geo = new Map(), wyn = [];
  const krotki = (u) => String(u || '').replace(/^https?:\/\/[^/]+\//, '').split('?')[0].slice(0, 120);
  const nazwyGeo = new Map();
  window.Core3D?.scene?.traverse((o) => { if (o.geometry && !nazwyGeo.has(o.geometry)) nazwyGeo.set(o.geometry, o.geometry.name || o.name || o.parent?.name || [].concat(o.material || [])[0]?.name || ''); });
  for (const r of P.triLista) { const g = r.deref(); if (!g?.isBufferGeometry) continue; for (const k of [...Object.keys(g.attributes), 'index']) { const a = k === 'index' ? g.index : g.attributes[k]; if (a) geo.set(a.isInterleavedBufferAttribute ? a.data : a, [nazwyGeo.get(g) ?? g.name ?? '', k, P.tri.get(g), nazwyGeo.has(g)]); } }
  for (const r of P.gpu.values()) {
    const o = r.o?.deref(), a = o?.isInterleavedBufferAttribute ? o.data : o, w = { typ: r.typ, n: r.n, l: r.l, s: r.s, t: Math.round(r.t), u: r.u };
    if (r.typ === 'T') {
      Object.assign(w, { wym: `${r.w}x${r.h}x${r.d}`, f: r.f, mip: r.m, msaa: r.p, x: r.x });
      if (o) { const i = o.image; w.l = r.l || o.name || ''; w.plik = krotki(i?.currentSrc || i?.src || o.userData?.url) || (i && P.obraz.get(i)?.split(' ← ')[1]) || ''; w.utworzona = P.tri.get(o); w.cel = !!(o.isRenderTargetTexture || o.renderTarget); w.obrazCpu = i?.data ? i.data.byteLength : 0; w.zrodlo = i?.constructor?.name || ''; }
    } else {
      w.mapowany = r.z;
      if (a) { w.tab = a.array ? a.array.constructor.name + '[' + a.array.length + ']' : ''; w.utworzona = a.array ? P.ab.get(a.array.buffer) : undefined; const g = geo.get(a); if (g) { w.geo = g[0]; w.pole = g[1]; w.geoS = g[2]; w.wScenie = g[3]; } w.rodzaj = a.isStorageBufferAttribute ? 'storage' : a.isInstancedBufferAttribute ? 'instancje' : a.isInterleavedBuffer ? 'przeplatany' : 'atrybut'; }
      else if (o === undefined && r.o) w.rodzaj = 'obiekt three już nie istnieje';
    }
    wyn.push(w);
  }
  const L = P.liczniki;
  const kod = {}; for (const [l, c] of P.wgsl) { const w = kod[l] ??= [0, 0]; w[0] += c.length; w[1]++; }
  return JSON.stringify({ kod: Object.entries(kod).map(([l, [b, n]]) => [b, n, l]).sort((a, b) => b[0] - a[0]).slice(0, 300), T: P.T, B: P.B, sztuk: P.gpu.size, liczniki: L, os: P.os, czas0: performance.timeOrigin, wgrane: [...P.wgrane].map(([k, [n, b]]) => [b, n, k]).sort((a, b) => b[0] - a[0]).slice(0, 200), wyn });
}

/** Kto w three trzyma tablicę (geometria, tekstura, bufor storage): Map bufor → opis, w stronie. */
function UCHWYTY() {
  const P = globalThis.__pam, u = P.uchwyty = new Map(), nazwy = new Map();
  if (typeof window === 'undefined') return 0;
  window.Core3D?.scene?.traverse((o) => { if (o.geometry && !nazwy.has(o.geometry)) nazwy.set(o.geometry, o.geometry.name || o.name || o.parent?.name || [].concat(o.material || [])[0]?.name || ''); });
  const dod = (a, t) => { const b = a?.buffer; if (b && !u.has(b)) u.set(b, t); };
  for (const r of P.triLista) { const o = r.deref(); if (!o) continue;
    if (o.isTexture) { const n = `tekstura „${o.name}” @ ${P.tri.get(o)}`; const i = o.source?.data ?? o.image; for (const q of Array.isArray(i) ? i : [i]) dod(q?.data ?? (ArrayBuffer.isView(q) ? q : null), n); for (const m of o.mipmaps || []) dod(m?.data, n + ' (mipmapy)'); }
    else { const n = `geometria „${nazwy.get(o) ?? o.name}”${nazwy.has(o) ? '' : ' (poza sceną)'} @ ${P.tri.get(o)}`; for (const k in o.attributes) dod(o.attributes[k].array ?? o.attributes[k].data?.array, n); dod(o.index?.array, n); } }
  for (const r of P.atrybuty) { const a = r.deref(); if (a) dod(a.array ?? a.data?.array, `bufor karty „${a.name || ''}”`); }
  return u.size;
}

/** Spis ArrayBufferów (this = tablica żywych z `LISTA_AB`). Odcisk z próbki 8192 słów i długości: ta sama treść dwa razy. */
function SPIS_AB(PROG) {
  const P = globalThis.__pam, w = []; let suma = 0, male = 0, maleN = 0;
  for (let i = 0; i < this.length; i++) {
    const b = this[i], n = b.byteLength; if (!n) continue;
    suma += n; if (n < PROG) { male += n; maleN++; continue; }
    let h = 2166136261, zero = true; const q = n >> 2, a = new Uint32Array(b, 0, q), kr = Math.max(1, Math.floor(q / 8192));
    for (let k = 0; k < q; k += kr) { const v = a[k]; if (v) zero = false; h = Math.imul(h ^ v, 16777619) ^ (v >>> 13); }
    w.push([n, i, P?.ab.get(b) || 'poza hakami', P?.uchwyty?.get(b) || '', (h >>> 0).toString(36) + ':' + n, zero ? 1 : 0]);
  }
  return JSON.stringify({ suma, male, maleN, sztuk: this.length, w: w.sort((x, y) => y[0] - x[0]) });
}
/** Obrazy, kanwy, dźwięki: rozmiar po rozpakowaniu (policzony z wymiarów). */
function SPIS_OBRAZOW() {
  const P = globalThis.__pam, w = []; let zamkniete = 0;
  const kr = (u) => String(u || '').replace(/^https?:\/\/[^/]+\//, '').split('?')[0].slice(0, 120);
  for (const o of this) {
    const k = o.constructor?.name || '?';
    if (k === 'ImageBitmap' || k === 'VideoFrame') { const x = o.width ?? o.codedWidth; if (!x) { zamkniete++; continue; } w.push([x * (o.height ?? o.codedHeight) * 4, k, `${x}x${o.height ?? o.codedHeight}`, P?.obraz.get(o) || '', '']); }
    else if (k === 'AudioBuffer') w.push([o.length * o.numberOfChannels * 4, k, `${o.numberOfChannels} kan. ${o.duration.toFixed(1)} s`, P?.kanwa.get(o) || '', '']);
    else if (k === 'Memory') w.push([o.buffer.byteLength, 'WASM', '', P?.ab.get(o.buffer) || '', '']);
    else if (k === 'HTMLImageElement') w.push([o.naturalWidth * o.naturalHeight * 4, 'img', `${o.naturalWidth}x${o.naturalHeight}`, P?.kanwa.get(o) || '', kr(o.currentSrc || o.src)]);
    else if (k === 'HTMLVideoElement') w.push([o.videoWidth * o.videoHeight * 4, 'video', `${o.videoWidth}x${o.videoHeight}`, P?.kanwa.get(o) || '', kr(o.currentSrc)]);
    else w.push([o.width * o.height * 4, k === 'HTMLCanvasElement' ? 'kanwa' : 'kanwa poza stroną', `${o.width}x${o.height} ${P?.rodzajKanwy.get(o) || 'bez kontekstu'}`, P?.kanwa.get(o) || '', '']);
  }
  return JSON.stringify({ zamkniete, w: w.sort((a, b) => b[0] - a[0]) });
}

// ---------------------------------------------------------------------------------------------- system: procesy, karta, mapa pamięci
const ps = (kod) => ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from('$ProgressPreference="SilentlyContinue";' + kod, 'utf16le').toString('base64')];
/** Co sekundę: [ms, { typ: [prywatna, robocza, szczyt prywatnej] }, wolny RAM, wolny limit, karta: [dedykowana, wspólna, zadeklarowana]] w bajtach. */
function monitorProcesow() {
  const seria = [], p = spawn('powershell', ps(`$r=${process.pid}; $gl=(Get-CimInstance Win32_Process -Filter "ParentProcessId=$r AND Name='chrome.exe'").ProcessId
while($true){ $t=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
 $l=foreach($q in @(Get-CimInstance Win32_Process -Filter "ParentProcessId=$gl OR ProcessId=$gl")){ $y=if($q.CommandLine -match '--type=([a-z-]+)'){$matches[1]}else{'browser'}; if($y -eq 'gpu-process'){$k=$q.ProcessId}; '{0}:{1}:{2}:{3}:{4}' -f $y,$q.ProcessId,$q.PrivatePageCount,$q.WorkingSetSize,([long]$q.PeakPageFileUsage*1024) }
 $o=Get-CimInstance Win32_OperatingSystem -Property FreePhysicalMemory,FreeVirtualMemory
 $g=@(Get-CimInstance Win32_PerfRawData_GPUPerformanceCounters_GPUProcessMemory -Filter "Name LIKE 'pid_$($k)_%'") | Sort-Object TotalCommitted -Descending | Select-Object -First 1
 "$t|$($l -join ',')|$($o.FreePhysicalMemory)|$($o.FreeVirtualMemory)|$($g.DedicatedUsage):$($g.SharedUsage):$($g.TotalCommitted)"
 $s=1000-([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()-$t); if($s -gt 0){Start-Sleep -Milliseconds $s} }`), { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
  createInterface({ input: p.stdout }).on('line', (l) => {
    const [t, pr, wr, wl, g] = l.trim().split('|'); if (!g) return;
    const r = {}, pid = {}; for (const x of pr.split(',')) { const [y, id, a, b, c] = x.split(':'); const w = r[y] ??= [0, 0, 0]; if (+a > w[0]) pid[y] = +id; w[0] += +a; w[1] += +b; w[2] += +c; }
    seria.push({ t: +t, p: r, pid, ram: +wr * 1024, limit: +wl * 1024, karta: g.split(':').map(Number) });
  });
  let malo = 0;
  const straz = setInterval(() => { const o = seria[seria.length - 1]; malo = o && (o.ram < 500 * MB || o.limit < 700 * MB) ? malo + 1 : 0; if (malo < 4) return;
    clearInterval(straz); console.error(`PRZERWANE: wolny RAM ${mb(o.ram)} MB, wolny limit ${mb(o.limit)} MB`); R.uwagi.push('przerwane przez strażnika pamięci — dalszych spisów brak');
    chrome.close().finally(() => { try { podsumuj(); raport(); } catch { /* za wcześnie na tekst */ } zapisz(); process.exit(2); }); }, 1000);
  return { seria, ost: () => seria[seria.length - 1], stop: () => { clearInterval(straz); p.kill(); } };
}
/** `--slad 1`: pamięć karty co ok. 50 ms, żeby skok dało się zestawić ze zgłoszeniami do karty. */
function monitorKarty() {
  const w = [], p = spawn('powershell', ps(`$r=${process.pid}; $gl=(Get-CimInstance Win32_Process -Filter "ParentProcessId=$r AND Name='chrome.exe'").ProcessId; $k=$null
while($true){ if(-not $k){ $k=(Get-CimInstance Win32_Process -Filter "ParentProcessId=$gl" | Where-Object { $_.CommandLine -match '--type=gpu-process' }).ProcessId }
 $g=@(Get-CimInstance Win32_PerfRawData_GPUPerformanceCounters_GPUProcessMemory -Filter "Name LIKE 'pid_$($k)_%'") | Sort-Object TotalCommitted -Descending | Select-Object -First 1; "$([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds())|$($g.TotalCommitted)" }`), { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
  createInterface({ input: p.stdout }).on('line', (l) => { const [t, n] = l.trim().split('|').map(Number); if (n) w.push([t, mb(n)]); });
  return { w, stop: () => p.kill() };
}
/** Mapa pamięci procesu: ile zadeklarowanej pamięci jest prywatne / mapowane / obraz pliku i w jakich blokach (VirtualQueryEx). */
function mapaPamieci(pid) {
  const cs = `using System;using System.Collections.Generic;using System.Runtime.InteropServices;public class Mapa{[StructLayout(LayoutKind.Sequential)]public struct M{public IntPtr B,A;public uint AP,x;public IntPtr R;public uint S,P,T,y;}
[DllImport("kernel32")]static extern IntPtr OpenProcess(uint a,bool b,int p);[DllImport("kernel32")]static extern IntPtr VirtualQueryEx(IntPtr h,IntPtr a,out M m,IntPtr l);[DllImport("kernel32")]static extern bool CloseHandle(IntPtr h);
public static string Licz(int pid){IntPtr h=OpenProcess(0x1000,false,pid);if(h==IntPtr.Zero)h=OpenProcess(0x400,false,pid);if(h==IntPtr.Zero)return "";long a=0;M m;var d=new Dictionary<string,long>();
while(VirtualQueryEx(h,new IntPtr(a),out m,new IntPtr(48))!=IntPtr.Zero){long r=(long)m.R;if(r<=0)break;if(m.S==0x1000){string t=m.T==0x20000?"P":m.T==0x40000?"M":"I";string k=t+":"+((long)m.A);long v;d.TryGetValue(k,out v);d[k]=v+r;}long n=(long)m.B+r;if(n<=a)break;a=n;}CloseHandle(h);
var w=new List<string>();foreach(var e in d)w.Add(e.Key.Substring(0,1)+e.Value);return string.Join(",",w);}}`;
  const r = spawnSync('powershell', ps(`Add-Type -TypeDefinition @'\n${cs}\n'@\n[Mapa]::Licz(${pid})`), { encoding: 'utf8', maxBuffer: 64 * MB, windowsHide: true });
  const w = { P: 0, M: 0, I: 0 }, kub = {}, duze = {}; const gr = [0.0625, 1, 4, 16, 64, 128, 256, 1024, 1e9];
  for (const x of (r.stdout || '').trim().split(',')) { if (!x) continue; const t = x[0], n = +x.slice(1); w[t] += n; const k = t + ' ≤' + gr.find((q) => n <= q * MB) + ' MB'; const q = kub[k] ??= [0, 0]; q[0]++; q[1] += n; if (n >= MB / 2) { const d = t + ' ' + mb(n); duze[d] = (duze[d] || 0) + 1; } }
  return { prywatneMB: mb(w.P), mapowaneMB: mb(w.M), plikiMB: mb(w.I), kubelki: Object.fromEntries(Object.entries(kub).map(([k, [n, s]]) => [k, `${n} szt. ${mb(s)} MB`])),
    duzeBloki: Object.entries(duze).map(([k, n]) => [k, n]).sort((a, b) => b[1] * +b[0].slice(2) - a[1] * +a[0].slice(2)) };
}

// ---------------------------------------------------------------------------------------------- CDP: sesje workerów, spisy, zrzut przeglądarki, migawka sterty
const wiersz = (b, n, t) => `${mb(b).toFixed(1).padStart(8)} MB ${String(n).padStart(5)}  ${t}`;
const opisT = (x) => `${x.l || x.plik || '(bez nazwy)'} | ${x.wym} ${x.f}${x.mip > 1 ? ' mip' + x.mip : ''}${x.msaa > 1 ? ' MSAA' + x.msaa : ''}${x.plik && x.l ? ' | ' + x.plik : ''}${x.obrazCpu ? ` | kopia w pamięci strony ${mb(x.obrazCpu)} MB` : ''} | utworzona: ${x.utworzona || x.s}`;
const opisB = (x) => `${x.l || x.geo || '(bez nazwy)'} | ${x.rodzaj || ''} ${x.pole || ''} użycie ${x.u}${x.geo !== undefined && !x.wScenie ? ' | geometria poza sceną' : ''} | utworzona: ${x.utworzona || x.geoS || x.s}`;
/** Suma po kluczu: [[bajty, sztuk, klucz]] malejąco. */
const grupuj = (l, klucz, ile) => { const g = new Map(); for (const x of l) { const k = klucz(x), w = g.get(k) || [0, 0]; w[0] += ile(x); w[1]++; g.set(k, w); } return [...g].map(([k, [b, n]]) => [b, n, k]).sort((a, b) => b[0] - a[0]); };
const R = args.przelicz ? JSON.parse(readFileSync(join(out, nazwa + '.json'), 'utf8')) : { scena, haki, parametry: args, punkty: [], uwagi: [] };
if (args.przelicz) { raport(); process.exit(0); }
const zapisz = () => writeFileSync(join(out, nazwa + '.json'), JSON.stringify(R));
// Gra bierze razem ok. 19 GB (karta, strona, pamięć dzielona). Kolejka czeka na 11 GB wolnego RAM-u, a w biegu pilnuje strażnik
// w `monitorProcesow`: gdy kończy się RAM albo limit systemu, przebieg się przerywa, zanim zatrzyma się cały komputer.
const { server, base } = await startVite(Number(args.port || 5699));
const chrome = await startChrome({ width: Number(args.width || 1920), height: Number(args.height || 1080), takt: args.takt !== '0' });
const { cdp } = chrome, logi = await attachLogs(chrome), M = monitorProcesow(), workery = new Map();
// włączony podgląd sieci (attachLogs) trzyma w stronie treść pobranych plików — kilkaset MB, których u gracza nie ma
if (args.siec !== '1') await cdp.send('Network.disable');
/** Polecenie w sesji workera (albo strony, gdy `s` puste). `Cdp` nie zna sesji, więc wiadomość składa się tutaj. */
const wyslij = (s, method, params = {}, limit = 180000) => new Promise((ok, zle) => {
  const id = ++cdp.id, z = setTimeout(() => { cdp.pending.delete(id); zle(new Error(`${method}: brak odpowiedzi po ${limit / 1000} s`)); }, limit);
  cdp.pending.set(id, { ok: (w) => { clearTimeout(z); ok(w); }, reject: (e) => { clearTimeout(z); zle(e); } });
  cdp.ws.send(JSON.stringify({ id, method, params, ...(s ? { sessionId: s } : {}) }));
});
const ZRODLO = `(${HAK})(${PROG}, ${args.slad === '1'});\n//# sourceURL=pam-hak.js`;
cdp.on((m) => {
  if (m.method === 'Target.attachedToTarget') {
    const s = m.params.sessionId, i = m.params.targetInfo;
    if (/worker/.test(i.type)) { workery.set(s, { typ: i.type, url: i.url.replace(/^https?:\/\/[^/]+\//, '').split('?')[0], nazwa: i.title, od: Date.now() }); if (haki !== 'nie') wyslij(s, 'Runtime.evaluate', { expression: ZRODLO }).catch(() => {}); }
    wyslij(s, 'Runtime.runIfWaitingForDebugger').catch(() => {});
  }
  if (m.method === 'Target.detachedFromTarget') { const w = workery.get(m.params.sessionId); if (w) w.koniec = Date.now(); }
});
const js = (s, ms = 120000) => evaluate(cdp, '(async()=>{const h=window.__gra;' + s + '})()', ms);
const zywe = () => [...workery].filter(([, w]) => !w.koniec);
async function wartosc(s, expression) { const r = await wyslij(s, 'Runtime.evaluate', { expression, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; }
/** Żywe tablice ≥ PROG: `queryObjects` w Chrome nie oddaje ArrayBufferów, więc lista pochodzi z haków i z tego, co trzyma three. */
const LISTA_AB = (k) => `(()=>{const P=globalThis.__pam,S=new Set(),K=globalThis.${k}; if(!K) return []; for(const r of P.abLista){const b=r.deref(); if(b instanceof K&&b.byteLength) S.add(b)} if(P.uchwyty) for(const b of P.uchwyty.keys()) if(b instanceof K&&b.byteLength>=${PROG}) S.add(b); return [...S]})()`;
/** Wszystkie żywe obiekty klas `klasy` (Chrome najpierw sprząta śmieci) przepuszczone przez funkcję spisu. */
async function obiekty(s, klasa, fn, ...a) {
  if (klasa.endsWith('ArrayBuffer')) {
    const q = await wyslij(s, 'Runtime.evaluate', { expression: LISTA_AB(klasa), objectGroup: 'spis' }), r = await wyslij(s, 'Runtime.callFunctionOn', { functionDeclaration: String(fn), objectId: q.result.objectId, arguments: a.map((value) => ({ value })), returnByValue: true });
    if (r.exceptionDetails) throw new Error(klasa + ': ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return { ...JSON.parse(r.result.value), uchwyt: q.result.objectId };
  }
  const p = await wyslij(s, 'Runtime.evaluate', { expression: `typeof ${klasa.split('.')[0]}==='undefined'?null:${klasa}.prototype`, objectGroup: 'spis' });
  if (!p.result.objectId) return null;
  const q = await wyslij(s, 'Runtime.queryObjects', { prototypeObjectId: p.result.objectId, objectGroup: 'spis' });
  const r = await wyslij(s, 'Runtime.callFunctionOn', { functionDeclaration: String(fn), objectId: q.objects.objectId, arguments: a.map((value) => ({ value })), returnByValue: true });
  if (r.exceptionDetails) throw new Error(klasa + ': ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return { ...JSON.parse(r.result.value), uchwyt: q.objects.objectId };
}
const sterta = async (s) => { const u = await wyslij(s, 'Runtime.getHeapUsage'); return { stertaMB: mb(u.usedSize), zajetaMB: mb(u.totalSize), domMB: mb(u.embedderHeapUsedSize || 0), tabliceMB: mb(u.backingStorageSize || 0) }; };
const smieci = async (s) => { await wyslij(s, 'HeapProfiler.collectGarbage'); await wyslij(s, 'HeapProfiler.collectGarbage'); };
const proces = () => { const o = M.ost(); if (!o) return null; const w = {}; for (const k in o.p) w[k] = o.p[k].slice(0, 2).map(mb); return { MB: w, kartaMB: o.karta.map(mb), wolnyRamMB: mb(o.ram), wolnyLimitMB: mb(o.limit) }; };
/** Pełny spis jednego wątku: tablice zwykłe i dzielone, obrazy, kanwy, dźwięki. */
async function spisWatku(s, strona) {
  const w = { sterta: await sterta(s) };
  await smieci(s); w.poSprzataniu = await sterta(s);
  if (haki !== 'nie') await wartosc(s, `(${UCHWYTY})()`).catch((e) => R.uwagi.push('uchwyty: ' + e.message));
  w.ab = await obiekty(s, 'ArrayBuffer', SPIS_AB, PROG); w.sab = await obiekty(s, 'SharedArrayBuffer', SPIS_AB, PROG);
  w.obrazy = {};
  for (const k of strona ? ['ImageBitmap', 'HTMLCanvasElement', 'OffscreenCanvas', 'HTMLImageElement', 'HTMLVideoElement', 'VideoFrame', 'AudioBuffer', 'WebAssembly.Memory'] : ['ImageBitmap', 'OffscreenCanvas', 'WebAssembly.Memory']) {
    const o = await obiekty(s, k, SPIS_OBRAZOW).catch((e) => { R.uwagi.push(`${k}: ${e.message}`); return null; }); if (o) { delete o.uchwyt; w.obrazy[k] = o; }
  }
  // spis trzyma wszystkie tablice, dopóki się go nie odda — bez tego kolejny punkt widziałby je jako żywe
  await wyslij(s, 'Runtime.releaseObjectGroup', { objectGroup: 'spis' }); if (haki !== 'nie') await wartosc(s, 'globalThis.__pam && void (__pam.uchwyty = null)');
  return w;
}
/** Punkt pomiaru: procesy, sterty, karta, tablice. `pelny` — z listami. */
async function punkt(n, pelny = true) {
  const p = { n, t: Date.now(), procesPrzed: proces(), stertaPrzed: await sterta() };
  if (haki !== 'nie') {
    p.karta = JSON.parse(await wartosc(null, `(${SPIS_KARTY})()`));
    p.strona = await spisWatku(null, true);
    p.workery = []; for (const [s, w] of zywe()) p.workery.push({ ...w, s, ...(await spisWatku(s, false).catch((e) => ({ blad: e.message }))) });
    p.dzielone = p.workery.flatMap((w) => w.sab?.w || []).length;
  } else {
    await smieci(); p.stronaBez = await sterta();
    p.workeryBez = []; for (const [s, w] of zywe()) p.workeryBez.push({ ...w, ...(await sterta(s).catch(() => ({}))) });
  }
  await sleep(4000); p.procesPo = proces(); { const o = M.ost(); p.dzielonaProcesowMB = [mapaPamieci(o.pid['gpu-process']).mapowaneMB, mapaPamieci(o.pid.renderer).mapowaneMB]; }
  R.punkty.push(p); zapisz();
  const k = p.karta, a = p.strona;
  console.log(`[${n}]`, JSON.stringify(p.procesPo?.MB), 'karta (Windows) MB', JSON.stringify(p.procesPo?.kartaMB), 'dzielona', JSON.stringify(p.dzielonaProcesowMB), k ? `| tekstury ${mb(k.T)} bufory ${mb(k.B)} (${k.sztuk} szt.) | ArrayBuffer ${mb(a.ab.suma)} dzielone ${mb(a.sab?.suma || 0)} | sterta ${a.poSprzataniu.stertaMB}` : JSON.stringify(p.stronaBez));
  return p;
}

/** Zrzut `memory-infra` przeglądarki: co sama wie o swojej pamięci (proces karty: Dawn; proces strony: V8, Blink, obrazy, PartitionAlloc). */
async function zrzutPrzegladarki() {
  let koniec; const gotowe = new Promise((ok) => { koniec = ok; }), naKoniec = (m) => { if (m.method === 'Tracing.tracingComplete') koniec(m.params.stream); };
  cdp.on(naKoniec);
  await wyslij(null, 'Tracing.start', { transferMode: 'ReturnAsStream', traceConfig: { recordMode: 'recordAsMuchAsPossible', includedCategories: ['disabled-by-default-memory-infra'], excludedCategories: ['*'], memoryDumpConfig: { triggers: [] } } });
  const d = await wyslij(null, 'Tracing.requestMemoryDump', { levelOfDetail: 'detailed' });
  await wyslij(null, 'Tracing.end'); const strumien = await gotowe; let tekst = '';
  for (;;) { const c = await wyslij(null, 'IO.read', { handle: strumien, size: 8 * MB }); tekst += c.base64Encoded ? Buffer.from(c.data, 'base64').toString('utf8') : c.data; if (c.eof) break; }
  await wyslij(null, 'IO.close', { handle: strumien });
  const ev = JSON.parse(tekst).traceEvents, nazwy = {}, pr = {};
  for (const e of ev) if (e.name === 'process_name') nazwy[e.pid] = e.args.name;
  for (const e of ev) {
    if (e.ph !== 'v' || !e.args?.dumps) continue; const w = pr[e.pid] ??= { nazwa: nazwy[e.pid], sumy: {}, poz: {} }, x = e.args.dumps;
    if (x.process_totals) for (const [k, v] of Object.entries(x.process_totals)) if (typeof v === 'string') w.sumy[k] = mb(parseInt(v, 16));
    for (const [k, v] of Object.entries(x.allocators || {})) { const a = v.attrs || {}, n = a.size ? parseInt(a.size.value, 16) : 0; if (n >= 65536) w.poz[k] = { MB: mb(n), ...Object.fromEntries(Object.entries(a).filter(([q]) => q !== 'size').slice(0, 14).map(([q, z]) => [q, z.type === 'string' ? z.value : z.units === 'bytes' ? mb(parseInt(z.value, 16)) + ' MB' : parseInt(z.value, 16)])) }; }
  }
  return { sukces: d.success, procesy: Object.values(pr) };
}

/** Migawka sterty jednego wątku na dysk, potem kto trzyma tablice: najkrótsza droga od korzenia do każdego bufora ≥ PROG. */
async function migawka(s, spis, ile = 160) {
  const plik = join(out, `migawka-${nazwa}.heapsnapshot`), fd = openSync(plik, 'w');
  // numery buforów w migawce: spis tablic (indeks w wyniku queryObjects) ↔ węzeł migawki
  const nry = new Map();
  for (const x of (spis?.w || []).slice(0, ile)) { try { const o = await wyslij(s, 'Runtime.callFunctionOn', { functionDeclaration: 'function(i){return this[i]}', objectId: spis.uchwyt, arguments: [{ value: x[1] }] }); nry.set(+(await wyslij(s, 'HeapProfiler.getHeapObjectId', { objectId: o.result.objectId })).heapSnapshotObjectId, x); } catch { /* bufor zniknął */ } }
  // uchwyty spisu precz, inaczej migawka pokazuje, że tablice trzyma narzędzie
  await wyslij(s, 'Runtime.releaseObjectGroup', { objectGroup: 'spis' }); await wartosc(s, 'globalThis.__pam && void (__pam.uchwyty = null)');
  let zbieraj = true; cdp.on((m) => { if (zbieraj && m.method === 'HeapProfiler.addHeapSnapshotChunk' && (m.sessionId || null) === (s || null)) writeSync(fd, m.params.chunk); });
  await wyslij(s, 'HeapProfiler.takeHeapSnapshot', { reportProgress: false }, 600000); zbieraj = false; closeSync(fd);
  const w = analizaMigawki(plik, nry); if (args.zostaw !== '1') unlinkSync(plik); return w;
}
function analizaMigawki(plik, nry) {
  const b = readFileSync(plik); let i = b.indexOf('"nodes":[');
  const nag = JSON.parse(b.subarray(0, i).toString('utf8').replace(/,\s*$/, '') + '}').snapshot, m = nag.meta;
  const liczby = (od, ile) => { const a = new Float64Array(ile); let n = 0, v = 0, c, j = od, w = false; for (;; j++) { c = b[j]; if (c >= 48 && c <= 57) { v = v * 10 + c - 48; w = true; } else { if (w) { a[n++] = v; v = 0; w = false; } if (c === 93) break; } } return [a, j]; };
  const NF = m.node_fields.length, EF = m.edge_fields.length; let N, E;
  [N, i] = liczby(i + 9, nag.node_count * NF); [E, i] = liczby(b.indexOf('"edges":[', i) + 9, nag.edge_count * EF);
  const S = JSON.parse(b.subarray(b.indexOf('"strings":[', i) + 10, b.lastIndexOf(']') + 1).toString('utf8'));
  const f = (n) => m.node_fields.indexOf(n), fT = f('type'), fN = f('name'), fI = f('id'), fS = f('self_size'), fE = f('edge_count'), typyN = m.node_types[0], typyE = m.edge_types[0], n = nag.node_count;
  const start = new Uint32Array(n + 1); for (let q = 0; q < n; q++) start[q + 1] = start[q] + N[q * NF + fE];
  const rodz = new Int32Array(n).fill(-1), kraw = new Int32Array(n), kol = new Int32Array(n), slaba = typyE.indexOf('weak'); let a = 0, z = 1; rodz[0] = 0;
  while (a < z) { const q = kol[a++]; for (let e = start[q]; e < start[q + 1]; e++) { if (E[e * EF] === slaba) continue; const d = E[e * EF + 2] / NF; if (rodz[d] < 0 && d) { rodz[d] = q; kraw[d] = e; kol[z++] = d; } } }
  const nazwaN = (q) => (S[N[q * NF + fN]] || '').slice(0, 60), nazwaE = (e) => { const t = typyE[E[e * EF]], v = E[e * EF + 1]; return t === 'element' || t === 'hidden' ? '[]' : S[v]; };
  const droga = (q, ile) => { const w = []; for (let g = 0; g < ile && q && rodz[q] >= 0; g++) { const r = rodz[q]; w.push(`${nazwaN(r) || typyN[N[r * NF + fT]]}.${nazwaE(kraw[q])}`); q = r; } return w.reverse().join(' → '); };
  const typy = {}; let tablice = 0, male = 0; const wyn = [];
  for (let q = 0; q < n; q++) {
    const t = typyN[N[q * NF + fT]], r = N[q * NF + fS]; typy[t] = (typy[t] || 0) + r; if (r < PROG && /ArrayBufferData/.test(nazwaN(q))) male += r;
    if (r >= PROG && /ArrayBufferData/.test(nazwaN(q))) { tablice += r; const bf = rodz[q]; const x = nry.get(N[bf * NF + fI]); wyn.push([r, droga(bf, 9), droga(bf, 4), x ? x[2] : '']); }
  }
  wyn.sort((x, y) => y[0] - x[0]);
  return { wezly: n, typyMB: Object.fromEntries(Object.entries(typy).map(([k, v]) => [k, mb(v)])), tabliceMB: mb(tablice), maleTabliceMB: mb(male), wyn: wyn.slice(0, 600), grupy: grupuj(wyn, (x) => x[2], (x) => x[0]).slice(0, 200) };
}

// ---------------------------------------------------------------------------------------------- tekst
function raport() {
  const t = [`PAMIĘĆ GRY — scena ${scena}, haki: ${haki}, okno ${args.width || 1920} × ${args.height || 1080}`, ''];
  const d = (x) => t.push(x), sek = R.os0 || 0;
  if (R.szczyt) { d(`SZCZYT I STAN USTALONY (zmierzone, MB pamięci prywatnej procesów): ${JSON.stringify(R.szczyt)}`); d(''); }
  if (R.pusta) { d('PUSTA STRONA (zmierzone, MB: karta prywatna, strona prywatna, karta wg Windows [dedykowana, wspólna, zadeklarowana], pamięć dzielona [proces karty, strona])'); for (const x of R.pusta) d(`  ${x.n.padEnd(76)} ${JSON.stringify(x.p.MB['gpu-process'])} ${JSON.stringify(x.p.MB.renderer)} ${JSON.stringify(x.p.kartaMB)} ${JSON.stringify(x.p.wspolnaMB)}`); d(''); }
  for (const p of R.punkty) d(`PUNKT ${p.n}: procesy ${JSON.stringify(p.procesPo?.MB)}, karta ${JSON.stringify(p.procesPo?.kartaMB)}, pamięć dzielona [karta, strona] ${JSON.stringify(p.dzielonaProcesowMB)}, tekstury ${mb(p.karta?.T || 0)}, bufory ${mb(p.karta?.B || 0)}, ArrayBuffer strony ${mb(p.strona?.ab?.suma || 0)} + dzielone ${mb(p.strona?.sab?.suma || 0)}, sterta ${p.strona?.poSprzataniu.stertaMB ?? p.stronaBez?.stertaMB}`);
  const p = R.punkty.find((x) => x.karta && x.strona);
  if (p) {
    const k = p.karta, T = k.wyn.filter((x) => x.typ === 'T'), B = k.wyn.filter((x) => x.typ === 'B');
    d(''); d(`=== KARTA, punkt „${p.n}”: tekstury ${mb(k.T)} MB (${T.length}), bufory ${mb(k.B)} MB (${B.length}) — policzone z wymiarów; ${JSON.stringify(k.liczniki)}`);
    d('--- TEKSTURY'); for (const [b, n, s] of grupuj(T, opisT, (x) => x.n).slice(0, 80)) d(wiersz(b, n, s));
    d('--- TEKSTURY WG PLIKU, KTÓRY JE TWORZY'); for (const [b, n, s] of grupuj(T, (x) => /\(([^:()]+):/.exec(x.utworzona || x.s)?.[1] || (x.utworzona || x.s), (x) => x.n).slice(0, 60)) d(wiersz(b, n, s));
    d('--- BUFORY'); for (const [b, n, s] of grupuj(B, opisB, (x) => x.n).slice(0, 80)) d(wiersz(b, n, s));
    d('--- BUFORY WG PLIKU, KTÓRY JE TWORZY'); for (const [b, n, s] of grupuj(B, (x) => /\(([^:()]+):/.exec(x.utworzona || x.geoS || x.s)?.[1] || (x.utworzona || x.geoS || x.s), (x) => x.n).slice(0, 60)) d(wiersz(b, n, s));
    d('--- WGRYWANIE OD STARTU (suma, liczba wywołań)'); for (const [b, n, s] of k.wgrane.slice(0, 50)) d(wiersz(b, n, s));
    d('--- KOD WGSL WG NAZWY (rozmiar tekstu, liczba modułów)'); for (const [b, n, s] of k.kod.slice(0, 40)) d(wiersz(b, n, s || '(bez nazwy)'));
    const watek = (n, w) => {
      if (!w.ab) { d(`=== ${n}: ${w.blad || 'brak danych'}`); return; }
      d(''); d(`=== ${n}: po sprzątaniu ${JSON.stringify(w.poSprzataniu)}; ArrayBuffer ≥ 64 KB z miejscem utworzenia ${mb(w.ab.suma)} MB (${w.ab.sztuk}), dzielone ${mb(w.sab?.suma || 0)} MB, małe (< 64 KB) ${(w.poSprzataniu.tabliceMB - mb(w.ab.suma)).toFixed(1)} MB`);
      for (const [x, o] of [['ARRAYBUFFER', w.ab], ['DZIELONE (SharedArrayBuffer)', w.sab]]) if (o?.w.length) { d(`--- ${x} wg miejsca utworzenia`); for (const [b, c, s] of grupuj(o.w, (q) => q[2] + (q[3] ? '  ⇒ ' + q[3].split(' @ ')[0] : '') + (q[5] ? '  [same zera]' : ''), (q) => q[0]).slice(0, 80)) d(wiersz(b, c, s)); }
      for (const [x, o] of Object.entries(w.obrazy)) if (o.w.length || o.zamkniete) { d(`--- ${x}: żywe ${o.w.length}, razem ${mb(o.w.reduce((q, y) => q + y[0], 0))} MB po rozpakowaniu (policzone), zamknięte ${o.zamkniete}`); for (const [b, c, s] of grupuj(o.w, (q) => `${q[1]} ${q[2]} ${q[4]} | ${q[3]}`, (q) => q[0]).slice(0, 40)) d(wiersz(b, c, s)); }
    };
    watek('STRONA', p.strona); for (const w of p.workery) watek(`WORKER ${w.url} ${w.nazwa || ''}`, w);
    // ta sama treść dwa razy: w jednym wątku albo w wątku i na stronie (pamięć dzielona liczy się raz)
    const tr = new Map(), dod = (w, l) => { for (const q of l || []) if (!q[5]) (tr.get(q[4]) || tr.set(q[4], []).get(q[4])).push([w, q]); };
    dod('strona', p.strona.ab.w); for (const w of p.workery) dod(w.url.split('/').pop(), w.ab?.w); dod('dzielone', p.strona.sab?.w);
    const pow = [...tr.values()].filter((x) => x.length > 1).map((x) => [x[0][1][0] * (x.length - 1), x.length, x.map(([w, q]) => `${w}: ${q[2].split(' < ')[0]}`)]).sort((a, b) => b[0] - a[0]);
    R.powtorzenia = pow.slice(0, 400); R.powtorzeniaMB = mb(pow.reduce((s, x) => s + x[0], 0));
    d(''); d(`=== TA SAMA TREŚĆ WIĘCEJ NIŻ RAZ (odcisk z próbki): nadmiar ${R.powtorzeniaMB} MB`); for (const [b, n, s] of grupuj(pow, (x) => [...new Set(x[2])].join('  =  '), (x) => x[0]).slice(0, 80)) d(wiersz(b, n, s));
  }
  if (R.punkty.length > 1 && p) {
    const o = R.punkty.filter((x) => x.karta && x.strona), z = o[o.length - 1]; d(''); d(`=== PRZYROST „${p.n}” → „${z.n}” (> 0,5 MB)`);
    // klucz bez stanu „w scenie”: ta sama geometria raz jest w kadrze, raz nie
    const skad = (x) => `${x.typ === 'T' ? `${x.l || x.plik} ${x.wym} ${x.f}` : `${x.rodzaj || ''} ${x.pole || ''}`} | utworzona: ${x.utworzona || x.s}`;
    const roz = (tyt, fa, kl, il) => {
      const A = new Map(grupuj(fa(p), kl, il).map((x) => [x[2], x])), Z = new Map(grupuj(fa(z), kl, il).map((x) => [x[2], x]));
      const w = [...new Set([...A.keys(), ...Z.keys()])].map((k) => [(Z.get(k)?.[0] || 0) - (A.get(k)?.[0] || 0), (Z.get(k)?.[1] || 0) - (A.get(k)?.[1] || 0), k]).sort((x, y) => Math.abs(y[0]) - Math.abs(x[0]));
      d(`--- ${tyt}: razem ${mb(w.reduce((s, x) => s + x[0], 0))} MB`); for (const x of w.filter((q) => Math.abs(q[0]) > MB / 2).slice(0, 40)) d(wiersz(...x));
    };
    roz('tekstury', (x) => x.karta.wyn.filter((q) => q.typ === 'T'), skad, (x) => x.n); roz('bufory', (x) => x.karta.wyn.filter((q) => q.typ === 'B'), skad, (x) => x.n); roz('ArrayBuffer strony', (x) => x.strona.ab.w, (q) => q[2], (q) => q[0]);
    const fiz = (x) => x.workery.find((q) => /fizyka/.test(q.url))?.ab?.w || []; roz('ArrayBuffer workera fizyki', fiz, (q) => q[2], (q) => q[0]);
  }
  if (R.ekrany) { d(''); d('=== ROZDZIELCZOŚĆ (zmierzone przestawieniem okna): suma żywych tekstur i te, które się zmieniły'); for (const e of R.ekrany) { d(`${e.ekran}: tekstury ${e.T} MB, bufory ${e.B} MB, zależne od ekranu ${e.zalezne} MB, procesy ${JSON.stringify(e.proces?.MB)}`); for (const x of e.lista.slice(0, 50)) d(wiersz(...x)); } }
  if (R.migawki) for (const m of R.migawki) { d(''); d(`=== KTO TRZYMA TABLICE — ${m.watek} (migawka sterty, ${m.tabliceMB} MB w buforach ≥ 64 KB, ${m.maleTabliceMB} MB w mniejszych; typy sterty MB ${JSON.stringify(m.typyMB)})`); for (const [b, n, s] of m.grupy.slice(0, 80)) d(wiersz(b, n, s)); }
  if (R.mapy) { d(''); d('=== MAPA PAMIĘCI PROCESÓW (VirtualQueryEx, zmierzone)'); for (const [k, m] of Object.entries(R.mapy)) d(`${k}: prywatne ${m.prywatneMB} MB, mapowane ${m.mapowaneMB} MB, pliki ${m.plikiMB} MB\n   ${JSON.stringify(m.kubelki)}\n   duże bloki [rodzaj MB, sztuk]: ${JSON.stringify(m.duzeBloki.slice(0, 60))}`); }
  if (R.przegladarka) for (const pr of R.przegladarka.procesy) { d(''); d(`=== PRZEGLĄDARKA O SOBIE (memory-infra): ${pr.nazwa} ${JSON.stringify(pr.sumy)}`); for (const [k, v] of Object.entries(pr.poz).filter(([k]) => k.split('/').length <= 4).sort((a, b) => b[1].MB - a[1].MB).slice(0, 80)) d(`${String(v.MB).padStart(8)} MB  ${k}`); }
  if (R.etapy) { d(''); d('=== PRZEBIEG (co sekundę: s, karta prywatna, strona prywatna, karta zadeklarowana wg Windows, wolny RAM MB, etap)'); let e = 0; for (const x of R.przebieg || []) { while (e < R.etapy.length && R.etapy[e][0] <= x[0]) e++; d(`${String(((x[0] - sek) / 1000).toFixed(0)).padStart(5)} ${String(x[1]).padStart(8)} ${String(x[2]).padStart(8)} ${String(x[3]).padStart(8)} ${String(x[4]).padStart(8)}  ${R.etapy[e - 1]?.[1] || ''}`); } }
  if (R.uwagi.length) { d(''); d('UWAGI: ' + R.uwagi.join(' | ')); }
  writeFileSync(join(out, nazwa + '.txt'), t.join('\n') + '\n');
}

/** Przebieg w czasie, szczyt i stan ustalony z liczników systemu. */
function podsumuj() {
  R.przebieg = M.seria.map((x) => [x.t, mb(x.p['gpu-process']?.[0] || 0), mb(x.p.renderer?.[0] || 0), mb(x.karta[2] || 0), mb(x.ram), mb(x.karta[0] || 0), mb(x.karta[1] || 0), mb(x.p['gpu-process']?.[1] || 0), mb(x.p.renderer?.[1] || 0)]);
  R.workeryWszystkie = [...workery.values()];
  if (R.przebieg.length) {
    const naj = (l) => l.reduce((a, x) => x[1] + x[2] > a[1] + a[2] ? x : a, [0, 0, 0]), gotowa = R.os0 + (R.gotowaPo || 0) * 1000, lad = naj(R.przebieg.filter((x) => x[0] <= gotowa + 3000)), ust = R.przebieg.find((x) => x[0] >= gotowa + 30000), o = M.ost();
    R.szczyt = { wczytywanieKarta: lad[1], wczytywanieStrona: lad[2], wczytywanieSekunda: Math.round((lad[0] - R.os0) / 1000), po30sKarta: ust?.[1], po30sStrona: ust?.[2], szczytKartySystem: mb(o?.p['gpu-process']?.[2] || 0), szczytStronySystem: mb(o?.p.renderer?.[2] || 0), koniecKarta: R.przebieg[R.przebieg.length - 1][1], koniecStrona: R.przebieg[R.przebieg.length - 1][2] };
    console.log('szczyt', JSON.stringify(R.szczyt));
  }
}

// ---------------------------------------------------------------------------------------------- sceny
let kod = 0;
const klawisz = async (code, vk) => { for (const type of ['rawKeyDown', 'keyUp']) { await cdp.send('Input.dispatchKeyEvent', { type, code, key: code === 'Space' ? ' ' : code, windowsVirtualKeyCode: vk }); await js('await h.runFrames(3)'); } };
const etap = (n) => (R.etapy ??= []).push([Date.now(), n]);
try {
  await cdp.send('HeapProfiler.enable'); await sleep(2500);
  if (scena === 'pusta' || scena === 'potoki') {
    await cdp.send('Page.navigate', { url: `${base}/package.json` }); await sleep(4000); R.pusta = [];
    // wspólna = pamięć dzielona obu procesów (bufory przesyłowe): nie widać jej w pamięci prywatnej, a zajmuje RAM i limit
    const krok = async (n, kod2, s = 6) => { if (kod2) await evaluate(cdp, `(async()=>{${kod2}})()`); await sleep(s * 1000); const o = M.ost(), p = proces(); p.wspolnaMB = [mapaPamieci(o.pid['gpu-process']).mapowaneMB, mapaPamieci(o.pid.renderer).mapowaneMB]; R.pusta.push({ n, p }); console.log(n, JSON.stringify(p)); };
    const czekaj = 'await window.D.queue.onSubmittedWorkDone();';
    if (scena === 'potoki') {
      // te same shadery i potoki, które gra buduje przy starcie (plik z `--scena start --shadery 1`), bez tekstur, sceny i reszty gry
      await krok('urządzenie WebGPU', "const a=await navigator.gpu.requestAdapter({powerPreference:'high-performance'}), requiredLimits={}; for(const k in Object.getPrototypeOf(a.limits)) if(typeof a.limits[k]==='number') requiredLimits[k]=a.limits[k]; window.D=await a.requestDevice({requiredFeatures:[...a.features],requiredLimits}); window.E=[]; D.addEventListener('uncapturederror',e=>E.push(e.error.message.slice(0,300)));");
      await krok('wczytany opis', `window.O=await (await fetch('/${out.replaceAll('\\', '/')}/shadery.json')).json();`);
      await evaluate(cdp, 'window.S=[]; 0');
      // trzy grupy wielkości: czy pamięć rośnie z długością kodu, czy z liczbą modułów
      for (const [n, od, do_] of [['≥ 100 kB', 1e5, 1e9], ['20–100 kB', 2e4, 1e5], ['< 20 kB', 0, 2e4]]) {
        const ile = await evaluate(cdp, `(()=>{const l=O.wgsl.filter(([,c])=>c.length>=${od}&&c.length<${do_}); return l.length+' szt., '+(l.reduce((a,x)=>a+x[1].length,0)/1e6).toFixed(1)+' mln znaków'})()`);
        await krok(`moduły shaderów ${n}: ${ile}`, `let o; O.wgsl.forEach(([label,code],i)=>{ if(code.length>=${od}&&code.length<${do_}) o=S[i]=D.createShaderModule({label,code}); }); await o.getCompilationInfo(); ${czekaj}`, 15);
      }
      const budowa = (co) => `const cz=e=>e&&{module:S[e.m],entryPoint:e.e??undefined,...(e.buffers&&{buffers:e.buffers}),...(e.targets&&{targets:e.targets}),...(e.constants&&{constants:e.constants})}; const l=O.potoki.filter(p=>${co}); window.${co.includes('!') ? 'PC' : 'PR'}=await Promise.all(l.map(p=>(p.r?D.createRenderPipelineAsync({layout:'auto',vertex:cz(p.v),...(p.f&&{fragment:cz(p.f)}),primitive:p.primitive,...(p.depthStencil&&{depthStencil:p.depthStencil}),multisample:p.multisample}):D.createComputePipelineAsync({layout:'auto',compute:cz(p.c)})).catch(e=>{E.push(String(e).slice(0,300)); return null})));`;
      await krok('potoki obliczeniowe', budowa('!p.r'), 10); await krok('potoki rysunku', budowa('p.r'), 15);
      console.log('zbudowane', await evaluate(cdp, 'JSON.stringify({obliczeniowe:[PC.filter(Boolean).length,PC.length],rysunku:[PR.filter(Boolean).length,PR.length],bledy:E.slice(0,4)})'));
      R.przegladarka = await zrzutPrzegladarki().catch((e) => { R.uwagi.push('memory-infra: ' + e.message); return null; });
      await evaluate(cdp, 'S=null; O=null; 0'); await smieci(); await krok('moduły oddane, potoki zostają', '', 15);
      await krok('  minutę później', '', 60);
      await evaluate(cdp, 'PC=PR=null; 0'); await smieci(); await krok('potoki oddane', 'D.queue.submit([]);', 15);
      await krok('urządzenie zniszczone', 'D.destroy(); D=null;', 10);
    } else {
    await krok('strona bez urządzenia');
    await krok('urządzenie WebGPU', "const a=await navigator.gpu.requestAdapter({powerPreference:'high-performance'}); window.D=await a.requestDevice({requiredLimits:{maxTextureDimension2D:a.limits.maxTextureDimension2D,maxBufferSize:a.limits.maxBufferSize}}); D.addEventListener('uncapturederror',e=>console.error(e.error.message));");
    await krok('+ 8 tekstur 8192 × 4096 rgba8 bez mipmap (1024 MB)', `window.T=Array.from({length:8},()=>D.createTexture({size:[8192,4096],format:'rgba8unorm',usage:23})); ${czekaj}`);
    await krok('zwolnione', `T.forEach(t=>t.destroy()); T=null; D.queue.submit([]); ${czekaj}`);
    await krok('+ 64 bufory 16 MB, mapowane przy tworzeniu (1024 MB)', `window.B=Array.from({length:64},()=>{const b=D.createBuffer({size:16777216,usage:44,mappedAtCreation:true}); new Uint32Array(b.getMappedRange()).fill(7); b.unmap(); return b}); ${czekaj}`);
    await krok('  po sprzątaniu śmieci strony (bufory żyją)'); await smieci();
    await krok('zwolnione', `B.forEach(b=>b.destroy()); B=null; D.queue.submit([]); ${czekaj}`); await smieci();
    await krok('jedna tekstura 128 MB, 8 × writeTexture po 128 MB', `window.T=D.createTexture({size:[8192,4096],format:'rgba8unorm',usage:23}); const d=new Uint8Array(134217728).fill(9); for(let i=0;i<8;i++) D.queue.writeTexture({texture:T},d,{bytesPerRow:32768},[8192,4096]); ${czekaj}`);
    await krok('  10 s później, po sprzątaniu śmieci', '{const e=D.createCommandEncoder(); D.queue.submit([e.finish()])}'); await smieci();
    await krok('ta sama tekstura, 8 × copyExternalImageToTexture z obrazu 8192 × 4096', `const c=new OffscreenCanvas(8192,4096); const g=c.getContext('2d'); g.fillStyle='#456'; g.fillRect(0,0,8192,4096); window.O=await createImageBitmap(c); for(let i=0;i<8;i++) D.queue.copyExternalImageToTexture({source:O},{texture:T},[8192,4096]); ${czekaj}`);
    await krok('obraz zamknięty, tekstura zwolniona', `O.close(); T.destroy(); D.queue.submit([]); ${czekaj}`); await smieci();
    await krok('  po sprzątaniu śmieci');
    await krok('  minutę później', '', 60);
    await krok('urządzenie zniszczone', 'D.destroy(); window.D=null;'); await smieci();
    await krok('  po sprzątaniu śmieci');
    const nowe = "const a=await navigator.gpu.requestAdapter({powerPreference:'high-performance'}); window.D=await a.requestDevice({requiredLimits:{maxTextureDimension2D:a.limits.maxTextureDimension2D,maxBufferSize:a.limits.maxBufferSize}}); window.T=D.createTexture({size:[8192,4096],format:'rgba8unorm',usage:23});";
    await krok('nowe urządzenie, 64 × writeTexture po 16 MB z czekaniem na kartę po każdym', nowe + "const d=new Uint8Array(16777216).fill(9); for(let i=0;i<64;i++){ D.queue.writeTexture({texture:T,origin:[0,(i%8)*512]},d,{bytesPerRow:32768},[8192,512]); D.queue.submit([]); await D.queue.onSubmittedWorkDone(); }");
    await krok('64 × writeTexture po 16 MB bez czekania', "const d=new Uint8Array(16777216).fill(9); for(let i=0;i<64;i++) D.queue.writeTexture({texture:T,origin:[0,(i%8)*512]},d,{bytesPerRow:32768},[8192,512]); D.queue.submit([]); await D.queue.onSubmittedWorkDone();");
    }
  } else {
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `(${ETAPY})()` });
    if (haki !== 'nie') await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: ZRODLO });
    await cdp.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: haki !== 'nie', flatten: true });
    const mk = args.slad === '1' ? monitorKarty() : null;
    R.os0 = Date.now();
    await cdp.send('Page.navigate', { url: `${base}/gra.html${args.query ? '?' + args.query : ''}` });
    if (!await waitFor(cdp, 'window.__gra?.ready || window.__gra?.error', 420000)) throw new Error('Gra nie wystartowała');
    const blad = await js('return h.error'); if (blad) throw new Error('Gra: ' + blad);
    R.gotowaPo = (Date.now() - R.os0) / 1000; R.czasy = await js('return h.stats().czasy'); R.etapy = await js('return window.__etapy');
    console.log('gotowa po', R.gotowaPo, 's', JSON.stringify(proces()));
    if (mk) {
      await sleep(3000); mk.stop(); const zg = await js('return window.__pam.zgloszenia'); writeFileSync(join(out, 'slad-karty.json'), JSON.stringify({ os0: R.os0, etapy: R.etapy, karta: mk.w, zgloszenia: zg }));
      R.skoki = []; for (let i = 1; i < mk.w.length; i++) { const [t0, a] = mk.w[i - 1], [t1, b] = mk.w[i]; if (Math.abs(b - a) >= 60) R.skoki.push({ s: +((t1 - R.os0) / 1000).toFixed(2), MB: +(b - a).toFixed(0), razem: b, wToku: grupuj(zg.filter((z) => z[0] <= t1 && (!z[1] || z[1] >= t0 - 30)), (z) => z[2], () => 1).slice(0, 12).map((x) => x[1] + ' × ' + x[2]) }); }
      for (const x of R.skoki) console.log('skok', JSON.stringify(x).slice(0, 900));
    }
    etap('postój'); await sleep(Number(args.postoj ?? 45) * 1000);
    await punkt('po starcie');

    if (scena === 'bitwa') {
      const n = Number(args.naStrone || 10), czas = Number(args.czas || 90);
      for (let i = 1; i <= Number(args.bitwy || 3); i++) {
        etap(`bitwa ${i} (${n} na ${n})`);
        await js(`h.ai.panel(true); await h.runFrames(3); document.querySelector('#floty-panel [data-ile="${n}"]').click(); await h.runFrames(2); document.querySelector('#floty-panel [data-bitwa]').click(); await h.runFrames(10); h.ai.panel(false); h.kamera({zoom:0.12}); h.ustaw({pauza:false}); h.ai.ogienGracza([1,2,3],true)`);
        const t = Date.now(); while (Date.now() - t < czas * 1000) { await sleep(5000); if (haki !== 'nie') (R.wBitwie ??= []).push(await js('const P=window.__pam; return [Date.now(), Math.round(P.T/1048576), Math.round(P.B/1048576), P.gpu.size, Math.round(performance.memory.usedJSHeapSize/1048576), h.stats().fizyka.czas]')); }
        const a = await js('const s=h.ai.strzaly(); return {okrety:h.ai.stan().length, strzaly:Object.values(s).reduce((q,x)=>q+x,0), kl:h.stats().klatka, sync:h.stats().pipelineSync}'); console.log('bitwa', i, JSON.stringify(a)); (R.bitwy ??= []).push(a);
        await punkt(`po bitwie ${i}`);
      }
      etap('F9 — kukły od nowa'); await js('await h.reset(); await h.runFrames(60)'); await sleep(20000); await punkt('po F9');
    }
    if (scena === 'ziemia') {
      const lot = async (id) => { etap(`TRAVEL TO ${id}`); await js(`h.ustaw({pauza:false,klawisze:[]}); h.kamera({tryb:'gra',zoom:0.19}); await h.runFrames(10); await h.naped.lec('${id}')`);
        const t = Date.now(); for (;;) { const s = await js('await h.runFrames(3); return {w:h.planeta21.wymiana(),p:!!h.naped.stan()?.podroz}'); if ((!s.p && (!s.w || s.w.aktywna === id || Date.now() - t > 150000) && Date.now() - t > 1500) || Date.now() - t > 200000) { console.log('lot', id, JSON.stringify(s), (Date.now() - t) / 1000); break; } } };
      const grunt = async (id) => {
        etap(`zejście na ${id}`); await klawisz('Space', 32); await js('const t=performance.now(); while(performance.now()-t<12000 && Math.abs(h.planeta21.stan()?.kat ?? 0)>0.02) await h.runFrames(3)');
        await js("h.ustaw({klawisze:['KeyF','ShiftLeft']})"); let s = null, nisko = false; const t = Date.now();
        while (Date.now() - t < 280000) { s = await js('await h.runFrames(3); return h.planeta21.stan()'); if (s && !nisko && s.nad < 9000) { nisko = true; await js("h.kamera({tryb:'wolna',az:20,kat:68,przes:[0,0,0],zoom:innerHeight/5200})"); } if (s?.naGruncie || s?.rozbity) break; }
        await js("h.ustaw({klawisze:[]}); await h.runFrames(200)"); console.log('grunt', id, JSON.stringify({ naGruncie: s?.naGruncie, rozbity: s?.rozbity, nad: s?.nad })); (R.loty ??= []).push({ id, naGruncie: s?.naGruncie, rozbity: s?.rozbity, nad: s?.nad });
      };
      for (const id of String(args.cele || 'earth').split(',')) {
        await lot(id); await sleep(8000); await punkt(`na orbicie ${id}`);
        await grunt(id); await sleep(15000); await punkt(`na gruncie ${id}`);
        etap('postój na gruncie'); await sleep(Number(args.naGruncie ?? 60) * 1000); await punkt(`minutę później ${id}`);
        await js(`const k=h.kule().find(c=>c.id==='${id}'); await h.ustawGracza('${id}',-k.R-400000,0,0,0); h.kamera({tryb:'gra',zoom:0.19}); await h.runFrames(60)`);
      }
      etap('nad planetą po odlocie'); await sleep(15000); await punkt('po odlocie');
    }
    // koniec sceny: mapa procesów, okno w innych rozmiarach, zrzut przeglądarki, na końcu migawka (sama bierze pamięć)
    etap('spisy'); const o = M.ost(); R.mapy = {}; for (const k of ['gpu-process', 'renderer']) R.mapy[k] = mapaPamieci(o.pid[k]);
    if (args.ekrany && haki !== 'nie') {
      R.ekrany = [];
      const [W0, H0] = [Number(args.width || 1920), Number(args.height || 1080)];
      const stan = async (e) => { const k = JSON.parse(await wartosc(null, `(${SPIS_KARTY})()`)); return { ekran: e, T: mb(k.T), B: mb(k.B), T2: k.wyn, proces: proces() }; };
      const rozmiar = async (W, H) => { await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false }); await js('await h.runFrames(40)'); await sleep(6000); await smieci(); await sleep(2500); };
      const lista = [`${W0}x${H0}`, ...String(args.ekrany).split(',')], stany = [];
      // pierwszy przebieg to powrót do okna startu po zmianie: wtedy cele zależne od ekranu mają nowsze numery
      await rozmiar(W0 - 16, H0 - 16); const t0 = await js('return performance.now()');
      for (const e of lista) { await rozmiar(...e.split('x').map(Number)); stany.push(await stan(e)); }
      for (const s of stany) { const z = s.T2.filter((x) => x.t > t0); R.ekrany.push({ ekran: s.ekran, T: s.T, B: s.B, zalezne: mb(z.reduce((q, x) => q + x.n, 0)), proces: s.proces, lista: grupuj(z, (x) => x.typ === 'T' ? opisT(x) : opisB(x), (x) => x.n) }); console.log('ekran', s.ekran, 'tekstury', s.T, 'zależne', R.ekrany[R.ekrany.length - 1].zalezne, JSON.stringify(s.proces?.MB)); }
      await rozmiar(W0, H0); zapisz();
    }
    R.przegladarka = await zrzutPrzegladarki().catch((e) => { R.uwagi.push('memory-infra: ' + e.message); return null; }); zapisz();
    R.wUzyciu = await evaluate(cdp, "(async()=>{try{return await Promise.race([performance.measureUserAgentSpecificMemory(),new Promise(r=>setTimeout(()=>r('limit czasu'),45000))])}catch(e){return String(e)}})()").catch((e) => String(e));
    if (args.shadery === '1' && haki !== 'nie') { const w = await wartosc(null, 'JSON.stringify({ wgsl: __pam.wgsl, potoki: __pam.potoki })'); writeFileSync(join(out, 'shadery.json'), w); }
    if (args.migawka === '1' && haki !== 'nie') {
      R.migawki = []; const p = R.punkty[0];
      const m = await migawka(null, (await obiekty(null, 'ArrayBuffer', SPIS_AB, PROG))).catch((e) => { R.uwagi.push('migawka: ' + e.message); return null; }); if (m) R.migawki.push({ watek: 'strona', ...m }); zapisz();
      for (const w of p.workery) if (!workery.get(w.s)?.koniec && (w.ab?.suma > 20 * MB || w.poSprzataniu?.stertaMB > 25)) { const q = await migawka(w.s, await obiekty(w.s, 'ArrayBuffer', SPIS_AB, PROG)).catch((e) => { R.uwagi.push('migawka ' + w.url + ': ' + e.message); return null; }); if (q) R.migawki.push({ watek: w.url, ...q }); zapisz(); }
    }
    R.statystyki = await js('const s=h.stats(); return {sync:s.pipelineSync,nazwy:s.pipelineSyncNazwy,bledy:s.bledy.slice(0,12),klatka:s.klatka}');
    R.bledy = [...new Set(logi.errors())].slice(0, 20); if (R.bledy.length) console.log('błędy konsoli:', R.bledy.slice(0, 5).join('\n'));
  }
} catch (e) { kod = 1; R.uwagi.push(String(e?.stack || e)); R.bledy = [...new Set(logi.errors())].slice(0, 20); console.error(e, R.bledy.slice(0, 6).join('\n')); } finally {
  podsumuj();
  M.stop(); try { raport(); } catch (e) { console.error('raport', e); R.uwagi.push('raport: ' + e.stack); } zapisz();
  await chrome.close(); await server.close();
}
console.log(kod ? 'BŁĄD' : 'OK', join(out, nazwa + '.txt'));
process.exit(kod);
