// City builder — AGENCI, JAZDA: każde auto osobno na pasach i skrzyżowaniach (`agenciSiec.js`), stały krok 0,1 s. Czysty JS, bez three,
// DOM i Math.random; ten sam stan i te same zlecenia dają ten sam ruch.
//
//  - ODSTĘP I PRĘDKOŚĆ: model IDM (jak na autostradzie dema): auto widzi poprzednika na swoim torze, także za skrzyżowaniem.
//  - SKRZYŻOWANIE rozdaje przejazd: auto prosi o swój łącznik przed linią stopu i dostaje go, gdy żaden krzyżujący się tor nie jest
//    zajęty, a ZA skrzyżowaniem jest miejsce. Dlatego nikt nie staje na środku i korek nie blokuje poprzecznej drogi. Aleja i arteria mają
//    światła dopasowane do ruchu, na rondzie pierwszeństwo ma pierścień, reszta jedzie według kolejności przyjazdu.
//  - PAS: do skrętu trzeba stać na właściwym. Kto nie może zmienić pasa, dostaje miejsce od sąsiada.
//  - POSESJA: auto wyjeżdża z garażu przez chodnik w prawo albo (droga bez pasa zieleni) w lewo i tak samo wjeżdża u celu.
//  - ZATOR nie trwa wiecznie: czoło kolejki szuka innej drogi, a na końcu zjeżdża do najbliższego garażu (`AGENCI.zator`).
//
// Położenie auta to `s` — droga PRZODU auta po elemencie `el` (pas albo łącznik). Auta jednego elementu tworzą listę od czoła
// (`glowa`) do końca (`ogon`): `przed` i `za` to sąsiedzi.
import { AGENCI, POJAZDY, los01 } from './agenciLiczby.js';
import { SKRZ, RUCH, naElemencie, gladkoNaElemencie, naSasiednim, drogaNaLuku, wysokoscNa, miejscaKolizji } from './agenciSiec.js';
import { gladkoNaTorze } from './agenciOsiedla.js';
import { utworzTrasy, drzewo, drzewoPuste, nastepny, odswiezTrasy } from './agenciTrasy.js';
import { odPrzodu } from './agenciKola.js';
import { PRZEKROJE, krawedzPasa, krawedzJezdni, osPasa } from '../cityPlan/grunt/przekroje.js';

/** Co robi auto: 0 — wolne miejsce, wyjeżdża z garażu, jedzie, skręca do garażu (jeszcze na pasie), jest już za krawężnikiem. */
export const STAN = Object.freeze({ wolne: 0, wyjazd: 1, jazda: 2, wjazd: 3, garaz: 4 });

const J = AGENCI.jazda, Q = AGENCI.skrzyzowania, Z = AGENCI.zmianaPasa, Br = AGENCI.brama, Sy = AGENCI.sygnal, Bu = AGENCI.budowa, HALF = Math.PI / 2;
/** Najszerszy pojazd z odstępem [m]: tyle zostawia sobie sąsiad na zwężonej jezdni. */
const SZEROKI = 3.2;
/** Tyle metrów wzdłuż drogi zajmuje skręt do garażu. */
const X = 8;
const POLA = {
  stan: Uint8Array, typ: Uint8Array, el: Int32Array, s: Float64Array, v: Float64Array, a: Float32Array, dl: Float64Array, przysp: Float64Array, chce: Float64Array,
  przed: Int32Array, za: Int32Array, cel: Int32Array, sCel: Float64Array, lewy: Uint8Array, nast: Int8Array, lac: Int32Array, trzyma: Int32Array, prosba: Float64Array,
  stoi: Float64Array, bok: Float64Array, bokU: Float64Array, bokL: Float64Array, faza: Float64Array, bokP: Float64Array, uprz: Int32Array, uprzT: Float64Array, pasT: Float64Array, start: Float64Array, ideal: Float64Array,
  ziarno: Int32Array, nr: Int32Array, sMan: Float64Array, skret: Float64Array, zlyPas: Float64Array, droga: Float64Array, vMaks: Float32Array, stopS: Float64Array, stopT: Float64Array, wKroku: Int32Array, wej: Float64Array, sWej: Float64Array, vWyj: Float32Array,
  // na sygnale; odsunięcie w prawo od osi pasa [m] i jego prędkość; do kiedy robi miejsce wozowi na sygnale
  // wóz, który staje przy krawężniku: czy, i jak daleko w bok od osi pasa [m]
  park: Uint8Array, latP: Float64Array,
  syg: Uint8Array, obok: Uint8Array, wozS: Float64Array, wozV: Float32Array, wozI: Int32Array, lacT: Float64Array, lat: Float64Array, latV: Float32Array, bokiT: Float64Array
};

export function utworzJazde(S, { miejsc = 4096 } = {}) {
  const A = {
    S, R: utworzTrasy(S), czas: 0, nrKroku: 0, n: 0, miejsc, maks: 0, wolne: [], nrAuta: 0, dane: new Array(miejsc).fill(null), czekaja: [], skonczone: [], duchy: [], bramy: new Map(), naSygnale: [], skraje: [], postoje: [],
    glowa: new Int32Array(S.nE).fill(-1), ogon: new Int32Array(S.nE).fill(-1), ile: new Int32Array(S.nE), wDrodze: new Float64Array(S.nP), wyszedl: new Int32Array(S.nP).fill(-1),
    zajety: new Int32Array(S.nE - S.nP), swFaza: new Int32Array(S.skrz.length), swZmiana: new Uint8Array(S.skrz.length), swOd: new Float64Array(S.skrz.length), swTrwa: new Float64Array(S.skrz.length).fill(Q.swiatla.najmniej), swBylo: new Float64Array(S.nE - S.nP), rez: new Int32Array(S.nE - S.nP),
    naLuku: new Int32Array(S.luki.length), przejechalo: new Int32Array(S.luki.length),
    // pasy dla pieszych, dwa numery na łuk (`pasyWolne`), a trzeci na przejście poza pasami: ilu na nich jest, do kiedy proszą o przepuszczenie, od kiedy idą, kiedy czekało na nich auto, do kiedy przerwa
    naPasach: new Int16Array(3 * S.luki.length), pasyTeraz: new Int16Array(3 * S.luki.length), pasyProsi: new Float64Array(3 * S.luki.length), pasyOd: new Float64Array(3 * S.luki.length), pasyAuto: new Float64Array(3 * S.luki.length).fill(-1e9), pasyPrzerwa: new Float64Array(3 * S.luki.length),
    stat: { ruszylo: 0, dojechalo: 0, utknelo: 0, bezDrogi: 0, zniklo: 0, zmianyPasa: 0, objazdy: 0, sumaS: 0, sumaIdeal: 0, najStoi: 0 }
  };
  for (const [k, T] of Object.entries(POLA)) A[k] = new T(miejsc);
  if (!S.wchodza) { S.wchodza = S.luki.map(() => []); S.laczniki.forEach((l, c) => S.wchodza[S.lukPasa[l.do]].push(c)); }
  return A;
}

// ------------------------------------------------------------------------------------------------ listy aut na elementach

function odepnij(A, i) {
  const { przed, za, glowa, ogon, ile } = A, e = A.el[i], p = przed[i], z = za[i];
  if (p >= 0) za[p] = z; else glowa[e] = z;
  if (z >= 0) przed[z] = p; else ogon[e] = p;
  ile[e]--; przed[i] = za[i] = -1;
}
/** Wpina auto `i` na element `e` w miejscu wynikającym z drogi `s` (szuka od końca kolejki). */
function wepnij(A, i, e, s) {
  const { przed, za, glowa, ogon, ile } = A, S = A.s;
  let p = ogon[e], z = -1;
  while (p >= 0 && S[p] < s) { z = p; p = przed[p]; }
  A.el[i] = e; S[i] = s; przed[i] = p; za[i] = z;
  if (p >= 0) za[p] = i; else glowa[e] = i;
  if (z >= 0) przed[z] = i; else ogon[e] = i;
  ile[e]++;
}
function zwolnijLacznik(A, i) { if (A.trzyma[i] >= 0) { A.zajety[A.trzyma[i]]--; A.trzyma[i] = -1; } }
/** Cofa przydział przejazdu, którego auto jeszcze nie zaczęło. */
function oddajPrzejazd(A, i) { const c = A.lac[i]; if (c < 0) return; A.zajety[c]--; A.rez[c]--; A.wDrodze[A.S.lacDo[c]] -= A.dl[i] + J.s0; A.lac[i] = -1; A.prosba[i] = -1; }

function nowe(A) {
  if (A.wolne.length) return A.wolne.pop();
  if (A.maks >= A.miejsc) {
    const m = A.miejsc * 2;
    for (const [k, T] of Object.entries(POLA)) { const t = new T(m); t.set(A[k]); A[k] = t; }
    A.dane.length = m; A.dane.fill(null, A.miejsc); A.miejsc = m;
  }
  return A.maks++;
}
/** Koniec podróży auta `i`. */
function zakoncz(A, i, utknal = false) {
  const st = A.stat, czas = A.czas - A.start[i];
  if (utknal) st.utknelo++; else st.dojechalo++;
  st.sumaS += czas; st.sumaIdeal += A.ideal[i];
  const k = { dane: A.dane[i], czas, ideal: A.ideal[i], utknal, nr: A.nr[i], typ: A.typ[i], droga: A.droga[i], brama: null, luk: null };
  if (A.stan[i] === STAN.garaz) k.brama = zaKraweznikiem(A.S, A.el[i], A.sMan[i], A.sMan[i] + X, A.bokP[i], A.bokP[i] > 0 ? 1 : -1);
  if (k.brama) { naElemencie(A.S, A.el[i], Math.min(A.S.L[A.el[i]], A.sMan[i] + X / 2), _t); const D = Math.abs(doGarazu(A, i)); k.luk = { r: Math.min(X, D), prosto: Math.max(0, D - X), ux: _t[3], uy: _t[4] }; }
  A.skonczone.push(k);
  usun(A, i);
}
function usun(A, i, stoi = false) {
  if (A.stan[i] !== STAN.garaz) odepnij(A, i);
  if (A.syg[i]) { A.syg[i] = 0; A.naSygnale.splice(A.naSygnale.indexOf(i), 1); }
  if (A.park[i]) { A.park[i] = 0; if (!stoi) zwolnijPostoj(A, A.nr[i]); }
  if (A.lac[i] >= 0) oddajPrzejazd(A, i);
  // auto na łączniku ma jeszcze zarezerwowane miejsce za skrzyżowaniem
  if (A.el[i] >= A.S.nP && A.stan[i] !== STAN.garaz) A.wDrodze[A.S.lacDo[A.el[i] - A.S.nP]] -= A.dl[i] + J.s0;
  zwolnijLacznik(A, i);
  A.stan[i] = STAN.wolne; A.dane[i] = null; A.wolne.push(i); A.n--;
}

// ------------------------------------------------------------------------------------------------ droga i pas

