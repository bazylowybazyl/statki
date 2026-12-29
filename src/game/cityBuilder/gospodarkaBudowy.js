// City builder — GOSPODARKA MIASTA (zlecenie użytkownika 2026-12-27: „mieszkańcy, praca, prąd, woda, zadowolenie i renoma
// w nowych plikach, bez agentów na drogach”). Czysty JS (przeglądarka i Node), bez three, DOM i Math.random: to samo miasto
// i ten sam czas dają ten sam wynik.
//
// JAK TO DZIAŁA
//  - PIONIERZY są na pokładzie cytadeli (dom 0) i pracują w jej porcie; wprowadzają się, gdy stanie dom z prądem i wodą.
//    Potem ludzi przywozi STATEK co `statek.co` s: najmniejsza z trzech liczb — wolne mieszkania, miejsca, chętni;
//  - każdy mieszkaniec ma STAŁY dom i STAŁĄ pracę (`gospodarkaLudzie.js`), dojazd liczy się po drogach (`gospodarkaDojazdy.js`);
//  - PRĄD I WODA idą połączonymi drogami od cytadeli (do limitu), elektrowni i stacji mediów (`gospodarkaMedia.js`);
//  - ZADOWOLENIE domu i RENOMA kolonii (`gospodarkaZadowolenie.js`): długo niezadowoleni wracają na statek, renoma decyduje, ilu
//    chętnych przyleci;
//  - POZIOM strefy rośnie, gdy `wolnoPoziom` pozwoli: 1 — prąd i woda, 2 — też praca i sklep, 3 — też straż, policja i szpital,
//    4 — też wysoka renoma (klasa drogi zostaje sufitem — `wzrostBudowy.js`).
// Liczby — `gospodarkaLiczby.js`.
//
// WPIĘCIE (strona `dema/budowa-miasta.js`; plik należy do sesji prowadzącej buildera):
//  - start: `G = utworzGospodarke()`; pętla: `krokGospodarki(G, dt × prędkość czasu, miasto, W, zdarzenia, godzina)` zaraz po kroku wzrostu
//    (`W` — stan wzrostu albo null: „od razu”, `godzina` — z zegara miasta); krok logiki co 1 s, rozłożony na sześć klatek;
//  - wzrost: w `opcjeWzrostu.uklad(k, p)` na początku `if (!wolnoPoziom(G, k, p)) return null;`;
//  - pasek: `podsumowanie(G)`; klik w budynek: `szczegolyBudynku(G, id)`; strefa stoi w miejscu — `brakiPoziomu(G, k, p)`;
//  - zapis: pole `gospodarka` = `zapiszGospodarke(G)`, wczytanie `wczytajGospodarke(dane)` (brak pola — nowa kolonia), a gdy miasto i wzrost
//    też są już wczytane — `przygotujGospodarke(G, miasto, W)`, żeby gra nie szarpnęła w pierwszej klatce.
// AGENT: ruch uliczny ma brać ludzi z `G.L` (dom i praca na człowieka) i jeździć po łączach `G.siec`.
import { GOSPODARKA, USLUGI, USLUG_POZIOMU, NAZWY_USLUG, pojemnoscBudynku, miejscaStatku } from './gospodarkaLiczby.js';
import { utworzDojazdy, kotwica, kotwicaCytadeli, podpisDrog } from './gospodarkaDojazdy.js';
import { rozdziel, utworzRozdzial, zuzycieBudynku, mocBudynku } from './gospodarkaMedia.js';
import {
  utworzLudzi, dodajCzlowieka, policzLudzi, wyprowadz, zwolnij, zwolnijNadmiar, przeliczDojazdy, odswiezDojazdy, wolneMieszkania, wprowadz, zatrudnij, odejdz,
  bezdomniOdchodza, odlecieli, zapiszLudzi, wczytajLudzi
} from './gospodarkaLudzie.js';
import { dziala, policzOtoczenie, budynkiOkolicy, punktyDomu, krokZadowolenia, krokRenomy, chetni, miejscaTeraz, portyKolonistow, ratuszCzynny, czasySluzb, WOZY } from './gospodarkaZadowolenie.js';
import { utworzWartosc, krokWartosci, wartoscW, opisWartosci } from './gospodarkaWartosc.js';
import {
  GRUPY, NAZWY_GRUP_LUDZI, utworzGrupy, zapiszGrupy, wczytajGrupy, krokRobotow, krokRezydencji, nowaRezydencja, obsada, dlaLudzi, chetniPatrycjusze, prestiz, rezydencja, uwagiGrup, podsumowanieGrup
} from './gospodarkaGrupy.js';
import { krokPrzywilejow, mnoznikCzynszu } from './gospodarkaPrzywileje.js';
import { miejsceZrodla } from './gospodarkaWiatr.js';
import { polaczeniaSieci, bilansMiasta, uwagiPolaczen, opisBraku, zapowiedzStrefyW, siecMediowW } from './gospodarkaPrzeplywy.js';
export { stanPolaczen } from './gospodarkaPrzeplywy.js';
import { LOTY, utworzLoty, zapiszLoty, sprawdzLoty, krokLotow, zasiegStacji } from './gospodarkaLoty.js';
import { GODZIN_NA_S, SREDNIO, SZCZYT_SLONCA, poraDoby, magazynEnergii, prognozaPradu, prognozaCzesci, prognozaGrupy, czescZBudowla, nowaCzesc, kiedy } from './gospodarkaEnergia.js';
import { godzinaDoby } from './dobaMiasta.js';
import { utworzPozary, krokPozarow, zapiszPozary, wczytajPozary, odtworzPozary } from './pozaryMiasta.js';
import { uwagiPozarow, uwagiOgnia } from './pozaryPanel.js';
import { MIEJSCA } from './rozrywkaLiczby.js';
import { BUDOWLE, RODZAJE_BUDOWLI } from './budowleBudowy.js';
import { niewykonczony } from './wzrostBudowy.js';
import { utworzPodatki, krokPodatkow, czescEtatow, mnoznikChetnych, odlozone, zapiszPodatki, wczytajPodatki } from './podatkiMiasta.js';
import { GRUPA_TYPU } from './podatkiLiczby.js';
import {
  utworzRozrywke, krokRozrywki, odtworzRozrywke, mnoznikRozrywki, brakWypoczynku, lozkaDlaOsadnikow, uwagiRozrywki, uwagiMiejsca, zapiszRozrywke, wczytajRozrywke
} from './rozrywkaMiasta.js';

const C = GOSPODARKA;
const ZERO = () => ({ ludnosc: 0, wCytadeli: 0, wPrzebudowie: 0, patrycjusze: 0, czekaPatrycjuszy: 0, czekaja: 0, pracownicy: 0, zatrudnieni: 0 });

/**
 * Rekord budynku: `m` mieszkań, `p` etatów, `poziom` zabudowy 1–4 (0 — cytadela i budowle osobne), `od` — kiedy powstał [s], `etaty` — ile zatrudni teraz, liczniki ludzi, media, zadowolenie; `plac` — rozebrany,
 * czeka na budynki `nowe` (id); `grupa` — 'ludzie' albo 'patrycjusze' (rezydencja, `m0` — mieszkania przed nią), `roboty` — w bazie albo przy pracy, `cele` — te z nich, które już stoją (numery); `czynnik` — mnożnik mocy źródła w tym miejscu.
 */
