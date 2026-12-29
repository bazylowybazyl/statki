// City builder — PODATKI W BUDŻECIE: rozliczenie miesiąca, bilans na dziś, prognoza zmiany stawek PRZED zatwierdzeniem, historia,
// ostrzeżenia z powodem i komplet danych panelu. Czysty JS, bez three, DOM i Math.random. Stawki i ulgi — `podatkiMiasta.js`.
//
// WPIĘCIE (strona `dema/budowa-miasta.js`; `gosp` — stan gospodarki, `gosp.podatki` — stan podatków):
//  - pętla zamiast `krokCzasu`: `krokBudzetu(budzet, dt × prędkość, gosp, miasto.stan, zdarzenia)` PO `krokGospodarki`;
//  - pasek (`hak.budzet`): `{ konto, ...bilansMiasta(gosp, miasto.stan), … }`;
//  - panel: `danePodatkow(gosp, budzet, miasto.stan)`, `prognozaPodatkow(gosp, miasto.stan, projekt)`,
//    `zatwierdzPodatki(gosp, projekt)`, `sciagnijDanine(gosp, budzet)`.
import { BUDZET, krokCzasu, bazaBilansu, bilansMiesieczny } from './budzetBudowy.js';
import { GOSPODARKA, miejscaStatku } from './gospodarkaLiczby.js';
import { chetni, miejscaTeraz } from './gospodarkaZadowolenie.js';
import { progDomu } from './gospodarkaLudzie.js';
import { kosztNapraw, GRUPY as GRUPY_LUDZI } from './gospodarkaGrupy.js';
import { mnoznikRozrywki } from './rozrywkaMiasta.js';
import { odbierzKasePozarow } from './pozaryMiasta.js';
import { wplywyRozrywki, wplywyMiesiaca, imprezyMiesiaca, nowyMiesiacRozrywki, odbierzKase } from './rozrywkaPanel.js';
import { kosztDworu, odbierzKaseGrup, mnoznikCzynszu } from './gospodarkaPrzywileje.js';
import { ratyMiesieczne, pobierzRaty, ocenMiesiac, rozlozPozyczki } from './bankMiasta.js';
import { PODATKI, GRUPY, GRUPA_TYPU, NAZWY_GRUP, Z_POZIOMAMI, DECYZJE, OPISY_DECYZJI } from './podatkiLiczby.js';
import {
  podstawaPodatkow, przychodPodatkow, sredniaMiesiaca, nowyMiesiac, liczbaDecyzji, projektPodatkow, ustawPodatki, stanDaniny, pobierzDanine,
  MIESIAC, punktyStawki, czescStawki, stawkaFirm, chetniStawki, stawkaPatrycjuszy, czescRobota, zakresStawki
} from './podatkiMiasta.js';

