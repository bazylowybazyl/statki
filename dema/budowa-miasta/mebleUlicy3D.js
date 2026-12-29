// Budowa miasta — MEBLE ULICY: latarnie, niskie lampy, słupki, ławki i reszta z jednego pliku (`tn2/tn-bo-ulica.glb`, umowa tn-1,
// źródło `scripts/blender/budowle-miasta/meble_ulicy.py`). Zastępują w dawnym zestawie propów (`wypelnienia3D.js`) te rodziny, które
// mają tu model: `ustaw(lista)` bierze listę propów strony i oddaje resztę dawnemu rysownikowi.
//
// Rysuje je WSPÓLNY MATERIAŁ budowli (`materialTn`), ten sam graf i ten sam pipeline co domy obok: lakier, szczotkowana stal, zacienienie
// i światła nocne są więc takie same. Każdy model ma trzy poziomy, a poziom wybiera się na sztukę z jej odległości od kamery:
//   lod0 — z kilku metrów (latarnia 5 tys. trójkątów), lod1 — z drugiej strony ulicy (350), lod2 — z kamery gry (60).
// Cień rzuca najwyżej lod1: śruby i żebra głowicy są w mapie cienia mniejsze niż jej piksel. Szyby wiaty to osobny przezroczysty rysunek
// na tych samych rekordach (`userData.szyby` geometrii), jak szyby z wnętrzem w `budynki3D.js`.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as THREE from 'three/webgpu';
import { KATALOG_TN2, geometria, utworzPartieTn } from './budowleTn.js';
import { materialTn } from './materialTn.js';

/** Progi w pikselach na metr w miejscu mebla (jak `POZIOM_BLISKA` budynków) z histerezą. */
export const MEBLE_ULICY = Object.freeze({
  plik: 'tn-bo-ulica', blisko: 95, sredni: 26, histereza: 0.12,
  najmniej: 3                                                  // [px] mniejszego mebla nie rysuje się wcale (jak w `wypelnienia3D`)
});

/** Wczytuje plik mebli: { raport, modele: Map(nazwa → { opis, poziomy: [geometria × 3] }) }. */
export async function wczytajMebleUlicy({ katalog = KATALOG_TN2, plik = MEBLE_ULICY.plik } = {}) {
  const odp = await fetch(`${katalog}/${plik}.json`);
  if (!odp.ok) throw new Error(`brak ${plik}.json (HTTP ${odp.status})`);
  const raport = await odp.json();
  const gltf = await new GLTFLoader().loadAsync(`${katalog}/${raport.plik}`), siatki = new Map(), modele = new Map();
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => { if (o.isMesh) siatki.set(o.name, o); });
  for (const opis of raport.modele) {
    const poziomy = [0, 1, 2].map((k) => {
      const m = siatki.get(`${opis.nazwa}__lod${k}`);
      if (!m) throw new Error(`meble ulicy: brak węzła ${opis.nazwa}__lod${k}`);
      const w = geometria(m, null, raport);
      return w.geo ?? w;
    });
    modele.set(opis.nazwa, { opis, poziomy });
  }
  return { raport, modele };
}

/** Poziom mebla przy `px` [px/m], gdy poprzednio miał poziom `przed` (histereza na obu progach). */
export function poziomMebla(px, przed, N = MEBLE_ULICY) {
  const prog = (p, wyzej) => p * (wyzej ? 1 - N.histereza : 1 + N.histereza);
  if (px >= prog(N.blisko, przed === 0)) return 0;
  return px >= prog(N.sredni, przed <= 1) ? 1 : 2;
}

/** Najwyższy brzeg gruntu nad środkiem rabaty, przy którym jeszcze powstaje [m]. */
const STROMO = 0.32;

