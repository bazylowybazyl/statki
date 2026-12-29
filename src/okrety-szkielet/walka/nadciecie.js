// NADCIĘCIE CIĄGŁĄ WIĄZKĄ (użytkownik 2026-12-27 o głównej broni Aquili: „takiego Bellatora, strzelając w to samo miejsce kilka razy, powinna
// przeciąć”). Moduł czysty. Kule laserowe Terra Novy (Orbis) biją serią impulsów w jeden punkt. Dawniej każda salwa wypalała tę samą płytką
// dziurę. Teraz impulsy sumują się w ranę na danym okręcie: rozżarzona szczelina rośnie od punktu trafienia, przecina belki od najbliższej,
// a gdy przekrój straci tyle nośności, że reszta i tak by puściła, przechodzi przez niego do końca i okręt rozpada się na dwie części.
// Płaszczyzna zawiera kierunek strzału i stoi w poprzek kadłuba; przy strzale od dziobu albo rufy idzie wzdłuż.
// Kształt rany i jej obraz: `rzaz.js` (`TYP_RZAZU.NADCIECIE`).
import { POZA_FLOAT } from '../plyty/plyty.js';
import { RODZAJ } from './bronie.js';
import { RZAZOW_NA_OKRET, TYP_RZAZU, czescPlyty, odRzazu } from './rzaz.js';

export const NADCIECIE = Object.freeze({
  /** Jaka część obrażeń impulsu idzie w przecinanie belek: trzy salwy jednej kuli Orbis na przekrój Bellatora. */
  sila: 0.6,
  /** Trafienie tak blisko płaszczyzny rany i tak daleko poza jej końcem [j.] to nadal „to samo miejsce”. */
  obok: 40, dalej: 80,
  /** Najwięcej nadcięć okrętu; reszta miejsc na cięcia zostaje dla superbroni. */
  naOkret: 3,
  /** Jak szybko szczelina się wydłuża [j./s] i w ile sekund przechodzi przez resztę przekroju, gdy ten już nie trzyma. */
  tempo: 160, dokonczenie: 0.3
});

/** Czy broń nacina: seria impulsów wiązki z głębokim przebiciem (Orbis, Orbis L, Orbis Maior). */
export const nacina = (B) => !!B && B.rodzaj === RODZAJ.WIAZKA && B.salwa > 1 && B.glebokoscPrzebicia > 0;

/** Normalna płaszczyzny nadcięcia dla kierunku strzału d (oś okrętu: x). */
export function plaszczyznaNadciecia(d) {
  const a = 1 - d[0] * d[0], b = -d[0] * d[1], c = -d[0] * d[2], l = Math.sqrt(Math.max(0, a));
  if (l > 0.5) { const q = Math.sqrt(a * a + b * b + c * c) || 1; return [a / q, b / q, c / q]; }
  const q = Math.sqrt(d[0] * d[0] + d[1] * d[1]) || 1;                      // strzał wzdłuż osi: pionowa płaszczyzna, w której leży
  return [-d[1] / q, d[0] / q, 0];
}

const _p = new Float64Array(3), _d = new Float64Array(3);

/** Punkt i kierunek trafienia w P0 części, w którą weszło (przez pozę trafionej płyty; bez płyty — rama okrętu). */
function wP0(st, traf, d) {
  const o = traf.o;
  if (!(o >= 0)) { _p[0] = traf.x; _p[1] = traf.y; _p[2] = traf.z; _d[0] = d[0]; _d[1] = d[1]; _d[2] = d[2]; return; }
  const P = st.poza, b = o * POZA_FLOAT, x = traf.x - P[b + 3], y = traf.y - P[b + 7], z = traf.z - P[b + 11];
  for (let q = 0; q < 3; q++) { _p[q] = P[b + q] * x + P[b + 4 + q] * y + P[b + 8 + q] * z; _d[q] = P[b + q] * d[0] + P[b + 4 + q] * d[1] + P[b + 8 + q] * d[2]; }
}

/** Belki przecinane przez płaszczyznę, od najbliższej punktu C: { e, r (odległość w płaszczyźnie), hp } i nośność całego przekroju. */
function przekroj(ok, w, hp) {
  const sz = ok.sz, P0 = ok.model.P0, L = [];
  let S0 = 0;
  for (let e = 0; e < sz.a.length; e++) {
    const a = 3 * sz.a[e], b = 3 * sz.b[e], da = odRzazu(w, P0[a], P0[a + 1], P0[a + 2]), db = odRzazu(w, P0[b], P0[b + 1], P0[b + 2]);
    if (!hp[e] || da * db > 0 || !(w.wezly[sz.a[e]] || w.wezly[sz.b[e]] || ok.zerw[e])) continue;
    const t = da === db ? 0.5 : da / (da - db), x = P0[a] + (P0[b] - P0[a]) * t - w.C[0], y = P0[a + 1] + (P0[b + 1] - P0[a + 1]) * t - w.C[1], z = P0[a + 2] + (P0[b + 2] - P0[a + 2]) * t - w.C[2];
    S0 += hp[e];
    L.push({ e, r: Math.sqrt(x * x + y * y + z * z), hp: hp[e] });
  }
  L.sort((p, q) => p.r - q.r);
  return { L, S0 };
}

