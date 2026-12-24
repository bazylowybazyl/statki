// UKŁAD EKRANÓW NA CZOŁACH MIAST (moduł czysty): arkusze Bramy i Klifu z zestawu toru → jedna siatka na czoło, na materiale ciągów, i rozmiar rzędu
// taśmy dla każdego ekranu. Treść: `EKRANY_CZOL` i `TASMY_CZOL` w src/data/propagandaCiagi.js. Nic się tu nie liczy w klatce: czoło stoi w jednym
// miejscu, a napis razem z nim, dlatego nie zgłasza też pudeł rozmycia ruchu.
import { EKRANY_CZOL } from '../../data/propagandaCiagi.js';
import { Z_TORU } from '../tor21/trasa21.js';

/** Bok, w który patrzą ekrany, wzdłuż toru: Brama na tor za okrętem (+1), Klif naprzeciw okrętu (−1). */
const PRZOD = Object.freeze({ brama: 1, klif: -1 });

/**
 * `o` — orbita trasy, `arkusze` — [{ czolo, nazwa, przeslo, pos, uv, idx }] w osiach części toru (X jazda, Y kosmos, Z góra; U w metrach w stronę
 * czytania, V 0…1), `tasma` — { W, rzad }. Wynik: `ekrany` (numer = numer treści i rzędu) i `czola` z siatkami w osiach modułu ciągu: przód +Y, czyta się ku −X.
 */
export class UkladCzol {
  constructor({ o, arkusze, tasma, dane = EKRANY_CZOL }) {
    this.o = o; this.ekrany = []; this.czola = [];
    for (const [nazwa, opis] of Object.entries(dane)) {
      const lista = arkusze.filter((a) => a.czolo === nazwa && opis[a.nazwa]); if (!lista.length) continue;
      const przod = PRZOD[nazwa], s = lista[0].przeslo * o.krok, kat = o.kat - s / o.r, c = Math.cos(kat), t = Math.sin(kat), pos = [], nor = [], lico = [], tresc = [], idx = [];
      for (const a of lista) {
        const d = opis[a.nazwa], nr = this.ekrany.length, od = pos.length / 3, n = a.pos.length / 3; let u0 = Infinity, u1 = -Infinity, dol = null, gora = null;
        for (let i = 0; i < n; i++) { u0 = Math.min(u0, a.uv[2 * i]); u1 = Math.max(u1, a.uv[2 * i]); }
        // wysokość pasa z jego końca: na łuku to odległość dwóch rogów o tym samym U
        for (let i = 0; i < n; i++) if (Math.abs(a.uv[2 * i] - u0) < .5) { if (a.uv[2 * i + 1] < .5) dol = i; else gora = i; }
        const wys = Math.hypot(a.pos[3 * dol] - a.pos[3 * gora], a.pos[3 * dol + 1] - a.pos[3 * gora + 1], a.pos[3 * dol + 2] - a.pos[3 * gora + 2]), szer = u1 - u0, sr = (u0 + u1) / 2;
        // pas napisu ma wysokość rzędu taśmy; ekran dłuższy od taśmy dostaje litery rozciągnięte wszerz
        const T = wys * (d.pas[1] - d.pas[0]), pelna = szer / T * tasma.rzad, dlugosc = Math.min(tasma.W, pelna), rozciag = pelna / dlugosc;
        for (let i = 0; i < n; i++) { pos.push(-przod * a.pos[3 * i + 1], przod * a.pos[3 * i], a.pos[3 * i + 2] + Z_TORU); nor.push(0, 1, 0); lico.push(a.uv[2 * i] - sr, a.uv[2 * i + 1], wys, 1); tresc.push(0, d.kierunek ?? 1, nr, rozciag); }
        for (let i = 0; i < a.idx.length; i += 3) {
          const [p, q, r] = [a.idx[i], a.idx[i + 1], a.idx[i + 2]].map((k) => od + k), x = (k) => pos[3 * k], z = (k) => pos[3 * k + 2], w = (z(q) - z(p)) * (x(r) - x(p)) - (x(q) - x(p)) * (z(r) - z(p));      // składowa Y normalnej trójkąta
          if (w > 0) idx.push(p, q, r); else idx.push(p, r, q);
        }
        this.ekrany.push({ czolo: nazwa, nazwa: a.nazwa, d, szer, wys, T, dlugosc, rozciag, u: tasma.rzad / tasma.W / (T * rozciag) });
      }
      let bok = 0; const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity]; for (let i = 0; i < pos.length; i += 3) for (const k of [0, 1]) { lo[k] = Math.min(lo[k], pos[i + 2 * k]); hi[k] = Math.max(hi[k], pos[i + 2 * k]); }
      const sx = (lo[0] + hi[0]) / 2, sz = (lo[1] + hi[1]) / 2; for (let i = 0; i < pos.length; i += 3) bok = Math.max(bok, Math.hypot(pos[i] - sx, pos[i + 1], pos[i + 2] - sz));
      // obrót przenosi +Y modułu na kierunek patrzenia czoła: styczna ringu to (t, −c)
      const obrot = przod > 0 ? kat + Math.PI : kat; this.czola.push({ nazwa, s, x: o.r * c, y: o.r * t, obrot, nx: przod * t, ny: -przod * c, sx: sx * Math.cos(obrot), sy: sx * Math.sin(obrot), sz, promien: bok, pos, nor, lico, tresc, idx });
    }
  }
  /** Pola haseł między wieżami, w pikselach taśmy. */
  pola(W) { const w = {}; for (const e of this.ekrany) if (e.d.pola) w[e.nazwa] = e.d.pola.map((q) => q.map((u) => W / 2 + u * e.u * W)); return w; }
  /** Długości rzędów dla `zlozTasmy`; `reakcje` — rzędy z jednym hasłem w środku, wspólne dla wszystkich ekranów. */
  dlugosci(reakcje, W) { const w = {}; for (const e of this.ekrany) w[e.nazwa] = e.dlugosc; for (const r of reakcje) w[r] = W; return w; }
}
