// ============================================================
// NOWA GRA — MODUŁ REFLEKTORÓW: para na dziobie okrętów, reflektor dziobowy gracza (`;`, za kursorem), lampy nawigacyjne i ich
// snopy (życzenie użytkownika 2026-12-24). Kontrakt haków: `src/gra/moduly.js`; obraz: `src/3d/snopy/reflektoryOkretow.js`.
//
// Klej strony: klawisz i kursor → kąty lampy w ramie okrętu, stan napędu, doku i zasilania → moc. Włącza i wyłącza to
// przełącznik „Światło tylko ze źródeł” (`swiatloZrodla`, rejestruje go moduł światła): „dawne” = bez tych świateł i bez snopów.
// Reflektor dziobowy to sam obraz: sygnatury okrętu nie podnosi, bo rdzeń nie zna rozkazu, który by ją zmieniał.
// Hak narzędzi `window.__gra.reflektory`: stan(), ustaw(wl | null), dziobowy(wl), kat(azStopnie, elStopnie) | kat(null) — za kursorem, strojenie.
// ============================================================
import { ReflektoryOkretow, REFLEKTORY, DZIOBOWY, NAWIGACYJNE } from '../../3d/snopy/reflektoryOkretow.js';
import { SNOPY_TUNE, Snopy3D } from '../../3d/snopy/snopy3D.js';
import { Poswiaty3D } from '../../3d/snopy/poswiaty3D.js';
import { shipPowerOn } from '../../game/shipPower.js';
import { celKursora } from '../../okrety-szkielet/walka/celowanie.js';
import { promienEkranu } from '../kamera.js';
import { scenaNaFizyke } from '../uklad.js';
import { REFLEKTOR, katyDoCelu, krokReflektora, mocWNapedzie } from './katReflektora.js';

/** Przełącznik, pod którym stoją te światła, i jego wartość „jak dawniej”. */
export const PRZELACZNIK_ZASADY = Object.freeze({ id: 'swiatloZrodla', dawne: 'dawne' });
/** Czy światła modułu świecą przy tym stanie rejestru (bez wpisu — tak). */
export const wlaczoneWRejestrze = (R) => !(R?.ma?.(PRZELACZNIK_ZASADY.id) && String(R.wartosc(PRZELACZNIK_ZASADY.id)) === PRZELACZNIK_ZASADY.dawne);

const WYGLADZENIE = 0.35;      // [s] zapalanie i gaszenie przy skoku i w doku

