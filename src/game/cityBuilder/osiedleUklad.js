// City builder — OSIEDLA, UKŁAD: szkielet dróg wewnętrznych strefy i budynki ustawione wzdłuż nich. Czysty JS, bez three, DOM i Math.random.
//
// SZKIELET zależy tylko od kształtu strefy i jej ulic, nigdy od poziomu ani od budynków, więc osiedle rośnie, a drogi zostają:
//  - WJAZD: przerwa w pierwszym rzędzie co ok. 200 m i prosta droga w głąb,
//  - DROGA GŁÓWNA osiedla: równolegle do ulicy, zaraz za pierwszym rzędem (garaże pierwszego rzędu są od jej strony),
//  - DROGA TYLNA: druga równoległa w głębi, gdy za nią mieści się jeszcze rząd domów,
//  - koniec drogi: pętla łącząca obie drogi albo PLAC MANEWROWY,
//  - ZAUŁEK między rzędami domów jest tylko w niskiej zabudowie; gdy na jego miejscu staje kwartał, znika.
// PRZEMYSŁ ma własny szkielet, grzebień prostych dróg od ulicy w głąb (`osiedlePrzemysl.js`).
//
// BUDYNKI stoją frontem na „liniach zabudowy”: brzeg ulicy, obie strony dróg. Dlatego każdy ma dojazd z definicji. Miejsce wzdłuż linii
// sprawdza się próbkami, a duże budynki rozkłada programowanie dynamiczne (największe pokrycie ziemi).
import { biegiFrontu, liniaZabudowy, ZABUDOWA_LUKOW } from '../cityPlan/zabudowaLukow.js';
import { parametryPoziomu } from '../cityPlan/poziomyZabudowy.js';
import { odlKsztaltu } from '../cityPlan/ksztalty.js';
import { KATALOG_BUDOWY, GLEBOKIE_TN, PIERZEJE_TN, PROGRAMY_TN, RZAD_PG, PIERZEJE_HANDLU_TN, GLEBOKIE_HANDLU_TN, PROGRAMY_HANDLU_TN } from './katalogBudowy.js';
import { Teren, Linia, Zajete, BRZEG, blisko, zaokraglona, biegiLinii, przyLinii, naCieciwie, wygietyElement, rzutBudynku, prostokat4, ramka4, rozdzielone, korytarz, h01, r2 } from './osiedleGeometria.js';
import { szkieletPrzemyslu, zabudujPrzemysl } from './osiedlePrzemysl.js';
import { siecOsiedla, wPoblizu } from './drogiOsiedli.js';

const z = Object.freeze;
const droga = (os, jezdnia, chodnik) => z({ os, jezdnia, chodnik, pol: jezdnia / 2 + chodnik });
/**
 * WYMIARY [m]. `os` — głębokość osi drogi od krawędzi chodnika ulicy, `linia2` — front zabudowy za drogą główną, `rzad` — głębokość rzędu
 * domów. Suma domyka się do 156 m, czyli sześciu komórek: rząd 23,2 · zieleń 2,8 · droga 10 · trzy rzędy z zaułkiem albo kwartał 78 ·
 * droga 9 · rząd. Droga główna zaczyna się w drugim rzędzie komórek (`BRZEG`): gdy gracz zamaluje pierwszy rząd inną strefą, biegnie dalej.
 */
export const DROGI_OSIEDLA = z({
  osiedle: z({ przod: 24.1, rzad: 23.2, glowna: droga(BRZEG.osiedle + 5, 5.5, 2.25), linia2: BRZEG.osiedle + 10.6, zaulek: droga(93.3, 5, 1.5), tylna: droga(125.9, 5.5, 1.85), wjazd: droga(0, 5.5, 2.25), zawrotka: 7.5 }),
  przemysl: z({ przod: 54.4, rzad: 54.4, glowna: droga(BRZEG.przemysl + 15, 8, 3), linia2: BRZEG.przemysl + 22.4, wjazd: droga(0, 8, 3) })
});
/**
 * Zasady szkieletu [m]: odstęp wjazdów, najdłuższe ramię bez wjazdu, promienie zakrętów, odstępy budynków. Odstęp 243 m mieści między drogami
 * dwa najdłuższe bloki poziomu 4 (po 112,1 m), dlatego takie przęsło dostaje premię: bez niego wchodził jeden i osiedle traciło trzecią część mieszkań.
 * BIURA mają wjazdy prawie dwa razy gęściej (najdalej co 141 m): w pełnej strefie pracuje do 23 tys. osób, a jedna brama przepuszcza ok. 20 aut
 * na minutę. Szkielet nie zna poziomu, więc odstęp jest taki sam od początku. Przy 123 m ubywało biurom 8% miejsc pracy.
 */
export const SZKIELET = z({ odstepWjazdow: 243, przeslo: 241.5, premiaPrzesla: 3200, odstepBiur: 141, ramieBiur: 120, premiaWylotu: 6000, odstepWylotow: 200, ramie: 168, wjazdOdNaroza: 26, krok: 3, zakret: 9, naroze: 13, odDrogi: 1.6, miedzy: 4.4, koniecMaks: 44, slepy: 24 });
const S = SZKIELET;
/**
 * WERSJA UKŁADU w kluczu strefy (`dopisekDrog` w `drogiOsiedli.js`). Zmieniasz szkielet albo ustawianie budynków? Podnieś ją: osiedla z zapisów
 * gracza przejdą na nowy układ zwykłą przebudową. Bez tego domy ze starego układu zastawiają nowe drogi i wjazdy.
 */
export const WERSJA_UKLADU = 1;

// ------------------------------------------------------------------------------------------------ szkielet

const pamiec = new WeakMap();
/** Szkielet dróg strefy { ksztalt, front, typ, odsun?, bramyPrzed?, przedStrefa?, skrzyzowania? } (pamięć po kształcie): { T, W, drogi, wjazdy, zawrotki, A, B }. */
export function szkieletOsiedla(strefa) {
  if (strefa.pelna) return szkieletOsiedla(strefa.pelna);         // strefa z budowlą: drogi takie jak przed jej postawieniem
  const rodz = strefa.typ === 'przemyslowa' ? 'przemysl' : 'osiedle', kl = `${rodz}${strefa.typ === 'biurowa' ? '-biura' : ''}${strefa.odsun || strefa.bramyPrzed || strefa.przedStrefa || strefa.skrzyzowania ? JSON.stringify([strefa.odsun, strefa.bramyPrzed, strefa.przedStrefa, strefa.skrzyzowania]) : ''}`;
  let m = pamiec.get(strefa.ksztalt);
  if (!m) pamiec.set(strefa.ksztalt, m = {});
  if (!m[kl]) { const T = new Teren(strefa); m[kl] = zbudujSzkielet(strefa, T, wymiary(rodz, T, strefa.typ)); }
  return m[kl];
}
/** W biurach zaułek i droga tylna leżą o 0,8 m bliżej ulicy: za drogą staje rząd biurowców głębokich na 25,7 m (domy mają 23,2 m). */
const GLAB_BIUR = z({ zaulek: droga(92.5, 5, 1.5), tylna: droga(125.1, 5.5, 1.85) });
/** Wymiary strefy: droga główna cofnięta, gdy rzędy komórek są rozciągnięte. */
function wymiary(rodz, T, typ) {
  const W = typ === 'biurowa' ? { ...DROGI_OSIEDLA[rodz], ...GLAB_BIUR } : DROGI_OSIEDLA[rodz], o = T.przesun;
  return o < 0.1 ? W : { ...W, glowna: { ...W.glowna, os: W.glowna.os + o }, linia2: W.linia2 + o };
}

const wGlab = (L, s) => { const k = L.kier(s); return [-k[1], k[0]]; };