const C = PODATKI, NP = C.poziomy, WIERSZE = { mieszkancy: 'Podatek od mieszkańców', patrycjusze: 'Podatek od patrycjuszy', roboty: 'Podatek od robotów', handel: 'Podatek od handlu i biur', przemysl: 'Podatek od przemysłu' };
/** Które grupy są już w mieście; śpiącej panel nie pokazuje. */
export const obudzone = (G) => ({ patrycjusze: (G.sumy.patrycjusze || 0) > 0, roboty: !!G.grupy && (G.grupy.miejsc > 0 || G.grupy.roboty > 0) });
const czynne = (G) => { const o = obudzone(G); return GRUPY.filter((g) => o[g] !== false); };
const naprawy = (G) => (G.grupy ? kosztNapraw(G) : 0), KOSZT_ROBOTOW = 'Roboty: bazy i naprawy';
/** Utrzymanie dworu patrycjuszy [kr na miesiąc]. */
const dwor = (G) => (G.sumy.patrycjusze > 0 ? kosztDworu(G) : 0), KOSZT_DWORU = 'Utrzymanie dworu';
/** Podstawa bilansu miasta: przychody, drogi, budowle, roboty, dwór i raty (domyślnie — przy dzisiejszych pożyczkach). */
const baza = (G, stan, przychody, raty = ratyMiesieczne(G.podatki.bank)) => ({ ...bazaBilansu(stan, przychody, naprawy(G), dwor(G)), raty });
const koszt = (bil, nazwa) => bil.koszty.find((w) => w[0] === nazwa)?.[1] || 0;
/** Wiersze przychodu do bilansu (patrycjusze, roboty i przelot tylko, gdy coś dają). */
function wiersze(R) {
  const w = GRUPY.filter((g) => (g !== 'patrycjusze' && g !== 'roboty') || R[g] > 0).map((g) => [WIERSZE[g], R[g]]);
  if (R.przelot > 0) w.push(['Opłata za przelot', R.przelot]);
  return w;
}
// ROZRYWKA (kasyna, hotele, bilety — `rozrywka*.js`): wpływy to osobne wiersze przychodu, imprezy idą prosto na konto. Miasto bez
// `G.rozrywka` (gospodarka bez rozrywki) — same zera.
const rozrywkaTeraz = (G) => (G.rozrywka ? wplywyRozrywki(G) : []), rozrywkaMiesiaca = (G) => (G.rozrywka ? wplywyMiesiaca(G) : []), imprezy = (G) => (G.rozrywka ? imprezyMiesiaca(G) : 0);
const razem = (l) => l.reduce((a, w) => a + w[1], 0);
const kr = (n) => String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+$)/g, '\u00a0');
const odmiana = (n, a, b, c) => { const d = n % 10, s = n % 100; return `${kr(n)} ${n === 1 ? a : d >= 2 && d <= 4 && (s < 12 || s > 14) ? b : c}`; };
const miesiecy = (n) => odmiana(n, 'miesiąc', 'miesiące', 'miesięcy');

// ------------------------------------------------------------------------------------------------ miesiąc

/** Przybysze na miesiąc: tylu, ilu było w ostatnim pełnym miesiącu, a na początku — ilu do tej pory. */
function przybysze(P, G) {
  const teraz = G.przylecialo - P.miesiac.przylecialo, h = P.historia.at(-1);
  return h ? Math.max(teraz, h.przybylo || 0) : teraz;
}
/** Bilans, gdyby miesiąc trwał przy dzisiejszym mieście i ustawieniach: { przychod, koszty, roznica, podatki, rozrywka }. */
export function bilansMiasta(G, stan) {
  const P = G.podatki, R = przychodPodatkow(podstawaPodatkow(P, G), P.stawki, liczbaDecyzji(P.ulgi), przybysze(P, G));
  const Z = rozrywkaTeraz(G);
  return { ...bilansMiesieczny(baza(G, stan, [...wiersze(R), ...Z])), podatki: R, rozrywka: razem(Z) };
}

/**
 * Krok budżetu o `dt` s: konto, historia, dług. Zdarzenia do `zd` — jak w `krokCzasu` i { typ: 'miesiac', roznica }.
 * Pomoc Terra Novy obniża renomę kolonii.
 */
