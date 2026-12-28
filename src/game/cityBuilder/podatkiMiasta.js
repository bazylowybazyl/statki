// City builder — PODATKI MIASTA (decyzja użytkownika 2026-12-27: płacą mieszkańcy i obsadzone miejsca pracy, nie budynki; „caly
// system podatkowy”). Czysty JS (przeglądarka i Node), bez three, DOM i Math.random.
//
// JAK TO DZIAŁA
//  - PŁACI mieszkaniec domu (procent zarobku według wartości miejsca; bezrobotny — część) i firma od obsadzonego etatu (według poziomu).
//    Nie płacą: dzieci i starsi, ludzie w cytadeli, zakład bez prądu albo wody, zakład w przebudowie, budowle miejskie i port;
//  - STAWKI gracz ustawia dla grup, firmom także osobno dla czterech poziomów. Ludzie i firmy reagują na stawkę ODCZUWANĄ, która dochodzi do
//    ustawionej z opóźnieniem (`tau`), dlatego skutki narastają;
//  - SKUTKI: punkty zadowolenia domu, chętni na statek, część etatów, którą firmy obsadzają, tempo odkładania na rozbudowę strefy;
//  - MIESIĄC rozlicza się raz: podstawa z chwili rozliczenia × ŚREDNIA stawka miesiąca (podbicie na ostatnią sekundę nic nie daje).
//
// Stan `P` mieszka w `G.podatki` i zapisuje się razem z gospodarką. Gospodarka woła `krokPodatkow`, `punktyDomuP`, `czescEtatow`,
// `mnoznikChetnych`, `odlozone`; budżet i panel — przez `podatkiBudzetu.js`.
import { PODATKI, GRUPY, GRUPA_TYPU, Z_POZIOMAMI, DECYZJE } from './podatkiLiczby.js';
import { wartoscW } from './gospodarkaWartosc.js';
import { utworzBank, wczytajBank } from './bankMiasta.js';
import { czescPodatkuPatrycjuszy } from './gospodarkaPrzywileje.js';
/** Flaga dorosłego w wieku pracy, ta sama co `PRACUJE` w `gospodarkaLudzie.js` (pilnuje test; import robiłby koło). */
export const PRACUJE = 1;

const C = PODATKI, NP = C.poziomy;
/** Miesiąc gry [s] — ten sam co `BUDZET.miesiacS` (pilnuje test). */
export const MIESIAC = 120;
const kazda = (f) => Object.fromEntries(GRUPY.map((g) => [g, f(g)]));
const decyzje = (v) => Object.fromEntries(DECYZJE.map((d) => [d, v]));
const ogranicz = (v, a, b) => Math.max(a, Math.min(b, v));
/** Indeks poziomu zabudowy 0…3. */
const ip = (poziom) => ogranicz((poziom || 1) - 1, 0, NP - 1);

/** Zakres stawki grupy: procent albo kredyty od robota. */
export const zakresStawki = (g) => (g === 'roboty' ? C.robot : C.stawka);

export function utworzPodatki() {
  const zw = (g) => Array(NP).fill(zakresStawki(g).zwykla);
  return ulotne({
    wersja: C.wersja, stawki: kazda(zw), ulgi: decyzje(false),
    odczute: kazda(zw), odczuteUlgi: decyzje(0),
    // sumy do średniej miesiąca: sekundy, stawki, ulgi; przybysze liczeni od `przylecialo`
    miesiac: { s: 0, stawki: kazda(() => Array(NP).fill(0)), ulgi: decyzje(0), patrycjusze: 0, przylecialo: 0, jednorazowe: 0, bale: 0, pozyczki: 0, pozary: 0 },
    bank: utworzBank(),
    zlosc: 0, daninaOd: null, kapital: {}, historia: [], kontoPo: null
  });
}
/** Tablice liczone raz na krok, poza zapisem. */
function ulotne(P) {
  P.punkty = Array(NP).fill(0); P.punktyPatrycjuszy = 0; P.roboty = 1; P.wspolne = 0; P.etaty = { handel: Array(NP).fill(1), przemysl: Array(NP).fill(1) }; P.pamiec = null;
  przelicz(P);
  return P;
}

// ------------------------------------------------------------------------------------------------ reakcje na stawkę

