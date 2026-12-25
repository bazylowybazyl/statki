// NOWA GRA — CO CZUĆ I SŁYCHAĆ PRZY ZDERZENIU W RINGU (moduł czysty: bez three, DOM i dźwięku). Czyta zdarzenia kroku z lustra fizyki (ściany:
// `fiz.zdarzeniaRingu`, statki w kanale: `fiz.ruchRingu.zdarzenia`) i mówi odbiorcy, co zagrać i jak mocno szarpnąć kadrem:
//   zagraj(brzmienie, x, y, z, ton, siła)  — punkt układu fizyki, siła 0…1
//   szarpnij(Δv, masa)                     — tylko okręt gracza; Δv [m/s] to jego własna zmiana prędkości
//   ociera(poślizg, x, y, z, siła)         — tylko okręt gracza, ze ścianą; trwa, dopóki zdarzenia przychodzą
// O statek ruchu okręt gracza szarpie się tym słabiej, im statek jest lżejszy: prom na Atlasie to ułamek m/s.
import { TYP_RINGU, ZD_RINGU } from '../../okrety-szkielet/ring/stan.js';
import { masaStatku } from '../../okrety-szkielet/ruchRingu/stan.js';
import { STATKI_RUCHU } from '../../game/ringStocznia/ruchRingu21.js';
import { cameraHitWeight } from '../../game/cameraRig.js';
import { ROZBITY_DUZY, ROZBITY_MALY, TARAN, UDERZENIE, ZGNIOT } from '../../audio/kolizje3d.js';

export const ODCZUCIA = Object.freeze({
  /** [m/s] zbliżanie: od tego słychać uderzenie, od tego zgniatanie blach, od tego taran */
  slychac: 12, zgniata: 90, taran: 180,
  /** [s] ten sam styk brzmi od nowa po takiej przerwie albo gdy uderzenie jest tyle razy mocniejsze od poprzedniego */
  przerwa: 0.6, mocniej: 1.4,
  /** [m/s] poślizg, od którego słychać ocieranie, i przy którym jest najgłośniejsze */
  ociera: 15, ocieraMaks: 450
});

/** Siła dźwięku uderzenia: rośnie z pierwiastkiem prędkości i trochę z masą okrętu. */
export const silaUderzenia = (v, ciezki) => Math.min(1, 0.2 + 0.8 * Math.sqrt(Math.max(0, v) / 320)) * (0.72 + 0.28 * ciezki);

export class Odczucia {
  constructor(odbiorca) { this.odb = odbiorca; this.styki = new Map(); }
  reset() { this.styki.clear(); }

  krok(fiz) {
    const Z = fiz.zdarzeniaRingu, R = fiz.ruchRingu?.zdarzenia, g = fiz.gracz;
    if (Z) for (let o = 0; o + ZD_RINGU <= Z.length; o += ZD_RINGU) if (Z[o + 1] !== TYP_RINGU.POCISK) this._sciana(fiz, g, Z[o + 2], Z[o + 12], Z[o + 13], Z[o + 3], Z[o + 4], Z[o + 5]);
    if (R) for (let i = 0; i < R.length; i++) this._statek(fiz, g, R[i]);
  }

  _masa(fiz, g, id) { const ok = g?.id === id ? g : fiz.okrety?.find((q) => q.id === id); return ok?.model?.bodies?.[0]?.mass; }

  /** Czy to nowe uderzenie, a nie dalszy ciąg tego samego styku. */
  _nowe(klucz, v, czas) {
    const s = this.styki.get(klucz), Q = ODCZUCIA, nowe = !s || czas < s.t || czas - s.t > Q.przerwa || v > Q.mocniej * s.v;
    if (!s) { if (this.styki.size > 64) this.styki.clear(); this.styki.set(klucz, { t: czas, v }); } else { s.t = czas; if (nowe) s.v = v; }
    return nowe;
  }

  _sciana(fiz, g, id, v, slizg, x, y, z) {
    const Q = ODCZUCIA, odb = this.odb, gracz = id === g?.id, masa = this._masa(fiz, g, id), w = cameraHitWeight(masa), ton = 1.16 - 0.22 * w;
    if (gracz) {
      odb.szarpnij(v, masa);
      if (slizg > Q.ociera) odb.ociera(slizg, x, y, z, Math.min(1, slizg / Q.ocieraMaks) * (0.5 + 0.5 * Math.min(1, v / 60)));
    }
    if (v < Q.slychac) return;
    if (this._nowe(id, v, fiz.czas)) odb.zagraj(v > Q.taran ? TARAN : UDERZENIE, x, y, z, ton, silaUderzenia(v, w));
    else if (v > Q.zgniata) odb.zagraj(ZGNIOT, x, y, z, ton, 0.8 * silaUderzenia(v, w));
  }

  _statek(fiz, g, q) {
    const Q = ODCZUCIA, odb = this.odb, masa = this._masa(fiz, g, q.okret) ?? 1, m = masaStatku(q.typ), udzial = m === Infinity ? 1 : m / (m + masa), w = cameraHitWeight(Math.min(masa, m)), ton = 1.16 - 0.22 * w;
    if (q.okret === g?.id) odb.szarpnij(q.predkosc * udzial, masa);
    if (q.rodzaj === 'rozbicie') { odb.zagraj(STATKI_RUCHU[q.typ].maly ? ROZBITY_MALY : ROZBITY_DUZY, q.cx, q.cy, q.cz, 1, STATKI_RUCHU[q.typ].maly ? 0.62 : 0.93); if (STATKI_RUCHU[q.typ].maly) return; }
    if (q.predkosc < Q.slychac) return;
    if (this._nowe(-2 - q.klucz, q.predkosc, fiz.czas)) odb.zagraj(q.predkosc > Q.taran ? TARAN : UDERZENIE, q.x, q.y, q.z, ton, silaUderzenia(q.predkosc, w));
  }
}
