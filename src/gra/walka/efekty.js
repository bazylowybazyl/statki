// ============================================================
// NOWA GRA (krok 3) — OBRAZ WALKI NA STRONIE: wieże na mocowaniach (`src/3d/okretySzkielet/wieze3D.js`) i efekty broni
// gry (`WeaponFx` — receptury: błysk wylotu, pocisk, trafienie) z migawki walki w lustrze (`fiz.walka`).
//
// WeaponFx wprost (tryb render na wątku strony; worker renderu wróci do strumienia rozkazów — wtedy ten adapter idzie
// do rekordów SHOT / IMPACT): pociski — stałe obiekty puli po serialu (`sync` trzyma na nich stan efektu), pozycja
// dociągnięta na chwilę obrazu (p + v · (czas obrazu − czas kroku)), z wysokością rozgrywki (`z`, `vz`, `z3`), prędkość
// odziedziczona (`ivx`…) — smuga z prędkości względnej. Strzał: `_onShot` z lufą rozwiązaną w rdzeniu (punkt, kurs
// w płaszczyźnie) i nośnikiem = prędkość wylotu na wysokości wylotu. Trafienie: `impact` z nośnikiem `ActiveCarrier`
// (prędkość celu, wysokość punktu), normalna w płaszczyźnie. Układ: przeliczenia fizyka → gra tylko przez `uklad.js`.
// JEDNA KAMERA (perspektywa, decyzja użytkownika 12-13): pule rysują się na z warstwy + z podanej (pociski
// `PROJECTILE_LAYER_Z`, błyski i trafienia `FX_LAYER_Z`; przesunięcie warstw `tiltLayerShift` działało tylko w dawnej
// kamerze ortho) — adapter podaje z ZDARZENIA minus warstwę, więc obraz leży na prawdziwej wysokości.
// SimClock (zegar nośników) przesuwa powłoka raz na krok fizyki (`start.js`).
// WIEDZA: błysk i wybuch receptur leżą w płaszczyźnie poziomej (receptury 2D); lot pocisku jest w pełni 3D.
// ODSTĘPSTWO (przyjęte przez sesję prowadzącą do czasu workera renderu): moduł strony woła `WeaponFx` wprost zamiast
// rekordów strumienia rozkazów (SHOT / IMPACT).
// ============================================================
import { WeaponFx } from '../../3d/weapons/weaponFx.js';
import { FX_LAYER_Z } from '../../3d/weapons/gpuFx.js';
import { PROJECTILE_LAYER_Z } from '../../3d/weapons/projectiles.js';
import { Core3D } from '../../3d/core3d.js';
import { WARIANT_INSTANCJI } from '../../3d/rozgrzewka.js';
import { ActiveCarrier } from '../../game/carrierVelocity.js';
import { SimClock } from '../../game/simClock.js';
import { MASTER_WEAPONS } from '../../data/weapons.js';
import { WiezeObraz } from '../../3d/okretySzkielet/wieze3D.js';
import { ID_BRONI, ZD_STRZAL, ZD_TRAF } from '../../okrety-szkielet/walka/walka.js';
import { RODZAJ } from '../../okrety-szkielet/walka/bronie.js';
import { wiezeModelu } from '../../okrety-szkielet/walka/gniazda.js';
import { FIGHTER_SQUADRON_DEFS } from '../../data/fighterSquadrons.js';

/**
 * OBRAZ BRONI MASZYN (myśliwce — strzały bez okrętu, rdzeń `mysliwce/`): dziesiątki maszyn strzelają seriami, a wieże okrętów
 * mają mieć cały budżet pełnych błysków i trafień `WeaponFx` (48 na klatkę). `tanio` (narzędzia: A/B w jednym przebiegu):
 * działka — pełny błysk i trafienie co `pelnyCo`-ty strzał / trafienie, reszta tani błysk (jeden GLOW, bez świateł i budżetu);
 * laser — impuls bez błysku wylotu (receptura dokładała światło siatki na KAŻDY impuls); iskry fizyczne trafień działek co
 * `iskryCo`-te, rakiet i torped ≤ `iskryRakiety` (snop okrętowy — 160).
 */