/** Punkty zadowolenia za stawkę `s` [%]. */
export function punktyStawki(s) {
  const Z = C.stawka.zwykla, Q = C.zadowolenie;
  if (s <= Z) return (Z - s) * Q.nizej;
  return -(Math.min(s, Q.prog) - Z) * Q.wyzej - Math.max(0, s - Q.prog) * Q.mocno;
}
/** Część etatów, którą firma obsadza przy stawce `s`. */
export const czescStawki = (s) => 1 - (1 - C.etaty.przyMax) * ogranicz((s - C.etaty.od) / (C.stawka.max - C.etaty.od), 0, 1);
/** Tempo odkładania na rozbudowę przy stawce `s` (1 — zwykłe). */
export function tempoStawki(s) {
  const Z = C.stawka.zwykla, R = C.rozbudowa;
  return s <= Z ? 1 + (R.przyZerze - 1) * (1 - Math.max(0, s) / Z) : 1 - (1 - R.przyMax) * Math.min(1, (s - Z) / (C.stawka.max - Z));
}
/** Mnożnik chętnych na statek przy stawce mieszkańców `s` i decyzjach `u` (0…1). */
export function chetniStawki(s, u) {
  const Z = C.stawka.zwykla, Q = C.chetni;
  const m = s <= Z ? 1 + (Z - s) * Q.nizej : Math.max(Q.min, 1 - (s - Z) * Q.wyzej);
  return m * (1 + (C.ulgi.osadnicy.chetni - 1) * u.osadnicy) * (1 + (C.przelot.chetni - 1) * u.przelot);
}
/** Stawka firm, tak jak ją czują (ulga dla nowych zakładów cieszy wszystkie). */
export const stawkaFirm = (s, u) => Math.max(0, s - C.ulgi.zaklady.jakStawka * u.zaklady);

/** Stawka patrycjuszy przeliczona na ludzką: odchylenie od zwykłej boli (i cieszy) `mocniej` ×. */
export const stawkaPatrycjuszy = (s) => ogranicz(C.stawka.zwykla + (s - C.stawka.zwykla) * C.patrycjusz.mocniej, 0, 2 * C.stawka.max);
/** Część robotów, których firmy chcą używać przy podatku `s` od robota. */
export const czescRobota = (s) => 1 - ogranicz(s / C.robot.max, 0, 1);

/** Tabele kroku ze stawek odczuwanych. */
function przelicz(P) {
  const u = P.odczuteUlgi;
  for (let i = 0; i < NP; i++) {
    P.punkty[i] = punktyStawki(P.odczute.mieszkancy[i]);
    for (const g of ['handel', 'przemysl']) P.etaty[g][i] = czescStawki(stawkaFirm(P.odczute[g][i], u));
  }
  P.punktyPatrycjuszy = punktyStawki(stawkaPatrycjuszy(P.odczute.patrycjusze[0]));
  P.roboty = czescRobota(P.odczute.roboty[0]);
  P.wspolne = C.danina.pkt * P.zlosc + C.ulgi.bezrobotni.pkt * u.bezrobotni;
}

/** Część podatku, którą patrycjusze płacą teraz (przywilej „ulga”; gospodarka bez przywilejów — całość). */
const czescPatrycjuszy = (G) => (G.grupy?.przywileje ? czescPodatkuPatrycjuszy(G) : 1);
/** Krok podatków o `dt` s: odczuwanie stawek, średnia miesiąca, odkładanie na rozbudowę. Woła gospodarka raz na sekundę. */
export function krokPodatkow(P, G, dt) {
  const a = 1 - Math.exp(-dt / C.tau), M = P.miesiac;
  for (const g of GRUPY) for (let i = 0; i < NP; i++) {
    const o = P.odczute[g], s = P.stawki[g][i];
    o[i] = Math.abs(s - o[i]) < 0.005 ? s : o[i] + (s - o[i]) * a;
    M.stawki[g][i] += s * dt;
  }
  for (const d of DECYZJE) {
    const cel = P.ulgi[d] ? 1 : 0;
    P.odczuteUlgi[d] = Math.abs(cel - P.odczuteUlgi[d]) < 0.002 ? cel : P.odczuteUlgi[d] + (cel - P.odczuteUlgi[d]) * a;
    M.ulgi[d] += cel * dt;
  }
  M.patrycjusze += czescPatrycjuszy(G) * dt;
  M.s += dt;
  P.zlosc = P.zlosc < 0.01 ? 0 : P.zlosc * Math.exp(-dt / C.danina.tau);
  przelicz(P);

  // rozbudowa: strefa firm odkłada, gdy stoi cała na jednym poziomie; po rozbudowie zaczyna od zera. Nowa droga obok zmienia klucz
  // strefy (`G.noweKlucze` nowy → stary), oszczędności idą za nią
  if (G.noweKlucze) for (const [k, stary] of G.noweKlucze) if (P.kapital[stary] && !P.kapital[k]) P.kapital[k] = [...P.kapital[stary]];
  for (const k in P.kapital) if (!G.strefy.has(k)) delete P.kapital[k];
  for (const [k, s] of G.strefy) {
    const g = GRUPA_TYPU[s.typ];
    if (!g) continue;
    let q = P.kapital[k];
    if (!q || q[0] !== s.poziom) q = P.kapital[k] = [s.poziom, 0];
    if (!s.przebudowa && q[1] < 1) q[1] = Math.min(1, q[1] + (dt / C.rozbudowa.czas) * tempoStawki(stawkaFirm(P.odczute[g][ip(s.poziom)], P.odczuteUlgi)));
  }
}

