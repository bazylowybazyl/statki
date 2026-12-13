// ============================================================
// NOWA GRA (krok 3) — OBRAZ WALKI NA STRONIE: wieże na mocowaniach (`src/3d/okretySzkielet/wieze3D.js`) i efekty broni
// gry (`WeaponFx` — receptury: błysk wylotu, pocisk, trafienie) z migawki walki w lustrze (`fiz.walka`).
//
// WeaponFx wprost (tryb render na wątku strony; worker renderu wróci do strumienia rozkazów — wtedy ten adapter idzie
// do rekordów SHOT / IMPACT): pociski — stałe obiekty puli po serialu (`sync` trzyma na nich stan efektu), pozycja
// dociągnięta na chwilę obrazu (p + v · (czas obrazu − czas kroku)), z wysokością rozgrywki (`z`, `vz`, `z3`), prędkość
// odziedziczona (`ivx`…) — smuga z prędkości względnej. Strzał: `_onShot` z lufą rozwiązaną w rdzeniu (punkt, kurs
// w płaszczyźnie) i nośnikiem = prędkość wylotu na wysokości wylotu. Trafienie: `impact` z nośnikiem `ActiveCarrier`
// (prędkość celu, wysokość punktu), normalna w płaszczyźnie. Układ: gra x = X sceny, y = −Y (`uklad.js`).
// SimClock: krok gry → `advance(DT)` (nośniki efektów jadą z okrętami).
// WIEDZA: błysk i trafienie receptur leżą w płaszczyźnie poziomej na wysokości zdarzenia (receptury 2D) — w wolnej
// kamerze pule rysują się 14–16 j. nad zdarzeniem (warstwy pul); lot pocisku jest w pełni 3D.
// ============================================================
import { WeaponFx } from '../../3d/weapons/weaponFx.js';
import { Core3D } from '../../3d/core3d.js';
import { WARIANT_INSTANCJI } from '../../3d/rozgrzewka.js';
import { ActiveCarrier } from '../../game/carrierVelocity.js';
import { SimClock } from '../../game/simClock.js';
import { MASTER_WEAPONS } from '../../data/weapons.js';
import { WiezeObraz } from '../../3d/okretySzkielet/wieze3D.js';
import { ID_BRONI, ZD_STRZAL, ZD_TRAF } from '../../okrety-szkielet/walka/walka.js';
import { RODZAJ } from '../../okrety-szkielet/walka/bronie.js';
import { wiezeModelu } from '../../okrety-szkielet/walka/gniazda.js';
import { DT } from '../../okrety-szkielet/stale.js';

export class ObrazWalki {
  constructor(ctx) {
    this.ctx = ctx;
    this.wieze = new WiezeObraz(ctx.okr3d.grupa, ctx.okr3d.envMap, 1);
    this.pociski = new Map();       // serial → obiekt pocisku dla WeaponFx (stały między klatkami)
    this.lista = [];
    this.wolne = [];
    this._g2 = [0, 0];
    this._proxy = { x: 0, y: 0, z: 0, vx: 0, vy: 0, angVel: 0, angle: 0 };
    this._b = { vfxKey: '', weaponSize: 'M', type: 'bullet', vx: 0, vy: 0, ivx: 0, ivy: 0, z: 0, owner: null };
    this._hit = { nx: 0, ny: 0, relVx: 0, relVy: 0, kind: 'hull', entity: null };
    this.stat = { strzaly: 0, trafienia: 0, pociski: 0, fx: false };
  }

  async start() {
    await this.wieze.przygotuj();
    this.wieze.zglosRozgrzewke();
    try { WeaponFx.ensure(); this.stat.fx = !!WeaponFx.available; } catch (e) { this.ctx.zglos?.(`WeaponFx: ${e?.stack || e}`); }
    // pule efektów broni także w wolnej kamerze (perspektywa — inny typ kamery w kluczu pipeline'u)
    const siatki = () => {
      const s = [];
      for (const k of ['projectiles', 'trails', 'beams']) { const o = WeaponFx[k]; if (o && o.mesh) s.push(o.mesh); }
      for (const m of WeaponFx.gpu?.meshes || []) if (m !== WeaponFx.gpu.distMesh) s.push(m);
      return s;
    };
    Core3D.warmup.add({ name: 'efekty broni (wolna kamera)', objects: siatki, phase: 'loading', variant: WARIANT_INSTANCJI, ortho: false });
  }

  _gra(px, py, out) { const u = this.ctx.u; out[0] = u.X + px; out[1] = -(u.Y + py); return out; }

