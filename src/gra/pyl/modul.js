// ============================================================
// NOWA GRA — MODUŁ PYŁU KOSMICZNEGO (wrażenie prędkości przy nieruchomym niebie). Kontrakt haków: `src/gra/moduly.js`;
// reguła obszaru `.claude/rules/pyl-kosmiczny.md`, § „Nowa gra: pył 3D”.
//
// KLEJ STRONY: kamera tej klatki (`t.cam` — oko w scenie, odległość od celu) i prędkość okrętu gracza z lustra fizyki
// (`ctx.fiz`, układ fizyki = osie sceny) → `PylSwiata3D.klatka` (obraz: `src/3d/dust/pylSwiata3D.js`). Widoczność
// liczy `stanPylu.js` (przełącznik, skok warp). Obraz i logika pyłu nie czytają stanu gry same.
// PRZEŁĄCZNIKI W GRZE: „Pył kosmiczny” (włączony / wyłączony) i „Pył kosmiczny: gęstość” (rzadki / średni / gęsty) —
// rejestr `ctx.przelaczniki` (panel F2), gdy powłoka go podaje; bez rejestru działają wartości `PYL_DOMYSLNIE`.
// Hak narzędzi `window.__gra.pyl`: stan(), ustaw({ wlaczony, gestosc, odRazu }), wKadrze(), krokTestowy(), strojenie.
// ============================================================
import { PylSwiata3D } from '../../3d/dust/pylSwiata3D.js';
import { PYL_SWIATA_TUNE, GESTOSCI_PYLU, ulamekGestosci } from '../../3d/dust/pylSwiata.js';
import { PYL_DOMYSLNIE, PRZELACZNIK_PYLU, PRZELACZNIK_GESTOSCI_PYLU, celWidocznosci, krokWidocznosci, pylNadOlbrzymem } from './stanPylu.js';