// ------------------------------------------------------------------------------------------------ zaczepy gospodarki

const patrycjuszowski = (b) => b.grupa === 'patrycjusze';
/** Punkty zadowolenia domu za podatki (rezydencja: tylko stawka patrycjuszy — daniny ani ulgi jej nie dotyczą). */
export function punktyDomuP(P, b) {
  if (patrycjuszowski(b)) return P.punktyPatrycjuszy;
  const bez = b.pracownicy > 0 ? 1 - b.zatrudnieni / b.pracownicy : 0;
  return P.punkty[ip(b.poziom)] + P.wspolne + C.ulgi.bezrobotni.pktBezPracy * P.odczuteUlgi.bezrobotni * bez;
}
const proc = (v) => `${(Math.round(v * 10) / 10).toString().replace('.', ',')}%`;
/** Zdanie do punktów podatkowych domu. */
export function opisDomuP(P, b, pkt) {
  const pat = patrycjuszowski(b), g = pat ? 'patrycjusze' : 'mieszkancy';
  if (!pat && P.zlosc > 0.3 && pkt < 0) return 'złość za daninę kryzysową';
  const i = ip(b.poziom), s = P.stawki[g][i], o = P.odczute[g][i];
  if (pkt < 0) return `wysoki podatek ${proc(s)}${o - s > 0.5 ? ' (jeszcze pamiętają wyższy)' : ''}`;
  if (!pat && P.punkty[i] < 0.5) return 'ulga dla bezrobotnych';
  return `niski podatek ${proc(s)}${s - o > 0.5 ? ' (podwyżka dopiero dociera)' : ''}`;
}
/** Część etatów firmy, którą pozwala obsadzić podatek (0…1; budowle i cytadela — 1). */
export function czescEtatow(P, b) { const g = GRUPA_TYPU[b.typ]; return g ? P.etaty[g][ip(b.poziom)] : 1; }
/** Jaką część etatów, które mogłyby zająć roboty, firmy naprawdę nimi obsadzają (0…1). */
export const czescRobotow = (P) => P.roboty;
const BEZ_ULG = decyzje(0);
/** Mnożnik chętnych na statek dla grupy ('ludzie', 'patrycjusze'); `G` — wagi poziomów z mieszkańców (bez nich poziom 1). */
export const mnoznikChetnych = (P, G, grupa = 'ludzie') => (grupa === 'patrycjusze'
  ? chetniStawki(stawkaPatrycjuszy(P.odczute.patrycjusze[0]), BEZ_ULG)
  : chetniStawki(sredniaMieszkancow(G, P.odczute.mieszkancy), P.odczuteUlgi));
/** Czy strefa firm odłożyła na wyższy poziom: null — tak albo nie dotyczy, inaczej powód. */
export function odlozone(P, klucz, strefa) {
  if (!GRUPA_TYPU[strefa.typ]) return null;
  const q = P.kapital[klucz], v = q && q[0] === strefa.poziom ? q[1] : 0;
  return v >= 1 - 1e-9 ? null : `firmy odłożyły na rozbudowę ${Math.floor(v * 100)}% (tempo zależy od podatku)`;
}

/** Średnia stawka mieszkańców ważona ludźmi na poziomach. */
function sredniaMieszkancow(G, stawki) {
  let s = 0, n = 0;
  for (const b of G.B) if (b && b.m > 0 && b.mieszka && !patrycjuszowski(b)) { s += stawki[ip(b.poziom)] * b.mieszka; n += b.mieszka; }
  return n ? s / n : stawki[0];
}

