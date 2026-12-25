// STATKI, KTÓRE GRACZ MIJA W RINGU TERRA NOVY (czyste: bez three, DOM i okna): jedno miejsce, z którego obraz (`tabor21.js`) i rdzeń
// (`src/okrety-szkielet/ruchRingu/`) biorą położenie, kurs, prędkość i wymiary każdego statku w kanale, przy bramach G, w dokach
// i przy molu dworców. Umowa: docs/nowa-gra/KONTRAKT-kolizje-ringu.md, część „Ruch”.
//
// WZÓR Z CZASU. Statek nie ma stanu: jego miejsce wynika z numeru i czasu gry, więc rdzeń i obraz liczą to samo bez przesyłania setek póz.
// POPRAWKI. Gdy statek ustępuje graczowi (`ustepowanie21.js`), dostaje zapis: o ile się spóźnia i o ile zszedł ze szlaku. Statek uderzony
// dostaje zapis „nie ma go”. Zapisów jest kilka, trzyma je rdzeń, a obraz dostaje je migawką (`zapisz` / `wczytaj`).
//
// MIEJSCE: `s` [m] po łuku od R01 w kierunku lotu, `bok` [m] od osi kanału (+ kosmos, − miasto), `z` [m] w górę — jak w całym ringu.
// `kurs` — kąt dziobu od kierunku lotu [rad, + ku kosmosowi]; w scenie dziób patrzy w `a − π/2 + kurs`, gdzie a = kat − s / r.
//
//   const R = utworzRuchRingu21({ orbita, montaz, dworce });
//   R.WE[0..5] = czas, s, bok, z oka albo okrętu, najdalszy zasięg, cofnięcie obrazu za migawką;
//   n = R.zbierz();   // statki 0 … n − 1 w tablicach R.S, R.BOK, R.Z, R.KURS (dziób), R.KAT (szlak), R.V, R.VB, R.TYP, R.LINIA, R.KLUCZ, …
import { montazOrbity21 } from './orbita21.js';
import { CO_LEWA, POKLAD_LEWY, lewaOrbity21 } from './lewa21.js';
import { pozaStatku, rozkladParkingu } from './ruchParkingu21.js';
import { kilometrPromu21, planPromow21 } from './ruchPromow21.js';
import { STANOWISKA_G, SZLAKI_BRAM_21, najblizszaBrama21, odbiorBramy21, odcinekBram21, pozycjaKursu21, pozycjaNaWlocie21 } from './bramy21.js';
import { wPrzerwie21 } from '../tor21/przerwa21.js';
import { objazdWyrzutni21 } from '../tor21/objazd21.js';
import { otworyDna21 } from './krawedziePrzerwy21.js';
import { statek21 } from '../dworzec21/bryly21.js';

const PI = Math.PI, zawin = (x, n) => x - n * Math.floor(x / n);

/** Rodzaje statków. Numer = indeks w `STATKI_RUCHU`; trzy pierwsze to kolejność modeli w `tabor21.js`. */
export const TYP_RUCHU = Object.freeze({ PROM: 0, KONTENEROWIEC: 1, FRACHTOWIEC: 2, OLBRZYM: 3, LINIOWIEC: 4, JACHT: 5, KURIER: 6, S150: 7, S220: 8, S38: 9, S62: 10, S96: 11 });
/** Model statku na parkingu lewej strony (`STATKI_LEWA`) → rodzaj. */
const TYP_PARKINGU = Object.freeze([5, 7, 8, 9, 10, 11, 6]);
/**
 * Wymiary z modeli gry [m] względem początku modelu: `pol` — połowa długości, `szer` — połowa szerokości, `z0`, `z1` — spód i wierzch
 * kadłuba (bez masztów), `promien` — kula o objętości kadłuba (miara odporności jak u brył lodu). `maly` — zderza się jak mała bryła:
 * trafienie w miejscu dotyku i koniec. Reszta jak duża: impuls, zgniot, rozpad po dostatecznej pracy. Pilnuje test `ruchRingu21`.
 */
export const STATKI_RUCHU = Object.freeze([
  { id: 'prom', pol: 31.9, szer: 12.6, z0: -9.7, z1: 8.1, promien: 15, maly: true },
  { id: 'kontenerowiec', pol: 149.7, szer: 25, z0: -32.5, z1: 38.6, promien: 53, maly: false },
  { id: 'frachtowiec', pol: 253.9, szer: 29.5, z0: -38.4, z1: 45.6, promien: 71, maly: false },
  { id: 'olbrzym', pol: 871.2, szer: 168.7, z0: -130.8, z1: 155.4, promien: 280, maly: false },
  { id: 'liniowiec', pol: 320, szer: 52.7, z0: -69, z1: 96.5, promien: 100, maly: false },
  { id: 'jacht', pol: 220.5, szer: 87.4, z0: -45.6, z1: 58.3, promien: 88, maly: false },
  { id: 'kurier', pol: 31.8, szer: 12.6, z0: -9.6, z1: 8, promien: 15, maly: true },
  // małe statki z parkingów lewej strony: spód modelu leży na zerze
  { id: 'statek-150', pol: 75.2, szer: 51.5, z0: 0, z1: 30.3, promien: 36, maly: false },
  { id: 'statek-220', pol: 110.2, szer: 53.6, z0: 0, z1: 64.9, promien: 48, maly: false },
  { id: 'statek-38', pol: 19.1, szer: 11.1, z0: 0, z1: 8.5, promien: 9, maly: true },
  { id: 'statek-62', pol: 30.8, szer: 15.3, z0: 0, z1: 12.8, promien: 13, maly: true },
  { id: 'statek-96', pol: 48.1, szer: 24.7, z0: 0, z1: 13.1, promien: 17, maly: true }
].map((q) => Object.freeze(q)));