function rekord(id, kl, typ, klucz, x, y, r, m, p) {
  return {
    id, kl, typ, klucz, x, y, r, m, p, poziom: 0, czynnik: 1, od: 0, etaty: 0, nadmiar: 0, mieszka: 0, pracownicy: 0, zatrudnieni: 0, sumaMin: 0, pracuje: 0, prad: false, woda: false,
    tPrad: -1, tWoda: -1, zad: C.zadowolenie.baza, cel: C.zadowolenie.baza, zle: 0, bezM: 0, okolica: 0, tSklep: Infinity, tUslug: USLUGI.map(() => Infinity), halas: 0, dodPrad: 0, energia: 0, przeplyw: 0, stacja: -1, spacer: 0, leci: 0, roz: null,
    grupa: 'ludzie', m0: 0, roboty: 0, ciezkich: 0, wymiana: 0, pusta: 0, czynsz: 0, nastroj: 0, ratusz: false, sluzby: null, tanio: 0, wartosc: 0, widok: 0, obokRobotow: 0, tLuksus: Infinity, plac: false, zamkniety: false, spalony: false, nowe: null, cele: null, rez: null, celRez: -1, znika: false
  };
}
/**
 * Czy gracz może już postawić park. Bez tego potrzeba wypoczynku zatrzymałaby miasto przy ok. 6 tys. osób, a on nie miałby na to rady.
 * Warunkiem jest PARK, nie dowolne miejsce: `rozrywkaMiasta.js` bez parku w pasku nie ogranicza potrzeby (`STROP`).
 */
const SA_PARKI = RODZAJE_BUDOWLI.some((r) => MIEJSCA[r]?.typ === 'park');

/** Pożary w grze. Gracz wyłącza je w panelu (`G.pozary.wlaczone`); próba albo test bez pożarów ustawia `G.pozaryCzynne = false`. */
const SA_POZARY = true;

/** Pola liczone od nowa (poza zapisem). `rozrywkaCzynna` — testy włączają ją same. */
function ulotne(G) {
  G.pozaryCzynne = SA_POZARY; G.rozrywkaCzynna = SA_PARKI; G.wartosc = utworzWartosc(); G.wersjaKorkow = 0; G.teren = null; G.godzina = null; G.pora = SREDNIO; G.puste = new Set(); G.wersjaDostaw = -1;
  G.polaczenia = []; G.polaczeniaZ = null;
  G.kot = []; G.siec = null; G.noweDrogi = false; G.doOdswiezenia = 0; G.krawedzie = null; G.podpis = ''; G.mapa = new Map(); G.strefy = new Map(); G.noweKlucze = new Map(); G.rozdzial = { prad: utworzRozdzial(), woda: utworzRozdzial() }; G.wersjaZabudowy = 0; G.wersjaOkolicy = 1; G.podpisOkolicy = 0; G.wskOkolicy = 0;
  return G;
}

/** Nowa kolonia: cytadela z pionierami na pokładzie. */
export function utworzGospodarke() {
  const G = {
    wersja: C.wersja, czas: 0, reszta: 0, faza: 0, wskaznik: 0, renoma: C.renoma.start, srednie: null, obsluga: 1, statek: { t: null, nr: 0, przylecialo: 0, odlecialo: 0 },
    przylecialo: 0, odlecialo: 0, podatki: utworzPodatki(), rozrywka: utworzRozrywke(), grupy: utworzGrupy(), pozary: utworzPozary(), loty: utworzLoty(), historia: [], B: [rekord('cytadela', 'cytadela', 'cytadela', null, 0, 0, 140, 0, C.cytadela.praca)], L: utworzLudzi(),
    sumy: ZERO(), prad: { moc: 0, zuzycie: 0, bez: 0 }, woda: { moc: 0, zuzycie: 0, bez: 0 }
  };
  for (let i = 0; i < C.cytadela.pionierzy; i++) dodajCzlowieka(G.L, 0);
  return ulotne(G);
}

// ------------------------------------------------------------------------------------------------ budynki miasta → rekordy

/**
 * Budynek przeszedł pod inny klucz strefy (zmiana drogi obok): `G.noweKlucze` nowy → stary przez jeden krok logiki, żeby dane trzymane
 * pod kluczem strefy (oszczędności firm w `podatkiMiasta.js`) mogły przejść razem z nią.
 */
function nowyKlucz(G, b, klucz) {
  if (b.klucz !== klucz && b.klucz && klucz) G.noweKlucze.set(klucz, b.klucz);
  b.klucz = klucz;
}

const widziane = new Set(), wBudowie = new Set(), nowe = [], znikaja = [], przebudowy = [];
/**
 * Rekordy budynków ze stanu miasta: gotowe budynki stref (wzrost `W`: stoją albo czekają na rozbiórkę) i budowle osobne. Budynek, który
 * dostał nowe id, a stoi w tym samym miejscu (przebudowa drogi obok zmienia klucz strefy), zatrzymuje mieszkańców i pracowników.
 * PRZEBUDOWA: budynek rozebrany pod nowy zostaje rekordem `plac` z listą `nowe` (id budynków jego grupy przejścia) — ludzie mają
 * dalej swój dom i pracę, a gdy nowy stanie, przechodzą do niego, zanim zajmie go ktokolwiek inny.
 */