// ------------------------------------------------------------------------------------------------ kto ile płaci

const tab = () => Array(NP).fill(0);
/** Majątek patrycjusza [× zwykły] z wartości miejsca rezydencji. */
const majatek = (w) => C.patrycjusz.przyZerze + ((C.patrycjusz.przyStu - C.patrycjusz.przyZerze) * w) / 100;
/** Zarobek pracującego [kr na miesiąc] w miejscu o wartości `w`. */
export const zarobekMiejsca = (w) => C.zarobek.zwykly + (w - C.zarobek.wartosc) * C.zarobek.zaPunkt;
/** Wartość miejsca budynku; jeszcze nie policzona — zwykła. */
const wartosc = (G, b) => (G.wartosc ? wartoscW(G, b.x, b.y) : null) ?? C.zarobek.wartosc;
/** Obsadzone etaty firmy razem z tymi, które zajmują roboty. */
const obsada = (b) => (b.typ === 'przemyslowa' ? Math.min(b.p, b.pracuje + (b.roboty || 0) * C.etatyRobota) : b.pracuje);
/**
 * PODSTAWA: ilu podatników na każdym poziomie (`bezrob` — dorośli bez pracy). `nowi*` — część objęta ulgą (świeżo przybyli, nowe zakłady). Pamiętana na sekundę
 * gry, więc panel i pasek mogą pytać co klatkę. `patrycjusze` — osoby, `majatki` — one × majątek, `czescPatrycjuszy` — ile podatku im zostawia przywilej, `roboty` — pracujące; `handel` i `przemysl`
 * to etaty razem z zajętymi przez roboty, `zarobek` — średni zarobek dorosłych z domów poziomu.
 */
export function podstawaPodatkow(P, G) {
  if (P.pamiec && P.pamiec.G === G && P.pamiec.czas === G.czas && P.pamiec.nr === G.przylecialo) { P.pamiec.v.czescPatrycjuszy = czescPatrycjuszy(G); return P.pamiec.v; }
  const zarobki = tab(), v = {
    zarobek: Array(NP).fill(C.zarobek.zwykly), pracuja: tab(), bezrob: tab(), nowiPracuja: tab(), nowiBezrob: tab(),
    handel: tab(), przemysl: tab(), noweHandel: tab(), nowePrzemysl: tab(), patrycjusze: 0, majatki: 0, czescPatrycjuszy: czescPatrycjuszy(G), roboty: 0, bezMediow: 0, wCytadeli: G.sumy.wCytadeli
  };
  const swieze = G.czas - C.ulgi.zaklady.miesiecy * MIESIAC, B = G.B, L = G.L;
  for (const b of B) {
    if (!b) continue;
    const i = ip(b.poziom);
    if (patrycjuszowski(b)) { v.patrycjusze += b.mieszka; v.majatki += b.mieszka * majatek(wartosc(G, b)); continue; }
    if (b.m > 0) { v.pracuja[i] += b.zatrudnieni; v.bezrob[i] += b.pracownicy - b.zatrudnieni; if (b.pracownicy) zarobki[i] += b.pracownicy * zarobekMiejsca(wartosc(G, b)); continue; }
    const g = GRUPA_TYPU[b.typ];
    const n = g && !b.plac ? obsada(b) : 0;
    if (!n) continue;
    if (!(b.prad && b.woda)) { v.bezMediow += b.pracuje; continue; }
    v[g][i] += n;
    if (g === 'przemysl') v.roboty += b.roboty || 0;
    if ((b.od || 0) > swieze) v[g === 'handel' ? 'noweHandel' : 'nowePrzemysl'][i] += n;
  }
  const od = G.czas - C.ulgi.osadnicy.miesiecy * MIESIAC;
  for (let i = 0; i < L.n; i++) {
    if (L.dom[i] === 0 || L.od[i] <= od || !(L.flagi[i] & PRACUJE)) continue;
    v[L.praca[i] >= 0 ? 'nowiPracuja' : 'nowiBezrob'][ip(B[L.dom[i]].poziom)]++;
  }
  for (let i = 0; i < NP; i++) { const n = v.pracuja[i] + v.bezrob[i]; if (n) v.zarobek[i] = zarobki[i] / n; }
  P.pamiec = { G, czas: G.czas, nr: G.przylecialo, v };
  return v;
}

