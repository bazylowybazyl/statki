// City builder — AGENCI, PODRÓŻE: kto, skąd, dokąd, kiedy i po co. Jedno pojęcie dla wszystkich źródeł ruchu, ten sam kształt co wyjazdy
// rozrywki (`podroze` w `rozrywkaPodroze.js`): { skad, dokad, kiedy, powrot, osob, poCo, grupa, … }. Czysty JS, bez three, DOM i Math.random.
//
// GRUPA mówi, kto to jest: 'ludzie' (domyślnie), 'roboty', 'patrycjusze', a `gosc` — przyjezdny. Nie każdy podróżny ma dom: robot ma bazę, a gość hotel,
// dlatego dom i praca są tylko w dojazdach do pracy. PIESZY to zawsze jedna osoba, a w aucie jedzie kilka.
//
// PORA doby idzie z zegara miasta (`godzinaO`: ten sam zegar mają niebo, prąd i imprezy), a czas podróży z `G.czas`.
//
// PRACA. Mieszkaniec ma w gospodarce stały dom i stałą pracę. Ludzie z jednego domu do tego samego zakładu jadą razem (`osobWAucie`) i mają
// stałą porę wyjazdu i powrotu — to PRZEJAZD. Przejazd wie, gdzie są jego ludzie: w domu, w drodze, w pracy. Kto utknął w korku, wraca
// później, a gdy nie zdąży wrócić do następnego dnia, ten dzień opuszcza. Pusta liczba aut nigdy nie rośnie bez końca.
// ZAKUPY, DOSTAWY, ROBOTY (`agenciRoboty.js`) i DWÓR losują się z haszu budynku i sekundy, więc ta sama chwila daje te same wyjazdy.
import { AGENCI, PO_CO, NR_POJAZDU, POJAZDY, osobWAucie, los01 } from './agenciLiczby.js';
import { PRACUJE, WYJEZDZA, LATA } from './gospodarkaLudzie.js';
import { czasPrzejazdu } from './gospodarkaDojazdy.js';
import { podroze as podrozeRozrywki, moznaWracac } from './rozrywkaPodroze.js';
import { godzinaO } from './rozrywkaDoba.js';
import { obsada } from './gospodarkaGrupy.js';
import { utworzSluzby, sluzby, wolnyWoz } from './agenciSluzby.js';
import { wozOdjechal } from './pozaryMiasta.js';
import { utworzDostawy, dostawy, dostarczono } from './agenciDostawy.js';
import { roboty, naRaz, magazynRobotow } from './agenciRoboty.js';
import { utworzStacje, stacje, spacerNaStacje, naStacji, dojechal } from './agenciStacje.js';
import { lotDoPracy } from './gospodarkaLoty.js';

/** Gdzie są ludzie przejazdu. */
export const GDZIE = Object.freeze({ dom: 0, doPracy: 1, praca: 2, doDomu: 3 });
/** Po co ktoś jedzie, jako numer w buforze (`cel`): barwy podglądu i nakładek. */
export const CELE_KOLEJNO = Object.freeze(['praca', 'dom', 'zakupy', 'dostawa', 'sluzba', 'rozrywka', 'roboty', 'wizyta', 'przesylka']);
/** Numer celu podróży; droga powrotna to „do domu”, chyba że wraca dostawa albo robot. */
export function nrCelu(d) { if (d.grupa === 'roboty') return 6; if (d.poCo === PO_CO.DOSTAWA || d.poCo === 'budowa') return 3; if (d.grupa === 'sluzby') return 4; if (d.zPowrotem && d.poCo !== 'przesylka') return 1; const i = CELE_KOLEJNO.indexOf(d.poCo); return i < 0 ? 5 : i; }
const D = AGENCI.doba, OKNA = [[AGENCI.rano, AGENCI.wieczor], [[0.54, 0.63], [0.92, 0.995]], [[0.85, 0.95], [0.2, 0.3]]];
const WAGI = POJAZDY.map((p) => p.waga), SUMA_WAG = WAGI.reduce((a, b) => a + b, 0);