function zbudujSzkielet(strefa, T, W) {
  const G = W.glowna;
  const Sz = { T, W, drogi: [], wjazdy: [], zawrotki: [], A: [], B: [], Z: [], konceA: [] };
  if (!W.tylna) { szkieletPrzemyslu(Sz, strefa); return Sz; }
  const osieA = T.linie(G.os, [G.pol - 0.15, G.pol], 24);
  if (!osieA.length) return Sz;
  // droga tylna tylko tam, gdzie za nią mieści się rząd domów
  const osieB = T.linie(W.tylna.os, [W.tylna.pol, W.tylna.pol], 40).filter((L) => {
    let ile = 0, naj = 0;
    for (let s = 1; s < L.L; s += 3) { const p = L.obok(s, W.tylna.pol + 0.4), q = L.obok(s, W.tylna.pol + 0.4 + W.rzad); ile = T.w(p[0], p[1]) && T.w(q[0], q[1]) ? ile + 3 : 0; naj = Math.max(naj, ile); }
    return naj >= 30;
  });
  const gleboko = W.tylna.os;
  /** Czy z drogi głównej w miejscu `s` idzie się prosto do głębokości `t` i po drodze wciąż ta sama ulica jest najbliżej. */
  const wprost = (A, s, t) => {
    const p = A.punkt(s), n = wGlab(A, s);
    for (const f of [0.35, 0.7, 1]) { const d = G.os + (t - G.os) * f; if (Math.abs(T.gleb(p[0] + n[0] * (d - G.os), p[1] + n[1] * (d - G.os)) - d) > 0.4) return false; }
    return true;
  };
  /** Czy z drogi głównej w miejscu `s` da się poprowadzić drogę prosto w głąb do głębokości `t`. */
  const prosto = (A, s, t) => wprost(A, s, t) && T.zawiera(korytarz(A.punkt(s), wGlab(A, s), G.os, G.os, t, W.wjazd.pol));
  /**
   * Czy w miejscu `s` może być wjazd z ulicy: 0 — nie, 1 — po własnej ziemi, 2 — przez ziemię przed strefą (pierwszy rząd zajmuje inna
   * strefa, na przykład sklepy przed mieszkaniami, i zostawi tam przerwę). Droga omija budowle osobne (`przedStrefa`).
   */
  const brama = (A, s, r = 70) => {
    if (Math.abs(A.krzywizna(Math.max(0, s - 9), Math.min(A.L, s + 9))) >= 1 / r) return 0;
    const p = A.punkt(s), n = wGlab(A, s), o = T.strona(p[0], p[1]), bz = G.os - G.pol;
    // nie na zakręcie samej ulicy: auto musiałoby zawracać prawie w miejscu
    if (r > 30 && !T.prostaUlica(p[0] + n[0] * (o.ulica - G.os), p[1] + n[1] * (o.ulica - G.os))) return 0;
    if (!T.zawiera(korytarz(p, n, G.os, bz + 0.15, G.os, W.wjazd.pol)) || !wprost(A, s, o.ulica + 0.05) || Math.abs(T.odChodnika(p[0] + n[0] * (o.ulica - G.os), p[1] + n[1] * (o.ulica - G.os))) > 0.4) return 0;
    if (T.zawiera(korytarz(p, n, G.os, o.ulica + 0.05, G.os, W.wjazd.pol))) return 1;
    const q = korytarz(p, n, G.os, o.ulica, bz, W.wjazd.pol + S.odDrogi);
    return strefa.przedStrefa?.some((r1) => !rozdzielone(q, r1, 0)) ? 0 : 2;
  };

  /** Wjazd w miejscu `s` wypadłby przy skrzyżowaniu (auta stoją tam w kolejce, a przez jezdnię idzie przejście). */
  const przySkrzyzowaniu = (A, s) => { const p = A.punkt(s), n = wGlab(A, s), m = T.strona(p[0], p[1]).ulica - G.os; return blisko(strefa.skrzyzowania, p[0] + n[0] * m, p[1] + n[1] * m); };

  osieA.forEach((A0) => {
    let A = A0;
    // KOŃCE otwartej drogi: pętla do drogi tylnej, brama na końcu (strefa płytka) albo plac manewrowy
    const konce = [null, null];
    if (!A.zamknieta) {
      for (const k of [0, 1]) {
        for (let u = 0; u <= Math.min(S.koniecMaks, A.L * 0.3) && !konce[k]; u += 2) {
          const s = k ? A.L - u : u;
          if (prosto(A, s, gleboko)) { const p = A.punkt(s), n = wGlab(A, s), q = [p[0] + n[0] * (gleboko - G.os), p[1] + n[1] * (gleboko - G.os)]; if (osieB.some((B) => B.rzut(q[0], q[1]).d < 0.6)) konce[k] = { typ: 'petla', s }; }
          else if (u <= 8 && A.L > 90 && !osieB.length && brama(A, s) && !przySkrzyzowaniu(A, s)) konce[k] = { typ: 'brama', s };
        }
      }
      if (konce[0] && konce[1] && konce[1].s - konce[0].s < 70) konce[konce[0].typ === 'petla' ? 1 : 0] = null;
      const s0 = konce[0] ? konce[0].s : 0, s1 = konce[1] ? konce[1].s : A.L;
      if (s0 > 0 || s1 < A.L) { A = new Linia(A.wytnij(s0, s1)); for (const k of konce) if (k) k.s -= s0; }
    }
    // WJAZDY: osobno na każdym prostym biegu (od naroża do naroża), od najdłuższego
    const zaj = new Zajete(64), biegi = biegiLinii(A), nowe = [];
    biegi.forEach(([a, b], i) => {
      const konA = !A.zamknieta && a < 0.01 ? konce[0] : null, konB = !A.zamknieta && b > A.L - 0.01 ? konce[1] : null;
      const wolno = i > 0 && b - a < 200 && nowe.length > 0;
      for (const s of miejscaWjazdow(T, W, A, a, b, { poczatekBrama: konA?.typ === 'brama', koniecBrama: konB?.typ === 'brama', bezWjazdu: wolno, brama, przySkrzyzowaniu, prosto, gleboko: osieB.length ? gleboko : 0, zaj, inne: [...Sz.wjazdy, ...nowe.map((w) => ({ p: A.punkt(w.s), n: wGlab(A, w.s), koniec: null }))], przed: strefa.bramyPrzed || [], geste: strefa.typ === 'biurowa' })) nowe.push({ s, brama: true });
    });
    for (const k of konce) if (k) nowe.push({ s: k.s, brama: k.typ === 'brama', koniec: k.typ });
    if (!nowe.some((w) => w.brama)) {
      // kręta ulica: pojedynczy wjazd, gdzie się da, najbliżej środka; droga bez wjazdu nie powstaje
      let naj = Infinity, s0 = 0;
      for (let s = 6; s < A.L - 6; s += 2) { const v = Math.abs(s - A.L / 2) + (przySkrzyzowaniu(A, s) ? 1e4 : 0); if (v < naj && brama(A, s, 22)) { naj = v; s0 = s; } }
      if (naj === Infinity) return;
      nowe.push({ s: s0, brama: true });
    }
    nowe.sort((p, q) => A.norm(p.s) - A.norm(q.s));
    const nr = Sz.A.length;
    Sz.A.push(A);
    for (const w of nowe) {
      const s = A.norm(w.s), p = A.punkt(s), n = wGlab(A, s);
      const o = T.strona(p[0], p[1]);
      Sz.wjazdy.push({ nrA: nr, s, p, n, u: o.ulica, przejazd: w.brama && brama(A, s, 22) === 2, brama: w.brama, koniec: w.koniec || null, doTylnej: (w.koniec === 'petla' || !w.koniec) && osieB.length > 0 && prosto(A, s, gleboko) && osieB.some((B) => B.rzut(p[0] + n[0] * (gleboko - G.os), p[1] + n[1] * (gleboko - G.os)).d < 0.6) });
    }
    Sz.konceA.push(A.zamknieta ? null : konce);
  });
  drogiSzkieletu(Sz, osieB);
  return Sz;
}

/** Ile metrów wzdłuż drogi brakuje od punktu `p` (kierunek w głąb `m`) do wjazdu `w` = [x, y, nx, ny] innej strefy; Infinity, gdy to inna ulica. */
const bokiem = (w, p, m) => { const dx = w[0] - p[0], dy = w[1] - p[1]; return w[2] * m[0] + w[3] * m[1] < 0.98 || Math.abs(dx * m[0] + dy * m[1]) > 260 ? Infinity : dx * m[1] - dy * m[0]; };

/** Jak `bokiem`, dla wjazdu szkieletu `w` z przeciwnej strony osiedla; Infinity, gdy nie leży naprzeciw. */
const naprzeciw = (w, p, m) => { const dx = w.p[0] - p[0], dy = w.p[1] - p[1]; return w.koniec || w.n[0] * m[0] + w.n[1] * m[1] > -0.98 || dx * m[0] + dy * m[1] < 0 ? Infinity : dx * m[1] - dy * m[0]; };
const odstepCzolowy = (w, p, m) => (w.p[0] - p[0]) * m[0] + (w.p[1] - p[1]) * m[1];

