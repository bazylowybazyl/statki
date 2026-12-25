// CO STOI W PRZĘŚLE RINGU TERRA NOVY (czysty moduł: bez three, DOM i okna). Jedno miejsce decyzji dla obrazu (`src/3d/ringStocznia/przesla21.js`
// dobiera do tego postać z odległości) i dla kolizji (`bryly21/kanal21.js`): co obraz stawia, w to okręt uderza. Nowa budowla przęsła albo
// nowy wyjątek (port, brama, przerwa na tor, miasto rozrywki, dworzec) dopisz tutaj, nie w jednym z odbiorców. Lewą stronę (pokład od kosmosu: doki, zajezdnię,
// keję, stację, parkingi) rozstrzyga układ `lewa21.js`; stąd wychodzą tylko jego budowle z `orbita-21.glb`: doki i hala przeglądów zajezdni.
import { poleBramy21 } from './bramy21.js';
import { wPorcie21 } from './dzielnice21.js';
import { brzegOrbity21 } from './brzeg21.js';
import { CO_LEWA, PRZESZKODA_LEWA, lewaOrbity21 } from './lewa21.js';
import { otworyDna21, studniaNawy } from './krawedziePrzerwy21.js';
import { sektorWPrzerwie21 } from '../tor21/przerwa21.js';

/** Rodzaje budowli. `odmiana` w `stawiaj` rozróżnia modele jednego rodzaju. */
export const CO21 = Object.freeze({
  dno: 0,          // sama płyta dna kanału
  zebro: 1,        // pełne żebro ze ścianą i płytą dna
  zebroNadRampa: 2, // żebro bez płyty dna: pod nim jest otwór toru szybkiego ruchu
  krawedz: 3,      // budowle na krawędzi kanału od strony miasta, `Taras-<odmiana>`; od strony kosmosu jest keja (`lewa21.js`)
  wneka: 4,        // `Wneka-<odmiana>` pod krawędzią
  pasaz: 5,        // odmiana 0 cały, 1 przód przy lagunie (`Pasaz-Brzeg`), 2 za bastionem (`Pasaz-Bastion`)
  brama: 6, odprawa: 7, przelot: 8,   // trzy części bramy G, każda na adresie swojego przęsła
  kil: 9,
  warsztat: 10, pochylnia: 11   // hala przeglądów zajezdni; dok: odmiana 2 — stoi w nim jednostka TN-L
});

/** Odmiana `n` modeli dla kolejnego miejsca `nr`: sąsiad jest zawsze inny, a co `skok` miejsc rytm się przesuwa (skok + 1 niepodzielne przez n). */
export function odmiana21(nr, n, skok) {
  return (nr + Math.floor(nr / skok)) % n;
}

/** Ile metrów po obu stronach środka hali C nie ma zwykłych przęseł. */
const HALA_POL = 9100, HALA_ZEBRA = 8500;
/** Ściany portu R01 zastępują żebra na tym łuku [od, do]. */
export const SCIANY_R01 = Object.freeze([-9460, 17974]);
/** Hala przeładunku M03 zastępuje żebro od strony miasta. */
const HALA_M03 = 946;

/**
 * → `przeslo(k, stawiaj)`: wypisuje, co stoi w przęśle o numerze `k` (dowolne okrążenie), od R01 w kierunku lotu:
 *   stawiaj(rodzaj, adres, luk, kosmos, odmiana, wlot)   — `luk` [m] środek modelu, `kosmos` — model obrócony o 180° (ściana od kosmosu),
 *                                                   `wlot` — numer bramy G (ujemny na skrajnych przęsłach, 0 bez bramy).
 * Woła tylko dla rzeczy obecnych w montażu. Kolejność jest stała, bo obraz rysuje w kolejności dopisania.
 */
