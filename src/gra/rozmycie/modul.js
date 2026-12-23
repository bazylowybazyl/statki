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

/** Grupy sceny należące w całości do nieruchomego świata. */
const SWIAT = new Set(['RingStocznia', 'HaloRing']);
/** Wysokość oka nad powierzchnią [j.], poniżej której grunt ciała smuży się jak reszta świata: dla globu w prawdziwej skali
 *  (Planeta 21, R 5,7 mln); małe ciała Układu (R 2–48 tys.) — proporcjonalnie do promienia. */
const NISKO_CIALO = 30000;
/** Wysokość okrętu nad terenem [m], poniżej której obowiązują progi lotu nad gruntem. */
const NISKO_LOT = 12000;

export const modulRozmycia = {
  nazwa: 'rozmycie',
  _bylo: false,
  _naj: new Float64Array(16), _nNaj: 0,
  R: null,

  start(ctx) {
    this.podglad = null;     // narzędzia: prędkość odniesienia zamiast prędkości gracza [vx, vy, vz]
    ctx.rozmycieRuchu = { bryly: new Set(), mnoznik: 1, sila: 1 };      // `mnoznik` — tor szybkiego ruchu wydłuża migawkę (`migawkaToru`)
    const ustaw = (v) => { this.sila = SILA_ROZMYCIA[v] ?? 1; };
    let magazyn = null;
    try { magazyn = window.localStorage; } catch { magazyn = null; }
    ustaw(ctx.przelaczniki.dodaj({ ...PRZELACZNIK_ROZMYCIA, domyslna: domyslneRozmycie(location.search, magazyn), przyZmianie: ustaw }));
  },

  przedRenderem(ctx, t) {
    const R = this.R = ctx.Core3D.rozmycie;
    if (!R) return;
    R.zacznij();
    ctx.rozmycieRuchu.sila = this.sila;
    R.sila = this.sila * (ctx.rozmycieRuchu.mnoznik || 1);
    // skok warpa ma własny obraz pędu (kilwater, boki kadru): świat w nim tylko miga
    R.zgaszone = ctx.fiz.napedStan?.tryb === 'warp';
    // nisko nad planetą (lot w jej powietrzu): grunt jest tuż pod kadłubem, więc smuży się już przy prędkości dopalacza
    const a = ctx.fiz.atmosfera;
    R.nisko = !!a && a.nad < NISKO_LOT;
    const g = ctx.fiz.gracz, b = g?.model.bodies[0];
    if (!b || !(R.sila > 0) || R.zgaszone) return;
    const p = this.podglad;
    if (p) R.gracz(p[0], p[1], p[2]); else R.gracz(b.vel.x, b.vel.y, b.vel.z);
    const u = ctx.u, L = ctx.okr3d.obrazy;
    this._ciala(R, ctx);
    // gracz pierwszy: lista ma stałą pojemność
    const og = ctx.okr3d.obrazGracza();
    if (og?.okret) this._okret(R, u, og, true);
    for (let i = 0; i < L.length; i++) if (L[i] !== og && L[i].okret) this._okret(R, u, L[i], false);
    if (ctx.rozmycieRuchu.bryly.size) for (const f of ctx.rozmycieRuchu.bryly) f(R, ctx, t);
    // przed pierwszą klatką każdego rozpędu: ringi dochodzą do sceny także w biegu
    const czynne = R.czynne();
    if (czynne && !this._bylo) this._znakujSwiat(ctx.Core3D.scene);
    this._bylo = czynne;
  },

  /** Przezroczyste rzeczy nieruchomego świata (odbicia i pola ringu, chmury i powietrze „Halo”) smużą się razem z nim. */
  _znakujSwiat(scena) {
    for (const o of scena?.children || []) if (SWIAT.has(o.name)) o.userData.rozmycieZeSwiatem = true;
  },

  /**
   * Tarcze ciał niebieskich zostają ostre; grunt pod niskim lotem — nie. Cztery największe na niebie z kul gry (Słońce,
   * planety, Planeta 21) i tarcz klatki Core3D (te same planety oraz KSIĘŻYCE, których w kulach nie ma).
   */
  _ciala(R, ctx) {
    const kule = ctx.kule, C = ctx.Core3D, tarcze = C.shaftDiscs, nT = tarcze ? C.shaftDiscCount | 0 : 0;
    this._nNaj = 0;
    for (let i = 0; i < kule.length; i++) this._kandydat(ctx, kule[i].x, -kule[i].y, kule[i].R);
    for (let i = 0; i < nT; i++) {
      const x = tarcze[i * 4], y = tarcze[i * 4 + 1], r = tarcze[i * 4 + 2];
      let znane = false;
      for (let j = 0; j < kule.length && !znane; j++) znane = Math.abs(kule[j].x - x) + Math.abs(-kule[j].y - y) < kule[j].R * 0.5;
      if (!znane) this._kandydat(ctx, x, y, r);
    }
    const N = this._naj;
    for (let j = 0; j < this._nNaj; j++) R.cialo(N[j * 4], N[j * 4 + 1], 0, N[j * 4 + 2] * 1.004 + 100);
  },
  /** Wstawienie ciała (scena) do listy czterech, malejąco po rozmiarze na niebie. */
  _kandydat(ctx, x, y, r) {
    const c = ctx.kam.cam.position, dx = x - c.x, dy = y - c.y, d = Math.sqrt(dx * dx + dy * dy + c.z * c.z), N = this._naj;
    if (d - r < NISKO_CIALO * Math.min(1, r / 1e6)) return;
    const kat = r / d;
    let j = this._nNaj < 4 ? this._nNaj++ : 4;
    if (j === 4 && N[15] >= kat) return;
    if (j === 4) j = 3;
    for (; j > 0 && N[(j - 1) * 4 + 3] < kat; j--) for (let q = 0; q < 4; q++) N[j * 4 + q] = N[(j - 1) * 4 + q];
    N[j * 4] = x; N[j * 4 + 1] = y; N[j * 4 + 2] = r; N[j * 4 + 3] = kat;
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