/**
 * PRZYCHÓD miesięczny [kr] z podstawy `V`, stawek i decyzji (0…1): { mieszkancy, patrycjusze, handel, przemysl, roboty, przelot, ulgi (stracone przez
 * każdą ulgę), poziomy: { grupa: [4] }, razem }.
 */
export function przychodPodatkow(V, stawki, ulgi, przybysze = 0) {
  const T = C.podstawa, out = { mieszkancy: 0, patrycjusze: 0, handel: 0, przemysl: 0, roboty: 0, przelot: Math.round(przybysze * C.przelot.kr * ulgi.przelot), ulgi: { osadnicy: 0, bezrobotni: 0, zaklady: 0 }, poziomy: kazda(tab), razem: 0 };
  for (let i = 0; i < NP; i++) {
    const k = (stawki.mieszkancy[i] / 100) * V.zarobek[i], b = k * C.bezPracy, uO = ulgi.osadnicy, uR = ulgi.bezrobotni;
    const pelny = k * V.pracuja[i] + b * V.bezrob[i];
    const rodz = b * V.bezrob[i] * uR, osad = (k * V.nowiPracuja[i] + b * V.nowiBezrob[i] * (1 - uR)) * uO;
    out.ulgi.bezrobotni += rodz; out.ulgi.osadnicy += osad;
    out.poziomy.mieszkancy[i] = pelny - rodz - osad;
    for (const [g, nowe] of [['handel', 'noweHandel'], ['przemysl', 'nowePrzemysl']]) {
      const e = (stawki[g][i] / 100) * T[g][i], ulga = e * V[nowe][i] * ulgi.zaklady;
      out.ulgi.zaklady += ulga;
      out.poziomy[g][i] = e * V[g][i] - ulga;
    }
  }
  // śpiące grupy mają zero podatników, więc nic nie dodają (projekt bez ich stawek też jest poprawny)
  if (V.majatki) out.poziomy.patrycjusze[0] = (stawki.patrycjusze[0] / 100) * C.patrycjusz.majatek * V.majatki * V.czescPatrycjuszy;
  if (V.roboty) out.poziomy.roboty[0] = stawki.roboty[0] * V.roboty;
  for (const g of GRUPY) { out[g] = Math.round(out.poziomy[g].reduce((a, v) => a + v, 0)); out.poziomy[g] = out.poziomy[g].map(Math.round); out.razem += out[g]; }
  for (const u in out.ulgi) out.ulgi[u] = Math.round(out.ulgi[u]);
  out.razem += out.przelot;
  return out;
}
export const liczbaDecyzji = (ulgi) => Object.fromEntries(DECYZJE.map((d) => [d, +ulgi[d]]));

/** Średnie stawki i decyzje od początku miesiąca (świeży miesiąc — bieżące). */
export function sredniaMiesiaca(P) {
  const M = P.miesiac;
  if (!(M.s > 0)) return { stawki: P.stawki, ulgi: liczbaDecyzji(P.ulgi), patrycjusze: 1 };
  return { patrycjusze: M.patrycjusze / M.s, stawki: kazda((g) => M.stawki[g].map((v) => v / M.s)), ulgi: Object.fromEntries(DECYZJE.map((d) => [d, M.ulgi[d] / M.s])) };
}
/** Nowy miesiąc: sumy od zera. */
export function nowyMiesiac(P, G) {
  P.miesiac = { s: 0, stawki: kazda(tab), ulgi: decyzje(0), patrycjusze: 0, przylecialo: G.przylecialo, jednorazowe: 0, bale: 0, pozyczki: 0, pozary: 0 };
}

// ------------------------------------------------------------------------------------------------ decyzje gracza