/** Wybór następnego skrętu po wjeździe na łuk (−1 — cel jest na tym łuku). `mimo` — nie da się tam teraz wjechać, więc jedzie naokoło. */
function wybierzSkret(A, i, mimo = false) {
  const { S, R } = A, a = S.lukPasa[A.el[i]];
  A.prosba[i] = -1; A.wej[i] = A.czas; A.sWej[i] = A.s[i]; A.zlyPas[i] = 0;
  if (!mimo && A.cel[i] === a && A.s[i] < A.sCel[i] - X + 1) { A.nast[i] = -1; return; }
  if (A.cel[i] === R.port && S.luki[a].do === S.port) { A.nast[i] = -1; return; }
  const j = A.syg[i] ? drzewoPuste(R, A.cel[i]).n1[a] : nastepny(R, drzewo(R, A.cel[i], A.czas), a, A.ziarno[i]);
  A.nast[i] = j < 0 ? (S.nast[a].length ? 0 : -1) : j;
}
/** Bity pasów, z których auto dojedzie tam, dokąd chce. */
function dobrePasy(A, i) {
  const S = A.S, a = S.lukPasa[A.el[i]], L = S.luki[a];
  if (A.nast[i] >= 0) return S.nast[a][A.nast[i]].maska;
  if (A.cel[i] === A.R.port) return (1 << L.n) - 1;
  return A.lewy[i] && !A.park[i] ? 1 : 1 << (L.n - 1);
}
/** Wóz na budowę nie zmienia już pasa tuż przed zjazdem na chodnik ani na nim: tor zaczyna się na skrajnym pasie. */
function przyStanowisku(A, i, a) { const m = A.dane[i].budowa.B.miejsce; return m.S === A.S && a === A.S.lukPasa[m.e] && A.s[i] > m.tor.s1 - 6 && A.s[i] - A.dl[i] < m.tor.s4; }
/** Czy na pasie `e` jest miejsce dla auta z przodem w `s`: `luz` — mnożnik ostrożności. Zostawia sąsiadów w `A._p`, `A._z`. */
function miejsceNaPasie(A, i, e, s, luz) {
  const { przed, ogon, v, dl } = A, S = A.s;
  let p = ogon[e], z = -1;
  while (p >= 0 && S[p] < s) { z = p; p = przed[p]; }
  A._p = p; A._z = z;
  const vi = v[i];
  if (p >= 0 && S[p] - dl[p] - s < 1 + luz * (0.25 * vi + Math.max(0, vi - v[p]) * 1.4)) return false;
  if (z >= 0 && s - dl[i] - S[z] < 1 + luz * (0.35 * v[z] + Math.max(0, v[z] - vi) * 1.9)) return false;
  return true;
}
/** Próba zmiany pasa auta `i` (raz na pół sekundy). */
function zmienPas(A, i) {
  const S = A.S, e = A.el[i], a = S.lukPasa[e], L = S.luki[a], k = S.nrPasa[e], dobre = dobrePasy(A, i), teraz = A.czas;
  if (L.n < 2 || A.lac[i] >= 0 || A.bok[i] !== 0 || A.s[i] < A.dl[i] + 1.5 || A.syg[i] || A.bokiT[i] > teraz || (A.dane[i]?.budowa && przyStanowisku(A, i, a))) return;   // tył musi zejść ze skrzyżowania
  const kon = A.nast[i] < 0 ? (A.cel[i] === A.R.port ? 1e9 : A.sCel[i] - X) : S.L[e] - S.stopOd[e], zostalo = kon - A.s[i];
  let cel = -1;
  // zamknięty skrajny pas: zjeżdża z niego zawczasu, a obok niego nikt na niego nie wraca
  const Zm = A.skraje.length ? A.skraje.find((q) => q.pas && q.a === a) : null, obok = !!Zm && A.s[i] > Zm.od - Bu.zamkniecie[0] && A.s[i] - A.dl[i] < Zm.doo + 1, ucieka = obok && k === L.n - 1 && A.s[i] < Zm.od;
  const musi = ucieka || !((dobre >> k) & 1);
  if (ucieka) cel = k - 1; else if (musi) { for (let d = 1; d < 4 && cel < 0; d++) { if (k - d >= 0 && (dobre >> (k - d)) & 1) cel = k - 1; else if (k + d < L.n && (dobre >> (k + d)) & 1) cel = k + 1; } } else {
    // z własnej woli: sąsiedni pas, na którym jest wyraźnie luźniej
    const p = A.przed[i];
    if (p < 0 || teraz - A.pasT[i] < 6 || zostalo < 25) return;
    const odst = A.s[p] - A.dl[p] - A.s[i];
    if (A.v[i] > 0.75 * S.v[e] || odst > 30) return;
    let naj = odst + 14;
    for (const q of [k - 1, k + 1]) {
      if (q < 0 || q >= L.n || (!((dobre >> q) & 1) && zostalo < 350)) continue;
      const f = L.pas0 + q, s = naSasiednim(S, e, f, A.s[i]);
      let t = A.ogon[f]; while (t >= 0 && A.s[t] < s) t = A.przed[t];
      const o = t < 0 ? 1e4 : A.s[t] - A.dl[t] - s;
      if (o > naj) { naj = o; cel = q; }
    }
  }
  if (cel < 0 || (obok && cel === L.n - 1)) return;
  const f = L.pas0 + cel, s = Math.min(S.L[f] - 0.1, naSasiednim(S, e, f, A.s[i])), blisko = musi && (ucieka ? Zm.od - A.s[i] < 60 : zostalo < 110);
  if (miejsceNaPasie(A, i, f, s, musi && (blisko || A.v[i] < 2) ? 0.55 : 1)) {
    const zTylu = A.za[i];
    if (A.bokP[i] !== 0) A.sMan[i] += s - A.s[i];
    odepnij(A, i); wepnij(A, i, f, s);
    A.bok[i] = odsuniecie(A, i) + (k - cel) * (L.rondo ? krawedzJezdni(PRZEKROJE[L.klasa]) : PRZEKROJE[L.klasa].w); A.bokU[i] = 0; A.bokL[i] = Math.max(A.dl[i] > 8 ? 1.7 * Z.droga : Z.droga, A.v[i] * Z.czas); A.pasT[i] = teraz; A.stat.zmianyPasa++;
    // auto za mną na starym pasie widzi mnie jeszcze przez chwilę
    if (zTylu >= 0) { A.uprz[zTylu] = i; A.uprzT[zTylu] = teraz + Z.uprzejmosc; }
  } else if (blisko) {
    // Kto stoi na złym pasie, tamuje wszystkich za sobą: po kilku sekundach jedzie tam, dokąd prowadzi jego pas, i wraca inną ulicą.
    if (A.v[i] < 1 && !ucieka) { A.zlyPas[i] += 0.5; if (A.zlyPas[i] >= Z.naZlym && innySkret(A, i, e)) return; } else A.zlyPas[i] = 0;
    // sąsiad z tyłu robi miejsce, a ja ustawiam się za tym z przodu, jeżeli jedzie
    if (A._z >= 0 && A.stan[A._z] === STAN.jazda) { A.uprz[A._z] = i; A.uprzT[A._z] = teraz + Z.uprzejmosc; }
    if (A._p >= 0 && A.v[A._p] > 0.5 && A.s[A._p] - A.dl[A._p] - s < 4) { A.uprz[i] = A._p; A.uprzT[i] = teraz + Z.uprzejmosc; }
  }
}
/** Najszybsza droga do celu z pasa, na którym auto stoi. False — ten pas donikąd nie prowadzi. */
function innySkret(A, i, e) {
  const S = A.S, a = S.lukPasa[e], k = S.nrPasa[e], N = S.nast[a], D = drzewo(A.R, A.cel[i], A.czas);
  let naj = Infinity, jn = -1;
  for (let j = 0; j < N.length; j++) { if (!((N[j].maska >> k) & 1)) continue; const w = D.T[N[j].luk] + A.R.przejazd[a][j]; if (w < naj) { naj = w; jn = j; } }
  A.zlyPas[i] = 0;
  if (jn < 0) return false;
  A.nast[i] = jn; A.prosba[i] = -1; A.stat.objazdy++;
  return true;
}

// ------------------------------------------------------------------------------------------------ skrzyżowania

const kandV = new Int32Array(64), kandC = new Int32Array(64), kandW = new Float64Array(64), roszcz = new Int32Array(64);
/** Rozdaje przejazdy na wszystkich skrzyżowaniach. */
function krokSkrzyzowan(A) {
  const { S, glowa, za, lac, nast, prosba, ile, zajety, wDrodze, ogon, v, dl, czas } = A, s = A.s, nP = S.nP;
  for (const K of S.skrz) {
    if (!K.wej.length) continue;
    const swiatla = K.typ === SKRZ.swiatla, id = K.id;
    if (!K.kolizje) miejscaKolizji(S, K);
    if (swiatla && (A.nrKroku + id) % 5 === 0) krokSwiatel(A, K);
    let n = 0;
    for (const a of K.wej) {
      const L = S.luki[a], N = S.nast[a];
      if (!N.length) continue;
      for (let k = 0; k < L.n; k++) {
        const e = L.pas0 + k;
        if (!ile[e]) continue;
        let i = glowa[e];
        while (i >= 0 && lac[i] >= 0) { if (v[i] < 0.2 && czas - A.lacT[i] > Q.przydzial) { oddajPrzejazd(A, i); break; } i = za[i]; }
        // ktoś bez przydziału zmienił pas przed auto z przydziałem: tamto i tak nie ruszy, a jego tor blokowałby skrzyżowanie i pieszych
        if (i >= 0) { const j = za[i]; if (j >= 0 && lac[j] >= 0) oddajPrzejazd(A, j); }
        if (i < 0 || nast[i] < 0 || A.stan[i] !== STAN.jazda || A.syg[i] || A.bokiT[i] > czas) continue;
        const D = S.L[e] - S.stopOd[e] - s[i];
        // na zielonym przydział przychodzi z daleka, żeby kolejka rozpędzała się bez hamowania przed linią
        if (D > (v[i] * v[i]) / 4.4 + (swiatla ? 14 + 3 * v[i] : 10)) continue;
        const c = N[nast[i]].lac[k];
        if (c < 0) continue;                                                   // stoi na złym pasie
        if (prosba[i] < 0) prosba[i] = czas;
        const r = S.laczniki[c].ruch;
        const czerwone = swiatla && !zielone(A, K, c);
        // kolejność: rondo — pierścień przed wlotem; światła — najpierw zielone; dalej kto pierwszy
        const waga = prosba[i] + (K.typ === SKRZ.rondo && !L.rondo ? 1e5 : 0) + (czerwone ? 1e5 : 0);
        let q = n++;
        while (q > 0 && kandW[q - 1] > waga) { kandV[q] = kandV[q - 1]; kandC[q] = kandC[q - 1]; kandW[q] = kandW[q - 1]; q--; }
        kandV[q] = i; kandC[q] = c; kandW[q] = waga;
        if (n >= 64) break;
      }
    }
    let nr = 0;
    // wóz na sygnale jedzie pierwszy: nikt nowy nie dostaje przejazdu, który by go przeciął
    for (const i of A.naSygnale) {
      const e = A.el[i];
      if (e >= nP || nast[i] < 0 || A.stan[i] !== STAN.jazda || S.luki[S.lukPasa[e]].do !== id) continue;
      // korytarz jest jeden: wóz za drugim, który przejazdu jeszcze nie ma, nie trzyma mu go przed nosem. Bez tego oba stały do końca doby, a z nimi całe skrzyżowanie.
      if (lac[i] >= 0 && v[i] < 0.2 && czas - A.lacT[i] > Q.przydzial) oddajPrzejazd(A, i);
      if (A.wozS[i] < 1e3 && lac[A.wozI[i]] < 0) { if (lac[i] >= 0) oddajPrzejazd(A, i); continue; }
      if (lac[i] >= 0 || S.L[e] - s[i] > Sy.przed) continue;
      const c = S.nast[S.lukPasa[e]][nast[i]].lac[S.nrPasa[e]];
      if (c < 0) continue;
      roszcz[nr++] = c;
      const kf = S.konflikty[c], dojazd = S.L[e] - s[i];
      let zle = dojazd > (v[i] * v[i]) / 4.4 + 18 + 2 * v[i];
      for (let u = 0; u < kf.length && !zle; u++) if (zajety[kf[u]] > 0 && !minie(A, i, c, u, dojazd)) zle = true;
      if (!zle) { lac[i] = c; A.lacT[i] = czas; zajety[c]++; A.rez[c]++; wDrodze[S.lacDo[c]] += dl[i] + J.s0; }
    }
    for (let q = 0; q < n; q++) {
      const i = kandV[q], c = kandC[q], l = S.laczniki[c], d = l.do;
      const czerw = swiatla && !zielone(A, K, c);
      if (czerw && (l.ruch !== RUCH.prawo || v[i] > 6 || A.swZmiana[id])) continue;   // w prawo wolno na czerwonym, ale powoli
      // kto stoi już przodem na pasach, musi z nich zjechać
      if ((S.L[l.z] - s[i] > 5.4 && piesiNa(A, 2 * S.lukPasa[l.z] + 1)) || piesiNa(A, 2 * S.lukPasa[d])) continue;
      // miejsce za skrzyżowaniem (kto tam jedzie, ten je zaraz zwolni): razem z odstępem, bo auto stojące tyłem na skrzyżowaniu blokuje wszystkie tory
      if (S.ukryty[c]) {
        // przejazd przez cytadelę trwa prawie minutę: wjeżdża, kto mieści się w bramie, a na miejsce za nią czeka w środku (`dalej`)
        const t = ogon[S.nP + c]; if (t >= 0 && s[t] - dl[t] < J.s0) continue;
      } else { const t = ogon[d], wolno = (t >= 0 ? s[t] - dl[t] + v[t] * 1.6 : S.L[d] + 50) - wDrodze[d]; if (wolno < dl[i] + J.s0 + 1) continue; }
      let zle = false, roszczone = false;
      const kf = S.konflikty[c], dojazd = S.L[l.z] - s[i];
      for (let u = 0; u < kf.length; u++) if (zajety[kf[u]] > 0 && !minie(A, i, c, u, dojazd)) { zle = true; break; }
      if (!zle) for (let u = 0; u < nr; u++) if (kf.includes(roszcz[u])) { roszczone = true; break; }
      if (zle || roszczone) { if (!czerw && czas - prosba[i] > Q.cierpliwosc * (K.typ === SKRZ.rondo ? 1.8 : 1) && nr < 64) roszcz[nr++] = c; continue; }
      lac[i] = c; A.lacT[i] = czas; zajety[c]++; A.rez[c]++; wDrodze[d] += dl[i] + J.s0;
    }
  }
}
/** Czy ktoś idzie pasami `z` albo prosi o przepuszczenie; zapamiętuje, że auto na to czeka. */
function piesiNa(A, z) { if (!A.naPasach[z] && A.pasyProsi[z] <= A.czas) return false; A.pasyAuto[z] = A.czas; return true; }
/**
 * PASY DLA PIESZYCH przy skrzyżowaniu mają osobny numer na każdy kierunek ruchu: 2 × łuk — na jego początku (auta zjeżdżają ze skrzyżowania), + 1 — na końcu (auta
 * dojeżdżają). Czy pieszy, który potrzebuje `ile` s, może wejść na pasy `z`: nikt z przydziałem przez nie nie pojedzie i nikt na nich nie stoi. Na zielonym aut
 * czeka, aż przejadą, chyba że już o to prosił: wtedy stoją i to one czekają na niego.
 */