function synchronizuj(G, miasto, W) {
  const stan = miasto.stan, { B, kot, L } = G;
  G.teren = miasto.teren || null;
  G.noweKlucze.clear(); widziane.clear(); wBudowie.clear(); nowe.length = znikaja.length = przebudowy.length = 0;
  const cyt = B[0];
  cyt.x = stan.cytadela.x; cyt.y = stan.cytadela.y;
  const zglos = (id, kl, typ, klucz, x, y, dl, gl, poziom) => {
    const i = G.mapa.get(id), b = i === undefined ? null : B[i];
    if (b && b.kl === kl && Math.abs(b.x - x) < 1 && Math.abs(b.y - y) < 1) { nowyKlucz(G, b, klucz); b.poziom = poziom; if (b.plac && !b.spalony) { b.plac = false; b.nowe = null; G.wersjaZabudowy++; } widziane.add(i); } else nowe.push({ id, kl, typ, klucz, x, y, dl, gl, poziom });
  };
  if (W) {
    for (const k in W.strefy) {
      const z = W.strefy[k];
      for (const q of z.e) {
        if (W.ciag && niewykonczony(W, q.b.id)) wBudowie.add(q.b.id);
        else if (q.st === 2 || q.st === 4) zglos(q.b.id, q.b.klocek, z.typ, k, q.g[0], q.g[1], q.g[3], q.g[4], q.p);
        else if (q.st === 0 || q.st === 1 || q.st === 3) wBudowie.add(q.b.id);
      }
      if (z.przejscie) for (const g of z.przejscie.grupy) {
        // grupa bez nowych budynków (biegnie tam droga albo zieleń): ludzie idą do dowolnego nowego budynku strefy
        const dokad = g.nowe.length ? g.nowe : [...z.e.keys()].filter((n) => !z.e[n].stary && z.e[n].st !== 6);
        if (!dokad.length) continue;
        for (const j of g.stare) {
          const q = z.e[j], i = q.st >= 5 ? G.mapa.get(q.b.id) : undefined;
          if (i !== undefined && B[i] && !B[i].nowe) B[i].nowe = dokad.map((n) => z.e[n].b.id);
        }
      }
    }
  } else {
    const typy = new Map(stan.strefy.map((s) => [s.klucz, s.typ]));
    for (const b of stan.budynki) zglos(b.id, b.klocek, typy.get(b.strefa), b.strefa, b.x, b.y, b.dl, b.gl, b.poziom);
  }
  for (const b of stan.budowle || []) if (C.budowle[b.rodzaj]) { const k = BUDOWLE[b.rodzaj]; zglos(b.id, b.rodzaj, 'usluga', null, b.x, b.y, k.dl, k.gl, 0); }

  for (let i = 1; i < B.length; i++) {
    const b = B[i];
    if (!b || widziane.has(i)) continue;
    if (b.nowe) { przebudowy.push(i); if (!b.plac) { b.plac = true; b.prad = b.woda = false; G.wersjaZabudowy++; } } else znikaja.push(i);
  }
  for (const q of nowe) {
    const j = znikaja.findIndex((i) => B[i] && B[i].kl === q.kl && Math.abs(B[i].x - q.x) < 1 && Math.abs(B[i].y - q.y) < 1);
    if (j >= 0) { const i = znikaja[j]; znikaja.splice(j, 1); if (G.mapa.get(B[i].id) === i) G.mapa.delete(B[i].id); B[i].id = q.id; nowyKlucz(G, B[i], q.klucz); B[i].poziom = q.poziom; G.mapa.set(q.id, i); q.id = null; }
  }

  // drogi: nowa sieć tylko po zmianie geometrii (malowanie stref też podmienia tablicę krawędzi)
  if (G.krawedzie !== stan.krawedzie) {
    G.krawedzie = stan.krawedzie;
    const p = podpisDrog(stan);
    if (p !== G.podpis) {
      G.podpis = p; G.siec = utworzDojazdy(stan); kot[0] = kotwicaCytadeli(G.siec);
      for (let i = 1; i < B.length; i++) kot[i] = B[i] ? kotwica(G.siec, B[i].x, B[i].y, B[i].r) : null;
      G.noweDrogi = true;                                                      // dojazdy ludzi — w części 3, żeby nie nakładać kosztów
      G.podpisOkolicy = 0;
    }
  }
  let wolny = 1, zmiana = znikaja.length > 0;
  for (const q of nowe) {
    if (!q.id) continue;
    const poj = q.typ === 'usluga' ? { m: 0, p: C.budowle[q.kl].praca } : pojemnoscBudynku(q.typ, q.kl, q.dl, q.gl);
    while (wolny < B.length && B[wolny]) wolny++;
    B[wolny] = rekord(q.id, q.kl, q.typ, q.klucz, q.x, q.y, Math.min(q.dl, q.gl) / 2, poj.m, poj.p);
    B[wolny].poziom = q.poziom; B[wolny].od = G.czas;
    if (q.typ === 'usluga') B[wolny].czynnik = miejsceZrodla(C.budowle[q.kl], miasto.teren, q.x, q.y)?.czynnik ?? 1;
    kot[wolny] = kotwica(G.siec, q.x, q.y, B[wolny].r);
    // nowy dom w osobnej dzielnicy czeka na ocenę (praca, sklep, media), zanim ktoś się wprowadzi
    if (kot[wolny] && kot[wolny].c !== G.siec.glowna) B[wolny].zad = B[wolny].cel = 0;
    G.mapa.set(q.id, wolny);
    zmiana = true;
  }
  nowe.length = 0;

  // ludzie z przebudowy do gotowych budynków grupy, ze zburzonych — do cytadeli
  let ruch = false;
  for (const i of przebudowy) {
    const b = B[i];
    b.cele = null;
    for (const id of b.nowe) { const j = G.mapa.get(id); if (j !== undefined && B[j] && !B[j].plac) (b.cele || (b.cele = [])).push(j); }
    b.celRez = rezydencja(b) && b.cele ? nowaRezydencja(G, b) : -1;
    if (!b.nowe.some((id) => wBudowie.has(id))) znikaja.push(i);               // cała grupa stoi (albo już nie powstanie)
    if (b.cele) ruch = true;
  }
  for (const i of znikaja) { B[i].znika = true; ruch = true; }
  if (ruch) wyprowadz(B, L, kot, G.siec, G.czas);
  for (const i of znikaja) { if (G.mapa.get(B[i].id) === i) G.mapa.delete(B[i].id); B[i] = null; kot[i] = null; zmiana = true; }
  if (zmiana) G.wersjaZabudowy++;

  // linie energetyczne i rury: co łączą, zależy od nich samych, od dróg i od budowli na końcach
  const Z = G.polaczeniaZ, lista = stan.polaczenia || null;
  if (!lista) { if (G.polaczenia.length) G.polaczenia = []; G.polaczeniaZ = null; } else if (!Z || Z.lista !== lista || Z.siec !== G.siec || Z.wersja !== G.wersjaZabudowy) {
    G.polaczenia = polaczeniaSieci(stan, G.siec, kot, G.mapa); G.polaczeniaZ = { lista, siec: G.siec, wersja: G.wersjaZabudowy };
  }
}

// ------------------------------------------------------------------------------------------------ krok

/**
 * Krok gospodarki o `dt` s czasu gry. `godzina` — zegar miasta (0–24) na KONIEC tego czasu; bez niej prąd liczy się średnią z doby. Zdarzenia (do obrazu i komunikatów): { typ: 'statek', nr, przylecialo, odlecialo, miejsca } ·
 * { typ: 'media', co: 'prad' | 'woda', brak: true | false } (zaczęło albo przestało brakować) · { typ: 'zwolnienia', id }.
 */
export function krokGospodarki(G, dt, miasto, W = null, zdarzenia = [], godzina = null) {
  if (!(dt > 0)) return zdarzenia;
  przygotujGospodarke(G, miasto, W);
  G.reszta += dt;
  const czesc = C.krok / FAZY.length;
  while (G.reszta >= czesc - 1e-9) {
    G.reszta -= czesc;
    // godzina tej części kroku; zaokrąglona, żeby wynik nie zależał od podziału czasu na klatki
    G.godzina = Number.isFinite(godzina) ? Math.round(godzinaDoby(godzina - Math.max(0, G.reszta) * GODZIN_NA_S) * 1e6) / 1e6 : null;
    FAZY[G.faza](G, miasto, W, zdarzenia);
    G.faza = (G.faza + 1) % FAZY.length;
  }
  return zdarzenia;
}

/**
 * PO WCZYTANIU ZAPISU strona woła to od razu, razem z resztą wczytywania: budynki, dojazdy i mapa wartości liczą się naraz (w dużym mieście
 * ok. 0,2–0,3 s). Bez tego zrobi to pierwszy krok, czyli jedna klatka gry. Drugi raz nic nie robi.
 */
export function przygotujGospodarke(G, miasto, W = null) {
  if (G.siec) return;
  synchronizuj(G, miasto, W); odtworzPozary(G); noweDojazdy(G); sprawdzLoty(G);
  if (G.czas > 0) odtworz(G);
}

/**
 * NOWE CZASY ULIC: ruch uliczny woła to po zmianie `G.siec.lacza[…].T` (korek). Drogi się nie zmieniły, więc nikt nie traci pracy, a prąd i
 * woda płyną jak dotąd. Dojazdy ludzi, zasięg usług, rozrywka i wartość miejsc odświeżają się po trochu w kolejnych krokach.
 */
export function noweCzasy(G) {
  if (!G.siec) return;
  G.siec.odWezla.fill(undefined);
  G.wersjaKorkow++; G.wersjaOkolicy++; G.rozrywka.wersjaCzasow++;
  G.doOdswiezenia = G.L.n;
}