/**
 * Impuls wiązki w kadłub: rośnie rana w tym miejscu albo zaczyna się nowa. `lam` — `Lamanie`. → false, gdy okręt nie ma już miejsca na nowe
 * nadcięcie (zostaje zwykły krater).
 */
export function natnij(lam, ok, traf, B, d) {
  const p = lam.przekroje(ok), st = ok.stan, t = lam.sc.czas;
  wP0(st, traf, d);
  let n = null;
  for (const q of p.nadciecia) {
    if (q.koniec || Math.abs(odRzazu(q.w, _p[0], _p[1], _p[2])) > NADCIECIE.obok) continue;
    const x = _p[0] - q.w.C[0], y = _p[1] - q.w.C[1], z = _p[2] - q.w.C[2];
    if (Math.sqrt(x * x + y * y + z * z) < q.w.S[1] + NADCIECIE.dalej) { n = q; break; }
  }
  if (n === null) {
    if (p.nadciecia.length >= NADCIECIE.naOkret || (st.rzazy !== null && st.rzazy.lista.length >= RZAZOW_NA_OKRET)) return false;
    const N = plaszczyznaNadciecia(_d), cz = lam.czesciWezlow(ok), c = traf.o >= 0 ? Math.max(0, czescPlyty(st.M, traf.o, ok.X, cz)) : 0;
    const w = { typ: TYP_RZAZU.NADCIECIE, N: Float64Array.from(N), P: Float64Array.from(N), C: Float64Array.from(_p), S: new Float64Array([0, 0, NADCIECIE.tempo]), s0: t, r: B.promienPrzebicia || 7 };
    if (!lam.wpisz(ok, w, c, cz)) return false;
    n = { w, E: 0, i: 0, suma: 0, koniec: false, ...przekroj(ok, w, p.hp) };
    p.nadciecia.push(n);
  }
  n.E += B.obrazenia * NADCIECIE.sila;
  // belki od najbliższej; szczelina sięga tam, dokąd starczyło energii
  const m = ok.maskaCiecia, L = n.L;
  let nb = 0;
  while (n.i < L.length && (ok.zerw[L[n.i].e] || n.suma + L[n.i].hp <= n.E)) {
    const q = L[n.i++];
    if (ok.zerw[q.e]) { n.E += q.hp; n.suma += q.hp; continue; }               // zerwana wcześniej nie kosztuje
    n.suma += q.hp; m[q.e] = 1; nb++;
  }
  if (nb) { lam._zerwij(ok, nb); ok.wymusBelki = ok.liniaBrudna = ok.brylyBrudne = true; if (ok.wn) ok.wn.kadlubBrudny = true; }
  const od = n.i ? L[n.i - 1].r : 0, dalej = n.i < L.length ? L[n.i] : null, w = n.w;
  const zasieg = Math.max(w.S[1], 14, dalej === null ? od : od + (dalej.r - od) * Math.min(1, (n.E - n.suma) / dalej.hp));
  w.S[0] = Math.min(w.S[1], w.S[0] + w.S[2] * (t - w.s0)); w.s0 = t;           // dokąd doszła do tej chwili
  w.S[1] = zasieg;
  if (n.suma >= (1 - lam.prog(ok)) * n.S0) {
    // reszta przekroju już nie trzyma: wiązka przechodzi go do końca, a potem kadłub rozchodzi się po szczelinie (`Lamanie._rozetnij`)
    const R = ok.d.promien * 2.2;
    n.koniec = true;
    w.S[1] = R; w.S[2] = Math.max(NADCIECIE.tempo, (R - w.S[0]) / NADCIECIE.dokonczenie);
    lam.dotnij(ok, w, NADCIECIE.dokonczenie);
  }
  lam.wyslij(ok, w);
  return true;
}

/** Płyty całe w szczelinie znikają, gdy wiązka do nich dojdzie. */
export function wypalNadciecia(lam, ok, p) {
  for (const n of p.nadciecia) if (n.w.srodek.length) lam.wypal(ok, n.w);
}
