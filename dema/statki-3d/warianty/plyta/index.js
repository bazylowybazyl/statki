// Generator statków 3D — wariant „plyta”: STANOWISKO PŁYTY PANCERZA (czysty moduł: bez three, bez DOM, działa w Node).
//
// To nie okręt — to stanowisko jednego elementu (BRIEF § 2: element po elemencie). Trzy płyty z modułu
// `gen/pancerz/plyta.js` leżą na prostej ramie z ciemnych dźwigarów, żeby było widać grubość, okap i szczelinę cienia:
//   (a) SKRZYDŁO burtowe — trapez ~150 × 85 j. z krawędzią zewnętrzną (okap, faza, listwa) i krawędzią przy rowie,
//       stopień niżej niż pozostałe płyty;
//   (b) ZĄB DZIOBU (fragment) — wierzch płaski + połać 45° wzdłuż krawędzi zewnętrznej, styk z płytą (c);
//   (c) PAS WEWNĘTRZNY — wąski pas ~180 × 55 j. między dwoma rowami (proste ściany, widać warstwy).
// Kształty i wymiary z rzutu sprite'a (0,5285 j. na piksel) i z obrazów-wzorów; między (a) i (c) rów boczny
// (spec.szerRowu), między (a) i (b) przerwa jak przed nasadą dziobu. Układ okrętu: +X dziób, +Y lewa burta.
//
// Wymiary rzutu skalują się z spec.L (wzorzec 612); wysokości i grubości idą ze specyfikacji.

import { LICO, normalizujSpec, poziomySpec } from '../../gen/kontrakt.js';
import { zetnijRogi, przytnijWielokatem, przytnijPolplaszczyzna, przytnijPasem, odsun, pudlo } from '../../gen/geom/wielokat.js';
import { pryzma } from '../../gen/geom/bryla.js';
import { stworzPisarza, scalCzesci, pudloCzesci } from '../../gen/geom/siatka.js';
import { KR, ramaObrysu } from '../../gen/pancerz/pola.js';
import { zbudujPlyte } from '../../gen/pancerz/plyta.js';

const WZORZEC_L = 612;

/**
 * Typy krawędzi po ścięciu rogów: krawędź leżąca na krawędzi wzorca dziedziczy jej typ, krawędź ścięcia — `typSciecia`.
 * @returns {{ typy: string[], indeks: number[] }}  indeks[i] — krawędź wzorca, na której leży krawędź i (−1: ścięcie)
 */
function typyPoScieciu(wzorzec, typy, sciety, typSciecia = 'zewn') {
  const wy = [], indeks = [];
  for (let i = 0; i < sciety.length; i++) {
    const a = sciety[i], b = sciety[(i + 1) % sciety.length];
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    let trafiona = -1;
    for (let j = 0; j < wzorzec.length && trafiona < 0; j++) {
      const p = wzorzec[j], q = wzorzec[(j + 1) % wzorzec.length];
      const ex = q[0] - p[0], ey = q[1] - p[1];
      const dl = Math.hypot(ex, ey);
      const odl = Math.abs((mx - p[0]) * ey - (my - p[1]) * ex) / dl;
      const rown = Math.abs((b[0] - a[0]) * ey - (b[1] - a[1]) * ex) / (dl * Math.hypot(b[0] - a[0], b[1] - a[1]));
      if (odl < 1e-6 && rown < 1e-6) trafiona = j;
    }
    wy.push(trafiona < 0 ? typSciecia : typy[trafiona]);
    indeks.push(trafiona);
  }
  return { typy: wy, indeks };
}

/**
 * @param {Partial<import('../../gen/kontrakt.js').Spec>} [specWe]
 * @returns {import('../../gen/kontrakt.js').OkretDane}
 */