/** Dojazdy ludzi po zmianie dróg; kto nie ma jak dojechać, traci pracę. */
function noweDojazdy(G) {
  G.noweDrogi = false; G.doOdswiezenia = 0;
  przeliczDojazdy(G.L, G.kot, G.siec);
  policzLudzi(G.B, G.L, G.sumy);
}

/** Po wczytaniu zapisu: wartość miejsc, otoczenie i stan stref od razu, nie po trochu. */
function odtworz(G) {
  krokWartosci(G, G.teren, true);
  const inne = budynkiOkolicy(G.B, [], G.puste);
  for (let i = 1; i < G.B.length; i++) if (G.B[i] && G.B[i].klucz) policzOtoczenie(G, G.siec, i, inne);
  policzStrefy(G);
  if (G.rozrywkaCzynna) odtworzRozrywke(G);
}

// Krok logiki (1 s) idzie w sześciu równych częściach: w dużym mieście (5 tys. budynków, 20 tys. ludzi) cały naraz trwa ~4–10 ms
// i co sekundę szarpałby obrazem. Kolejność części jest stała, więc wynik nie zależy od długości klatki.
const FAZY = [fazaMiasta, fazaMediow, fazaLudzi, fazaRozrywki, fazaOkolicy, fazaRenomy];

/** Ilu mieszkańców liczy handel: patrycjusz kupuje za kilku. */
const klienci = (G) => G.sumy.ludnosc + (GRUPY.patrycjusze.klienci - 1) * G.sumy.patrycjusze;

/** 1. Co stoi w mieście, drogi, liczniki ludzi. */
function fazaMiasta(G, miasto, W) {
  G.czas += C.krok;
  synchronizuj(G, miasto, W);
  policzLudzi(G.B, G.L, G.sumy);
}

/** Oczyszczalnie: razem najwyżej część `odzysk` tego, co miasto zużyło w poprzednim kroku — ścieków nie ma więcej niż wody. */
function odzyskWody(G) {
  let razem = 0, czesc = 0;
  for (const b of G.B) { const d = b && b.typ === 'usluga' ? C.budowle[b.kl] : null; if (d?.odzysk && b.prad) { razem += d.daje.woda; czesc = d.odzysk; } }
  if (razem) for (const b of G.B) if (b && b.typ === 'usluga' && C.budowle[b.kl].odzysk) b.czynnik = Math.min(1, (czesc * G.woda.zuzycie) / razem);
}

/** 2. Prąd i woda, etaty zakładów. */
function fazaMediow(G, miasto, W, zd) {
  const dt = C.krok, { B, L, kot, siec: S } = G;
  odzyskWody(G);
  G.pora = G.godzina === null ? SREDNIO : poraDoby(G.godzina, G.pora === SREDNIO ? {} : G.pora);
  // prąd, potem woda (stacja mediów bez prądu nie pompuje)
  for (const co of ['prad', 'woda']) {
    const bylo = G[co].bez > 0;
    G[co] = rozdziel(B, kot, S, co, G.rozdzial[co], G.wersjaZabudowy, G.pora, C.krok * GODZIN_NA_S, G.polaczenia);
    if (bylo !== G[co].bez > 0) zd.push({ typ: 'media', co, brak: G[co].bez > 0 });
  }

  // roboty zajmują etaty w fabrykach, zanim policzą się miejsca dla ludzi
  krokRobotow(G, dt);

  // etaty: zakład działa z prądem i wodą, sklepy otwierają tyle, ilu mają klientów; dłuższa przerwa — zwolnienia
  const potrzeba = klienci(G) * C.handel.naMieszkanca;
  let miejscaHandlu = 0, zwolnienia = false, nadmiar = 0;
  for (const b of B) if (b && b.typ === 'handlowa' && dziala(b)) miejscaHandlu += b.p;
  const otwarte = miejscaHandlu > 0 ? Math.max(0, Math.min(1, (potrzeba * C.handel.zapas - C.cytadela.handel) / miejscaHandlu)) : 0;
  for (let i = 0; i < B.length; i++) {
    const b = B[i];
    if (!b || !(b.p > 0)) continue;
    if (b.plac) { b.etaty = b.nadmiar = 0; continue; }                                    // przebudowa: ludzie czekają na nowy zakład
    const ok = dziala(b) && kot[i];
    const podatek = czescEtatow(G.podatki, b);                                  // wysoki podatek — firma zatrudnia mniej ludzi
    b.etaty = !ok ? 0 : dlaLudzi(b, Math.ceil((b.typ === 'handlowa' ? b.p * otwarte : b.p) * podatek));
    b.nadmiar = ok && (podatek < 1 || b.roboty > 0) ? Math.max(0, b.pracuje - dlaLudzi(b, Math.ceil(b.p * podatek))) : 0;
    nadmiar += b.nadmiar;
    if (!b.zamkniety) b.bezM = ok ? 0 : b.bezM + dt;                             // w pożarze i naprawie załoga czeka, nikt nie jest zwalniany
    if (b.bezM > C.zwolnienia && b.pracuje > 0) { zwolnij(L, i); zwolnienia = true; zd.push({ typ: 'zwolnienia', id: b.id }); }
  }
  if (nadmiar > 0) { zwolnijNadmiar(B, L); zwolnienia = true; }
  if (zwolnienia) policzLudzi(B, L, G.sumy);
}

/** 3. Przeprowadzki z cytadeli, praca, obsada sklepów. */
function fazaLudzi(G) {
  const { B, L, kot, siec: S } = G, potrzeba = klienci(G) * C.handel.naMieszkanca;
  if (G.noweDrogi) noweDojazdy(G);
  else if (G.doOdswiezenia > 0) G.doOdswiezenia = odswiezDojazdy(L, kot, S, G.doOdswiezenia, C.naKrok.dojazdy, C.naKrok.trasy);
  wprowadz(B, L, kot, S, C.naKrok.przeprowadzki);
  zatrudnij(G, S, C.naKrok.praca);
  krokLotow(G, C.naKrok.dojazdy, C.naKrok.trasy);
  // sklepy bez towaru (`G.dostawy` — ruch uliczny, `agenciDostawy.js`): ludzie zostają w pracy, ale klienci jadą gdzie indziej
  if (G.dostawy && G.dostawy.wersja !== G.wersjaDostaw) { G.wersjaDostaw = G.dostawy.wersja; G.puste = new Set(G.dostawy.puste); }
  let handel = C.cytadela.handel, podpis = 1;
  for (let i = 0; i < B.length; i++) {
    const b = B[i];
    if (!b || (b.m > 0 && !rezydencja(b))) continue;
    const pusty = b.typ === 'handlowa' && G.puste.has(b.id);
    if (b.typ === 'handlowa' && dziala(b) && !pusty) handel += b.pracuje;
    podpis = Math.imul(podpis ^ (i * 4 + (dziala(b) && !pusty ? 2 : 0) + (b.pracuje > 0 ? 1 : 0)), 16777619) ^ b.kl.length;
  }
  G.obsluga = potrzeba > 0 ? Math.min(1, handel / potrzeba) : 1;
  if (podpis !== G.podpisOkolicy) { G.podpisOkolicy = podpis; G.wersjaOkolicy++; }
}

/** Pożary (`pozaryMiasta.js`) i rozrywka: wizyty, imprezy, goście, przestępczość (`rozrywkaMiasta.js`) — przed zadowoleniem domów. */
function fazaRozrywki(G, miasto, W, zd) {
  if (G.pozaryCzynne) krokPozarow(G, C.krok, zd);
  if (G.rozrywkaCzynna) krokRozrywki(G, C.krok, zd);
}