export const EFEKTY_MASZYN = { tanio: true, pelnyCo: 4, iskryCo: 4, iskryRakiety: 30 };
const MASZ = Object.freeze({ DZIALKO: 1, LASER: 2, RAKIETA: 3, BOMBA: 4 });

/** Broń maszyn po id puli walki → rodzaj (`MASZ`), 0 — broń okrętów. */
function rodzajeBroniMaszyn() {
  const t = new Uint8Array(ID_BRONI.length);
  for (const d of Object.values(FIGHTER_SQUADRON_DEFS)) {
    const g = ID_BRONI.indexOf(d.weaponId);
    if (g >= 0) t[g] = MASTER_WEAPONS[d.weaponId]?.category === 'beam' ? MASZ.LASER : MASZ.DZIALKO;
    const r = ID_BRONI.indexOf(d.missileId);
    if (r >= 0) t[r] = MASTER_WEAPONS[d.missileId]?.category === 'bomb' ? MASZ.BOMBA : MASZ.RAKIETA;
  }
  return t;
}
import { fizykaNaGre, predkoscNaGre } from '../uklad.js';

export class ObrazWalki {
  constructor(ctx) {
    this.ctx = ctx;
    this.wieze = new WiezeObraz(ctx.okr3d.grupa, ctx.okr3d.envMap, 1, ctx.okr3d.envMapNowy);
    // wygląd kadłuba (przełącznik „Kadłub” — `src/gra/swiatlo/`): wieże za płytami
    this.wieze.ustawWyglad(ctx.okr3d.zasoby.nowy);
    ctx.okr3d.naZmianeWygladu.push((nowy) => this.wieze.ustawWyglad(nowy));
    this.pociski = new Map();       // serial → obiekt pocisku dla WeaponFx (stały między klatkami)
    this.lista = [];
    this.wolne = [];
    this._g2 = [0, 0]; this._v2 = [0, 0]; this._n2 = [0, 0];
    // ostatni obsłużony pakiet zdarzeń (`walka.zd` — nowy obiekt na każdy pakiet migawki): każdy pakiet raz, bez
    // zerowania `walka.zd` — inne moduły (obraz tarcz) czytają te same zdarzenia niezależnie od kolejności w `MODULY_GRY`
    this._ostZd = null;
    this._iskra = { traf: true, okret: null, swiat: [0, 0, 0], nSw: [0, 0, 0] };
    this._martwe = (b, s) => { if (b.__zyje) { b.__zyje = false; return; } this.pociski.delete(s); b.life = 0; this.wolne.push(b); };
    this._obrazOkretu = (ok) => this.ctx.okr3d.obrazOkretu(ok);
    this._proxy = { x: 0, y: 0, z: 0, vx: 0, vy: 0, angVel: 0, angle: 0 };
    this._b = { vfxKey: '', weaponSize: 'M', type: 'bullet', vx: 0, vy: 0, ivx: 0, ivy: 0, z: 0, owner: null };
    this._hit = { nx: 0, ny: 0, relVx: 0, relVy: 0, kind: 'hull', entity: null };
    this.stat = { strzaly: 0, trafienia: 0, pociski: 0, fx: false, maszynyTanie: 0, maszynyBezBlysku: 0 };
    this.trafWg = new Map();                                  // id trafionego okrętu (−1 — przestrzeń) → liczba trafień (narzędzia)
    this._biBomby = ID_BRONI.indexOf('fighter_bomb');        // bomby lotnicze maszyn: obraz w partii bomb obrazu myśliwców
    this._rm = rodzajeBroniMaszyn();
    this._nStrzM = 0; this._nTrafM = 0; this._nIskM = 0;
    this._nos = { vx: 0, vy: 0, t0: 0, clock: 0, z: 0 };     // nośnik efektu (ActiveCarrier kopiuje pola)
  }

  async start() {
    await this.wieze.przygotuj();
    this.wieze.zglosRozgrzewke();
    try { WeaponFx.ensure(); this.stat.fx = !!WeaponFx.available; } catch (e) { this.ctx.zglos?.(`WeaponFx: ${e?.stack || e}`); }
    // pule efektów broni w kamerze gry (perspektywa — `ortho: false`; krok `weapons` rozgrzewa passem ortho)
    const siatki = () => {
      const s = [];
      for (const k of ['projectiles', 'trails', 'beams']) { const o = WeaponFx[k]; if (o && o.mesh) s.push(o.mesh); }
      for (const m of WeaponFx.gpu?.meshes || []) if (m !== WeaponFx.gpu.distMesh) s.push(m);
      return s;
    };
    Core3D.warmup.add({ name: 'efekty broni (kamera 3D)', objects: siatki, phase: 'loading', variant: WARIANT_INSTANCJI, ortho: false });
  }

