// Budowa miasta — BUDYNKI STREF jako partie instancji (jedna siatka na model: Mesh + InstancedBufferGeometry, rekord
// w `InstancedInterleavedBuffer` — pułapki 24 i 42). Modele z katalogu city buildera (`KATALOG_BUDOWY`):
//  - elementy pierzei `lz-pz-…` (kupiony generator, `lz/`): partia GIĘTA (`materialCcg(…, { giecie: true })`, rekord
//    z `iBmC` = (κ, yF)) — także elementy stawiane prosto (κ = 0);
//  - wieże `ccg-wieza-…` (`ccg/`): partia prosta;
//  - kwartały starego zestawu (`modele/kwartal-0N`, `kwartal-zlom-0N`): materiał partii budynków z paletą modelu.
// Zmiana strefy dokłada / zdejmuje budynki tylko w partiach jej modeli (przepisanie rekordów partii); partia, której
// brakuje miejsca, dostaje większą geometrię o tym samym układzie atrybutów (bez nowego pipeline'u).
// POZIOM „Z BLISKA” (`bliska3D.js`, próba 2026-12-08): element z modelem „z bliska” (`bliska` = klocek → model) ma drugą
// partię giętą z tymi samymi rekordami; poziom globalny z zoomu (`ustawZoom`) przełącza `visible` dwóch siatek, tryb „dawne”
// (`ustawTrybBliska`) zostawia samą skorupę przy każdym zoomie. Oba poziomy rozgrzewa `wymusInstancje`. Partia „z bliska”
// dostaje tylko rekordy z OKNA wokół kadru (prostokąt w osiach ekranu: kadr na gruncie + zapas wysokości, × 1,3) — partie
// nie mają odrzucania poza kadrem (`frustumCulled = false`), więc bez okna model „z bliska” rysowałby się dla każdego
// elementu w mieście (pomiar 2026-12-08: 1202 elementy = 10,2 mln trójkątów, +2,8 ms GPU przy 5120 × 1440).
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { scalGeometrie, utworzPartie } from '../budynki-miasta/miasto.js';
import { wczytajCcg, materialCcg } from '../budynki-miasta/ccg.js';
import { kluczPalety, wczytajTabele, MAKS_PALET } from '../budynki-miasta/material.js';
import { wczytajBliska, poziomBliska, pamiecTeksturBliska, POZIOM_BLISKA } from './bliska3D.js';

const REKORD = 8;
const CAP0 = 64;

async function wczytajModel(nazwa) {
  const baza = `/dema/budynki-miasta/modele/${nazwa}`;
  const odp = await fetch(`${baza}.json`);
  if (!odp.ok) throw new Error(`brak raportu ${baza}.json (HTTP ${odp.status})`);
  const raport = await odp.json();
  const gltf = await new GLTFLoader().loadAsync(`${baza}.glb`);
  return { raport, gltf };
}