/** Stawka grupy w zakresie i na kroku suwaka. */
export function poprawnaStawka(v, g = 'mieszkancy') { const Z = zakresStawki(g); return Number.isFinite(+v) ? ogranicz(Math.round(+v / Z.krok) * Z.krok, Z.min, Z.max) : Z.zwykla; }
/** Kopia ustawień gracza do przymiarki w panelu. */
export const projektPodatkow = (P) => ({ stawki: kazda((g) => [...P.stawki[g]]), ulgi: { ...P.ulgi } });
/** Zatwierdza projekt (grupa bez poziomów dostaje jedną stawkę, z rozbitej — średnią): { stawki?: { grupa: liczba | [4] }, ulgi?: { decyzja: bool } }. */
export function ustawPodatki(P, projekt) {
  for (const g of GRUPY) {
    const s = projekt.stawki?.[g];
    if (s === undefined) continue;
    const l = Array.isArray(s) ? s : Array(NP).fill(s), jedna = l.reduce((a, v) => a + +v, 0) / l.length;
    for (let i = 0; i < NP; i++) P.stawki[g][i] = poprawnaStawka(Z_POZIOMAMI.includes(g) ? l[i] : jedna, g);
  }
  for (const d of DECYZJE) if (projekt.ulgi && d in projekt.ulgi) P.ulgi[d] = !!projekt.ulgi[d];
  return P;
}
/** Danina kryzysowa: ile da teraz i za ile sekund znowu można. */
export function stanDaniny(P, G) {
  const kwota = Math.round((G.sumy.pracownicy - G.B[0].pracownicy) * C.danina.kr);
  const za = P.daninaOd === null ? 0 : Math.max(0, P.daninaOd + C.danina.przerwa * MIESIAC - G.czas);
  return { kwota, za, wolno: za <= 0 && kwota > 0 };
}
/** Pobiera daninę; zwraca kwotę do dopisania do konta (0 — nie wolno). */
export function pobierzDanine(P, G) {
  const d = stanDaniny(P, G);
  if (!d.wolno) return 0;
  P.daninaOd = G.czas; P.zlosc = 1; P.miesiac.jednorazowe += d.kwota;
  przelicz(P);
  return d.kwota;
}

// ------------------------------------------------------------------------------------------------ zapis

export function zapiszPodatki(P) {
  const { punkty, punktyPatrycjuszy, roboty, wspolne, etaty, pamiec, ...zapis } = P;
  return JSON.parse(JSON.stringify(zapis));
}
/** Wczytanie; brak pola (stary zapis) albo zepsute dane — zwykłe stawki, bez ulg. `przylecialo` — licznik przybyszów gospodarki. */
export function wczytajPodatki(dane, przylecialo = 0) {
  const P = utworzPodatki();
  P.miesiac.przylecialo = przylecialo;
  if (!dane || dane.wersja !== C.wersja) return P;
  const d = JSON.parse(JSON.stringify(dane)), liczby = (t, ile) => Array.isArray(t) && t.length === ile && t.every(Number.isFinite);
  if (d.stawki) ustawPodatki(P, { stawki: kazda((g) => (liczby(d.stawki[g], NP) ? d.stawki[g] : P.stawki[g])) });
  if (d.ulgi) for (const k of DECYZJE) P.ulgi[k] = !!d.ulgi[k];
  for (const g of GRUPY) {
    const o = d.odczute?.[g];
    P.odczute[g] = !liczby(o, NP) ? [...P.stawki[g]] : Z_POZIOMAMI.includes(g) ? o : Array(NP).fill(o.reduce((a, v) => a + v, 0) / NP);
  }
  for (const k of DECYZJE) P.odczuteUlgi[k] = Number.isFinite(d.odczuteUlgi?.[k]) ? d.odczuteUlgi[k] : +P.ulgi[k];
  const M = d.miesiac;
  if (M && M.s > 0 && !Number.isFinite(M.patrycjusze)) M.patrycjusze = M.s;              // zapis sprzed przywilejów: płacili całość
  // zapis sprzed patrycjuszy i robotów: ich średnia miesiąca = bieżąca stawka
  if (M && M.stawki && M.s > 0) for (const g of GRUPY) if (!(g in M.stawki)) M.stawki[g] = P.stawki[g].map((v) => v * M.s);
  if (M && M.s > 0 && GRUPY.every((g) => liczby(M.stawki?.[g], NP)) && DECYZJE.every((k) => Number.isFinite(M.ulgi?.[k]))) P.miesiac = { ...P.miesiac, ...M };
  else if (M && Number.isFinite(M.przylecialo)) P.miesiac.przylecialo = M.przylecialo;
  P.bank = wczytajBank(d.bank);
  if (Number.isFinite(d.zlosc)) P.zlosc = d.zlosc;
  if (Number.isFinite(d.daninaOd)) P.daninaOd = d.daninaOd;
  if (d.kapital && typeof d.kapital === 'object') P.kapital = d.kapital;
  if (Array.isArray(d.historia)) P.historia = d.historia.filter((w) => w && Number.isFinite(w.roznica)).slice(-C.historia);
  if (Number.isFinite(d.kontoPo)) P.kontoPo = d.kontoPo;
  przelicz(P);
  return P;
}