export function pasyWolne(A, z, ile) {
  const { S, glowa, za, ogon, lac, el, s, dl, v, wyszedl, stan } = A, a = z >> 1, L = S.luki[a];
  if (!(z & 1)) {
    for (const c of S.wchodza[a]) if (A.zajety[c] > 0) return false;
    for (let k = 0; k < L.n; k++) { const t = ogon[L.pas0 + k]; if (t >= 0 && s[t] - dl[t] < 5.5) return false; }
    return true;
  }
  const K = S.skrz[L.do], sw = K.typ === SKRZ.swiatla && A.pasyProsi[z] <= A.czas;
  for (let k = 0; k < L.n; k++) {
    const e = L.pas0 + k, w = wyszedl[e];
    if (w >= 0 && stan[w] === STAN.jazda && el[w] >= S.nP && S.lacZ[el[w] - S.nP] === e && s[w] - dl[w] < 0) return false;   // tył jeszcze na pasach
    for (let i = glowa[e]; i >= 0; i = za[i]) {
      const D = S.L[e] - s[i];
      if (D > 70) break;
      if (D < 5.2 || A.syg[i]) return false;
      if (lac[i] >= 0) { if ((D - 5) / Math.max(4, v[i]) < ile + 1) return false; } else if (sw && A.nast[i] >= 0 && D < 40) { const c = S.nast[a][A.nast[i]].lac[k]; if (c >= 0 && zielone(A, K, c)) return false; }
    }
  }
  return true;
}
/**
 * Czy auto `i`, które ma do skrzyżowania `dojazd` metrów, może już ruszyć torem `c`, choć ktoś jedzie torem `S.konflikty[c][u]`: tamten musi minąć wspólne
 * miejsce, zanim to auto tam dojedzie. Kto ma przydział, a jeszcze nie wjechał, zawsze ma pierwszeństwo.
 */
function minie(A, i, c, u, dojazd) {
  const { S } = A, j = S.konflikty[c][u];
  if (A.rez[j] > 0) return false;
  const wyj = S.kolWyj[c][u], v = A.v[i], d = dojazd + S.kolWej[c][u], kiedy = (Math.sqrt(v * v + 4.4 * d) - v) / 2.2;
  let t = A.ogon[S.nP + j], tyl;
  if (t >= 0) tyl = A.s[t] - A.dl[t]; else { t = A.ogon[S.lacDo[j]]; if (t < 0 || A.trzyma[t] !== j) return false; tyl = S.L[S.nP + j] + A.s[t] - A.dl[t]; }
  return tyl > wyj || (wyj - tyl) / Math.max(2, A.v[t]) + 0.8 < kiedy;
}
/** Czy łącznik `c` skrzyżowania ze światłami ma teraz zielone. */
export const zielone = (A, K, c) => !A.swZmiana[K.id] && ((A.S.fazyLacz[c] >> A.swFaza[K.id]) & 1) === 1;
const wagaFazy = new Float64Array(16), kolejkaFazy = new Float64Array(16);
/**
 * ŚWIATŁA PATRZĄ NA KOLEJKI (dwa razy na sekundę): zielone dostaje faza, w której ruszy najwięcej aut. Liczą się tylko ci, którzy naprawdę
 * pojadą: auto za kimś, kto w tej fazie stoi, nie liczy się, tak samo jak pas, za którym nie ma miejsca. Czas od ostatniego zielonego dla danego
 * skrętu dodaje wagi, a zielone ma górną granicę, więc boczna ulica też się doczeka. Zmiana kosztuje kilka sekund, dlatego nowa faza musi być
 * wyraźnie lepsza, a zielone trwa przynajmniej tyle, ile potrzebuje najdłuższa kolejka: przy samych krótkich ruszałby po jednym autobusie na zmianę.
 */
function krokSwiatel(A, K) {
  const { S, za, nast, lac, swBylo } = A, s = A.s, id = K.id, t = A.czas - A.swOd[id], Zs = Q.swiatla, W = wagaFazy, Kf = kolejkaFazy, nF = K.fazy.length;
  if (A.swZmiana[id]) {
    // nie czeka, aż opustoszeje całe skrzyżowanie: kto rusza na zielonym, i tak czeka, aż zwolnią się tory, które przecina
    if (t < Q.czyszczenie) return;
    A.swZmiana[id] = 0; A.swOd[id] = A.czas;
    return;
  }
  for (const c of K.fazy[A.swFaza[id]]) swBylo[c] = A.czas;
  if (t < A.swTrwa[id]) return;
  W.fill(0, 0, nF); Kf.fill(0, 0, nF);
  for (const a of K.wej) for (let k = 0, L = S.luki[a]; k < L.n; k++) {
    const e = L.pas0 + k, od = S.L[e] - Zs.widzi;
    let maska = (1 << nF) - 1, n = 0, dlug = 0;                                // fazy, w których rusza cały początek kolejki aż do tego auta
    for (let i = A.glowa[e]; i >= 0 && s[i] > od && n < Zs.doGrupy; i = za[i]) {
      if (nast[i] < 0 || lac[i] >= 0) continue;                                // skręca do garażu albo już jedzie
      const c = S.nast[a][nast[i]].lac[k];
      if (c < 0) break;
      const d = S.lacDo[c], z = A.ogon[d], wolno = (z >= 0 ? s[z] - A.dl[z] + A.v[z] * 3 : S.L[d]) - A.wDrodze[d];
      if (wolno < 8 + n * 7) break;
      maska &= S.fazyLacz[c];
      if (!maska) break;
      // w prawo jedzie się też na czerwonym, więc takie auto prosi słabiej
      const czeka = A.czas - swBylo[c], w = (S.laczniki[c].ruch === RUCH.prawo ? 0.4 : 1) * (1 + czeka / Zs.cierpliwosc + (czeka / Zs.zaDlugo) ** 3);
      dlug += (A.dl[i] + J.s0) / 7;
      for (let f = 0; f < nF; f++) if ((maska >> f) & 1) { W[f] += w; if (dlug > Kf[f]) Kf[f] = dlug; }
      n++;
    }
  }
  const f0 = A.swFaza[id], dosc = t > Zs.najdluzej;
  let naj = -1;
  for (let f = 0; f < nF; f++) if (f !== f0 && W[f] > (naj < 0 ? 0 : W[naj]) + 1e-9) naj = f;
  if (naj < 0 || (!dosc && W[naj] < W[f0] * Zs.lepsza + Zs.zapas * (W[f0] > 0 ? 1 : 0))) return;
  A.swFaza[id] = naj; A.swZmiana[id] = 1; A.swOd[id] = A.czas; A.swTrwa[id] = Math.min(Zs.najdluzej, Math.max(Zs.najmniej, Zs.rozruch + Zs.naAuto * Kf[naj]));
  // żółte: kto zdąży łagodnie stanąć, oddaje przejazd, reszta przejeżdża
  for (const a of K.wej) for (let k = 0, L = S.luki[a]; k < L.n; k++) {
    const e = L.pas0 + k, stop = S.L[e] - S.stopOd[e];
    for (let i = A.glowa[e]; i >= 0; i = za[i]) { if (lac[i] >= 0 && !((S.fazyLacz[lac[i]] >> naj) & 1) && stop - s[i] > (A.v[i] * A.v[i]) / 5 + 1) oddajPrzejazd(A, i); }
  }
}

// ------------------------------------------------------------------------------------------------ krok

/** Przyspieszenie IDM: prędkość, prędkość docelowa, odstęp, różnica prędkości, przyspieszenie auta. */
function idm(v, v0, odst, dv, a) {
  const g = odst < 0.2 ? 0.2 : odst, sz = J.s0 + Math.max(0, v * J.t + (v * dv) / (2 * Math.sqrt(a * J.b))), u = v / v0, w = u * u, wolna = v > v0 ? Math.max(-J.b, a * (1 - w * w)) : a * (1 - w * w), q = sz / g;
  return wolna - a * q * q;
}

/** Jeden krok jazdy (`AGENCI.krok` s). */
export function krokJazdy(A) {
  const dt = AGENCI.krok;
  A.czas += dt; A.nrKroku++;
  if (A.naSygnale.length) krokSygnalu(A);
  krokSkrzyzowan(A);
  ruch(A, dt);
  krokDuchow(A, dt);
  krokWyjazdow(A);
  if (A.nrKroku % 10 === 0) czasyLukow(A);
  odswiezTrasy(A.R, A.czas);
}

function ruch(A, dt) {
  const { S, glowa, ogon, za, ile, v, dl, el, stan, przysp, chce, lac, nast, uprz, uprzT, bok, wyszedl, stoi, trzyma } = A, s = A.s, nP = S.nP, nE = S.nE, krok = A.nrKroku, teraz = A.czas;
  for (let e = 0; e < nE; e++) {
    if (!ile[e]) continue;
    const pas = e < nP, Le = S.L[e], ve = S.v[e], zajete = pas && A.skraje.length ? A.skraje.find((q) => q.a === S.lukPasa[e]) : null;
    for (let i = glowa[e], przed = -1; i >= 0;) {
      const nastepneAuto = za[i];
      if (A.wKroku[i] === krok) { przed = i; i = nastepneAuto; continue; }       // właśnie wjechało z innego elementu
      A.wKroku[i] = krok;
      const tor = A.dane[i]?.budowa ? torWozu(A, i) : null, wLewo = zajete && !zajete.pas ? zwezenie(A, i, e, zajete) : 0;
      if (tor) { A.lat[i] = bokToru(tor, s[i] - dl[i] / 2); A.latV[i] = 0; } else if (A.lat[i] !== 0 || wLewo > 0 || A.syg[i] || A.bokiT[i] > teraz) odsuwa(A, i, e, dt, wLewo);
      if (stan[i] === STAN.wyjazd || stan[i] === STAN.wjazd) { podjazd(A, i, e, przed, dt); if (el[i] === e && stan[i] !== STAN.garaz && stan[i] !== STAN.wolne) przed = i; i = nastepneAuto; continue; }
      const syg = A.syg[i] === 1;
      let v0 = Math.min(A.vMaks[i], ve * chce[i]), odst = 1e4, vp = v[i];
      if (syg) v0 = Math.min(A.vMaks[i], A.obok[i] ? Sy.obok : ve * Sy.razy); else if (A.bokiT[i] > teraz) v0 = Math.min(v0, Sy.wolno);
      if (wLewo > 0) v0 = Math.min(v0, Bu.zwezenie[2]);
      if (tor && s[i] - dl[i] < tor.s4) v0 = Math.min(v0, Math.sqrt(Bu.v * Bu.v + 2 * 1.7 * Math.max(0, tor.s1 - s[i])));
      // korytarzem mija każdego, kto się już odsunął; dalsze pasy i tak mu nie zawadzają
      const mija = syg && !(wLewo > 0) && pas && przed >= 0 && !A.syg[przed] && (S.nrPasa[e] > 1 || Math.abs(A.lat[przed]) > 0.4);
      if (syg && A.wozS[i] < 60 && pas) { odst = A.wozS[i]; vp = A.wozV[i]; if (przed >= 0 && !mija && s[przed] - dl[przed] - s[i] < odst) { odst = s[przed] - dl[przed] - s[i]; vp = v[przed]; } } else if (przed >= 0 && !mija) { odst = s[przed] - dl[przed] - s[i]; vp = v[przed]; } else if (pas) {
        const D = Le - s[i], c = lac[i];
        if (nast[i] >= 0) {
          if (c >= 0) {
            const ce = nP + c, vc = S.v[ce];
            v0 = Math.min(v0, Math.sqrt(vc * vc + 2 * 1.9 * Math.max(0, D)));
            let t = ogon[ce];
            if (t >= 0) { odst = D + s[t] - dl[t]; vp = v[t]; } else { t = ogon[S.lacDo[c]]; if (t >= 0) { odst = D + S.L[ce] + s[t] - dl[t]; vp = v[t]; } }
            // poprzednik z tego pasa skręcił gdzie indziej, ale tyłem jeszcze zagradza wyjazd
            const w = wyszedl[e];
            if (w >= 0 && stan[w] === STAN.jazda && el[w] >= nP && S.lacZ[el[w] - nP] === e && s[w] - dl[w] < 5) { const o = D + s[w] - dl[w]; if (o < odst) { odst = o; vp = v[w]; } }
          } else { odst = Math.max(0.2, D - S.stopOd[e] + J.s0 - 0.3); vp = 0; }
        }
      } else {
        const t = ogon[S.lacDo[e - nP]];
        if (t >= 0) { odst = Le - s[i] + s[t] - dl[t]; vp = v[t]; }
      }
      // cel na tym łuku: zwalnia do skrętu, a gdy nie może skręcić, czeka na miejscu
      let uCelu = false;
      if (pas && nast[i] < 0 && A.cel[i] !== A.R.port) {
        const d = A.sCel[i] - X - s[i];
        if (d < -4) wybierzSkret(A, i); else if (zajete?.pas && !A.lewy[i] && !A.park[i] && A.sCel[i] > zajete.od && d + s[i] < zajete.doo + 1) wybierzSkret(A, i, true); else {                                  // przejechał: wraca naokoło
          const staje = A.park[i] === 1, vc = staje ? 0.5 : A.skret[i];
          v0 = Math.min(v0, Math.sqrt(vc * vc + 2 * 1.7 * Math.max(0, d)));
          if (staje) { if (d < 0.8 && zaparkuj(A, i)) { i = nastepneAuto; continue; } } else if (d < 0.6 && zacznijWjazd(A, i, e)) { przed = i; i = nastepneAuto; continue; }
          uCelu = d < 3;
          const o = d + J.s0 + 0.2;
          // jeszcze nie może skręcić: hamuje zawczasu, jak przed przeszkodą. Kto stanie kawałek za początkiem łuku, ten trafi obok bramy
          if (o < odst && (d < 1.2 || (!staje && d < (v[i] * v[i]) / 6 + 2 && !mozeSkrecic(A, i, e, Math.max(0, d) / Math.max(3, v[i]))))) { odst = Math.max(0.2, o); vp = 0; }
        }
      }
      // drugi wóz przyjechał za wcześnie: kontener nie jest gotowy, więc czeka na pasie przed zjazdem na chodnik
      if (tor && A.park[i] && A.dane[i].budowa.czeka) { const o = tor.s1 - 5 - s[i]; if (o > 0 && o < odst) { odst = o; vp = 0; } }
      if (zajete?.pas) {
        // obok maszyn powoli; kto nie zdążył zjechać z zamkniętego pasa, czeka przed nim, a kto już na nim jest, wyjeżdża
        const D = zajete.od - s[i], w = Bu.zamkniecie[1];
        if (s[i] - dl[i] < zajete.doo) v0 = Math.min(v0, Math.sqrt(w * w + 2 * 1.5 * Math.max(0, D)));
        if (D > -0.5 && D < odst && S.nrPasa[e] === S.luki[S.lukPasa[e]].n - 1 && !syg && !A.dane[i]?.budowa) { odst = Math.max(0.2, D); vp = 0; }
      }
      const am = przysp[i];
      let a = idm(v[i], v0 < 0.5 ? 0.5 : v0, odst, v[i] - vp, am);
      const u = uprz[i];
      if (u >= 0) {
        if (uprzT[i] > teraz && stan[u] !== STAN.wolne && el[u] < nP && pas && S.lukPasa[el[u]] === S.lukPasa[e]) {
          const o = (s[u] * Le) / S.L[el[u]] - dl[u] - s[i];
          if (o > -dl[u]) a = Math.min(a, Math.max(-2.4, idm(v[i], v0, o, v[i] - v[u], am)));
        } else uprz[i] = -1;
      }
      if (A.stopT[i] > teraz) { const o = A.stopS[i] - s[i]; if (o > 0) a = Math.min(a, Math.max(-2.6, idm(v[i], v0, o, v[i], am))); }
      if (a < -J.bMax) a = -J.bMax;
      A.a[i] = a;
      let nv = v[i] + a * dt;
      if (nv < 0) nv = 0;
      const ds = (v[i] + nv) * 0.5 * dt;
      v[i] = nv; s[i] += ds; A.droga[i] += ds;
      if (bok[i] !== 0) { A.bokU[i] += ds / A.bokL[i]; if (A.bokU[i] >= 1) bok[i] = 0; }
      if (nv < 0.3) { if (przed < 0 || uCelu) stoi[i] += dt; } else if (nv > 1.5) stoi[i] = 0;
      if (trzyma[i] >= 0 && pas && s[i] - dl[i] > 0.3) zwolnijLacznik(A, i);
      if (pas && (i + krok) % 5 === 0 && nv < 60) { if (stoi[i] > AGENCI.zator.objazd && przed < 0) zator(A, i, e); if (stan[i] === STAN.jazda && el[i] === e) zmienPas(A, i); }
      if (el[i] !== e || stan[i] === STAN.wolne) { i = nastepneAuto; continue; }
      // wóz na sygnale mija auta na własnym pasie; kolejność na liście zawsze idzie za położeniem, inaczej dwa wozy czekałyby na siebie
      if (przed >= 0 && syg && pas && s[i] > s[przed]) { zamien(A, i, przed); if (s[i] > Le && A.przed[i] < 0) dalej(A, i, e); i = nastepneAuto; continue; }
      if (s[i] > Le && przed < 0) { if (dalej(A, i, e)) { i = nastepneAuto; continue; } }
      przed = i; i = nastepneAuto;
    }
  }
}
// ------------------------------------------------------------------------------------------------ na sygnale