/** Model auta mieszkańca z liczby 0…1. */
export function modelAuta(los) { let q = los * SUMA_WAG; for (let i = 0; i < WAGI.length; i++) { q -= WAGI[i]; if (q < 0) return i; } return 1; }
/** Stały klucz przejazdu: dom, praca i kolejne auto (albo pieszy) tej pary. */
const klucz = (dom, praca, k) => (dom * 65536 + praca) * 4096 + k;
/** Przejazdy z przesiadką mają osobne numery: rodzaj × tyle. */
const NA_RODZAJ = 512;
/** Sekunda doby (0…doba) w chwili `s` czasu gry według zegara miasta. */
export const sekundaDoby = (G, s) => Math.round((godzinaO(G, s) / 24) * D) % D;

/** Plan dojazdów do pracy: przejazdy w tablicach, kolejność wyjazdów i powrotów. */
export function utworzPlan({ przejazdy, przesiadka = null } = {}) {
  return { przesiadka, n: 0, dom: null, praca: null, osob: null, nr: null, pieszo: null, wyj: null, pow: null, gdzie: null, od: null, wgKlucza: new Map(), kolWyj: null, kolPow: null, liczone: -1, ludzi: 0, naPieszo: 0, czekaPowrot: [], powroty: [], robota: null, okolica: new Map(), place: new Map(), placeId: new Map(), placow: 0, dwor: null, dojdzie: null, wozy: null, sluzby: utworzSluzby(), dostawy: utworzDostawy(), stacje: utworzStacje(przejazdy), zegar: null, zegarOd: 0, stacjaA: null, stacjaB: null, rodzaj: null, zPrzesiadka: 0 };
}

/** Pora wyjazdu i powrotu [s doby] przejazdu: zmiana zależy od rodzaju zakładu, miejsce w oknie z haszu (najwięcej w środku okna). */
function pory(typ, dom, praca, k, pieszo, o) {
  let z = 0;
  if (typ === 'przemyslowa' || typ === 'usluga' || typ === 'cytadela') { const q = los01(dom * 7 + k, praca, 11); z = q < AGENCI.zmiany[0] ? 0 : q < AGENCI.zmiany[0] + AGENCI.zmiany[1] ? 1 : 2; }
  for (let i = 0; i < 2; i++) { const [a, b] = OKNA[z][i], u = (los01(dom, praca * 64 + k, 21 + i) + los01(dom * 3 + 1, praca * 64 + k, 31 + i)) / 2; o[i] = Math.min(D - 1, Math.floor((a + (b - a) * u - (pieszo ? AGENCI.pieszoWczesniej : 0)) * D)); }
}
const wOknie = (t, a, b) => (a <= b ? t >= a && t < b : t >= a || t < b);
let kluczeS = new Float64Array(0);
const _o = [0, 0];

/**
 * Przejazdy z ludzi gospodarki (`G.L`). Woła się co kilka sekund: miasto rośnie, ludzie zmieniają dom i pracę. Przejazdy, które zostały,
 * pamiętają, gdzie są ich ludzie; nowe zaczynają tam, gdzie powinny być w chwili `czas` [s czasu gry].
 */
