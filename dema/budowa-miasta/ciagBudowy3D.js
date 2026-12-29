// CIĄG BUDOWY JEDNEGO DOMU — obraz (`src/game/cityBuilder/ciagBudowy.js` układa plan, `wyposazenieDomu.js` dzieli siatkę).
//
// Dom na czas ciągu składa się z dwóch własnych siatek zrobionych z modelu „z bliska”: KONSTRUKCJI (drukuje ją głowica, materiał druku)
// i WYPOSAŻENIA (okna, balustrady, dach). Rysują je te same materiały co całe miasto, więc nie powstaje żaden nowy pipeline budynku.
// Elementy w ruchu przestawia procesor: naraz lata najwyżej tyle, ile jest dronów, i tylko ich kawałki bufora idą na kartę.
// Gdy wszystko jest na miejscu, stronę znowu rysuje zwykły budynek miasta (ta sama siatka) i on robi próbę prądu.
//
// Maszyny i drony to bryły z `ciagBryly.js` w jednym rysunku.
import * as THREE from 'three/webgpu';
import { Fn, attribute, cos, float, normalLocal, positionGeometry, sin, varying, vec3 } from 'three/tsl';
import { pozaElementu, ulozCiag } from '../../src/game/cityBuilder/ciagBudowy.js';
import { LICZB_BRYLY, piszBryly, pojemnoscBryl } from './ciagBryly.js';
import { utworzMaszyny3D } from './ciagModele.js';
import { utworzPartieTn, wczytajTuzTn } from './budowleTn.js';

/** Poniżej tylu pikseli na metr drony gasną, a okna pojawiają się piętrami od razu na miejscu. */
export const CIAG_Z_DALEKA = 2.2;
const NAJWIECEJ_BRYL = 2600;

function materialBryl() {
  const A = attribute('iCgA', 'vec4'), B = attribute('iCgB', 'vec4'), C = attribute('iCgC', 'vec4'), D = attribute('iCgD', 'vec4');
  const m = new THREE.MeshStandardNodeMaterial();
  m.name = 'budowa: maszyny ciągu budowy';
  const obroc = (v) => {
    const cr = cos(D.x), sr = sin(D.x), cp = cos(B.w), sp = sin(B.w), ck = cos(A.w), sk = sin(A.w);
    const y1 = v.y.mul(cr).sub(v.z.mul(sr)), z1 = v.y.mul(sr).add(v.z.mul(cr)), x2 = v.x.mul(cp).add(z1.mul(sp)), z2 = z1.mul(cp).sub(v.x.mul(sp));
    return vec3(x2.mul(ck).sub(y1.mul(sk)), x2.mul(sk).add(y1.mul(ck)), z2);
  };
  m.positionNode = Fn(() => {
    normalLocal.assign(obroc(attribute('normal', 'vec3')));
    return obroc(positionGeometry.mul(B.xyz)).add(A.xyz);
  })();
  const barwa = varying(C, 'vCgBarwa').setInterpolation('flat'), metal = varying(D.y, 'vCgMetal').setInterpolation('flat');
  m.colorNode = barwa.xyz; m.metalnessNode = metal; m.roughnessNode = float(0.52).sub(metal.mul(0.2)); m.emissiveNode = barwa.xyz.mul(barwa.w).mul(1.6);
  return m;
}

/** Punkt układu domu na łuku ulicy (wzór `wygnijKarta`) → out [x, y, kąt]. */
export function wygnij(x, y, kappa, yF, out) {
  if (Math.abs(kappa) < 1e-7) { out[0] = x; out[1] = y; out[2] = 0; return out; }
  const a = kappa * x, h = Math.sin(a / 2), d = y - yF;
  out[0] = Math.sin(a) / kappa - Math.sin(a) * d; out[1] = yF + 2 * h * h / kappa + Math.cos(a) * d; out[2] = a;
  return out;
}

/**
 * Siatki domu z paczki `w` (`wczytajTuzTn` z podziałem): konstrukcja na oryginalnych tablicach, wyposażenie z wierzchołkami ułożonymi
 * elementami, żeby element w ruchu był jednym ciągłym kawałkiem bufora.
 */