export function krokBudzetu(b, dt, G, stan, zd = []) {
  const P = G.podatki;
  let R = null;
  if (P.kontoPo === null) P.kontoPo = b.konto;
  if (G.rozrywka) b.konto += odbierzKase(G);                                   // bilety po imprezie
  if (G.grupy?.przywileje) { const v = odbierzKaseGrup(G); b.konto += v; P.miesiac.bale += v; }        // bal dla patrycjuszy
  if (G.pozary) { const v = odbierzKasePozarow(G, b.konto); b.konto += v; P.miesiac.pozary += v; }    // naprawy po pożarach; odbudowa czeka, aż miasto na nią stać
  const n0 = zd.length;
  const n = krokCzasu(b, dt, () => {
    const S = sredniaMiesiaca(P);
    R = przychodPodatkow({ ...podstawaPodatkow(P, G), czescPatrycjuszy: S.patrycjusze }, S.stawki, S.ulgi, G.przylecialo - P.miesiac.przylecialo);
    return baza(G, stan, [...wiersze(R), ...rozrywkaMiesiaca(G)], pobierzRaty(P.bank));
  }, (bil) => {
    P.historia.push({
      nr: b.miesiace, mieszkancy: R.mieszkancy, patrycjusze: R.patrycjusze, handel: R.handel, przemysl: R.przemysl, roboty: R.roboty, przelot: R.przelot, ulgi: R.ulgi.osadnicy + R.ulgi.bezrobotni + R.ulgi.zaklady,
      koszty: razem(bil.koszty), drogi: koszt(bil, 'Utrzymanie dróg'), budowle: koszt(bil, 'Utrzymanie budowli'), kosztRobotow: koszt(bil, KOSZT_ROBOTOW), dwor: koszt(bil, KOSZT_DWORU), raty: koszt(bil, 'Raty pożyczek'), roznica: bil.roznica, danina: P.miesiac.jednorazowe,
      rozrywka: razem(rozrywkaMiesiaca(G)), imprezy: imprezy(G), bale: P.miesiac.bale, pozyczki: P.miesiac.pozyczki, pozary: P.miesiac.pozary, budowa: P.kontoPo + P.miesiac.jednorazowe + P.miesiac.bale + P.miesiac.pozyczki + P.miesiac.pozary + imprezy(G) - (b.konto - bil.roznica), konto: b.konto,
      ludnosc: G.sumy.ludnosc, zatrudnieni: G.sumy.zatrudnieni, przybylo: G.przylecialo - P.miesiac.przylecialo
    });
    if (P.historia.length > C.historia) P.historia.shift();
    ocenMiesiac(P.bank, koszt(bil, 'Raty pożyczek'), b.konto);
    nowyMiesiac(P, G);
    if (G.rozrywka) nowyMiesiacRozrywki(G);
    zd.push({ typ: 'miesiac', roznica: bil.roznica });
  }, zd);
  if (n > 0) P.kontoPo = b.konto;
  for (let i = n0; i < zd.length; i++) if (zd[i].typ === 'pomoc') { G.renoma = Math.max(0, G.renoma - C.pomocRenoma); rozlozPozyczki(P.bank); }
  return n;
}

// ------------------------------------------------------------------------------------------------ prognoza

const ip = (p) => Math.max(0, Math.min(NP - 1, (p || 1) - 1));
/**
 * Ile robotów będzie pracować zamiast `teraz`, gdy część, której chcą firmy, zmieni się z `c0` na `c1` (wzór przydziału z `krokRobotow`).
 * Droższy robot nigdy nie zwiększa ich liczby, a tańszy nie zmniejsza — przydział z małej bazy zaokrągla się w dół.
 */
function robotowPrzy(G, teraz, c0, c1) {
  if (c0 === c1) return teraz;
  const R = GRUPY_LUDZI.roboty;
  let chca = 0;
  for (const b of G.B) if (b && b.typ === 'przemyslowa' && !b.plac && b.prad && b.woda) chca += Math.floor((b.p * R.maks * c1) / R.naEtaty);
  const n = Math.min(chca, G.grupy.sprawne);
  return c1 < c0 ? Math.min(teraz, n) : Math.max(teraz, n);
}
/** Etaty zajęte przez roboty w czynnych fabrykach poziomu `i` (indeks). */
function etatyRobotow(G, i) {
  let n = 0;
  for (const b of G.B) if (b && b.typ === 'przemyslowa' && !b.plac && b.prad && b.woda && b.roboty && ip(b.poziom) === i) n += Math.min(b.p - b.pracuje, b.roboty * C.etatyRobota);
  return n;
}
/**
 * PROGNOZA projektu { stawki, ulgi } przed zatwierdzeniem. `teraz` i `odRazu` — różnica miesięczna dziś i zaraz po zmianie;
 * `potem` — gdy ludzie i firmy się przyzwyczają, a miasto stoi w miejscu: mniej obsadzonych etatów, odejścia z domów, które
 * spadną poniżej progu. `zadowolenie` { teraz, potem }, `odejda` osób, `etaty` (zmiana liczby obsadzonych), `chetni` { teraz, potem }
 * na jeden statek.
 */