const okolica = [];
/** 4. Otoczenie budynków (po trochu) i zadowolenie domów. */
function fazaOkolicy(G) {
  const { B, siec: S } = G;
  krokWartosci(G, G.teren);
  const inne = budynkiOkolicy(B, okolica, G.puste);
  for (let k = 0, zostalo = C.naKrok.otoczenie; k < B.length && zostalo > 0; k++) {
    G.wskOkolicy = (G.wskOkolicy + 1) % B.length;
    const b = B[G.wskOkolicy];
    if (b && b.klucz && !b.plac && b.okolica !== G.wersjaOkolicy) { policzOtoczenie(G, S, G.wskOkolicy, inne); zostalo -= inne.length + 10; }
  }
  G.srednie = krokZadowolenia(G, C.krok);
}

/** 5. Odejścia, renoma, statek, stan stref. */
function fazaRenomy(G, miasto, W, zd) {
  const dt = C.krok, { B, L } = G;
  for (let i = 1; i < B.length; i++) {
    const b = B[i];
    if (b && !b.plac && b.zle > C.odejscie.po && Math.floor(b.zle / C.odejscie.co) !== Math.floor((b.zle - dt) / C.odejscie.co)) odejdz(B, L, i, Math.ceil(b.mieszka * C.odejscie.czesc));
  }
  bezdomniOdchodza(B, L, G.czas, lozkaDlaOsadnikow(G.rozrywka));
  policzLudzi(B, L, G.sumy);

  krokPrzywilejow(G, dt, zd);
  if (krokRezydencji(G, dt, miejscaTeraz(G))) policzLudzi(B, L, G.sumy);
  G.renoma = krokRenomy(G.renoma, G.srednie === null ? null : Math.min(100, G.srednie + prestiz(G)), dt);
  if (G.statek.t === null) { if (G.sumy.ludnosc > G.sumy.wCytadeli + G.sumy.czekaja) G.statek.t = G.czas + C.statek.co; } else if (G.czas >= G.statek.t - 1e-9) {
    const Z = zapowiedzStatku(G), bogatych = Math.min(G.sumy.czekaPatrycjuszy, Z.miejsca), odl = odlecieli(L, Z.miejsca);
    for (let i = 0; i < Z.osoby; i++) dodajCzlowieka(L, G.czas, i < Z.patrycjusze);
    G.statek = { t: G.statek.t + C.statek.co, nr: G.statek.nr + 1, przylecialo: Z.osoby, odlecialo: odl };
    G.przylecialo += Z.osoby; G.odlecialo += odl;
    if (odl) G.renoma = Math.max(0, G.renoma - (C.renoma.odlot * (odl + (GRUPY.patrycjusze.wstyd - 1) * Math.min(odl, bogatych))) / (L.n + odl));       // kto wraca, ten opowiada
    policzLudzi(B, L, G.sumy);
    zd.push({ typ: 'statek', nr: G.statek.nr, przylecialo: Z.osoby, odlecialo: odl, miejsca: Z.miejsca });
  }
  policzStrefy(G);
  krokPodatkow(G.podatki, G, dt);
  if (Math.floor(G.czas / C.historia.co) !== Math.floor((G.czas - dt) / C.historia.co)) {
    G.historia.push([Math.round(G.czas), G.sumy.ludnosc, G.sumy.zatrudnieni, Math.round(G.srednie ?? 0), Math.round(G.renoma)]);
    if (G.historia.length > C.historia.ile) G.historia.shift();
  }
}

/** Wolne etaty miasta. */
function wolneEtaty(B) { let n = 0; for (const b of B) if (b && b.etaty > b.pracuje) n += b.etaty - b.pracuje; return n; }
/** Kto przyleci następnym statkiem: { miejsca, chetni, mieszkania (wolne po rozlokowaniu ludzi z cytadeli), osoby }. */
function zapowiedzStatku(G) {
  const miejsca = miejscaTeraz(G), bezrobotni = G.sumy.pracownicy - G.sumy.zatrudnieni;
  const ch = Math.min(miejsca, Math.round(chetni(G.renoma, miejsca, wolneEtaty(G.B) - bezrobotni, miejscaStatku(G.sumy.ludnosc)) * mnoznikChetnych(G.podatki, G) * mnoznikRozrywki(G.rozrywka) * mnoznikCzynszu(G))), mieszkania = Math.max(0, wolneMieszkania(G.B) + lozkaDlaOsadnikow(G.rozrywka) - G.sumy.wCytadeli);
  const patrycjusze = Math.max(0, Math.min(chetniPatrycjusze(G, miejsca), wolneMieszkania(G.B, 'patrycjusze')));
  return { miejsca, chetni: ch, mieszkania, patrycjusze, osoby: patrycjusze + Math.min(miejsca - patrycjusze, ch, mieszkania) };
}

// ------------------------------------------------------------------------------------------------ poziomy stref

function policzStrefy(G) {
  G.strefy.clear();
  const Q = C.zadowolenie;
  for (const b of G.B) {
    if (!b || !b.klucz) continue;
    let z = G.strefy.get(b.klucz);
    if (!z) G.strefy.set(b.klucz, z = { typ: b.typ, poziom: b.poziom, przebudowa: false, ogien: 0, n: 0, bezMediow: 0, m: 0, mieszka: 0, p: 0, pracuje: 0, pracownicy: 0, zatrudnieni: 0, sklep: 0, uslugi: USLUGI.map(() => 0) });
    if (b.poziom !== z.poziom) { z.poziom = Math.min(z.poziom, b.poziom); z.przebudowa = true; }
    if (b.zamkniety || b.spalony) z.ogien++;
    if (b.plac) { z.przebudowa = true; continue; }
    z.n++; z.m += b.m; z.mieszka += b.mieszka; z.p += b.p; z.pracuje += obsada(b); z.pracownicy += b.pracownicy; z.zatrudnieni += b.zatrudnieni;
    if (!dziala(b) && !b.zamkniety) z.bezMediow++;
    if (b.tSklep <= Q.sklep.minuty) z.sklep++;
    for (let i = 0; i < USLUGI.length; i++) if (b.tUslug[i] <= Q.usluga.minuty) z.uslugi[i]++;
  }
}
/** Warunki poziomu `poziom` strefy `klucz`; `opisy` — tablica na powody (null — tylko odpowiedź). */
function warunki(G, klucz, poziom, opisy) {
  const z = G.strefy.get(klucz), P = C.poziomy;
  if (z && z.ogien) { if (opisy) opisy.push('odbudowa po pożarze'); return false; }
  if (!z || !z.n) { if (opisy) opisy.push('strefa jeszcze pusta'); return false; }
  let ok = true;
  const nie = (t) => { ok = false; if (opisy) opisy.push(t); };
  if (z.bezMediow > 0) nie(`bez prądu albo wody: ${z.bezMediow} z ${z.n} budynków`);
  if (poziom >= 2) {
    if (z.m > 0) {
      if (z.mieszka < z.m * P.zajete) nie(`zajęte mieszkania: ${Math.round((100 * z.mieszka) / z.m)}% z potrzebnych ${P.zajete * 100}%`);
      if (z.zatrudnieni < z.pracownicy * P.zatrudnieni) nie(`bez pracy: ${z.pracownicy - z.zatrudnieni} z ${z.pracownicy}`);
      if (z.sklep < z.n * 0.9 || G.obsluga < 0.5) nie('za mało czynnych sklepów w okolicy');
    } else if (z.pracuje < z.p * P.zajete) nie(`obsadzone etaty: ${Math.round((100 * z.pracuje) / z.p)}% z potrzebnych ${P.zajete * 100}%`);
  }
  if (poziom >= 3) for (let i = 0; i < USLUG_POZIOMU; i++) if (z.uslugi[i] < z.n * 0.9 && (z.m > 0 || USLUGI[i] !== 'szpital')) nie(`za daleko: ${NAZWY_USLUG[USLUGI[i]]}`);
  if (poziom >= 2) { const brak = odlozone(G.podatki, klucz, z); if (brak) nie(brak); }
  if (poziom >= 3 && z.m > 0) { const brak = brakWypoczynku(G.rozrywka, klucz, poziom); if (brak) nie(brak); }
  if (poziom >= 4 && G.renoma < P.renoma4) nie(`renoma ${Math.round(G.renoma)} z potrzebnych ${P.renoma4}`);
  return ok;
}
/** Czy strefa może teraz urosnąć do poziomu (pytanie wzrostu w każdym jego kroku — bez liczenia od nowa). */
export const wolnoPoziom = (G, klucz, poziom) => warunki(G, klucz, poziom, null);
/** Czego brakuje strefie do poziomu — lista zdań (pusta: niczego). */
export function brakiPoziomu(G, klucz, poziom) { const o = []; warunki(G, klucz, poziom, o); return o; }

