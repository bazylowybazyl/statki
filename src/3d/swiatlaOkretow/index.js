// ============================================================
// ŚWIATŁA OKRĘTÓW NOWEJ GRY: reflektory ze snopami i cieniem, podświetlenie kadłuba, lampy nawigacyjne, reflektor za myszą i nieruchome
// oprawy ringu. Dwie części rozmawiają tylko rekordami lamp (`styk.js`): `oprawyOkretow.js` wie, gdzie lampa stoi i ile świeci,
// `obrazSwiatel.js` robi z tego obraz.
//
//   const s = new SwiatlaOkretow();
//   s.start(swiat, modele);         // raz, pod kurtyną, przed rozgrzewką
//   s.wej.moc = …                   // co klatkę przed `Core3D.render()`; pola opisuje `utworzWejscie()` w `styk.js`
//   s.trafienie(id, sila, x, y, z)  // punkt w ramie okrętu
//   s.oprawy.dodaj({ … })           // nieruchome oprawy: `oprawyStale.js`
// ============================================================
import { Core3D } from '../core3d.js';
import { ObrazSwiatel } from './obrazSwiatel.js';
import { OprawyOkretow } from './oprawyOkretow.js';
import { RekordySwiatel, utworzWejscie } from './styk.js';

export class SwiatlaOkretow {
  constructor() {
    this.wej = utworzWejscie();
    this.rekordy = new RekordySwiatel();
    this.czesci = null; this.obraz = null;
    this.stat = {};
  }

  /** `swiat` — `SwiatOkretow3D`, `modele` — dane modeli, których miejsca lamp mają być gotowe od razu. */
  start(swiat, modele = []) {
    if (this.obraz) return true;
    this.czesci = new OprawyOkretow(swiat, this.rekordy, this.wej);
    this.czesci.przygotuj(modele);
    const obraz = new ObrazSwiatel(swiat, this.rekordy, this.wej);
    if (!obraz.start()) return false;
    this.obraz = obraz;
    this.strojenie = { lampy: this.czesci.strojenie, obraz: obraz.strojenie };
    // po pasie asteroid (0) i planecie (10): gracz, któremu pas zapalił własną parę, drugiej nie dostaje
    Core3D.addFxStep({ name: 'światła okrętów', order: 11, lights: (ctx) => this._klatka(ctx) });
    // przed dymem i gazem, które czytają siatkę razem z cieniem
    Core3D.addFxStep({ name: 'światła okrętów: mapy cienia', order: -10, update: (ctx) => { if (this.wej.wl) obraz.mapy(ctx); } });
    return true;
  }

  _klatka(ctx) {
    const kam = Core3D.getPassCamera(true);
    if (!this.wej.wl || !kam || !ctx.grid) { this.rekordy.zacznij(); this.obraz.zgas(); return; }
    this.czesci.klatka(ctx, kam.matrixWorld.elements, kam.projectionMatrix.elements[5] * 0.5 * (Number(Core3D.height) || 1080));
    this.obraz.swiatla(ctx);
    Object.assign(this.stat, this.obraz.stat, this.czesci.stat);
  }

  /** Nieruchome oprawy: dodaj / usun / moc / wyczysc. */
  get oprawy() { return this.czesci.stale; }
  trafienie(id, sila, x, y, z) { return this.czesci.trafienie(id, sila, x, y, z); }
  /** Okręty stanęły gdzie indziej: światła rozpalają się od zera. */
  wyczysc() { this.czesci.wyczysc(); }
  /** Bajty tekstur i buforów modułu. */
  pamiec() { return this.obraz ? this.obraz.pamiec() : 0; }
}
