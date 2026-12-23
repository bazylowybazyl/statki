// Obraz maszyn na powierzchni: Żniwiarze, roboty, drony i zakłady stałe. Położenia daje `src/game/planeta21/ziemiaMaszyny.js`, kadr i cień
// moduł miasta. Wszystkie bryły idą jednym rysunkiem (instancja = paczka 128 trójkątów), cienie dwoma, pył i dym jednym.
import { BufferAttribute, InstancedBufferGeometry, Mesh, StorageBufferAttribute } from 'three/webgpu';
import { storage, uniform } from 'three/tsl';
import { okolicaMaszyn, ustawWymiary } from '../../../game/planeta21/ziemiaMaszyny.js';
import { PACZKA_T } from './dane.js';
import { MAPA_MASZYN } from '../miasto/cienMiasta.js';
import { DYMY, utworzDym } from './dym3D.js';
import { materialCieniaMaszyn, materialMaszyn } from './materialMaszyn.js';

const OBIEKTOW = 2400, LISTY = [26000, 7000], ZASIEG = 15000;
/** Lampy na siatkę: [x, y, z, zasięg, r, g, b] w osiach bryły. Piece świecą na pomarańczowo, reflektory chłodno. */
const LAMPY = { glowica: [[150, 0, 88, 135, 2.1, 2.4, 2.8], [-20, 0, 130, 95, 1.7, 1.95, 2.3]], huta: [[-10, 0, 92, 74, 7, 2.7, 0.62], [110, 0, 120, 90, 1.9, 2.15, 2.5]], rampa: [[-150, 0, 58, 95, 2.4, 2.7, 3.1]], z_piec: [[0, 0, 70, 80, 6, 2.4, 0.6]], z_sklad: [[0, 0, 60, 90, 2.2, 2.5, 2.9]] };
/** Granice poziomów [m] przy 1500 px na radian: duże bryły i roboty (dalej niż ostatnia robotów nie widać). */
const STOS = [420, 1900, 7000], DUZE = [1500, 5200], MALE = [420, 2600], DRONY = [600, 6500];

function siatkaPaczek() {
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(PACZKA_T * 9), 3));
  g.instanceCount = 1;
  return g;
}