export function policzPlan(P, G, czas) {
  const t = sekundaDoby(G, czas), dzien = Math.floor((czas - t) / D), { B, L } = G, w = osobWAucie(G.sumy.ludnosc);
  if (kluczeS.length < L.n) kluczeS = new Float64Array(L.dom.length);
  const rodzaje = Object.keys(P.stacje.rodzaje), przez = new Map();
  let m = 0;
  for (let i = 0; i < L.n; i++) {
    const p = L.praca[i];
    if (p < 0 || (L.flagi[i] & (PRACUJE | WYJEZDZA)) !== PRACUJE || p === L.dom[i] || !G.kot[p] || !G.kot[L.dom[i]] || B[p].plac || B[L.dom[i]].plac) continue;
    // kto jedzie z przesiadką, ma własne przejazdy obok sąsiadów, którzy jadą ulicą; mieszkańcy jednego domu z tą samą pracą mają te same stacje
    const q = P.przesiadka ? P.przesiadka(G, i) : L.flagi[i] & LATA ? lotDoPracy(G, i) : null, r = q ? 1 + rodzaje.indexOf(q.rodzaj || 'taksowka') : 0, kl = (L.dom[i] * 65536 + p) * 8 + r;
    if (r) przez.set(kl, q);
    kluczeS[m++] = kl;
  }
  kluczeS.subarray(0, m).sort();
  let n = 0;
  const Bus = AGENCI.autobus, busy = G.sumy.ludnosc >= Bus.od;
  /** Ile osób zabiera następne auto grupy, której zostało `zost` osób, do pracy w budynku `praca`. */
  const zabiera = (zost, pieszo, praca) => (pieszo ? 1 : busy && zost >= Bus.najmniej ? Math.min(P.miesci && !P.miesci(praca, NR_POJAZDU.autobus) ? Bus.busik : Bus.miejsc, zost) : Math.min(w, zost));
  for (let i = 0; i < m;) { let j = i; while (j < m && kluczeS[j] === kluczeS[i]) j++; const para = Math.floor(kluczeS[i] / 8), pieszo = kluczeS[i] % 8 > 0 || blisko(P, G, Math.floor(para / 65536), para % 65536, AGENCI.pieszoDo); for (let zost = j - i; zost > 0; zost -= zabiera(zost, pieszo, para % 65536)) n++; i = j; }
  const stary = P.wgKlucza, gdzie0 = P.gdzie, od0 = P.od;
  P.n = n; P.ludzi = m; P.naPieszo = 0; P.zPrzesiadka = 0; P.stacjaA = new Int32Array(n); P.stacjaB = new Int32Array(n); P.rodzaj = new Uint8Array(n); P.wAucie = w; P.wgKlucza = new Map();
  P.dom = new Int32Array(n); P.praca = new Int32Array(n); P.osob = new Uint8Array(n); P.nr = new Uint16Array(n); P.pieszo = new Uint8Array(n); P.wyj = new Int32Array(n); P.pow = new Int32Array(n); P.gdzie = new Uint8Array(n); P.od = new Float64Array(n);
  for (let i = 0, g = 0; i < m;) {
    let j = i;
    while (j < m && kluczeS[j] === kluczeS[i]) j++;
    const para = Math.floor(kluczeS[i] / 8), r = kluczeS[i] % 8, st = r ? przez.get(kluczeS[i]) : null, dom = Math.floor(para / 65536), praca = para % 65536, b = B[praca], pieszo = r > 0 || blisko(P, G, dom, praca, AGENCI.pieszoDo);
    for (let k = r * NA_RODZAJ, zost = j - i; zost > 0; k++, g++) {
      const ile = zabiera(zost, pieszo, praca), kl = klucz(dom, praca, k), s = stary.get(kl);
      zost -= ile;
      pory(b.typ, dom, praca, k, pieszo, _o);
      P.dom[g] = dom; P.praca[g] = praca; P.osob[g] = ile; P.nr[g] = k; P.pieszo[g] = pieszo ? 1 : 0; P.wyj[g] = _o[0]; P.pow[g] = _o[1];
      if (r) { P.zPrzesiadka += ile; P.rodzaj[g] = r; P.stacjaA[g] = st.a; P.stacjaB[g] = st.b; } else if (pieszo) P.naPieszo += ile;
      if (s !== undefined) { P.gdzie[g] = gdzie0[s]; P.od[g] = od0[s]; } else P.gdzie[g] = wOknie(t, _o[0], _o[1]) && !maWolne(P, g, dzien) ? GDZIE.praca : GDZIE.dom;
      P.wgKlucza.set(kl, g);
    }
    i = j;
  }
  P.kolWyj = kolejnosc(P.wyj, n); P.kolPow = kolejnosc(P.pow, n);
  return P;
}
/**
 * Czy z budynku `a` do `b` idzie się pieszo: najpierw tani odsiew w linii prostej, potem prawdziwa długość drogi (`P.dojdzie(a, b, ile)` z
 * `agenciMiasta.js`, pamiętana dla pary budynków). Musi być znane, zanim grupa rozejdzie się na pojedynczych pieszych.
 */