export function zbudujOkret(specWe = {}) {
  const spec = normalizujSpec({ klucz: 'plyta', ...specWe });
  const poz = poziomySpec(spec);
  const s = spec.L / WZORZEC_L;
  const S = (w) => w.map((p) => [p[0] * s, p[1] * s]);
  const z1 = poz.z(1), z0 = poz.z(0);
  const rowBoczny = spec.szerRowu / s;                    // rów między skrzydłem a pasem wewnętrznym (j. wzorca)

  // ── opisy trzech płyt (j. wzorca) ───────────────────────────────────────────────────────────────────────
  const yPas0 = 6, yPas1 = 61, ySkrz = yPas0 - rowBoczny;
  const opisy = [];
  {
    // (a) skrzydło: krawędź zewnętrzna od strony −Y, krawędź przy rowie od strony pasa
    const wz = [[-155, ySkrz - 85], [-8, ySkrz - 85], [15, ySkrz], [-175, ySkrz]];
    const typy = ['zewn', 'zewn', 'row', 'zewn'];
    const ob = zetnijRogi(wz, [7, 7, 0, 0]);
    opisy.push({
      nazwa: 'skrzydlo', id: 1, obrys: S(ob), zGora: z0, poziom: 0, krawedzie: typyPoScieciu(wz, typy, ob).typy,
      uklad: { wieze: 1 },
    });
  }
  {
    // (b) ząb dziobu: krawędź zewnętrzna A → B zbiega ku dziobowi (~14° do osi), wzdłuż niej połać 45°
    const wz = [[40, -62], [165, -30], [165, yPas1], [10, yPas1], [10, 28]];
    const typy = ['zewn', 'zewn', 'row', 'styk', 'zewn'];
    const ob = zetnijRogi(wz, [6, 6, 0, 0, 0]);
    const t = typyPoScieciu(wz, typy, ob);
    opisy.push({
      nazwa: 'zab-dziobu', id: 2, obrys: S(ob), zGora: z1, poziom: 1, krawedzie: t.typy,
      polac: { krawedz: t.indeks.indexOf(0), szer: 21 * s, kat: 45 },
      // malowany ciemny pas w poprzek zęba (0,017 L) i cienka linia obok (wzor.md § 7)
      pasy: [{ nx: 1, ny: 0, d0: 112 * s, d1: 122.4 * s }, { nx: 1, ny: 0, d0: 125 * s, d1: 126.6 * s }],
      uklad: {},
    });
  }
  {
    // (c) pas wewnętrzny: między rowem bocznym a rowem osi, przy dziobie duży skos 45° i styk z zębem
    const ob = [[-170, yPas0], [-12, yPas0], [10, 28], [10, yPas1], [-170, yPas1]];
    opisy.push({
      nazwa: 'pas-wewn', id: 3, obrys: S(ob), zGora: z1, poziom: 1, krawedzie: ['row', 'row', 'styk', 'row', 'row'],
      krawedzGlowna: 0, uklad: { godlo: false },
    });
  }

  // ── płyty ───────────────────────────────────────────────────────────────────────────────────────────────
  const zbudowane = opisy.map((o) => ({ nazwa: o.nazwa, ...zbudujPlyte(o, spec) }));

  // ── rama nośna z ciemnych dźwigarów ───────────────────────────────────────────────────────────────────────
  const pisarz = stworzPisarza({ podzial: 0 });
  const oBelka = { warstwa: 'szkielet', material: 'stalCiemna', podzial: 24 };
  const zPodlogi = poz.zDno - 6;
  const wysPasa = 7 * s, szerPasa = 6 * s;
  const lica = { gora: LICO.LICO, bok: LICO.BOK, dol: LICO.WNETRZE };
  /** Belka: pryzma pod płaszczyzną wierzchu (płaską z = `gora` albo pochyłą [nx, ny, nz, d]), wysokość `wys`. */
  function belka(w2, gora, wys, faza = 0.7 * s) {
    if (!w2 || w2.length < 3) return;
    if (typeof gora === 'number') {
      pisarz.dodajBryle(pryzma(w2, gora - wys, gora, { fazaGora: faza, fazaDol: faza, lica }), oBelka);
      return;
    }
    const zW = (p) => (gora[3] - gora[0] * p[0] - gora[1] * p[1]) / gora[2];
    let zmin = Infinity, zmax = -Infinity;
    for (const p of w2) { const z = zW(p); if (z < zmin) zmin = z; if (z > zmax) zmax = z; }
    pisarz.dodajBryle(pryzma(w2, zmin - wys - 1, zmax + 1, { gora, dol: [gora[0], gora[1], gora[2], gora[3] - gora[2] * wys], lica }), oBelka);
  }
  function rama(obrys, gora) {
    const { paski, wnetrze } = ramaObrysu(obrys, obrys.map(() => KR.ZEWN), szerPasa);
    for (const p of paski) if (p) belka(p.w, gora, wysPasa, 0);
    return wnetrze ? wnetrze.w : null;
  }
  for (const b of zbudowane) {
    const pod = b.podpora;
    if (pod.obrys.length < 3) continue;
    const czesci = [];                                     // [obrys, płaszczyzna wierzchu]
    if (pod.polac) {
      const q = pod.polac;
      czesci.push([przytnijPolplaszczyzna(pod.obrys, q.nx, q.ny, q.d), pod.z]);
      czesci.push([przytnijPolplaszczyzna(pod.obrys, -q.nx, -q.ny, -q.d), q.plaszczyzna]);
    } else czesci.push([pod.obrys, pod.z]);
    const os = b.plyta.os;
    for (const [ob, gora] of czesci) {
      if (ob.length < 3) continue;
      // pas górny po obrysie i poprzecznice co ~34 j. wzdłuż osi płyty
      const srodek = rama(ob, gora);
      if (srodek) {
        let u0 = Infinity, u1 = -Infinity;
        for (const p of srodek) { const u = p[0] * os[0] + p[1] * os[1]; if (u < u0) u0 = u; if (u > u1) u1 = u; }
        const ile = Math.max(0, Math.round((u1 - u0) / (34 * s)) - 1);
        for (let i = 1; i <= ile; i++) {
          const u = u0 + ((u1 - u0) * i) / (ile + 1);
          const pas = przytnijPasem(srodek, os[0], os[1], u - 2.4 * s, u + 2.4 * s);
          belka(pas, typeof gora === 'number' ? gora - 0.6 * s : [gora[0], gora[1], gora[2], gora[3] - gora[2] * 0.6 * s], wysPasa * 0.75, 0);
        }
      }
      // słupy w narożach i pas dolny przy podłodze
      const wewn = odsun(ob, 0.5 * s);
      for (const p of wewn) {
        const zG = typeof gora === 'number' ? gora : (gora[3] - gora[0] * p[0] - gora[1] * p[1]) / gora[2];
        const slup = przytnijWielokatem([[p[0] - 3 * s, p[1] - 3 * s], [p[0] + 3 * s, p[1] - 3 * s], [p[0] + 3 * s, p[1] + 3 * s], [p[0] - 3 * s, p[1] + 3 * s]], ob);
        if (slup.length >= 3 && zG - wysPasa - 1 > zPodlogi + wysPasa) belka(slup, zG - wysPasa * 0.5, zG - wysPasa * 0.5 - zPodlogi - wysPasa * 0.5, 0);
      }
      rama(ob, zPodlogi + wysPasa);
    }
  }

  // znaczniki wolnych pól (tylko na życzenie: spec.znaczniki) — żółte ramki pól pod napis, godło i wieżę
  if (spec.znaczniki) {
    const oZn = { warstwa: 'detal', material: 'zolty', nosnik: 'pancerz' };
    for (const b of zbudowane) {
      for (const w of b.plyta.wolne) {
        const { paski } = ramaObrysu(w.obrys, w.obrys.map(() => KR.ZEWN), 0.5 * s);
        for (const p of paski) if (p) pisarz.dodajBryle(pryzma(p.w, w.srodek[2] - 0.2, w.srodek[2] + 0.15), oZn);
      }
    }
  }

  const czesci = scalCzesci([].concat(...zbudowane.map((b) => b.czesci), pisarz.czesci()));
  const semantyka = {
    masy: [], plyty: zbudowane.map((b) => b.plyta), rowy: { wezly: [], odcinki: [] }, wregi: [], gniazda: [],
    stanowisko: zbudowane.map((b) => ({ nazwa: b.nazwa, id: b.plyta.id, miary: b.miary, pudlo: pudlo(b.plyta.obrys), z: b.plyta.z })),
  };
  return { spec, bounds: pudloCzesci(czesci), czesci, semantyka };
}

export default zbudujOkret;