/** Gdzie jest korytarz względem środka pasa `k` łuku `L` (w prawo dodatnio): między lewym pasem a resztą, na jednym pasie przy osi drogi. */
function korytarz(L, k) { const w = PRZEKROJE[L.klasa].w; return L.n > 1 ? (0.5 - k) * w : -0.5 * w; }
/** Wozy na sygnale: kto jest przed nimi, robi miejsce, a wóz sam staje na pasie, z którego skręci. Korytarz jest jeden, więc nikt tego nie widzi. */
function krokSygnalu(A) {
  const { S, bokiT, za, glowa } = A, s = A.s, doo = A.czas + 0.7;
  for (let q = A.naSygnale.length - 1; q >= 0; q--) {
    const i = A.naSygnale[q];
    if (A.stan[i] === STAN.garaz) continue;
    A.obok[i] = 0; A.wozS[i] = 1e4;
    const e = A.el[i], naPasie = e < S.nP, a = S.lukPasa[naPasie ? e : S.lacDo[e - S.nP]], tu = naPasie ? s[i] : -(S.L[e] - s[i]);
    const robMiejsce = (luk, od) => { const L = S.luki[luk]; for (let k = 0; k < L.n; k++) for (let j = glowa[L.pas0 + k]; j >= 0; j = za[j]) { if (A.syg[j] || s[j] < od - 14 || s[j] > od + Sy.przed) continue; bokiT[j] = doo; if (s[j] > od - 6 && s[j] < od + 20 && k < 2) A.obok[i] = 1; } };
    robMiejsce(a, tu);
    // korytarz jest jeden, więc drugi wóz przed nim obowiązuje niezależnie od pasa
    if (naPasie) for (const j of A.naSygnale) { if (j === i || A.stan[j] !== STAN.jazda || A.el[j] >= S.nP || S.lukPasa[A.el[j]] !== a) continue; const o = s[j] - A.dl[j] - s[i]; if (s[j] > s[i] + 0.01 && o < A.wozS[i]) { A.wozS[i] = o; A.wozV[i] = A.v[j]; A.wozI[i] = j; } }
    if (!naPasie || A.stan[i] !== STAN.jazda) continue;
    const zostalo = S.L[e] - s[i];
    if (A.nast[i] >= 0 && zostalo < Sy.przed) robMiejsce(S.nast[a][A.nast[i]].luk, -zostalo);
    const L = S.luki[a], k = S.nrPasa[e], dobre = dobrePasy(A, i);
    if (((dobre >> k) & 1) || A.lac[i] >= 0 || s[i] < A.dl[i] + 1.5) continue;   // tył musi zejść ze skrzyżowania
    for (let d = 1; d < 4; d++) { const c = (dobre >> (k - d)) & 1 && k - d >= 0 ? k - d : k + d < L.n && (dobre >> (k + d)) & 1 ? k + d : -1; if (c < 0) continue; const f = L.pas0 + c, sf = Math.min(S.L[f] - 0.1, naSasiednim(S, e, f, s[i])); if (obokWozu(A, i, f, sf)) break; odepnij(A, i); wepnij(A, i, f, sf); A.lat[i] += (k - c) * PRZEKROJE[L.klasa].w; A.bok[i] = 0; break; }
  }
}
/** Czy na pasie `f` tuż przy miejscu `s` jedzie inny wóz na sygnale: wtedy zmiana pasa czeka, bo dwa wozy nie mieszczą się w korytarzu. */
const obokWozu = (A, i, f, s) => A.naSygnale.some((j) => j !== i && A.el[j] === f && A.stan[j] !== STAN.garaz && A.s[j] > s - A.dl[i] - 5 - A.v[j] && A.s[j] < s + A.dl[j] + 5);
/** Ruch w bok: wóz na sygnale trzyma się korytarza, reszta odsuwa się i wraca na środek pasa. `wLewo` — tyle metrów od zajętego skraju jezdni. */
function odsuwa(A, i, e, dt, wLewo = 0) {
  const S = A.S, pas = e < S.nP, L = pas ? S.luki[S.lukPasa[e]] : null, k = pas ? S.nrPasa[e] : 0, jazda = A.stan[i] === STAN.jazda;
  let cel = 0, naj = 0.5, odKraweznika = false;
  // przed bramą, w którą skręca, wóz zjeżdża z korytarza na swój pas
  if (A.syg[i] && !(wLewo > 0)) {
    const doCelu = pas && jazda && A.nast[i] < 0 ? A.sCel[i] - A.s[i] : 1e9;
    if (A.park[i] && doCelu < 36) cel = A.latP[i]; else if (pas && jazda && doCelu >= 45) cel = korytarz(L, k);
    naj = 2.4;
  } else if (wLewo > 0) { cel = -wLewo; naj = 1.6; } else if (Math.abs(A.lat[i]) > 1) { naj = 1.8; odKraweznika = true; } else if (A.bokiT[i] > A.czas && pas && jazda) { cel = L.n > 1 ? (k === 0 ? -Sy.odsun : k === 1 ? Sy.odsun : 0) : Sy.odsun; naj = 1.1; }
  // w bok też się rozpędza, więc kurs nie szarpie, a stojący przesuwa się tylko powoli; kto rusza od krawężnika, skręca dopiero, gdy jedzie
  const d = cel - A.lat[i], g = Math.min(naj, odKraweznika ? 0.36 * A.v[i] : 0.3 + 0.3 * A.v[i]), w = Math.max(-g, Math.min(g, d * 1.3)), dw = 2.6 * dt;
  A.latV[i] += Math.max(-dw, Math.min(dw, w - A.latV[i])); A.lat[i] += A.latV[i] * dt;
  if (cel === 0 && Math.abs(A.lat[i]) < 0.03 && Math.abs(A.latV[i]) < 0.1) { A.lat[i] = 0; A.latV[i] = 0; }
}
/** Auto `i` minęło `p` na tym samym pasie: zamiana miejsc na liście. */
function zamien(A, i, p) { const { przed, za, glowa, ogon } = A, e = A.el[i], a = przed[p], b = za[i]; if (a >= 0) za[a] = i; else glowa[e] = i; if (b >= 0) przed[b] = p; else ogon[e] = p; przed[i] = a; za[i] = p; przed[p] = i; za[p] = b; }

/**
 * TOR WOZU NA BUDOWĘ (`agenciBudowa.js`): ile metrów w prawo od osi pasa jest punkt toru `T` w drodze `s`. Wjazd na chodnik między `s1` i `s2`, prosto do `s3`, z powrotem na pasie w `s4`. Krzywizna
 * narasta stopniowo, więc kierownica nie przeskakuje.
 */
export function bokToru(T, s) { return s <= T.s1 || s >= T.s4 ? 0 : s < T.s2 ? T.lat * lagodnie((s - T.s1) / (T.s2 - T.s1)) : s <= T.s3 ? T.lat : T.lat * (1 - lagodnie((s - T.s3) / (T.s4 - T.s3))); }
const lagodnie = (u) => u * u * u * (u * (u * 6 - 15) + 10);
/** Tor auta `i`, jeżeli to wóz na budowę i jedzie już pasem swojego stanowiska, inaczej null. */
function torWozu(A, i) { const m = A.dane[i].budowa.B.miejsce; return m.S === A.S && A.el[i] === m.e ? m.tor : null; }
/** O ile metrów w lewo odsuwa się auto `i` na pasie `e`, bo skraj jezdni jest zajęty: { od, doo — droga na pasie, ile — metry od krawężnika }. Oba pasy zwężają się tak, że nadal mieszczą się obok siebie. */
function zwezenie(A, i, e, z) {
  const [rampa, zapas] = Bu.zwezenie, S = A.S, s = A.s[i] + A.v[i] * 0.8; if (s < z.od - rampa || A.s[i] - A.dl[i] > z.doo + 1) return 0;
  const L = S.luki[S.lukPasa[e]], k = S.nrPasa[e], p = PRZEKROJE[L.klasa], prawy = krawedzJezdni(p) - z.ile - zapas - (L.n - 1 - k) * SZEROKI; if (k < L.n - 2) return 0;
  return Math.max(0, osPasa(p, k) + POJAZDY[A.typ[i]].szer / 2 - prawy) * Math.min(1, (s - z.od + rampa) / (rampa - 8));
}

/** Odsunięcie auta w prawo od osi pasa w czasie zmiany pasa: gładkie przejście po drodze, nie po czasie, więc stojące auto stoi. */
function odsuniecie(A, i) { const u = A.bokU[i]; return A.bok[i] === 0 ? 0 : A.bok[i] * (1 - u * u * (3 - 2 * u)); }