export function prognozaPodatkow(G, stan, projektGracza) {
  const P = G.podatki, projekt = { ulgi: projektGracza.ulgi, stawki: { ...P.stawki, ...projektGracza.stawki } }, V = podstawaPodatkow(P, G), n = przybysze(P, G), nowe = liczbaDecyzji(projekt.ulgi), stare = P.odczuteUlgi;
  // wpływy z rozrywki liczą się po obu stronach tak samo: stawka ich nie zmienia (odejścia ludzi — pominięte)
  const koszty = -bilansMiesieczny(baza(G, stan, null)).roznica, rozrywka = razem(rozrywkaTeraz(G)), roznica = (R) => R.razem + rozrywka - koszty;
  const R0 = przychodPodatkow(V, P.stawki, liczbaDecyzji(P.ulgi), n), R1 = przychodPodatkow(V, projekt.stawki, nowe, n);

  // firmy: przy nowej stawce każda trzyma najwyżej swoją część etatów; zwolnieni szukają wolnych miejsc w innych, bezrobotni — tych,
  // które dopiero się otworzą
  const V2 = { ...V }, f0 = {}, f1 = {}, zost = {}, luka = {};
  for (const g of ['handel', 'przemysl']) {
    f0[g] = P.odczute[g].map((s) => czescStawki(stawkaFirm(s, stare))); f1[g] = projekt.stawki[g].map((s) => czescStawki(stawkaFirm(s, nowe)));
    zost[g] = Array(NP).fill(0); luka[g] = Array(NP).fill(0);
  }
  let zwolnieni = 0, wolneMiejsca = 0, otwarte = 0;
  for (const b of G.B) {
    const g = b && GRUPA_TYPU[b.typ];
    if (!g || b.plac || !(b.prad && b.woda)) continue;
    const i = ip(b.poziom), limit = Math.ceil((b.etaty * f1[g][i]) / f0[g][i]), rob = g === 'przemysl' ? (b.roboty || 0) * C.etatyRobota : 0;
    const k = Math.min(b.pracuje, Math.max(0, Math.ceil(b.p * f1[g][i]) - rob)), w = Math.max(0, limit - k);
    zost[g][i] += k; luka[g][i] += w; zwolnieni += b.pracuje - k; wolneMiejsca += w; otwarte += Math.max(0, limit - Math.max(b.etaty, b.pracuje));
  }
  const bezrobotni = G.sumy.pracownicy - G.sumy.zatrudnieni, przyjeci = Math.min(wolneMiejsca, zwolnieni + Math.min(bezrobotni, otwarte));
  let etaty = przyjeci - zwolnieni;
  // roboty: tańsze zajmują etaty ludzi, droższe je oddają (najwyżej tylu ludziom, ilu szuka pracy)
  const roboty = G.grupy ? robotowPrzy(G, V.roboty, czescRobota(P.odczute.roboty[0]), czescRobota(projekt.stawki.roboty[0])) : 0;
  const zmianaRobotow = roboty - V.roboty, zajete = zmianaRobotow * C.etatyRobota;
  for (const [g, u] of [['handel', 'noweHandel'], ['przemysl', 'nowePrzemysl']]) {
    V2[g] = zost[g].map((v, i) => v + (g === 'przemysl' ? etatyRobotow(G, i) : 0) + (wolneMiejsca > 0 ? (luka[g][i] * przyjeci) / wolneMiejsca : 0));
    V2[u] = V[u].map((v, i) => (V[g][i] > 0 ? (v * V2[g][i]) / V[g][i] : 0));
  }

  if (zajete) {
    const fabryki = V2.przemysl.reduce((a, v) => a + v, 0), oddane = zajete < 0 ? Math.min(-zajete, Math.max(0, bezrobotni - Math.max(0, etaty))) : -Math.min(Math.max(0, zajete - luka.przemysl.reduce((a, v) => a + v, 0)), Math.max(0, fabryki));      // najpierw wolne etaty
    if (fabryki > 0) V2.przemysl = V2.przemysl.map((v) => (v * Math.max(0, fabryki + zajete + oddane)) / fabryki);
    V2.roboty = V.roboty + zmianaRobotow; etaty += oddane;
  }

  // domy: punkty za stawkę i ulgi, zmiana pracy rozłożona równo po mieście; połowa zwolnionych z czasem wyjeżdża albo znajduje
  // zajęcie, więc reszta miasta odczuwa tylko połowę (sprawdzone z rozgrywką przy 20%)
  const Q = GOSPODARKA.zadowolenie, prac = Math.max(1, G.sumy.pracownicy), zostalo = etaty < 0 ? 0.5 * etaty : etaty, dPraca = ((Q.praca.plus - Q.praca.minus) * zostalo) / prac;
  const T = C.ulgi.bezrobotni, zlaStawka = Array(NP).fill(0), brakPracy = Array(NP).fill(0), bylo = Array(NP).fill(0), dBez = -zostalo / prac;
  let s0 = 0, s1 = 0, ludzi = 0, zwykli = 0, w0 = 0, w1 = 0, wolne = 0, zostajeMajatkow = 0, odchodziPatr = 0;
  for (const b of G.B) {
    if (b && b.etaty > b.pracuje) wolne += b.etaty - b.pracuje;
    if (!b || !(b.m > 0) || !b.mieszka) continue;
    if (b.grupa === 'patrycjusze') {
      const cel = Math.max(0, Math.min(100, b.cel + punktyStawki(stawkaPatrycjuszy(projekt.stawki.patrycjusze[0])) - punktyStawki(stawkaPatrycjuszy(P.odczute.patrycjusze[0]))));
      s0 += b.zad * b.mieszka; s1 += cel * b.mieszka; ludzi += b.mieszka;
      const idzie = Math.max(0, Math.min(1, (progDomu(b) - cel) / 8));
      odchodziPatr += b.mieszka * idzie; zostajeMajatkow += (1 - idzie) * b.mieszka;
      continue;
    }
    const i = ip(b.poziom), bez = b.pracownicy > 0 ? 1 - b.zatrudnieni / b.pracownicy : 0;
    zwykli += b.mieszka;
    const d = punktyStawki(projekt.stawki.mieszkancy[i]) - punktyStawki(P.odczute.mieszkancy[i]) + dPraca
      + T.pkt * (nowe.bezrobotni - stare.bezrobotni) + T.pktBezPracy * (nowe.bezrobotni * Math.max(0, Math.min(1, bez + dBez)) - stare.bezrobotni * bez) - C.danina.pkt * P.zlosc;
    const cel = Math.max(0, Math.min(100, b.cel + d));
    s0 += b.zad * b.mieszka; s1 += cel * b.mieszka; ludzi += b.mieszka;
    w0 += P.odczute.mieszkancy[i] * b.mieszka; w1 += projekt.stawki.mieszkancy[i] * b.mieszka;
    bylo[i] += b.mieszka;
    // dom tuż pod progiem traci tylko część ludzi (reszta wraca nad próg); osobno za stawkę, osobno za brak pracy
    const czesc = (c) => Math.max(0, Math.min(1, (GOSPODARKA.odejscie.prog - c) / 8)), za = czesc(cel - dPraca);
    zlaStawka[i] += b.mieszka * za; brakPracy[i] += b.mieszka * Math.max(0, czesc(cel) - za);
  }
  // z powodu braku pracy wyjedzie najwyżej połowa zwolnionych
  const suma = (t) => t.reduce((a, v) => a + v, 0), kB = Math.min(1, Math.max(0, -zostalo) / Math.max(1, suma(brakPracy)));
  const odchodzi = zlaStawka.map((v, i) => v + brakPracy[i] * kB), odejda = Math.round(suma(odchodzi));
  V2.majatki = V.patrycjusze > 0 ? (V.majatki * zostajeMajatkow) / V.patrycjusze : 0;
  const maPrace = suma(V.pracuja), czescP = maPrace > 0 ? Math.max(0, 1 + etaty / maPrace) : 1;
  for (let i = 0; i < NP; i++) {
    const z = bylo[i] > 0 ? 1 - odchodzi[i] / bylo[i] : 1, p = V.pracuja[i] * czescP;
    V2.bezrob = i ? V2.bezrob : [...V.bezrob]; V2.pracuja = i ? V2.pracuja : [...V.pracuja];
    V2.bezrob[i] = (V.bezrob[i] + V.pracuja[i] - p) * z; V2.pracuja[i] = p * z;
    if (!i) { V2.nowiPracuja = [...V.nowiPracuja]; V2.nowiBezrob = [...V.nowiBezrob]; }
    V2.nowiPracuja[i] *= z; V2.nowiBezrob[i] *= z;
  }
  const m0 = chetniStawki(zwykli ? w0 / zwykli : P.odczute.mieszkancy[0], stare), m1 = chetniStawki(zwykli ? w1 / zwykli : projekt.stawki.mieszkancy[0], nowe);
  // ten sam wzór co w `zapowiedzStatku` gospodarki (pilnuje test)
  const inne = (G.rozrywka ? mnoznikRozrywki(G.rozrywka) : 1) * mnoznikCzynszu(G);
  const miejsca = miejscaTeraz(G), naStatek = (m) => Math.min(miejsca, Math.round(chetni(G.renoma, miejsca, wolne - bezrobotni, miejscaStatku(G.sumy.ludnosc)) * m * inne));
  const R2 = przychodPodatkow(V2, projekt.stawki, nowe, n * Math.min(1, m1 / m0));
  // kto wyjedzie, temu miasto nie utrzymuje dworu; naprawy płaci się tylko za pracujące roboty
  const naprawyPotem = Math.round(zmianaRobotow * GRUPY_LUDZI.roboty.naprawa);
  const potem = roznica(R2) - naprawyPotem + (V.patrycjusze > 0 ? Math.round((dwor(G) * odchodziPatr) / V.patrycjusze) : 0);
  const uwagi = [], mPatr = chetniStawki(stawkaPatrycjuszy(projekt.stawki.patrycjusze[0]), liczbaDecyzji({ osadnicy: 0, bezrobotni: 0, zaklady: 0, przelot: 0 }));
  if (odejda >= 10) uwagi.push(`Odejść może ${odmiana(odejda, 'osoba', 'osoby', 'osób')}, bo zadowolenie ich domów spadnie poniżej ${GOSPODARKA.odejscie.prog}.`);
  if (V.patrycjusze && mPatr < 0.6) uwagi.push('Nowi patrycjusze prawie przestaną przylatywać.');
  if (odchodziPatr >= 1) uwagi.push(`Wyjechać może ${odmiana(Math.round(odchodziPatr), 'patrycjusz', 'patrycjuszy', 'patrycjuszy')}.`);
  if (zmianaRobotow) uwagi.push(`Firmy użyją ${zmianaRobotow > 0 ? 'więcej' : 'mniej'} robotów (${zmianaRobotow > 0 ? '+' : '−'}${kr(zmianaRobotow)}).${zmianaRobotow > 0 ? ` Ludzi zastąpią powoli, przez około ${miesiecy(Math.round(GRUPY_LUDZI.roboty.wymiana / MIESIAC))}.` : ''}`);
  if (etaty < -0.5) uwagi.push(`Firmy zwolnią około ${odmiana(Math.round(-etaty), 'osobę', 'osoby', 'osób')}.`);
  if (potem < 0 && roznica(R0) >= 0) uwagi.push('Po tej zmianie miasto będzie tracić pieniądze.');
  return {
    koszty, rozrywka, teraz: { przychod: R0, roznica: roznica(R0) }, odRazu: { przychod: R1, roznica: roznica(R1) }, potem: { przychod: R2, roznica: potem },
    zadowolenie: { teraz: ludzi ? Math.round(s0 / ludzi) : null, potem: ludzi ? Math.round(s1 / ludzi) : null },
    odejda, etaty: Math.round(etaty), roboty: { teraz: V.roboty, potem: V.roboty + zmianaRobotow }, patrycjuszeOdejda: Math.round(odchodziPatr), naprawyPotem, dworPotem: V.patrycjusze > 0 ? Math.round(dwor(G) * (1 - odchodziPatr / V.patrycjusze)) : 0, chetni: { teraz: naStatek(m0), potem: naStatek(m1) }, uwagi
  };
}