/** Miejsca wjazdów na biegu [a, b] drogi głównej: tak, żeby między nimi zmieściły się całe kwartały (sloty 104, 78 i 52 m). */
function miejscaWjazdow(T, W, A, a, b, o) {
  const d = S.krok, n = Math.floor((b - a) / d), glOk = W.linia2 - W.glowna.os;
  if (n < 4) return [];
  const sloty = [[103.7, 77.7], [77.7, 77.7], [77.7, 51.7], [51.7, 51.7]], pomocA = new Linia(A.P, A.zamknieta);
  const kwadrat = (s, w, g) => naCieciwie({ punkt: (t) => pomocA.obok(t, glOk) }, s, { dl: w, gl: g });
  const ok = sloty.map(([w, g]) => { const t = new Uint8Array(n + 1); for (let i = 0; i <= n; i++) { const s = a + i * d; if (s + w > b + 0.01) continue; const q = kwadrat(s, w, g); if (q && T.zawiera(q.q) && !o.zaj.trafia(q.q, 1)) t[i] = 1; } return t; });
  const wart = sloty.map(([w, g]) => (g < 60 ? w * (g + W.rzad) * 0.86 : w * g));
  // ray[i] — czy w miejscu i może stać oś wjazdu (2 — da się dojść nią do drogi tylnej)
  const ray = new Uint8Array(n + 1);
  const cudza = new Uint8Array(n + 1);
  for (let i = 0; i <= n; i++) { const s = a + i * d, br = s - a < S.wjazdOdNaroza || b - s < S.wjazdOdNaroza ? 0 : o.brama(A, s); if (!br) continue; cudza[i] = br === 2 ? 1 : 0; ray[i] = o.gleboko && o.prosto(A, s, o.gleboko) ? 2 : 1; }
  const premia = (i) => {
    let v = -1300 - (o.gleboko && ray[i] < 2 ? 1500 : 0) - (cudza[i] ? 2000 : 0) - (o.przySkrzyzowaniu(A, a + i * d) ? 9000 : 0);
    const s = a + i * d, p = A.punkt(s), m = wGlab(A, s);
    // naprzeciw wjazdu z drugiej ulicy: droga idzie wtedy na wylot, więc każdy dom ma wyjazd na obie ulice
    for (const w of o.inne) if (Math.abs(naprzeciw(w, p, m)) < 1.6 && T.zawiera(korytarz(p, m, 0, 0, odstepCzolowy(w, p, m), W.wjazd.pol))) { v += S.premiaWylotu; break; }
    // strefa za inną strefą: najlepiej tam, gdzie tamta ma już wjazd (wspólna droga), a nigdy tuż obok
    for (const w of o.przed) { const b = Math.abs(bokiem(w, p, m)); if (b < 1.6) v += 6000; else if (b < 24) v -= 9000; }
    return v;
  };
  const prem = new Float64Array(n + 1);
  for (let i = 0; i <= n; i++) if (ray[i]) prem[i] = premia(i);
  const odstep = o.geste ? S.odstepBiur : S.odstepWjazdow, polW = Math.ceil((W.wjazd.pol + S.odDrogi) / d), M = Math.floor(odstep / d), ram = Math.floor((odstep - (o.geste ? S.ramieBiur : S.ramie)) / d);
  const adv = sloty.map(([w]) => Math.ceil((w + S.miedzy) / d));
  // f[i][m][u]: najwięcej od miejsca i, gdy ostatni wjazd był m kroków temu, u — czy jakiś już jest
  const R = M + 1, f = new Float64Array((n + 2) * R * 2).fill(-Infinity), co = new Int8Array((n + 2) * R * 2), K = (i, m, u) => (i * R + m) * 2 + u;
  const maksKon = o.koniecBrama ? M : M - ram;
  for (let m = 0; m <= M; m++) for (const u of [0, 1]) f[K(n, m, u)] = m <= maksKon && (u || o.bezWjazdu || o.koniecBrama) ? 0 : -1e7 - 200 * m;
  for (let i = n - 1; i >= 0; i--) for (let m = 0; m <= M; m++) for (const u of [0, 1]) {
    let v = m < M ? f[K(i + 1, m + 1, u)] : -1e7 + f[K(i + 1, M, u)], c = -1;
    for (let t = 0; t < sloty.length; t++) if (ok[t][i]) { const j = Math.min(n, i + adv[t]), m2 = m + j - i; if (m2 > M) continue; const w = wart[t] + f[K(j, m2, u)]; if (w > v + 1e-6) { v = w; c = t; } }
    if (ray[i + polW]) { const j = Math.min(n, i + 2 * polW), w = prem[i + polW] + (u && !o.geste && m * d >= S.przeslo && m * d <= S.odstepWjazdow ? S.premiaPrzesla : 0) + f[K(j, Math.min(M, j - i), 1)]; if (w > v + 1e-6) { v = w; c = 100; } }
    f[K(i, m, u)] = v; co[K(i, m, u)] = c;
  }
  const out = [];
  for (let i = 0, m = o.poczatekBrama ? 0 : ram, u = o.poczatekBrama ? 1 : 0; i < n;) {
    const c = co[K(i, m, u)];
    if (c === 100) {
      let s = a + (i + polW) * d;
      const p = A.punkt(s), m1 = wGlab(A, s), q = [...o.przed.map((w) => bokiem(w, p, m1)), ...o.inne.map((w) => naprzeciw(w, p, m1))].find((v) => Math.abs(v) < 1.8 && o.brama(A, s + v));
      if (q !== undefined) s += q;
      out.push(s); const j = Math.min(n, i + 2 * polW); m = Math.min(M, j - i); i = j; u = 1; } else if (c >= 0) { const q = kwadrat(a + i * d, ...sloty[c]); o.zaj.dodaj(q.q); const j = Math.min(n, i + adv[c]); m = Math.min(M, m + j - i); i = j; } else { i++; m = Math.min(M, m + 1); }
  }
  return out;
}

/**
 * Drogi jako łamane: { id, rodzaj, L, jezdnia, chodnik, pol, kiedy }. `kiedy` — null: zawsze; 'rzedy': tylko w niskiej zabudowie (zaułek).
 * Naroża pętli i bram na końcu drogi są łukami, ślepe końce dostają plac manewrowy.
 */
