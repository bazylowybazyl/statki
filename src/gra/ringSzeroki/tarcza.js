// KLEJ TARCZY RINGU: okręty z lustra fizyki → przeloty przez błonę → fale na obrazie. Czas gry, więc pauza zatrzymuje też falę.
import { tarczaRingu } from '../../game/ringSzeroki/tarczaRingu.js';
import { utworzFaleTarczy } from '../../3d/ringSzeroki/konstrukcjaTarcza.js';

/** `naPrzelot(s)` — okręt przeszedł przez błonę na drodze `s` [m]. */
export function wepnijTarcze(ctx, k, srodek, naPrzelot = null) {
  const C = ctx.Core3D, T = tarczaRingu(k), F = utworzFaleTarczy(); let gotowe = false; for (const m of F.siatki) C.scene.add(m);
  const po = () => { gotowe = true; }; C.warmup.add({ name: 'tarcza ringu: fala (DIST)', objects: () => [F.siatki[0]], phase: 'loading', ortho: false }).promise.then(po, po);
  C.addFxStep({ name: 'tarcza ringu', update: () => { if (F.czynna) C.setDistortLayerActive(true); } });
  return { T, F,
    klatka(t) {
      const L = ctx.fiz.okrety, u = ctx.u; T.wyzeruj();
      if (t.dtGry > 0) for (let i = 0; i < L.length; i++) { const b = L[i].model.bodies[0]; if (!b.dead) T.sledz(L[i], u.X + b.pos.x - srodek.x, u.Y + b.pos.y - srodek.y, b.pos.z, b.radius || 200); }
      for (let i = 0; i < T.ile; i++) { const e = T.kolejka[i], a = k.kat - e.s / k.r, c = Math.cos(a), s = Math.sin(a); F.start(srodek.x + (k.r + e.b) * c, srodek.y + (k.r + e.b) * s, e.z, c * e.nb + s * e.ns, s * e.nb - c * e.ns, e.nz, e.promien); naPrzelot?.(e.s); }
      F.klatka(t.dtGry, t.cam.position, C.height || 1080, gotowe);
    } };
}