function blisko(P, G, a, b, ile) { const A = G.B[a], C = G.B[b], dx = A.x - C.x, dy = A.y - C.y; return a !== b && (dx * dx + dy * dy) * 1.2 <= (a && b ? ile * ile : (ile + 150) ** 2) && (!P.dojdzie || P.dojdzie(a, b, ile)); }
/** Dopisuje podróż `d` osób `d.osob`: w aucie jadą razem, pieszo idzie każdy osobno, jeden za drugim. */
function wyrusza(d, out) {
  if (!d.pieszo) { out.push(d); return; }
  for (let q = 0; q < d.osob; q++) out.push({ ...d, osob: 1, nr: d.nr + q * 64, zwloka: q * 1.6 });
}

/** Numery przejazdów ułożone według pory (sortowanie kubełkowe po sekundzie doby): { od: początek sekundy, nr }. */
function kolejnosc(pora, n) {
  const od = new Int32Array(D + 1), nr = new Int32Array(n), gdzie = new Int32Array(D);
  for (let i = 0; i < n; i++) od[pora[i] + 1]++;
  for (let s = 0; s < D; s++) { od[s + 1] += od[s]; gdzie[s] = od[s]; }
  for (let i = 0; i < n; i++) nr[gdzie[pora[i]]++] = i;
  return { od, nr };
}

/** Czy przejazd ma tego dnia wolne. Pierwszy dzień gry ma numer −1, bo północ była przed startem zegara. */
function maWolne(P, g, dzien) { const { dni, wolne } = AGENCI.praca, n = dni + wolne; return (((dzien + Math.floor(los01(P.dom[g], P.praca[g] * 64 + P.nr[g], 45) * n)) % n) + n) % n >= dni; }

/** Dane podróży do pracy albo z pracy. */
function podrozPracy(P, g, doPracy, kiedy) {
  const dom = P.dom[g], praca = P.praca[g], d = { skad: doPracy ? dom : praca, dokad: doPracy ? praca : dom, kiedy, osob: P.osob[g], poCo: doPracy ? PO_CO.PRACA : PO_CO.DOM, pieszo: !!P.pieszo[g], dom, praca, nr: P.nr[g], typ: P.osob[g] >= AGENCI.autobus.najmniej ? NR_POJAZDU.autobus : modelAuta(los01(dom, praca * 64 + P.nr[g], 41)) };
  if (!P.rodzaj[g]) return d;
  const a = P.stacjaA[g], b = P.stacjaB[g];
  return spacerNaStacje(d, Object.keys(P.stacje.rodzaje)[P.rodzaj[g] - 1], doPracy ? a : b, doPracy ? b : a);
}