function drogiSzkieletu(Sz, osieB) {
  const { W, T } = Sz, G = W.glowna, N = S.naroze;
  const dodaj = (rodzaj, L, w, wiecej = {}) => { const o = { id: Sz.drogi.length, rodzaj, L, jezdnia: w.jezdnia, chodnik: w.chodnik, pol: w.pol, kiedy: null, ...wiecej }; Sz.drogi.push(o); return o; };
  const naWjezdzie = (w, d) => [w.p[0] + w.n[0] * (d - G.os), w.p[1] + w.n[1] * (d - G.os)];
  // droga tylna i zaułek: tylko kawałki, do których dochodzi wjazd albo pętla
  const rownolegla = (rodzaj, w, osie, wiecej) => {
    const out = [];
    for (const B of osie) {
      const przec = [];
      for (const r of Sz.wjazdy) { if (rodzaj === 'tylna' && !r.doTylnej) continue; const p = naWjezdzie(r, w.os), q = B.rzut(p[0], p[1]); if (q.d < 0.6 && (rodzaj === 'tylna' || r.doTylnej || dojdzie(Sz, r, w))) przec.push({ s: q.s, r }); }
      if (!przec.length) continue;
      przec.sort((p, q) => p.s - q.s);
      let s0 = 0, s1 = B.L;
      const pierwsza = przec[0], ost = przec[przec.length - 1], zwin = rodzaj === 'tylna' ? N : 0;
      if (!B.zamknieta) {
        if (pierwsza.r.koniec === 'petla') s0 = pierwsza.s + zwin; else s0 = zakonczenie(Sz, B, 0, pierwsza.s, w, 0);
        if (ost.r.koniec === 'petla' && przec.length > 1) s1 = ost.s - zwin; else s1 = zakonczenie(Sz, B, 1, B.L - ost.s, w, 0);
      }
      if (s1 - s0 < 12) continue;
      if (rodzaj === 'tylna') for (const q of [pierwsza, ost]) if (q.r.koniec === 'petla' && !q.r.B) q.r.B = [B, q.s, q === pierwsza ? 1 : -1];
      out.push(dodaj(rodzaj, zaokraglona(B.zamknieta ? B : new Linia(B.wytnij(s0, s1)), S.zakret), w, wiecej));
    }
    return out;
  };
  Sz.B = rownolegla('tylna', W.tylna, osieB);
  for (const w of Sz.wjazdy) if (w.koniec === 'petla' && !w.B) { w.odpada = true; Sz.konceA[w.nrA] = Sz.konceA[w.nrA].map((k) => (k && k.typ === 'petla' && Math.abs(k.s - w.s) < 1 ? null : k)); }
  Sz.wjazdy = Sz.wjazdy.filter((w) => !w.odpada);
  Sz.A.forEach((A, nr) => {
    const kon = Sz.konceA[nr], wj = Sz.wjazdy.filter((w) => w.nrA === nr);
    let s0 = 0, s1 = A.L;
    if (kon) for (const k of [0, 1]) {
      const naj = wj.length ? (k ? A.L - Math.max(...wj.map((w) => w.s)) : Math.min(...wj.map((w) => w.s))) : A.L;
      const q = kon[k] ? (k ? A.L - N : N) : zakonczenie(Sz, A, k, naj, G, W.przod + 0.3);
      if (k) s1 = q; else s0 = q;
    }
    dodaj('glowna', zaokraglona(s0 > 0 || s1 < A.L ? new Linia(A.wytnij(s0, s1)) : A, S.zakret), G, { nrA: nr });
  });
  { const ile = Sz.zawrotki.length; Sz.Z = rownolegla('zaulek', W.zaulek, T.linie(W.zaulek.os, [W.zaulek.pol, W.zaulek.pol], 30), { kiedy: 'rzedy' }); for (let i = ile; i < Sz.zawrotki.length; i++) Sz.zawrotki[i].kiedy = 'rzedy'; }
  // wjazdy: od ulicy do ostatniej drogi, do której dochodzą
  const tr = (w, l, os) => l.some((o) => { const p = naWjezdzie(w, os); return o.L.rzut(p[0], p[1]).d < (w.koniec ? N + 1 : 0.6); });
  for (const w of Sz.wjazdy) w.doTylnej = w.doTylnej && Sz.B.length > 0 && tr(w, Sz.B, W.tylna.os);
  // NA WYLOT: dwa wjazdy naprzeciw siebie, z równoległych ulic, spotykają się na końcu drugiego. Każdy dom ma wtedy wyjazd na obie ulice, a pieszy
  // przechodzi przez środek osiedla. Gęste wjazdy biur nie idą na wylot wszystkie, bo zabrałyby domy w głębi.
  const koniecDrogi = (w) => (w.doTylnej ? W.tylna.os : G.os), wyloty = [];
  Sz.wjazdy.forEach((w, i) => {
    if (w.koniec || w.wylot || wyloty.some((q) => Math.abs(q.n[0] * w.n[0] + q.n[1] * w.n[1]) > 0.98 && Math.abs((q.p[0] - w.p[0]) * w.n[1] - (q.p[1] - w.p[1]) * w.n[0]) < S.odstepWylotow && Math.abs((q.p[0] - w.p[0]) * w.n[0] + (q.p[1] - w.p[1]) * w.n[1]) < 300)) return;
    for (const v of Sz.wjazdy.slice(i + 1)) {
      if (v.koniec || v.wylot || Math.abs(naprzeciw(v, w.p, w.n)) > 0.3) continue;
      const D = odstepCzolowy(v, w.p, w.n), od = koniecDrogi(w), dokad = 2 * G.os + D - koniecDrogi(v);
      if (dokad < od || !T.zawiera(korytarz(w.p, w.n, G.os, od, dokad, W.wjazd.pol))) continue;
      w.wylot = dokad; v.wylot = koniecDrogi(v); wyloty.push(w);
      break;
    }
  });
  for (const w of Sz.wjazdy) {
    const A = Sz.A[w.nrA];
    const zA = (k) => { const s = w.s < A.L / 2 ? k : A.L - k; return A.punkt(s); };
    if (w.koniec === 'petla') {
      // pętla: od drogi głównej łukiem w głąb i łukiem w drogę tylną
      const P = [zA(N), zA(0), naWjezdzie(w, W.tylna.os)];
      P.push(w.B[0].punkt(w.B[1] + w.B[2] * N));
      w.droga = dodaj('petla', zaokraglona(new Linia(P), S.zakret), W.tylna, { wjazd: w }).id;
      continue;
    }
    if (w.koniec === 'brama') { w.droga = dodaj('wjazd', zaokraglona(new Linia([naWjezdzie(w, w.u), zA(0), zA(N)]), S.zakret), W.wjazd, { wjazd: w, zUlicy: true, od: w.u, do: G.os }).id; continue; }
    const dokad = w.wylot || koniecDrogi(w);
    w.droga = dodaj('wjazd', new Linia([naWjezdzie(w, w.u), naWjezdzie(w, dokad)]), W.wjazd, { wjazd: w, zUlicy: true, od: w.u, do: dokad }).id;
    if (!w.doTylnej && dokad < W.zaulek.os && Sz.Z.length && tr(w, Sz.Z, W.zaulek.os)) dodaj('wjazd', new Linia([naWjezdzie(w, G.os), naWjezdzie(w, W.zaulek.os)]), W.wjazd, { wjazd: w, od: G.os, do: W.zaulek.os, kiedy: 'rzedy' });
  }
}
/** Czy wjazd `w` dojdzie prosto do zaułka (strefa płytsza niż droga tylna). */
function dojdzie(Sz, w, r) {
  const { T, W } = Sz, G = W.glowna;
  return !w.koniec && T.zawiera(korytarz(w.p, w.n, G.os, G.os, r.os + r.pol, W.wjazd.pol)) && Math.abs(T.gleb(w.p[0] + w.n[0] * (r.os - G.os), w.p[1] + w.n[1] * (r.os - G.os)) - r.os) < 0.4;
}
/** Ślepy koniec `k` linii: plac manewrowy (koło) jak najbliżej końca; krótki koniec bez placu. Zwraca miejsce, gdzie droga się kończy. */
function zakonczenie(Sz, L, k, ramie, w, odGlebokosci) {
  const { T, W } = Sz, R = W.zawrotka + 1.5;
  if (ramie <= S.slepy) return k ? L.L - Math.max(0, ramie - 14) : Math.max(0, ramie - 14);
  for (let u = R; u < Math.min(ramie - 8, 70); u += 1.5) {
    const s = k ? L.L - u : u;
    for (const bok of odGlebokosci ? [Math.max(0, odGlebokosci + R - w.os)] : [0, 3, -3, 6, -6]) {
      const c = L.obok(s, bok);
      let ok = true;
      for (let i = 0; i < 12 && ok; i++) { const a = (Math.PI * i) / 6, x = c[0] + R * Math.cos(a), y = c[1] + R * Math.sin(a); ok = T.w(x, y) && (!odGlebokosci || T.gleb(x, y) > odGlebokosci - 0.2); }
      if (ok) { Sz.zawrotki.push({ x: r2(c[0]), y: r2(c[1]), r: W.zawrotka, R, bok }); return s; }
    }
  }
  return k ? L.L - Math.max(0, ramie - 20) : Math.max(0, ramie - 20);
}

/** Wjazdy strefy, których nie zastawia działka budowli (`dzialki`). */
function wolneWjazdy(strefa) {
  const { wjazdy, W } = szkieletOsiedla(strefa);
  return !strefa.dzialki ? wjazdy : wjazdy.filter((w) => { const k = korytarz(w.p, w.n, W.glowna.os, w.u ?? 0, W.glowna.os, W.wjazd.pol); return strefa.dzialki.every((q) => rozdzielone(k, q, 0)); });
}
/** Drogi strefy przez ziemię innej strefy, od ulicy do własnej krawędzi: [{ x, y, obrot, dl, gl }] (prostokąty z odstępem od budynków). */
export function przejazdyStrefy(strefa) {
  const { W } = szkieletOsiedla(strefa), wjazdy = wolneWjazdy(strefa), G = W.glowna, bz = G.os - G.pol + 0.2, out = [];
  for (const w of wjazdy) if (w.przejazd) { const m = (w.u + bz) / 2 - G.os; out.push({ x: r2(w.p[0] + w.n[0] * m), y: r2(w.p[1] + w.n[1] * m), obrot: +Math.atan2(w.n[1], w.n[0]).toFixed(5), dl: r2(bz - w.u), gl: r2(2 * (W.wjazd.pol + S.odDrogi)) }); }
  return out;
}
/** Miejsca, w których droga wjazdowa strefy spotyka ulicę, z kierunkiem w głąb: [[x, y, nx, ny]]. */
export const bramyStrefy = (strefa) => { const { W } = szkieletOsiedla(strefa), d = W.glowna.os; return wolneWjazdy(strefa).filter((w) => w.brama).map((w) => [r2(w.p[0] + w.n[0] * (w.u - d)), r2(w.p[1] + w.n[1] * (w.u - d)), +w.n[0].toFixed(5), +w.n[1].toFixed(5)]); };

/** Korytarze dróg jako przeszkody (`kto` = droga). `czynne` — które drogi `kiedy` też są ('rzedy'). */
export function korytarzeSzkieletu(Sz, czynne = [], Z = new Zajete()) {
  for (const d of Sz.drogi) {
    if (d.kiedy && !czynne.includes(d.kiedy)) continue;
    const P = d.L.P;
    for (let i = 1; i < P.length; i++) {
      const dx = P[i][0] - P[i - 1][0], dy = P[i][1] - P[i - 1][1], l = Math.sqrt(dx * dx + dy * dy) || 1, nx = (-dy / l) * d.pol, ny = (dx / l) * d.pol, ux = (dx / l) * 0.3, uy = (dy / l) * 0.3;
      Z.dodaj([[P[i - 1][0] - ux + nx, P[i - 1][1] - uy + ny], [P[i][0] + ux + nx, P[i][1] + uy + ny], [P[i][0] + ux - nx, P[i][1] + uy - ny], [P[i - 1][0] - ux - nx, P[i - 1][1] - uy - ny]], d);
    }
  }
  for (const c of Sz.zawrotki) if (!c.kiedy || czynne.includes(c.kiedy)) Z.dodaj(Array.from({ length: 12 }, (_, i) => [c.x + (c.R + 0.3) * Math.cos((Math.PI * i) / 6), c.y + (c.R + 0.3) * Math.sin((Math.PI * i) / 6)]), c);
  return Z;
}

// ------------------------------------------------------------------------------------------------ układanie budynków

const ziarnoNapisu = (s) => { let h = 2166136261; for (let k = 0; k < s.length; k++) { h ^= s.charCodeAt(k); h = Math.imul(h, 16777619); } return h | 0; };

/** Najdłuższe wypełnienie długości (w 0,1 m) elementami o danych długościach: tablica do `maks` m. */
const wypelnienia = new Map();
function tabWypelnienia(dlugosci, szczelina, maks) {
  const kl = `${dlugosci.join(',')}|${szczelina}`;
  let t = wypelnienia.get(kl);
  const n = Math.ceil(maks * 10) + 1;
  if (t && t.length >= n) return t;
  t = new Int32Array(Math.max(n, 3000));
  const D = dlugosci.map((v) => Math.ceil((v + szczelina) * 10 - 1e-6));
  for (let i = 1; i < t.length; i++) { let m = 0; for (const d of D) if (d <= i) m = Math.max(m, d + t[i - d]); t[i] = m; }
  wypelnienia.set(kl, t);
  return t;
}

