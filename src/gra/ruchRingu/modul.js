// NOWA GRA — MODUŁ RUCHU W RINGU: statki kanału, bram i moli ustępują graczowi albo się z nim zderzają. Umowa:
// docs/nowa-gra/KONTRAKT-kolizje-ringu.md, część „Ruch”. Kontrakt haków: `src/gra/moduly.js`.
//
// KLEJ STRONY, nic więcej: rozkaz `ruchRingu` z danymi ringu do rdzenia (`src/okrety-szkielet/ruchRingu/stan.js`), po każdym kroku poprawki
// z migawki do obrazu statków (`tabor21.js`) i dworca, a zdarzenia „rozbicie” na wybuchy i szczątki (`szczatki.js`). Miejsca statków obraz liczy sam z tego samego
// wzoru; czas gry podaje mu moduł stoczni (`tabor.zegar`). Na liście `MODULY_GRY` stoi PO stoczni i dworcach, bo te wyjmują przęsła z montażu.
// Przełącznik F2 „Kolizje w ringu” (`src/gra/kolizje/`) włącza i wyłącza ruch w rdzeniu na żywo; bez niego statki jadą według wzoru i przenikają.
// Hak narzędzi `window.__gra.ruchRingu`: stan(), statki(zasięg).
import { daneRuchuRingu } from '../../okrety-szkielet/ruchRingu/stan.js';
import { STATKI_RUCHU, ZAPIS } from '../../game/ringStocznia/ruchRingu21.js';
import { modulStoczni } from '../stocznia/modul.js';
import { modulDworca } from '../dworzec/modul.js';
import { fizykaNaGre, predkoscNaGre } from '../uklad.js';
import { kolizjeWlaczone } from '../kolizje/stanKolizji.js';
import { rozrzucSzczatki } from './szczatki.js';

/**
 * Wybuchy rozbitego statku: [ułamek długości od środka, opóźnienie s, profil, rozmiar w ułamku długości]. Statek znika w tej samej chwili,
 * więc kule ognia muszą zakryć cały kadłub: długi dostaje ich kilka wzdłuż osi.
 */
const WYBUCHY = Object.freeze({
  maly: Object.freeze([[0, 0, 'escort', .42]]),
  duzy: Object.freeze([[0, 0, 'capital', .13], [-.3, .05, 'cruiser', .10], [.31, .09, 'cruiser', .10], [-.12, .42, 'escort', .07], [.17, .7, 'escort', .06]])
});
const NAJMNIEJ = 24, KOLEJKA = 48;

export const modulRuchuRingu = {
  nazwa: 'ruchRingu',
  tabor: null, wlaczony: false, stat: { rozbite: 0, styki: 0, odrzucone: 0, szczatki: 0 },

  async start(ctx) {
    this.tabor = null; this.wlaczony = false; this.kolejka = []; this._g = [0, 0]; this._v = [0, 0]; this._o = { x: 0, y: 0, z: 0, size: 1, profile: 'escort', vx: 0, vy: 0, axisX: 0, axisY: 0 };
    const u = modulStoczni.uklad, tabor = modulStoczni.obraz?.przesla?.tabor; if (!u?.droga?.orbita || !tabor) return;
    this.tabor = tabor; modulStoczni.obraz.przesla.lewa?.ruch?.(tabor.statki);      // rozbity statek znika także z parkingu lewej strony
    if (kolizjeWlaczone(ctx.przelaczniki)) await this.wlacz(ctx, true);
    if (modulDworca.obraz?.ruch) modulDworca.obraz.ruch.statki = tabor.statki;      // rozbity statek przy molu znika także z obrazu dworca
    ctx.F.naZmianeOkretow?.push?.((co) => { if (co === 'reset') { this.kolejka.length = 0; tabor.statki.wczytaj(null); } });
  },

  /** Ruch w rdzeniu włączony albo zdjęty: rozkaz z danymi ringu albo z niczym, poprawki obrazu od zera. */
  async wlacz(ctx, wl) {
    if (!this.tabor) return false;
    const u = modulStoczni.uklad, w = await ctx.F.zdalna.rozkaz('ruchRingu', wl ? daneRuchuRingu(u.droga, u.srodekRingu, ctx.u, !!modulDworca.obraz) : null);
    this.kolejka.length = 0; this.tabor.statki.wczytaj(null);
    return (this.wlaczony = !!w);
  },

  poKrokuFizyki(ctx) {
    const l = ctx.fiz?.ruchRingu; if (!l || !this.tabor) return;
    this.tabor.statki.wczytaj(l.poprawki);
    for (let i = 0; i < l.zdarzenia.length; i++) { const z = l.zdarzenia[i]; if (z.rodzaj !== 'rozbicie') { this.stat.styki++; continue; } this.rozbity(z, ctx.fiz.czas); this.stat.szczatki += rozrzucSzczatki(ctx.u, z, STATKI_RUCHU[z.typ].maly); }
    for (let i = this.kolejka.length - 1; i >= 0; i--) { const q = this.kolejka[i]; if (ctx.fiz.czas < q.t) continue; this.kolejka.splice(i, 1); this.wybuch(ctx, q, ctx.fiz.czas - q.t0); }
  },

  rozbity(z, czas) {
    this.stat.rozbite++; const maly = STATKI_RUCHU[z.typ].maly, c = Math.cos(z.kurs), s = Math.sin(z.kurs);
    for (const [u, t, profil, rozmiar] of maly ? WYBUCHY.maly : WYBUCHY.duzy) {
      if (this.kolejka.length >= KOLEJKA) { this.stat.odrzucone++; return; }
      // wrak hamuje na okręcie: dym i ogień niosą połowę prędkości statku
      this.kolejka.push({ t: czas + t, t0: czas, x: z.cx + c * u * z.dl, y: z.cy + s * u * z.dl, z: z.cz, vx: .5 * z.vx, vy: .5 * z.vy, vz: .5 * z.vz, profil, rozmiar: Math.max(NAJMNIEJ, rozmiar * z.dl) });
    }
  },
  wybuch(ctx, q, dt) {
    if (!ctx.wybuch) return; const o = this._o, g = fizykaNaGre(ctx.u, q.x + q.vx * dt, q.y + q.vy * dt, this._g), v = predkoscNaGre(q.vx, q.vy, this._v);
    o.x = g[0]; o.y = g[1]; o.z = q.z + q.vz * dt; o.size = q.rozmiar; o.profile = q.profil; o.vx = v[0]; o.vy = v[1]; o.axisX = o.axisY = 0; ctx.wybuch(o);
  },

  hak(ctx) {
    const m = this;
    return {
      stan: () => (m.tabor ? { wlaczony: m.wlaczony, ...m.stat, zapisow: m.tabor.statki.zapisy.licz.zapisow, narysowane: m.tabor.statki.stan.n, kolejka: m.kolejka.length } : null),
      /** Statki z ostatniej klatki obrazu bliżej kamery niż `zasieg` metrów. */
      statki(zasieg = 5000) {
        const R = m.tabor?.statki; if (!R) return []; const w = [];
        for (let i = 0; i < R.stan.n; i++) if (R.D2[i] < zasieg * zasieg) w.push({ id: STATKI_RUCHU[R.TYP[i]].id, linia: R.LINIA[i], nr: R.NR[i], s: R.S[i], bok: R.BOK[i], z: R.Z[i], v: R.V[i], ustepuje: R.REK[i] >= 0 && R.zapisy.STAN[R.REK[i]] === ZAPIS.ZYWY });
        return w;
      }
    };
  }
};