/** Auto minęło koniec elementu `e`: z pasa na łącznik albo z łącznika na pas. Zwraca, czy zeszło z `e`. */
function dalej(A, i, e) {
  const S = A.S, nP = S.nP, L = S.L[e];
  if (e < nP) {
    if (A.nast[i] < 0 && A.cel[i] === A.R.port) { A.ideal[i] += A.R.wolny[S.lukPasa[e]]; A.przejechalo[S.lukPasa[e]]++; zakoncz(A, i); return true; }
    const c = A.lac[i];
    if (c < 0) { A.s[i] = L; A.v[i] = 0; return false; }
    const a = S.lukPasa[e];
    A.ideal[i] += A.R.wolny[a] + S.L[nP + c] / S.v[nP + c]; A.przejechalo[a]++;
    zwolnijLacznik(A, i);
    odepnij(A, i); A.wyszedl[e] = i;
    wepnij(A, i, nP + c, A.s[i] - L);
    A.trzyma[i] = c; A.lac[i] = -1; A.rez[c]--; A.stoi[i] = 0;
    return true;
  }
  const d = S.lacDo[e - nP];
  // do jednego pasa za cytadelą prowadzą trzy bramy: kolejne auto wyjeżdża, gdy poprzednie odjedzie
  if (S.ukryty[e - nP]) { const t = A.ogon[d]; if (t >= 0 && A.s[t] - A.dl[t] < J.s0) { A.s[i] = L; A.v[i] = Math.min(A.v[i], A.v[t]); return false; } }
  A.wDrodze[d] -= A.dl[i] + J.s0;
  odepnij(A, i); wepnij(A, i, d, A.s[i] - L);
  wybierzSkret(A, i);
  return true;
}

const strata = new Float64Array(16);
/** Czoło kolejki stoi za długo: inna droga, a na końcu najbliższy garaż. */
function zator(A, i, e) {
  const S = A.S, a = S.lukPasa[e], k = S.nrPasa[e], N = S.nast[a];
  if (A.stoi[i] > A.stat.najStoi) A.stat.najStoi = A.stoi[i];
  if (A.stoi[i] > AGENCI.zator.garaz) { zakoncz(A, i, true); return; }
  if (A.lac[i] >= 0 || A.nast[i] < 0) return;
  const D = drzewo(A.R, A.cel[i], A.czas);
  let naj = Infinity, jn = -1;
  for (let j = 0; j < N.length; j++) {
    if (j === A.nast[i] || !((N[j].maska >> k) & 1) || !(D.T[N[j].luk] < Infinity)) continue;
    const d = S.lacDo[N[j].lac[k]], t = A.ogon[d], wolno = (t >= 0 ? A.s[t] - A.dl[t] : S.L[d]) - A.wDrodze[d];
    if (wolno > A.dl[i] + 4 && D.T[N[j].luk] < naj) { naj = D.T[N[j].luk]; jn = j; }
  }
  if (jn >= 0) { A.nast[i] = jn; A.prosba[i] = -1; A.stat.objazdy++; A.stoi[i] = AGENCI.zator.objazd * 0.5; }
}

/**
 * Czas przejazdu łuków z tego, co na nich jest: (auta + 2) × długość ÷ suma prędkości (prawo Little'a), wygładzony. Osobno czekanie przed
 * każdym skrętem: ile najdłużej stracił ktoś, kto jeszcze czeka.
 */
function czasyLukow(A) {
  const { S, R, glowa, za, v, nast } = A, w = 1 - Math.exp(-1 / AGENCI.czasy.tau), wC = 1 - Math.exp(-1 / 25);
  for (const L of S.luki) {
    let n = 0, suma = 0;
    const C = R.czekanie[L.id];
    strata.fill(0);
    for (let k = 0; k < L.n; k++) for (let i = glowa[L.pas0 + k]; i >= 0; i = za[i]) {
      n++; suma += v[i];
      if (nast[i] >= 0) { const d = A.czas - A.wej[i] - (A.s[i] - A.sWej[i]) / L.v; if (d > strata[nast[i]]) strata[nast[i]] = d; }
    }
    for (let j = 0; j < C.length; j++) C[j] += (strata[j] - C[j]) * wC;
    A.naLuku[L.id] = n;
    const t0 = R.wolny[L.id], t = Math.min(AGENCI.czasy.maks * t0 + 45, ((n + 2) * L.L) / (suma + 2 * L.v));
    R.koszt[L.id] += (Math.max(t0, t) - R.koszt[L.id]) * w;
  }
}

// ------------------------------------------------------------------------------------------------ garaże

/** Odległość wjazdu do garażu od osi pasa `k` łuku `L` (po prawej dodatnia); `przezJezdnie` — garaż po drugiej stronie drogi. */
function odGarazu(L, k, przezJezdnie) {
  const p = PRZEKROJE[L.klasa], w = krawedzPasa(p) + 1, os = L.rondo ? (k - 0.5) * krawedzJezdni(p) : osPasa(p, k);
  return przezJezdnie ? -(w + os) : w - os;
}
/**
 * Punkt za krawężnikiem, w którym auto z osiedla zaczyna skręt na ulicę: [x, y, kierunek x, y]. `z` — zlecenie z wybraną stroną, `dl` — długość auta.
 */
export function punktBramy(A, z, dl) {
  const S = A.S, w = z.lewy, a = w ? z.skad.drugi : z.skad.prawy, L = S.luki[a], k = w ? 0 : L.n - 1, e = L.pas0 + k, D = odGarazu(L, k, !!w);
  const s = Math.max(dl + 0.5, drogaNaLuku(S, a, z.skad.s, k, z.skad.osiedle));
  return zaKraweznikiem(S, e, s, s, D, D > 0 ? -1 : 1);
}
/** Pas chodnika, przez który wyjedzie auto ze zlecenia `z`: [x, y, kurs, długość, szerokość] (jak `pasBramy`); z portu nie ma. */
export function pasWyjazdu(A, z, dl) {
  if (z.skad === 'port') return null;
  const b = punktBramy(A, z.lewy > 0 ? z : { ...z, lewy: 0 }, dl), L = A.S.luki[z.skad.prawy], l = Math.max(3, Math.abs(odGarazu(L, L.n - 1, false)) - 2.5);
  return [b[0] + (b[2] * l) / 2, b[1] + (b[3] * l) / 2, Math.atan2(b[3], b[2]), l, POJAZDY[z.typ].szer + 1.6];
}
/** Punkt toru przy garażu: na wysokości `s` pasa, `D` metrów w bok; kierunek pasa bierze się ze środka manewru `sMan`, więc na łuku nic nie skacze. */
function zaKraweznikiem(S, e, sMan, s, D, zn) {
  naElemencie(S, e, Math.min(S.L[e], sMan + X / 2), _t); naElemencie(S, e, Math.min(S.L[e], s), _p);
  return [_p[0] + _t[4] * D, _p[1] - _t[3] * D, _t[4] * zn, -_t[3] * zn];
}
// ------------------------------------------------------------------------------------------------ postój przy krawężniku

/** Przód wozu staje tyle metrów przed bramą albo tyłem tyle za nią, wóz od wozu tyle, a od skrzyżowania z pasami tyle. */
const PRZED_BRAMA = 6.5, MIEDZY_WOZAMI = 3, OD_PASOW = 7;
/** Wolne miejsce dla przodu wozu długości `dl` na pasie `e` przy bramie w drodze `s` [m]: najbliżej, ale nie w samym wjeździe i nie na innym wozie. */
function miejscePostoju(A, e, s, dl) {
  const { S } = A, doo = S.L[e] - S.stopOd[e] - 4, od = Math.min(OD_PASOW, S.L[e] / 5), wolne = (p) => p - dl > od && p < doo && !A.postoje.some((q) => q.e === e && p > q.od - MIEDZY_WOZAMI && p - dl < q.doo + MIEDZY_WOZAMI);
  for (let j = 0; j < 30; j++) for (const p of [s - PRZED_BRAMA - j * 2, s + PRZED_BRAMA + dl + j * 2]) if (wolne(p)) return p;
  return Math.max(dl + 1, Math.min(doo, s - PRZED_BRAMA));
}
/** Auto `i` ma stanąć przy krawężniku łuku celu, po prawej stronie, obok bramy `dokad`: zajmuje miejsce i liczy, jak daleko zjedzie z pasa. */
function ustawPostoj(A, i, dokad) {
  const { S } = A, a = A.cel[i], L = S.luki[a], k = L.n - 1, e = L.pas0 + k, p = PRZEKROJE[L.klasa], os = L.rondo ? (k - 0.5) * krawedzJezdni(p) : osPasa(p, k);
  // wóz z kontenerem ma swoje stanowisko co do centymetra, bo na nim pracuje potem mech
  const M = dokad.miejsce, przod = M ? M.przod : miejscePostoju(A, e, drogaNaLuku(S, a, dokad.s, k, true), A.dl[i]);
  A.park[i] = 1; A.lewy[i] = 0; A.sCel[i] = przod + X; A.latP[i] = M ? M.lat : krawedzJezdni(p) - os + POJAZDY[A.typ[i]].szer / 2 + 0.15;
  A.postoje.push({ nr: A.nr[i], e, od: przod - A.dl[i], doo: przod });
}
/**
 * Auto `i`, które jedzie pasem, dostaje w drodze nowy cel `dokad` i włącza sygnał; `park` — ma stanąć przy krawężniku. Prawda, gdy się udało: nie na skrzyżowaniu, nie
 * w trakcie zmiany pasa i nie wtedy, gdy nie zdąży już wyhamować przed skrętem, który wybrało.
 */
export function skieruj(A, i, dokad, park) {
  const { S } = A, e = A.el[i];
  if (A.stan[i] !== STAN.jazda || e >= S.nP || A.bok[i] !== 0) return false;
  if (A.lac[i] >= 0 && S.L[e] - S.stopOd[e] - A.s[i] < (A.v[i] * A.v[i]) / 5 + 2) return false;
  const a = S.lukPasa[e], c = najCel(A, dokad, a, A.s[i], _c1, true);
  if (!(c.koszt < Infinity)) return false;
  if (A.lac[i] >= 0) oddajPrzejazd(A, i);
  A.cel[i] = c.cel; A.sCel[i] = c.s; A.lewy[i] = c.lewy; A.skret[i] = dokad.osiedle ? J.wjazdOsiedla : J.podjazd; A.start[i] = A.czas; A.ideal[i] = -(A.s[i] / S.luki[a].L) * A.R.wolny[a];
  if (!A.syg[i]) { A.syg[i] = 1; A.naSygnale.push(i); }
  if (park) ustawPostoj(A, i, dokad);
  wybierzSkret(A, i);
  return true;
}
/** Miejsce przy krawężniku znowu jest wolne. */
export function zwolnijPostoj(A, nr) { const q = A.postoje.findIndex((w) => w.nr === nr); if (q >= 0) A.postoje.splice(q, 1); }
/** Wóz stanął: znika z pasa, więc reszta jedzie obok, a dalej prowadzi go `agenciPostoj.js`. Miejsce trzyma, dopóki nie odjedzie. */
function zaparkuj(A, i) {
  const dokladnie = !!A.dane[i]?.budowa;                                         // mech ma trafić w kontener
  if (dokladnie ? A.v[i] > 0.06 || Math.abs(A.lat[i] - A.latP[i]) > 0.03 : A.v[i] > 0.6 || Math.abs(A.lat[i] - A.latP[i]) > 0.3) return false;
  const st = A.stat, czas = A.czas - A.start[i], o = [0, 0, 0, 0, 0, 0];
  pozaAuta(A, i, o); st.dojechalo++; st.sumaS += czas; st.sumaIdeal += A.ideal[i];
  A.skonczone.push({ dane: A.dane[i], czas, ideal: A.ideal[i], utknal: false, nr: A.nr[i], typ: A.typ[i], droga: A.droga[i], brama: null, postoj: { x: o[0], y: o[1], z: o[5], kurs: o[3], ulica: { e: A.el[i], s: A.s[i], lat: A.lat[i] } } });
  usun(A, i, true);
  return true;
}
/** Wóz, który stał przy krawężniku łuku na starej sieci, zajmuje to samo miejsce na nowej: { e, s, lat }. */
export function przepiszPostoj(A, nr, dl, ulica) { A.postoje.push({ nr, e: ulica.e, od: ulica.s - dl, doo: ulica.s }); }

/** W którą stronę auto wyjedzie z garażu (1 — w lewo przez jezdnię, 0 — w prawo), gdy w bramie czeka `kolejka` aut. Zwraca najlepszy cel albo null. */
export function wybierzStrone(A, z, kolejka = 0) {
  let c = null;
  for (let q = 0; q < 2; q++) {
    const w = q ? z.skad.drugi : z.skad.prawy;
    if (w < 0 || (z.lewy >= 0 && z.lewy !== q)) continue;
    const s = drogaNaLuku(A.S, w, z.skad.s, q ? 0 : A.S.luki[w].n - 1, z.skad.osiedle), t = najCel(A, z.dokad, w, s, _c1, !!z.sygnal), k = t.koszt + (q ? Math.min(Br.wLewoMaks, Br.wLewo + kolejka) : 0);
    if (k < (c ? c.koszt : Infinity)) { c = Object.assign(_c2, t); c.koszt = k; c.a = w; c.s0 = s; c.q = q; }
  }
  return c;
}
/**
 * Ile sekund zajmie przejazd ulicami między dojściami `skad` i `dokad` ('port' — cytadela) przy obecnym ruchu; `pusto` — po pustych ulicach, jak liczy trasę wóz na
 * sygnale. `skad` = { ulica: { e, s } } — z miejsca na pasie.
 */