/** Układacz: strefa, przeszkody i lista postawionych budynków. */
class Uklad {
  constructor(Sz, czynne, zs) { this.T = Sz.T; this.Sz = Sz; this.zs = zs; this.drogi = Sz.drogi.filter((d) => !d.kiedy || czynne.includes(d.kiedy)); this.Z = korytarzeSzkieletu(Sz, czynne); this.out = []; this.nr = 0; }
  stoi(b, q) { this.out.push(b); for (const c of q || rzutBudynku(b)) this.Z.dodaj(c, b); return b; }
  /** Czy front na linii od `s0` do `s1` ma przed sobą drogę (linia zabudowy bywa dłuższa niż droga, która naprawdę powstała). */
  przyDrodze(L, s0, s1) {
    for (const f of [0.5, 0.15, 0.85]) { const p = L.punkt(s0 + (s1 - s0) * f); for (const d of this.drogi) { const r = d.r || (d.r = ramka4(d.L.P)), z = d.pol + 2.2; if (p[0] > r[0] - z && p[0] < r[2] + z && p[1] > r[1] - z && p[1] < r[3] + z && d.L.rzut(p[0], p[1]).d < z) return true; } }
    return false;
  }
  /** Miejsca na drodze `d`, w których dochodzi do niej wjazd albo pętla (pamięć w rekordzie drogi). */
  dojazdyDrogi(d) {
    if (d.dojazdy) return d.dojazdy;
    const G = this.Sz.W.glowna, os = d.rodzaj === 'glowna' ? G.os : this.Sz.W.tylna.os, out = [];
    for (const w of this.Sz.wjazdy) { if (d.rodzaj === 'tylna' && !w.doTylnej && w.koniec !== 'petla') continue; const r = d.L.rzut(w.p[0] + w.n[0] * (os - G.os), w.p[1] + w.n[1] * (os - G.os)); if (r.d < (w.koniec ? S.naroze + 1 : 0.6)) out.push(r.s); }
    return d.dojazdy = out;
  }
  /** Czy budynek na czworokącie `q` nie odetnie od wjazdów kawałka drogi dłuższego niż `S.slepy` (tylko drogi, które może zająć). */
  nieOdcina(q, moze) {
    const cx = (q[0][0] + q[2][0]) / 2, cy = (q[0][1] + q[2][1]) / 2, R = Math.sqrt((q[2][0] - q[0][0]) ** 2 + (q[2][1] - q[0][1]) ** 2) / 2;
    for (const d of this.drogi) {
      if (!moze(d)) continue;
      if (!d.probki) { d.probki = []; for (let s = 0; s <= d.L.L; s += 4) { const p = d.L.punkt(s), k = d.L.kier(s); d.probki.push({ s, x: p[0], y: p[1], q: prostokat4(p[0], p[1], Math.atan2(k[1], k[0]), 4, 2 * d.pol) }); } }
      let s0 = Infinity, s1 = -Infinity;
      for (const p of d.probki) { const dx = p.x - cx, dy = p.y - cy, z = R + d.pol + 3; if (dx * dx + dy * dy < z * z && !rozdzielone(q, p.q, 0)) { if (p.s < s0) s0 = p.s; s1 = p.s; } }
      if (s0 > s1) continue;
      const w = this.dojazdyDrogi(d);
      if (d.L.zamknieta ? !w.some((s) => s < s0 || s > s1) : (s0 > S.slepy && !w.some((s) => s < s0)) || (d.L.L - s1 > S.slepy && !w.some((s) => s > s1))) return false;
    }
    return true;
  }
  /** Drogi po postawieniu budynków, które mogły na nich stanąć: zostają kawałki z wjazdem; przy odciętych nic już nie powstanie. */
  przetnijDrogi(moze) {
    this.drogi = this.drogi.flatMap((d) => {
      if (!moze(d)) return [d];
      const n = Math.max(1, Math.ceil(d.L.L / 2)), wolne = [], w = this.dojazdyDrogi(d);
      let od = -1;
      for (let i = 0; i <= n; i++) { const s = (d.L.L * i) / n, p = d.L.punkt(s), k = d.L.kier(s), ok = !this.Z.trafia(prostokat4(p[0], p[1], Math.atan2(k[1], k[0]), 0.4, d.jezdnia), 0, (o) => !o || !o.klocek); if (ok && od < 0) od = s; if ((!ok || i === n) && od >= 0) { wolne.push([od, ok ? s : s - 2]); od = -1; } }
      if (wolne.length === 1 && wolne[0][0] === 0 && wolne[0][1] === d.L.L) return [d];
      return wolne.filter(([a, b]) => b - a > 2 && w.some((s) => s > a - 1 && s < b + 1)).map(([a, b]) => ({ ...d, r: null, probki: null, dojazdy: null, L: new Linia(d.L.wytnij(a, b)) }));
    });
  }
  /** Drogi, na których stanął duży budynek: przy nich nic już nie powstanie. */
  zdejmijDrogi(lista) { this.drogi = this.drogi.filter((d) => !lista.includes(d)); }
  /** Wolne przedziały wzdłuż linii `L` na [a, b] dla rzędu o głębokości `g`. */
  wolne(L, a, b, g, pomin = null) {
    const ok = (s0, s1) => { const q = przyLinii(L, s0, s1, 0.04, g); return this.T.zawiera(q) && !this.Z.trafia(q, 0.02, pomin); };
    const out = [];
    let od = -1;
    const n = Math.max(1, Math.floor((b - a) / 2)), kr = (b - a) / n;
    for (let i = 0; i <= n; i++) {
      const s = a + i * kr, v = i < n && ok(s, s + kr);
      if (v && od < 0) { let x = s; for (let w = kr / 2; w > 0.03; w /= 2) if (x - w >= a && ok(x - w, x + 0.05)) x -= w; od = x; }
      if (!v && od >= 0) { let x = s; for (let w = kr / 2; w > 0.03; w /= 2) if (x + w <= b && ok(x - 0.05, x + w)) x += w; out.push([od, x]); od = -1; }
    }
    return out;
  }
  /**
   * RZĄD DOMÓW wzdłuż `L` w przedziale [a, b]: elementy `lista` z wagami klas, ściana w ścianę, dobrane długościami tak, żeby wypełnić
   * przedział; reszta zostaje na końcach.
   */
  rzad(L, a, b, lista, wagi, rola, nrRzedu, P) {
    const sz = P.szczelina, dl = [...new Set(lista.map((e) => e.dl))].sort((p, q) => q - p), naj = tabWypelnienia(dl, sz, b - a + 1), nr = this.nr++;
    const wagaDl = new Map(dl.map((d) => [d, lista.reduce((m, e) => (e.dl === d ? Math.max(m, wagi[e.klasa] ?? 0.02) : m), 0)]));
    let s = a, prosta = true;
    for (let u = a + 2; u < b - 2 && prosta; u += 8) prosta = Math.abs(L.krzywizna(Math.max(a, u - 6), Math.min(b, u + 6))) < 1e-4;
    if (prosta) s += Math.max(0, (b - a - naj[Math.floor((b - a + sz) * 10)] / 10 + sz) / 2);
    for (let k = 0; s + dl[dl.length - 1] <= b + 1e-6; k++) {
      const R = b - s + sz + 1e-6, cel = naj[Math.floor(R * 10)];
      // kandydaci: długości, z którymi przedział da się jeszcze dobrze domknąć
      const dobre = dl.filter((d) => d + sz <= R && Math.ceil((d + sz) * 10) + naj[Math.max(0, Math.floor((R - d - sz) * 10))] >= cel - 12);
      // losowo, ale z wagą klasy: długość, którą ma tylko rzadka klasa, wchodzi, gdy bez niej rząd się nie domknie
      const losuj = (T, h) => T.map((v, i) => [Math.pow(h01(this.zs + nr * 131, k * 17 + i, h), 1 / Math.max(0.01, wagaDl.get(v))), v]).sort((p, q) => q[0] - p[0]).map((q) => q[1]);
      const kolej = losuj(dobre, 1).concat(dl.filter((d) => !dobre.includes(d) && d + sz <= R));
      let b0 = null, e0 = null;
      for (const d of kolej) {
        const e = this.klasa(lista.filter((q) => q.dl === d), wagi, h01(this.zs + nr * 977, k, d | 0)), w = wygietyElement(L, s, e, P);
        if (!w) continue;
        const rek = { klocek: e.klocek, x: r2(w.x), y: r2(w.y), obrot: +w.obrot.toFixed(5), dl: e.dl, gl: e.gl, rola, rzad: nrRzedu, luk: w.luk }, q = rzutBudynku(rek);
        if (q.some((c) => this.Z.trafia(c, P.zapas) || !this.rogiWStrefie(c)) || (nrRzedu && !this.przyDrodze(L, s, s + e.dl))) continue;
        b0 = this.stoi(rek, q); e0 = e;
        break;
      }
      s += b0 ? e0.dl + sz : 0.5;
    }
  }
  /** Rogi czworokąta (z tolerancją 0,3 m) w strefie: długi dom na łuku o zmiennym promieniu potrafi wystawić tylny róg za jej bok. */
  rogiWStrefie(q) {
    const cx = (q[0][0] + q[2][0]) / 2, cy = (q[0][1] + q[2][1]) / 2;
    for (const [x, y] of q) { const dx = cx - x, dy = cy - y, l = 0.3 / (Math.sqrt(dx * dx + dy * dy) || 1); if (!this.T.w(x + dx * l, y + dy * l)) return false; }
    return true;
  }
  klasa(lista, wagi, h) {
    let suma = 0;
    for (const e of lista) suma += wagi[e.klasa] ?? 0.02;
    let t = h * suma;
    for (const e of lista) { t -= wagi[e.klasa] ?? 0.02; if (t < 0) return e; }
    return lista[lista.length - 1];
  }
  /** Rzędy domów na wszystkich wolnych miejscach linii. `skwer` — w długim przedziale zostaje w środku miejsce na plac zabaw. */
  rzedy(linie, lista, wagi, rola, nrRzedu, P, { skwer = 0 } = {}) {
    if (!lista.length) return;
    const g = Math.max(...lista.map((e) => e.gl)), min = Math.min(...lista.map((e) => e.dl));
    for (const L of linie) for (const [a, b] of biegiLinii(L)) for (let [s0, s1] of this.wolne(L, a, b, g)) {
      if (s1 - s0 < min) continue;
      if (skwer && s1 - s0 > skwer) { const m = (s0 + s1) / 2; this.rzad(L, s0, m - 15, lista, wagi, rola, nrRzedu, P); s0 = m + 15; }
      this.rzad(L, s0, s1, lista, wagi, rola, nrRzedu, P);
    }
  }
  /**
   * DUŻE BUDYNKI wzdłuż linii: typy [{ klocek, dl, gl, waga }] rozłożone tak, żeby pokryły najwięcej ziemi; luz idzie równo między nie.
   * `pomin` — drogi, które budynek może zająć (huta i kombinat na drodze przemysłowej); wybiera miejsce, w którym nic nie odcina od wjazdów,
   * a gdy takiego nie ma i `odetnij`, odcięty kawałek drogi znika. Zwraca postawione.
   */
  bloki(linie, typy, o = {}) {
    if (!o.pomin) return this.rozloz(linie, typy, o);
    const w = this.rozloz(linie, typy, { ...o, cale: true }), out = w.length || !o.odetnij ? w : this.rozloz(linie, typy, o);
    if (out.length) this.przetnijDrogi(o.pomin);
    return out;
  }
  rozloz(linie, typy, { rola = 'wnetrze', nrRzedu = 1, odstep = S.miedzy, odDrogi = S.odDrogi, pomin = null, cale = false, ile = Infinity, rozstaw = 1, przyDrodze = true } = {}) {
    const wynik = [];
    if (!typy.length) return wynik;
    for (const L of linie) for (const [a, b] of biegiLinii(L)) {
      const d = b - a > 400 ? 2 : 1, n = Math.floor((b - a) / d), nr = this.nr++;
      if (n < 10) continue;
      const miejsce = (e, s) => { const q = naCieciwie(L, s, e, e.off || 0); return q && this.T.zawiera(q.q) && !this.Z.trafia(prostokat4(q.x, q.y, q.obrot, e.dl + 2 * odDrogi, e.gl), 0.1, pomin) && (!przyDrodze || this.przyDrodze(L, s, s + e.dl)) && (!cale || this.nieOdcina(q.q, pomin)) ? q : null; };
      const ok = typy.map((e) => { const t = new Uint8Array(n + 1); for (let i = 0; i <= n; i++) if (a + i * d + e.dl <= b + 0.01 || (L.zamknieta && b - a > L.L - 0.01)) t[i] = miejsce(e, a + i * d) ? 1 : 0; return t; });
      const kr = (i, e) => 1 + Math.max(0, L.krzywizna(a + i * d, Math.min(b, a + i * d + e.dl))) * e.gl;
      const f = new Float64Array(n + 2), co = new Int8Array(n + 2).fill(-1);
      for (let i = n; i >= 0; i--) {
        f[i] = f[i + 1];
        for (let t = 0; t < typy.length; t++) if (ok[t][i]) {
          const e = typy[t], j = Math.min(n + 1, i + Math.ceil((e.dl * kr(i, e) + odstep) / d)), v = e.dl * (e.pokrycie || e.gl) * (e.waga || 1) * (0.9 + 0.2 * h01(this.zs + nr * 61, ziarnoNapisu(e.klocek), Math.floor((i * d) / 30))) + f[j];
          if (v > f[i] + 1e-6) { f[i] = v; co[i] = t; }
        }
      }
      const wyb = [];
      for (let i = 0; i <= n;) { if (co[i] < 0) { i++; continue; } const e = typy[co[i]]; wyb.push({ e, t: co[i], i }); i += Math.ceil((e.dl * kr(i, e) + odstep) / d); }
      // luz: każdy budynek może się przesunąć w prawo, dopóki ma miejsce i nie dogoni następnego
      let hi = Infinity;
      for (let k = wyb.length - 1; k >= 0; k--) {
        const w = wyb[k], ad = Math.ceil((w.e.dl * kr(w.i, w.e) + odstep) / d);
        let j = w.i;
        while (j + 1 <= n && ok[w.t][j + 1] && j + 1 + ad <= hi) j++;
        w.hi = j; hi = j;
      }
      let grupa = [];
      const luzuj = () => { grupa.forEach((w, k) => { w.s = w.i + Math.round(((w.hi - w.i) * (rozstaw ? k + 1 : 1)) / (rozstaw ? grupa.length + 1 : 2)); }); grupa = []; };
      wyb.forEach((w, k) => { const p = wyb[k - 1]; if (p && ((w.i - p.i) * d - p.e.dl > 14 || (w.i - p.hi) * d > p.e.dl + odstep + 1)) luzuj(); grupa.push(w); });
      luzuj();
      for (const w of wyb) {
        if (wynik.length >= ile) break;
        const q = miejsce(w.e, a + w.s * d) || miejsce(w.e, a + w.i * d);
        if (!q) continue;
        const { e } = w, ox = e.cx || 0, oy = e.cy || 0, c = Math.cos(q.obrot), sn = Math.sin(q.obrot);
        const rek = { klocek: e.klocek, x: r2(q.x - (ox * c - oy * sn)), y: r2(q.y - (ox * sn + oy * c)), obrot: +q.obrot.toFixed(5), dl: e.dl, gl: e.gl, rola, rzad: nrRzedu };
        if (e.luk) rek.luk = { kappa: 0, ...e.luk };
        wynik.push(this.stoi(rek, [q.q]));
      }
    }
    return wynik;
  }
}

