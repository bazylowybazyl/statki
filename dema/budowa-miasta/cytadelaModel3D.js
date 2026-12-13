// Budowa miasta — CYTADELA Z MODELU (Iglica B z Blendera, 280 × 280 × 293 m; `dema/budynki-miasta/cytadela/`): statek,
// który ląduje pionowo na swoim cokole, i budowla miasta po lądowaniu. Wariant domyślny strony; dawna bryła
// (`cytadela3D.js`) zostaje pod przyciskiem „Cytadela: model / dawna bryła”.
//
// Pliki: `cytadela-iglica.glb` (449 tys. trójkątów), `-lod1.glb` (65 tys.) — te same węzły i nazwy części; manifest
// `cytadela-iglica-mocowania.json` (pozycje, osie, zakresy ruchu, punkty dysz i doków). Model jest zapisany w pozie
// POKÓJ (dzwony napędu schowane, pokrywy zamknięte, klapy złożone, stopy wysunięte, wrota otwarte). Węzeł `Iglica`
// obraca model do osi Y w górę (glTF) — tu dostaje obrót jednostkowy: model w układzie strony (Z w górę, +X wschód).
//
// MATERIAŁ: jeden graf TSL dla całego statku (oba poziomy szczegółu), rola z nazwy materiału GLB (`tn_*`) w atrybucie
// wierzchołka `rolaTn` — barwa, szorstkość i metaliczność z tablic, emisja: żar dysz zawsze, okna i światła nocą
// (`uNoc` budynków strony). Materiałów z pliku nie używa.
//
// POZA (`ustawPoze`): klapy 0…1 (złożone → `kat_max`), stopy 0…1 (schowane → wysunięte), wrota 0…1 (zamknięte →
// otwarte), korona 0…1 (POKÓJ → LOT: pokrywy otwierają się, dzwony wychodzą z komór i podnoszą się — ten sam przebieg co
// `cytadela3.py` modelu). Broń zostaje schowana (pokój). Poziom szczegółu z rozmiaru na ekranie (`ustawLod`).
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { attribute, int, mix, uniform, uniformArray, vec3 } from 'three/tsl';

export const KATALOG_CYTADELI = 'dema/budynki-miasta/cytadela';
/** Role materiału (kolejność = kod w atrybucie `rolaTn`): barwa sRGB-liniowo z pliku, szorstkość, metal, emisja dzień / noc. */
const ROLE = Object.freeze([
  { n: 'tn_biel', b: [0.86, 0.782, 0.651], r: 0.36, m: 0.14 },
  { n: 'tn_biel_cien', b: [0.46, 0.416, 0.35], r: 0.39, m: 0.24 },
  { n: 'tn_zloto', b: [0.72, 0.414, 0.112], r: 0.29, m: 0.64 },
  { n: 'tn_dysza', b: [0.073, 0.078, 0.092], r: 0.31, m: 0.78 },
  { n: 'tn_grafit', b: [0.056, 0.067, 0.078], r: 0.36, m: 0.54 },
  { n: 'tn_szklo', b: [0.094, 0.285, 0.333], r: 0.18, m: 0.46 },
  { n: 'tn_zar', b: [0.064, 0.037, 0.021], r: 0.43, m: 0.37, e: [1.0, 0.4, 0.12], ed: 1.4, en: 2.2 },
  { n: 'tn_okna', b: [0.97, 0.55, 0.19], r: 0.27, m: 0.17, e: [1.0, 0.567, 0.196], ed: 0.0, en: 2.4 },
  { n: 'tn_swiatlo', b: [0.68, 0.91, 1.0], r: 0.26, m: 0.16, e: [0.68, 0.91, 1.0], ed: 0.35, en: 3.0 },
  { n: 'tn_oslona', b: [0.047, 0.054, 0.064], r: 0.64, m: 0.17 }
]);
const KOD_ROLI = Object.fromEntries(ROLE.map((r, i) => [r.n, i]));
const DEG = Math.PI / 180;
const smooth01 = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
const klamra = (x) => Math.max(0, Math.min(1, x));