  _gra(px, py, out) { return fizykaNaGre(this.ctx.u, px, py, out); }

  /**
   * Liczniki WeaponFx (narzędzia): błyski, trafienia (pełne i tanie), pociski i kadr efektów Core3D (układ gry —
   * pociski, błyski i trafienia poza nim się nie rysują; kamera gry: wokół celu kamery, `fxFrame.js`).
   */
  fxStats() {
    const f = WeaponFx.stats, v = Core3D.fx?.view, o = Core3D.fx?.origin;
    return { shots: f.shots, muzzles: f.muzzles, cheapMuzzles: f.cheapMuzzles, impacts: f.impacts, cheapImpacts: f.cheapImpacts, bullets: f.bullets, bulletsDrawn: f.bulletsDrawn,
      kadr: v ? [v.x0, v.y0, v.x1, v.y1].map((x) => Math.round(x)) : null, poczatek: o ? [Math.round(o.x), Math.round(o.y)] : null,
      kadrSwiatel: Core3D.fx?.lightView ? ['x0', 'y0', 'x1', 'y1'].map((k) => Math.round(Core3D.fx.lightView[k])) : null, swiatla: Core3D.fx?.stats?.lights ?? null,
      trafieniaOkretow: Object.fromEntries(this.trafWg) };
  }

