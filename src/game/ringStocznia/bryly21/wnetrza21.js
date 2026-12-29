// WNĘTRZA KADŁUBA MIASTA A (czyste: bez three, DOM i okna): tam, gdzie obraz ma pod pokładem puste miejsce na szybką kolej, pole nie może mieć pełnego kadłuba. Umowa: docs/nowa-gra/KONTRAKT-kolizje-ringu.md.
//
// Pole kanału zna kadłub jako pełną bryłę, i to dwa razy: wzorem (`kadlub21.js`) i w wypiekach portów, bram i doków, które stoją nad tunelami. Dlatego puste miejsca wycina się dopiero
// z gotowej odpowiedzi kanału: w środku wnętrza liczy się droga do jego ściany. Prawdziwe ściany (rury, komory, burty wykopów) dokłada zaraz potem pole toru, więc wnętrze sięga
// kilka metrów za nie, a miejsce między ścianą a kadłubem jest pustą komorą, do której nikt nie doleci.
//
//   const W = utworzWnetrza21(orbita);      // null bez toru pod miastem A (`orbita.tunelA`)
//   W.przed(Q); kanal.zbierz(Q); W.po(Q);   // Q jak w `kanal21.js`
//
// WNĘTRZA ZACHODZĄ NA SIEBIE. Droga do ściany to największa z odpowiedzi, a na styku dwóch pudełek każde mówi zero. Bez zakładki w wolnym przejściu stałaby ściana.
import { POKLAD_LEWY, PROFILE_ZJAZDU, bokZjazdu, lewaOrbity21, nachylenieZjazdu, zZjazdu } from '../lewa21.js';
import { otworyDna21 } from '../krawedziePrzerwy21.js';
import { WYRZUT_PORT } from '../../tor21/tunelA21.js';
import { utworzTrase21 } from '../../tor21/trasa21.js';
import { STOCZNIA_W } from '../../ringSzeroki/stocznia.js';
import { RODZAJ_KANALU } from './kanal21.js';

/** Przekrój toru głównego [m]: bok od miasta i od kosmosu (z wnęką za pasem +1550), dno i strop. Nad stropem zostaje sama płyta dna kanału. */
const TOR = Object.freeze({ b0: -2800, b1: 3052, z0: -4294, z1: -2710 });
/** Komora: niska tylko pod dnem kanału, wysoka od boku `nad` sięga pod pokład. */
const KOMORA = Object.freeze({ b0: -2802, b1: 5452, z0: -4294, niska: -2792, wysoka: -1008, nad: 1720 });
/** Rura zjazdu gracza i kolejki w osiach szyny: połowa szerokości, spód, wierzch. Wykop ma tę samą posadzkę, a w górę jest otwarty. */
const RURA = Object.freeze({ gracz: Object.freeze([1180, -712, 782]), kolejka: Object.freeze([252, -412, 172]) });
/** Tyle rura wchodzi w wykop za plecami i w komorę przed sobą; pod pokładem zostaje płyta; dotąd w górę sięga wnętrze wykopu; otwór w dnie kanału [m]. */
const ZAKLADKA = Object.freeze([400, 1200]), PLYTA = 38, NAD_WYKOPEM = -442, WNEKI = 88, OTWOR = Object.freeze({ pol: 1180, z0: -3700, z1: -2560 });
/** Tyle przęseł za stopą rampy portu (w stronę R01) tor ma jeszcze boczne tunele (`miejscaSieci21.js`: cztery przy rampie i dziewięć bocznych). */
const BOCZNYCH = 13, POL = 6, KRATA = 2000, PROBKA = 40;

export function utworzWnetrza21(o) { return o.przerwa && o.tunelA ? new Wnetrza21(o) : null; }