/** Materiał statku (raz na stronę): `uNoc` — 0 dzień … 1 noc (uniform budynków strony). */
export function materialCytadeli({ uNoc = uniform(0) } = {}) {
  const uB = uniformArray(ROLE.map((r) => new THREE.Color(...r.b)), 'color').setName('cytadelaBarwy');
  const uR = uniformArray(ROLE.map((r) => r.r), 'float').setName('cytadelaSzorstkosc');
  const uM = uniformArray(ROLE.map((r) => r.m), 'float').setName('cytadelaMetal');
  const uE = uniformArray(ROLE.map((r) => new THREE.Color(...(r.e || [0, 0, 0]))), 'color').setName('cytadelaEmisja');
  const uED = uniformArray(ROLE.map((r) => r.ed || 0), 'float').setName('cytadelaEmisjaDzien');
  const uEN = uniformArray(ROLE.map((r) => r.en || 0), 'float').setName('cytadelaEmisjaNoc');
  const U = { uNoc, uSilniki: uniform(0), uOslona: uniform(0) };
  const m = new THREE.MeshStandardNodeMaterial();
  m.name = 'budowa: cytadela (model)';
  m.map = null;
  const k = int(attribute('rolaTn', 'float').add(0.5));
  m.colorNode = uB.element(k);
  m.roughnessNode = uR.element(k);
  m.metalnessNode = uM.element(k);
  // żar dysz rośnie z pracą silników (`uSilniki`), okna i światła nocą
  const uS = uniformArray(ROLE.map((r) => (r.n === 'tn_zar' ? 3 : 0)), 'float').setName('cytadelaZarSilnikow');
  const sila = mix(uED.element(k), uEN.element(k), U.uNoc).add(uS.element(k).mul(U.uSilniki));
  // żar osłony termicznej (wejście w atmosferę): rola `tn_oslona` świeci pomarańczem × `uOslona`
  const uO = uniformArray(ROLE.map((r) => (r.n === 'tn_oslona' ? 1 : 0)), 'float').setName('cytadelaZarOslony');
  m.emissiveNode = vec3(uE.element(k)).mul(sila).add(vec3(3.2, 1.1, 0.35).mul(uO.element(k).mul(U.uOslona)));
  return { material: m, U };
}

/** Wczytanie jednego poziomu: grupa (Z w górę), węzły po nazwie, liczba trójkątów. Materiał z pliku → wspólny. */
async function wczytajPoziom(url, material) {
  const gltf = await new GLTFLoader().loadAsync(url);
  const korzen = gltf.scene;
  const iglica = korzen.getObjectByName('Iglica');
  if (iglica) { iglica.quaternion.identity(); iglica.position.set(0, 0, 0); iglica.scale.set(1, 1, 1); }
  const wezly = new Map();
  let tr = 0, siatki = 0;
  korzen.traverse((o) => {
    if (o.name && !wezly.has(o.name)) wezly.set(o.name, o);
    if (!o.isMesh) return;
    const kod = KOD_ROLI[o.material?.name] ?? 0;
    const g = o.geometry;
    const n = g.getAttribute('position').count;
    g.setAttribute('rolaTn', new THREE.BufferAttribute(new Float32Array(n).fill(kod), 1));
    for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'rolaTn'].includes(a)) g.deleteAttribute(a);
    if (o.material && o.material !== material) o.material.dispose?.();
    o.material = material;
    o.castShadow = true;
    o.receiveShadow = true;
    tr += g.index ? g.index.count / 3 : n / 3;
    siatki++;
  });
  korzen.updateMatrixWorld(true);
  // stan bazowy (POKÓJ z pliku) każdego węzła ruchomego
  const baza = new Map();
  for (const [nazwa, o] of wezly) baza.set(nazwa, { p: o.position.clone(), q: o.quaternion.clone() });
  return { grupa: korzen, wezly, baza, trojkaty: Math.round(tr), siatki };
}

/**
 * Model cytadeli: `c` — stan cytadeli ({ x, y }), `uNoc` — noc budynków strony. Wczytuje manifest i dwa poziomy
 * szczegółu. Zwraca { grupa (pozycja i obrót statku), M (manifest), U, ustawPoze(p), poza, ustawLod(px), rozgrzewka(),
 * dysze, stats }.
 */