export function czasUlicami(A, skad, dokad, pusto = false) {
  const z = (a, s) => najCel(A, dokad, a, s, _c1, pusto).koszt;
  if (skad.ulica) return z(A.S.lukPasa[skad.ulica.e], skad.ulica.s);
  let t = Infinity;
  if (skad === 'port') { for (const w of A.S.port < 0 ? [] : A.S.skrz[A.S.port].wyj) t = Math.min(t, z(w, 0)); return t; }
  for (let q = 0; q < 2; q++) { const w = q ? skad.drugi : skad.prawy; if (w >= 0) t = Math.min(t, z(w, drogaNaLuku(A.S, w, skad.s, q ? 0 : A.S.luki[w].n - 1, skad.osiedle))); }
  return t;
}
/** Czy przez pasy łuku `a` da się przeciąć w miejscu `s` za `za` s: kto miał minąć, już minął, a przez następne `ile` s nikt nie dojedzie. */
function wolnePrzeciecie(A, a, s, ile = 3, za = 0) {
  const L = A.S.luki[a];
  for (let k = 0; k < L.n; k++) {
    const e = L.pas0 + k, m = (s * A.S.L[e]) / L.L;                            // na zakręcie pasy mają różną długość
    for (let i = A.ogon[e]; i >= 0; i = A.przed[i]) { if (A.s[i] - A.dl[i] + A.v[i] * za > m + 5) continue; if (A.s[i] > m - 5 - A.v[i] * (ile + za)) return false; }
  }
  return true;
}
/** Czy na łuku `a` w miejscu `s` stoi teraz auto. */
function zastawione(A, a, s) {
  const L = A.S.luki[a];
  for (let k = 0; k < L.n; k++) { const e = L.pas0 + k, m = (s * A.S.L[e]) / L.L; for (let i = A.ogon[e]; i >= 0 && A.s[i] - A.dl[i] < m + 2; i = A.przed[i]) if (A.s[i] > m - 3 && A.v[i] < 1) return true; }
  return false;
}
/** Czy między `od` a `doo` s od teraz żadne auto łuku `a` nie przejedzie miejsca `s`: tyle pieszy jest na tej połowie jezdni. */
export function przerwaWRuchu(A, a, s, od, doo) {
  const L = A.S.luki[a];
  for (let k = 0; k < L.n; k++) {
    const e = L.pas0 + k, m = (s * A.S.L[e]) / L.L;
    let i = A.ogon[e], b = -1;
    while (i >= 0 && A.s[i] - A.dl[i] < m + 1.5) { b = i; i = A.przed[i]; }    // pierwsze auto, które jeszcze nie minęło miejsca
    for (i = b; i >= 0; i = A.za[i]) {
      const v = Math.max(4, A.v[i]), D = m - 2 - A.s[i];
      if (D < 1) { if ((m + 1.5 - A.s[i] + A.dl[i]) / Math.max(0.5, A.v[i]) < od) continue; return false; }   // właśnie przejeżdża
      if ((A.stopT[i] > A.czas && A.stopS[i] <= m) || D / v > doo + 0.8) break;   // stoi i przepuszcza albo jest daleko, a następni są za nim
      if ((D + A.dl[i] + 4) / v > od - 0.8) return false;
    }
  }
  return true;
}
/** Czy auto `i` z pasa `e` mogłoby teraz skręcić do garażu: jest na swoim pasie, a skręcając w lewo za `za` s, nikomu nie zajedzie drogi. */
function mozeSkrecic(A, i, e, za) {
  const S = A.S, L = S.luki[S.lukPasa[e]]; if (A.stoi[i] > 9) return true;
  if (A.bok[i] !== 0 || S.nrPasa[e] !== (A.lewy[i] ? 0 : L.n - 1)) return false;
  if (!A.lewy[i]) return true;
  const b = S.odcinki[L.odc].luki[L.wstecz ? 0 : 1]; return wolnePrzeciecie(A, b, S.luki[b].L * (1 - (A.sCel[i] - 2) / L.L), 3, za);
}
/** Skręt do garażu z pasa `e`; false — jeszcze nie można. */
function zacznijWjazd(A, i, e) {
  const S = A.S, a = S.lukPasa[e], L = S.luki[a], k = S.nrPasa[e], czeka = A.stoi[i] > 9;
  if (A.bok[i] !== 0 && !czeka) return false;                                  // najpierw kończy zmianę pasa
  if (!czeka) {
    if (k !== (A.lewy[i] ? 0 : L.n - 1)) return false;
    if (A.lewy[i]) { const o = S.odcinki[L.odc], b = o.luki[L.wstecz ? 0 : 1], sb = S.luki[b].L * (1 - (A.sCel[i] - 2) / L.L); if (!wolnePrzeciecie(A, b, sb)) { if (A.stoi[i] > 2.5) wpusc(A, b, sb); return false; } }
  }
  A.stan[i] = STAN.wjazd; A.faza[i] = 0; A.bokP[i] = odGarazu(L, k, !!A.lewy[i]); A.sMan[i] = A.s[i];
  return true;
}
/** Jadący łukiem `a` zatrzymują się przed miejscem `s`, żeby wpuścić kogoś, kto długo czeka na skręt przez jezdnię, albo pieszego. Prawda — ktoś przez to stoi. */
export function wpusc(A, a, s) { const L = A.S.luki[a]; let ktos = false; for (let k = 0; k < L.n; k++) if (zatrzymajPrzed(A, L.pas0 + k, (s * A.S.L[L.pas0 + k]) / L.L - 4)) ktos = true; return ktos; }
/** Najbliższe auto pasa `e`, które jeszcze zdąży wyhamować przed `s`, staje tam na chwilę. Prawda — jest blisko i naprawdę czeka. */
function zatrzymajPrzed(A, e, s) {
  let i = -1;
  for (let q = A.ogon[e]; q >= 0 && A.s[q] < s - 1 - (A.v[q] * A.v[q]) / 5; q = A.przed[q]) i = q;
  if (i < 0 || A.stan[i] !== STAN.jazda) return false;
  A.stopS[i] = s; A.stopT[i] = A.czas + 0.7;
  return s - A.s[i] < 25;
}

/** Długość łuku podjazdu auta `i` [m] i to, ile z niego przejechało. */
const dlPodjazdu = (A, i) => 0.8 * (X + Math.abs(A.bokP[i])), naPodjezdzie = (A, i) => A.faza[i] * dlPodjazdu(A, i);
/** Czy `p` wyjeżdża z tej samej bramy na ten sam pas co auto w miejscu `s`. */
const zTejBramy = (A, p, s) => A.stan[p] === STAN.wyjazd && Math.abs(A.sMan[p] - s) < 1.5;
/** Prędkość na wyjeździe: rozpędza się z tej, z którą dojechało do bramy. */
const vWyjazdu = (A, i) => Math.min(J.podjazd, Math.sqrt(Math.max(1.2, A.vWyj[i]) ** 2 + 4.4 * naPodjezdzie(A, i)));
/** Wyjazd z garażu albo skręt do niego: ćwierć elipsy X × odległość garażu. */
function podjazd(A, i, e, przed, dt) {
  const L = dlPodjazdu(A, i), wyj = A.stan[i] === STAN.wyjazd;
  // rusza spod garażu od zera, a wjeżdża bez zatrzymania: inaczej cały pas za nim staje
  let v = wyj ? vWyjazdu(A, i) : A.skret[i];
  if (wyj && przed >= 0) {
    // z jednej bramy jadą jeden za drugim po tym samym łuku; dalej patrzy na auto przed sobą na pasie
    if (zTejBramy(A, przed, A.sMan[i])) { const luz = naPodjezdzie(A, przed) - A.dl[przed] - naPodjezdzie(A, i); if (luz < 2.5) v = Math.max(0.4, Math.min(v, vWyjazdu(A, przed) + (luz - 1.5))); } else if (A.s[przed] - A.dl[przed] - A.s[i] < 1.5 + A.v[przed]) v = Math.min(v, A.v[przed]);
  }
  A.faza[i] = Math.min(1, A.faza[i] + (v * dt) / L); A.droga[i] += v * dt;
  const f = A.faza[i] * HALF;
  if (wyj) {
    A.s[i] = A.sMan[i] + X * (1 - Math.cos(f)); A.v[i] = Math.max(0.8, v * Math.sin(f));
    if (A.faza[i] >= 1) { A.stan[i] = STAN.jazda; A.v[i] = v; A.stoi[i] = 0; }
    return;
  }
  A.s[i] = A.sMan[i] + X * Math.sin(f); A.v[i] = v * Math.cos(f);
  if (A.faza[i] > 0.62) { odepnij(A, i); zwolnijLacznik(A, i); A.stan[i] = STAN.garaz; A.wKroku[i] = A.nrKroku; A.duchy.push(i); }
}
/** Auta za krawężnikiem dojeżdżają do garażu i znikają. */
function krokDuchow(A, dt) {
  for (let q = A.duchy.length - 1; q >= 0; q--) {
    const i = A.duchy[q], L = 0.8 * (X + Math.abs(A.bokP[i])), v = A.skret[i];
    if (A.wKroku[i] === A.nrKroku) continue;
    A.faza[i] += (v * dt) / L; A.droga[i] += v * dt; A.s[i] = A.sMan[i] + X * Math.sin(Math.min(1, A.faza[i]) * HALF); A.v[i] = v;
    if (A.faza[i] >= 1) { A.duchy[q] = A.duchy[A.duchy.length - 1]; A.duchy.pop(); A.ideal[i] += (A.sCel[i] / A.S.L[A.el[i]]) * A.R.wolny[A.S.lukPasa[A.el[i]]]; zakoncz(A, i); }
  }
}

/**
 * ZLECENIE wyjazdu: { skad, dokad — dojścia (`dojscie` z `agenciSiec.js`) albo 'port', typ (numer pojazdu), ziarno, dane (oddawane na
 * końcu podróży) }. Auto rusza, gdy na pasie jest miejsce.
 */
export function zlecWyjazd(A, z) { z.od = A.czas; z.proba = A.czas; A.czekaja.push(z); }

function krokWyjazdow(A) {
  const l = A.czekaja;
  let k = 0;
  for (let q = 0; q < l.length; q++) {
    const z = l[q];
    if (z.proba > A.czas + 1e-9) { l[k++] = z; continue; }
    const w = sprobujWyjechac(A, z);
    z.koniec = w !== 0;                                                       // auto z osiedla znika z toru w tym samym kroku
    if (w === 1) continue;
    if (w < 0) { A.stat.bezDrogi++; A.skonczone.push({ dane: z.dane, czas: 0, ideal: 0, utknal: false, bezDrogi: true }); continue; }
    z.proba = A.czas + 0.2; z.v = 0; l[k++] = z;
  }
  l.length = k;
}

