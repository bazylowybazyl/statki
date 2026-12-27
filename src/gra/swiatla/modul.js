// ============================================================
// NOWA GRA — MODUŁ ŚWIATEŁ OKRĘTÓW: reflektory ze snopami, podświetlenie kadłuba, lampy nawigacyjne i reflektor za kursorem (`;`).
// Kontrakt haków: `src/gra/moduly.js`; obraz i zachowanie lamp: `src/3d/swiatlaOkretow/`, reguła `swiatla-okretow`.
//
// Klej strony: klawisz i kursor → punkt, na który ma patrzeć lampa; napęd i dok → moc; trafienia z walki → migotanie; powietrze planety,
// kanał ringu i dym po wybuchach → w czym widać światło. Włącza i wyłącza to przełącznik „Światło tylko ze źródeł”
// (`swiatloZrodla`, rejestruje go moduł światła): „dawne” = bez tych świateł. Siła snopów: przełącznik „Snopy reflektorów”.
// Reflektor za kursorem to sam obraz: wykrywania okrętu nie zmienia (decyzja użytkownika).
// Hak narzędzi `window.__gra.swiatla`: stan(), ustaw(wl | null), szukacz(wl), kat(azStopnie, elStopnie) | kat(null) — za kursorem,
// oprawy — nieruchome reflektory (`oprawyStale.js`), strojenie.
// ============================================================
import { SwiatlaOkretow } from '../../3d/swiatlaOkretow/index.js';
import { GFX_LEVELS, loadGfxSettings } from '../../game/graphicsQuality.js';
import { shipPowerOn } from '../../game/shipPower.js';
import { RODZAJ, bronOkretu } from '../../okrety-szkielet/walka/bronie.js';
import { ID_BRONI, ZD_TRAF } from '../../okrety-szkielet/walka/walka.js';
import { modulStoczni } from '../stocznia/modul.js';
import { mocWNapedzie, punktPodKursorem } from './celowanie.js';
import { OSRODEK, OsrodekGry, gestoscKanalu, wPylePasa } from './osrodek.js';
import { PRZELACZNIK_KADLUBA, PRZELACZNIK_SNOPOW, SILA_SNOPOW, wlaczoneWRejestrze } from './przelaczniki.js';

const WYGLADZENIE = 0.35;      // [s] gaszenie i zapalanie przy skoku i w doku
/** Jak mocno mrugną lampy po trafieniu tą bronią: 0…1 z obrażeń; działka obrony punktowej nie ruszają świateł. */
const SILA = Float64Array.from(ID_BRONI, (id) => { const s = Math.sqrt((bronOkretu(id)?.obrazenia || 0) / 900); return s < 0.25 ? 0 : Math.min(1, s); });

const okretId = (L, id) => { for (let i = 0; i < L.length; i++) if (L[i].id === id) return L[i]; return null; };