/** Ziarno budynku 0…1 z jego id (odcień i światła okien). */
function ziarnoId(id) {
  let h = 2166136261;
  for (let k = 0; k < id.length; k++) { h ^= id.charCodeAt(k); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12;
  return (h >>> 0) / 4294967296;
}

/**
 * Wczytuje modele katalogu i buduje partie. `mat` — `utworzMaterialy({ partia: true })` (uniformy U wspólne z wieżami).
 * Zwraca { grupa, zmien(dodane, usuniete), wymusInstancje(), stats() }.
 */
export async function utworzBudynki({ mat, katalog, bliska = {}, opcjeBliska = {}, uwaga = () => {}, kurtyna = () => {} }) {
  const grupa = new THREE.Group();
  grupa.name = 'budowa: budynki';
  const nazwy = [...katalog.pierzeje.map((e) => e.klocek), ...katalog.wieze.map((w) => w.klocek), ...katalog.dzialki.map((d) => d.klocek)];
  let gotowe = 0;
  const wczytane = new Map();
  await Promise.all(nazwy.map(async (n) => {
    try {
      wczytane.set(n, n.startsWith('lz-') || n.startsWith('ccg-') ? await wczytajCcg(n) : await wczytajModel(n));
    } catch (e) { uwaga(`model ${n}: ${e?.message || e}`); }
    kurtyna(`budynki: ${++gotowe} / ${nazwy.length} modeli…`);
  }));
  // palety starego zestawu (każdy model swoimi tabelami; identyczne tabele — jedna paleta)
  const palety = [];
  const paletaDla = (raport, n) => {
    const k = kluczPalety(raport);
    let p = palety.indexOf(k);
    if (p < 0) {
      if (palety.length >= MAKS_PALET) { uwaga(`${n}: palet ponad ${MAKS_PALET} — paleta 0`); return 0; }
      p = palety.length; palety.push(k);
      wczytajTabele(mat.U, raport, p);
    }
    return p;
  };
  const partie = new Map();         // klocek → { pa, mesh, giecie, umowa, lista: Map(id → budynek), brudna }
  for (const n of nazwy) {
    const w = wczytane.get(n);
    if (!w) continue;
    const { geo, trojkaty } = scalGeometrie(w.gltf.scene);
    const lz = n.startsWith('lz-'), ccg = n.startsWith('ccg-');
    const giecie = lz;
    const material = lz || ccg ? materialCcg(mat.U, n, w.raport, w.tekstury, { partia: true, giecie }) : mat.partia;
    const bm = { od: 0, n: 0, paleta: lz || ccg ? 0 : paletaDla(w.raport, n), odSwiata: new THREE.Matrix4() };
    const pa = utworzPartie(geo, CAP0, material, `budowa ${n}${giecie ? ' (gięta)' : ''}`, bm, giecie);
    grupa.add(pa.mesh);
    partie.set(n, { pa, geo, material, bm, giecie, nazwa: n, trojkaty, lista: new Map(), brudna: false });
  }
  for (const n of nazwy) if (!partie.has(n)) uwaga(`brak modelu ${n} — jego budynki się nie pokażą`);
  // — poziom „z bliska”: druga partia gięta na elemencie (te same rekordy, widoczność z poziomu)
  const poz = { blisko: false, tryb: 'nowe', pxNaM: 0, rozgrzewka: false, wymus: null };
  /**
   * Okno rekordów partii „z bliska”: środek (x, y), osie ekranu na gruncie — w górę (fx, fy), w prawo (fy, −fx) — i półboki
   * W (w prawo), H (w górę) [m]; `tw`, `th` — przesunięcie środka, przy którym okno liczy się od nowa; null — wszystkie rekordy.
   */
  let okno = null;
  const ZAPAS_OKNA = 120;      // [m]: pół elementu (do 56 m) + wysokość × tg 40° (kamienice do ~45 m) z zapasem
  await Promise.all(Object.entries(bliska).map(async ([n, nb]) => {
    const P = partie.get(n);
    if (!P || !P.giecie) return;
    try {
      const w = await wczytajBliska(nb, opcjeBliska);
      const { geo, trojkaty } = scalGeometrie(w.gltf.scene);
      const material = materialCcg(mat.U, nb, w.raport, w.tekstury, { partia: true, giecie: true });
      const pa = utworzPartie(geo, P.pa.cap, material, `budowa ${nb} (gięta, z bliska)`, P.bm, true);
      pa.mesh.visible = false;
      grupa.add(pa.mesh);
      P.bliska = { pa, geo, material, nazwa: nb, trojkaty, raport: w.raport };
    } catch (e) { uwaga(`model z bliska ${nb}: ${e?.message || e}`); }
  }));
  /** Widoczność poziomów: skorupa albo model „z bliska” (tryb „dawne” — zawsze skorupa); rozgrzewka — oba. */
  function widocznosc() {
    const b = poz.wymus ? poz.wymus === 'bliska' : poz.blisko && poz.tryb === 'nowe';
    for (const P of partie.values()) {
      if (!P.bliska) continue;
      P.pa.mesh.visible = poz.rozgrzewka || !b;
      P.bliska.pa.mesh.visible = poz.rozgrzewka || b;
    }
  }

  function zapisz(P) {
    const pa = P.pa;
    const n = P.lista.size;
    if (n > pa.cap) {
      // większa geometria o tym samym układzie: nowa partia, jej geometria do istniejącej siatki
      let cap = pa.cap;
      while (cap < n) cap *= 2;
      const nowa = utworzPartie(P.geo, cap, P.material, pa.mesh.name, P.bm, P.giecie);
      const stara = pa.mesh.geometry;
      pa.mesh.geometry = nowa.ig;
      stara.dispose();
      pa.ig = nowa.ig; pa.dane = nowa.dane; pa.bufor = nowa.bufor; pa.cap = nowa.cap;
    }
    const d = pa.dane, rek = pa.rek;
    let k = 0;
    for (const b of P.lista.values()) {
      const o = k * rek;
      d[o] = b.x; d[o + 1] = b.y; d[o + 2] = Math.cos(b.obrot); d[o + 3] = Math.sin(b.obrot);
      d[o + 4] = ziarnoId(b.id); d[o + 5] = b.stan || 0; d[o + 6] = 1; d[o + 7] = 0;
      if (rek > REKORD) { d[o + 8] = b.luk ? b.luk.kappa : 0; d[o + 9] = b.luk ? b.luk.yF : 0; d[o + 10] = 0; d[o + 11] = 0; }
      k++;
    }
    pa.n = n;
    pa.ig.instanceCount = n;
    pa.bufor.clearUpdateRanges();
    if (n) pa.bufor.addUpdateRange(0, n * rek);
    pa.bufor.needsUpdate = true;
    if (P.bliska) zapiszBliska(P);
    P.brudna = false;
  }

  /** Te same rekordy w partii „z bliska” (pojemność jak partia skorupy). */
  function zapiszBliska(P) {
    const pa = P.pa, B = P.bliska;
    let pb = B.pa;
    if (pb.cap < pa.cap) {
      const nowa = utworzPartie(B.geo, pa.cap, B.material, pb.mesh.name, P.bm, true);
      const stara = pb.mesh.geometry;
      pb.mesh.geometry = nowa.ig;
      stara.dispose();
      pb.ig = nowa.ig; pb.dane = nowa.dane; pb.bufor = nowa.bufor; pb.cap = nowa.cap;
    }
    const rek = pa.rek;
    let k = 0;
    if (!okno) { pb.dane.set(pa.dane.subarray(0, pa.n * rek)); k = pa.n; }
    else {
      const { x, y, fx, fy, W, H } = okno, d = pa.dane, e = pb.dane;
      for (let i = 0; i < pa.n; i++) {
        const o = i * rek, dx = d[o] - x, dy = d[o + 1] - y;
        if (Math.abs(dx * fy - dy * fx) > W || Math.abs(dx * fx + dy * fy) > H) continue;
        e.set(d.subarray(o, o + rek), k * rek); k++;
      }
    }
    pb.n = k;
    pb.ig.instanceCount = k;
    pb.bufor.clearUpdateRanges();
    if (k) pb.bufor.addUpdateRange(0, k * rek);
    pb.bufor.needsUpdate = true;
  }

  /** Dokłada `dodane` i zdejmuje `usuniete` (listy budynków stanu); przepisuje tylko dotknięte partie. */
  function zmien(dodane = [], usuniete = []) {
    const t0 = performance.now();
    for (const b of usuniete) { const P = partie.get(b.klocek); if (P && P.lista.delete(b.id)) P.brudna = true; }
    for (const b of dodane) { const P = partie.get(b.klocek); if (!P) continue; P.lista.set(b.id, b); P.brudna = true; }
    let n = 0;
    for (const P of partie.values()) if (P.brudna) { zapisz(P); n++; }
    return { partie: n, ms: +(performance.now() - t0).toFixed(2) };
  }

  /**
   * Rozgrzewka: każda partia z licznikiem ≥ 2 (pipeline z instancjami — pass sceny i cienia), oba poziomy elementów
   * z modelem „z bliska” widoczne; zwraca przywrócenie (rekordy i widoczność z poziomu).
   */
  function wymusInstancje() {
    const przywroc = [];
    const wymus = (pa) => {
      const ig = pa.ig, c = ig.instanceCount;
      // rekordy zastępcze poza widokiem kamery nie są potrzebne: kompilacja nie rysuje; klatki pod kurtyną — daleko
      if (c < 2) {
        const d = pa.dane, rek = pa.rek;
        for (let k = c; k < 2; k++) { const o = k * rek; d[o] = 1e5 + k * 500; d[o + 1] = 1e5; d[o + 2] = 1; d[o + 3] = 0; }
        pa.bufor.needsUpdate = true;
      }
      ig.instanceCount = Math.max(2, c);
    };
    for (const P of partie.values()) {
      wymus(P.pa);
      if (P.bliska) wymus(P.bliska.pa);
      przywroc.push(() => { zapisz(P); });
    }
    poz.rozgrzewka = true;
    widocznosc();
    return () => { for (const f of przywroc) f(); poz.rozgrzewka = false; widocznosc(); };
  }

  /**
   * Poziom szczegółu z zoomu [px urządzenia na metr] (histereza `POZIOM_BLISKA`) i okno partii „z bliska” wokół kadru:
   * `kadr` = { x, y — punkt gruntu na środku ekranu, kurs — kierunek świata u góry ekranu [rad], pw, ph — półboki kadru na
   * gruncie w prawo i w górę ekranu [m] }. Okno liczy się od nowa, gdy środek odjedzie o ponad 30% (półboku z zapasem),
   * zmieni się kurs albo kadr urośnie lub zmaleje ponad dwa razy; zwraca, czy zmienił się poziom.
   */
  function ustawZoom(pxNaM, kadr = null) {
    poz.pxNaM = pxNaM;
    if (kadr && Number.isFinite(kadr.x + kadr.y + kadr.kurs + kadr.pw + kadr.ph)) {
      const a = kadr.pw + ZAPAS_OKNA, b = kadr.ph + ZAPAS_OKNA, fx = Math.cos(kadr.kurs), fy = Math.sin(kadr.kurs);
      let nowe = !okno || Math.abs(fx - okno.fx) + Math.abs(fy - okno.fy) > 1e-3 || a * 1.3 > okno.W || b * 1.3 > okno.H || a * 2.6 < okno.W;
      if (!nowe) {
        const dx = kadr.x - okno.x, dy = kadr.y - okno.y;
        nowe = Math.abs(dx * fy - dy * fx) > okno.tw || Math.abs(dx * fx + dy * fy) > okno.th;
      }
      if (nowe) {
        okno = { x: kadr.x, y: kadr.y, fx, fy, W: a * 1.3, H: b * 1.3, tw: a * 0.3, th: b * 0.3 };
        for (const P of partie.values()) if (P.bliska) zapiszBliska(P);
        poz.przepisaniaOkna = (poz.przepisaniaOkna || 0) + 1;
      }
    }
    const b = poziomBliska(pxNaM, poz.blisko);
    if (b === poz.blisko) return false;
    poz.blisko = b;
    widocznosc();
    return true;
  }
  /** Pomiar (zrzuty A/B przy dowolnym zoomie): 'bliska' / 'skorupa' — poziom wymuszony, null — z zoomu i trybu. */
  function wymusPoziomBliska(v) { poz.wymus = v === 'bliska' || v === 'skorupa' ? v : null; widocznosc(); return poz.wymus; }
  /** Tryb przycisku „Budynki z bliska”: 'nowe' (model z bliska od progu) albo 'dawne' (zawsze skorupa). */
  function ustawTrybBliska(tryb) {
    poz.tryb = tryb === 'dawne' ? 'dawne' : 'nowe';
    widocznosc();
    return poz.tryb;
  }

  function stats() {
    let instancje = 0, trojkaty = 0, rysunki = 0, nb = 0, tb = 0;
    for (const P of partie.values()) {
      instancje += P.pa.n;
      const zBliska = !!(P.bliska && P.bliska.pa.mesh.visible && !P.pa.mesh.visible);
      trojkaty += zBliska ? P.bliska.pa.n * P.bliska.trojkaty : P.pa.n * P.trojkaty;
      if (P.pa.n) rysunki++;
      if (P.bliska) { nb += P.bliska.pa.n; if (zBliska) tb += P.bliska.pa.n * P.bliska.trojkaty; }
    }
    const modeleBliska = [...partie.values()].filter((P) => P.bliska).map((P) => ({ klocek: P.nazwa, model: P.bliska.nazwa, trojkaty: P.bliska.trojkaty, skorupa: P.trojkaty }));
    return {
      modele: partie.size, palety: palety.length, instancje, trojkaty: Math.round(trojkaty), rysunki,
      bliska: { poziom: (poz.wymus ? poz.wymus === 'bliska' : poz.blisko && poz.tryb === 'nowe') ? 'z bliska' : 'skorupa', wymus: poz.wymus, tryb: poz.tryb, pxNaM: +poz.pxNaM.toFixed(3), prog: POZIOM_BLISKA.prog,
        histereza: POZIOM_BLISKA.histereza, instancjeWOknie: nb, trojkaty: tb, okno: okno ? { x: Math.round(okno.x), y: Math.round(okno.y), W: Math.round(okno.W), H: Math.round(okno.H) } : null,
        przepisaniaOkna: poz.przepisaniaOkna || 0, modele: modeleBliska, teksturyMb: pamiecTeksturBliska() }
    };
  }

  return { grupa, zmien, wymusInstancje, stats, partie, ustawZoom, ustawTrybBliska, wymusPoziomBliska };
}