// ------------------------------------------------------------------------------------------------ programy stref

const elementBloku = (e, waga, pokrycie) => ({ klocek: e.klocek, dl: e.dl, gl: e.gl, cx: (e.xMin + e.xMax) / 2, cy: e.yF + e.gl / 2, luk: { yF: e.yF, xMin: e.xMin, xMax: e.xMax }, waga, pokrycie });
/** Program strefy: elementy rzędów, wagi klas (pierwszy rząd, reszta), duże budynki, czy środek to same rzędy. */
function programStrefy(strefa, lv, styl, zs, katalog) {
  // rodzaje budynków spoza katalogu (nowe biura do przymiarki): gotowy program w tym samym kształcie co niżej albo null
  const wlasny = katalog.programOsiedla?.(strefa, lv, styl);
  if (wlasny) return wlasny;
  const pz = katalog.pierzeje, klasy = (...k) => pz.filter((e) => k.includes(e.klasa)), W = DROGI_OSIEDLA.osiedle, zRzedem = (g) => (g < 60 ? g + W.rzad : g);
  const zKatalogu = (k, waga = 1) => ({ klocek: k.klocek, dl: k.dl, gl: k.gl, waga, pokrycie: zRzedem(k.gl) });
  if (strefa.typ === 'mieszkaniowa') {
    if (lv === 1) return styl ? { lista: [...PIERZEJE_TN.filter((e) => e.klasa === 'd'), ...klasy('n')], przod: { d: 0.65, n: 0.35 }, reszta: { d: 0.75, n: 0.25 }, rzedy: true } : { lista: klasy('n'), przod: { n: 1 }, reszta: { n: 1 }, rzedy: true };
    if (lv === 2 && !styl) return { lista: klasy('n', 'w'), przod: { w: 0.7, n: 0.3 }, reszta: { w: 0.5, n: 0.5 }, rzedy: true };
    if (lv <= 3 && styl) {
      const prog = PROGRAMY_TN[lv][(zs >>> 0) % PROGRAMY_TN[lv].length], bloki = prog.srodek.map((k) => GLEBOKIE_TN[k]).filter((k) => k.gl < 80).map((k) => zKatalogu(k));
      // program bez niskich typów dostaje kwartał 78 m, żeby końce pól też miały co postawić
      if (!bloki.some((e) => e.dl < 80)) bloki.push(zKatalogu(GLEBOKIE_TN[lv === 2 ? 'tn-kw-78-n' : 'tn-dw-78x52-h']));
      if (lv === 3) bloki.push(zKatalogu(GLEBOKIE_TN['tn-wp-52-h'], 0.95));
      if (prog.rzad === 'pg') for (const e of PIERZEJE_TN) if (RZAD_PG[lv].wagi[e.klasa]) bloki.push(elementBloku(e, 1.02, zRzedem(e.gl)));
      const duze = prog.srodek.map((k) => GLEBOKIE_TN[k]).filter((k) => k.gl >= 80).map((k) => zKatalogu(k));
      return lv === 2 ? { lista: klasy('n', 'w'), przod: { w: 0.7, n: 0.3 }, reszta: { w: 0.6, n: 0.4 }, bloki, duze } : { lista: klasy('h', 'w'), przod: { h: 0.55, w: 0.45 }, reszta: { w: 0.65, h: 0.35 }, bloki, duze };
    }
    const wieze = katalog.wieze.map((k) => zKatalogu(k, 1));
    return { lista: klasy('h', 'w'), przod: { h: lv === 4 ? 1 : 0.55, w: lv === 4 ? 0.03 : 0.45 }, reszta: { h: lv === 4 ? 1 : 0.35, w: lv === 4 ? 0.03 : 0.65 }, bloki: [...(lv === 4 ? klasy('m').map((e) => elementBloku(e, 1.7, 72)) : []), ...wieze], ciasno: lv === 4, wGlebi: lv === 4 ? klasy('m').map((e) => elementBloku(e, 1, 72)) : [] };
  }
  if (strefa.typ === 'biurowa') {
    if (lv <= 2) return { lista: lv === 1 ? klasy('n') : klasy('w', 'n'), przod: lv === 1 ? { n: 1 } : { w: 0.97, n: 0.03 }, reszta: lv === 1 ? { n: 1 } : { w: 0.9, n: 0.1 }, rzedy: true };
    return { lista: klasy('h', 'w'), przod: { h: lv === 4 ? 0.9 : 0.6, w: lv === 4 ? 0.1 : 0.4 }, reszta: { h: lv === 4 ? 0.6 : 0.25, w: lv === 4 ? 0.4 : 0.75 }, bloki: katalog.wieze.map((k) => zKatalogu(k, lv === 4 ? k.h / 235 : 1)), duze: katalog.wieze.filter((k) => k.dl > 100).map((k) => zKatalogu(k)) };
  }
  // handlowa: program Terra Novy; na poziomie 4 galerie poziomu 3 i wielkie centra na całe przęsło
  const P = PROGRAMY_HANDLU_TN[Math.min(3, lv)], prog = P[(zs >>> 0) % P.length], G = GLEBOKIE_HANDLU_TN;
  const bloki = prog.srodek.map((k) => G[k]).filter((k) => k.gl < 80).map((k) => zKatalogu(k, lv >= 3 && k.klocek === 'tn-hw-52' ? 1.12 : 1));
  if (!bloki.some((e) => e.dl < 60)) bloki.push(zKatalogu(G['tn-hp-52x26'], 0.9));
  const duze = prog.srodek.map((k) => G[k]).filter((k) => k.gl >= 80).map((k) => zKatalogu(k));
  return { lista: [...PIERZEJE_HANDLU_TN, ...klasy('n', 'w')].filter((e) => prog.wagi[e.klasa] || prog.zapasowe.includes(e.klasa)), przod: prog.wagi, reszta: lv === 1 ? { d: 0.7, n: 0.3 } : prog.wagi, bloki, duze, centra: lv === 4 ? katalog.dzialki.filter((d) => d.typ === 'handlowa') : [] };
}

