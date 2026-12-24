// NOWA GRA — DWORCE RINGU: przełącznik w grze i miejsca startu przy dworcach (moduł czysty: bez three, DOM i okna).
// Klej strony: `modul.js`; miejsca i rozkład: `src/game/dworzec21/`; reguła `dworzec-ringu`.
import { punktOrbity21 } from '../../game/ringStocznia/orbita21.js';
import { dworce21 } from '../../game/dworzec21/miejsca21.js';

/** TYMCZASOWY: czeka na ocenę wyglądu i kosztu. Potem dworce zostają w ringu na stałe, a wpis znika. */
export const PRZELACZNIK_DWORCOW = Object.freeze({
  id: 'dworceRingu', nazwa: 'Dworce na ringu', krotko: 'dworce', tryb: 'przeladuj', domyslna: 'wl',
  opis: 'Dworce Terra Novy w ścianach kanału i w mieście: pociągi jeżdżą według rozkładu z zegarów, ludzie wsiadają i wysiadają, statki pasażerskie cumują u góry. Miejsca startu „Dworzec …” są na liście „Ring — miejsce startu”.',
  opcje: Object.freeze([{ wartosc: 'wl', etykieta: 'włączone' }, { wartosc: 'wyl', etykieta: 'wyłączone' }])
});
/** Rejestruje przełącznik przy pierwszym pytaniu: pyta o niego i moduł stoczni (miejsca startu), i moduł dworców. */
export function dworceWlaczone(R) {
  if (!R?.dodaj) return false; const id = PRZELACZNIK_DWORCOW.id; return (R.ma?.(id) ? R.wartosc(id) : R.dodaj(PRZELACZNIK_DWORCOW)) === 'wl';
}

/**
 * Miejsca startu. `statek` — [metry od środka dworca wzdłuż lotu, od osi kanału, wysokość]; bez `oko` kamera gry prowadzi za rufą, z nim
 * zaczyna się od swobodnego ujęcia: oko i cel w tych samych osiach.
 */
export const PODEJSCIA_DWORCOW = Object.freeze([
  { id: 'DWORZEC-C', dworzec: 'TN-C', etykieta: 'Dworzec Centralny · kanałem · W', statek: ['od', -3600, 0, 0] },
  { id: 'DWORZEC-C-TARASY', dworzec: 'TN-C', etykieta: 'Dworzec Centralny · tarasy i schody', statek: [900, 0, 60], oko: [-2400, 700, 1034], cel: [-100, -1650, -766] },
  { id: 'DWORZEC-C-GALERIA', dworzec: 'TN-C', etykieta: 'Dworzec Centralny · galeria nad peronem', statek: [1500, 0, -250], oko: [334, 1297, -1729], cel: [700, 1262, -1800] },
  { id: 'DWORZEC-C-HALA', dworzec: 'TN-C', etykieta: 'Dworzec Centralny · wielka hala', statek: [2200, 0, 0], oko: [-650, 1905, -631], cel: [-210, 1960, -691] },
  { id: 'DWORZEC-P', dworzec: 'TN-P', etykieta: 'Dworzec Port R01 · naprzeciw bramy · W', statek: ['od', -3200, 0, 0] },
  { id: 'DWORZEC-N', dworzec: 'PN', etykieta: 'Dworzec Palma Nova · kanałem · W', statek: ['od', -3600, 0, 0] },
  { id: 'DWORZEC-N-TARASY', dworzec: 'PN', etykieta: 'Dworzec Palma Nova · tarasy i kaskady', statek: [900, 0, 60], oko: [-2300, 600, 934], cel: [-100, -1650, -766] },
  // dworce miejskie: osie od środka hali i główki szyny ekspresu, okręt wisi wysoko nad kanałem
  { id: 'DWORZEC-M', dworzec: 'TN-M1', etykieta: 'Dworzec miejski · od alei', statek: [-1500, 9000, 2600], oko: [-214, 180, 84], cel: [22, 0, 28] },
  { id: 'DWORZEC-M-PERON', dworzec: 'TN-M1', etykieta: 'Dworzec miejski · na peronie', statek: [-1500, 9000, 2600], oko: [-158, -17, 18], cel: [0, -18, 10] },
  { id: 'DWORZEC-NM', dworzec: 'PN-M1', etykieta: 'Dworzec Wzgórza · od alei', statek: [-1500, 9000, 2600], oko: [-214, 180, 84], cel: [22, 0, 28] }
]);

const DEG = 180 / Math.PI;
/** Kadr swobodnej kamery w liczbach `KADRY_STOCZNI` z położenia oka i celu względem okrętu. */
export function kadrOka(oko, cel) {
  const d = [0, 1, 2].map((k) => cel[k] - oko[k]), dl = Math.hypot(...d);
  return { obrot: Math.atan2(d[1], d[0]) * DEG, kat: Math.acos(Math.min(1, Math.max(-1, -d[2] / dl))) * DEG, wysokosc: 2 * dl * Math.tan(25 / DEG), wzdluz: cel[0], bok: cel[1], nad: cel[2], naStanowisko: true };
}

/** Dokłada miejsca startu przy dworcach do listy podejść ringu i do punktów układu. → { lista, kadry } */
export function zDworcami(lista, uklad, R) {
  const o = uklad?.droga?.orbita; if (!o || !dworceWlaczone(R)) return { lista, kadry: {} };
  const D = new Map(dworce21(o).map((d) => [d.id, d])), kadry = {}, opcje = [];
  for (const p of PODEJSCIA_DWORCOW) {
    const d = D.get(p.dworzec); if (!d) continue; const m = d.rodzaj === 'miejski', s0 = (d.od + d.do) / 2, [a, bok, z] = p.statek[0] === 'od' ? [d.od - s0 + p.statek[1], p.statek[2], p.statek[3]] : p.statek;
    uklad.punkty.podejscia[p.id] = punktOrbity21(uklad.srodekRingu, o, s0 + a, bok + (m ? d.bok : 0), z + (m ? d.z : 0)); opcje.push({ wartosc: p.id, etykieta: p.etykieta, krotko: 'dworzec' });
    if (p.oko) kadry[p.id] = kadrOka(p.oko.map((v, k) => v - [a, bok, z][k]), p.cel.map((v, k) => v - [a, bok, z][k]));
  }
  return { lista: { ...lista, opcje: [...lista.opcje, ...opcje] }, kadry };
}
/** Podejście przy dworcu, w którym kamera gry od razu prowadzi za rufą. */
export const dworzecZKanalu = (id) => PODEJSCIA_DWORCOW.some((p) => p.id === id && !p.oko);
