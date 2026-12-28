// RYSOWNIK BEZ KARTY: prawdziwe siatki i prawdziwy WGSL three rysowane na procesorze, w kilku wątkach. Do oglądania materiałów miasta B
// (morze, wodospady, podłogi) kamerą gry, gdy karta i Chrome są zajęte.
//   const R = await utworzRysownik();  const obraz = await R.rysuj({ siatki, kamera, szer, wys, tlo })   → { rgb: Float32Array (liniowo, HDR), stat }
//   zapiszPng(plik, obraz, { poswiata })                                                               ton gry (ACES), sRGB i skromna poświata
// Wierzchołki i piksele liczy `tests/helpers/wgslPiksel.mjs`; piksel ma jedną próbkę (bez MSAA), pochodne liczą się z sąsiednich pikseli trójkąta.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import v8 from 'node:v8';
import { opisTekstury, probnikTekstury, tlumaczRysunek } from '../../tests/helpers/wgslPiksel.mjs';

v8.setFlagsFromString('--max-optimized-bytecode-size=8000000');
const naSab = (a) => { if (a.buffer instanceof SharedArrayBuffer) return a; const b = new a.constructor(new SharedArrayBuffer(a.byteLength)); b.set(a); return b; };
// Własne funkcje WGSL gry spoza `main` (zwój warpa w polu pasa) dają zero: w podglądzie nie ma skoku.
const zerowe = (kod) => Object.fromEntries([...kod.matchAll(/^fn (?!main|tsl_)(\w+)/gm)].map((m) => [m[1], WLASNE[m[1]] ?? (() => 0)]));
const hasz = (x, y) => { const f = (v) => v - Math.floor(v); let a = f(x * .1031), b = f(y * .1031), c = a; const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return f((a + b) * c); };
hasz.skalar = true;
const WLASNE = { haloHash12: hasz };
const sr = (O) => { const G = O.g = new Float64Array(4); return { ...O, g: G, tekstury: Object.fromEntries(Object.entries(O.tekstury).map(([n, t]) => [n, probnikTekstury(t, G)])) }; };

// ── Trójkąt w rzucie jednorodnym: działa też, gdy wierzchołek jest za okiem ──
/** `C` — współrzędne obcinania po 4, → współczynniki E (3 × 3) takie, że λi/w = Ei · (x, y, 1); null, gdy trójkąt jest odwrócony tyłem albo zdegenerowany. */
function krawedzie(C, a, b, c, W, H, obie, w) {
  const v = (i) => { const x = C[i * 4], y = C[i * 4 + 1], q = C[i * 4 + 3]; return [(x + q) * W / 2, (q - y) * H / 2, q]; }, [x0, y0, w0] = v(a), [x1, y1, w1] = v(b), [x2, y2, w2] = v(c);
  const d = x0 * (y1 * w2 - y2 * w1) - x1 * (y0 * w2 - y2 * w0) + x2 * (y0 * w1 - y1 * w0); if (!Number.isFinite(d) || Math.abs(d) < 1e-9 || (!obie && d > 0)) return false;      // lico przeciw zegarowi, a oś y ekranu idzie w dół
  const q = 1 / d; w[0] = (y1 * w2 - y2 * w1) * q; w[1] = (x2 * w1 - x1 * w2) * q; w[2] = (x1 * y2 - x2 * y1) * q; w[3] = (y2 * w0 - y0 * w2) * q; w[4] = (x0 * w2 - x2 * w0) * q; w[5] = (x2 * y0 - x0 * y2) * q; w[6] = (y0 * w1 - y1 * w0) * q; w[7] = (x1 * w0 - x0 * w1) * q; w[8] = (x0 * y1 - x1 * y0) * q;
  return true;
}