  /** Po każdym kroku fizyki: zegar nośników, zdarzenia kroku (strzały → błysk, trafienia → wybuch i iskry). */
  poKroku() {
    SimClock.advance(DT);
    const W = this.ctx.fiz.walka, zd = W?.zd;
    if (!zd) return;
    if (!WeaponFx.available) { W.zd = null; return; }
    const g = this._g2;
    const S = zd.strzaly;
    for (let k = 0; k < zd.nStrzalow; k++) {
      const o = k * ZD_STRZAL, id = ID_BRONI[S[o + 9]];
      if (!id) continue;
      this._gra(S[o], S[o + 1], g);
      const dx = S[o + 3], dy = -S[o + 4];
      const p = this._proxy;
      p.x = g[0]; p.y = g[1]; p.z = S[o + 2]; p.vx = S[o + 6]; p.vy = -S[o + 7]; p.angle = Math.atan2(dy, dx);
      // skala błysku = skala modelu wieży (Yamato L Atlasa 0,62 — receptura gry jest pod wieżę gry)
      const okS = this.ctx.fiz.okrety.find((q) => q.id === S[o + 10]);
      const skala = okS ? (wiezeModelu(okS.d)[S[o + 11]]?.skala || 1) : 1;
      try { WeaponFx._onShot({ weaponId: id, x: g[0], y: g[1], dirX: dx, dirY: dy, shooter: null }, { x: g[0], y: g[1], angle: p.angle, scale: skala, entity: p }); } catch { /* brak receptury */ }
      this.stat.strzaly++;
    }
    const T = zd.trafienia;
    for (let k = 0; k < zd.nTrafien; k++) {
      const o = k * ZD_TRAF, id = ID_BRONI[T[o + 9]];
      if (!id) continue;
      this._gra(T[o], T[o + 1], g);
      const b = this._b, h = this._hit, def = MASTER_WEAPONS[id] || {};
      b.vfxKey = id; b.weaponSize = def.size || 'M'; b.type = T[o + 12] === RODZAJ.RAKIETA ? 'rocket' : 'bullet';
      b.vx = T[o + 6]; b.vy = -T[o + 7]; b.ivx = T[o + 6]; b.ivy = -T[o + 7]; b.z = T[o + 2];
      h.nx = T[o + 3]; h.ny = -T[o + 4]; h.relVx = 0; h.relVy = 0; h.kind = T[o + 10] >= 0 ? 'hull' : 'space';
      ActiveCarrier.set({ vx: T[o + 6], vy: -T[o + 7], t0: SimClock.sim, clock: 0, z: T[o + 2] });
      try { WeaponFx.impact(b, g[0], g[1], 1, h); } catch { /* receptura */ }
      ActiveCarrier.clear();
      // iskry fizyczne trafienia (obraz okrętów — snop z normalnej)
      if (T[o + 10] >= 0) {
        const ok = this.ctx.fiz.okrety.find((q) => q.id === T[o + 10]);
        if (ok) {
          const ciezka = T[o + 12] === RODZAJ.RAKIETA ? 'rakieta' : (def.baseDamage || 0) >= 150 ? 'ciezka' : 'lekka';
          this.ctx.okr3d.iskryStrzalu({ traf: true, okret: ok, swiat: [T[o], T[o + 1], T[o + 2]], nSw: [T[o + 3], T[o + 4], T[o + 5]] }, ciezka);
        }
      }
      this.stat.trafienia++;
    }
    W.zd = null;
  }

  /** Przed renderem: wieże (rama obrazu tej klatki), pociski do WeaponFx na chwilę obrazu. */
  przedRenderem(czasObrazu, alpha) {
    const ctx = this.ctx, fiz = ctx.fiz, okr = ctx.okr3d;
    this.wieze.klatka(fiz, (ok) => okr.obrazOkretu(ok), czasObrazu, alpha);
    if (!WeaponFx.available) return;
    const W = fiz.walka, n = W.n, dtO = czasObrazu - fiz.czas, L = this.lista, g = this._g2;
    L.length = 0;
    for (let i = 0; i < n; i++) {
      const s = W.serial[i];
      let b = this.pociski.get(s);
      if (!b) {
        b = this.wolne.pop() || {};
        const id = ID_BRONI[W.bron[i]], def = MASTER_WEAPONS[id] || {};
        b.vfxKey = id; b.weaponSize = def.size || 'M'; b.type = W.rodzaj[i] === RODZAJ.RAKIETA ? 'rocket' : 'bullet';
        b.z3 = true; b.clock = 0; b.life = 1; b.__fx = null; b.owner = null; b.serial = s;
        this.pociski.set(s, b);
      }
      b.__zyje = true;
      const x = W.px[i] + W.vx[i] * dtO, y = W.py[i] + W.vy[i] * dtO, z = W.pz[i] + W.vz[i] * dtO;
      this._gra(x, y, g);
      b.x = g[0]; b.y = g[1]; b.z = z;
      b.vx = W.vx[i]; b.vy = -W.vy[i]; b.vz = W.vz[i];
      b.ivx = W.ivx[i]; b.ivy = -W.ivy[i]; b.ivz = W.ivz[i];
      b.age = W.wiek[i] + Math.max(0, dtO); b.life = 1;
      L.push(b);
    }
    for (const [s, b] of this.pociski) { if (b.__zyje) { b.__zyje = false; continue; } this.pociski.delete(s); b.life = 0; this.wolne.push(b); }
    this.stat.pociski = L.length;
    try { WeaponFx.sync(L); } catch (e) { ctx.zglos?.(`WeaponFx.sync: ${e?.stack || e}`); }
  }
}