  /** Po każdym kroku fizyki: zdarzenia kroku (strzały → błysk, trafienia → wybuch i iskry). */
  poKroku() {
    const W = this.ctx.fiz.walka, zd = W?.zd;
    if (!zd || zd === this._ostZd) return;
    this._ostZd = zd;
    if (!WeaponFx.available) return;
    const g = this._g2;
    const S = zd.strzaly;
    for (let k = 0; k < zd.nStrzalow; k++) {
      const o = k * ZD_STRZAL, id = ID_BRONI[S[o + 9]];
      if (!id) continue;
      this._gra(S[o], S[o + 1], g);
      const kd = predkoscNaGre(S[o + 3], S[o + 4], this._n2), dx = kd[0], dy = kd[1];
      const v = predkoscNaGre(S[o + 6], S[o + 7], this._v2);
      const p = this._proxy;
      p.x = g[0]; p.y = g[1]; p.z = S[o + 2] - FX_LAYER_Z; p.vx = v[0]; p.vy = v[1]; p.angle = Math.atan2(dy, dx);
      const okId = S[o + 10], rm = this._rm[S[o + 9]];
      if (okId < 0 && rm && EFEKTY_MASZYN.tanio) {
        // maszyna: laser bez błysku (i bez światła siatki), działko — pełny błysk co n-ty, reszta tani
        if (rm === MASZ.LASER) { this.stat.maszynyBezBlysku++; this.stat.strzaly++; continue; }
        if (rm === MASZ.DZIALKO && (this._nStrzM++ % EFEKTY_MASZYN.pelnyCo) !== 0) {
          const N = this._nos; N.vx = v[0]; N.vy = v[1]; N.t0 = SimClock.sim; N.z = p.z;
          ActiveCarrier.set(N);
          WeaponFx.cheapMuzzleAt(id, g[0], g[1], p.angle, 1);
          ActiveCarrier.clear();
          this.stat.maszynyTanie++; this.stat.strzaly++;
          continue;
        }
      }
      // skala błysku = skala modelu wieży (Yamato L Atlasa 0,62 — receptura gry jest pod wieżę gry); strzał bez okrętu
      // (maszyny, okręt −1) — bez szukania okrętu
      const okS = okId >= 0 ? this.ctx.fiz.okrety.find((q) => q.id === okId) : null;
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
      const v = predkoscNaGre(T[o + 6], T[o + 7], this._v2), nn = predkoscNaGre(T[o + 3], T[o + 4], this._n2);
      b.vx = v[0]; b.vy = v[1]; b.ivx = v[0]; b.ivy = v[1]; b.z = T[o + 2] - PROJECTILE_LAYER_Z;
      h.nx = nn[0]; h.ny = nn[1]; h.relVx = 0; h.relVy = 0; h.kind = T[o + 10] >= 0 ? 'hull' : 'space';
      const N = this._nos; N.vx = v[0]; N.vy = v[1]; N.t0 = SimClock.sim; N.z = T[o + 2] - FX_LAYER_Z;
      ActiveCarrier.set(N);
      const rm = EFEKTY_MASZYN.tanio ? this._rm[T[o + 9]] : 0;
      // działko maszyny: pełne trafienie co n-te (budżet klatki zostaje wieżom), reszta tani błysk
      const tanie = rm === MASZ.DZIALKO && (this._nTrafM++ % EFEKTY_MASZYN.pelnyCo) !== 0;
      // bomba lotnicza maszyn (`mysliwce/`): cięższy wybuch bomby (receptura gry), nie trafienie pocisku
      try {
        if (def.category === 'bomb') WeaponFx.bombBlast(g[0], g[1], (def.impactScale || 1), null);
        else if (tanie) { WeaponFx.cheapImpactAt(b, g[0], g[1], 1); this.stat.maszynyTanie++; }
        else WeaponFx.impact(b, g[0], g[1], 1, h);
      } catch { /* receptura */ }
      ActiveCarrier.clear();
      // iskry fizyczne trafienia (obraz okrętów — snop z normalnej); maszyny: działka i laser co n-te, rakiety ≤ sufit
      const iskry = T[o + 10] >= 0 && (!(rm === MASZ.DZIALKO || rm === MASZ.LASER) || (this._nIskM++ % EFEKTY_MASZYN.iskryCo) === 0);
      if (iskry) {
        const ok = this.ctx.fiz.okrety.find((q) => q.id === T[o + 10]);
        if (ok) {
          const ciezka = T[o + 12] === RODZAJ.RAKIETA ? 'rakieta' : (def.baseDamage || 0) >= 150 ? 'ciezka' : 'lekka';
          const I = this._iskra;
          I.okret = ok; I.swiat[0] = T[o]; I.swiat[1] = T[o + 1]; I.swiat[2] = T[o + 2]; I.nSw[0] = T[o + 3]; I.nSw[1] = T[o + 4]; I.nSw[2] = T[o + 5];
          this.ctx.okr3d.iskryStrzalu(I, ciezka, rm === MASZ.RAKIETA || rm === MASZ.BOMBA ? EFEKTY_MASZYN.iskryRakiety : Infinity);
        }
      }
      this.stat.trafienia++;
      this.trafWg.set(T[o + 10], (this.trafWg.get(T[o + 10]) || 0) + 1);
    }
  }

  /** Przed renderem: wieże (rama obrazu tej klatki), pociski do WeaponFx na chwilę obrazu. */
  przedRenderem(czasObrazu, alpha) {
    const ctx = this.ctx, fiz = ctx.fiz;
    this.wieze.klatka(fiz, this._obrazOkretu, czasObrazu, alpha);
    if (!WeaponFx.available) return;
    const W = fiz.walka, n = W.n, dtO = czasObrazu - fiz.czas, L = this.lista, g = this._g2;
    L.length = 0;
    for (let i = 0; i < n; i++) {
      if (W.bron[i] === this._biBomby) continue;      // bomby lotnicze maszyn rysuje obraz myśliwców (partia bomb)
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
      b.x = g[0]; b.y = g[1]; b.z = z - PROJECTILE_LAYER_Z;
      const v = predkoscNaGre(W.vx[i], W.vy[i], this._v2); b.vx = v[0]; b.vy = v[1]; b.vz = W.vz[i];
      const iv = predkoscNaGre(W.ivx[i], W.ivy[i], this._v2); b.ivx = iv[0]; b.ivy = iv[1]; b.ivz = W.ivz[i];
      b.age = W.wiek[i] + Math.max(0, dtO); b.life = 1;
      L.push(b);
    }
    this.pociski.forEach(this._martwe);
    this.stat.pociski = L.length;
    try { WeaponFx.sync(L); } catch (e) { ctx.zglos?.(`WeaponFx.sync: ${e?.stack || e}`); }
  }
}