/** Podróże, które zaczynają się w sekundzie `s` czasu gry: dopisuje je do `out`. */
export function noweWyjazdy(P, G, s, out, miasto = null) {
  const t = sekundaDoby(G, s), dzien = Math.floor((s - t) / D);
  // zegar przeskoczył (zmiana godziny z panelu): kto siedzi w domu albo w pracy, jest tam, gdzie powinien o tej porze, bez przegapionych wyjazdów
  if (P.zegar !== null && Math.abs(((t - P.zegar - (s - P.zegarOd)) % D + D * 1.5) % D - D / 2) > 5) for (let g = 0; g < P.n; g++) if (P.gdzie[g] === GDZIE.dom || P.gdzie[g] === GDZIE.praca) P.gdzie[g] = wOknie(t, P.wyj[g], P.pow[g]) && !maWolne(P, g, dzien) ? GDZIE.praca : GDZIE.dom;
  P.zegar = t; P.zegarOd = s;
  const { od: a, nr } = P.kolWyj, { od: b, nr: nr2 } = P.kolPow;
  for (let q = a[t]; q < a[t + 1]; q++) { const g = nr[q]; if (P.gdzie[g] !== GDZIE.dom || maWolne(P, g, dzien)) continue; P.gdzie[g] = GDZIE.doPracy; P.od[g] = s; out.push(podrozPracy(P, g, true, s)); }
  for (let q = b[t]; q < b[t + 1]; q++) {
    const g = nr2[q];
    if (P.gdzie[g] === GDZIE.praca) { P.gdzie[g] = GDZIE.doDomu; P.od[g] = s; out.push(podrozPracy(P, g, false, s)); } else if (P.gdzie[g] === GDZIE.doPracy) P.czekaPowrot.push(klucz(P.dom[g], P.praca[g], P.nr[g]));
  }
  // powroty z zakupów, dostaw i rozrywki oraz spóźnieni z pracy
  let k = 0;
  for (let q = 0; q < P.powroty.length; q++) {
    const p = P.powroty[q];
    if (p.kiedy > s || (p.impreza && !moznaWracac(G, p.impreza, p.powrot, s))) { P.powroty[k++] = p; continue; }
    if (p.klucz !== undefined) { const g = P.wgKlucza.get(p.klucz); if (g !== undefined && P.gdzie[g] === GDZIE.praca) { P.gdzie[g] = GDZIE.doDomu; P.od[g] = s; out.push(podrozPracy(P, g, false, s)); } } else out.push(p);
  }
  P.powroty.length = k;
  zakupy(P, G, s, t / D, out);
  if (G.rozrywkaCzynna) rozrywka(P, G, s, out);
  roboty(P, G, s, t / D, out, miasto);
  dwor(P, G, s, t / D, out);
  sluzby(P.sluzby, G, s, out, P.wozy);
  dostawy(P.dostawy, G, s, t / D, out, (i) => { const m = los01(i, s, 63) < AGENCI.dostawy.zMagazynu ? magazynRobotow(P, G, i) : -1; return m >= 0 ? m : wybierz(P, G, i, 'fabryki', s); });
  wPowietrzu(P, G, s, t / D, out);
  stacje(P.stacje, G, s, out);
  return out;
}

/** Koniec podróży `d` w chwili `s`: ludzie są na miejscu, a zakupy, dostawy i rozrywka planują powrót. */
export function koniecPodrozy(P, d, s, udana = true, G = null) {
  if (d.kurs) { if (G) dojechal(P.stacje, G, d, s, P.powroty); return; }
  if (d.etap === 1 && udana) { naStacji(P.stacje, d, s); return; }
  if (d.poCo === PO_CO.PRACA || (d.poCo === PO_CO.DOM && d.praca !== undefined)) {
    const kl = klucz(d.dom, d.praca, d.nr), g = P.wgKlucza.get(kl);
    if (g === undefined) return;
    P.gdzie[g] = d.poCo === PO_CO.PRACA ? GDZIE.praca : GDZIE.dom; P.od[g] = s;
    const q = d.poCo === PO_CO.PRACA ? P.czekaPowrot.indexOf(kl) : -1;
    if (q >= 0) { P.czekaPowrot.splice(q, 1); P.powroty.push({ klucz: kl, kiedy: s + AGENCI.pobyt }); }
    return;
  }
  if (d.sklep && !d.zPowrotem) dostarczono(P.dostawy, d, udana);
  if (d.stacja && (d.zPowrotem || !udana)) {
    if (d.pozar && !d.naMiejscu && G) wozOdjechal(G, d.pozar, d.stacja);        // utknął albo stracił drogę: ogień poprosi o następny
    wolnyWoz(P.sluzby, d); return;
  }
  if (d.wraca) P.powroty.push({ ...d, sygnal: false, skad: d.dokad, dokad: d.skad, kiedy: Math.max(s + d.wraca, d.powrot || 0), wraca: 0, zPowrotem: true, niesie: 0, ladunek: 0 });
}

// ------------------------------------------------------------------------------------------------ zakupy, dostawy, rozrywka