/** Dwa pasy kanału na wysokości −1110: `faza` — przesunięcie wzoru w ułamku rozstawu, `v` — prędkość ze znakiem kierunku lotu. */
export const PASY_KANALU_21 = Object.freeze({ bok: 705, z: -1110, rozstaw: 1850, grupa: 72, miasto: Object.freeze({ v: -285, faza: .8 }), kosmos: Object.freeze({ v: 205, faza: .32 }) });

/** Numery linii. `PROSTE` pierwszych biegnie kanałem ze stałą prędkością, dalej kursy bram G, stanowiska w bramach, molo dworca, pochylnie, parkingi lewej strony. */
export const LINIA_RUCHU = Object.freeze({ KANAL_MIASTO: 0, KANAL_KOSMOS: 1, PROMY: 2, FRACHT_BRAM: 6, PROMY_BRAM: 7, ODPRAWA: 8, DWORZEC: 9, POCHYLNIE: 10, PARKING: 11 });
export const PROSTE = 6, LINII = 12;
/** Zasięg rysowania [m]: kanał według rodzaju statku, promy, stanowiska w bramach. Szlaki bram mają swój w `SZLAKI_BRAM_21`. */
export const ZASIEG_RUCHU = Object.freeze({ kanal: Object.freeze([8900, 20600, 25000]), promy: 12800, odprawa: 10100, dworzec: 16000, pochylnie: 9000, parkingi: 25000 });

/**
 * KORYTARZE [m od osi kanału]: dokąd wolno sięgnąć burtą. Kanał jest wolny do 1020 m na całym obwodzie, także w portach: żebra zaczynają
 * się od 1200, wieże dworca od 1112 (pilnują tego testy `orbita21` i `ruchRingu21`). `srodek` — zapas od osi, bo za nią jedzie ruch
 * z przeciwka. Nad kanałem wloty bram mają wolne −464 … 526. `wylot` — odchylenie na zakręcie i w bramie (połowa portalu to 1920).
 *
 * W PIONIE każda warstwa ma własny przedział, więc statki różnych szlaków nie spotykają się przy żadnym ruchu: promy z −1225 nurkują nad
 * samo dno, promy z −794 uciekają w górę albo tuż nad frachtowce, statki szlaków bram w górę. Frachtowce kanału nurkują kolumną nad
 * własnym szlakiem, dlatego promy pod nimi trzymają się z boku bliżej osi (`kolumna`), a promy bram omijają kolumnę transportu.
 */
export const KORYTARZ = Object.freeze({ kanal: 1020, srodek: 25, nadOd: -464, nadDo: 526, wylot: 250, zwezenie: 1500, zwezenieZ: 5000, kolumna: 632, kolumnaBram: 262, naSzlaku: 25,
  pion: Object.freeze({ kanal: Object.freeze([-1080, 0]), promGora: Object.freeze([-188, 850]), promDol: Object.freeze([-1060, 0]), fracht: Object.freeze([0, 580]), promBram: Object.freeze([0, 430]) }) });

/** Najwięcej statków w jednym wyniku i najwięcej zapisów poprawek. */
export const MAKS_STATKOW = 1024, MAKS_ZAPISOW = 512;
/** Stan zapisu: statek z poprawką, uderzony, wycofany z ruchu przy zatorze. */
export const ZAPIS = Object.freeze({ PUSTY: 0, ZYWY: 1, WYBITY: 2, POMINIETY: 3 });
const KOSZY = 1031, P31 = 2147483648;

/** Klucz statku stały w czasie: linia, odcinek (brama, dworzec) i numer. Liczba całkowita poniżej 2^53. */
export const kluczRuchu = (linia, odc, nr) => ((nr + P31) * 2048 + odc) * 16 + linia;
export const liniaKlucza = (k) => k - 16 * Math.floor(k / 16);
export const odcinekKlucza = (k) => { const q = Math.floor(k / 16); return q - 2048 * Math.floor(q / 2048); };
export const numerKlucza = (k) => Math.floor(k / 32768) - P31;

/** Rodzaj statku kanału z numeru `j` (co trzeci frachtowiec, reszta na przemian kontenerowiec i prom); `strona` −1 miasto, +1 kosmos. */
export function typKanalu21(j, strona) {
  const q = zawin(j, 72);
  return (q + strona) % 3 === 0 ? TYP_RUCHU.FRACHTOWIEC : q % 2 ? TYP_RUCHU.KONTENEROWIEC : TYP_RUCHU.PROM;
}

const _lewa = { co: 0, dok: 0, rzedy: 0, kolej: 0, przeszkoda: 0 };
/** Czy na przęśle `k` stoi w doku wielki frachtowiec: ten sam układ lewej strony, z którego bierze doki obraz i kolizje (`coStoi21.js`). */
export function pochylniaZajeta21(o, montaz, k) {
  const L = lewaOrbity21(o).przeslo(k, _lewa);
  return L.co === CO_LEWA.dok && L.dok === 2 && montaz.obecny(montaz.adres(k, montaz.pola.zaklad));
}
/** Środek wielkiego frachtowca na pochylni [m]: od osi kanału i wysokość (`tabor21.js: zajmijDok`). Dziób patrzy na kanał. */
export const POCHYLNIA = Object.freeze({ bok: 2890, z: -331 });

/**
 * `orbita` — plan ringu, `montaz` — `montazOrbity21` (co zostało wyjęte z ringu); bez niego pełny ring. `dworce` — [{ cumy }] z `cumy21`,
 * w kolejności `dworce21`; bez nich statków przy molu nie ma.
 */
