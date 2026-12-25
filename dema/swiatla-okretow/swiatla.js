// ============================================================
// PODGLĄD ŚWIATEŁ OKRĘTÓW — PRZEŁĄCZNIK MODUŁÓW: „nowe” (`src/3d/swiatlaOkretow/index.js`), „stare” (zamrożona kopia w `stare/`)
// i „bez”. Strona mówi obu tym samym językiem (`Swiatla.klatka(we)`), a tłumaczenie na wejście modułu jest tylko tutaj.
// Umowa z nowym modułem: `.tmp/swiatla/INTERFEJS.md`, skrót w nagłówku klasy niżej.
// Dopóki pliku nowego modułu nie ma, `import.meta.glob` daje pustą listę i strona działa na starych światłach.
// ============================================================
import { ReflektoryOkretow } from './stare/reflektoryOkretow.js';
import { Snopy3D } from './stare/snopy3D.js';
import { katyDoCelu, krokReflektora } from './stare/katReflektora.js';

let PLIKI = {};
try { PLIKI = import.meta.glob('../../src/3d/swiatlaOkretow/index.js'); } catch { /* Node: bez Vite nie ma nowego modułu */ }

export const TRYBY = Object.freeze({ nowe: 'Nowe', stare: 'Stare', bez: 'Bez świateł' });

/**
 * `we` klatki: { gracz (okręt lustra), rama (rama obrazu gracza), dt, szukacz: null | [x, y, z] (SCENA), osrodek }.
 * `osrodek` (SCENA): { tlo, powietrze: null | { x, y, z, R, h, gestosc }, kule: [{ x, y, z, r, gestosc }], n }.
 */
export class Swiatla {
  constructor() {
    this.tryb = 'bez';
    this.nowe = null;
    this.stare = null;
    this._kat = { az: 0, el: 0 };
    this._k = [0, 0];
  }

  /** Przed pierwszą klatką i `warmup.flush`: oba moduły wstają od razu, żeby przełączanie nie kompilowało niczego w klatce. */
  async start(swiat, modele, blad = () => {}) {
    this.stare = new ReflektoryOkretow();
    if (!this.stare.start(swiat, modele)) blad('stare światła nie wstały');
    this.stare.wej.wl = false;
    const wczytaj = Object.values(PLIKI)[0];
    if (wczytaj) {
      try {
        const m = await wczytaj(), M = m.SwiatlaOkretow;
        const n = new M();
        if (await n.start(swiat, modele)) this.nowe = n; else blad('nowe światła nie wstały');
      } catch (e) { blad(`nowe światła: ${e?.stack || e}`); }
    }
    this.ustawTryb(this.nowe ? 'nowe' : 'stare');
  }

  dostepne() { return Object.keys(TRYBY).filter((t) => t !== 'nowe' || this.nowe); }

  ustawTryb(t) {
    if (!this.dostepne().includes(t)) return this.tryb;
    this.tryb = t;
    this.stare.wej.wl = t === 'stare';
    // stary moduł snopów rysuje KAŻDY stożek siatki, więc przy nowych światłach musi stać
    Snopy3D.tune.enabled = t === 'stare';
    if (this.nowe) this.nowe.wej.wl = t === 'nowe';
    return t;
  }

  /** Nowa scena: okręty stanęły gdzie indziej, więc nic nie ma się wygładzać ze starego miejsca. */
  wyczysc() { this._kat.az = 0; this._kat.el = 0; this.nowe?.wyczysc?.(); }

  /** Trafienie okrętu `id`: siła 0…1, punkt w ramie okrętu. Stare światła nie migoczą. */
  trafienie(id, sila, punkt) { if (this.tryb === 'nowe') this.nowe.trafienie?.(id, sila, punkt[0], punkt[1], punkt[2]); }

  /** Nieruchome oprawy ringu (SCENA). Woła się przy zmianie sceny; pusta lista zdejmuje poprzednie. */
  oprawy(lista) {
    const O = this.nowe?.oprawy;
    if (!O) return;
    O.wyczysc();
    for (const o of lista) O.dodaj(o);
  }

  /** Duże ściany, za które światło nie przechodzi (SCENA): po 12 liczb. Stare światła ich nie znają. */
  sciany(lista) {
    const S = this.nowe?.wej.sciany;
    if (!S) return;
    S.n = lista.length;
    lista.forEach((q, i) => S.dane.set(q, i * 12));
  }

  /** Nieruchome bryły rzucające cień (SCENA): po 12 liczb (środek, trzy półosie). */
  pudla(lista) {
    const S = this.nowe?.wej.pudla;
    if (!S) return;
    S.n = lista.length;
    lista.forEach((q, i) => S.dane.set(q, i * 12));
  }

  klatka(we) {
    const N = this.nowe, S = this.stare;
    if (N) {
      const W = N.wej;
      W.osrodek = we.osrodek;
      W.szukacz.wl = !!we.szukacz;
      if (we.szukacz) { W.szukacz.x = we.szukacz[0]; W.szukacz.y = we.szukacz[1]; W.szukacz.z = we.szukacz[2]; }
    }
    S.wej.dziobowy = !!we.szukacz;
    if (we.szukacz && we.rama) {
      const L = S.gniazdaModelu(we.gracz.d).dziobowy, p = we.rama.pos, g = we.poczatek;
      katyDoCelu(we.rama.R, we.szukacz[0] - g[0] - p[0], we.szukacz[1] - g[1] - p[1], we.szukacz[2] - p[2], L, this._k);
      krokReflektora(this._kat, this._k[0], this._k[1], we.dt);
    }
    S.wej.az = this._kat.az; S.wej.el = this._kat.el;
  }

  stan() {
    const S = this.stare?.stat, N = this.nowe;
    return { tryb: this.tryb, dostepne: this.dostepne(), stare: S ? { ...S, snopy: Snopy3D.stats.beams } : null, nowe: N ? { ...N.stat, pamiecMB: N.pamiec ? +(N.pamiec() / 1048576).toFixed(1) : null } : null };
  }
}