/**
 * POZIOM 4 HANDLU, WIELKIE CENTRA (kwartał 224 × 154 m): mieszczą się dokładnie między dwiema drogami w głąb, od ulicy po tył strefy. Droga główna i
 * tylna urywają się w tym przęśle, a do centrum wjeżdża się z dróg po bokach. Zajmują połowę takich przęseł strefy, co najmniej jedno.
 */
function wielkieCentra(U, Sz, typy, zs) {
  const { T, W } = Sz, G = W.glowna, rownolegle = (k) => k?.rodzaj === 'glowna' || k?.rodzaj === 'tylna', M = [], od = Math.floor(h01(zs, 3, 43) * typy.length);
  Sz.A.forEach((A, nr) => {
    const w = Sz.wjazdy.filter((q) => q.nrA === nr).map((q) => q.s).sort((a, b) => a - b);
    for (let i = 1; i < w.length; i++) {
      const e = typy[(od + M.length) % typy.length], s = (w[i] + w[i - 1]) / 2, p = A.punkt(s), k = A.kier(s), m = T.strona(p[0], p[1]).ulica + 0.4 + e.gl / 2 - G.os;
      if (w[i] - w[i - 1] - 2 * W.wjazd.pol < e.dl + 1) continue;
      const x = r2(p[0] - k[1] * m), y = r2(p[1] + k[0] * m), obrot = +Math.atan2(k[1], k[0]).toFixed(5), q = prostokat4(x, y, obrot, e.dl, e.gl);
      if (T.zawiera(q) && !U.Z.trafia(q, 0.05, rownolegle)) M.push({ h: h01(zs, nr * 97 + i, 47), q, b: { klocek: e.klocek, x, y, obrot, dl: e.dl, gl: e.gl, rola: 'dzialka', rzad: 0 } });
    }
  });
  let ile = Math.ceil(M.length / 2);
  for (const c of M.sort((a, b) => a.h - b.h)) if (ile > 0 && !U.Z.trafia(c.q, 0.05, rownolegle) && U.nieOdcina(c.q, rownolegle)) { U.stoi(c.b, [c.q]); ile--; }
  if (U.out.length) U.przetnijDrogi(rownolegle);
}

/** Czy strefa w tym stylu ma układ z drogami. Dawne zestawy handlu i przemysłu (przyciski w „Wygląd”) zostają w dawnym układzie. */
export const maDrogi = (typ, styl) => typ === 'mieszkaniowa' || typ === 'biurowa' || !!styl;

/** Część przęseł poziomu 4, które dostają drugi rząd najwyższych bloków. */
const W_GLEBI = 0.75;
/**
 * POZIOM 4, NAJWYŻSZE BLOKI W GŁĘBI: w części przęseł (między dwiema drogami w głąb) drugi rząd bloków 48 m staje frontem do zaułka. Zajmuje tam
 * miejsce drogi tylnej i jej dwóch rzędów domów, więc osiedle ma tylu mieszkańców co bez dróg, a każda droga zostaje pod gołym niebem.
 */
function blokiWGlebi(U, Sz, typy, zs) {
  const { W } = Sz, Zk = W.zaulek, G = W.glowna, tylna = (k) => k.rodzaj === 'tylna';
  Sz.Z.forEach((d, nr) => {
    const L = d.L, przec = [];
    for (const w of Sz.wjazdy) { if (!w.doTylnej && w.koniec !== 'petla') continue; const r = L.rzut(w.p[0] + w.n[0] * (Zk.os - G.os), w.p[1] + w.n[1] * (Zk.os - G.os)); if (r.d < (w.koniec ? 2 : 0.6)) przec.push(r.s); }
    przec.sort((a, b) => a - b);
    for (let i = 1; i < przec.length; i++) {
      const a = przec[i - 1] + W.wjazd.pol, b = przec[i] - W.wjazd.pol;
      if (b - a < typy[0].dl + 2 || h01(zs, nr * 97 + i, 41) >= W_GLEBI) continue;
      // zaułek na całym przęśle musi być wolny: to jedyna droga do tych bloków
      const pas = [];
      for (let s = a; s < b - 0.5; s += 8) pas.push(przyLinii(L, s, Math.min(b, s + 8), -Zk.pol, Zk.pol));
      if (pas.some((q) => !U.T.zawiera(q) || U.Z.trafia(q, 0.05, (k) => !k?.klocek))) continue;
      const front = [], n = Math.max(1, Math.ceil((b - a) / 4));
      for (let k = 0; k <= n; k++) front.push(L.obok(a + ((b - a) * k) / n, Zk.pol + 0.6));
      if (!U.bloki([new Linia(front)], typy, { nrRzedu: 3, odstep: 3, odDrogi: 0.9, przyDrodze: false, pomin: tylna, odetnij: true }).length) continue;
      for (const q of pas) U.Z.dodaj(q, d);
      U.drogi.push({ ...d, L: new Linia(L.wytnij(a, b)) });
    }
  });
}

/** Linie pierwszego rzędu: jak w `zabudujStrefeLukami` (naroże między ulicami zaokrąglone, koniec ulicy prosto). */
function linieUlicy(T, P) {
  const naroze = (A, B) => odlKsztaltu(T.front, A[0], A[1]) <= 0.05 && odlKsztaltu(T.front, B[0], B[1]) <= 0.05;
  return T.pier.flatMap((p) => biegiFrontu(liniaZabudowy(p, P, naroze), T.front)).map((b) => new Linia(b.P.map((q) => [q[0], q[1]]), b.zamkniety)).sort((a, b) => b.L - a.L);
}