const okno = (t, [a, b]) => t >= a && t < b;
function zakupy(P, G, s, t, out) {
  const { B } = G, Zk = AGENCI.zakupy;
  if (!okno(t, Zk.okno)) return;
  const naS = Zk.naOsobe / ((Zk.okno[1] - Zk.okno[0]) * D) / P.wAucie;
  for (let i = 1; i < B.length; i++) {
    const b = B[i];
    if (!b || b.plac || !G.kot[i] || !(b.mieszka > 0) || los01(i, s, 51) >= b.mieszka * naS) continue;
    const c = wybierz(P, G, i, 'sklepy', s), k = Math.floor(los01(i, s, 53) * 64);
    if (c >= 0) wyrusza({ skad: i, dokad: c, kiedy: s, osob: Math.max(1, Math.round(P.wAucie * (0.5 + los01(i, s, 55) * 0.5))), poCo: PO_CO.ZAKUPY, pieszo: blisko(P, G, i, c, AGENCI.pieszoDo), wraca: Zk.pobyt, dom: i, nr: k, typ: modelAuta(los01(i, k, 57)) }, out);
  }
}
/** Jeden z kilku najbliższych (czasem przejazdu) sklepów albo zakładów budynku `i`, większy częściej; lista odświeża się co kilka minut. */
function wybierz(P, G, i, co, s) {
  const M = P[co] || (P[co] = new Map());
  let l = M.get(i);
  if (!l || s - l.od > 240 || l.lista.some((j) => !G.B[j])) {
    const naj = [], ile = AGENCI.zakupy.sklepow;
    for (let j = 0; j < G.B.length; j++) {
      const b = G.B[j];
      if (!b || b.plac || !G.kot[j] || !(co === 'sklepy' ? b.typ === 'handlowa' && b.pracuje > 0 : (b.typ === 'przemyslowa' || b.kl === 'magazyn') && obsada(b) > 0)) continue;
      const t = czasPrzejazdu(G.siec, G.kot[i], G.kot[j]);
      if (!(t < Infinity) || (naj.length === ile && t >= naj[ile - 1][0])) continue;
      naj.push([t, j]); naj.sort((a, b) => a[0] - b[0]); if (naj.length > ile) naj.pop();
    }
    M.set(i, l = { od: s, lista: naj.map((q) => q[1]) });
  }
  if (!l.lista.length) return -1;
  // większy częściej, a sklep w zasięgu spaceru trzy razy chętniej
  const waga = (j) => (obsada(G.B[j]) + 2) * (co === 'sklepy' && blisko(P, G, i, j, AGENCI.pieszoDo) ? 3 : 1);
  let suma = 0;
  for (const j of l.lista) suma += waga(j);
  let u = los01(i, s, 59) * suma;
  for (const j of l.lista) { u -= waga(j); if (u < 0) return j; }
  return l.lista[0];
}
const _r = [];
/**
 * Wyjazdy rozrywki bez własnego losowania: numery budynków zamiast id, a porę wizyt i powrotu podaje rozrywka. Rozrywka liczy wizyty na miesiąc
 * budżetu (2 minuty), a doba trwa 30 minut, dlatego jedna osoba na ulicy stoi za `AGENCI.rozrywka` wizytami. WIDZOWIE imprezy to prawdziwa liczba
 * osób: jadą autem, od pięciu osób autobusem, a wracają dopiero, gdy pozwoli `moznaWracac`.
 */