/**
 * Rysownik mebli. `U` — uniformy strony (te same co `budynki3D`), `zestaw` — z `wczytajMebleUlicy`.
 * Prop strony patrzy przodem w +X obróconym o `kat`, model w −Y, stąd ćwierć obrotu różnicy. `wysokosc(x, y)` — grunt: na zboczu rabata
 * (jedyny mebel z `promien`) staje na wyższym brzegu swojego koła, a jej pierścień schodzi pod grunt z niższej strony. Gdzie brzeg jest wyżej niż `STROMO`,
 * rabaty nie ma: z niższej strony byłaby metrową betonową beczką.
 */
export function utworzMebleUlicy({ U, zestaw, bm = null, szklo = true, wysokosc = null }) {
  const material = materialTn(U, { giecie: true }), grupa = new THREE.Group();
  const materialSzyb = szklo && [...zestaw.modele.values()].some((m) => m.poziomy.some((g) => g.userData.szyby)) ? materialTn(U, { giecie: true, druk: true, szyby: true }) : null;
  grupa.name = 'meble ulicy';
  const rodziny = new Map(), M = [];
  /** Partia modelu: bryła, a przy szybach drugi rysunek na tych samych atrybutach i rekordach, z końca wspólnego indeksu. */
  function partia(geo, cap, nazwa) {
    const pa = utworzPartieTn(geo, cap, material, nazwa, bm, true), z = materialSzyb && geo.userData.szyby;
    pa.geo = geo; pa.mesh.visible = false; pa.siatki = [pa.mesh];
    if (z) {
      const ig = new THREE.InstancedBufferGeometry(), mesh = new THREE.Mesh(ig, materialSzyb);
      for (const [k, a] of Object.entries(pa.ig.attributes)) ig.setAttribute(k, a);
      ig.setIndex(geo.index); ig.setDrawRange(z.od, z.ile); ig.instanceCount = 0; pa.ig.setDrawRange(0, z.od);
      Object.assign(mesh, { name: `${nazwa} (szyby)`, frustumCulled: false, castShadow: false, receiveShadow: false, visible: false });
      pa.siatki.push(mesh);
    }
    grupa.add(...pa.siatki);
    return pa;
  }
  for (const { opis, poziomy } of zestaw.modele.values()) {
    const partie = poziomy.map((geo, k) => partia(geo, 8, `meble ulicy: ${opis.nazwa} lod${k}`));
    const m = { opis, partie, n: 0, X: null, stan: null, klucz: '', ile: [0, 0, 0], cienie: 0, rozmiar: Math.max(2 * (opis.rzut?.r ?? 0.5), 0.64 * (opis.wysokosc ?? 1), 0.5) };
    M.push(m);
    if (!rodziny.has(opis.rodzina)) rodziny.set(opis.rodzina, []);
    rodziny.get(opis.rodzina).push(m);
  }
  for (const t of rodziny.values()) t.sort((a, b) => a.opis.wariant - b.opis.wariant);
  const modelPropa = (p) => { const t = rodziny.get(p.rodzina); return t ? (t.find((m) => m.opis.wariant === (p.wariant || 1)) ?? t[0]) : null; };

  /** O ile grunt na brzegu koła o promieniu `r` wystaje nad jego środek [m]. */
  function wyzszyBrzeg(x, y, r) {
    if (!wysokosc) return 0;
    const z = wysokosc(x, y); let dz = 0;
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, h = wysokosc(x + r * Math.cos(a), y + r * Math.sin(a)) - z; if (h > dz) dz = h; }
    return dz;
  }
  /** Lista propów strony → meble; zwraca propy, dla których nie ma tu modelu. */
  function ustaw(lista) {
    const reszta = [], wg = new Map(M.map((m) => [m, []])), wyzej = new Map();
    for (const p of lista) {
      const m = modelPropa(p); if (!m || p.skala === 0) { reszta.push(p); continue; }
      if (m.opis.promien) { const dz = wyzszyBrzeg(p.x, p.y, m.opis.promien * (p.skala || 1)); if (dz > STROMO) continue; wyzej.set(p, dz); }
      wg.get(m).push(p);
    }
    for (const [m, L] of wg) {
      m.n = L.length; m.X = new Float64Array(L.length * 6); m.stan = new Uint8Array(L.length).fill(2); m.klucz = '';
      // rabata (`promien` w JSON-ie) rozciąga się w poziomie do promienia z planu; reszta mebli ma jeden rozmiar
      L.forEach((p, i) => { const o = i * 6, a = (p.kat || 0) + Math.PI / 2, s = m.opis.promien ? p.skala || 1 : 1; m.X[o] = p.x; m.X[o + 1] = p.y; m.X[o + 2] = (p.z || 0) + (wyzej.get(p) || 0); m.X[o + 3] = Math.cos(a) * s; m.X[o + 4] = Math.sin(a) * s; m.X[o + 5] = p.ziarno || 0; });
    }
    ostatnia.klucz = '';
    return reszta;
  }

  const ostatnia = { klucz: '' }, _kl = { a: new Uint8Array(256) };
  function pisz(m, k, ile) {
    let pa = m.partie[k];
    if (ile > pa.cap) {                                       // większa partia = nowa siatka: podmiana bufora na tej samej siatce wiąże w three r183 stary bufor
      let c = pa.cap; while (c < ile) c *= 2;
      grupa.remove(...pa.siatki); pa = m.partie[k] = partia(pa.geo, c, pa.mesh.name);
    }
    return pa;
  }
  function wyslij(pa, n) {
    pa.n = n; for (const s of pa.siatki) { s.geometry.instanceCount = n; s.visible = n > 0; }
    if (!n) return;
    pa.bufor.clearUpdateRanges(); pa.bufor.addUpdateRange(0, n * pa.rek); pa.bufor.needsUpdate = true;
  }
  /**
   * Klatka: `kam` — kamera (perspektywa albo ortho), `wysPx` — wysokość bufora, `pxNaM` — skala kamery ortho. Rekordy idą na kartę
   * tylko wtedy, gdy któryś mebel zmienił poziom. Zwraca true, gdy zmienił się zbiór rzucających cień.
   */
  function klatka({ kam, wysPx, pxNaM }) {
    const e = kam.matrixWorldInverse.elements, persp = !!kam.isPerspectiveCamera, tan = persp ? 2 * Math.tan(kam.fov * Math.PI / 360) / (kam.zoom || 1) : 0;
    const teraz = persp ? `${e[2].toFixed(4)}|${e[6].toFixed(4)}|${e[10].toFixed(4)}|${e[14].toFixed(1)}|${e[12].toFixed(1)}|${e[13].toFixed(1)}|${wysPx}|${tan.toFixed(4)}` : `o${pxNaM.toFixed(3)}`;
    if (teraz === ostatnia.klucz) return false;
    ostatnia.klucz = teraz;
    let zmianaCienia = false;
    for (const m of M) {
      if (_kl.a.length < m.n) _kl.a = new Uint8Array(m.n * 2);
      const kl = _kl.a, X = m.X, prog = MEBLE_ULICY.najmniej / m.rozmiar;
      let hasz = 2166136261; const ile = [0, 0, 0];
      for (let i = 0; i < m.n; i++) {
        const o = i * 6;
        let px = pxNaM;
        if (persp) {                                           // odległość, nie głębia: przy obrocie kamery poziom nie skacze
          const x = e[0] * X[o] + e[4] * X[o + 1] + e[8] * X[o + 2] + e[12], y = e[1] * X[o] + e[5] * X[o + 1] + e[9] * X[o + 2] + e[13], z = e[2] * X[o] + e[6] * X[o + 1] + e[10] * X[o + 2] + e[14];
          px = wysPx / (tan * Math.max(0.5, Math.sqrt(x * x + y * y + z * z) - 1.5));
        }
        const k = px < prog ? 3 : poziomMebla(px, m.stan[i]);
        if (k < 3) m.stan[i] = k;
        kl[i] = k; if (k < 3) ile[k]++;
        hasz = Math.imul(hasz ^ (k + 4 * (i & 4095)), 16777619);
      }
      const klucz = `${m.n}|${hasz}`;
      if (klucz === m.klucz) continue;
      m.klucz = klucz; m.ile = ile;
      // lod0 tylko w kadrze (flaga 1), jego cień rzuca ten sam mebel w lod1 (flaga 2), dalsze — kadr i cień (3)
      const P = [pisz(m, 0, ile[0]), pisz(m, 1, ile[0] + ile[1]), pisz(m, 2, ile[2])], w = [0, 0, 0];
      const zapisz = (k, i, flaga) => {
        const pa = P[k], d = pa.dane, q = w[k]++ * pa.rek, o = i * 6;
        d[q] = X[o]; d[q + 1] = X[o + 1]; d[q + 2] = X[o + 3]; d[q + 3] = X[o + 4];
        d[q + 4] = X[o + 5]; d[q + 5] = 0; d[q + 6] = 0; d[q + 7] = X[o + 2];
        d[q + 8] = 0; d[q + 9] = 0; d[q + 10] = 0; d[q + 11] = flaga;
      };
      for (let i = 0; i < m.n; i++) { const k = kl[i]; if (k === 0) { zapisz(0, i, 1); zapisz(1, i, 2); } else if (k < 3) zapisz(k, i, 3); }
      P.forEach((pa, k) => wyslij(pa, w[k]));
      const cienie = ile[0] + ile[1] + ile[2];
      if (cienie !== m.cienie) { m.cienie = cienie; zmianaCienia = true; }
    }
    return zmianaCienia;
  }

  return {
    grupa, material, ustaw, klatka, rodziny: () => [...rodziny.keys()],
    /** Promień modelu rabaty [m] dla planu gruntu (`P.rabaty.model` w `wypelnienia.js`); 0 — brak modelu, zostaje malowany wzór. */
    rabata: rodziny.get('rabata')?.[0].opis.promien ?? 0,
    /** Rozgrzewka: każda partia z licznikiem 2 (pass sceny i cienia); zwraca przywrócenie. */
    wymusInstancje() {
      const P = M.flatMap((m) => m.partie.flatMap((pa) => pa.siatki)), przed = P.map((s) => [s.geometry.instanceCount, s.visible]);
      for (const s of P) { s.geometry.instanceCount = Math.max(2, s.geometry.instanceCount); s.visible = true; }
      return () => P.forEach((s, i) => { [s.geometry.instanceCount, s.visible] = przed[i]; });
    },
    /** Światła latarni w świecie: środek klosza i dane z JSON-a modelu (dla plam na jezdni i światła lokalnego). */
    swiatla() {
      const w = [];
      for (const m of M) for (const s of m.opis.swiatla ?? []) for (let i = 0; i < m.n; i++) {
        const o = i * 6, c = m.X[o + 3], z = m.X[o + 4], obroc = ([x, y, h]) => [c * x - z * y, z * x + c * y, h], p = obroc(s.p);
        w.push({ x: m.X[o] + p[0], y: m.X[o + 1] + p[1], z: m.X[o + 2] + p[2], kierunek: obroc(s.kierunek), kat: s.kat, zasieg: s.zasieg, barwa: s.barwa, moc: s.moc, rodzina: m.opis.rodzina });
      }
      return w;
    },
    /** Miejsca mebli jednej rodziny: [x, y, z, kierunek przodu dx, dy] (narzędzia i testy). */
    miejsca: (rodzina) => (rodziny.get(rodzina) ?? []).flatMap((m) => Array.from({ length: m.n }, (_, i) => [m.X[i * 6], m.X[i * 6 + 1], m.X[i * 6 + 2], m.X[i * 6 + 4], -m.X[i * 6 + 3]])),
    stats: () => ({ modele: Object.fromEntries(M.filter((m) => m.n).map((m) => [m.opis.nazwa, { sztuk: m.n, poziomy: m.ile }])), rysunki: M.flatMap((m) => m.partie).reduce((s, p) => s + (p.n ? p.siatki.length : 0), 0),
      trojkaty: M.reduce((s, m) => s + m.partie.reduce((t, p, k) => t + (k === 1 ? m.ile[1] : p.n) * m.opis.trojkaty[k], 0), 0) })
  };
}