export function coStoi21(o, montaz) {
  const pola = montaz.pola, otwory = o.przerwa ? otworyDna21(o) : null, cwiartka = o.krok / 4, lewa = lewaOrbity21(o), L = { co: 0, dok: 0, rzedy: 0, kolej: 0, przeszkoda: 0 };
  const nadOtworem = (t, i) => otwory !== null && (otwory.some((q) => t > q.od - cwiartka && t < q.do + cwiartka) || studniaNawy(i));
  return function przeslo(k, stawiaj) {
    if (sektorWPrzerwie21(o, k)) return;   // odkryty tor zamiast miasta
    const i = k - o.liczba * Math.floor(k / o.liczba + .5), podstawa = montaz.adres(i, 0), s = (i + .5) * o.krok;
    const wlot = poleBramy21(o, i), hala = Math.abs(s - o.hala) < HALA_POL;
    const daj = (rodzaj, adres, luk, kosmos, odmiana) => { if (montaz.obecny(adres)) stawiaj(rodzaj, adres, luk, kosmos, odmiana, wlot); };
    for (let b = -1; b <= 1; b += 2) {
      const t = s + b * .25 * o.krok;
      if (t > SCIANY_R01[0] && t < SCIANY_R01[1]) continue;   // własne okładziny portu zastępują powtarzalny detal
      const prog = hala || Math.abs(t - o.hala) < HALA_ZEBRA, nr = podstawa + pola.zebra + b + 1, miasto = Math.abs(t - o.przeladunek) > HALA_M03;
      if (!prog) {
        // Krawędź od strony miasta i wnęki po obu stronach kanału, od strony miasta tylko tam, gdzie stoi żebro. Przy bramie G krawędź zostaje pusta.
        const j = i * 2 + (b + 1) / 2, m = j - 2 * o.liczba * Math.floor(j / (2 * o.liczba));
        if (!wlot && miasto) daj(CO21.krawedz, nr + 1, t, false, odmiana21(m, 4, 6));
        daj(CO21.wneka, nr, t, true, odmiana21(m, 3, 4)); if (miasto) daj(CO21.wneka, nr + 1, t, false, odmiana21(m + 1, 3, 6));
      }
      const rampa = nadOtworem(t, i);
      // Ujście Zapadliska (miasto rozrywki): żebra od strony miasta nie ma, zostaje z niego płyta dna kanału, chyba że jest tam zjazd toru.
      if (!rampa && o.miastoB?.bezMiejsca(nr + 1)) stawiaj(CO21.dno, nr + 1, t, false, 0, wlot);
      const rodzaj = prog ? CO21.dno : rampa ? CO21.zebroNadRampa : CO21.zebro;
      daj(rodzaj, nr, t, true, 0);
      daj(rampa || miasto ? rodzaj : CO21.dno, nr + 1, t, false, 0);
    }
    if (!wPorcie21(o, s, 0)) daj(CO21.pasaz, podstawa + pola.pasaz, s, false, 0);
    const przyciety = o.miastoB?.pasaz(i);
    if (przyciety) stawiaj(CO21.pasaz, podstawa + pola.pasaz, s, false, przyciety === 'Pasaz-Brzeg' ? 1 : 2, wlot);
    if (wlot > 0) {
      // Trzy miejsca przejmują inne funkcje. Każda część zachowuje swój numer nawet po rozdzieleniu terminala i elewacji.
      daj(CO21.brama, podstawa + pola.zaklad, s, false, 0);
      daj(CO21.odprawa, montaz.adres(i - 1, pola.zaklad), s, false, 0);
      daj(CO21.przelot, montaz.adres(i + 1, pola.zaklad), s, false, 0);
    }
    const dok = Math.abs(s) < 9460 || Math.abs(s - o.porty.H02) < 8300 || Math.abs(s - o.porty.M03) < 8300 || Math.abs(s - o.porty.P04) < 8300;
    // Kil przechodzi też pod wysuniętym molem wszystkich trzech przęseł bramy. W mieście z wąskim brzegiem poza bramami stoi zamiast niego mur (`brzeg21.js`: `burta`).
    if (!wlot && (dok || hala)) return;
    if (wlot || !brzegOrbity21(o).wMiescie(i)) daj(CO21.kil, podstawa + pola.kil, s, false, 0);
    if (wlot) return;
    lewa.przeslo(i, L);
    if (L.co === CO_LEWA.dok) daj(CO21.pochylnia, podstawa + pola.zaklad, s, false, L.dok);
    else if (L.przeszkoda === PRZESZKODA_LEWA.zajezdnia) lewa.moduly(i, (id, luk) => { if (id === 'Warsztat') daj(CO21.warsztat, podstawa + pola.zaklad, luk, false, 0); });
  };
}