export function siatkiDomu(w) {
  const g = w.geo, P = w.podzial, I = g.index.array, odSzyb = g.userData.szyby ? g.userData.szyby.od / 3 : Infinity;
  const zTr = (lista, f = (i) => i) => { const o = new Uint32Array(lista.length * 3); lista.forEach((t, k) => { for (let v = 0; v < 3; v++) o[3 * k + v] = f(I[3 * t + v]); }); return o; };
  const wspolna = (index, atr = g.attributes) => { const q = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(atr)) q.setAttribute(k, a); q.setIndex(new THREE.BufferAttribute(index, 1)); return q; };
  const konstrukcja = wspolna(zTr(Array.from(P.konstrukcja).filter((t) => t < odSzyb)));
  const nowy = new Int32Array(g.attributes.position.count).fill(-1), stary = [], zakresy = [], pelne = [], szyby = [];
  for (const e of P.elementy) {
    const od = stary.length;
    for (const t of e.tri) { (t < odSzyb ? pelne : szyby).push(t); for (let v = 0; v < 3; v++) { const i = I[3 * t + v]; if (nowy[i] < 0) { nowy[i] = stary.length; stary.push(i); } } }
    zakresy.push([od, stary.length - od]);
  }
  const atr = {}, n = stary.length, kopia = (a, ile, skad = a.array, krok = a.itemSize) => { const o = new a.array.constructor(n * krok); for (let k = 0; k < n; k++) for (let c = 0; c < krok; c++) o[k * krok + c] = skad[stary[k] * krok + c]; return o; };
  // układ atrybutów taki sam jak w partiach miasta, inaczej powstałby nowy pipeline
  const ib = g.attributes.uv.data, fl = new Float32Array(n * ib.stride);
  for (let k = 0; k < n; k++) for (let c = 0; c < ib.stride; c++) fl[k * ib.stride + c] = ib.array[stary[k] * ib.stride + c];
  const nib = new THREE.InterleavedBuffer(fl, ib.stride);
  for (const [k, a] of Object.entries(g.attributes)) atr[k] = a.isInterleavedBufferAttribute ? new THREE.InterleavedBufferAttribute(nib, a.itemSize, a.offset, a.normalized) : new THREE.BufferAttribute(kopia(a), a.itemSize, a.normalized);
  const f = (i) => nowy[i];
  return { konstrukcja, pelne: wspolna(zTr(pelne, f), atr), szyby: szyby.length ? wspolna(zTr(szyby, f), atr) : null, zakresy, pos0: atr.position.array.slice(), nor0: atr.normal.array.slice(), pos: atr.position, nor: atr.normal };
}

