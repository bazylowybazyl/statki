// ============================================================
// KOMPLET OPRAW MODELU (moduł czysty: bez three i DOM): liczenie, zapis do tabeli i odczyt. Tabela `src/data/oprawyOkretow.js`
// powstaje narzędziem `node scripts/oprawy-okretow.mjs --zapisz`; podpis pilnuje, że miejsca pasują do dzisiejszego modelu.
//
// OPRAWY: { dl, szklo, reflektory: [lewy, prawy], szukacz | null, nawigacyjne: [6], podswietlenie: [od najważniejszej] }.
// ============================================================
import { wiezeModelu } from '../../okrety-szkielet/walka/gniazda.js';
import { Promienie, nawigacyjne, paraReflektorow, przeszkodyWiez, reflektorZaMysza, szkloReflektora, wyspyLamp } from './miejsca.js';
import { lampyPodswietlenia } from './podswietlenie.js';
import { POKLAD, lampyPokladu } from './poklad.js';

const NAPISY = new Set(['naklejkaTerraNova']);
export const KLASY = Object.freeze(['mostek', 'nadbudowka', 'burta', 'polac', 'napis', 'poklad']);
export const MIEJSCA_NAV = Object.freeze(['dziob', 'srodek', 'rufa']);
export const dlugoscModelu = (d) => d.obrys.x1 - d.obrys.x0;
/** Części modelu bez obrazu: wieże zastąpione modelem broni. */
export const ukryteCzesci = (d) => new Set(wiezeModelu(d).filter((w) => w.ukryjCzesc).map((w) => w.o));

/** Moc lampy ścian i burt; lampa pokładowa ma `POKLAD.moc`. */
export const MOC_PODSWIETLENIA = 24;
/** Lampy ścian i burt przeplecione pokładowymi: z daleka świeci początek listy, więc od obu rodzajów to, co najważniejsze. */
function podswietlenie(d, B, W, lampyWlasne, napisy, prob) {
  const sciany = lampyPodswietlenia(d, B, W, lampyWlasne, napisy, { prob }).map((l) => ({ ...l, tb: Math.tan(l.bok * Math.PI / 180), tg: Math.tan(l.gora * Math.PI / 180) }));
  const { lampy } = lampyPokladu(d, B, W, sciany, lampyWlasne, { mocPodswietlenia: MOC_PODSWIETLENIA }), out = [];
  for (let i = 0; i < Math.max(sciany.length, lampy.length); i += 2) out.push(...lampy.slice(i, i + 2), ...sciany.slice(i, i + 2));
  return out;
}

/** Miejsca wszystkich lamp modelu. `lampyWlasne` — światła własne modelu [{ x, y, z, r, moc }]; `grupy` — co policzyć. */
export function policzOprawy(d, lampyWlasne = [], { grupy = ['reflektory', 'szukacz', 'nawigacyjne', 'podswietlenie'], prob } = {}) {
  const ukryte = ukryteCzesci(d), B = new Promienie(d, ukryte), W = przeszkodyWiez(wiezeModelu(d)), dl = dlugoscModelu(d), G = new Set(grupy);
  const reflektory = G.has('reflektory') || G.has('szukacz') ? paraReflektorow(d, B, W) || [] : [];
  return {
    dl, szklo: szkloReflektora(dl), reflektory,
    szukacz: G.has('szukacz') ? reflektorZaMysza(d, B, W, reflektory) : null,
    nawigacyjne: G.has('nawigacyjne') ? nawigacyjne(d, B, ukryte) : [],
    podswietlenie: G.has('podswietlenie') ? podswietlenie(d, B, W, lampyWlasne, wyspyLamp(d.glb.partie, NAPISY, ukryte), prob) : []
  };
}

const z2 = (v) => +v.toFixed(2), z3 = (v) => +v.toFixed(3);

/** Oprawy → wiersze liczb (jeden wiersz na lampę). */
export function zapisOpraw(O, podpis) {
  const m = (l) => [l.obj, z2(l.x), z2(l.y), z2(l.z)], osie = (l) => [z3(l.ax), z3(l.ay), z3(l.az), z3(l.gx), z3(l.gy), z3(l.gz)];
  return {
    podpis,
    reflektory: O.reflektory.map((l) => [...m(l), z2(l.wys)]),
    szukacz: O.szukacz ? [...m(O.szukacz), z2(O.szukacz.wys), ...O.szukacz.dol] : null,
    nawigacyjne: O.nawigacyjne.map((l) => [...m(l), ...osie(l), z2(l.szklo), l.burta, MIEJSCA_NAV.indexOf(l.miejsce), l.wlasna ? 1 : 0]),
    podswietlenie: O.podswietlenie.map((l) => [...m(l), ...osie(l), z2(l.wys), +l.r.toFixed(1), z2(l.szklo), l.bok, l.gora, z3(l.nx), z3(l.ny), z3(l.nz), z2(l.gleb), KLASY.indexOf(l.klasa)])
  };
}

/** Lampa: zawsze ten sam kształt obiektu i same liczby zmiennoprzecinkowe, bo klatka czyta setki lamp. `nr` — miejsce na liście modelu. */
function lampa(t, os, wys, r, szklo, bok, gora, n, gleb, extra) {
  // osie z zaokrąglonych liczb: jednostkowe, „góra” prostopadła do osi
  const [ax, ay, az, gx, gy, gz] = os, a = Math.sqrt(ax * ax + ay * ay + az * az) || 1, X = [ax / a, ay / a, az / a], k = gx * X[0] + gy * X[1] + gz * X[2];
  const G = [gx - k * X[0], gy - k * X[1], gz - k * X[2]], g = Math.sqrt(G[0] * G[0] + G[1] * G[1] + G[2] * G[2]) || 1;
  return { obj: t[0], x: t[1], y: t[2], z: t[3], ax: X[0], ay: X[1], az: X[2], gx: G[0] / g, gy: G[1] / g, gz: G[2] / g, wys, r, szklo, bok, gora, tb: Math.tan(bok * Math.PI / 180), tg: Math.tan(gora * Math.PI / 180), nx: n[0], ny: n[1], nz: n[2], gleb, ...extra };
}

/** Wiersze tabeli → oprawy gotowe dla klatki. */
export function odczytOpraw(T, dl) {
  const szklo = szkloReflektora(dl), przod = [1, 0, 0, 0, 0, 1], bezSciany = [0, 0, 0];
  return {
    dl, szklo,
    reflektory: T.reflektory.map((t) => lampa(t, przod, t[4], 0, szklo, 0, 0, bezSciany, 0, { klasa: '', moc: 0, burta: Math.sign(t[2]) || 1, wlasna: false })),
    szukacz: T.szukacz ? { ...lampa(T.szukacz, przod, T.szukacz[4], 0, szklo, 0, 0, bezSciany, 0, { klasa: '', moc: 0, burta: 0, wlasna: false }), dol: Float64Array.from(T.szukacz.slice(5)) } : null,
    nawigacyjne: T.nawigacyjne.map((t) => lampa(t, t.slice(4, 10), 0, 0, t[10], 0, 0, bezSciany, 0, { klasa: MIEJSCA_NAV[t[12]], moc: 0, burta: t[11], wlasna: t[13] === 1 })),
    podswietlenie: T.podswietlenie.map((t) => lampa(t, t.slice(4, 10), t[10], t[11], t[12], t[13], t[14], [t[15], t[16], t[17]], t[18], { klasa: KLASY[t[19]], moc: KLASY[t[19]] === 'poklad' ? POKLAD.moc : MOC_PODSWIETLENIA, burta: Math.sign(t[2]) || 1, wlasna: false }))
  };
}