// ------------------------------------------------------------------------------------------------ odczyt dla interfejsu

/** Moc z jednostką: 1234 kW → „1,2 MW”. */
/** Liczba z rzeczownikiem w dobrej formie: 1 budynek, 2 budynki, 5 budynków. */
const ile = (n, jeden, kilka, wiele) => { const d = n % 10, s = n % 100; return `${n} ${n === 1 ? jeden : d >= 2 && d <= 4 && (s < 12 || s > 14) ? kilka : wiele}`; };
const budynki = (n) => ile(n, 'budynek', 'budynki', 'budynków'), osoby = (n) => ile(n, 'osoba', 'osoby', 'osób');
const mw = (v) => (Math.abs(v) < 1000 ? `${Math.round(v)} kW` : `${(v / 1000).toFixed(1).replace('.', ',')} MW`);
const mwh = (v) => `${(v / 1000).toFixed(v < 9950 ? 1 : 0).replace('.', ',')} MWh`;
const zegar = (h) => { const m = Math.round(h * 60) % 1440; return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
const m3 = (v) => `${Math.round(v)} m³/dobę`;
const j01 = (v) => Math.max(0, Math.min(1, v));

/** Wolne mieszkania z prądem i wodą, do których nikt się nie wprowadza, i najczęstszy najgorszy powód. */
function niechciane(G) {
  let mieszkan = 0, powod = '', best = 0;
  const licz = new Map();
  for (const b of G.B) {
    if (!b || !(b.m > b.mieszka) || !dziala(b) || rezydencja(b) || b.zad >= C.odejscie.prog) continue;
    mieszkan += b.m - b.mieszka;
    let naj = null;
    for (const p of punktyDomu(b, G.sumy.ludnosc, G.obsluga, G.podatki)) if (p.pkt < 0 && (!naj || p.pkt < naj.pkt)) naj = p;
    if (naj) licz.set(naj.opis, (licz.get(naj.opis) || 0) + b.m - b.mieszka);
  }
  for (const [o, n] of licz) if (n > best) { best = n; powod = o; }
  return { mieszkan, powod };
}

/**
 * PROGNOZA prądu na najbliższą dobę przy dzisiejszym zużyciu: { brak [kW], godzina, od, do, opis } — `opis` np. „w nocy zabraknie 3,0 MW”;
 * null — prądu wystarczy albo zegar nie chodzi.
 */
export function prognozaEnergii(G) {
  const p = G.siec ? prognozaPradu(G.rozdzial.prad.czesci, G.godzina, G.rozdzial.prad.krawedzie) : null;
  return p && { ...p, opis: `${kiedy(p.godzina)} zabraknie ${mw(p.brak)}` };
}
/** Naładowanie magazynu energii 0…1 (pola na bateriach modelu); null — to nie magazyn. */
export function naladowanie(G, id) {
  const b = G.B[G.mapa.get(id)], m = b ? magazynEnergii(b) : null;
  return m && b.energia / m.pojemnosc;
}

/**
 * Stan miasta dla paska: ludność, praca, media, zadowolenie, renoma, następny statek, popyt 0…1 (mieszkania, handel, przemysł) i
 * `uwagi` — zdania o tym, co teraz najbardziej przeszkadza.
 */
export function podsumowanie(G) {
  const s = G.sumy, Z = zapowiedzStatku(G);
  let mieszkan = 0, miejscPracy = 0, handel = 0, wolnaPraca = 0, bezM = 0;
  for (const b of G.B) {
    if (!b || b.plac) continue;
    mieszkan += b.m; miejscPracy += b.p; wolnaPraca += Math.max(0, b.etaty - b.pracuje);
    if (b.typ === 'handlowa') handel += b.p;
    if (b.typ !== 'cytadela' && !dziala(b) && !b.zamkniety) bezM++;
  }
  const bezrobotni = s.pracownicy - s.zatrudnieni, potrzeba = klienci(G) * C.handel.naMieszkanca, wolne = wolneMieszkania(G.B);
  const uwagi = [];
  if (s.wCytadeli > wolne) uwagi.push(`W cytadeli czeka na dom: ${osoby(s.wCytadeli)}.`);
  const osobne = uwagiPolaczen(G), bezPradu = G.prad.bez - osobne.prad, bezWody = G.woda.bez - osobne.woda, wMiescie = (co) => (G.siec ? bilansMiasta(G, co) : G[co]);
  uwagi.push(...osobne.uwagi);
  if (bezPradu > 0) uwagi.push(`Za mało prądu, ${budynki(bezPradu)} bez zasilania. Moc ${mw(wMiescie('prad').moc)}, potrzeba ${mw(wMiescie('prad').zuzycie)}.`);
  const noc = prognozaEnergii(G);
  if (noc && !G.prad.bez) uwagi.push(`${noc.opis[0].toUpperCase()}${noc.opis.slice(1)} prądu (od ${zegar(noc.od)} do ${zegar(noc.do)}). Postaw magazyn energii albo elektrownię.`);
  if (bezWody > 0) uwagi.push(`Za mało wody, ${budynki(bezWody)} bez wody. Jest ${m3(wMiescie('woda').moc)}, potrzeba ${m3(wMiescie('woda').zuzycie)}.`);
  if (bezrobotni > Math.max(20, 0.1 * s.pracownicy)) uwagi.push(`Bez pracy: ${osoby(bezrobotni)}. Brakuje fabryk albo sklepów.`);
  const p = niechciane(G);
  if (p.mieszkan > 100) uwagi.push(`Nikt nie chce ${ile(p.mieszkan, 'mieszkania', 'mieszkań', 'mieszkań')}: ${p.powod}.`);
  else if (s.ludnosc > s.wCytadeli && Z.mieszkania < 1) uwagi.push('Brak wolnych mieszkań — statki przylatują puste.');
  let sklepow = 0, pustych = 0;
  for (const b of G.B) if (b && b.typ === 'handlowa' && !b.plac && dziala(b)) { sklepow++; if (G.puste.has(b.id)) pustych++; }
  if (pustych >= 3 && pustych > 0.2 * sklepow) uwagi.push(`Puste półki: ${pustych} z ${sklepow} sklepów. Brakuje fabryk albo ciężarówki stoją w korku.`);
  else if (G.obsluga < 0.8) uwagi.push('Sklepy nie nadążają za liczbą mieszkańców.');
  czasySluzb(G).forEach((m, i) => { if (m > C.zadowolenie.usluga.wolno.od) uwagi.push(`Za długo czeka się na ${WOZY[USLUGI[i]][1]}: średnio ${Math.round(m)} min. Brakuje wozów, postaw ${WOZY[USLUGI[i]][2]}.`); });
  uwagi.push(...uwagiPozarow(G), ...uwagiGrup(G), ...uwagiRozrywki(G));
  if (s.czekaja) uwagi.push(`Na statek powrotny czeka ${osoby(s.czekaja)}.`);
  return {
    ludnosc: s.ludnosc, wCytadeli: s.wCytadeli, wPrzebudowie: s.wPrzebudowie, odlatuja: s.czekaja, mieszkan, wolneMieszkania: Z.mieszkania,
    pracujacy: s.zatrudnieni, bezrobotni, miejscPracy, wolnaPraca,
    prad: { ...G.prad, prognoza: noc }, woda: { ...G.woda }, bezMediow: bezM,
    zadowolenie: G.srednie === null ? null : Math.round(G.srednie), renoma: Math.round(G.renoma),
    statek: { za: G.statek.t === null ? null : Math.max(0, Math.round(G.statek.t - G.czas)), miejsca: Z.miejsca, chetni: Z.chetni, przyleci: Z.osoby, patrycjusze: Z.patrycjusze, ostatnio: { przylecialo: G.statek.przylecialo, odlecialo: G.statek.odlecialo } },
    przylecialo: G.przylecialo, odlecialo: G.odlecialo, grupy: podsumowanieGrup(G),
    popyt: {
      mieszkania: j01((Z.chetni + s.wCytadeli - wolne) / Math.max(1, Z.miejsca)),
      handel: j01((potrzeba - C.cytadela.handel - handel) / Math.max(20, potrzeba)),
      przemysl: j01((bezrobotni + 0.6 * Z.miejsca - wolnaPraca) / Math.max(150, 0.2 * s.pracownicy))
    },
    uwagi
  };
}

/**
 * ZAPOWIEDŹ budowli `rodzaj` w miejscu (x, y), zanim gracz ją postawi: { prad [kW], woda [m³ na dobę] (dodatnie — daje, ujemne —
 * bierze), etaty, opis } — `opis` do etykiety przy kursorze, np. „daje 3,9 MW · wiatr 130%, 22 m nad okolicą”; null — nieznana.
 * Z gospodarką `G` mówi też, czy po postawieniu wystarczy prądu na całą dobę: „w nocy zabraknie 3,0 MW”.
 */
export function zapowiedzBudowli(miasto, rodzaj, x, y, G = null) {
  const d = C.budowle[rodzaj];
  if (!d) return null;
  const w = miejsceZrodla(d, miasto.teren, x, y), cz = w ? w.czynnik : 1, prad = d.daje.prad * cz - d.bierze.prad, woda = d.daje.woda * cz - d.bierze.woda, opis = [];
  if (d.slonce) opis.push(`w dzień do ${mw(prad * SZCZYT_SLONCA)}, w nocy nic`);
  else if (prad > 0) opis.push(`daje ${mw(prad)}`);
  if (d.magazyn) opis.push(`przechowa ${mwh(d.magazyn.pojemnosc)}, oddaje do ${mw(d.magazyn.moc)}`);
  if (woda > 0) opis.push(`daje ${m3(woda)} wody`);
  if (prad < 0) opis.push(`bierze ${mw(-prad)}`);
  if (d.statek) opis.push(G && portyKolonistow(G.B) >= C.statek.porty ? 'statek większy już nie będzie, dwa porty wystarczą' : `statek zabierze o ${d.statek} osadników więcej`);
  if (d.ratusz) opis.push(`+${C.zadowolenie.ratusz} zadowolenia w całym mieście`);
  if (d.loty) {
    const q = G ? zasiegStacji(G, x, y) : null;
    opis.push(`dla domów i firm do ${LOTY.pieszo} m pieszo${q ? `: mieszka ${q.mieszka}, pracuje ${q.pracuje}` : ''}`);
    if (!q?.inna) opis.push('potrzebna druga stacja, najlepiej ponad kilometr stąd');
    else if (q.inna < LOTY.razem) opis.push(`za blisko drugiej stacji (${Math.round(q.inna / 10) * 10} m), ulicą będzie szybciej`);
  }
  if (w) opis.push(w.opis);
  if (d.odzysk) opis.push(`najwyżej ${Math.round(100 * d.odzysk)}% zużycia miasta`);
  if (G?.siec && Number.isFinite(G.godzina)) {
    // jak będzie na co dzień: druga doba, nie ta, w której magazyn dopiero się ładuje
    const Q = G.rozdzial.prad.czesci.get((kotwica(G.siec, x, y, Math.min(BUDOWLE[rodzaj].dl, BUDOWLE[rodzaj].gl) / 2) || G.kot[0]).c) || nowaCzesc(), { czesci, krawedzie } = G.rozdzial.prad;
    // dzielnica z linią: liczy się cała połączona grupa
    const grupa = krawedzie.length && Q.grupa >= 0 ? [...czesci].filter(([, q]) => q.grupa === Q.grupa) : [], doba = (nowa) => (grupa.length > 1 ? prognozaGrupy(new Map(grupa.map(([c, q]) => [c, q === Q ? nowa : q])), krawedzie, G.godzina, 24) : prognozaCzesci(nowa, G.godzina, 24));
    const dzis = doba(Q), po = doba(czescZBudowla(Q, d, cz));
    if (po.brak && (prad > 0 || d.magazyn || !dzis.brak)) opis.push(`${kiedy(po.godzina)} zabraknie ${mw(po.brak)}`);
    else if (dzis.brak && !po.brak) opis.push('prądu wystarczy na całą dobę');
  }
  return { prad, woda, etaty: d.praca, opis: opis.join(' · ') };
}

/** Zdanie przy malowaniu strefy w (x, y), gdy tamta ulica nie jest połączona z cytadelą; null — wszystko w porządku. */
export const zapowiedzStrefy = (G, x, y) => (G.siec ? zapowiedzStrefyW(G, kotwica(G.siec, x, y)) : null);

/** Dane do widoku sieci prądu albo wody (`co`: 'prad' | 'woda') — opis pól w `siecMediowW` (`gospodarkaPrzeplywy.js`). */
export const siecMediow = (G, co) => siecMediowW(G, co, mocBudynku, zuzycieBudynku);

/** Budynek po id: ludzie, etaty, media i — dla domu — zadowolenie z powodami [{ klucz, pkt, opis }]; null — nieznany. */
export function szczegolyBudynku(G, id) {
  const i = id === 'cytadela' ? 0 : G.mapa.get(id), b = i === undefined ? null : G.B[i];
  if (!b) return null;
  const out = {
    id: b.id, typ: b.typ, nazwa: b.typ === 'usluga' ? BUDOWLE[b.kl].nazwa : b.typ === 'cytadela' ? 'Cytadela' : rezydencja(b) ? NAZWY_GRUP_LUDZI.rezydencja : null,
    grupa: b.grupa, roboty: b.roboty, miejsce: opisWartosci(G, b.x, b.y),
    mieszkancy: b.mieszka, mieszkan: b.m, pracuje: b.pracuje, etaty: b.p, prad: b.prad, woda: b.woda,
    zuzycie: { prad: Math.round(zuzycieBudynku(b, 'prad', G.pora)), woda: Math.round(zuzycieBudynku(b, 'woda')) }, daje: { prad: Math.round(mocBudynku(b, 'prad', G.pora)), woda: Math.round(mocBudynku(b, 'woda')) }, zadowolenie: null, punkty: [], uwagi: []
  };
  if (C.budowle[b.kl]?.slonce && G.godzina !== null) out.uwagi.push(`Prąd ze Słońca: teraz ${mw(mocBudynku(b, 'prad', G.pora))}, w południe ${mw(C.budowle[b.kl].daje.prad * SZCZYT_SLONCA)}, w nocy nic.`);
  const mag = magazynEnergii(b);
  if (mag) {
    out.magazyn = { energia: b.energia, pojemnosc: mag.pojemnosc, naladowanie: b.energia / mag.pojemnosc, przeplyw: b.przeplyw };
    out.uwagi.push(`Naładowany w ${Math.round((100 * b.energia) / mag.pojemnosc)}%: ${mwh(b.energia)} z ${mwh(mag.pojemnosc)}${Math.abs(b.przeplyw) < 1 ? '' : b.przeplyw > 0 ? `, ładuje się ${mw(b.przeplyw)}` : `, oddaje ${mw(-b.przeplyw)}`}.`);
  }
  const nrU = USLUGI.indexOf(C.budowle[b.kl]?.usluga), minut = nrU < 0 ? 0 : czasySluzb(G)[nrU];
  if (minut) out.uwagi.push(`Czas przyjazdu w mieście: średnio ${Math.max(1, Math.round(minut))} min, najdłużej ${Math.max(1, Math.round(G.sluzby[USLUGI[nrU]].najdluzej))} min.`);
  if (C.budowle[b.kl]?.ratusz) out.uwagi.push(ratuszCzynny(b) ? `Podnosi zadowolenie każdego domu o ${C.zadowolenie.ratusz}.` : `Działa od połowy załogi: pracuje ${b.pracuje} z ${b.p}.`);
  if (C.budowle[b.kl]?.loty) out.uwagi.push(b.leci ? `Lata stąd do pracy albo z pracy ${b.leci} z ${LOTY.miejsc} osób.` : G.loty.stacje.length < 2 ? 'Nikt jeszcze nie lata: potrzebna druga czynna stacja w innej części miasta.' : 'Nikt nie lata: ulicą jest tu szybciej albo nikt z okolicy nie pracuje przy drugiej stacji.');
  if (b.typ === 'handlowa' && G.dostawy?.zapas.has(b.id)) out.uwagi.push(G.puste.has(b.id) ? 'Puste półki, sklep czeka na dostawę.' : `Towaru na półkach: ${Math.round(100 * G.dostawy.zapas.get(b.id))}%.`);
  if (C.budowle[b.kl]?.wiatr) out.uwagi.push(`Wiatr w tym miejscu: ${Math.round(100 * b.czynnik)}%.`);
  if (C.budowle[b.kl]?.brzeg && b.czynnik < 0.995) out.uwagi.push(b.czynnik > 0 ? `Daleko od brzegu: wydajność ${Math.round(100 * b.czynnik)}%.` : 'Za daleko od rzeki lub jeziora, nie daje wody.');
  out.uwagi.push(...uwagiOgnia(G, b));
  if (b.spalony) return out;
  if (b.plac) { out.uwagi.push('Przebudowa: mieszkańcy i pracownicy wrócą do nowego budynku.'); return out; }
  if (!G.kot[i]) out.uwagi.push('Brak drogi w pobliżu.');
  if (!b.prad) out.uwagi.push(opisBraku(G, i, 'prad'));
  if (!b.woda) out.uwagi.push(opisBraku(G, i, 'woda'));
  out.uwagi.push(...uwagiMiejsca(G, b));
  if (b.m > 0) { out.zadowolenie = Math.round(b.zad); out.punkty = punktyDomu(b, G.sumy.ludnosc, G.obsluga, G.podatki); }
  else if (GRUPA_TYPU[b.typ] && dziala(b) && czescEtatow(G.podatki, b) < 0.95) out.uwagi.push(`Wysoki podatek: firma zatrudnia najwyżej ${Math.round(100 * czescEtatow(G.podatki, b))}% ludzi.`);
  else if (b.typ === 'handlowa' && b.etaty < b.p * 0.5 && dziala(b)) out.uwagi.push('Za mało klientów.');
  else if (b.pracuje < b.etaty * 0.5) out.uwagi.push('Brakuje pracowników.');
  return out;
}

// ------------------------------------------------------------------------------------------------ zapis

export function zapiszGospodarke(G) {
  return JSON.parse(JSON.stringify({
    wersja: G.wersja, czas: G.czas, reszta: G.reszta, faza: G.faza, wskaznik: G.wskaznik, renoma: G.renoma, srednie: G.srednie, obsluga: G.obsluga, statek: G.statek, przylecialo: G.przylecialo, odlecialo: G.odlecialo,
    historia: G.historia, podatki: zapiszPodatki(G.podatki), rozrywka: zapiszRozrywke(G.rozrywka), grupy: zapiszGrupy(G.grupy), pozary: zapiszPozary(G.pozary), loty: zapiszLoty(G.loty), ludzie: zapiszLudzi(G.L),
    B: G.B.map((b) => (b ? { id: b.id, kl: b.kl, typ: b.typ, klucz: b.klucz, x: b.x, y: b.y, r: b.r, m: b.m, p: b.p, etaty: b.etaty, zad: b.zad, cel: b.cel, zle: b.zle, bezM: b.bezM, poziom: b.poziom, czynnik: b.czynnik, dodPrad: b.dodPrad, energia: b.energia, rez: b.rez, grupa: b.grupa, m0: b.m0, roboty: b.roboty, ciezkich: b.ciezkich, wymiana: b.wymiana, tanio: b.tanio, pusta: b.pusta, wartosc: b.wartosc, od: b.od, prad: b.prad, woda: b.woda, plac: b.plac, nowe: b.nowe } : null))
  }));
}
/** Wczytanie zapisu; brak albo zły zapis — nowa kolonia. */
export function wczytajGospodarke(dane) {
  if (!dane || dane.wersja !== C.wersja || !Array.isArray(dane.B) || !dane.ludzie) return utworzGospodarke();
  const d = JSON.parse(JSON.stringify(dane)), G = utworzGospodarke();
  for (const k of ['czas', 'reszta', 'faza', 'wskaznik', 'renoma', 'srednie', 'obsluga', 'statek', 'przylecialo', 'odlecialo', 'historia']) G[k] = d[k];
  G.B = d.B.map((b) => (b ? Object.assign(rekord(b.id, b.kl, b.typ, b.klucz, b.x, b.y, b.r, b.m, b.p), b) : null));
  G.L = wczytajLudzi(d.ludzie);
  G.podatki = wczytajPodatki(d.podatki, G.przylecialo);
  G.rozrywka = wczytajRozrywke(d.rozrywka, G.statek.nr);
  G.grupy = wczytajGrupy(d.grupy);
  G.loty = utworzLoty(d.loty);
  G.pozary = wczytajPozary(d.pozary);
  G.B.forEach((b, i) => { if (b && i) G.mapa.set(b.id, i); });
  policzLudzi(G.B, G.L, G.sumy);
  return G;
}