function rozrywka(P, G, s, out) {
  _r.length = 0;
  const razem = Math.max(AGENCI.rodzina, P.wAucie);
  podrozeRozrywki(G, s - 1, s, _r, razem * AGENCI.rozrywka);
  for (const p of _r) {
    const a = p.skad === 'cytadela' ? 0 : G.mapa.get(p.skad), b = G.mapa.get(p.dokad);
    if (a === undefined || b === undefined || !G.kot[a] || !G.kot[b]) continue;
    const k = Math.floor(los01(a, b, s) * 64), widz = p.impreza, osob = widz ? p.osob : razem;
    const d = { skad: a, dokad: b, kiedy: s, powrot: p.powrot, osob, poCo: p.poCo, gosc: p.gosc, grupa: 'ludzie', pieszo: p.pieszo && blisko(P, G, a, b, AGENCI.pieszoDo), wraca: 40, dom: a, nr: k, typ: widz && osob > 4 ? NR_POJAZDU.autobus : modelAuta(los01(a, k, 57)) };
    if (widz) d.impreza = widz;
    // patrycjusz lata, także na galę i do kasyna, a gość luksusowego hotelu bierze powietrzną taksówkę
    const patr = G.B[a].grupa === 'patrycjusze';
    if (patr || G.B[a].kl === 'hotel-luksusowy') { Object.assign(d, { grupa: patr ? 'patrycjusze' : 'goscie', lot: true, pieszo: false, osob: widz ? osob : AGENCI.dwor.razem, typ: patr ? NR_POJAZDU.lotny : NR_POJAZDU.aerotaxi }); out.push(d); } else wyrusza(d, out);
  }
}

const SALONY = new Set(['kasyno-luksusowe', 'hotel-luksusowy', 'park-duzy', 'stadion-galaktyczny']);
/** DWÓR: patrycjusze odwiedzają się nawzajem, lecą do cytadeli i do luksusowych miejsc. Zawsze w powietrzu. */
function dwor(P, G, s, t, out) {
  const C = AGENCI.dwor, { B, kot } = G;
  if (!P.dwor || s - P.dwor.od >= 30 || s < P.dwor.od) {
    P.dwor = { od: s, domy: [], salony: [] };
    for (let i = 1; i < B.length; i++) { const b = B[i]; if (!b || b.plac || !kot[i]) continue; if (b.grupa === 'patrycjusze' && b.mieszka > 0) P.dwor.domy.push(i); else if (SALONY.has(b.kl)) P.dwor.salony.push(i); }
  }
  const { domy, salony } = P.dwor;
  if (!domy.length || !okno(t, C.okno)) return;
  for (const i of domy) {
    const b = B[i];
    if (!b) continue;
    for (let k = naRaz((b.mieszka * C.wizyt) / ((C.okno[1] - C.okno[0]) * D) / C.razem, i, 5, s, 95); k > 0; k--) {
      // dokąd: do innej rezydencji, do luksusowego miejsca albo do cytadeli po gości ze statku
      const u = los01(i, s, 97 + k), v = los01(i, s, 101 + k), inne = domy.length > 1 && u < 0.5 ? domy : salony.length && u < 0.85 ? salony : null, c = inne ? inne[Math.floor(v * inne.length)] : 0;
      if (c === i || !B[c] || !kot[c]) continue;
      const nr = Math.floor(v * 4096) & 63;
      out.push({ skad: i, dokad: c, kiedy: s, osob: 1 + Math.floor(los01(i, s, 107) * C.razem), poCo: 'wizyta', grupa: 'patrycjusze', lot: true, pieszo: false, wraca: Math.round(C.pobyt[0] + (C.pobyt[1] - C.pobyt[0]) * los01(i, s, 109)), dom: i, nr, typ: nr % 4 === 3 ? NR_POJAZDU.aerotaxi : NR_POJAZDU.lotny });
    }
  }
}