export const modulSwiatel = {
  nazwa: 'swiatla',
  obraz: null,
  osrodek: null,
  szukacz: false,
  reczny: null,
  wPasie: false,
  narzedzia: null,
  moc: 0,

  async start(ctx) {
    this.ctx = ctx;
    this.szukacz = false; this.reczny = null; this.narzedzia = null; this.moc = 0; this.wPasie = false; this._zd = null; this._martwe = new WeakSet(); this._pierwsza = true;
    const S = new SwiatlaOkretow();
    if (!(await S.start(ctx.okr3d, Object.values(ctx.fiz.modele)))) { ctx.zglos?.('światła okrętów: obraz nie wstał (Core3D bez sceny)'); return; }
    this.obraz = S;
    this.osrodek = new OsrodekGry(S.wej.osrodek);
    let magazyn = null;
    try { magazyn = globalThis.window?.localStorage ?? null; } catch { magazyn = null; }
    S.wej.jakosc = Math.max(0, GFX_LEVELS.indexOf(loadGfxSettings(magazyn).effects));
    const snopy = (v) => { S.wej.snopy = SILA_SNOPOW[v] ?? 1; };
    const R = ctx.przelaczniki;
    snopy(R && typeof R.dodaj === 'function' ? R.dodaj({ ...PRZELACZNIK_SNOPOW, przyZmianie: snopy }) : PRZELACZNIK_SNOPOW.domyslna);
    const kadlub = (v) => { S.wej.kierunkowe = v === 'kierunkowe'; };
    kadlub(R?.dodaj?.({ ...PRZELACZNIK_KADLUBA, przyZmianie: kadlub }) ?? PRZELACZNIK_KADLUBA.domyslna);
    // okręty od nowa (F9): lampy rozpalają się od zera, dym znika
    ctx.F?.naZmianeOkretow?.push((co) => { if (co === 'reset') { S.wyczysc(); this.osrodek.wyczysc(); this._pierwsza = true; } });
  },

  akcja(id, ctx) {
    if (id !== 'okret.reflektor') return false;
    const g = ctx.fiz?.gracz;
    if (!g || g.zniszczony || !this.obraz) return true;
    if (!this.szukacz && !shipPowerOn(g)) { ctx.komunikatWalki?.('REFLEKTOR BEZ ZASILANIA', 'poza'); return true; }
    this.szukacz = !this.szukacz;
    ctx.komunikatWalki?.(`REFLEKTOR ZA KURSOREM: ${this.szukacz ? 'WŁ.' : 'WYŁ.'}`);
    return true;
  },

  /** Trafienia tego kroku walki: migotanie lamp i dym po rakietach. Pakiet czyta się raz, po tożsamości. */
  poKrokuFizyki(ctx) {
    const zd = ctx.fiz?.walka?.zd;
    if (!this.obraz || !zd || zd === this._zd) return;
    this._zd = zd;
    const Z = zd.trafienia, u = ctx.u, p = this._p;
    for (let i = 0; i < zd.nTrafien; i++) {
      const o = i * ZD_TRAF, id = Z[o + 10], rodzaj = Z[o + 12];
      if (id < 0 || rodzaj > RODZAJ.WIAZKA) continue;
      let s = SILA[Z[o + 9]] || 0;
      if (Z[o + 11] > 0) s = Math.max(s, 0.6);     // odleciały płyty
      if (rodzaj === RODZAJ.RAKIETA) this.osrodek.dym(u.X + Z[o], u.Y + Z[o + 1], Z[o + 2], Z[o + 6], Z[o + 7], Z[o + 8], OSRODEK.rakieta.r, OSRODEK.rakieta.gestosc, OSRODEK.rakieta.trwa);
      if (!(s > 0)) continue;
      const ok = okretId(ctx.fiz.okrety, id);
      if (!ok) continue;
      ok.model.doRamy(Z[o], Z[o + 1], Z[o + 2], p);
      this.obraz.trafienie(id, s, p[0], p[1], p[2]);
    }
  },
  _p: [0, 0, 0],

  /** Okręt, który właśnie zginął, zostawia chmurę dymu. Wraki zastane przy starcie nie dymią. */
  _smierci(ctx) {
    const O = ctx.fiz.okrety, u = ctx.u;
    for (let i = 0; i < O.length; i++) {
      const ok = O[i];
      if (!ok.zniszczony || this._martwe.has(ok)) continue;
      this._martwe.add(ok);
      if (this._pierwsza) continue;
      const b = ok.model.bodies?.[0], q = ok.model.ramaM.o, v = b?.vel, dl = ok.d.obrys.x1 - ok.d.obrys.x0, T = OSRODEK.smierc;
      this.osrodek.dym(u.X + q[0], u.Y + q[1], q[2], v?.x || 0, v?.y || 0, v?.z || 0, T.r * dl, T.gestosc, T.trwa);
    }
    this._pierwsza = false;
  },

  /** Kanał ringu Terra Novy, gdy stoi. */
  _kanal() {
    const U = modulStoczni.uklad, P = U?.droga?.przekroj;
    if (!P || !U.srodekRingu) return null;
    const K = this._K || (this._K = { x: 0, y: 0, r: 0, pol: 0 });
    K.x = U.srodekRingu.x; K.y = U.srodekRingu.y; K.r = U.rim + P.os; K.pol = P.polKanalu;
    return K;
  },

  przedRenderem(ctx, t) {
    const S = this.obraz, fiz = ctx.fiz, g = fiz?.gracz;
    if (!S) return;
    const W = S.wej, og = ctx.okr3d.obrazGracza();
    W.wl = this.narzedzia ?? wlaczoneWRejestrze(ctx.przelaczniki);
    if (this.szukacz && (!g || g.zniszczony || !shipPowerOn(g))) this.szukacz = false;     // bez prądu sam się wyłącza
    const cel = fiz?.dokStan?.faza === 'stoi' ? 0 : mocWNapedzie(fiz?.napedStan);
    this.moc += (cel - this.moc) * (t.dtK > 0 ? 1 - Math.exp(-t.dtK / WYGLADZENIE) : 0);
    if (Math.abs(cel - this.moc) < 0.004) this.moc = cel;
    W.moc = this.moc;
    this._smierci(ctx);
    if (!og) { W.szukacz.wl = false; return; }
    const p = og.rama.pos, a = fiz.atmosfera, x = ctx.u.X + p[0], y = ctx.u.Y + p[1], statek = ctx.stan?.ship;
    // Pas asteroid zapala graczowi własną parę reflektorów wszędzie, gdzie się budzi, także przy rzadkich skałach nad Ziemią. Poza pyłem
    // świeci nasza para, a dawna (parę stopni w dół, ze stałej wysokości) zostaje zgaszona.
    this.wPasie = wPylePasa(ctx.sw?.beltWorld?.field, x, -y, this.wPasie);
    W.pas += ((this.wPasie ? 1 : 0) - W.pas) * (t.dtK > 0 ? 1 - Math.exp(-t.dtK / WYGLADZENIE) : 0);
    if (Math.abs((this.wPasie ? 1 : 0) - W.pas) < 0.004) W.pas = this.wPasie ? 1 : 0;
    if (statek) statek.roadLightsOff = W.wl && W.pas < 0.5;
    this.osrodek.klatka(t.dtGry > 0 ? t.dtGry : 0, gestoscKanalu(this._kanal(), x, y, p[2]), a ? ctx.lot21?.k ?? null : null, a ? a.h : 0);
    W.szukacz.wl = this.szukacz;
    if (!this.szukacz) return;
    if (this.reczny) {
      // stały kąt narzędzi: daleki punkt w ramie okrętu
      const R = og.rama.R, c = Math.cos(this.reczny.el) * 1e6, lx = c * Math.cos(this.reczny.az), ly = c * Math.sin(this.reczny.az), lz = 1e6 * Math.sin(this.reczny.el);
      W.szukacz.x = x + R[0] * lx + R[1] * ly + R[2] * lz; W.szukacz.y = y + R[3] * lx + R[4] * ly + R[5] * lz; W.szukacz.z = p[2] + R[6] * lx + R[7] * ly + R[8] * lz;
    } else punktPodKursorem(ctx, p, W.szukacz);
  },

  liniaHud() { return this.szukacz ? 'reflektor za kursorem' : ''; },

  hak(ctx) {
    const m = this;
    return {
      stan: () => ({ wlaczone: wlaczoneWRejestrze(ctx.przelaczniki), moc: +m.moc.toFixed(3), szukaczWl: m.szukacz, pas: m.obraz ? +m.obraz.wej.pas.toFixed(2) : 0, ...m.obraz?.stat, pamiecMB: m.obraz ? +(m.obraz.pamiec() / 1048576).toFixed(1) : 0,
        osrodek: m.obraz ? { tlo: +m.obraz.wej.osrodek.tlo.toFixed(3), kule: m.obraz.wej.osrodek.n, powietrze: m.obraz.wej.osrodek.powietrze ? +m.obraz.wej.osrodek.powietrze.gestosc.toFixed(3) : 0 } : null }),
      /** Tylko te światła, bez reszty przełącznika (pomiar czasu karty): true, false, null — za przełącznikiem. */
      ustaw(wl = null) { m.narzedzia = wl === null ? null : !!wl; return m.narzedzia; },
      szukacz(wl = true) { m.szukacz = !!wl; return m.szukacz; },
      /** Stały kąt reflektora za kursorem [stopnie w ramie okrętu] do zrzutów; null oddaje go kursorowi. */
      kat(az, el = 0) { m.reczny = az === null || az === undefined ? null : { az: az * Math.PI / 180, el: el * Math.PI / 180 }; return m.reczny; },
      oprawy: m.obraz?.oprawy ?? null,
      lampy: (klucz = ctx.fiz.gracz?.d.klucz) => m.obraz?.czesci.modele.get(klucz) ?? null,
      strojenie: m.obraz?.strojenie ?? null
    };
  }
};