/** core — Core3D; pole — dane planety; `miasto` — `utworzMiasto`; modele — `wczytajMaszyny()`. */
export function utworzMaszyny(core, pole, miasto, modele) {
  const { plan, cien, szum, pogoda } = miasto;
  const bufor = (tab, krok, typ, nazwa) => { const a = new StorageBufferAttribute(tab, krok); return Object.assign(storage(a, typ, a.count).toReadOnly().setName(nazwa), { atrybut: a }); };
  const B = { wierzcholki: bufor(modele.wierzcholki, 1, 'uint', 'maszynyWierzcholki'), indeksy: bufor(modele.indeksy, 1, 'uint', 'maszynyIndeksy'),
    czesci: bufor(modele.czesci, 4, 'vec4', 'maszynyCzesci'), obiekty: bufor(new Float32Array(OBIEKTOW * 16), 4, 'vec4', 'maszynyObiekty') };
  const u = { sun: miasto.u.sun, wys: miasto.u.wys, swiatla: miasto.u.swiatla, czas: uniform(0) };
  const listy = LISTY.map((ile, i) => ({ wezel: bufor(new Uint32Array(ile * 2), 2, 'uvec2', 'maszynyLista' + i), geo: siatkaPaczek(), n: 0, ile }));
  const siatka = new Mesh(listy[0].geo, materialMaszyn(B, listy[0].wezel, szum, cien, u, pogoda));
  siatka.name = 'Ziemia — maszyny'; siatka.frustumCulled = false; siatka.renderOrder = 7;
  const wCieniu = new Mesh(listy[1].geo, materialCieniaMaszyn(B, listy[1].wezel, u, cien, MAPA_MASZYN));
  wCieniu.frustumCulled = wCieniu.matrixAutoUpdate = false;
  cien.kaskady[MAPA_MASZYN].scena.add(wCieniu);
  const dym = utworzDym(B, szum, cien, u, pogoda);

  // Rozstaw sekcji z prawdziwych modeli: czoło pasa wypada tuż za końcem ramion głowicy.
  const M = modele.siatki;
  const przod = 34, X = modele.opis.uklad;
  const s0 = M.glowica.max[0] - przod, s1 = s0 + X.glowica - X.huta, s2 = s0 + X.glowica - X.rampa;
  ustawWymiary({ srodki: [s0, s1, s2], ogon: s2 - M.rampa.min[0], ladowisko: Math.min(90, M.rampa.max[2]) });

  const zespoly = new Map(), stan = { zespoly: 0, obiekty: 0, paczki: 0, gotowe: false };
  let ostI = NaN, ostJ = NaN, brak = 1;
  const C = [0, 0, 0], E = [0, 0, 0], N = [0, 0, 0], Z = [0, 0, 0];

  /** `kadr` — opis klatki z miasta (osie, kamera, stożek widzenia). */
  function ustaw(kadr, czas) {
    siatka.visible = dym.siatka.visible = kadr.wys < 60000;
    if (!siatka.visible) return stan;
    u.czas.value = czas % 36000;
    const i = Math.floor(kadr.lon * plan.R * Math.cos(kadr.lat) / 900), j = Math.floor(kadr.lat * plan.R / 900);
    if (i !== ostI || j !== ostJ || brak) { ostI = i; ostJ = j; brak = okolicaMaszyn(plan, pole, kadr.lon, kadr.lat, ZASIEG, zespoly); }
    const tab = B.obiekty.atrybut.array, px = kadr.px, oko = kadr.oko, sk = kadr.gestosc / 1500, mapa = kadr.polowaCienia > 0 && kadr.srodekCienia, pol = mapa ? Math.min(2600, Math.max(900, kadr.polowaCienia)) : 0, S = [0, 0, 0];
    if (mapa) { const a = mapa[0] - px[0], b = mapa[1] - px[1], c = mapa[2] - px[2]; S[0] = kadr.E.x * a + kadr.E.y * b + kadr.E.z * c; S[1] = kadr.N.x * a + kadr.N.y * b + kadr.N.z * c; }
    let n = 0; const ile = [0, 0];
    const dodaj = (l, ob, [od, w]) => { if (ile[l] + w > LISTY[l]) return; const t = listy[l].wezel.atrybut.array; for (let q = 0, k = ile[l] * 2; q < w; q++) { t[k++] = ob; t[k++] = od + q; } ile[l] += w; };
    dym.nowaKlatka(); u.swiatla.nowaKlatka();
    for (const z of zespoly.values()) {
      const cl = Math.cos(z.lon), sl = Math.sin(z.lon), cb = Math.cos(z.lat), sb = Math.sin(z.lat), zx = -cb * cl, zy = sb, zz = cb * sl, r = plan.R + z.h;
      const lok = (cel, a, b, c) => { cel[0] = kadr.E.x * a + kadr.E.y * b + kadr.E.z * c; cel[1] = kadr.N.x * a + kadr.N.y * b + kadr.N.z * c; cel[2] = kadr.Z.x * a + kadr.Z.y * b + kadr.Z.z * c; };
      lok(C, zx * r - px[0], zy * r - px[1], zz * r - px[2]);
      if (Math.sqrt(C[0] * C[0] + C[1] * C[1]) > ZASIEG + z.promien) continue;
      lok(E, sl, 0, cl); lok(N, zy * cl - zz * 0, zz * sl - zx * cl, zx * 0 - zy * sl); lok(Z, zx, zy, zz);
      z.krok(czas);
      const os = (o, v, x) => { tab[o] = E[0] * v[0] + N[0] * v[1] + Z[0] * v[2]; tab[o + 1] = E[1] * v[0] + N[1] * v[1] + Z[1] * v[2]; tab[o + 2] = E[2] * v[0] + N[2] * v[1] + Z[2] * v[2]; tab[o + 3] = x; };
      for (const o of z.obiekty) {
        const m = M[o.siatka];
        if (!m || n >= OBIEKTOW) continue;
        const x = C[0] + E[0] * o.x + N[0] * o.y + Z[0] * o.z, y = C[1] + E[1] * o.x + N[1] * o.y + Z[1] * o.z, h = C[2] + E[2] * o.x + N[2] * o.y + Z[2] * o.z;
        const d = Math.sqrt((x - oko.x) ** 2 + (y - oko.y) ** 2 + (h - oko.z) ** 2) / sk, duzy = m.max[0] > 60, dron = o.siatka === 'dron', stos = o.siatka === 'stosy', prog = duzy ? DUZE : stos ? STOS : dron ? DRONY : MALE;
        if (!duzy && d > prog[prog.length - 1]) continue;
        const q = n++ * 16, rz = m.promien ??= Math.max(...m.max.map((a, k) => Math.max(Math.abs(a), Math.abs(m.min[k])))) * 1.45;
        tab[q] = x; tab[q + 1] = y; tab[q + 2] = h; tab[q + 3] = o.faza; os(q + 4, o.X, o.a); os(q + 8, o.Y, m.skok); os(q + 12, o.Z, 0);
        const lod = d < prog[0] ? 0 : d < prog[1] ? 1 : 2;
        if (kadr.wKadrze(x, y, h, rz)) dodaj(0, n - 1, m.poziomy[lod]);
        if (pol && Math.abs(x - S[0]) < pol + 500 && Math.abs(y - S[1]) < pol + 500) dodaj(1, n - 1, m.poziomy[1]);
        if (duzy && d < 9000) dym.zrodla(o.siatka, n - 1, d);
        if (LAMPY[o.siatka] && d < 7000) for (const l of LAMPY[o.siatka]) u.swiatla.dodaj(d, x + tab[q + 4] * l[0] + tab[q + 8] * l[1] + tab[q + 12] * l[2], y + tab[q + 5] * l[0] + tab[q + 9] * l[1] + tab[q + 13] * l[2], h + tab[q + 6] * l[0] + tab[q + 10] * l[1] + tab[q + 14] * l[2], l[3], l[4], l[5], l[6]);
      }
    }
    if (ile[1]) cien.kadruj(MAPA_MASZYN, mapa, kadr.slonce, pol); else cien.kaskady[MAPA_MASZYN].polowa = 0;
    for (let l = 0; l < 2; l++) {
      const a = listy[l].wezel.atrybut;
      listy[l].n = ile[l]; listy[l].geo.instanceCount = Math.max(1, ile[l]);
      // Pusta lista rysuje jedną zdegenerowaną paczkę: obiekt spoza zasięgu.
      if (!ile[l]) { a.array[0] = OBIEKTOW - 1; a.array[1] = 0; }
      a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(2, ile[l] * 2)); a.needsUpdate = true;
    }
    const ob = B.obiekty.atrybut; tab.fill(0, (OBIEKTOW - 1) * 16);
    ob.clearUpdateRanges(); ob.addUpdateRange(0, n * 16); ob.addUpdateRange((OBIEKTOW - 1) * 16, 16); ob.needsUpdate = true;
    siatka.visible = ile[0] > 0;
    dym.koniecKlatki(); u.swiatla.koniecKlatki();
    stan.zespoly = zespoly.size; stan.obiekty = n; stan.paczki = ile[0]; stan.gotowe = !brak;
    return stan;
  }
  return { siatki: [siatka, dym.siatka], ustaw, stan, zespoly, dymy: DYMY, wyczysc() { zespoly.clear(); ostI = ostJ = NaN; brak = 1; } };
}