export function utworzRuchRingu21({ orbita: o, montaz = null, dworce = null }) {
  const M = montaz ?? montazOrbity21(o), KA = PASY_KANALU_21, okres = KA.grupa * Math.round(o.obwod / KA.rozstaw / KA.grupa), krokK = o.obwod / okres;
  const promy = planPromow21(o);
  /** Linie proste: bok, z, prędkość ze znakiem, liczba miejsc na obwodzie i rozstaw. */
  const linie = [
    { bok: -KA.bok, z: KA.z, v: KA.miasto.v, n: okres, krok: krokK, faza: KA.miasto.faza, strona: -1 },
    { bok: KA.bok, z: KA.z, v: KA.kosmos.v, n: okres, krok: krokK, faza: KA.kosmos.faza, strona: 1 },
    ...promy.map((p) => ({ bok: p.bok, z: p.z, v: p.v, n: p.n, krok: p.krok, prom: p }))
  ];
  for (const L of linie) { L.zas = L.prom ? ZASIEG_RUCHU.promy : ZASIEG_RUCHU.kanal[2]; Object.freeze(L); }

  // ── Wynik ──
  const F = () => new Float64Array(MAKS_STATKOW), S = F(), BOK = F(), Z = F(), KURS = F(), KAT = F(), V = F(), VB = F(), VZ = F(), KLUCZ = F(), D2 = F(), DROGA = F(), SW = F(), VW = F();
  const TYP = new Uint8Array(MAKS_STATKOW), LINIA = new Uint8Array(MAKS_STATKOW), ODC = new Int32Array(MAKS_STATKOW), NR = new Int32Array(MAKS_STATKOW), REK = new Int16Array(MAKS_STATKOW), FAZA = new Uint8Array(MAKS_STATKOW), BRAMA = new Int32Array(MAKS_STATKOW);
  /** [czas, s, bok, z, najdalszy zasięg, cofnięcie obrazu za migawką s]. Liczby wchodzą tablicą: ułamek w argumencie to obiekt na stercie. */
  const WE = Float64Array.of(0, 0, 0, 0, Infinity, 0);
  /** Które linie liczyć (1 / 0; parkingi domyślnie nie, bo rysuje je lewa strona) i zasięg całej linii zamiast zasięgu rysowania (NaN — jak na ekranie). `zawszeZapisy` — statki z poprawką także spoza zasięgu. */
  const CZYNNE = new Uint8Array(LINII).fill(1).fill(0, LINIA_RUCHU.PARKING), ZASIEG = new Float64Array(LINII).fill(NaN);
  const stan = { n: 0, zawszeZapisy: false, przepelnienie: 0 };

  // ── Zapisy poprawek ──
  const G = () => new Float64Array(MAKS_ZAPISOW), RK = G(), DS = G(), DV = G(), DB = G(), DVB = G(), DZ = G(), DVZ = G(), RT = G(), RANY = G();
  const STAN = new Uint8Array(MAKS_ZAPISOW), ZNAK = new Uint32Array(MAKS_ZAPISOW), WIDAC = new Uint32Array(MAKS_ZAPISOW), KOSZ = new Int16Array(KOSZY).fill(-1), DALEJ = new Int16Array(MAKS_ZAPISOW).fill(-1);
  const licz = { zapisow: 0, wolny: 0, znak: 0, wersja: 0 }, KL = Float64Array.of(0);
  /** Klucz statku → KL[0]. Wynik i ułamki idą tablicą, bo liczba zwracana z niewklejonej funkcji to obiekt na stercie. */
  function klucz(linia, odc, nr) { KL[0] = ((nr + P31) * 2048 + odc) * 16 + linia; }
  const kosz = () => { const k = KL[0]; return k - KOSZY * Math.floor(k / KOSZY); };
  /** Zapis statku o kluczu KL[0] albo −1. */
  function szukaj() { let r = KOSZ[kosz()]; while (r >= 0 && RK[r] !== KL[0]) r = DALEJ[r]; return r; }
  /** Zapis statku o kluczu KL[0], nowy gdy go nie ma; −1, gdy miejsca zabrakło. */
  function zapis() {
    let r = szukaj(); if (r >= 0) return r;
    if (licz.zapisow >= MAKS_ZAPISOW) { stan.przepelnienie++; return -1; }
    r = licz.wolny; while (STAN[r] !== 0) r = r + 1 === MAKS_ZAPISOW ? 0 : r + 1;
    licz.wolny = r + 1 === MAKS_ZAPISOW ? 0 : r + 1; licz.zapisow++;
    const q = kosz(); RK[r] = KL[0]; DALEJ[r] = KOSZ[q]; KOSZ[q] = r; STAN[r] = ZAPIS.ZYWY; DS[r] = DV[r] = DB[r] = DVB[r] = DZ[r] = DVZ[r] = RT[r] = RANY[r] = 0; ZNAK[r] = WIDAC[r] = 0; return r;
  }
  function zwolnij(r) {
    if (STAN[r] === 0) return;
    KL[0] = RK[r]; const q = kosz();
    if (KOSZ[q] === r) KOSZ[q] = DALEJ[r]; else { let p = KOSZ[q]; while (DALEJ[p] !== r) p = DALEJ[p]; DALEJ[p] = DALEJ[r]; }
    STAN[r] = 0; DALEJ[r] = -1; licz.zapisow--;
  }
  function wyczysc() { STAN.fill(0); KOSZ.fill(-1); DALEJ.fill(-1); licz.zapisow = licz.wolny = 0; stan.n = 0; }

  // ── Jeden statek ──
  const objazd = { bok: 0, gora: 0, kurs: 0 }, cel = { d2: 0 }, odcinek = {}, kotwica = {}, Q = new Float64Array(10);
  // Q: s, bok, z, kurs dziobu, prędkość wzdłuż, droga (rosnąca z ruchem), droga ze wzoru, prędkość wzoru, kierunek szlaku, prędkość w pionie ze wzoru
  function dodaj(linia, odc, nr, typ, r, zas2, faza, brama) {
    const n = stan.n; if (n >= MAKS_STATKOW) { stan.przepelnienie++; return; }
    const ds = Q[0] - WE[1], db = Q[1] - WE[2], dz = Q[2] - WE[3], d2 = cel.d2 > 0 ? cel.d2 : ds * ds + db * db + dz * dz; cel.d2 = 0;
    if (d2 > zas2 && !(r >= 0 && stan.zawszeZapisy)) return;
    S[n] = Q[0]; BOK[n] = Q[1]; Z[n] = Q[2]; KURS[n] = Q[3]; KAT[n] = Q[8]; V[n] = Q[4]; VB[n] = r >= 0 ? DVB[r] : 0; VZ[n] = r >= 0 ? DVZ[r] : Q[9]; DROGA[n] = Q[5]; SW[n] = Q[6]; VW[n] = Q[7]; D2[n] = d2;
    TYP[n] = typ; LINIA[n] = linia; ODC[n] = odc; NR[n] = nr; KLUCZ[n] = KL[0]; REK[n] = r; if (r >= 0) WIDAC[r] = licz.znak; FAZA[n] = faza; BRAMA[n] = brama; stan.n = n + 1;
  }
  /** Skręt dziobu, gdy statek schodzi w bok: z prędkości. Długi kadłub skręca mniej, bo inaczej zamiatałby rufą sąsiedni pas. */
  const skret = (vb, v, pol) => { const t = vb / Math.max(150, v), m = Math.min(.3, 25 / pol); return t > m ? m : t < -m ? -m : t; };
  const zasieg2 = (linia, wlasny) => { const z = ZASIEG[linia], q = z === z ? z : Math.min(wlasny, WE[4]); return q * q; };

  /** Statek linii prostej: Q[6] — droga ze wzoru. */
  function prosta(l, nr, r, zas2, typ) {
    const L = linie[l], zn = L.v > 0 ? 1 : -1; let s = Q[6], bok = L.bok, dz = 0, v = zn * L.v, vb = 0;
    if (r >= 0) { s += zn * (DS[r] - DV[r] * WE[5]); bok += zn * (DB[r] - DVB[r] * WE[5]); dz = DZ[r] - DVZ[r] * WE[5]; v += DV[r]; vb = DVB[r]; }
    if (o.przerwa && (wPrzerwie21(o, s, STATKI_RUCHU[typ].pol) || !objazdWyrzutni21(o, s, L.bok, objazd, L.z))) return;
    Q[0] = s; Q[1] = bok + objazd.bok; Q[2] = L.z + objazd.gora + dz; Q[8] = (zn > 0 ? 0 : PI) + objazd.kurs; Q[3] = vb !== 0 ? Q[8] + skret(vb, v, STATKI_RUCHU[typ].pol) : Q[8]; Q[4] = v; Q[5] = zn * s; Q[7] = zn * L.v;
    dodaj(l, 0, nr, typ, r, zas2, 1, 0);
  }
  /** Miejsce linii prostej na rozwiniętej drodze → Q[6]: numer `i` bez zawijania. */
  function wzor(L, i) { Q[6] = L.prom !== undefined ? kilometrPromu21(L.prom, i, WE[0]) : (i + L.faza) * L.krok + L.v * WE[0]; }
  function proste(l) {
    const L = linie[l], szer = L.prom ? 0 : 1, zl = ZASIEG[l], gl = zl === zl ? zl : Math.min(L.zas, WE[4]), dz = WE[3] - L.z;
    if (!o.przerwa && Math.abs(dz) > gl) return;
    const k = Math.round((WE[1] - WE[0] * L.v) / L.krok - (szer ? L.faza : 0)), okno = Math.ceil(gl / L.krok) + 1;
    for (let i = k - okno; i <= k + okno; i++) {
      const nr = zawin(i, L.n), typ = L.prom ? 0 : typKanalu21(nr, L.strona);
      klucz(l, 0, nr); const r = licz.zapisow ? szukaj() : -1;
      if (r >= 0) { ZNAK[r] = licz.znak; if (STAN[r] !== ZAPIS.ZYWY) continue; }
      wzor(L, i); prosta(l, nr, r, zasieg2(l, L.prom ? L.zas : ZASIEG_RUCHU.kanal[typ]), typ);
    }
  }

  // ── Bramy G ──
  /** Kurs `nr` na szlaku bramy: Q[6] — droga ze wzoru, ZB[0] — kwadrat zasięgu. */
  function kurs(l, q, nr, r) {
    let d = Q[6];
    const pas = q.pas, typ = l === LINIA_RUCHU.PROMY_BRAM ? 0 : (nr + q.id) % 3 ? 1 : 2; let v = pas.v, vb = 0, db = 0, dz = 0;
    if (r >= 0) { d += DS[r] - DV[r] * WE[5]; db = DB[r] - DVB[r] * WE[5]; dz = DZ[r] - DVZ[r] * WE[5]; v += DV[r]; vb = DVB[r]; }
    const w = pozycjaNaWlocie21(cel, q, d), sn = Math.sin(w.kat), c = Math.cos(w.kat);
    Q[0] = db !== 0 ? w.s - db * sn : w.s; Q[1] = db !== 0 ? w.bok + db * c : w.bok; Q[2] = w.z + dz; Q[8] = w.kat; Q[3] = vb !== 0 ? w.kat + skret(vb, v, STATKI_RUCHU[typ].pol) : w.kat; Q[4] = v; Q[5] = d; Q[7] = pas.v;
    dodaj(l, q.id, nr, typ, r, ZB[0], d < 0 ? 0 : d > q.l ? 2 : 1, brama_);
  }
  const ZB = Float64Array.of(0); let brama_ = 0;
  function bramy() {
    const s0 = WE[1], bok = WE[2], czas = WE[0], naj = najblizszaBrama21(o, s0);
    for (let i = naj - 1; i <= naj + 2; i++) for (let nrPasa = 0; nrPasa < SZLAKI_BRAM_21.length; nrPasa++) {
      const l = LINIA_RUCHU.FRACHT_BRAM + nrPasa, pas = SZLAKI_BRAM_21[nrPasa], q = odcinekBram21(odcinek, o, i, pas);
      if (!nrPasa && CZYNNE[LINIA_RUCHU.ODPRAWA]) odprawa(q, i);
      if (!CZYNNE[l]) continue;
      const zl = ZASIEG[l], zas = zl === zl ? zl : Math.min(pas.zasieg, WE[4]);
      if (s0 < q.b - zas || s0 > q.a + zas) continue;
      if (!M.obecny(M.adres(q.osA, M.pola.zaklad)) || !M.obecny(M.adres(q.osB, M.pola.zaklad))) continue;
      const tor = q.a - pas.x - pas.r + q.zakret - s0;
      const od = tor > zas + 2000 ? tor - zas - 1100 : -Math.min(80000, bok + zas + 1700);
      const dok = q.l - tor > zas + 2000 ? tor + zas + 1100 : q.l + Math.min(80000, bok + zas + 1700);
      const stop = Math.ceil((dok - czas * pas.v) / pas.rozstaw);
      brama_ = i; ZB[0] = zas * zas;
      for (let nr = Math.floor((od - czas * pas.v) / pas.rozstaw); nr <= stop; nr++) {
        klucz(l, q.id, nr); const r = licz.zapisow ? szukaj() : -1;
        if (r >= 0) { ZNAK[r] = licz.znak; if (STAN[r] !== ZAPIS.ZYWY) continue; }
        Q[6] = pozycjaKursu21(q, nr, czas); kurs(l, q, nr, r);
      }
    }
  }
  /** Cztery stanowiska we wnęce bramy `i`. Poprawka DS jest tu spóźnieniem w sekundach. */
  function odprawa(q, i) {
    if (!(Math.abs(q.a - WE[1]) < 10100 && Math.abs(WE[2] - 6850) < 13200 && M.obecny(M.adres(q.osA - 1, M.pola.zaklad)) && M.obecny(M.adres(q.osA + 1, M.pola.zaklad)))) return;
    const zas2 = zasieg2(LINIA_RUCHU.ODPRAWA, ZASIEG_RUCHU.odprawa);
    for (let j = 0; j < STANOWISKA_G.length; j++) {
      klucz(LINIA_RUCHU.ODPRAWA, q.id, j); const r = licz.zapisow ? szukaj() : -1;
      if (r >= 0) { ZNAK[r] = licz.znak; if (STAN[r] !== ZAPIS.ZYWY) continue; }
      const tempo = r >= 0 ? 1 + DV[r] : 1, t = WE[0] + (r >= 0 ? DS[r] - DV[r] * WE[5] : 0);
      const x1 = odbiorBramy21(cel, q.id, j, t + .05).x, w = odbiorBramy21(cel, q.id, j, t), R = o.r + w.y, luk = o.r * Math.atan2(w.x, R), ds = q.a + w.x - WE[1], db = WE[2] - w.y, dz = WE[3] - w.z;
      // Stanowiska leżą w płaszczyźnie modelu bramy, nie na okręgu: przeliczenie dokładne, żeby obraz się nie zmienił.
      Q[0] = q.a + luk; Q[1] = Math.sqrt(R * R + w.x * w.x) - o.r; Q[2] = w.z; Q[3] = Q[8] = w.kat + luk / o.r; Q[4] = Math.abs(x1 - w.x) * 20 * tempo; Q[5] = t; Q[6] = q.a + luk; Q[7] = 1; w.d2 = ds * ds + db * db + dz * dz;
      dodaj(LINIA_RUCHU.ODPRAWA, q.id, j, j === 2 ? 1 : 0, r, zas2, 1, i);
    }
  }

  // ── Dworce i pochylnie ──
  function molo() {
    const zas2 = zasieg2(LINIA_RUCHU.DWORZEC, ZASIEG_RUCHU.dworzec), zas = Math.sqrt(zas2);
    for (let nr = 0; nr < dworce.length; nr++) {
      const C = dworce[nr].cumy; if (!C?.length) continue;
      const srodek = C[C.length >> 1].s, naDrodze = srodek + o.obwod * Math.round((WE[1] - srodek) / o.obwod); if (Math.abs(naDrodze - WE[1]) > zas + 16000) continue;
      for (let i = 0; i < C.length; i++) {
        const c = C[i], w = statek21(c, WE[0], kotwica); if (!w.jest) continue;
        const nrS = w.obieg * 256 + c.nr; klucz(LINIA_RUCHU.DWORZEC, nr, nrS); const r = licz.zapisow ? szukaj() : -1;
        if (r >= 0) { ZNAK[r] = licz.znak; if (STAN[r] !== ZAPIS.ZYWY) continue; }
        const typ = c.rodzaj === 'liniowiec' ? TYP_RUCHU.LINIOWIEC : c.rodzaj === 'jacht' ? TYP_RUCHU.JACHT : TYP_RUCHU.KURIER;
        const s = w.s + naDrodze - srodek, b = w.bok, z = w.z, k = w.kurs; statek21(c, WE[0] + .05, kotwica);
        const vs = (kotwica.s + naDrodze - srodek - s) * 20, vb = (kotwica.bok - b) * 20, vz = (kotwica.z - z) * 20;
        Q[0] = s; Q[1] = b; Q[2] = z - STATKI_RUCHU[typ].z0; Q[3] = Q[8] = k; Q[4] = kotwica.jest ? Math.sqrt(vs * vs + vb * vb) : 0; Q[9] = kotwica.jest ? vz : 0; Q[5] = 0; Q[6] = s; Q[7] = 0;
        dodaj(LINIA_RUCHU.DWORZEC, nr, nrS, typ, r, zas2, Q[4] > 0 ? 1 : 3, 0); Q[9] = 0;
      }
    }
  }
  /** Wielkie frachtowce na pochylniach: stoją nieruchomo i są częścią ringu. */
  function pochylnie() {
    const zas2 = zasieg2(LINIA_RUCHU.POCHYLNIE, ZASIEG_RUCHU.pochylnie), k0 = Math.round(WE[1] / o.krok);
    if (Math.abs(WE[2] - POCHYLNIA.bok) > Math.sqrt(zas2)) return;
    for (let k = k0 - 5; k <= k0 + 4; k++) {
      if (!pochylniaZajeta21(o, M, k)) continue;
      const nr = zawin(k, o.liczba); klucz(LINIA_RUCHU.POCHYLNIE, 0, nr);
      Q[0] = Q[6] = (k + .5) * o.krok; Q[1] = POCHYLNIA.bok; Q[2] = POCHYLNIA.z; Q[3] = Q[8] = -PI / 2; Q[4] = Q[5] = Q[7] = 0;
      dodaj(LINIA_RUCHU.POCHYLNIE, 0, nr, TYP_RUCHU.OLBRZYM, -1, zas2, 3, 0);
    }
  }

  // ── Parkingi lewej strony ──
  const lewa = lewaOrbity21(o), spisy = lewa.parkingi.map(() => null), LOT = { jest: 0, leci: 0, s: 0, bok: 0, z: 0, kurs: 0, ciag: 0 };
  /** Łoża parkingu `i` spisane raz, przy pierwszym podejściu: miejsce, kurs, rodzaj statku (255 — puste) i jego numer w rozkładzie przylotów (−1 — stoi zawsze). */
  function spis(i) {
    const p = lewa.parkingi[i], n = p.miejsca, q = { s: new Float64Array(n), bok: new Float64Array(n), kurs: new Float64Array(n), typ: new Uint8Array(n).fill(255), ruch: new Int16Array(n).fill(-1), rozklad: rozkladParkingu(lewa, p) }, w = { s: 0, bok: 0, z: 0, kurs: 0, rzad: 0, zajete: 0, ruch: 0, model: 0, lakier: 0 };
    for (let j = 0; j < n; j++) { lewa.loze(p.id, j, w); q.s[j] = w.s; q.bok[j] = w.bok; q.kurs[j] = w.kurs; if (w.zajete || w.ruch) q.typ[j] = TYP_PARKINGU[w.model]; } q.rozklad.statki.forEach((e, k) => { q.ruch[e.nr] = k; });
    return (spisy[i] = q);
  }
  /** Małe statki w łożach i te, które właśnie przylatują albo odlatują. Rozbity znika, dopóki gracz widzi jego łoże. */
  function parkingi() {
    const zas2 = zasieg2(LINIA_RUCHU.PARKING, ZASIEG_RUCHU.parkingi), zas = Math.sqrt(zas2);
    for (let i = 0; i < spisy.length; i++) {
      const p = lewa.parkingi[i], srodek = (p.od + p.do) / 2, okr = o.obwod * Math.round((WE[1] - srodek) / o.obwod), polowa = (p.do - p.od) / 2; if (Math.abs(srodek + okr - WE[1]) > zas + polowa) continue;
      const L = spisy[i] ?? spis(i), POL = o.krok / 2, a = Math.max(0, Math.floor((WE[1] - okr - zas - p.start) / POL)), b = Math.min(p.ile - 1, Math.floor((WE[1] - okr + zas - p.start) / POL));
      for (let j = a * p.naModul, kres = (b + 1) * p.naModul; j < kres; j++) {
        const typ = L.typ[j]; if (typ === 255) continue; klucz(LINIA_RUCHU.PARKING, i, j); const r = licz.zapisow ? szukaj() : -1; if (r >= 0) { ZNAK[r] = licz.znak; if (STAN[r] !== ZAPIS.ZYWY) continue; }
        Q[4] = Q[5] = Q[7] = Q[9] = 0; let faza = 3, z = POKLAD_LEWY.loze; const e = L.ruch[j];
        if (e < 0) { Q[0] = L.s[j] + okr; Q[1] = L.bok[j]; Q[3] = L.kurs[j]; } else {
          const R = L.rozklad, st = R.statki[e]; pozaStatku(R, st, WE[0], LOT); if (!LOT.jest) continue; const s = LOT.s, bok = LOT.bok; z = LOT.z; Q[0] = s + okr; Q[1] = bok; Q[3] = LOT.kurs;
          if (LOT.leci) { pozaStatku(R, st, WE[0] + .05, LOT); const vs = (LOT.s - s) * 20, vb = (LOT.bok - bok) * 20; Q[4] = Math.sqrt(vs * vs + vb * vb); Q[9] = (LOT.z - z) * 20; faza = 1; }
        }
        Q[2] = z - STATKI_RUCHU[typ].z0; Q[6] = Q[0]; Q[8] = Q[3]; dodaj(LINIA_RUCHU.PARKING, i, j, typ, r, zas2, faza, 0); Q[9] = 0;
      }
    }
  }

  /** Numer linii prostej `nr` na rozwiniętej drodze: z dwóch okrążeń to, w którym statek po poprawce `ds` stoi najbliżej. */
  const rozwin = (L, nr, ds) => nr + L.n * Math.round(((WE[1] - WE[0] * L.v) / L.krok - (L.v > 0 ? ds : -ds) / L.krok - nr) / L.n);
  /** Brama `odc` (0 … ile − 1) na rozwiniętej drodze, najbliższa miejscu `WE`. */
  function rozwinBrame(odc) { const ile = o.wloty.ile, naj = najblizszaBrama21(o, WE[1]), d = odc - zawin(naj, ile); return naj + d - ile * Math.round(d / ile); }
  /**
   * Kwadrat odległości od `WE` do miejsca, w którym statek z zapisu `r` byłby bez poprawek. Rdzeń pyta o to, zanim zapomni zapis:
   * statek nie może ani zniknąć, ani pojawić się w kadrze.
   */
  function dalekoWzoru(r) {
    const k = RK[r], l = liniaKlucza(k), nr = numerKlucza(k); let s, bok, z;
    if (l < PROSTE) { const L = linie[l]; wzor(L, rozwin(L, nr, 0)); s = Q[6]; bok = L.bok; z = L.z; }
    else if (l === LINIA_RUCHU.FRACHT_BRAM || l === LINIA_RUCHU.PROMY_BRAM) { const q = odcinekBram21(odcinek, o, rozwinBrame(odcinekKlucza(k)), SZLAKI_BRAM_21[l - LINIA_RUCHU.FRACHT_BRAM]), w = pozycjaNaWlocie21(cel, q, pozycjaKursu21(q, nr, WE[0])); s = w.s; bok = w.bok; z = w.z; }
    else if (l === LINIA_RUCHU.ODPRAWA) { const q = odcinekBram21(odcinek, o, rozwinBrame(odcinekKlucza(k)), SZLAKI_BRAM_21[0]); s = q.a; bok = STANOWISKA_G[nr]; z = -460; }
    else if (l === LINIA_RUCHU.DWORZEC && dworce) { const C = dworce[odcinekKlucza(k)].cumy, c = C[nr - 256 * Math.floor(nr / 256)] ?? C[0]; s = c.s + o.obwod * Math.round((WE[1] - c.s) / o.obwod); bok = c.bok; z = c.z; }
    else if (l === LINIA_RUCHU.PARKING) { const i = odcinekKlucza(k), L = spisy[i] ?? spis(i); s = L.s[nr] + o.obwod * Math.round((WE[1] - L.s[nr]) / o.obwod); bok = L.bok[nr]; z = POKLAD_LEWY.loze; }
    else return Infinity;
    const a = s - WE[1], b = bok - WE[2], c = z - WE[3]; return a * a + b * b + c * c;
  }

  /** Statki z zapisem, których miejsce ze wzoru leży poza przejrzanym oknem: spóźnione stoją w kolejce, choć ich numer pojechał dalej. */
  function spoznione() {
    for (let r = 0, zostalo = licz.zapisow; r < MAKS_ZAPISOW && zostalo > 0; r++) {
      if (STAN[r] === 0) continue;
      zostalo--;
      if (STAN[r] !== ZAPIS.ZYWY || ZNAK[r] === licz.znak) continue;
      const k = RK[r], l = liniaKlucza(k), nr = numerKlucza(k); if (!CZYNNE[l]) continue;
      KL[0] = k;
      if (l < PROSTE) {
        const L = linie[l], typ = L.prom ? 0 : typKanalu21(nr, L.strona);
        wzor(L, rozwin(L, nr, DS[r])); prosta(l, nr, r, zasieg2(l, L.prom ? L.zas : ZASIEG_RUCHU.kanal[typ]), typ);
      } else if (l === LINIA_RUCHU.FRACHT_BRAM || l === LINIA_RUCHU.PROMY_BRAM) {
        const pas = SZLAKI_BRAM_21[l - LINIA_RUCHU.FRACHT_BRAM], i = rozwinBrame(odcinekKlucza(k)), q = odcinekBram21(odcinek, o, i, pas); brama_ = i; ZB[0] = zasieg2(l, pas.zasieg); Q[6] = pozycjaKursu21(q, nr, WE[0]); kurs(l, q, nr, r);
      }
    }
  }

  /** Statki w zasięgu dla `WE`. Zwraca ich liczbę. */
  function zbierz() {
    stan.n = 0; licz.znak = licz.znak + 1 >>> 0; cel.d2 = 0; objazd.bok = objazd.gora = objazd.kurs = 0;
    for (let l = 0; l < PROSTE; l++) if (CZYNNE[l]) proste(l);
    if (CZYNNE[LINIA_RUCHU.FRACHT_BRAM] || CZYNNE[LINIA_RUCHU.PROMY_BRAM] || CZYNNE[LINIA_RUCHU.ODPRAWA]) bramy();
    if (licz.zapisow) spoznione();
    if (dworce && CZYNNE[LINIA_RUCHU.DWORZEC]) molo();
    if (CZYNNE[LINIA_RUCHU.POCHYLNIE]) pochylnie();
    if (CZYNNE[LINIA_RUCHU.PARKING]) parkingi();
    return stan.n;
  }

  /** Dokąd wolno zejść statkowi `i` ze szlaku [m]: GR[0] … GR[1] w lewo od kursu, GR[2] … GR[3] w górę. Same zera — nie schodzi wcale. */
  const GR = Float64Array.of(0, 0, 0, 0), rampy = o.przerwa ? otworyDna21(o).filter((_, i) => i !== 2) : [];      // trzeci otwór to klapa kolejki
  const przyRampie = (s) => { for (let i = 0; i < rampy.length; i++) { const q = rampy[i], x = s - q.od - o.obwod * Math.round((s - q.od) / o.obwod); if (x > -2500 && x < q.do - q.od + 2500) return true; } return false; };
  function granice(i) {
    const l = LINIA[i], szer = STATKI_RUCHU[TYP[i]].szer, K = KORYTARZ, r = REK[i]; GR[0] = GR[1] = GR[2] = GR[3] = 0;
    if (l < PROSTE) {
      const L = linie[l], dz = r >= 0 ? DZ[r] : 0; if (Math.abs(Z[i] - L.z - dz) > .5) return;      // przy wyrzutni szlak sam się wznosi i skręca: tam statek najwyżej hamuje
      const dol = l >= 2 && L.z < -1200, b = Math.abs(L.bok), naZewnatrz = (dol ? K.kolumna : K.kanal) - szer - b, doSrodka = b - K.srodek - szer, lewoNaZewnatrz = L.bok > 0 === L.v > 0;
      GR[0] = -(lewoNaZewnatrz ? doSrodka : naZewnatrz); GR[1] = lewoNaZewnatrz ? naZewnatrz : doSrodka;
      if (przyRampie(S[i])) return;      // pod szlakiem stoi rampa toru
      const p = l < 2 ? K.pion.kanal : dol ? K.pion.promDol : K.pion.promGora; GR[2] = p[0]; GR[3] = p[1];
    } else if (l === LINIA_RUCHU.FRACHT_BRAM || l === LINIA_RUCHU.PROMY_BRAM) {
      // na prostej kurs −π, więc „w lewo” to ku miastu; przy łuku i w bramie wolno mniej, a zwężenie zaczyna się wcześniej
      const fracht = l === LINIA_RUCHU.FRACHT_BRAM, pas = SZLAKI_BRAM_21[fracht ? 0 : 1], q = odcinekBram21(odcinek, o, BRAMA[i], pas), prosta_ = Math.max(0, Math.min(DROGA[i] - q.zakret, q.l - q.zakret - DROGA[i]));
      const wLewo = pas.bok - K.nadOd - szer, wPrawo = (fracht ? K.nadDo : K.kolumnaBram) - pas.bok - szer, t = Math.min(1, prosta_ / K.zwezenie), h = Math.min(1, prosta_ / K.zwezenieZ), p = fracht ? K.pion.fracht : K.pion.promBram;
      GR[0] = -(wPrawo < K.wylot ? wPrawo : K.wylot + (wPrawo - K.wylot) * t); GR[1] = wLewo < K.wylot ? wLewo : K.wylot + (wLewo - K.wylot) * t; GR[2] = p[0] * h; GR[3] = p[1] * h;
    }
  }

  /** Migawka zapisów: [ile z poprawką, (klucz, ds, dv, db, dvb, dz, dvz)…, klucze nieobecnych…] albo null, gdy cały ruch jedzie według wzoru. */
  function zapisz() {
    if (!licz.zapisow) return null;
    let a = 0; for (let r = 0; r < MAKS_ZAPISOW; r++) if (STAN[r] === ZAPIS.ZYWY) a++;
    const w = new Float64Array(1 + 7 * a + licz.zapisow - a); let p = 1, q = 1 + 7 * a; w[0] = a;
    for (let r = 0; r < MAKS_ZAPISOW; r++) if (STAN[r] === ZAPIS.ZYWY) { w[p++] = RK[r]; w[p++] = DS[r]; w[p++] = DV[r]; w[p++] = DB[r]; w[p++] = DVB[r]; w[p++] = DZ[r]; w[p++] = DVZ[r]; } else if (STAN[r]) w[q++] = RK[r];
    return w;
  }
  function wczytaj(w) {
    if (!w) { if (licz.zapisow) { wyczysc(); licz.wersja++; } return; }
    const n = stan.n; wyczysc(); stan.n = n; licz.wersja++; let p = 1;
    for (let i = 0; i < w[0]; i++) { KL[0] = w[p++]; const r = zapis(); DS[r] = w[p++]; DV[r] = w[p++]; DB[r] = w[p++]; DVB[r] = w[p++]; DZ[r] = w[p++]; DVZ[r] = w[p++]; }
    for (; p < w.length; p++) { KL[0] = w[p]; STAN[zapis()] = ZAPIS.WYBITY; }
  }
  /** Czy statku o kluczu nie ma w ruchu (obraz dworca pyta o swoje cumy). */
  function brak(klucz) { if (!licz.zapisow) return false; KL[0] = klucz; const r = szukaj(); return r >= 0 && STAN[r] !== ZAPIS.ZYWY; }

  return {
    orbita: o, montaz: M, linie, WE, CZYNNE, ZASIEG, stan, zbierz,
    S, BOK, Z, KURS, KAT, V, VB, VZ, TYP, LINIA, ODC, NR, KLUCZ, D2, DROGA, SW, VW, REK, FAZA, BRAMA,
    GR, granice, zapisy: { KL, RK, DS, DV, DB, DVB, DZ, DVZ, RT, RANY, STAN, WIDAC, licz, szukaj, zapis, zwolnij, dalekoWzoru }, zapisz, wczytaj, wyczysc, brak
  };
}
