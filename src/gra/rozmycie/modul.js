// ============================================================
// NOWA GRA — MODUŁ ROZMYCIA RUCHU (klej strony; reguła `rozmycie-ruchu`). Obraz: `src/3d/rozmycie/`, wpięcie w klatkę:
// `Core3D.render`. Tu: przełącznik F2, prędkość gracza z lustra fizyki i lista ruchomych brył tej klatki.
//
// DLA INNYCH MODUŁÓW: `ctx.rozmycieRuchu.bryly` — zbiór funkcji `(R, ctx, t) => void` wołanych co klatkę; dopisują swoje
// pudła przez `R.bryla(…)` w układzie SCENY (kontrakt: nagłówek `rozmycieRuchu.js`). Tak wpina się tor ringu: platforma
// Atlasa jako `ostra`, platformy z jachtami z własną prędkością. Bez wpisu rzecz smuży się jak nieruchomy świat.
// ============================================================
import { gfxPresetFromQuery, gfxWithPreset, loadGfxSettings } from '../../game/graphicsQuality.js';

export const PRZELACZNIK_ROZMYCIA = Object.freeze({
  id: 'rozmycieRuchu', nazwa: 'Rozmycie ruchu', krotko: 'rozmycie',
  opis: 'Przy ogromnych prędkościach (hipercruise, kanał ringu, nisko nad planetą) otoczenie smuży się w stronę, w którą ucieka. Okręt zostaje ostry, zwykła walka bez zmian.',
  opcje: Object.freeze([
    Object.freeze({ wartosc: 'wylaczone', etykieta: 'wyłączone' }),
    Object.freeze({ wartosc: 'umiarkowane', etykieta: 'umiarkowane' }),
    Object.freeze({ wartosc: 'mocne', etykieta: 'mocne' })
  ]),
  domyslna: 'umiarkowane', tryb: 'naZywo'
});
/** Migawka względem wzoru z Blendera (1/120 s). */
export const SILA_ROZMYCIA = Object.freeze({ wylaczone: 0, umiarkowane: 1, mocne: 2 });

/** Zapas pudła okrętu [ułamek półosi, j.]: wieże, anteny i drgania poza obrysem płyt. */
const ZAPAS = 1.05, ZAPAS_J = 25;

/** Wartość startowa przełącznika z opcji grafiki: preset najniższy ma rozmycie wyłączone, wybór w F2 ma pierwszeństwo. */
export function domyslneRozmycie(adres, magazyn) {
  const preset = gfxPresetFromQuery(adres);
  const g = preset ? gfxWithPreset(null, preset) : loadGfxSettings(magazyn);
  return g.motionBlur === 'off' ? 'wylaczone' : PRZELACZNIK_ROZMYCIA.domyslna;
}

export const modulRozmycia = {
  nazwa: 'rozmycie',

  start(ctx) {
    this.R = ctx.Core3D.rozmycie || null;
    this.podglad = null;     // narzędzia: prędkość odniesienia zamiast prędkości gracza [vx, vy, vz]
    ctx.rozmycieRuchu = { bryly: new Set() };
    const ustaw = (v) => { this.sila = SILA_ROZMYCIA[v] ?? 1; };
    let magazyn = null;
    try { magazyn = window.localStorage; } catch { magazyn = null; }
    ustaw(ctx.przelaczniki.dodaj({ ...PRZELACZNIK_ROZMYCIA, domyslna: domyslneRozmycie(location.search, magazyn), przyZmianie: ustaw }));
    // Jedyne przezroczyste rzeczy, które należą do nieruchomego świata i mają się z nim smużyć
    const ring = ctx.Core3D.scene?.getObjectByName('RingStocznia');
    if (ring) ring.userData.rozmycieZeSwiatem = true;
  },

  przedRenderem(ctx, t) {
    const R = this.R;
    if (!R) return;
    R.zacznij();
    R.sila = this.sila;
    // skok warpa ma własny obraz pędu (kilwater, boki kadru): świat w nim tylko miga
    R.zgaszone = ctx.fiz.napedStan?.tryb === 'warp';
    const g = ctx.fiz.gracz, b = g?.model.bodies[0];
    if (!b || !(R.sila > 0) || R.zgaszone) return;
    const p = this.podglad;
    if (p) R.gracz(p[0], p[1], p[2]); else R.gracz(b.vel.x, b.vel.y, b.vel.z);
    const u = ctx.u, L = ctx.okr3d.obrazy;
    // gracz pierwszy: lista ma stałą pojemność
    const og = ctx.okr3d.obrazGracza();
    if (og?.okret) this._okret(R, u, og, true);
    for (let i = 0; i < L.length; i++) if (L[i] !== og && L[i].okret) this._okret(R, u, L[i], false);
    for (const f of ctx.rozmycieRuchu.bryly) f(R, ctx, t);
  },

  _okret(R, u, ob, gracz) {
    const o = ob.d.obrys, p = ob.rama.pos, M = ob.rama.R, v = ob.okret.model.bodies[0].vel;
    const a = (o.x0 + o.x1) / 2, b = (o.y0 + o.y1) / 2, c = (o.z0 + o.z1) / 2;
    R.bryla(u.X + p[0] + M[0] * a + M[1] * b + M[2] * c, u.Y + p[1] + M[3] * a + M[4] * b + M[5] * c, p[2] + M[6] * a + M[7] * b + M[8] * c, M,
      (o.x1 - o.x0) / 2 * ZAPAS + ZAPAS_J, (o.y1 - o.y0) / 2 * ZAPAS + ZAPAS_J, (o.z1 - o.z0) / 2 * ZAPAS + ZAPAS_J, v.x, v.y, v.z, gracz);
  },

  hak(ctx) {
    const m = this;
    return {
      stan: () => (m.R ? { ...m.R.stat, sila: m.R.sila, zgaszone: m.R.zgaszone } : null),
      /** Prędkość odniesienia dla zrzutów (null — prawdziwa). */
      podglad: (v = null) => { m.podglad = v; return v; },
      wnetrze: () => m.R
    };
  }
};