/** Obraz ciągu. `U` — uniformy strony, `budynki` — `utworzBudynki` (materiały i rekord domu). Zwraca { grupa, przygotuj, start, klatka, koniec, wymusInstancje, stats, plan }. */
export function utworzCiag3D({ U, budynki, pojazdy = () => null, uwaga = console.warn }) {
  const grupa = new THREE.Group();
  grupa.name = 'ciąg budowy domu';
  const pudlo = new THREE.BoxGeometry(1, 1, 1), ig = new THREE.InstancedBufferGeometry(), dane = new Float32Array(NAJWIECEJ_BRYL * LICZB_BRYLY), bufor = new THREE.InstancedInterleavedBuffer(dane, LICZB_BRYLY, 1);
  ig.setAttribute('position', pudlo.getAttribute('position')); ig.setAttribute('normal', pudlo.getAttribute('normal')); ig.setIndex(pudlo.index);
  ['iCgA', 'iCgB', 'iCgC', 'iCgD'].forEach((n, i) => ig.setAttribute(n, new THREE.InterleavedBufferAttribute(bufor, 4, i * 4)));
  ig.instanceCount = 0;
  const maszyny = new THREE.Mesh(ig, materialBryl());
  maszyny.name = 'budowa: maszyny ciągu budowy';
  maszyny.frustumCulled = false; maszyny.castShadow = false; maszyny.receiveShadow = true; maszyny.visible = false;
  grupa.add(maszyny);
  const maszyny3D = utworzMaszyny3D({ pojazdy, uwaga });
  const paczki = new Map(), m = new Float64Array(12), _w = [0, 0, 0];
  let S = null;                // trwający ciąg: { C, b, siatki, stany, … }

  /** Model z bliska z podziałem; raz na model. Bez niego dom buduje się zwyczajnie. */
  function przygotuj(b) {
    const d = budynki.domDoCiagu(b);
    if (!d) return Promise.resolve(null);
    let p = paczki.get(d.nazwa);
    if (!p) paczki.set(d.nazwa, p = wczytajTuzTn(d.raport, d.ruchOd, { podzial: { paleta: d.raport.paleta, h0: d.raport.h0, hp: d.raport.hp, kondygnacje: d.raport.kondygnacje } }).then((w) => ({ ...d, podzial: w.podzial, zrob: () => siatkiDomu(w) })));
    return p;
  }
  /** Zaczyna obraz: `M` — wynik `przygotuj`, `nr` — numer druku konstrukcji, `opcje` — jak w `ulozCiag` (druk, ziarno, krawedz, ulica, dz). */
  function start(M, b, { nr, t0, ...opcje }) {
    koniec();
    const q = M.siatki ??= M.zrob(), r = M.raport, C = ulozCiag({ podzial: M.podzial, h0: r.h0, hp: r.hp, kondygnacje: r.kondygnacje, ...opcje });
    const rek = budynki.rekordDomu(b), mk = budynki.materialyDomu();
    const partia = (geo, material, nazwa, zmien) => {
      const pa = utworzPartieTn(geo, 2, material, nazwa, null, true);
      pa.dane.set(rek); zmien?.(pa.dane); pa.n = pa.ig.instanceCount = 1; pa.bufor.needsUpdate = true; grupa.add(pa.mesh);
      return pa;
    };
    const kon = partia(q.konstrukcja, mk.druk, 'ciąg: konstrukcja', (d) => { d[6] = t0; d[10] = nr; });
    const wyp = partia(q.pelne, mk.zwykly, 'ciąg: wyposażenie'), szy = q.szyby ? partia(q.szyby, mk.szyby || mk.zwykly, 'ciąg: szyby balustrad') : null;
    if (szy) szy.mesh.castShadow = szy.mesh.receiveShadow = false;
    S = { C, b, M, q, kon, wyp, szy, stany: new Int8Array(C.elementy.length).fill(-9), rek, dom: true, elementow: 0, wlocie: 0 };
    maszyny3D.start(C, b, rek[7]);
    maszyny.position.set(b.x, b.y, rek[7]); maszyny.rotation.set(0, 0, b.obrot); maszyny.visible = true;
    if (pojemnoscBryl(C) > NAJWIECEJ_BRYL) throw new Error(`ciąg budowy: ${pojemnoscBryl(C)} brył`);
    return C;
  }
  /** Czy dom pokazuje jeszcze ciąg (false — od próby prądu rysuje go miasto). */
  function pokazDom(tak) {
    if (!S || S.dom === tak) return;
    S.dom = tak;
    for (const p of [S.kon, S.wyp, S.szy]) if (p) p.mesh.visible = tak;
  }
  /** Element `i` w chwili `t`: wierzchołki do bufora. */
  function ustawElement(i, stan) {
    const { q, C } = S, [od, ile] = q.zakresy[i], P = q.pos.array, N = q.nor.array, s = C.elementy[i].s;
    if (stan < 0) P.fill(0, od * 3, (od + ile) * 3);
    else if (stan === 2) { P.set(q.pos0.subarray(od * 3, (od + ile) * 3), od * 3); N.set(q.nor0.subarray(od * 3, (od + ile) * 3), od * 3); } else {
      const p0 = q.pos0, n0 = q.nor0;
      for (let v = od * 3; v < (od + ile) * 3; v += 3) {
        const x = p0[v] - s[0], y = p0[v + 1] - s[1], z = p0[v + 2] - s[2], a = n0[v], b = n0[v + 1], c = n0[v + 2];
        P[v] = m[0] * x + m[1] * y + m[2] * z + m[9]; P[v + 1] = m[3] * x + m[4] * y + m[5] * z + m[10]; P[v + 2] = m[6] * x + m[7] * y + m[8] * z + m[11];
        N[v] = m[0] * a + m[1] * b + m[2] * c; N[v + 1] = m[3] * a + m[4] * b + m[5] * c; N[v + 2] = m[6] * a + m[7] * b + m[8] * c;
      }
    }
    q.pos.addUpdateRange(od * 3, ile * 3); q.nor.addUpdateRange(od * 3, ile * 3);
  }
  /** Numer i początek druku konstrukcji: numer mógł przyjść później, a druga drukarka zmienia tempo. */
  function ustawDruk(nr, t0) {
    const d = S?.kon.dane;
    if (!d || (d[6] === Math.fround(t0) && d[10] === nr)) return;
    d[6] = t0; d[10] = nr; S.kon.bufor.needsUpdate = true;
  }
  /** Klatka: `t` — sekundy od początku druku, `pxNaM` — piksele na metr przy domu. */
  function klatka(t, { pxNaM = 10, noc = 0, slupki = null } = {}) {
    if (!S) return;
    const { C, q, stany } = S, zBliska = pxNaM >= CIAG_Z_DALEKA;
    if (S.dom) {
      let zmiany = 0;
      S.wlocie = 0;
      // zakresy z tej klatki zastępują poprzednie: three wysyła je przy rysunku i czyści dopiero wtedy
      if (S.wyslane !== q.pos.version) { q.pos.clearUpdateRanges(); q.nor.clearUpdateRanges(); }
      for (let i = 0; i < stany.length; i++) {
        let st = pozaElementu(C, i, t, m);
        if (st === 1 && !zBliska) st = -1;
        if (st === 1) S.wlocie++; else if (st === stany[i]) continue;
        stany[i] = st; ustawElement(i, st); zmiany++;
      }
      if (zmiany) { q.pos.needsUpdate = true; q.nor.needsUpdate = true; S.wyslane = q.pos.version; }
      S.elementow = zmiany;
    }
    const n = piszBryly(C, t, dane, { noc, drony: zBliska, maszyny: !maszyny3D.klatka(t), slupki }), kappa = S.rek[8], yF = S.rek[9];
    if (Math.abs(kappa) > 1e-7) for (let o = 0; o < n * LICZB_BRYLY; o += LICZB_BRYLY) { wygnij(dane[o], dane[o + 1], kappa, yF, _w); dane[o] = _w[0]; dane[o + 1] = _w[1]; dane[o + 3] += _w[2]; }
    ig.instanceCount = n; bufor.clearUpdateRanges(); if (n) { bufor.addUpdateRange(0, n * LICZB_BRYLY); bufor.needsUpdate = true; }
  }
  function koniec() {
    if (!S) return;
    maszyny3D.koniec();
    for (const p of [S.kon, S.wyp, S.szy]) if (p) { p.mesh.removeFromParent(); }
    // AGENT: bez `dispose()` geometrii partii: dzieli atrybuty z siatkami modelu, które zostają na „Jeszcze raz”
    S = null; ig.instanceCount = 0; maszyny.visible = false;
  }
  /** Rozgrzewka materiału maszyn (dom rysują rozgrzane już materiały miasta). */
  function wymusInstancje() {
    const w = maszyny.visible, n = ig.instanceCount, x = maszyny.position.x;
    maszyny.visible = true; ig.instanceCount = 2; maszyny.position.x = 1e5;
    return () => { maszyny.visible = w; ig.instanceCount = n; maszyny.position.x = x; };
  }
  return { grupa, wczytajMaszyny: maszyny3D.wczytaj, przygotuj, start, klatka, koniec, ustawDruk, pokazDom, wymusInstancje, plan: () => S?.C ?? null, stats: () => (S ? { bryly: ig.instanceCount, elementy: S.stany.length, wLocie: S.wlocie, zmiany: S.elementow, dom: S.dom } : null) };
}