if (!isMainThread && workerData?.rysownik) {
  const { siatki, W, H, G, frag, tlo } = workerData, wyn = workerData.rgb;
  const S = siatki.map((s) => { const P = tlumaczRysunek(s.fragment, { galezie: true, funkcje: zerowe(s.fragment) }); return { ...s, P, O: sr(s.O), wej: P.wejscia.map((q) => (q.wbudowane ? { ...q, z: -1 } : { ...q, z: s.wyjscia[q.nazwa] })), I: [0, 1, 2].map(() => new Float32Array(P.rozmiarWe)), wy: new Float64Array(P.rozmiarWy + 4), R: { v: new Float64Array(P.pochodne), dx: new Float64Array(P.pochodne), dy: new Float64Array(P.pochodne) }, V: [0, 1, 2].map(() => new Float64Array(P.pochodne)) }; });
  const E = new Float64Array(9), kol = new Float64Array(4);
  /** Wejścia piksela przesuniętego o (0, 0), (1, 0) i (0, 1) na płaszczyźnie trójkąta. */
  function wejscia(s, t, x, y) {
    const a = s.idx ? s.idx[t * 3] : t * 3, b = s.idx ? s.idx[t * 3 + 1] : t * 3 + 1, c = s.idx ? s.idx[t * 3 + 2] : t * 3 + 2, n = s.krok; krawedzie(s.C, a, b, c, W, H, true, E);
    for (let k = 0; k < 3; k++) {
      const px = x + .5 + (k === 1), py = y + .5 + (k === 2), l0 = E[0] * px + E[1] * py + E[2], l1 = E[3] * px + E[4] * py + E[5], l2 = E[6] * px + E[7] * py + E[8], q = 1 / (l0 + l1 + l2), I = s.I[k]; if (k && !(l0 + l1 + l2 > 1e-9)) { I.set(s.I[0]); continue; }      // sąsiad za horyzontem trójkąta
      for (const w of s.wej) { if (w.wbudowane === 'position') { I[w.od] = px; I[w.od + 1] = py; I[w.od + 2] = .5; I[w.od + 3] = l0 + l1 + l2; continue; } if (w.wbudowane === 'front_facing') { I[w.od] = 1; continue; } for (let i = 0; i < w.n; i++) { const o = w.z + i; I[w.od + i] = (s.wy_[a * n + o] * l0 + s.wy_[b * n + o] * l1 + s.wy_[c * n + o] * l2) * q; } }
      if (!k) kol[3] = q;
    }
    return kol[3];
  }
  function cieniuj(s, t, x, y) {
    wejscia(s, t, x, y); const { P, O, I, wy, R, V } = s;
    if (P.pochodne) for (let przebieg = 0; przebieg < 2; przebieg++) {      // drugi przebieg: pochodne tego, co samo zależy od pochodnych (próbka mapy)
      if (!przebieg) { R.dx.fill(0); R.dy.fill(0); }
      const v = R.v; for (let k = 0; k < 3; k++) { R.v = V[k]; P.poczatek(I[k], O, wy, R); } R.v = v; for (let i = 0; i < P.pochodne; i++) { R.dx[i] = V[1][i] - V[0][i]; R.dy[i] = V[2][i] - V[0][i]; }
    }
    return P.f(I[0], O, wy, R);
  }
  parentPort.on('message', (zad) => {
    if (zad === null) return parentPort.close();
    for (let y = zad[0]; y < zad[1]; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; let r = tlo[i * 3], g = tlo[i * 3 + 1], b = tlo[i * 3 + 2], gl = 1e30; const m = G.siatka[i];
      const od = frag.start[i], po = frag.start[i + 1];
      if (m) { gl = G.glebia[i]; const s = S[m - 1]; if (cieniuj(s, G.trojkat[i], x, y)) { r = s.wy[0]; g = s.wy[1]; b = s.wy[2]; } }
      for (let k = od; k < po; k++) {
        const s = S[frag.siatka[k]], z = frag.glebia[k]; if (z > gl * 1.0000001) continue; if (!cieniuj(s, frag.trojkat[k], x, y)) continue; const w = s.wy, a = w[3];
        if (s.krycie) { r += (w[0] - r) * a; g += (w[1] - g) * a; b += (w[2] - b) * a; if (a > .5) gl = z; } else if (s.pelna) { r = w[0]; g = w[1]; b = w[2]; gl = z; } else if (s.premul) { r = w[0] + r * (1 - a); g = w[1] + g * (1 - a); b = w[2] + b * (1 - a); } else { r = w[0] * a + r * (1 - a); g = w[1] * a + g * (1 - a); b = w[2] * a + b * (1 - a); }
      }
      if (!(Number.isFinite(r + g + b))) { if (workerData.nieliczby[0]++ < 3) console.log('nieliczba', m && cieniuj(S[m - 1], G.trojkat[i], x, y) ? [...S[m - 1].wy.slice(0, 4), ...S[m - 1].I[0]].map((v) => +v.toFixed(3)).join(' ') : '', [...frag.siatka.slice(od, po)].map((q, k) => { const s = S[q]; cieniuj(s, frag.trojkat[od + k], x, y); return [...s.wy.slice(0, 4), '|', ...s.I[0]].map((v) => (typeof v === 'number' ? +v.toFixed(3) : v)).join(' '); }), x, y, m ? S[m - 1].nazwa + ' tr. ' + G.trojkat[i] : 'tło', [...S.entries()].filter(([q]) => { for (let k = od; k < po; k++) if (frag.siatka[k] === q) return true; return false; }).map(([, q]) => q.nazwa), r, g, b); r = 5; g = 0; b = 5; }
      wyn[i * 3] = r; wyn[i * 3 + 1] = g; wyn[i * 3 + 2] = b;
    }
    parentPort.postMessage(zad[1] - zad[0]);
  });
}