export class Wnetrza21 {
  constructor(o) {
    const K = o.krok, L = lewaOrbity21(o), T = utworzTrase21(o), stopa = WYRZUT_PORT.korona + T.sKorony - T.sRampy, P = [], R = []; this.obwod = o.obwod;
    P.push([stopa - BOCZNYCH * K, o.przerwa.od * K + 2000, TOR.b0, TOR.b1, TOR.z0, TOR.z1]);
    for (const q of otworyDna21(o).slice(3)) P.push([q.od, q.do, -OTWOR.pol, OTWOR.pol, OTWOR.z0, OTWOR.z1]);      // rampa powrotu i zjazd pustych platform; trzy pierwsze otwory zna `kadlub21.js`
    // Basen stoczni wojskowej jest otwarty od góry: dno, ściany i to, co w nim stoi, dokłada pole stoczni, więc wnętrze sięga kilka metrów za nie.
    if (o.ladRingu) { const w = STOCZNIA_W.basen, s = STOCZNIA_W.s - o.obwod * Math.round(STOCZNIA_W.s / o.obwod); P.push([s + w.od - 4, s + w.do + 4, w.b0 - 4, w.b1 - 4, w.dno - 8, 1e6]); }
    for (const q of L.odcinki) {
      const a = q.komora[0] * K, b = (q.komora[1] + 1) * K; P.push([a, b, KOMORA.b0, KOMORA.b1, KOMORA.z0, KOMORA.niska]); if (!q.stacja) P.push([a, b, KOMORA.nad, KOMORA.b1, KOMORA.z0, KOMORA.wysoka]);
      for (const [rodzaj, p, s0, os, w] of [['wykop', PROFILE_ZJAZDU[q.profil], q.szczyt, POKLAD_LEWY.szyna, RURA.gracz], ['wykopKolejki', PROFILE_ZJAZDU.kolejki, q.front, POKLAD_LEWY.kolejka, RURA.kolejka]]) { const D = L.otwory.find((d) => d.rodzaj === rodzaj && d.od === q[rodzaj][0]); R.push({ q, p, s0, od: D.od, do: D.do, bok: os, pol: (D.b1 - D.b0) / 2, dol: w[1], gora: Infinity, kres: NAD_WYKOPEM }); R.push({ ...R[R.length - 1], pol: (D.b1 - D.b0) / 2 + WNEKI, kres: POKLAD_LEWY.z - PLYTA }); }      // pod płytą burty mają jeszcze wnęki
      R.push({ q, p: PROFILE_ZJAZDU[q.profil], s0: q.szczyt, od: q.wykop[1] - ZAKLADKA[0], do: a + ZAKLADKA[1], bok: NaN, pol: RURA.gracz[0], dol: RURA.gracz[1], gora: RURA.gracz[2], kres: POKLAD_LEWY.z - PLYTA });
      R.push({ q, p: PROFILE_ZJAZDU.kolejki, s0: q.front, od: q.wykopKolejki[1] - ZAKLADKA[0], do: q.stacja ? q.stopaKolejki : a + ZAKLADKA[1], bok: POKLAD_LEWY.kolejka, pol: RURA.kolejka[0], dol: RURA.kolejka[1], gora: RURA.kolejka[2], kres: POKLAD_LEWY.z - PLYTA });
    }
    // oś rury spisana z góry: bok, wysokość i nachylenie co `PROBKA` metrów. Funkcje układu zostawiałyby w kroku fizyki po kilka pudełek na liczby.
    for (const r of R) { const n = Math.ceil((r.do - r.od) / PROBKA) + 2, A = r.os = new Float64Array(3 * n); for (let i = 0; i < n; i++) { const s = r.od + i * PROBKA; A[3 * i] = r.bok === r.bok ? r.bok : bokZjazdu(r.q, s); A[3 * i + 1] = zZjazdu(r.p, s - r.s0); A[3 * i + 2] = nachylenieZjazdu(r.p, s - r.s0); } r.L = Float64Array.of(r.od, r.do, r.pol, r.dol, r.gora, r.kres); }
    /** [luk od, do, bok od, do, z od, do] × n i rury zjazdów. */
    this.P = Float64Array.from(P.flat()); this.R = R; this.od = Math.min(...P.map((q) => q[0]), ...R.map((q) => q.od)); this.do = Math.max(...P.map((q) => q[1]), ...R.map((q) => q.do));
    const n = Math.ceil((this.do - this.od) / KRATA), kosze = Array.from({ length: n }, () => []), dodaj = (a, b, nr) => { for (let k = Math.floor((a - this.od) / KRATA); k <= Math.min(n - 1, Math.floor((b - this.od) / KRATA)); k++) kosze[k].push(nr); };
    P.forEach((q, i) => dodaj(q[0], q[1], i)); R.forEach((q, i) => dodaj(q.od, q.do, P.length + i)); this.ile = P.length;
    this.kosz = new Int32Array(n + 1); kosze.forEach((q, k) => { this.kosz[k + 1] = this.kosz[k] + q.length; }); this.spis = Int32Array.from(kosze.flat());
    /** Droga do ściany wnętrza (≤ 0: poza nim) i normalna do środka; [4] — najdalej, jak pytano; [5…7] — luk, bok, z. Tablica, bo ułamki w argumentach zostawiają śmieci na stercie. */
    this.W = new Float64Array(8);
  }