export const modulReflektorow = {
  nazwa: 'reflektory',
  obraz: null,
  dziobowy: false,
  kat: { az: 0, el: 0 },
  reczny: null,
  narzedzia: null,
  moc: 0,
  _r: { o: [0, 0, 0], d: [0, 0, 0] }, _o: [0, 0, 0], _k: [0, 0],

  async start(ctx) {
    this.ctx = ctx;
    this.dziobowy = false; this.kat = { az: 0, el: 0 }; this.reczny = null; this.moc = 0;
    this.obraz = new ReflektoryOkretow();
    if (!this.obraz.start(ctx.okr3d, Object.values(ctx.fiz.modele))) ctx.zglos?.('reflektory: obraz nie wstał (Core3D bez sceny)');
    // lampa stoi za okrętem gracza: po resecie i podmianie okrętu wraca na wprost
    ctx.F?.naZmianeOkretow?.push((co) => { if (co === 'reset') { this.kat.az = 0; this.kat.el = 0; } });
  },

  akcja(id, ctx) {
    if (id !== 'okret.reflektor') return false;
    const g = ctx.fiz?.gracz;
    if (!g || g.zniszczony) return true;
    if (!this.dziobowy && !shipPowerOn(g)) { ctx.komunikatWalki?.('REFLEKTOR BEZ ZASILANIA', 'poza'); return true; }
    this.dziobowy = !this.dziobowy;
    ctx.komunikatWalki?.(`REFLEKTOR DZIOBOWY: ${this.dziobowy ? 'WŁ.' : 'WYŁ.'}`);
    return true;
  },

  /** Kąty lampy do miejsca pod kursorem: okręt, grunt planety albo płaszczyzna na wysokości okrętu. */
  _cel(ctx, rama) {
    const m = ctx.S?.mysz, k = this._k, p = rama.pos;
    if (this.reczny) { k[0] = this.reczny.az; k[1] = this.reczny.el; return k; }
    if (!m) { k[0] = 0; k[1] = 0; return k; }
    const L = this.obraz.gniazdaModelu(ctx.fiz.gracz.d).dziobowy;
    const { d } = promienEkranu(ctx.kam, m.x, m.y, this._r), o = scenaNaFizyke(ctx.u, this._r.o[0], this._r.o[1], this._r.o[2], this._o);
    const traf = celKursora(ctx.fiz.okrety, o[0], o[1], o[2], d[0], d[1], d[2], ctx.fiz.gracz);
    if (traf) return katyDoCelu(rama.R, traf.swiat[0] - p[0], traf.swiat[1] - p[1], traf.swiat[2] - p[2], L, k);
    if (ctx.fiz.atmosfera && ctx.lot21?.celNaGruncie?.(o, d, k3)) return katyDoCelu(rama.R, k3[0] - p[0], k3[1] - p[1], k3[2] - p[2], L, k);
    let t = Math.abs(d[2]) > 1e-4 ? (p[2] - o[2]) / d[2] : -1;
    if (!(t > 0)) t = 1e5;      // promień w niebo: daleki punkt na nim
    return katyDoCelu(rama.R, o[0] + d[0] * t - p[0], o[1] + d[1] * t - p[1], o[2] + d[2] * t - p[2], L, k);
  },

  przedRenderem(ctx, t) {
    const O = this.obraz, fiz = ctx.fiz, g = fiz?.gracz;
    if (!O) return;
    const W = O.wej, wl = this.narzedzia ?? wlaczoneWRejestrze(ctx.przelaczniki);
    W.wl = wl;
    O.ustawSnopy(wl);
    if (this.dziobowy && (!g || g.zniszczony || !shipPowerOn(g))) this.dziobowy = false;     // jak dawniej: bez prądu sam się wyłącza
    const cel = fiz?.dokStan?.faza === 'stoi' ? 0 : mocWNapedzie(fiz?.napedStan);
    this.moc += (cel - this.moc) * (t.dtK > 0 ? 1 - Math.exp(-t.dtK / WYGLADZENIE) : 0);
    if (Math.abs(cel - this.moc) < 0.004) this.moc = cel;
    W.moc = this.moc;
    W.encja = ctx.stan?.ship ?? null;
    W.dziobowy = this.dziobowy;
    const og = this.dziobowy ? ctx.okr3d.obrazGracza() : null;
    if (og) { const k = this._cel(ctx, og.rama); krokReflektora(this.kat, k[0], k[1], t.dtK); }
    W.az = this.kat.az; W.el = this.kat.el;
  },

  liniaHud() { return this.dziobowy ? 'reflektor dziobowy' : ''; },

  hak(ctx) {
    const m = this, st = (r) => +(r * 180 / Math.PI).toFixed(1);
    return {
      stan: () => ({ wlaczone: wlaczoneWRejestrze(ctx.przelaczniki), moc: +m.moc.toFixed(3), dziobowy: m.dziobowy, az: st(m.kat.az), el: st(m.kat.el),
        ...m.obraz?.stat, snopy: Snopy3D.stats.beams, poswiaty: Poswiaty3D.stat.lampy }),
      /** Tylko te światła i snopy, bez reszty przełącznika (pomiar czasu karty): true, false, null — za przełącznikiem. */
      ustaw(wl = null) { m.narzedzia = wl === null ? null : !!wl; return m.narzedzia; },
      dziobowy(wl = true) { m.dziobowy = !!wl; return m.dziobowy; },
      /** Stały kąt reflektora dziobowego [stopnie w ramie okrętu] do zrzutów; null oddaje go kursorowi. */
      kat(az, el = 0) {
        if (az === null || az === undefined) { m.reczny = null; return null; }
        const D = Math.PI / 180, og = (v, g) => Math.max(-g, Math.min(g, v * D));
        m.reczny = { az: og(az, REFLEKTOR.luk), el: og(el, REFLEKTOR.lukPionu) };
        Object.assign(m.kat, m.reczny);
        return { ...m.reczny };
      },
      gniazda: (klucz = ctx.fiz.gracz?.d.klucz) => m.obraz?.gniazda.get(klucz) ?? null,
      strojenie: { reflektory: REFLEKTORY, dziobowy: DZIOBOWY, nawigacyjne: NAWIGACYJNE, snopy: SNOPY_TUNE }
    };
  }
};
const k3 = [0, 0, 0];