/** Najszybszy wariant celu z łuku `a`, droga `s`: [koszt, łuk celu, droga celu, czy w lewo]. `dokad.naDrugiej` — ile sekund dłużej jest warto jechać, żeby być po stronie budynku. */
function najCel(A, dokad, a, s, out, pusto = false) {
  const { S, R, czas } = A, koszt = pusto ? R.wolny : R.koszt, dr = (cel) => (pusto ? drzewoPuste(R, cel) : drzewo(R, cel, czas));
  out.koszt = Infinity;
  if (dokad === 'port') { const D = dr(R.port); out.koszt = D.T[a]; out.cel = R.port; out.s = 0; out.lewy = 0; return out; }
  const kara = dokad.naDrugiej ?? 6;
  for (let q = 0; q < 2; q++) {
    const d = q ? dokad.drugi : dokad.prawy;
    if (d < 0) continue;
    const L = S.luki[d], sd = drogaNaLuku(S, d, dokad.s, q ? 0 : L.n - 1, dokad.osiedle), D = dr(d), wSr = sd / L.L * koszt[d] + (q ? kara : 0);
    let t;
    if (d === a && s < sd - X - 6) t = ((sd - s) / L.L) * koszt[d] + (q ? kara : 0);
    else if (d === a) { const j = D.n1[a]; t = j < 0 ? Infinity : (1 - s / L.L) * koszt[a] + R.przejazd[a][j] + D.T[S.nast[a][j].luk] + wSr; } else t = D.T[a] - (s / S.luki[a].L) * koszt[a] + wSr;
    if (t < out.koszt) { out.koszt = t; out.cel = d; out.s = sd; out.lewy = q; }
  }
  return out;
}
const _c1 = {}, _c2 = {};
const _m = { a: -1, k: 0, e: 0, sp: 0, brama: -1, lewy: 0, c: null, ok: false };
/** Gdzie auto `z` wjedzie na ulicę: łuk `a`, pas `e`, miejsce `sp`, i czy może teraz (`ok`). Null — nie ma drogi do celu. */
function miejsceWyjazdu(A, z) {
  const { S } = A, P = POJAZDY[z.typ], zPortu = z.skad === 'port';
  let a = -1, s = 0, lewy = 0, c = null;
  const zPostoju = z.skad.ulica || null;
  if (zPostoju) { a = S.lukPasa[zPostoju.e]; s = zPostoju.s; c = Object.assign(_c2, najCel(A, z.dokad, a, s, _c1, !!z.sygnal)); } else if (zPortu) {
    if (S.port < 0) return null;
    for (const w of S.skrz[S.port].wyj) { const q = najCel(A, z.dokad, w, 0, _c1, !!z.sygnal); if (q.koszt < Infinity && (!c || q.koszt < c.koszt)) { c = Object.assign(_c2, q); a = w; } }
  } else { c = wybierzStrone(A, z); if (c) { a = c.a; s = c.s0; lewy = c.q; } }
  if (a < 0 || !c || !(c.koszt < Infinity)) return null;
  // pas: z garażu przy krawężniku albo (w lewo) przy osi; z bramy — losowy
  const L = S.luki[a], k = zPostoju ? S.nrPasa[zPostoju.e] : zPortu ? Math.floor(los01(z.ziarno, a, 3) * L.n) : lewy ? 0 : L.n - 1, e = L.pas0 + k, sp = zPostoju ? s : zPortu ? P.dl + 0.5 : Math.max(P.dl + 0.5, s - (z.skad.osiedle ? 0 : 2));
  const brama = zPortu || zPostoju ? -1 : z.skad.odc * 4096 + Math.round(z.skad.s / 5);
  _m.a = a; _m.k = k; _m.e = e; _m.sp = sp; _m.brama = brama; _m.lewy = lewy; _m.c = c;
  // nikt nie wyjeżdża tuż przed wóz na sygnale
  _m.ok = !(z.pieszy > A.czas) && !(A.naSygnale.length && !z.sygnal && A.ogon[e] >= 0 && naSygnaleObok(A, a, sp)) && (A.bramy.get(brama) ?? -9) < A.czas - Br.co && tylWolny(A, e, sp, P.dl, zPortu, lewy || zPostoju ? -1 : a, z.za > 2 ? 2 : 2.6);
  if (_m.ok && k === L.n - 1 && A.skraje.some((q) => q.pas && q.a === a && sp > q.od - 3 && sp - P.dl < q.doo + 1)) _m.ok = false;      // zamknięty pas: czeka w bramie
  if (_m.ok && lewy) { const b = S.odcinki[L.odc].luki[L.wstecz ? 0 : 1]; _m.ok = wolnePrzeciecie(A, b, S.luki[b].L * (1 - sp / L.L)); }
  return _m;
}
const naSygnaleObok = (A, a, s) => A.naSygnale.some((i) => A.el[i] < A.S.nP && A.S.lukPasa[A.el[i]] === a && A.s[i] < s + 5 && A.s[i] > s - Sy.przed);
/** Czy auto `z` może teraz wjechać na ulicę: dojeżdżające do bramy nie musi się wtedy zatrzymywać. */
export function mozeWyjechac(A, z) { const m = miejsceWyjazdu(A, z); return !!m && m.ok; }
/** Zwraca 1 — ruszył, 0 — nie ma miejsca, −1 — nie ma drogi. */
function sprobujWyjechac(A, z) {
  const { S } = A, P = POJAZDY[z.typ], m = miejsceWyjazdu(A, z);
  if (!m) return -1;
  const { a, k, e, sp, brama, lewy, c } = m, L = S.luki[a], zPortu = z.skad === 'port', zPostoju = z.skad.ulica || null;
  if (!m.ok) {
    // Kto długo czeka w bramie, tego wpuszczają. Punkt zatrzymania musi leżeć dalej, niż wymaga `tylWolny`, inaczej oba auta stoją bez końca.
    if (zPortu || A.czas - z.od <= (z.sygnal ? 0 : z.za >= Br.dluga ? Br.zDluga : z.za > 2 ? Br.zKolejka : Br.uprzejmosc)) return 0;
    if (lewy) {
      // Najpierw miejsce na pasie docelowym, dopiero potem staje bliższa jezdnia. Odwrotnie brama trzymała całą ulicę, choć nie miała dokąd wyjechać.
      const b = S.odcinki[L.odc].luki[L.wstecz ? 0 : 1], sb = S.luki[b].L * (1 - sp / L.L);
      if (tylWolny(A, e, sp, P.dl, false)) wpusc(A, b, sb);
      if (zastawione(A, b, sb)) return 0;                                       // przez stojącą kolejkę i tak nie przejedzie, więc nie trzyma drugiej strony
    }
    zatrzymajPrzed(A, e, sp - P.dl - 3);
    z.trzyma = (z.trzyma || 0) + AGENCI.krok * 2;
    if (z.trzyma > Br.trzyma) { z.trzyma = 0; z.od = A.czas; }                  // nie udało się: ulica jedzie dalej, a on prosi znowu za chwilę
    return 0;
  }
  const i = nowe(A);
  if (brama >= 0) { if (A.bramy.size > 4000) A.bramy.clear(); A.bramy.set(brama, A.czas); }
  A.dl[i] = P.dl; A.vWyj[i] = z.v || 0; A.v[i] = zPortu ? 4 : zPostoju ? 0.3 : Math.max(1, A.vWyj[i]);
  A.stan[i] = zPortu || zPostoju ? STAN.jazda : STAN.wyjazd; A.typ[i] = z.typ; A.a[i] = 0; A.przysp[i] = P.a * (0.88 + 0.24 * los01(z.ziarno, 1, 7)); A.chce[i] = (P.dl > 8 ? 0.86 : 0.94) + 0.14 * los01(z.ziarno, 2, 7);
  A.skret[i] = z.dokad.osiedle ? J.wjazdOsiedla : J.podjazd; A.droga[i] = z.droga || 0; A.vMaks[i] = P.v;
  A.cel[i] = c.cel; A.sCel[i] = c.s; A.lewy[i] = c.lewy; A.lac[i] = A.trzyma[i] = -1; A.prosba[i] = -1; A.stoi[i] = 0; A.faza[i] = 0; A.uprz[i] = -1; A.pasT[i] = A.czas; A.start[i] = z.od; A.ziarno[i] = z.ziarno; A.nr[i] = z.nr || ++A.nrAuta; A.dane[i] = z.dane;
  A.ideal[i] = zPortu ? 0 : -(sp / L.L) * A.R.wolny[a];
  A.bok[i] = 0; A.sMan[i] = sp; A.stopT[i] = 0; A.wKroku[i] = A.nrKroku; A.bokP[i] = zPortu || zPostoju ? 0 : odGarazu(L, k, !!lewy);
  A.syg[i] = z.sygnal ? 1 : 0; A.lat[i] = zPostoju ? zPostoju.lat : 0; A.latV[i] = 0; A.bokiT[i] = 0; A.park[i] = 0;
  if (z.sygnal) A.naSygnale.push(i);
  if (zPostoju) zwolnijPostoj(A, z.nr);
  if (z.park) ustawPostoj(A, i, z.dokad);
  wepnij(A, i, e, sp);
  wybierzSkret(A, i);
  A.n++; A.stat.ruszylo++;
  return 1;
}
/**
 * Przejmuje auto `i` ze starej sieci `X` (po zmianie dróg): staje na pasie `e` przodem w `s`, z tym samym numerem i pasażerami, a trasę do
 * celu `dokad` liczy od nowa. Auto w trakcie skrętu zostaje na tym samym łączniku (`e` ≥ liczba pasów). Zwraca false, gdy nie ma miejsca albo drogi; `A.nowe` — jego miejsce w tablicach.
 */
export function przejmijAuto(A, X, i, e, s, dokad) {
  const S = A.S, lac = e >= S.nP ? e - S.nP : -1, a = S.lukPasa[lac >= 0 ? S.lacDo[lac] : e], c = najCel(A, dokad, a, lac >= 0 ? 0 : s, _c1, X.syg[i] === 1);
  if (!(c.koszt < Infinity)) return false;
  if (lac < 0) {
    let p = A.ogon[e], z = -1;
    while (p >= 0 && A.s[p] < s) { z = p; p = A.przed[p]; }
    s = Math.min(s, S.L[e] - 0.05);
    if ((p >= 0 && A.s[p] - A.dl[p] < s) || (z >= 0 && A.s[z] > s - X.dl[i])) return false;
  }
  const n = nowe(A);
  for (const k of Object.keys(POLA)) A[k][n] = X[k][i];
  A.skret[n] = dokad.osiedle ? J.wjazdOsiedla : J.podjazd;
  A.nowe = n; A.stan[n] = STAN.jazda; A.cel[n] = c.cel; A.sCel[n] = c.s; A.lewy[n] = c.lewy; A.lac[n] = A.trzyma[n] = A.uprz[n] = -1; A.prosba[n] = -1; A.bok[n] = 0; A.bokP[n] = 0; A.stopT[n] = 0; A.dane[n] = X.dane[i]; A.wKroku[n] = 0;
  if (A.syg[n]) A.naSygnale.push(n);
  if (A.park[n]) ustawPostoj(A, n, dokad);
  wepnij(A, n, e, s);
  if (lac >= 0) { A.trzyma[n] = lac; A.zajety[lac]++; A.wDrodze[S.lacDo[lac]] += A.dl[n] + J.s0; A.nast[n] = -1; } else wybierzSkret(A, n);
  A.n++;
  return true;
}
/**
 * Miejsce na włączenie się: z tyłu nikt nie musi hamować, z przodu jest luz. `luk` — łuk, na który auto skręca w prawo (−1 — w lewo): kto na nim skręca w tę
 * samą bramę, zjedzie z jezdni przed wyjeżdżającym, więc nie przeszkadza.
 */
function tylWolny(A, e, s, dl, brama, luk = -1, zapas = 2.6) {
  let p = A.ogon[e], z = -1;
  while (p >= 0 && A.s[p] < s) { z = p; p = A.przed[p]; }
  // za kimś z tej samej bramy rusza, gdy tamten zjedzie tyłem; kto odjeżdża, zdąży zwolnić miejsce, zanim następny skończy skręt
  if (p >= 0 && !brama && zTejBramy(A, p, s)) { if (naPodjezdzie(A, p) - A.dl[p] < 1.8) return false; } else if (p >= 0 && A.s[p] - A.dl[p] < s + (brama ? 6 : A.v[p] > 2.2 ? 0.5 : X - 2)) return false;
  while (z >= 0 && luk >= 0 && A.cel[z] === luk && !A.lewy[z] && Math.abs(A.sCel[z] - s) < 8 && A.stan[z] !== STAN.wyjazd) z = A.za[z];
  return z < 0 || A.s[z] < s - dl - 3 - A.v[z] * zapas;
}

// ------------------------------------------------------------------------------------------------ odczyt

const _p = new Float64Array(5), _t = new Float64Array(5);
let _e = 0, _s = 0;
/** Punkt toru auta `i` w odległości `d` za jego przodem → o[0…4] (x, y, z, kierunek); element i droga zostają w `_e`, `_s`. */
function zaPrzodem(A, i, d, o, odczyt = naElemencie) {
  const S = A.S;
  let e = A.el[i], s = A.s[i] - d;
  if (s < 0) {
    const pop = e >= S.nP ? S.lacZ[e - S.nP] : A.trzyma[i] >= 0 ? S.nP + A.trzyma[i] : -1;
    if (pop >= 0 && !(pop >= S.nP && S.ukryty[pop - S.nP])) { e = pop; s += S.L[pop]; }
  }
  _e = e; _s = s < 0 ? 0 : s;
  odczyt(S, e, _s, o);
  if (s < 0) { o[0] += o[3] * s; o[1] += o[4] * s; }
  return o;
}
/** Światła auta na ulicy (bity jak `SW` bufora): pozycyjne, stop i kierunkowskazy — przed skrzyżowaniem, na nim, przy zmianie pasa i garażu. */
export function swiatlaAuta(A, i) {
  const S = A.S, st = A.stan[i], e = A.el[i];
  let b = 1 | (A.a[i] < -0.6 || A.v[i] < 0.3 ? 4 : 0) | (A.syg[i] ? 32 : 0);
  if (st !== STAN.jazda) return b | ((A.bokP[i] > 0) === (st !== STAN.wyjazd) ? 16 : 8);
  if (A.dane[i]?.budowa && A.lat[i] > 0.05) return b | (A.park[i] ? 16 : 8);
  const r = e >= S.nP ? S.laczniki[e - S.nP].ruch : A.nast[i] >= 0 && S.L[e] - A.s[i] < 55 ? S.nast[S.lukPasa[e]][A.nast[i]].ruch : 0;
  if (r === RUCH.prawo || A.bok[i] < 0) b |= 16; else if (r === RUCH.lewo || r === RUCH.zawrotka || A.bok[i] > 0) b |= 8;
  return b;
}
/** Czy auto jest schowane (przejeżdża port cytadeli). */
export const ukryte = (A, i) => A.el[i] >= A.S.nP && A.S.ukryty[A.el[i] - A.S.nP] === 1;
/** Poza auta `i` → o = [x, y (środek), z (nad poziomem ulicy), kurs, skręt kół, wysokość bezwzględna mostu albo NaN na gruncie]. */
export function pozaAuta(A, i, o) {
  const P = POJAZDY[A.typ[i]], h = A.dl[i] / 2, st = A.stan[i];
  if (st !== STAN.jazda) {
    // wyjazd i wjazd: ćwierć elipsy w układzie pasa
    const wyj = st === STAN.wyjazd, f = Math.min(1, A.faza[i]) * HALF, D = A.bokP[i], S0 = A.sMan[i];
    naElemencie(A.S, A.el[i], Math.min(A.S.L[A.el[i]], S0 + X / 2), _t); naElemencie(A.S, A.el[i], Math.min(A.S.L[A.el[i]], S0 + (wyj ? X * (1 - Math.cos(f)) : X * Math.sin(f))), _p);
    const b = wyj ? D * (1 - Math.sin(f)) : D * (1 - Math.cos(f)), dw = wyj ? X * Math.sin(f) : X * Math.cos(f), dp = wyj ? -D * Math.cos(f) : D * Math.sin(f), l = Math.sqrt(dw * dw + dp * dp) || 1;
    const kx = (_t[3] * dw + _t[4] * dp) / l, ky = (_t[4] * dw - _t[3] * dp) / l;
    o[0] = _p[0] + _t[4] * b - kx * h; o[1] = _p[1] - _t[3] * b - ky * h; o[2] = _p[2]; o[3] = Math.atan2(ky, kx);
    o[4] = (D > 0 ? -0.34 : 0.34) * Math.sin(2 * f); o[5] = wysokoscNa(A.S, A.el[i], A.s[i]);
    return o;
  }
  if (A.S.most[A.el[i]] || (A.el[i] < A.S.nP ? A.s[i] < h : 1)) { zaPrzodem(A, i, h, _p); o[5] = wysokoscNa(A.S, _e, _s); } else o[5] = NaN;
  zaPrzodem(A, i, h - P.osie[0], _p); zaPrzodem(A, i, h - P.osie[1], _t);
  // wóz na budowę: każda oś ma swoje miejsce na torze
  const tor = A.dane[i]?.budowa ? torWozu(A, i) : null;
  if (tor) {
    const a = A.s[i] - h + P.osie[0], q = bokToru(tor, a), w = bokToru(tor, A.s[i] - h + P.osie[1]), n = (bokToru(tor, a + 0.1) - bokToru(tor, a - 0.1)) / 0.2, x = _p[3], y = _p[4];
    _p[0] += y * q; _p[1] -= x * q; _p[3] = x + y * n; _p[4] = y - x * n; _t[0] += _t[4] * w; _t[1] -= _t[3] * w;
  }
  let dx = _p[0] - _t[0], dy = _p[1] - _t[1];
  const l = Math.sqrt(dx * dx + dy * dy) || 1, f = -P.osie[1] / (P.osie[0] - P.osie[1]);
  o[0] = _t[0] + dx * f; o[1] = _t[1] + dy * f; o[2] = _t[2] + (_p[2] - _t[2]) * f;
  dx /= l; dy /= l;
  // koła przednie patrzą wzdłuż toru pod przednią osią
  o[4] = Math.max(-0.6, Math.min(0.6, Math.atan2(dx * _p[4] - dy * _p[3], dx * _p[3] + dy * _p[4])));
  if (A.bok[i] !== 0) {
    // zmiana pasa: odsunięcie i skręt w stronę nowego pasa (nachylenie toru)
    const b = odsuniecie(A, i), u = A.bokU[i], q = (A.bok[i] * 6 * u * (1 - u)) / A.bokL[i], nx = dx - dy * q, ny = dy + dx * q;
    o[0] += dy * b; o[1] -= dx * b; dx = nx; dy = ny;
  }
  o[3] = Math.atan2(dy, dx);
  if (A.lat[i] !== 0 && !tor) { o[0] += dy * A.lat[i]; o[1] -= dx * A.lat[i]; o[3] -= Math.atan(A.latV[i] / Math.max(1.8, A.v[i])); }
  return o;
}