/**
 * BUDYNKI STREFY z drogami wewnętrznymi. `strefa` jak w `zabudujStrefeBudowy`; zwraca listę { klocek, x, y, obrot, dl, gl, rola, rzad, podloga,
 * luk?, wariant? } w kolejności stawiania. `podloga` — przy czyim chodniku jest próg (`podlogaBudynku.js`): 'ulica' albo 'osiedle'.
 */
export function zabudujOsiedle(strefa, lv, opcje = {}) {
  const out = strefa.pelna || opcje.stoja ? zostawBudynki(strefa, lv, opcje) : ustawBudynki(strefa, lv, opcje);
  for (const b of out) b.podloga = b.rzad ? 'osiedle' : 'ulica';
  return out;
}
/**
 * BUDOWLA RUSZA TYLKO SĄSIADÓW. Punktem wyjścia są domy, które już stoją (`stoja`), albo układ strefy sprzed budowli (`strefa.pelna`). Ustępuje dom, na
 * który wchodzi działka budowli (`strefa.dzialki`), i dom, który traci dojazd. Nowe domy powstają tylko na zwolnionej ziemi: po tych domach i na działkach
 * zburzonych budowli (`zwolnione`). Bez tego przychodnia w pierwszym rzędzie przesuwała wjazdy i wszystkie rzędy za nią.
 */
function zostawBudynki(strefa, lv, { stoja = null, zwolnione = [], ...o }) {
  const baza = (stoja || ukladPelnej(strefa.pelna, lv, o)).map((b) => ({ ...b })), D = (strefa.dzialki || []).map((q) => poszerzony(q, 0.8)), wolne = zwolnione.slice(), zostaja = [];
  // dwie strefy rozcięte budowlą mają wspólny układ, każda bierze swoją część
  const swoj = (x, y) => !strefa.dzielona || wPoblizu(strefa.ksztalt, x, y);
  for (const b of baza) {
    if (!swoj(b.x, b.y)) continue;
    const R = rzutBudynku(b);
    if (R.some((c) => D.some((q) => !rozdzielone(c, q, 0)))) wolne.push(...R); else zostaja.push(b);
  }
  const nowe = wolne.length ? ustawBudynki(strefa, lv, o, zostaja).filter((b) => !zostaja.includes(b) && swoj(b.x, b.y) && rzutBudynku(b).some((c) => wolne.some((q) => !rozdzielone(c, q, -0.5)))) : [];
  const out = [...zostaja, ...nowe], bez = new Set(siecOsiedla(strefa, out.map((b, i) => ({ ...b, id: `u/${i}` }))).bezDojazdu);
  return bez.size ? out.filter((b, i) => !bez.has(`u/${i}`)) : out;
}
/** Układ strefy sprzed budowli (pamięć po jej rekordzie: ten sam, dopóki nie zmienią się ulice). */
const pelneUklady = new WeakMap();
function ukladPelnej(pelna, lv, o) {
  const kl = `${lv}|${o.styl || ''}|${o.ziarno || 0}`;
  let m = pelneUklady.get(pelna);
  if (!m || m.katalog !== o.katalog) pelneUklady.set(pelna, m = { katalog: o.katalog });
  return m[kl] || (m[kl] = zabudujOsiedle(pelna, lv, o));
}
const poszerzony = (q, m) => { const cx = (q[0][0] + q[2][0]) / 2, cy = (q[0][1] + q[2][1]) / 2, dx = q[1][0] - q[0][0], dy = q[1][1] - q[0][1]; return prostokat4(cx, cy, Math.atan2(dy, dx), Math.sqrt(dx * dx + dy * dy) + 2 * m, Math.sqrt((q[2][0] - q[1][0]) ** 2 + (q[2][1] - q[1][1]) ** 2) + 2 * m); };
function ustawBudynki(strefa, lv, { ziarno = 0, katalog = KATALOG_BUDOWY, styl = null, styki = {} }, zostaja = null) {
  const zs = ziarnoNapisu(String((strefa.pelna || strefa).klucz)) ^ (ziarno | 0), Sz = szkieletOsiedla(strefa), { T, W } = Sz;
  // kształt strefy zachodzi na działkę parku albo innej budowli osobnej nawet o metr, dlatego są one też przeszkodą dla domów
  const uklad = (czynne) => { const U = new Uklad(Sz, czynne, zs); for (const q of strefa.przedStrefa || []) U.Z.dodaj(q, { rodzaj: 'budowla' }); for (const q of strefa.dzialki || []) U.Z.dodaj(poszerzony(q, 0.8), { rodzaj: 'budowla' }); return U; };
  if (strefa.typ === 'przemyslowa') {
    const U = uklad([]), modele = zostaja?.map((b) => b.wariant);
    for (const q of strefa.przejazdy || []) U.Z.dodaj(prostokat4(q.x, q.y, q.obrot, q.dl, q.gl), { rodzaj: 'przejazd' });
    for (const b of zostaja || []) U.stoi(b);
    const out = zabudujPrzemysl(strefa, lv, zs, Sz, U);
    zostaja?.forEach((b, i) => { b.wariant = modele[i]; });         // zakład, który stoi, nie zmienia modelu
    return out;
  }
  const pr = programStrefy(strefa, lv, styl, zs, katalog), P = { ...ZABUDOWA_LUKOW, ...parametryPoziomu(lv), szczelina: 0.08, zapas: 0.02, odchylka: 0.5, wystaje: 0.15, narozaUlic: true, ...styki };
  const nowy = () => uklad(pr.rzedy ? ['rzedy'] : []), B = W.tylna, Zk = W.zaulek, zTylem = Sz.B.length > 0, linia2 = T.linie(W.linia2);
  const postaw = (U, duze) => {
    if (duze && pr.centra?.length) wielkieCentra(U, Sz, pr.centra, zs);
    U.rzedy(linieUlicy(T, P), pr.lista, pr.przod, 'pierzeja', 0, P);
    if (pr.rzedy) {
      // rząd przy drodze głównej, dwa rzędy po obu stronach zaułka, rząd za drogą tylną
      U.rzedy(linia2, pr.lista, pr.reszta, 'wnetrze', 1, P);
      if (Sz.Z.length) {
        U.rzedy(T.linie(Zk.os + Zk.pol + 0.4), pr.lista, pr.reszta, 'wnetrze', 3, P);
        U.rzedy(T.linie(Zk.os - Zk.pol - 0.4).map((l) => l.odwrocona()), pr.lista, pr.reszta, 'wnetrze', 2, P, { skwer: 118 });
      }
    } else {
      // osiedle 104 m staje na drodze tylnej, więc w mieszkaniach tylko tam, gdzie ta droga jest długa: w małej strefie zabrałoby jej większość
      if (duze?.length && (strefa.typ !== 'mieszkaniowa' || Sz.B.reduce((a, d) => a + d.L.L, 0) > 480)) U.bloki(linia2, duze, { ile: 1, nrRzedu: 1, pomin: (k) => k.rodzaj === 'tylna' });
      U.bloki(linia2, pr.bloki, pr.ciasno ? { nrRzedu: 1, odstep: 3, odDrogi: 0.9 } : { nrRzedu: 1 });
      if (pr.wGlebi?.length) blokiWGlebi(U, Sz, pr.wGlebi, zs);
      U.rzedy(linia2, pr.lista, pr.reszta, 'wnetrze', 1, P);
    }
    if (zTylem) {
      U.rzedy(T.linie(B.os + B.pol + 0.4), pr.lista, pr.reszta, 'wnetrze', 4, P);
      U.rzedy(T.linie(B.os - B.pol - 0.4).map((l) => l.odwrocona()), pr.lista, pr.reszta, 'wnetrze', 3, P);
    }
    return U.out;
  };
  if (zostaja) { const U = nowy(); for (const b of zostaja) U.stoi(b); U.przetnijDrogi((k) => k.rodzaj === 'tylna' || k.rodzaj === 'glowna'); return postaw(U, null); }
  const out = postaw(nowy(), pr.duze || []);
  if (!strefa.przejazdy?.length) return out;
  // droga strefy z tyłu wycina domy, które na niej stoją, i ich najbliższych sąsiadów w pierwszym rzędzie: tam rząd układa się na nowo
  // do samej drogi; reszta osiedla zostaje
  const U = nowy(), pas = strefa.przejazdy.map((q) => prostokat4(q.x, q.y, q.obrot, q.dl, q.gl));
  for (const q of pas) U.Z.dodaj(q, { rodzaj: 'przejazd' });
  for (const b of out) { const R = rzutBudynku(b), z = b.rola === 'pierzeja' ? 26 : 0; if (!R.some((r) => pas.some((q) => !rozdzielone(q, r, z)))) U.stoi(b, R); }
  if (U.out.length < out.length) { if (pr.duze?.length || pr.centra?.length) U.przetnijDrogi((k) => k.rodzaj === 'tylna' || k.rodzaj === 'glowna'); postaw(U, null); }
  return U.out;
}