export async function utworzCytadeleModel({ c = { x: 0, y: 0 }, uNoc, katalog = KATALOG_CYTADELI } = {}) {
  const t0 = performance.now();
  const M = await (await fetch(`/${katalog}/cytadela-iglica-mocowania.json`)).json();
  const { material, U } = materialCytadeli({ uNoc });
  const [L0, L1] = await Promise.all([
    wczytajPoziom(`/${katalog}/cytadela-iglica.glb`, material),
    wczytajPoziom(`/${katalog}/cytadela-iglica-lod1.glb`, material)
  ]);
  const grupa = new THREE.Group();
  grupa.name = 'budowa: cytadela (model)';
  grupa.position.set(c.x, c.y, 0);
  L0.grupa.name = 'cytadela LOD0';
  L1.grupa.name = 'cytadela LOD1';
  grupa.add(L0.grupa, L1.grupa);
  L1.grupa.visible = false;
  const poziomy = [L0, L1];

  const naped = (M.naped || []).map((n) => {
    const d = n.os_odsuwu || [0, 0, 0];
    const l = Math.hypot(d[0], d[1]) || 1;
    return { nazwa: n.nazwa, pokrywa: n.pokrywa, skok: n.skok, odsuw: n.odsuw || 0, zLot: n.z_lot, d: [d[0] / l, d[1] / l],
      srodek: [n.pozycja[0] - (n.odsuw || 0) * d[0] / l, n.pozycja[1] - (n.odsuw || 0) * d[1] / l] };
  });
  const _q = new THREE.Quaternion(), _x = new THREE.Vector3(1, 0, 0), _z = new THREE.Vector3(0, 0, 1);
  const poza = { klapy: [0, 0, 0, 0], stopy: 1, wrota: 1, korona: 0, alarm: 0 };
  // DZIAŁO GŁÓWNE (stan ALARM, przebieg `cytadela3.py`): pokrywy korony 0–0,26, winda 0,26–0,80 (skok z manifestu),
  // obrót wieży i podniesienie lufy 0,80–1 (azymut −54°, lufa 90° → 48° — stałe `korona3.py` modelu)
  const DG = M.dzialo_glowne || null;
  const ALARM = Object.freeze({ azymut: -54, lufa: 48 });
  /**
   * Poza statku: { klapy: liczba albo [E, N, W, S] 0…1, stopy 0…1 (1 — wysunięte), wrota 0…1 (1 — otwarte), korona 0…1
   * (0 — POKÓJ, 1 — LOT) }. Pola pominięte zostają.
   */
  function ustawPoze(p = {}) {
    if (p.klapy !== undefined) poza.klapy = Array.isArray(p.klapy) ? p.klapy.slice(0, 4) : [p.klapy, p.klapy, p.klapy, p.klapy];
    for (const k of ['stopy', 'wrota', 'korona', 'alarm']) if (p[k] !== undefined) poza[k] = klamra(p[k]);
    const f = poza.korona, al = poza.alarm;
    for (const L of poziomy) {
      const W = L.wezly, B = L.baza;
      for (const [i, kl] of (M.klapy || []).entries()) {
        const o = W.get(kl.nazwa), b = B.get(kl.nazwa);
        if (!o) continue;
        const v = klamra(poza.klapy[['klapa_E', 'klapa_N', 'klapa_W', 'klapa_S'].indexOf(kl.nazwa)] ?? poza.klapy[i] ?? 0);
        o.quaternion.copy(b.q).multiply(_q.setFromAxisAngle(_x, kl.kat_max * DEG * v));
      }
      for (const s of M.stopy || []) {
        const o = W.get(s.nazwa), b = B.get(s.nazwa);
        if (o) o.position.z = b.p.z + s.skok * (1 - poza.stopy);
      }
      for (const w of M.wrota || []) {
        const o = W.get(w.nazwa);
        if (o) o.position.z = (w.z_zamkniete || 0) + w.skok * poza.wrota;
      }
      const otw = Math.max(Math.min(1, f / 0.24), Math.min(1, al / 0.26)), bok = 1 - klamra((f - 0.24) / 0.31), jazda = klamra((f - 0.55) / 0.45);
      if (DG) {
        const win = W.get(DG.winda.nazwa), obr = W.get(DG.obrot.nazwa), luf = W.get(DG.lufy.nazwa);
        const wjazd = klamra((al - 0.26) / 0.54), poz = klamra((al - 0.8) / 0.2);
        if (win) win.position.z = DG.winda.z_schowane + wjazd * DG.winda.skok;
        if (obr) obr.quaternion.setFromAxisAngle(_z, ALARM.azymut * DEG * poz);
        if (luf) luf.quaternion.setFromAxisAngle(_x, (90 + (ALARM.lufa - 90) * poz) * DEG);
      }
      for (const n of naped) {
        const o = W.get(n.nazwa);
        if (o) {
          o.position.x = n.srodek[0] + bok * n.odsuw * n.d[0];
          o.position.y = n.srodek[1] + bok * n.odsuw * n.d[1];
          o.position.z = n.zLot - (1 - jazda) * n.skok;
        }
        const pk = W.get(n.pokrywa), bp = B.get(n.pokrywa);
        if (pk) pk.quaternion.copy(bp.q).multiply(_q.setFromAxisAngle(_x, Math.PI / 2 * otw));
      }
      L.grupa.updateMatrixWorld(true);
    }
  }

  /** Poziom szczegółu z wysokości modelu na ekranie [px urządzenia]: LOD1 poniżej `prog`. */
  function ustawLod(px, prog = 420) {
    const lod1 = px < prog;
    L0.grupa.visible = !lod1;
    L1.grupa.visible = lod1;
    return lod1 ? 1 : 0;
  }

  // dysze i punkty z manifestu (układ modelu): hamulce w dół, napęd główny w LOT (wylot na koronie), doki drukarek
  const dysze = {
    hamulce: (M.hamulce || []).map((h) => ({ p: h.pozycja.slice(), d: h.kierunek.slice(), r: h.srednica / 2 })),
    naped: (M.naped || []).map((n) => ({ p: (n.wylot_lot || n.wylot?.pozycja || n.pozycja).slice(), d: [0, 0, 1], r: (n.wylot?.srednica || 30) / 2 })),
    oslona: M.oslona ? { p: M.oslona.pozycja.slice(), r: M.oslona.promien } : { p: [0, 0, 8], r: 100 },
    doki: (M.doki || []).map((d) => d.pozycja.slice()),
    wysokosc: M.wymiary?.max?.[2] || 293, wysokoscLot: M.wymiary_hamowanie?.max?.[2] || 310
  };
  ustawPoze({ klapy: 0, stopy: 1, wrota: 1, korona: 0 });
  grupa.updateMatrixWorld(true);
  const st = { wczytanieMs: Math.round(performance.now() - t0), lod0: { trojkaty: L0.trojkaty, siatki: L0.siatki }, lod1: { trojkaty: L1.trojkaty, siatki: L1.siatki } };

  return {
    grupa, M, U, material, dysze, poza, ustawPoze, ustawLod,
    /** Końce klap (smugi z krawędzi): { wezel, koniec } — najdalszy od zawiasu narożnik ramki siatki klapy w układzie węzła. */
    koncowkiKlap() {
      return (M.klapy || []).map((kl) => {
        const o = L0.wezly.get(kl.nazwa);
        if (!o) return null;
        const b = new THREE.Box3(), _m = new THREE.Matrix4();
        o.updateMatrixWorld(true);
        const odwr = _m.copy(o.matrixWorld).invert();
        o.traverse((m) => { if (m.isMesh) { m.geometry.computeBoundingBox(); b.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld).applyMatrix4(odwr)); } });
        let best = null, dl = -1;
        for (let i = 0; i < 8; i++) { const v = new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z); if (v.length() > dl) { dl = v.length(); best = v; } }
        return { wezel: o, koniec: best };
      }).filter(Boolean);
    },
    /** Rozgrzewka: oba poziomy widoczne (pass sceny i cienia); zwraca przywrócenie. */
    rozgrzewka() {
      const v0 = L0.grupa.visible, v1 = L1.grupa.visible, vg = grupa.visible;
      L0.grupa.visible = true; L1.grupa.visible = true; grupa.visible = true;
      return () => { L0.grupa.visible = v0; L1.grupa.visible = v1; grupa.visible = vg; };
    },
    stats: () => ({ ...st, poza: { ...poza, klapy: poza.klapy.slice() }, lod: L1.grupa.visible ? 1 : 0 })
  };
}
