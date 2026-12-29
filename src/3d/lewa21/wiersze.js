// SIATKA POKŁADU LEWEJ STRONY (czysta, bez three): gdzie biegną wiersze wzdłuż ringu, kolumny w poprzek i które pola są otworami.
//
// Pokład jest płaski, a ring się krzywi, więc wiersz co przęsło wystarcza przy oku (strzałka 7 cm), a dalej wiersze stoją na bezwzględnej siatce numerów
// przęseł co 3, 6, 12 i 24 aż za tarczę planety, tak jak w `nawierzchnia21.js`. Otwory (windy i wykopy z `lewa21.otwory`) mają własne wiersze do
// `BLISKO` przęseł od oka. Dalej są zamknięte: wykop z 100 km ma kilka pikseli i rysuje go materiał.
//
// KRAWĘDŹ OD KOSMOSU nie jest prostą: przy samych szynach pokład kończy się na boku 5500 m, przy dokach na 8900, a na pełną szerokość 10 600 wychodzi przy
// bramach, portach i parkingach (`brzeg21.js`). Każde załamanie krawędzi ma swój wiersz przy każdej odległości oka, bo inaczej dalekie wiersze co 24
// przęsła dałyby płyty wiszące w kosmosie. Pól za krawędzią nie ma wcale: nie zajmują pamięci ani karty.
import { POKLAD_LEWY } from '../../game/ringStocznia/lewa21.js';

export const BLISKO = 57;
/** O tyle pokład wystaje za krawędź kadłuba [m], a fartuch pod nim schodzi: zamyka szczelinę między łamaną kadłuba (odcinki po kilkanaście kilometrów) a pokładem. */
export const ZA_KRAWEDZIA = 7, FARTUCH = Object.freeze({ z: -28 });
/** Kolumny [m od osi kanału] przy pełnej szerokości: brzegi pokładu, wykopów, wind i drogi z kosmosu. Pierwsza chowa się pod skos kadłuba, ostatnia jedzie za krawędzią; na wąskim brzegu
 *  dalsze kolumny schodzą się z nią w jedną, a pola między nimi znikają (`poklad.js: ustaw`). */
export const KOLUMNY = Object.freeze([1938, 2350, 2380, 3420, 3450, 4440, 4520, 4770, 4880, 4960, 5130, 8500, 10600 + ZA_KRAWEDZIA]);
const HALA_C = 8450, SPAD_HALI = 180;