/** Zakresy do policzenia: { n — indeksów, od — pierwszy indeks, baza — dodawana do indeksu, v0, nv — zakres wierzchołków, ile, e0 — egzemplarze }. */
function kawalki(geo, ix, zakres, nv, ile) {
  if (!geo.indirect) return [{ n: zakres, od: 0, baza: 0, v0: 0, nv, ile, e0: 0 }];
  const R = geo.indirect.array, l = Array.isArray(geo.indirectOffset) ? geo.indirectOffset : [geo.indirectOffset ?? 0];
  return l.map((b) => { const r = b / 4, n = R[r], od = R[r + 2], baza = R[r + 3] | 0; let a = 1e9, z = -1; for (let i = od; i < od + n; i++) { const v = ix[i] + baza; if (v < a) a = v; if (v > z) z = v; } return { n, od, baza, v0: n ? a : 0, nv: n ? z - a + 1 : 0, ile: R[r + 1], e0: R[r + 4] }; }).filter((k) => k.n && k.ile);
}

export async function utworzRysownik() {
  const [THREE, { atrapaGpu }] = await Promise.all([import('three/webgpu'), import('../../tests/helpers/atrapaGpu.mjs')]), K = atrapaGpu(), renderer = new THREE.WebGPURenderer({ canvas: K.kanwa, device: K.device, context: K.kontekst }); await renderer.init(); renderer.highPrecision = true;
  // tekstury, które po wysłaniu oddają kopię (`kopiaCpu.js: oddajDanePoWyslaniu`), tutaj ją zachowują: rysownik próbkuje je na procesorze
  { const Te = renderer._textures, f = Te.updateTexture; Te.updateTexture = function (t, ...r) { const po = t.onUpdate; t.onUpdate = null; try { return f.call(this, t, ...r); } finally { t.onUpdate = po; } }; }
  const pamiecTekstur = new Map(), programy = new Map(), rysunki = []; 
  // wartości czyta się w chwili rysowania: grupa „render” jest wspólna i następny rysunek (przejście na ekran) ma już inną kamerę
  renderer.backend.draw = (ro) => { if (ro.object.isQuadMesh || !ro.camera.isPerspectiveCamera) return; const v = ro.getNodeBuilderState().vertexShader; let P = programy.get(v); if (!P) programy.set(v, P = tlumaczRysunek(v, { galezie: true, funkcje: zerowe(v) })); rysunki.push({ ro, P, O0: srodowisko(ro, P.struktury) }); };
  const teks = (t) => { let o = pamiecTekstur.get(t); if (!o || o.zrodlo !== t.mipmaps?.[0]?.data) { o = t.isDepthTexture ? { poziomy: [{ data: Float32Array.of(1), width: 1, height: 1 }], kan: 1 } : opisTekstury(t); if (!o.poziomy[0].data) throw new Error('rysownik: tekstura bez danych na procesorze: ' + t.name + ' ' + t.constructor.name); o.poziomy = o.poziomy.map((q) => ({ ...q, data: naSab(q.data) })); o.zrodlo = t.mipmaps?.[0]?.data; pamiecTekstur.set(t, o); } return o; };
  const wartosc = (v) => (typeof v === 'number' || typeof v === 'boolean' ? +v : v.elements ? { elements: Array.from(v.elements) } : v.isColor ? { x: v.r, y: v.g, z: v.b } : { x: v.x, y: v.y, z: v.z, w: v.w });
  /** Uniformy, bufory i tekstury rysunku, odczytane w chwili rysowania. */
  function srodowisko(ro, struktury) {
    const O = { uniformy: {}, bufory: {}, tekstury: {} };
    for (const g of ro.getBindings()) for (const b of g.bindings) {
      if (b.uniforms) b.uniforms.forEach((u, i) => { O.uniformy[struktury[b.name]?.[i] ?? u.name] = wartosc(u.getValue()); });
      else if (b.isSampledTexture) O.tekstury[b.name] = teks(b.textureNode?.value ?? b.texture);
      else if (b.isStorageBuffer || b.isUniformBuffer) { const n = b.nodeUniform?.name ?? b.name, v = b.nodeUniform?.value ?? b.buffer; let a = v?.array ?? v; if (Array.isArray(a)) a = Float32Array.from(a.flatMap((q) => (typeof q === 'number' ? [q, 0, 0, 0] : [q.x ?? 0, q.y ?? 0, q.z ?? 0, q.w ?? 0]))); O.bufory[n] = naSab(a); }
    }
    return O;
  }
  async function rysuj({ siatki, kamera, szer = 960, wys = 540, tlo = null, grupa = null, watki = +(process.env.RYSOWNIK_WATKI ?? 8) }) {
    const scena = new THREE.Scene(), g = grupa ?? new THREE.Group(); if (!grupa) g.add(...siatki); scena.add(g); scena.updateMatrixWorld(true); rysunki.length = 0; renderer.setSize(szer, wys, false); renderer.render(scena, kamera);
    const W = szer, H = wys, n = W * H, glebia = new Float64Array(new SharedArrayBuffer(n * 8)).fill(1e30), siatka = new Uint8Array(new SharedArrayBuffer(n)), trojkat = new Int32Array(new SharedArrayBuffer(n * 4)), dane = [], F = { p: [], m: [], t: [], z: [] }, stat = { siatki: [], trojkaty: 0 }, E = new Float64Array(9);
    for (const { ro, P, O0 } of rysunki) {
      const mesh = ro.object, geo = mesh.geometry, mat = ro.material, st = ro.getNodeBuilderState(), t0 = performance.now();
      const O = sr(O0), ile = geo.isInstancedBufferGeometry ? Math.min(geo.instanceCount, 1e6) : mesh.count ?? 1, ix = geo.index?.array, zakres = geo.drawRange.count === Infinity ? (ix ? ix.length : geo.attributes.position.count) : geo.drawRange.count, nv = ix ? geo.attributes.position.count : zakres, krok = P.rozmiarWy, KAW = kawalki(geo, ix, zakres, nv, ile), WS = KAW.reduce((q, k) => q + k.nv * k.ile, 0), wy = new Float32Array(new SharedArrayBuffer(WS * krok * 4)), C = new Float64Array(new SharedArrayBuffer(WS * 32)), pusty = { v: new Float64Array(8), dx: new Float64Array(8), dy: new Float64Array(8) }, I = new Float64Array(P.rozmiarWe), w = new Float64Array(krok), poz = P.wyjscia.find((q) => q.wbudowane === 'position').od;
      const wej = P.wejscia.map((q) => ({ ...q, a: q.wbudowane ? null : geo.getAttribute(q.nazwa) }));
      const czytaj = (a, i, k) => { const d = a.isInterleavedBufferAttribute ? a.data.array : a.array, s = a.isInterleavedBufferAttribute ? a.data.stride : a.itemSize, o = a.isInterleavedBufferAttribute ? a.offset : 0, v = k < a.itemSize ? d[i * s + o + k] : k === 3 ? 1 : 0; return a.normalized && k < a.itemSize ? (d instanceof Uint8Array ? v / 255 : d instanceof Uint16Array ? v / 65535 : d instanceof Int16Array ? Math.max(-1, v / 32767) : d instanceof Int8Array ? Math.max(-1, v / 127) : v) : v; };
      let o = 0; for (const K_ of KAW) for (let e0 = 0; e0 < K_.ile; e0++) for (let v0 = 0; v0 < K_.nv; v0++, o++) {
        const v = K_.v0 + v0, e = K_.e0 + e0; for (const q of wej) { if (q.wbudowane) { I[q.od] = q.wbudowane === 'vertex_index' ? v : e; continue; } const b = q.a.isInstancedBufferAttribute || q.a.data?.isInstancedInterleavedBuffer; for (let k = 0; k < q.n; k++) I[q.od + k] = czytaj(q.a, b ? Math.floor(e / (q.a.meshPerAttribute || q.a.data?.meshPerAttribute || 1)) : v, k); }
        P.f(I, O, w, pusty); for (let k = 0; k < krok; k++) wy[o * krok + k] = w[k]; for (let k = 0; k < 4; k++) C[o * 4 + k] = w[poz + k];
      }
      const razem = KAW.reduce((q, k) => q + k.n / 3 * k.ile, 0), idx = ix || ile > 1 ? new Int32Array(new SharedArrayBuffer(razem * 12)) : null; if (idx) { let q = 0, baza = 0; for (const K_ of KAW) for (let e = 0; e < K_.ile; e++, baza += K_.nv) for (let k = 0; k < K_.n; k++) idx[q++] = baza + (ix ? ix[K_.od + k] + K_.baza - K_.v0 : k); }
      const obie = mat.side === THREE.DoubleSide, pelna = !mat.transparent, lista = !pelna || /\bdiscard\b/.test(st.fragmentShader), nr = dane.length; let narys = 0;
      dane.push({ nazwa: mesh.name, fragment: st.fragmentShader, O: O0, wyjscia: Object.fromEntries(P.wyjscia.map((q) => [q.nazwa, q.od])), krok, wy_: wy, C, idx, pelna, krycie: mat.alphaToCoverage, premul: mat.premultipliedAlpha || mat.blending === THREE.CustomBlending });
      for (let t = 0; t < razem; t++) {
        const a = idx ? idx[t * 3] : t * 3, b = idx ? idx[t * 3 + 1] : t * 3 + 1, c = idx ? idx[t * 3 + 2] : t * 3 + 2; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, za = 0;
        for (const q of [a, b, c]) { const u = C[q * 4 + 3]; if (u < 1e-3) { za++; continue; } const x = (C[q * 4] / u + 1) * W / 2, y = (1 - C[q * 4 + 1] / u) * H / 2; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        if (za === 3) continue; if (za) { x0 = y0 = 0; x1 = W; y1 = H; } if (x1 < 0 || y1 < 0 || x0 > W || y0 > H || !krawedzie(C, a, b, c, W, H, obie, E)) continue;
        const i0 = Math.max(0, Math.ceil(x0 - .5)), i1 = Math.min(W - 1, Math.floor(x1 - .5)), j0 = Math.max(0, Math.ceil(y0 - .5)), j1 = Math.min(H - 1, Math.floor(y1 - .5)); let byl = false;
        for (let y = j0; y <= j1; y++) for (let x = i0; x <= i1; x++) {
          const px = x + .5, py = y + .5, l0 = E[0] * px + E[1] * py + E[2], l1 = E[3] * px + E[4] * py + E[5], l2 = E[6] * px + E[7] * py + E[8]; if (l0 < 0 || l1 < 0 || l2 < 0) continue; const q = l0 + l1 + l2; if (!(q > 0) || 1 / q < kamera.near) continue; const z = 1 / q, i = y * W + x; byl = true;
          if (lista) { if (z < glebia[i]) { F.p.push(i); F.m.push(nr); F.t.push(t); F.z.push(z); } } else if (z < glebia[i]) { glebia[i] = z; siatka[i] = nr + 1; trojkat[i] = t; }
        }
        if (byl) narys++;
      }
      stat.siatki.push({ nazwa: mesh.name, trojkaty: razem, widoczne: narys, ms: Math.round(performance.now() - t0) }); stat.trojkaty += razem;
    }
    const start = new Int32Array(new SharedArrayBuffer((n + 1) * 4)), m = F.p.length; for (const i of F.p) start[i + 1]++; for (let i = 0; i < n; i++) start[i + 1] += start[i]; const gdzie = start.slice(), fs = new Uint8Array(new SharedArrayBuffer(Math.max(1, m))), ft = new Int32Array(new SharedArrayBuffer(Math.max(4, m * 4))), fz = new Float64Array(new SharedArrayBuffer(Math.max(8, m * 8))); for (let k = 0; k < m; k++) { const o = gdzie[F.p[k]]++; fs[o] = F.m[k]; ft[o] = F.t[k]; fz[o] = F.z[k]; }
    const rgb = new Float32Array(new SharedArrayBuffer(n * 12)), T = new Float32Array(new SharedArrayBuffer(n * 12)); if (tlo) tlo(T, W, H);
    const nieliczby = new Int32Array(new SharedArrayBuffer(4)), t1 = performance.now(), prace = []; for (let y = 0; y < H; y += 12) prace.push([y, Math.min(H, y + 12)]);
    await Promise.all(Array.from({ length: watki }, () => new Promise((ok, zle) => {
      const w = new Worker(new URL(import.meta.url), { workerData: { rysownik: true, siatki: dane, W, H, G: { glebia, siatka, trojkat }, frag: { start, siatka: fs, trojkat: ft, glebia: fz }, tlo: T, rgb, nieliczby }, resourceLimits: { maxOldGenerationSizeMb: 1500 } });
      const dalej = () => { const z = prace.shift(); if (z) w.postMessage(z); else w.postMessage(null); }; w.on('message', dalej); w.on('error', zle); w.on('exit', ok); dalej();
    })));
    stat.fragmenty = m; stat.nieliczby = nieliczby[0]; stat.cieniowanie = Math.round(performance.now() - t1); scena.remove(g); return { rgb, W, H, stat, glebia, siatka };
  }
  return { rysuj, renderer, THREE, kopia: K };
}

// ── Obraz ──
const aces = (x) => { const v = x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14); return v < 0 ? 0 : v > 1 ? 1 : v; }, srgb = (x) => (x <= .0031308 ? x * 12.92 : 1.055 * x ** .41666 - .055);
/** Poświata jak bloom gry w małym: światło ponad .9 rozmyte w trzech wielkościach. */
function poswiata(rgb, W, H, sila) {
  const j = new Float32Array(rgb.length); for (let i = 0; i < rgb.length; i += 3) { const l = Math.max(rgb[i], rgb[i + 1], rgb[i + 2]), k = l > .9 ? Math.min(1, (l - .9) / .4) : 0; for (let q = 0; q < 3; q++) j[i + q] = Math.min(rgb[i + q], 6) * k; }
  const wy = new Float32Array(rgb.length);
  for (const [r, w] of [[W / 480, .5], [W / 160, .3], [W / 50, .2]]) { let a = j; for (let p = 0; p < 2; p++) a = pudelko(pudelko(a, W, H, Math.max(1, Math.round(r)), true), W, H, Math.max(1, Math.round(r)), false); for (let i = 0; i < a.length; i++) wy[i] += a[i] * w * sila; }
  return wy;
}
function pudelko(a, W, H, r, poziomo) { const b = new Float32Array(a.length), n = 2 * r + 1, L = poziomo ? H : W, M = poziomo ? W : H, sk = (poziomo ? 1 : W) * 3, sl = (poziomo ? W : 1) * 3; for (let l = 0; l < L; l++) for (let k = 0; k < 3; k++) { let s = 0; const o = l * sl + k; for (let i = -r; i <= r; i++) s += a[o + Math.min(M - 1, Math.max(0, i)) * sk]; for (let i = 0; i < M; i++) { b[o + i * sk] = s / n; s += a[o + Math.min(M - 1, i + r + 1) * sk] - a[o + Math.max(0, i - r) * sk]; } } return b; }
export function naPng(rgb, W, H, { swiecenie = .55 } = {}) {
  const P = swiecenie ? poswiata(rgb, W, H, swiecenie) : null, d = Buffer.alloc(H * (W * 3 + 1)); for (let y = 0, o = 0; y < H; y++) { d[o++] = 0; for (let x = 0; x < W * 3; x++) { const i = y * W * 3 + x; d[o++] = Math.round(srgb(aces(Math.max(0, rgb[i] + (P ? P[i] : 0)))) * 255); } }
  const crcT = (naPng.t ??= Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; })), crc = (b) => { let c = 0xffffffff; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }, kaw = (t, b) => { const q = Buffer.concat([Buffer.from(t), b]), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(b.length); c.writeUInt32BE(crc(q)); return Buffer.concat([l, q, c]); }, ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), kaw('IHDR', ih), kaw('IDAT', deflateSync(d, { level: 6 })), kaw('IEND', Buffer.alloc(0))]);
}
export function zapiszPng(plik, o, opcje) { writeFileSync(plik, naPng(o.rgb, o.W, o.H, opcje)); return plik; }
