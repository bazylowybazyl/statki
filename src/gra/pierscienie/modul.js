// ============================================================
// NOWA GRA — MODUŁ PIERŚCIENI (reguła `pierscienie`). Klej strony: pierścienie z mapy układu → obraz (`Pierscienie3D`)
// i rdzeń fizyki (`F.pierscienie`), rozbite bryły z lustra → obraz, start nad dyskiem z F2 „Lot planetarny”.
// Hak narzędzi `window.__gra.pierscienie`: lista(), stan(), tune, start(), punkt(id, r, kat, h) → miejsce w scenie.
// ============================================================
import { Pierscienie3D } from '../../3d/pierscienie/pierscienie3D.js';
import { kluczKomorki } from '../../game/pierscienie/bryly.js';
import { doDysku, zDysku } from '../../game/pierscienie/uklad.js';
import { przelaczTryb } from '../kamera.js';
import { miejsceNadPierscieniami } from './starty.js';

export const modulPierscieni = {
  nazwa: 'pierscienie',
  lista: [], _wersja: 0, _wersjaLustra: -1, _zbite: null,

  async start(ctx) {
    this.ctx = ctx;
    this.lista = ctx.uklad.planets.map((p) => p.pierscienie).filter(Boolean);
    if (!this.lista.length) return;
    Pierscienie3D.init(this.lista, ctx.sw?.belt);
    // rdzeń liczy wokół początku fizyki
    ctx.F.pierscienie?.ustaw(this.lista.map((P) => ({ ...P, x: P.x - ctx.u.X, y: P.y - ctx.u.Y })));
    if (ctx.uklad.startPrzestrzen) this.ustawStart(ctx);
  },

  ustawStart(ctx) {
    const s = ctx.uklad.startPrzestrzen, P = this.lista.find((q) => q.id === s.cialo), k = ctx.kam;
    if (!P) return;
    const m = miejsceNadPierscieniami(P, s);
    ctx.F.ustawGracza(m.x - ctx.u.X, m.y - ctx.u.Y, m.z, m.yaw);
    przelaczTryb(k, 'wolna');
    k.kat = k.katCel = s.kat; k.az = k.azCel = m.az;
    k.zoom = k.zoomCel = Math.min(k.zoomMaxWolna, ctx.okno.H / s.pole);
    for (let q = 0; q < 3; q++) k.przes[q] = k.przesCel[q] = k.ofs[q] = 0;
  },

  akcja(id, ctx) {
    if (id !== 'scena.reset' || !ctx.uklad.startPrzestrzen || !this.lista.length) return false;
    ctx.F.reset();
    this.ustawStart(ctx);
    return true;
  },

  przedRenderem(ctx, t) {
    if (!this.lista.length || !t.cam?.position) return;
    const l = ctx.fiz?.pierscienie;
    if (l && l.wersja !== this._wersjaLustra) {
      // klucz rdzenia „pierścień:klasa,i,j,numer” → komórka obrazu (bryły rysują się tylko przy najbliższej planecie)
      this._wersjaLustra = l.wersja; this._wersja++;
      this._zbite = new Map();
      for (const kl of l.zbite) {
        const [, reszta] = kl.split(':'), [k, i, j, m] = reszta.split(',').map(Number), q = kluczKomorki(k, i, j);
        if (!this._zbite.has(q)) this._zbite.set(q, new Set());
        this._zbite.get(q).add(m);
      }
    }
    Pierscienie3D.klatka(t.cam, t.dtGry, this._zbite, this._wersja);
  },

  hak(ctx) {
    return {
      lista: () => this.lista, stan: () => Pierscienie3D.stan(), tune: Pierscienie3D.tune, start: () => this.ustawStart(ctx),
      obraz: Pierscienie3D,
      punkt: (id, r, kat, h) => { const P = this.lista.find((q) => q.id === id), a = kat * Math.PI / 180; return zDysku(P, r * P.R * Math.cos(a), r * P.R * Math.sin(a), h, [0, 0, 0]); },
      gdzie: (id) => { const P = this.lista.find((q) => q.id === id), g = ctx.fiz.gracz.model.bodies[0].pos, d = doDysku(P, g.x + ctx.u.X, g.y + ctx.u.Y, g.z, [0, 0, 0]); return { r: Math.hypot(d[0], d[1]) / P.R, h: d[2] }; }
    };
  }
};