/** `brzeg` — `brzegOrbity21(orbita)`: szerokość pokładu i jej załamania. */
export function wierszePokladu({ orbita: o, lewa, wierszeKadluba, brzeg }) {
  const K = o.krok, N = o.liczba, zeZnakiem = (k) => k - N * Math.floor(k / N + .5), znak = (s) => s - o.obwod * Math.floor(s / o.obwod + .5);
  // Kadłub pod halą C leży 180 m niżej i przechodzi tam między swoimi dwoma sąsiednimi wierszami: pokład bierze te same wiersze, bo mają wspólną krawędź.
  const pod = (s) => Math.abs(s - o.hala) <= HALA_C, luk = [...wierszeKadluba].map(znak).filter((s) => Math.abs(s - o.hala) < 4 * HALA_C).sort((a, b) => a - b), hala = [];
  for (let i = 1; i < luk.length; i++) if (pod(luk[i]) !== pod(luk[i - 1])) hala.push(luk[i - 1], luk[i]);
  if (hala.length !== 4) throw new Error('Pokład lewej strony: hala C bez dwóch przejść kadłuba');
  function z(s) {      // wysokość pokładu; `s` w (−obwód/2, obwód/2]
    const x = znak(s); if (x <= hala[0] || x >= hala[3]) return POKLAD_LEWY.z;
    const f = x < hala[1] ? (x - hala[0]) / (hala[1] - hala[0]) : x > hala[2] ? (hala[3] - x) / (hala[3] - hala[2]) : 1;
    return POKLAD_LEWY.z - SPAD_HALI * f;
  }
  const ZA_TARCZE = 2 * Math.acos(1 - o.wysokosc / o.r) * o.r / K, DALEKIE = Math.ceil((ZA_TARCZE - 717) / 24), ZASIEG = 717 + 24 * DALEKIE;
  /** Miejsca, w których pokład musi mieć wiersz: krawędzie miast przy torze, przejścia pod halą C i załamania brzegu [m]. */
  const wezly = Array.from({ length: brzeg.wezly.length / 2 }, (_, i) => brzeg.wezly[2 * i]), stale = [...hala, ...(o.przerwa ? [o.przerwa.od * K, o.przerwa.do * K] : []), ...wezly], otwory = lewa.otwory, MAX = Math.max(2 * BLISKO + 1 + 2 * (40 + 30 + 30 + DALEKIE + 4) + 2 * otwory.length, Math.ceil(N / 24) + 3) + stale.length + 4;
  const S = new Float64Array(MAX);
  /** Otwór odsłonięty: jego środek leży do `BLISKO` przęseł od oka (ten sam warunek dla wierszy i dla pól). */
  const jestOtwarty = (q, otwarte) => otwarte || q.rodzaj === 'basen';      // otwory kolei czekają na jej obraz, basen stoczni wojskowej jest zawsze
  const przyOku = (q, s0) => Math.abs(znak((q.od + q.do) / 2 - s0)) < (BLISKO - 2) * K;

  /**
   * Wiersze wokół przęsła `sektor`: rosnące drogi względem jego początku [m]. `otwarte` — czy otwory są odsłonięte. `caly` — cały pierścień co 24 przęsła
   * (oko daleko od ringu widzi jego drugą stronę). → liczba
   */
  function wiersze(sektor, otwarte, caly = false) {
    let n = 0; const s0 = sektor * K, dodaj = (s) => { const x = znak(s - s0); if (Math.abs(x) < ZASIEG * K) S[n++] = x; };
    if (caly) { for (let a = 0; a < N; a += 24) S[n++] = a * K - o.obwod / 2; S[n++] = o.obwod / 2; for (const s of stale) S[n++] = znak(s - s0); } else {
      for (let a = sektor - ZASIEG; a <= sektor + ZASIEG; a++) { const od = Math.abs(a - sektor), co = od <= BLISKO ? 1 : od < 177 ? 3 : od < 357 ? 6 : od < 717 ? 12 : 24; if (co > 1 && a - co * Math.floor(a / co) !== 0) continue; S[n++] = (a - sektor) * K; }
      for (const s of stale) dodaj(s);
      for (const q of otwory) if (jestOtwarty(q, otwarte) && przyOku(q, s0)) { dodaj(q.od); dodaj(q.do); }
    }
    S.subarray(0, n).sort();
    let m = 1; for (let i = 1; i < n; i++) if (S[i] - S[m - 1] > .02) S[m++] = S[i];
    return m;
  }
  /** Otwory przy oku jako prostokąty względem początku przęsła: Float64 [od, do, b0, b1] × n. */
  const pola = new Float64Array(4 * Math.max(1, otwory.length));
  function otworyPrzy(sektor, otwarte) {
    let n = 0; const s0 = sektor * K;
    for (const q of otwory) if (jestOtwarty(q, otwarte) && przyOku(q, s0)) { const a = znak(q.od - s0); pola.set([a, a + q.do - q.od, q.b0, q.b1], 4 * n++); }
    return n;
  }
  const wOtworze = (n, s, bok) => { for (let i = 0; i < n; i++) if (s > pola[4 * i] && s < pola[4 * i + 1] && bok > pola[4 * i + 2] && bok < pola[4 * i + 3]) return true; return false; };
  return { S, MAX, ZASIEG, wiersze, otworyPrzy, wOtworze, z, hala, zeZnakiem, szer: brzeg.szer };
}
