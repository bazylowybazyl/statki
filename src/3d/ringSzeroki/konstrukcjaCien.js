// CIEŃ SŁOŃCA NA KONSTRUKCJI RINGU, liczony wprost w pikselu. Słońce leży w płaszczyźnie obręczy, więc promień z punktu biegnie w przekroju z = const:
// wystarczy sprawdzić, czy po drodze nie przechodzi przez następne żebro, pasy klamry, róg pod szyną, kolumnę albo sam ring. Ostry z bliska i z 1000 km,
// bez mapy cienia i bez rysunków. Tabele przekrojów: `src/game/ringSzeroki/konstrukcjaCien.js`.
import { If, abs, ceil, clamp, float, floor, int, max, min, mix, select, smoothstep, sqrt, step, uniformArray } from 'three/tsl';
import { Vector4 } from 'three/webgpu';
import { ILE_KLAMER, ILE_PRZESEL, KOLUMNA, ODSUNIECIE_KLAMER, PRZESEL_KLAMRY, ZEBRA_KOLEI } from '../../game/ringSzeroki/konstrukcja.js';
import { OS_ROGOW, TABELA, TABELA_ROGOW, ZEBRO_CIENIA, tabelaRogow, tabeleKlamry } from '../../game/ringSzeroki/konstrukcjaCien.js';

const wektory = (t) => Array.from({ length: t.length / 4 }, (_, i) => new Vector4(t[4 * i], t[4 * i + 1], t[4 * i + 2], t[4 * i + 3]));
/** Szerokość półcienia na metr drogi: połowa tarczy Słońca. */
const POLCIEN = .0047;

