// NADAWCA — co leci na którym kanale (moduł czysty). Kanał = komórka wspólnego telebimu; ekrany w mieście pokazują kanały,
// więc sto ekranów kosztuje tyle co jeden. Ramówka idzie z zegara gry i ziarna kanału — bez losowania w biegu.
import { FRAKCJE_PROPAGANDY, SPOTY } from '../../data/propaganda.js';

export class Nadawca {
  /** kanaly — [{ frakcja, ramowka?, przesuniecie? [s] }] */
  constructor(kanaly) {
    this.kanaly = kanaly.map((k, i) => ({ frakcja: k.frakcja, ramowka: [...(k.ramowka || FRAKCJE_PROPAGANDY[k.frakcja].ramowka)], start: -(k.przesuniecie ?? 0),
      nr: i, poz: 0, spot: null, czas: 0, okret: '', reakcja: null, koniec: 0, wersja: 0 }));
    for (const k of this.kanaly) this._wlacz(k, k.ramowka[0], k.start);
  }
  _wlacz(k, spot, start, okret = '') {
    if (!SPOTY[spot]) throw new Error(`propaganda: nie ma spotu „${spot}”`);
    k.spot = spot; k.start = start; k.okret = okret; k.wersja++;
  }
  /** Zmiana frakcji albo ramówki kanału (przejęcie ringu, inna planeta). */
  ustawKanal(nr, frakcja, ramowka = null, teraz = 0) {
    const k = this.kanaly[nr]; k.frakcja = frakcja; k.ramowka = [...(ramowka || FRAKCJE_PROPAGANDY[frakcja].ramowka)]; k.poz = 0; k.reakcja = null; this._wlacz(k, k.ramowka[0], teraz);
  }
  /**
   * REAKCJA NA GRĘ — czyste dane: { typ: 'alarm' | 'zwyciestwo' | 'powitanie', czas? [s] (0 = do odwołania), okret?, kanaly? — numery }.
   * `null` odwołuje reakcję i wraca do ramówki.
   */
  reakcja(r, teraz) {
    for (const k of this.kanaly) {
      if (r?.kanaly && !r.kanaly.includes(k.nr)) continue;
      if (!r) { if (k.reakcja) { k.reakcja = null; this._wlacz(k, k.ramowka[k.poz], teraz); } continue; }
      const spot = FRAKCJE_PROPAGANDY[k.frakcja].reakcje[r.typ]; if (!spot) continue;
      k.reakcja = r.typ; k.koniec = r.czas === 0 ? Infinity : teraz + (r.czas ?? SPOTY[spot].czas); this._wlacz(k, spot, teraz, r.okret || '');
    }
  }
  /** Stan w chwili `teraz` [s]: k.spot, k.czas (sekundy od początku spotu), k.wersja rośnie przy każdej zmianie. */
  krok(teraz) {
    for (const k of this.kanaly) {
      if (k.reakcja && teraz >= k.koniec) { k.reakcja = null; this._wlacz(k, k.ramowka[k.poz], teraz); }
      let dl = SPOTY[k.spot].czas, zab = 0;
      while (teraz - k.start >= dl && zab++ < 64) {
        if (!k.reakcja) k.poz = (k.poz + 1) % k.ramowka.length;
        this._wlacz(k, k.reakcja ? k.spot : k.ramowka[k.poz], k.start + dl, k.okret); dl = SPOTY[k.spot].czas;
      }
      if (teraz - k.start >= dl) k.start = teraz;                 // po długiej przerwie (karta w tle) bez gonienia całej ramówki
      k.czas = Math.max(0, teraz - k.start);
    }
    return this.kanaly;
  }
}