// ------------------------------------------------------------------------------------------------ ostrzeżenia

/**
 * Powód deficytu jednym zdaniem, z tego, co panel pokazuje TERAZ (stawki, ulgi, tabela bilansu), nie z porównania z dawnym miesiącem —
 * gracz ma go znaleźć obok. Kolejno: nikt nie płaci, stawki, ulgi, zakłady bez prądu, za drogie miasto.
 */
function powodDeficytu(G, bil) {
  const P = G.podatki, V = podstawaPodatkow(P, G), R = bil.podatki, u = liczbaDecyzji(P.ulgi), suma = (t) => t.reduce((a, v) => a + v, 0);
  // tyle muszą przynieść podatki po odjęciu wpływów z rozrywki
  const koszty = razem(bil.koszty) - bil.rozrywka, placa = { mieszkancy: suma(V.pracuja) + suma(V.bezrob), patrycjusze: V.patrycjusze, roboty: V.roboty, handel: suma(V.handel), przemysl: suma(V.przemysl) };
  const grupy = GRUPY.filter((g) => placa[g] > 0);
  if (!grupy.length) return G.sumy.wCytadeli > 0 ? 'Główny powód: ludzie czekają w cytadeli na domy, a podatek płacą dopiero mieszkańcy domów.' : 'Główny powód: nikt jeszcze nie płaci podatków.';
  // stawki: tylko poziomy, na których ktoś płaci
  const ile = { mieszkancy: (i) => V.pracuja[i] + V.bezrob[i], patrycjusze: (i) => !i && V.patrycjusze, roboty: (i) => !i && V.roboty, handel: (i) => V.handel[i], przemysl: (i) => V.przemysl[i] };
  const kazda = (g, f) => P.stawki[g].every((s, i) => !ile[g](i) || f(s));
  const zero = grupy.filter((g) => kazda(g, (s) => s === 0)), nazwy = (l) => l.map((g) => NAZWY_GRUP[g].toLowerCase()).join(', ');
  if (zero.length === grupy.length) return czynne(G).every((g) => P.stawki[g].every((v) => v === 0)) ? 'Główny powód: wszystkie stawki są na 0%.' : `Główny powód: stawka 0% (${nazwy(zero)}).`;
  const zwykle = Object.fromEntries(GRUPY.map((g) => [g, P.stawki[g].map((s) => Math.max(s, zakresStawki(g).zwykla))])), n = przybysze(P, G);
  if (przychodPodatkow(V, zwykle, u, n).razem >= koszty) {
    if (zero.length) return `Główny powód: stawka 0% (${nazwy(zero)}).`;
    const niskie = grupy.filter((g) => !kazda(g, (s) => s >= zakresStawki(g).zwykla));
    return `Główny powód: stawki niższe niż zwykłe${niskie.includes('roboty') ? '' : ` ${C.stawka.zwykla}%`} (${nazwy(niskie)}).`;
  }
  const raty = koszt(bil, 'Raty pożyczek');
  if (raty > 0 && R.razem + raty >= koszty) return `Główny powód: raty pożyczek (${kr(raty)} kr). Bez nich miasto byłoby na plusie.`;
  const kosztRobotow = koszt(bil, KOSZT_ROBOTOW), kD = koszt(bil, KOSZT_DWORU);
  if (kosztRobotow > R.roboty && R.razem + kosztRobotow - R.roboty >= koszty) return `Główny powód: roboty kosztują ${kr(kosztRobotow)} kr, a firmy oddają za nie ${kr(R.roboty)} kr.`;
  if (kD > R.patrycjusze && R.razem + kD - R.patrycjusze >= koszty) return `Główny powód: dwór patrycjuszy kosztuje ${kr(kD)} kr, a oni płacą ${kr(R.patrycjusze)} kr.`;
  const ulgi = R.ulgi.osadnicy + R.ulgi.bezrobotni + R.ulgi.zaklady;
  if (ulgi > 0 && R.razem + ulgi >= koszty) return `Główny powód: ulgi, które kosztują ${kr(ulgi)} kr.`;
  if (V.bezMediow > (placa.handel + placa.przemysl) / 4) return `Główny powód: zakłady stoją bez prądu albo wody i nie płacą (pracowników: ${kr(V.bezMediow)}).`;
  const [nazwa, v] = [...bil.koszty].sort((a, b) => b[1] - a[1])[0];
  return `Główny powód: za mało podatników na taki koszt. Najdroższe jest ${nazwa.toLowerCase()} (${kr(v)} kr), a wszystkie wpływy to ${kr(razem(bil.przychod))} kr.`;
}
/** Ostrzeżenia o pieniądzach: [{ waga: 'uwaga' | 'zle', tekst }]. */
export function ostrzezeniaBudzetu(G, b, bil) {
  const out = [], D = BUDZET.dlug;
  if (b.przegrana) return [{ waga: 'zle', tekst: 'Kolonia zbankrutowała.' }];
  if (b.konto < 0) {
    const zost = D.miesiecy - b.podKreska;
    out.push({ waga: 'zle', tekst: `Konto poniżej zera. Jeszcze ${miesiecy(zost)} i ${b.pomoce < D.razy ? 'Terra Nova spłaci dług, ale kolonia straci dobrą opinię' : 'kolonia zbankrutuje'}.` });
  }
  if (bil.roznica < 0) {
    const na = b.konto > 0 ? Math.floor(b.konto / -bil.roznica) : 0;
    out.push({ waga: na < 6 ? 'zle' : 'uwaga', tekst: `Miasto traci ${kr(bil.roznica)} kr miesięcznie.${b.konto > 0 ? ` Pieniędzy starczy na ${na >= 1 ? miesiecy(na) : 'mniej niż miesiąc'}.` : ''} ${powodDeficytu(G, bil)}` });
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ panel

/** Średni zarobek w mieście [kr na miesiąc]. */
function sredniZarobek(V) { let s = 0, n = 0; for (let i = 0; i < NP; i++) { const d = V.pracuja[i] + V.bezrob[i]; s += V.zarobek[i] * d; n += d; } return n ? s / n : C.zarobek.zwykly; }
/** Komplet danych panelu podatków. */
export function danePodatkow(G, b, stan) {
  const P = G.podatki, V = podstawaPodatkow(P, G), bil = bilansMiasta(G, stan);
  const suma = (t) => t.reduce((a, v) => a + v, 0);
  return {
    konto: b.konto, bilans: { przychod: bil.przychod, koszty: bil.koszty, roznica: bil.roznica }, przychod: bil.podatki, rozrywka: bil.rozrywka,
    projekt: projektPodatkow(P), odczute: P.odczute, zakres: C.stawka,
    // razem z robotami: ile dają podatku, ile kosztują bazy i naprawy
    roboty: { wplyw: bil.podatki.roboty, koszt: koszt(bil, KOSZT_ROBOTOW) }, patrycjusze: { wplyw: bil.podatki.patrycjusze, koszt: koszt(bil, KOSZT_DWORU) },
    grupy: czynne(G).map((g) => ({
      klucz: g, nazwa: NAZWY_GRUP[g], przychod: bil.podatki[g], poziomy: bil.podatki.poziomy[g], zakres: zakresStawki(g), kredyty: g === 'roboty', rozbicie: Z_POZIOMAMI.includes(g),
      podatnicy: g === 'mieszkancy' ? V.pracuja.map((v, i) => v + V.bezrob[i]) : Array.isArray(V[g]) ? V[g] : [V[g], 0, 0, 0],
      opis: g === 'patrycjusze' ? `${odmiana(V.patrycjusze, 'osoba', 'osoby', 'osób')}${V.czescPatrycjuszy < 1 ? `, płacą ${Math.round(100 * V.czescPatrycjuszy)}% (przywilej)` : ''}` : g === 'roboty' ? `${odmiana(V.roboty, 'pracujący', 'pracujące', 'pracujących')} z ${kr(G.grupy.roboty)}` : g === 'mieszkancy' ? `${odmiana(suma(V.pracuja), 'pracujący', 'pracujących', 'pracujących')} (zarobek ok. ${kr(sredniZarobek(V))} kr), ${odmiana(suma(V.bezrob), 'bezrobotny', 'bezrobotnych', 'bezrobotnych')}` : odmiana(suma(V[g]), 'obsadzony etat', 'obsadzone etaty', 'obsadzonych etatów')
    })),
    bezMediow: V.bezMediow, wCytadeli: V.wCytadeli,
    decyzje: DECYZJE.map((d) => ({ klucz: d, ...OPISY_DECYZJI[d], wlaczona: P.ulgi[d], kr: d === 'przelot' ? bil.podatki.przelot : -bil.podatki.ulgi[d] })),
    danina: stanDaniny(P, G), historia: P.historia, ostrzezenia: ostrzezeniaBudzetu(G, b, bil),
    miesiac: { nr: b.miesiace + 1, s: b.czasMiesiaca, zS: BUDZET.miesiacS }
  };
}
export const zatwierdzPodatki = (G, projekt) => { ustawPodatki(G.podatki, projekt); };
/** Danina kryzysowa prosto na konto; zwraca kwotę. */
export function sciagnijDanine(G, b) { const v = pobierzDanine(G.podatki, G); b.konto += v; return v; }