export const modulPylu = {
  nazwa: 'pyl',
  wlaczony: PYL_DOMYSLNIE.wlaczony,
  gestosc: PYL_DOMYSLNIE.gestosc,
  vis: 0,
  _stan: { camX: 0, camY: 0, camZ: 0, odleglosc: 8000, velX: 0, velY: 0, velZ: 0, widocznosc: 0, gestosc: 0.5, dt: 0 },

  async start(ctx) {
    this.ctx = ctx;
    this.wlaczony = PYL_DOMYSLNIE.wlaczony;
    this.gestosc = PYL_DOMYSLNIE.gestosc;
    this.vis = 0;
    // przełączniki w grze (rejestr powłoki — panel F2): wartość startowa i zmiana na żywo
    const R = ctx.przelaczniki;
    this.rejestr = R && typeof R.dodaj === 'function' ? R : null;
    if (this.rejestr) {
      try {
        const wl = (v) => { this.wlaczony = v === 'wlaczony'; };
        const ge = (v) => { if (GESTOSCI_PYLU.includes(v)) this.gestosc = v; };
        wl(R.ma?.(PRZELACZNIK_PYLU.id) ? R.wartosc(PRZELACZNIK_PYLU.id) : R.dodaj({ ...PRZELACZNIK_PYLU, przyZmianie: wl }));
        ge(R.ma?.(PRZELACZNIK_GESTOSCI_PYLU.id) ? R.wartosc(PRZELACZNIK_GESTOSCI_PYLU.id) : R.dodaj({ ...PRZELACZNIK_GESTOSCI_PYLU, przyZmianie: ge }));
      } catch (e) { ctx.zglos?.(`pył: przełączniki — ${e?.stack || e}`); }
    }
    if (!PylSwiata3D.init()) ctx.zglos?.('pył: obraz nie wstał (Core3D bez sceny)');
  },

  /** Widoczność docelowa tej klatki (przełącznik × napęd). */
  _cel() {
    if (!this.wlaczony || this.ctx.tor?.podDachem()) return 0;     // w tunelu toru pyłu nie ma: smugi wyglądały jak rysy na ścianach
    const ctx = this.ctx, b = ctx.fiz?.gracz?.model.bodies[0];
    const v = b ? Math.sqrt(b.vel.x * b.vel.x + b.vel.y * b.vel.y + b.vel.z * b.vel.z) : 0;
    // na torze szybkiego ruchu 90 km/s to dalej jazda, nie rampa skoku: pył zostaje
    return celWidocznosci(PYL_SWIATA_TUNE, ctx.fiz?.napedStan || null, ctx.fiz?.torStan?.trzyma ? 0 : v, ctx.uklad?.skalaOrbit || 1) * pylNadOlbrzymem(ctx.fiz?.atmosfera);
  },

  przedRenderem(ctx, t) {
    const cam = t.cam;
    if (!cam || !cam.position) return;
    this.vis = krokWidocznosci(this.vis, this._cel(), t.dtK, PYL_SWIATA_TUNE.visTau);
    const b = ctx.fiz?.gracz?.model.bodies[0];
    const s = this._stan;
    s.camX = cam.position.x; s.camY = cam.position.y; s.camZ = cam.position.z;
    s.odleglosc = cam.odleglosc;
    // prędkość okrętu: układ fizyki = osie sceny (scena = początek + fizyka)
    s.velX = b ? b.vel.x : 0; s.velY = b ? b.vel.y : 0; s.velZ = b ? b.vel.z : 0;
    // Oko na gruncie jest nieruchome. Smugi z prędkości okrętu
    // przejeżdżały przez ślad w chmurach mimo postoju kamery.
    s.widocznosc = ctx.lot21?.obserwator?.aktywny ? 0 : this.vis;
    s.gestosc = ulamekGestosci(PYL_SWIATA_TUNE, this.gestosc);
    s.dt = t.dtGry;
    PylSwiata3D.klatka(s);
  },

  hak(ctx) {
    const m = this;
    return {
      stan: () => ({ wlaczony: m.wlaczony, gestosc: m.gestosc, widocznosc: +m.vis.toFixed(4), przelaczniki: !!m.rejestr, ...PylSwiata3D.stats }),
      /** Wybór jak z panelu przełączników; `odRazu` — widoczność bez wygładzania (zrzuty A/B narzędzi). */
      ustaw(o = {}) {
        if (o.wlaczony !== undefined) {
          const v = o.wlaczony ? 'wlaczony' : 'wylaczony';
          if (m.rejestr?.ma?.(PRZELACZNIK_PYLU.id)) m.rejestr.ustaw(PRZELACZNIK_PYLU.id, v); else m.wlaczony = !!o.wlaczony;
        }
        if (o.gestosc !== undefined && GESTOSCI_PYLU.includes(o.gestosc)) {
          if (m.rejestr?.ma?.(PRZELACZNIK_GESTOSCI_PYLU.id)) m.rejestr.ustaw(PRZELACZNIK_GESTOSCI_PYLU.id, o.gestosc); else m.gestosc = o.gestosc;
        }
        if (o.odRazu) m.vis = m._cel();
        return { wlaczony: m.wlaczony, gestosc: m.gestosc, widocznosc: m.vis };
      },
      /** Drobiny w kadrze ostatniej klatki (lustro CPU): liczba, średnia i największa długość smugi [px bufora]. */
      wKadrze: () => PylSwiata3D.wKadrze(ctx.kam.cam),
      /** Jeden przebieg kleju i kroku efektów na kamerze ostatniej klatki (narzędzia: koszt CPU w pętli). */
      krokTestowy() { m.przedRenderem(ctx, { cam: ctx.kam.cam, dtK: 0, dtGry: 0 }); PylSwiata3D._krok(); },
      strojenie: PYL_SWIATA_TUNE,
      przebuduj: () => PylSwiata3D.przebuduj()
    };
  }
};