/** → funkcja ({ x, b, z — od osi żebra `i` [m]; ls, lb — Słońce wzdłuż ringu i w bok; px — piksel [m] }) → 0…1. Wołać wewnątrz `Fn`. */
export function cienKonstrukcji({ r, krok }) {
  const K = tabeleKlamry(), zewn = uniformArray(wektory(K.zewn), 'vec4').setName('konstrCienZewn'), wewn = uniformArray(wektory(K.wewn), 'vec4').setName('konstrCienWewn'), rogi = uniformArray(wektory(tabelaRogow()), 'vec4').setName('konstrCienRogi'), P = ZEBRO_CIENIA.plecy;
  // Żebro każdej klamry (numer przęsła); poza kilkoma odsuniętymi z miast stoją równo co dwadzieścia.
  const klamry = uniformArray(Array.from(ODSUNIECIE_KLAMER, (d) => new Vector4(d, 0, 0, 0)), 'vec4').setName('konstrKlamry');
  /** Żebro klamry numer `j` (może wyjść poza obwód). */
  const zebroKlamry = (j) => j.mul(PRZESEL_KLAMRY).add(klamry.element(int(j.sub(floor(j.div(ILE_KLAMER)).mul(ILE_KLAMER)).add(.5))).x);
  return ({ x, b, z, i, ls, lb, px }) => {
    const V = float(1).toVar(), zn = float(select(ls.greaterThanEqual(0), 1, -1)).toVar(), al = max(abs(ls), 1e-4).toVar(), nach = lb.div(al).toVar(), zKosmosu = float(step(-1300, b)).toVar();
    // Skrzynka w przekroju: `D` — droga do jej osi, `w` — pół szerokości, `b0`…`b1` w boku. Punkt na jej własnej ścianie cienia od niej nie dostaje.
    const skrzynka = (D, w, b0, b1) => {
      const df = D.add(w).toVar(), h0 = b.add(max(D.sub(w), 0).mul(nach)).toVar(), h1 = b.add(max(df, 0).mul(nach)).toVar(), s = px.add(max(df, 0).mul(POLCIEN)).toVar(), wlasna = step(abs(D), w.mul(1.04).add(30)).mul(step(b0.sub(420), b)).mul(step(b, b1.add(420)));
      const traf = smoothstep(s.negate(), s, min(b1.sub(min(h0, h1)), max(h0, h1).sub(b0))); V.mulAssign(traf.mul(step(0, df)).mul(wlasna.oneMinus()).oneMinus());
    };
    // Sam ring: z pleców widać Słońce znad horyzontu obręczy, od strony Ziemi dopiero, gdy stoi nad lądem.
    const wys = max(b.sub(P), 0), plecy = smoothstep(-.003, .010, lb.add(sqrt(wys.mul(2 / r)))), lad = smoothstep(0, .035, lb.negate()), wCiele = step(-152500, z).mul(step(z, 0)); V.mulAssign(mix(float(1), mix(lad, plecy, zKosmosu), wCiele));
    If(V.greaterThan(.002), () => {
      const f = x.div(krok).toVar(), n = float(select(zn.greaterThan(0), floor(f).add(1), ceil(f).sub(1))).toVar(), D = n.mul(krok).sub(x).mul(zn).toVar(), nr = i.add(n).toVar(), kl = floor(nr.div(PRZESEL_KLAMRY).add(.501)).toVar(), jestZebro = step(.5, abs(nr.sub(zebroKlamry(kl))));
      If(zKosmosu.greaterThan(.5).and(b.lessThan(P + 1700)).and(z.greaterThan(ZEBRO_CIENIA.z[0])).and(z.lessThan(ZEBRO_CIENIA.z[1])).and(jestZebro.greaterThan(.5)), () => {
        const s = px.add(D.mul(POLCIEN)).toVar(), nad = float(-1e6).toVar(); for (const [w, h] of ZEBRO_CIENIA.krawedzie) nad.assign(max(nad, float(P + h).sub(b.add(max(D.sub(w), 0).mul(nach))))); V.mulAssign(smoothstep(s.negate(), s, nad).oneMinus());
      });
      // Pasy klamry: najbliższa przed punktem w stronę Słońca, liczona od jej dalszego pasa.
      const q = clamp(z.sub(TABELA.z0).div(TABELA.krok), 0, TABELA.n - 1.001).toVar(), j = int(floor(q)).toVar(), fz = q.sub(floor(q)), A = select(zKosmosu.greaterThan(.5), zewn.element(j), wewn.element(j)).toVar(), B = select(zKosmosu.greaterThan(.5), zewn.element(j.add(1)), wewn.element(j.add(1))).toVar();
      If(A.x.lessThan(A.y).and(B.x.lessThan(B.y)), () => {
        const S = mix(A, B, fz).toVar(), k0 = floor(i.div(PRZESEL_KLAMRY).add(.501)).toVar(); for (const o of [0, 1]) { const Dk = zebroKlamry(k0.add(zn.mul(o))).sub(i).mul(krok).sub(x).mul(zn).toVar(); If(Dk.add(S.z).add(S.w).greaterThan(0), () => { skrzynka(Dk.sub(S.z), S.w, S.x, S.y); skrzynka(Dk.add(S.z), S.w, S.x, S.y); }); }
      });
      const zR = abs(z.sub(OS_ROGOW)).div(TABELA_ROGOW.krok).toVar();
      If(zKosmosu.greaterThan(.5).and(zR.lessThan(TABELA_ROGOW.n - 1.01)), () => {
        const k = int(floor(zR)).toVar(), R0 = rogi.element(k).toVar(), R1 = rogi.element(k.add(1)).toVar(), S = mix(R0, R1, zR.sub(floor(zR))).toVar();
        If(R1.x.lessThan(R1.y), () => { for (const o of [0, 1]) { const m = nr.add(zn.mul(o)).sub(ZEBRA_KOLEI.od).toVar(), kolej = step(m.sub(floor(m.div(ILE_PRZESEL).add(1e-5)).mul(ILE_PRZESEL)), ZEBRA_KOLEI.ile - .5); If(kolej.greaterThan(.5), () => { skrzynka(D.add(o * krok), S.z, S.x, S.y); }); } });
      });
      const pol2 = float((KOLUMNA.r * 1000) ** 2).sub(z.sub(KOLUMNA.z * 1000).pow2()).toVar(); If(pol2.greaterThan(1), () => { skrzynka(D, sqrt(pol2), float(KOLUMNA.korona * 1000), float(KOLUMNA.stopa * 1000)); });
    });
    return V;
  };
}