/** KURIERZY i PATROLE w powietrzu. Lądowiska: sklepy i magazyny, skąd się wysyła, biura, rezydencje i wysokie domy, dokąd się dostarcza. */
function wPowietrzu(P, G, s, t, out) {
  const { B, kot } = G, K = AGENCI.kurier, W = AGENCI.patrol;
  if (!P.ladowiska || s - P.ladowiska.od >= 30 || s < P.ladowiska.od) {
    const L = P.ladowiska = { od: s, skad: [], dokad: [], policja: [] };
    for (let i = 1; i < B.length; i++) { const b = B[i]; if (!b || b.plac || !kot[i]) continue; if (b.kl === 'magazyn' || (b.typ === 'handlowa' && b.pracuje > 0)) L.skad.push(i); else if (b.kl === 'komisariat' && b.prad && b.pracuje > 0) L.policja.push(i); else if (b.grupa === 'patrycjusze' || (b.typ === 'biurowa' && b.pracuje > 0) || (b.poziom >= 3 && b.mieszka > 0)) L.dokad.push(i); }
  }
  const { skad, dokad, policja } = P.ladowiska, lud = G.sumy.ludnosc, wez = (l, k) => l[Math.floor(los01(s, k, 151) * l.length)];
  const lot = (a, b, d) => { if (a !== b && B[a] && B[b] && kot[a] && kot[b]) out.push({ skad: a, dokad: b, kiedy: s, lot: true, pieszo: false, nr: s & 63, dom: a, ...d }); };
  if (lud >= K.od && skad.length && dokad.length && okno(t, K.okno)) for (let k = naRaz((lud * K.naOsobe) / ((K.okno[1] - K.okno[0]) * D), 1, 1, s, 153); k > 0; k--) lot(wez(skad, k), wez(dokad, k + 20), { osob: 1, poCo: 'przesylka', wraca: K.postoj, niesie: 1, typ: NR_POJAZDU.kurier });
  for (const i of policja) if (naRaz(W.naKomisariat / D, i, 2, s, 155)) lot(i, wez(dokad.length ? dokad : skad, 40) ?? 0, { osob: 2, poCo: 'patrol', grupa: 'sluzby', wraca: W.postoj, typ: NR_POJAZDU.patrol });
}

// ------------------------------------------------------------------------------------------------ kto jedzie

const IMIONA = ['Ada', 'Adam', 'Aleksy', 'Alina', 'Anna', 'Antoni', 'Bartosz', 'Beata', 'Borys', 'Celina', 'Damian', 'Dorota', 'Edyta', 'Emil', 'Ewa', 'Filip', 'Gabriela', 'Grzegorz', 'Hanna', 'Henryk', 'Iga', 'Igor', 'Irena', 'Jacek', 'Jadwiga', 'Jan', 'Julia', 'Kacper', 'Kaja', 'Karol', 'Klara', 'Konrad', 'Lena', 'Leon', 'Łucja', 'Maciej', 'Maja', 'Marek', 'Marta', 'Michał', 'Nadia', 'Natan', 'Nina', 'Olaf', 'Ola', 'Oskar', 'Paweł', 'Pola', 'Rafał', 'Roma', 'Sara', 'Sebastian', 'Stefan', 'Sylwia', 'Tomasz', 'Ula', 'Wanda', 'Wiktor', 'Zofia', 'Zygmunt'];
const NAZWISKA = ['Adamiak', 'Banach', 'Bielak', 'Borowik', 'Bystroń', 'Cieślak', 'Czech', 'Dąbek', 'Duda', 'Fijał', 'Gajda', 'Głowacz', 'Góra', 'Grabiec', 'Halik', 'Jagoda', 'Janik', 'Jarosz', 'Kaleta', 'Kania', 'Karaś', 'Klimek', 'Kmieć', 'Kołodziej', 'Kos', 'Kozioł', 'Król', 'Kubik', 'Lis', 'Madej', 'Marzec', 'Mazur', 'Mróz', 'Musiał', 'Noga', 'Nowak', 'Olejnik', 'Orzech', 'Pająk', 'Pastuszka', 'Pietras', 'Polak', 'Rak', 'Rogala', 'Rybak', 'Sikora', 'Skiba', 'Słowik', 'Sobczyk', 'Sroka', 'Stolarz', 'Szulc', 'Tracz', 'Urban', 'Wąsik', 'Wilk', 'Wójcik', 'Wrona', 'Zając', 'Zięba'];
/** Imię i nazwisko pasażera `m` podróży `d` — zawsze te same dla tego samego domu, pracy i auta. */
export function nazwisko(d, m = 0) {
  const a = d.dom ?? d.skad, b = (d.praca ?? 977) * 64 + d.nr;
  return `${IMIONA[Math.floor(los01(a * 8 + m, b, 71) * IMIONA.length)]} ${NAZWISKA[Math.floor(los01(a * 8 + m, b, 73) * NAZWISKA.length)]}`;
}