/**
 * GDZIE MA BYĆ PUNKT PROWADZĄCY auta `i` (`agenciKola.js`): o = [x, y, —, kierunek toru x, y, wysokość bezwzględna pod środkiem auta albo NaN na gruncie]. Tor nie ma załamań, a zmiana pasa,
 * zjazd na bok i skręt przy garażu są jego częścią. Obraz prowadzi po nim auto na kołach; `pozaAuta` to miejsce, z którego liczy logika.
 */
export function celAuta(A, i, o) {
  const { S } = A, e = A.el[i], st = A.stan[i], d = odPrzodu(A.typ[i]), h = A.dl[i] / 2;
  if (S.most[e] || (e < S.nP ? A.s[i] < h : 1)) { zaPrzodem(A, i, h, _p); o[5] = wysokoscNa(S, _e, _s); } else o[5] = NaN;
  if (A.bokP[i] !== 0) {
    const l = st === STAN.jazda ? dlManewru(A, i) + A.s[i] - A.sMan[i] - X : Math.min(1, A.faza[i]) * dlManewru(A, i);
    if (st !== STAN.jazda) { if (naManewrze(A, i, l - d, o)) return o; } else if (e < S.nP && A.s[i] >= A.sMan[i] && l - d < dlManewru(A, i)) { naManewrze(A, i, l - d, o); return o; } else A.bokP[i] = 0;
  }
  zaPrzodem(A, i, d + (st === STAN.jazda ? 0 : A.s[i] - A.sMan[i] - Math.min(1, A.faza[i]) * dlManewru(A, i)), o, gladkoNaElemencie);
  if (st === STAN.jazda) return obokToru(A, i, o);
  const w = wPoprzek(A, i); o[0] += o[4] * w; o[1] -= o[3] * w;
  return o;
}
/** Zmiana pasa i zjazd na bok: odsuwa punkt toru `o` i skręca jego kierunek o nachylenie. */
function obokToru(A, i, o) {
  const b = A.bok[i], w = A.lat[i];
  if (b === 0 && w === 0) return o;
  const u = A.bokU[i], x = o[3], y = o[4], q = w + odsuniecie(A, i), n = (w !== 0 ? A.latV[i] / Math.max(1.8, A.v[i]) : 0) - (b !== 0 ? (b * 6 * u * (1 - u)) / A.bokL[i] : 0), l = Math.sqrt(1 + n * n);
  o[0] += y * q; o[1] -= x * q; o[3] = (x + y * n) / l; o[4] = (y - x * n) / l;
  return o;
}
/** Ile metrów w prawo od osi pasa jest auto i ile ma stamtąd do garażu: kto po długim czekaniu skręca w połowie zmiany pasa, jedzie stąd, gdzie stoi. */
const wPoprzek = (A, i) => A.lat[i] + odsuniecie(A, i), doGarazu = (A, i) => A.bokP[i] - (A.stan[i] === STAN.wjazd || A.stan[i] === STAN.garaz ? wPoprzek(A, i) : 0);
/** Skręt przy garażu po kołach: prosto przez chodnik, łuk o promieniu najwyżej `X` i prosto pasem. Tyle ma metrów. */
const dlManewru = (A, i) => { const D = Math.abs(doGarazu(A, i)), r = Math.min(X, D); return D + X + (HALF - 2) * r; };
/** Punkt tego toru `l` metrów od początku. Przed bramą, z której auto wyjeżdża, jest jeszcze droga osiedla (`dane.torW`). False — auto dopiero skręca i ten punkt jest jeszcze na pasie. */
function naManewrze(A, i, l, o) {
  const wyj = A.stan[i] !== STAN.wjazd && A.stan[i] !== STAN.garaz, G = doGarazu(A, i), D = Math.abs(G), zn = G > 0 ? 1 : -1, r = Math.min(X, D), w = wPoprzek(A, i), T = A.dane[i]?.torW, e = A.el[i];
  if (l < 0) { if (!wyj) return false; if (T) { gladkoNaTorze(T, T.L + l, o); return true; } }
  const g = wyj ? l : dlManewru(A, i) - l, f = (g - D + r) / r;                  // od garażu
  let x = 0, b = D - g, kx = 0, kb = -1;
  if (f >= HALF) { x = r + (f - HALF) * r; b = 0; kx = 1; kb = 0; } else if (f > 0) { kx = Math.sin(f); kb = -Math.cos(f); x = r * (1 + kb); b = r * (1 - kx); }
  gladkoNaElemencie(A.S, e, Math.min(A.S.L[e], A.sMan[i] + (wyj ? x : X - x)), _p);
  const ux = _p[3], uy = _p[4], n = zn * (wyj ? kb : -kb);
  o[0] = _p[0] + uy * (b * zn + w); o[1] = _p[1] - ux * (b * zn + w); o[3] = ux * kx + uy * n; o[4] = uy * kx - ux * n;
  return true;
}
/** Czy auto `i` jedzie teraz torem na budowę, który ma się zgadzać co do centymetra. */
export function naTorzeBudowy(A, i) { const T = A.dane[i]?.budowa ? torWozu(A, i) : null; return !!T && A.stan[i] === STAN.jazda && A.s[i] > T.s1 - 1 && A.s[i] - A.dl[i] < T.s4 + 1; }

/**
 * Pas chodnika, przez który auto `i` przejeżdża między jezdnią a garażem: o = [x, y, kurs, długość, szerokość]. False — auto jedzie ulicą i skręci później niż za ok. 2 s.
 * Tyle wystarczy, żeby piesi, którzy są w bramie, z niej wyszli, a następni stanęli. Samo auto nie czeka, bo każde stojące na pasie zatyka ulicę.
 * Pieszy patrzy na ten pas, a nie na samo auto, bo na początku skrętu przód auta celuje jeszcze wzdłuż ulicy. Na chodniku tor jest już łukiem, stąd zapas od
 * strony, w którą auto odjeżdża albo z której nadjeżdża.
 */
export function pasBramy(A, i, o) {
  const { S } = A, st = A.stan[i], e = A.el[i];
  let s, D = A.bokP[i];
  if (st === STAN.wyjazd) { if (A.faza[i] > 0.85) return false; s = A.sMan[i] + 1.2; } else if (st === STAN.jazda) {
    const d = A.sCel[i] - X - A.s[i];
    if (A.park[i] || e >= S.nP || A.nast[i] >= 0 || A.cel[i] !== S.lukPasa[e] || d > 3 + A.v[i] * 1.6 || d < -4) return false;
    s = A.sCel[i] - 1.2; D = odGarazu(S.luki[A.cel[i]], S.nrPasa[e], !!A.lewy[i]);
  } else s = A.sMan[i] + X - 1.2;
  if (D === 0) return false;
  naElemencie(S, e, Math.min(S.L[e], s), _p);
  const l = Math.max(2, Math.abs(D) - 2.5), b = D > 0 ? D - l / 2 : D + l / 2;
  o[0] = _p[0] + _p[4] * b; o[1] = _p[1] - _p[3] * b; o[2] = Math.atan2(_p[3], -_p[4]); o[3] = l; o[4] = POJAZDY[A.typ[i]].szer + 2.8;
  return true;
}

/** Łączniki sieci `S` według obu końców: po przebudowie drogi skrzyżowania, których nikt nie ruszył, mają te same. */
export const koncowkiLacznikow = (S) => new Map(S.laczniki.map((_, c) => [koncowki(S, c), c]));
export const koncowki = (S, c) => { const e = S.nP + c, a = S.p0[e] * 3, b = (S.p0[e + 1] - 1) * 3; return [S.pkt[a], S.pkt[a + 1], S.pkt[b], S.pkt[b + 1]].map((v) => v.toFixed(1)).join(); };

/** Trasa auta: numery łuków od obecnego do celu. */
export function trasaAuta(A, i) {
  const S = A.S, naLaczniku = A.el[i] >= S.nP;
  return A.stan[i] ? idzTrasa(A, S.lukPasa[naLaczniku ? S.lacDo[A.el[i] - S.nP] : A.el[i]], naLaczniku ? -2 : A.nast[i], A.cel[i], A.s[i] < A.sCel[i], A.ziarno[i], A.syg[i] === 1) : [];
}
/** Łuki od `a` do celu; `j` — pierwszy skręt (−2 — do wyboru), `przed` — cel jest przed autem na tym samym łuku. */
function idzTrasa(A, a, j, cel, przed, ziarno, pusto = false) {
  const { S, R } = A, out = [], D = pusto ? drzewoPuste(R, cel) : drzewo(R, cel, A.czas);
  for (let q = 0; q < 200; q++) {
    out.push(a);
    if (j === -1) break;
    if (j === -2) j = a === cel && (q > 0 || przed) ? -1 : cel === R.port && S.luki[a].do === S.port ? -1 : pusto ? D.n1[a] : nastepny(R, D, a, ziarno);
    if (j < 0) break;
    a = S.nast[a][j].luk; j = -2;
  }
  return out;
}
/** Trasa zlecenia, zanim auto ruszy z osiedla: { trasa, od, doo } — łuki i metry na pierwszym i ostatnim. */
export function trasaZlecenia(A, z) {
  const c = wybierzStrone(A, z);
  return c ? { trasa: idzTrasa(A, c.a, -2, c.cel, c.s0 < c.s, z.ziarno, !!z.sygnal), od: c.s0, doo: c.cel === A.R.port ? Infinity : c.s } : { trasa: [], od: 0, doo: 0 };
}
/** Ile sekund zostało do celu przy obecnym ruchu: jazda po ulicach i czekanie przed każdym skrętem po drodze. */
export function zostaloAuta(A, i) {
  const { S, R } = A, T = trasaAuta(A, i), naLaczniku = A.el[i] >= S.nP;
  let t = 0;
  T.forEach((a, q) => {
    const L = S.luki[a], od = q === 0 && !naLaczniku ? A.s[i] / L.L : 0, ostatni = q === T.length - 1, kon = ostatni && A.cel[i] !== R.port ? A.sCel[i] / L.L : 1;
    t += Math.max(0, kon - od) * (ostatni ? R.koszt[a] : R.wolny[a]);
    if (!ostatni) { const j = S.nast[a].findIndex((n) => n.luk === T[q + 1]); if (j >= 0) t += R.przejazd[a][j] + Math.max(R.czekanie[a][j], (R.koszt[a] - R.wolny[a]) * (1 - od)); }
  });
  return t;
}
