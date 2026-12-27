import { MASTER_WEAPONS } from '../../data/weapons.js';
import { ID_BRONI, ZD_STRZAL, ZD_TRAF, ZD_TARCZA } from '../../okrety-szkielet/walka/walka.js';
import { bronOkretu, grupaBroni, RODZAJ } from '../../okrety-szkielet/walka/bronie.js';
import { PD_BRONI } from '../../okrety-szkielet/walka/obronaPunktowa.js';
import { TYP_WN, ZD_WN } from '../../okrety-szkielet/wnetrznosci/wnetrznosci.js';
import { silaTrafienia } from '../../game/wstrzasWalki.js';
import { HIT_MARK, createHitMarker, drawHitMarker, hitMarkerActive, hitStrength, noteHitMarker } from '../../ui/hitMarker.js';
import { rzutNaEkran } from '../kamera.js';

const bron = ID_BRONI.map((id) => bronOkretu(id));
const grupa = ID_BRONI.map((id) => grupaBroni(id));
const sila = ID_BRONI.map((id) => MASTER_WEAPONS[id].shake || 0);

export class OdczucieStrzalow {
  constructor(kam, g) {
    this.kam = kam;
    this.g = g;
    this.p = { x: 0, y: 0, glebia: 0, przed: false };
    this.znak = createHitMarker();
    this.wl = true;
    this.ostatnie = this.poprzednieWn = null;
  }

  reset() {
    this.znak.t.fill(-1e9); this.znak.amt.fill(0);
    this.kam.strzaly.reset();
  }

  poKroku(fiz) {
    const zd = fiz.walka?.zd, gracz = fiz.gracz;
    if (!zd || this.ostatnie === zd) return;
    this.ostatnie = zd;
    // Przy braku zmian lustro wnętrzności zachowuje poprzednią paczkę.
    const wn = fiz.wnetrznosci?.zdKroku, nowe = wn && wn !== this.poprzednieWn;
    this.poprzednieWn = wn;
    if (!this.wl || !gracz) return;
    const id = gracz.id, t = fiz.czas, k = this.kam.strzaly;
    const S = zd.strzaly, T = zd.trafienia, Z = zd.tarcze;
    for (let i = 0; i < zd.nStrzalow; i++) {
      const o = i * ZD_STRZAL, b = S[o + 9];
      if (S[o + 10] !== id || !bron[b] || PD_BRONI[b] || bron[b].rodzaj === RODZAJ.RAKIETA) continue;
      const gr = gracz.walka?.def?.[S[o + 11]]?.grupa ?? grupa[b];
      const mnoznik = gracz.walka?.auto?.[gr] ? 0.1 : 1;
      k.strzal(this.kam.cam, S[o + 3], S[o + 4], S[o + 5], sila[b] * mnoznik, bron[b].przeladowanie);
    }
    for (let i = 0; i < zd.nTarcz; i++) {
      const o = i * ZD_TARCZA, b = Z[o + 10], cel = Z[o], strzelec = Z[o + 15];
      if (!bron[b] || PD_BRONI[b]) continue;
      if (cel === id) k.trafienie(silaTrafienia(Z[o + 7], sila[b], Z[o + 9] === RODZAJ.RAKIETA, true));
      else if (strzelec === id) noteHitMarker(this.znak, HIT_MARK.SHIELD, t, hitStrength(Z[o + 7]));
    }
    for (let i = 0; i < zd.nTrafien; i++) {
      const o = i * ZD_TRAF, b = T[o + 9], cel = T[o + 10];
      if (cel < 0 || !bron[b] || PD_BRONI[b]) continue;
      const obr = bron[b].obrazenia;
      if (cel === id) k.trafienie(silaTrafienia(obr, sila[b], T[o + 12] === RODZAJ.RAKIETA, false));
      else if (T[o + 13] === id) noteHitMarker(this.znak, HIT_MARK.HULL, t, hitStrength(obr));
    }
    // Zniszczenie tylko przy ostatnim trafieniu tego celu w kroku śmierci.
    if (nowe) for (let j = 0; j < wn.length; j += ZD_WN) {
      if (wn[j] !== TYP_WN.SMIERC && wn[j] !== TYP_WN.RDZEN) continue;
      const cel = wn[j + 1];
      if (cel === id) continue;
      for (let i = zd.nTrafien - 1; i >= 0; i--) {
        const o = i * ZD_TRAF;
        if (T[o + 10] !== cel) continue;
        if (T[o + 13] === id && !PD_BRONI[T[o + 9]]) noteHitMarker(this.znak, HIT_MARK.KILL, t);
        break;
      }
    }
  }

  rysuj(ctx, c) {
    const g = this.g, t = ctx.fiz.czas;
    if (!g || !this.wl || !hitMarkerActive(this.znak, t) || ctx.scenaEkranu || ctx.fiz.gracz?.zniszczony) return;
    const cel = ctx.punktCelownika?.();
    if (!cel) return;
    const w = c.wstrzas;
    const p = rzutNaEkran(c, cel[0] + w[0], cel[1] + w[1], cel[2] + w[2], this.p);
    if (!p.przed) return;
    g.save();
    g.setTransform(g.canvas.width / c.viewW, 0, 0, g.canvas.height / c.viewH, 0, 0);
    drawHitMarker(g, p.x, p.y, this.znak, t, c.viewH / 1080);
    g.restore();
  }
}

// Po celowniku, na tej samej kanwie i pod przełącznikami F2.
export const modulOdczucia = {
  nazwa: 'odczucieStrzalow',
  start(ctx) {
    const g = ctx.kanwa?.ownerDocument?.getElementById('interfejs-nakladka')?.getContext('2d');
    const o = ctx.odczucie = new OdczucieStrzalow(ctx.kam, g);
    ctx.F.naZmianeOkretow.push((co) => { if (co === 'reset' || co === 'gracz') o.reset(); });
    o.wl = true;
  },
  poKrokuFizyki(ctx) { ctx.odczucie?.poKroku(ctx.fiz); },
  poRenderze(ctx, t) { ctx.odczucie?.rysuj(ctx, t.cam); }
};