  /** Zapamiętuje, jak daleko sięga pytanie, zanim odpowie kanał. */
  przed(Q) { this.W[4] = Q[3]; }
  /** Poprawia odpowiedź kanału: w pustym miejscu nie ma kadłuba. */
  po(Q) {
    if (Q[2] > NAD_WYKOPEM) return; const W = this.W; this._droga(Q); const d = W[0]; if (!(d > 0) || d <= Q[3]) return;
    if (d >= W[4]) { Q[3] = W[4]; Q[4] = Q[5] = Q[6] = Q[7] = 0; return; } Q[3] = d; Q[4] = W[1]; Q[5] = W[2]; Q[6] = W[3]; Q[7] = RODZAJ_KANALU.kadlub;
  }
  _droga(Q) {
    const W = this.W, luk = Q[0] - this.obwod * Math.round(Q[0] / this.obwod), bok = Q[1], z = Q[2]; W[0] = 0; if (luk <= this.od || luk >= this.do) return; W[5] = luk; W[6] = bok; W[7] = z;
    const k = Math.floor((luk - this.od) / KRATA), V = this.P;
    for (let m = this.kosz[k], e = this.kosz[k + 1]; m < e; m++) {
      const nr = this.spis[m]; if (nr >= this.ile) { this._rura(this.R[nr - this.ile]); continue; }
      const i = nr * POL, a = luk - V[i], b = V[i + 1] - luk, c = bok - V[i + 2], d = V[i + 3] - bok, g = z - V[i + 4], h = V[i + 5] - z, w = Math.min(a, b, c, d, g, h); if (w <= W[0]) continue;
      W[0] = w; W[1] = w === a ? 1 : w === b ? -1 : 0; W[2] = W[1] !== 0 ? 0 : w === c ? 1 : w === d ? -1 : 0; W[3] = W[1] !== 0 || W[2] !== 0 ? 0 : w === g ? 1 : -1;
    }
  }
  _rura(r) {
    const W = this.W, L = r.L, luk = W[5], bok = W[6], z = W[7], a = luk - L[0], b = L[1] - luk, pod = L[5] - z; if (a <= W[0] || b <= W[0] || pod <= W[0]) return;
    const A = r.os, x = a / PROBKA, i = 3 * Math.floor(x), f = x - Math.floor(x), y = bok - A[i] - (A[i + 3] - A[i]) * f, c = L[2] - (y < 0 ? -y : y); if (c <= W[0]) return;
    const t = A[i + 2] + (A[i + 5] - A[i + 2]) * f, l = 1 / Math.sqrt(1 + t * t), h = (z - A[i + 1] - (A[i + 4] - A[i + 1]) * f) * l, d = h - L[3], g = L[4] - h, w = Math.min(a, b, c, d, g, pod); if (w <= W[0]) return;
    W[0] = w; W[1] = W[2] = W[3] = 0; if (w === a) W[1] = 1; else if (w === b) W[1] = -1; else if (w === c) W[2] = y > 0 ? -1 : 1; else if (w === pod) W[3] = -1; else { const zn = w === d ? 1 : -1; W[1] = -t * l * zn; W[3] = l * zn; }
  }
}
