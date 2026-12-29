// ============================================================
// NOWA GRA (krok 3) — OBRAZ WALKI NA STRONIE: wieże na mocowaniach (`src/3d/okretySzkielet/wieze3D.js`) i efekty broni
// gry (`WeaponFx` — receptury: błysk wylotu, pocisk, trafienie) z migawki walki w lustrze (`fiz.walka`).
//
// WeaponFx wprost (tryb render na wątku strony; worker renderu wróci do strumienia rozkazów — wtedy ten adapter idzie
// do rekordów SHOT / IMPACT): pociski — stałe obiekty puli po serialu (`sync` trzyma na nich stan efektu), pozycja
// dociągnięta na chwilę obrazu (p + v · (czas obrazu − czas kroku)), z wysokością rozgrywki (`z`, `vz`, `z3`), prędkość
// odziedziczona (`ivx`…) — smuga z prędkości względnej. Strzał: `_onShot` z lufą rozwiązaną w rdzeniu (punkt, kurs
// 3D) i nośnikiem = prędkość wylotu na wysokości wylotu. Trafienie: `impact` z nośnikiem `ActiveCarrier`
// (prędkość celu, wysokość punktu) i normalną 3D. Układ: przeliczenia fizyka → gra tylko przez `uklad.js`.
// JEDNA KAMERA (perspektywa, decyzja użytkownika 12-13): pule rysują się na z warstwy + z podanej (pociski
// `PROJECTILE_LAYER_Z`, błyski i trafienia `FX_LAYER_Z`; przesunięcie warstw `tiltLayerShift` działało tylko w dawnej
// kamerze ortho) — adapter podaje z ZDARZENIA minus warstwę, więc obraz leży na prawdziwej wysokości.
// SimClock (zegar nośników) przesuwa powłoka raz na krok fizyki (`start.js`).
// Tempest, Yamato, CIWS i działa Iron Skulla korzystają z partii Dziala3D, pozostałe receptury z pul WeaponFx.
// Działa ciężkie (Yamato, Valkyrie, Deimos, Grot, Rozpruwacz) mają w tej partii własny moduł `DzialaCiezkie`: ślad po
// pocisku, większy wylot i rozbicie, także o pole tarczy (`zd.tarcze`). Wariant wybiera przełącznik F2 (`modul.js`).
// ODSTĘPSTWO (przyjęte przez sesję prowadzącą do czasu workera renderu): moduł strony woła `WeaponFx` wprost zamiast
// rekordów strumienia rozkazów (SHOT / IMPACT).
// ============================================================
import { WeaponFx } from '../../3d/weapons/weaponFx.js';
import { WEAPON_FX } from '../../3d/weapons/weaponFxTable.js';
import { profilDziala } from '../../3d/weapons/dziala3D.js';
import { FX_LAYER_Z } from '../../3d/weapons/gpuFx.js';
import { PROJECTILE_LAYER_Z } from '../../3d/weapons/projectiles.js';
import { Core3D } from '../../3d/core3d.js';
import { WARIANT_INSTANCJI } from '../../3d/rozgrzewka.js';
import { ActiveCarrier } from '../../game/carrierVelocity.js';
import { SimClock } from '../../game/simClock.js';
import { MASTER_WEAPONS } from '../../data/weapons.js';
import { RECIPES } from '../../3d/weapons/recipes.js';
import { BEAM_LAYER_Z } from '../../3d/weapons/beams.js';
import { WiezeObraz } from '../../3d/okretySzkielet/wieze3D.js';
import { PLAT_POLA, platPola } from '../../okrety-szkielet/tarcze/ksztalt.js';
import { ID_BRONI, BRON_MASZYN, ZD_STRZAL, ZD_TRAF, ZD_ZESTRZELENIE, ZD_ROZDZIAL, ZD_TARCZA, ramaWiezy, wylotLufy } from '../../okrety-szkielet/walka/walka.js';
import { wylotDeimosa, DEIMOS } from '../../okrety-szkielet/walka/deimos.js';
import { LUF_NA_WIEZE, RODZAJ } from '../../okrety-szkielet/walka/bronie.js';
import { wiezeNaOkrecie } from '../../okrety-szkielet/walka/gniazda.js';
import { FIGHTER_SQUADRON_DEFS } from '../../data/fighterSquadrons.js';
import { fizykaNaGre, predkoscNaGre } from '../uklad.js';
import { ustawSlady, zapiszSlady } from './sladyTrafien.js';
import { ObrazRakiet } from './smugiRakiet.js';

/**
 * Rodzina receptury WIĄZKI impulsowej broni `id` (laser PD, impuls, laser maszyn — receptura z polem `beam`, sygnatura
 * trafienia `(ctx, hull, hit)`) albo null (pocisk, wiązka ciągła `beamC`). Pamięć po id.
 */
const _rodzinaWiazki = new Map();
export function rodzinaWiazki(id) {
  let f = _rodzinaWiazki.get(id);
  if (f === undefined) {
    const fx = WEAPON_FX[id]?.fx || null;
    f = fx && fx !== 'beamC' && RECIPES[fx]?.beam ? fx : null;
    _rodzinaWiazki.set(id, f);
  }
  return f;
}

/**
 * OBRAZ BRONI MASZYN (myśliwce — strzały bez okrętu, rdzeń `mysliwce/`): dziesiątki maszyn strzelają seriami, a wieże okrętów
 * mają mieć cały budżet pełnych błysków i trafień `WeaponFx` (48 na klatkę). `tanio` (narzędzia: A/B w jednym przebiegu):
 * działka — pełny błysk i trafienie co `pelnyCo`-ty strzał / trafienie, reszta tani błysk (jeden GLOW, bez świateł i budżetu);
 * laser — ścieżką wiązek (impuls `pdLaser` z końca wiązki, błysk wylotu receptury za LOD i budżetem wylotów); iskry fizyczne
 * trafień działek i lasera co `iskryCo`-te, rakiet i torped ≤ `iskryRakiety` (snop okrętowy — 160).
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

/** Skala wybuchu rakiety zestrzelonej w locie (wybuch drona 42 j. × skala; trafienie w kadłub — 1). */
const ZESTRZELENIE_SKALA = 0.7;

export class ObrazWalki {
  constructor(ctx) {
    this.ctx = ctx;
    this.wieze = new WiezeObraz(ctx.okr3d.grupa, ctx.okr3d.envMap, 1, ctx.okr3d.envMapNowy, ctx.fiz.modele['iron-skull'], ctx.okr3d.obrotOtoczenia);
    // wygląd kadłuba (przełącznik „Kadłub” — `src/gra/swiatlo/`): wieże za płytami
    this.wieze.ustawWyglad(ctx.okr3d.zasoby.nowy);
    ctx.okr3d.naZmianeWygladu.push((nowy) => this.wieze.ustawWyglad(nowy));
    this.pociski = new Map();       // serial → obiekt pocisku dla WeaponFx (stały między klatkami)
    this.lista = [];
    this.wolne = [];
    this._g2 = [0, 0]; this._g3 = [0, 0]; this._v2 = [0, 0]; this._n2 = [0, 0];
    this._lad = { n: 0, dane: new Float64Array(512 * 8) };
    this._laseryOsi = []; this._laseryPula = [];   // superlasery w użyciu (`_superlasery`)
    this._czop = new Float64Array(3); this._os = new Float64Array(9);
    this._wylot = new Float64Array(3); this._kier = new Float64Array(3);
    this._strzalyWg = new Uint32Array(ID_BRONI.length);
    this._rozdzialy = 0;
    // ostatni obsłużony pakiet zdarzeń (`walka.zd` — nowy obiekt na każdy pakiet migawki): każdy pakiet raz, bez
    // zerowania `walka.zd` — inne moduły (obraz tarcz) czytają te same zdarzenia niezależnie od kolejności w `MODULY_GRY`
    this._ostZd = null;
    this._iskra = { traf: true, okret: null, swiat: [0, 0, 0], nSw: [0, 0, 0] };
    this._martwe = (b, s) => { if (b.__zyje) { b.__zyje = false; return; } this.pociski.delete(s); b.life = 0; this.wolne.push(b); };
    this._obrazOkretu = (ok) => this.ctx.okr3d.obrazOkretu(ok);
    this._proxy = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, angVel: 0, angle: 0 };
    this._b = { vfxKey: '', weaponSize: 'M', type: 'bullet', vx: 0, vy: 0, ivx: 0, ivy: 0, ivz: 0, z: 0, owner: null };
    this._hit = { nx: 0, ny: 0, nz: 0, relVx: 0, relVy: 0, kind: 'hull', entity: null, oderwane: 0, pole: 0, plat: null };
    this._plat = new Float32Array(PLAT_POLA);
    this._grotPole = new Float64Array(9);      // punkt, normalna i prędkość nośnika (`_grotNaPolu`)
    // bledyFx — wyjątki receptur złapane przy strzale / trafieniu (narzędzia: ma być 0; pierwszy komunikat w `bladFx`)
    this.stat = { strzaly: 0, trafienia: 0, pociski: 0, fx: false, zestrzelenia: 0, wiazki: 0, trafieniaWiazek: 0, bledyFx: 0, bladFx: '',
      maszynyTanie: 0, kiel: 0, rozpruwacz: 0, trafieniaPol: 0 };
    this._hitW = { x: 0, y: 0, nx: 0, ny: 0 };   // trafienie wiązki (receptura `impact(ctx, hull, hit)`)
    this._okId = new Map();         // id → okręt lustra (`okretPoId`)
    this._det = { weaponId: '', barrelIndex: 0, x: 0, y: 0, dirX: 0, dirY: 0, dirZ: 0, shooter: null,
      isBeam: false, beam: { kind: 'pulse', startX: 0, startY: 0, endX: 0, endY: 0, startZ: 0, endZ: 0, hitEntity: null, nx: 0, ny: 0, width: 5 } };          // strzał dla `WeaponFx._onShot`
    this._pre = { x: 0, y: 0, angle: 0, scale: 1, entity: null };                          // lufa rozwiązana w rdzeniu
    this.trafWg = new Map();        // id trafionego okrętu (−1 — przestrzeń) → liczba trafień (narzędzia)
    this.rakietyWg = new Map();     // id okrętu → trafienia RAKIETĄ (narzędzia: ile rakiet doszło mimo obrony punktowej)
    this.trafWlasne = 0;            // trafienia własnego kadłuba (strzelec = trafiony; filtr toru — ma być 0)
    this.wlasneSzcz = [];           // pierwsze trafienia własne: broń, rodzaj pocisku, czas fizyki, punkt (narzędzia)
    // rakiety: kadłubek, płomień i smuga dymu jak w demie lotu nad miastem (`smugiRakiet.js`) — nie pociski `WeaponFx`
    this.rakiety = new ObrazRakiet(ctx);
    ustawSlady(ctx, this.rakiety);
    this.rakietyStare = false;      // narzędzia (A/B kosztu): rakiety jak dawniej — smuga pocisku `WeaponFx`
    this._biBomby = ID_BRONI.indexOf('fighter_bomb');        // bomby lotnicze maszyn: obraz w partii bomb obrazu myśliwców
    this._rm = rodzajeBroniMaszyn();
    this._nStrzM = 0; this._nTrafM = 0; this._nIskM = 0;
    this._nos = { vx: 0, vy: 0, t0: 0, clock: 0, z: 0 };     // nośnik efektu (ActiveCarrier kopiuje pola — bez literału na zdarzenie)
  }

  async start() {
    await this.wieze.przygotuj();
    this.wieze.zglosRozgrzewke();
    this.rakiety.start();
    try { WeaponFx.ensure(); this.stat.fx = !!WeaponFx.available; } catch (e) { this.ctx.zglos?.(`WeaponFx: ${e?.stack || e}`); }
    if (this.stat.fx) {
      // Działa z profilem 3D w grze zawsze z partii (`wlaczone` przełącza tylko demo broni)
      this.dziala = WeaponFx.przygotujDziala3D();
      this.dziala.wlaczone = true;
    }
    const fale = this.dziala?.ciezkie?.fale;
    if (fale) Core3D.warmup.add({ name: 'działa ciężkie: fala kulista (DIST)', objects: () => [fale.siatki[0]], phase: 'loading', ortho: false });
    // pule efektów broni w kamerze gry (perspektywa — `ortho: false`; krok `weapons` rozgrzewa passem ortho)
    const siatki = () => {
      const s = [];
      if (this.dziala) s.push(this.dziala.mesh);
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
      trafieniaOkretow: Object.fromEntries(this.trafWg), rakietyOkretow: Object.fromEntries(this.rakietyWg),
      strzalyBroni: Object.fromEntries(ID_BRONI.map((id,i) => [id, this._strzalyWg[i]]).filter(e => e[1])),
      rozdzialy: this._rozdzialy,
      trafieniaWlasne: this.trafWlasne, trafieniaWlasneSzcz: this.wlasneSzcz.slice(),
      wiazki: this.stat.wiazki, trafieniaWiazek: this.stat.trafieniaWiazek, bledyFx: this.stat.bledyFx, bladFx: this.stat.bladFx };
  }

  /**
   * Okręt lustra po id (−1 / brak — null): JEDNA mapa id → okręt (przebudowa, gdy wpis nie pasuje — okręty dodane / usunięte,
   * reset); bez domknięcia `find` na każde zdarzenie (PD: setki strzałów na sekundę).
   */
  okretPoId(id) {
    if (id < 0) return null;
    let ok = this._okId.get(id);
    if (ok && ok.id === id && this.ctx.fiz.okrety.includes(ok)) return ok;
    this._okId.clear();
    for (const q of this.ctx.fiz.okrety) this._okId.set(q.id, q);
    return this._okId.get(id) || null;
  }

  /** Wyjątek receptury (strzał / trafienie): licznik narzędzi i pierwszy komunikat — nie ginie po cichu. */
  _bladFx(e) {
    this.stat.bledyFx++;
    if (!this.stat.bladFx) this.stat.bladFx = String(e?.stack || e).slice(0, 400);
  }

  /** Po każdym kroku fizyki: zdarzenia kroku (strzały → błysk, trafienia → wybuch i iskry). */
  poKroku() {
    const W = this.ctx.fiz.walka, zd = W?.zd;
    if (!zd || zd === this._ostZd) return;
    this._ostZd = zd;
    zapiszSlady(this.ctx, zd);
    if (!WeaponFx.available) return;
    const g = this._g2;
    const S = zd.strzaly;
    for (let k = 0; k < zd.nStrzalow; k++) {
      const o = k * ZD_STRZAL, id = ID_BRONI[S[o + 9]];
      if (!id) continue;
      this._strzalyWg[S[o + 9]]++;
      this._gra(S[o], S[o + 1], g);
      const kd = predkoscNaGre(S[o + 3], S[o + 4], this._n2), dx = kd[0], dy = kd[1];
      const v = predkoscNaGre(S[o + 6], S[o + 7], this._v2);
      const p = this._proxy;
      p.x = g[0]; p.y = g[1]; p.z = S[o + 2] - FX_LAYER_Z; p.vx = v[0]; p.vy = v[1]; p.vz = S[o + 8]; p.angle = Math.atan2(dy, dx);
      const okId = S[o + 10], rm = this._rm[S[o + 9]];
      if (okId < 0 && rm && EFEKTY_MASZYN.tanio) {
        // maszyna: działko — pełny błysk co n-ty, reszta tani; laser — ścieżką wiązek (impuls z końca wiązki zdarzenia strzału)
        if (rm === MASZ.DZIALKO && (this._nStrzM++ % EFEKTY_MASZYN.pelnyCo) !== 0) {
          const N = this._nos; N.vx = v[0]; N.vy = v[1]; N.t0 = SimClock.sim; N.z = p.z;
          ActiveCarrier.set(N);
          WeaponFx.cheapMuzzleAt(id, g[0], g[1], p.angle, 1);
          ActiveCarrier.clear();
          this.stat.maszynyTanie++; this.stat.strzaly++;
          continue;
        }
      }
      // Skala mocowania dla receptur. Partia Dziala3D dobiera rozmiar efektu z karty broni.
      const okS = this.okretPoId(S[o + 10]);
      const defS = okS ? wiezeNaOkrecie(okS) : null;
      const skala = defS ? (defS[S[o + 11]]?.skala || 1) : 1;
      if (defS && (id === 'ciws_mk1' || id === 'ciws_mk2')) {
        this.wieze.strzal(okS.id, S[o + 11], defS.length, this.ctx.fiz.czas);
      } else if (defS && (id === 'pirate_fang' || id === 'pirate_ripper' || id === 'special_yamato_cannon' ||
        id === 'mars_flak' || id === 'mars_valkyrie' || id === 'mars_valkyrie4')) {
        if (id === 'pirate_fang') this.stat.kiel++;
        if (id === 'pirate_ripper') this.stat.rozpruwacz++;
        const lufy = this._obrazOkretu(okS)?.ostatniStrzal;
        if (lufy) lufy[LUF_NA_WIEZE * S[o + 11] + S[o + 14]] = this.ctx.fiz.czas;
      }
      if (id === 'mars_hydra') {
        this.dziala?.hydra(false, SimClock.sim, g[0],-g[1],S[o+2], dx,-dy,S[o+5], v[0],-v[1],S[o+8]);
      }
      if (MASTER_WEAPONS[id].energyMissile) {
        this.dziala?.fulmen(MASTER_WEAPONS[id].size, SimClock.sim, g[0], -g[1], S[o + 2], dx, -dy, S[o + 5], v[0], -v[1], S[o + 8]);
      }
      // stałe obiekty strzału (WeaponFx czyta je w wywołaniu i nie trzyma — PD daje setki strzałów na sekundę)
      const D = this._det, Q = this._pre;
      D.weaponId = id; D.barrelIndex = Number.isFinite(S[o + 12]) ? -1 : S[o + 14];
      D.x = g[0]; D.y = g[1]; D.dirX = dx; D.dirY = dy; D.dirZ = S[o + 5];
      Q.x = g[0]; Q.y = g[1]; Q.angle = p.angle; Q.scale = skala; Q.entity = p;
      // WIĄZKA (laser PD, impuls, laser maszyn — koniec wiązki w rekordzie): impuls wiązki od wylotu do końca na prawdziwych
      // wysokościach (warstwa wiązek; styl: laser PD — „pd”, impuls i laser maszyn — „pulse”); bez kadłuba — trafienie rysuje
      // pętla trafień niżej (receptura wiązki z jej sygnaturą)
      const fws = Number.isFinite(S[o + 12]) ? rodzinaWiazki(id) : null;
      D.isBeam = !!fws;
      if (fws) {
        const g1 = this._g3, B = D.beam;
        this._gra(S[o + 12], S[o + 13], g1);
        B.kind = fws === 'laserPD' ? 'pd' : 'pulse';
        B.startX = g[0]; B.startY = g[1]; B.endX = g1[0]; B.endY = g1[1];
        B.startZ = S[o + 2] - BEAM_LAYER_Z; B.endZ = S[o + 14] - BEAM_LAYER_Z;
        this.stat.wiazki++;
      }
      try { WeaponFx._onShot(D, Q); } catch (e) { this._bladFx(e); }
      this.stat.strzaly++;
    }
    const T = zd.trafienia;
    for (let k = 0; k < zd.nTrafien; k++) {
      const o = k * ZD_TRAF, id = ID_BRONI[T[o + 9]];
      if (!id) continue;
      this._gra(T[o], T[o + 1], g);
      if (T[o+12] === ZD_ROZDZIAL) {
        this._rozdzialy++;
        this.dziala?.hydra(true, SimClock.sim, g[0],-g[1],T[o+2], T[o+6],T[o+7],T[o+8], 0,0,0);
        continue;
      }
      const b = this._b, h = this._hit, def = MASTER_WEAPONS[id] || {};
      // Rakieta zestrzelona w locie (obrona punktowa) — mały wybuch w przestrzeni.
      const zestrz = T[o + 12] === ZD_ZESTRZELENIE;
      b.vfxKey = id; b.weaponSize = def.size || 'M'; b.type = T[o + 12] === RODZAJ.RAKIETA || zestrz ? 'rocket' : 'bullet';
      const v = predkoscNaGre(T[o + 6], T[o + 7], this._v2), nn = predkoscNaGre(T[o + 3], T[o + 4], this._n2);
      b.vx = v[0]; b.vy = v[1]; b.ivx = v[0]; b.ivy = v[1]; b.ivz = T[o + 8]; b.z = T[o + 2] - PROJECTILE_LAYER_Z;
      h.nx = nn[0]; h.ny = nn[1]; h.nz = T[o + 5]; h.relVx = 0; h.relVy = 0; h.kind = T[o + 10] >= 0 ? 'hull' : 'space'; h.oderwane = T[o + 11];
      const N = this._nos; N.vx = v[0]; N.vy = v[1]; N.t0 = SimClock.sim; N.z = T[o + 2] - FX_LAYER_Z;
      ActiveCarrier.set(N);
      const rm = EFEKTY_MASZYN.tanio ? this._rm[T[o + 9]] : 0;
      // działko maszyny: pełne trafienie co n-te (budżet klatki zostaje wieżom), reszta tani błysk
      const tanie = rm === MASZ.DZIALKO && (this._nTrafM++ % EFEKTY_MASZYN.pelnyCo) !== 0;
      const salwa = b.type === 'rocket' && !BRON_MASZYN[T[o + 9]] && !this.rakietyStare && this.rakiety.nowe;
      // trafienie WIĄZKI: receptura wiązki ma sygnaturę `impact(ctx, hull, hit)` — `WeaponFx.impact` (pociski: `(ctx, p, hull,
      // hit)`) dawał jej `hit` = undefined (wyjątek połykany po zdjęciu miejsca z budżetu trafień, nic się nie rysowało)
      const fw = T[o + 12] === RODZAJ.WIAZKA ? rodzinaWiazki(id) : null;
      if (fw && profilDziala(WEAPON_FX[id]?.fx, id)?.wiazka) {
        if (WeaponFx.impact(b, g[0], g[1], 1, h)) this.stat.trafieniaWiazek++;
      } else if (fw) {
        const H = this._hitW;
        H.x = g[0]; H.y = g[1]; H.nx = nn[0]; H.ny = nn[1];
        if (!(H.nx * H.nx + H.ny * H.ny > 1e-9)) { const vl = Math.sqrt(v[0] * v[0] + v[1] * v[1]); H.nx = vl > 1e-6 ? -v[0] / vl : 0; H.ny = vl > 1e-6 ? -v[1] / vl : -1; }
        // ten sam budżet bogatych trafień na klatkę i kadr co `WeaponFx.impact` (poza nim — bez obrazu)
        if (WeaponFx._impactBudget > 0 && WeaponFx._inView(H.x, H.y, 200)) {
          WeaponFx._impactBudget--;
          try { RECIPES[fw].impact(WeaponFx.ctx, null, H); } catch (e) { this._bladFx(e); }
          this.stat.trafieniaWiazek++;
        }
      } else {
        // bomba lotnicza maszyn (`mysliwce/`): cięższy wybuch bomby (receptura gry), nie trafienie pocisku
        if (salwa) this.rakiety.trafienia.dodaj(this.rakiety.efekty, T, o, this.ctx.fiz.czas, zestrz, def.energyMissile, def.category === 'torpedo' && def.energyMissile ? 2 : 1);
        else try {
          if (def.category === 'bomb' && !zestrz) WeaponFx.bombBlast(g[0], g[1], (def.impactScale || 1), null);
          else if (tanie) { WeaponFx.cheapImpactAt(b, g[0], g[1], 1); this.stat.maszynyTanie++; }
          else WeaponFx.impact(b, g[0], g[1], zestrz ? ZESTRZELENIE_SKALA : 1, h);
        } catch (e) { this._bladFx(e); }
      }
      if (zestrz) this.stat.zestrzelenia++;
      ActiveCarrier.clear();
      // iskry fizyczne trafienia (obraz okrętów — snop z normalnej); maszyny: działka i laser co n-te, rakiety ≤ sufit
      const iskry = T[o + 10] >= 0 && (!(rm === MASZ.DZIALKO || rm === MASZ.LASER) || (this._nIskM++ % EFEKTY_MASZYN.iskryCo) === 0);
      if (iskry) {
        const ok = this.okretPoId(T[o + 10]);
        if (ok) {
          const ciezka = T[o + 12] === RODZAJ.RAKIETA ? 'rakieta' : (def.baseDamage || 0) >= 150 ? 'ciezka' : 'lekka';
          const I = this._iskra;
          I.okret = ok; I.swiat[0] = T[o]; I.swiat[1] = T[o + 1]; I.swiat[2] = T[o + 2]; I.nSw[0] = T[o + 3]; I.nSw[1] = T[o + 4]; I.nSw[2] = T[o + 5];
          // Efekt 3D ma własny wyrzut. Zostaje kilka dłużej stygnących iskier fizycznych.
          const profil = this.dziala?.wlaczone && profilDziala(WEAPON_FX[id]?.fx, id);
          const limit = rm === MASZ.RAKIETA || rm === MASZ.BOMBA ? EFEKTY_MASZYN.iskryRakiety : Infinity;
          this.ctx.okr3d.iskryStrzalu(I, ciezka, salwa ? 18 : profil ? (profil.ciezki ? 16 : 4) : limit);
        }
      }
      this.stat.trafienia++;
      this.trafWg.set(T[o + 10], (this.trafWg.get(T[o + 10]) || 0) + 1);
      if (T[o + 12] === RODZAJ.RAKIETA && T[o + 10] >= 0) this.rakietyWg.set(T[o + 10], (this.rakietyWg.get(T[o + 10]) || 0) + 1);
      if (T[o + 10] >= 0 && T[o + 10] === T[o + 13]) {   // okręt trafił sam siebie (narzędzia: ma być 0)
        this.trafWlasne++;
        if (this.wlasneSzcz.length < 16) this.wlasneSzcz.push({ bron: id, rodzaj: T[o + 12], okret: T[o + 10], czas: +this.ctx.fiz.czas.toFixed(2), punkt: [T[o], T[o + 1], T[o + 2]].map((v) => Math.round(v)) });
      }
    }
    if (zd.nTarcz && this.dziala) this._trafieniaPol(zd);
  }

  /** Grot plazmy (rakieta energetyczna) rozbryzguje się na polu tarczy tak samo jak na pancerzu. Zwykłe rakiety zostawiają samą falę pola. */
  _grotNaPolu(Z, o, def) {
    const ok = this.okretPoId(Z[o]), M = ok?.model;
    if (!M || this.rakietyStare || !this.rakiety.nowe) return;
    const R = M.ramaM.R, v = M.bodies[0].vel, a = Z[o + 4], c = Z[o + 5], d = Z[o + 6], T = this._grotPole;
    T[0] = Z[o + 11]; T[1] = Z[o + 12]; T[2] = Z[o + 13];
    T[3] = R[0] * a + R[1] * c + R[2] * d; T[4] = R[3] * a + R[4] * c + R[5] * d; T[5] = R[6] * a + R[7] * c + R[8] * d;
    T[6] = v.x; T[7] = v.y; T[8] = v.z;
    this.rakiety.trafienia.dodaj(this.rakiety.efekty, T, 0, this.ctx.fiz.czas, false, true, def.category === 'torpedo' ? 2 : 1);
  }

  /** Pociski dział ciężkich rozbite o pole tarczy: punkt ze zdarzenia, normalna z ramy okrętu, nośnik = prędkość okrętu. */
  _trafieniaPol(zd) {
    const Z = zd.tarcze, g = this._g2, b = this._b, h = this._hit;
    for (let k = 0; k < (zd.nTarcz | 0); k++) {
      const o = k * ZD_TARCZA, rak = Z[o + 10] >= 0 && Z[o + 9] === RODZAJ.RAKIETA ? MASTER_WEAPONS[ID_BRONI[Z[o + 10]]] : null;
      if (rak?.energyMissile) { this._grotNaPolu(Z, o, rak); continue; }
      const id = Z[o + 10] >= 0 && Z[o + 9] === RODZAJ.POCISK ? ID_BRONI[Z[o + 10]] : null;
      if (!id || !profilDziala(WEAPON_FX[id]?.fx, id)?.ciezki) continue;
      const ok = this.okretPoId(Z[o]), M = ok?.model;
      if (!M) continue;
      const R = M.ramaM.R, v = M.bodies[0].vel, a = Z[o + 4], c = Z[o + 5], d = Z[o + 6];
      this._gra(Z[o + 11], Z[o + 12], g);
      const iv = predkoscNaGre(v.x, v.y, this._v2);
      const nn = predkoscNaGre(R[0] * a + R[1] * c + R[2] * d, R[3] * a + R[4] * c + R[5] * d, this._n2);
      b.vfxKey = id; b.weaponSize = MASTER_WEAPONS[id]?.size || 'M'; b.type = 'bullet';
      b.ivx = iv[0]; b.ivy = iv[1]; b.ivz = v.z; b.z = Z[o + 13] - PROJECTILE_LAYER_Z;
      h.nx = nn[0]; h.ny = nn[1]; h.nz = R[6] * a + R[7] * c + R[8] * d;
      const s = ok.tarcza?.K?.c, px = s ? Z[o + 1] - s[0] : 0, py = s ? Z[o + 2] - s[1] : 0, pz = s ? Z[o + 3] - s[2] : 0;
      h.pole = Math.sqrt(px * px + py * py + pz * pz);
      // Rozbryzg ślizga się po prawdziwym kształcie pola: płat z ramy M, osie styczne obrócone do sceny.
      h.plat = null;
      if (s) {
        const P = platPola(ok.tarcza.K, Z[o + 1], Z[o + 2], Z[o + 3], a, c, d, Math.max(135, Math.min(420, 1.17 * h.pole)), this._plat);
        for (let i = 0; i < 6; i += 3) {
          const ux = P[i], uy = P[i + 1], uz = P[i + 2];
          P[i] = R[0] * ux + R[1] * uy + R[2] * uz; P[i + 1] = R[3] * ux + R[4] * uy + R[5] * uz; P[i + 2] = R[6] * ux + R[7] * uy + R[8] * uz;
        }
        h.plat = P;
      }
      if (WeaponFx.impactPola(b, g[0], g[1], h)) this.stat.trafieniaPol++;
    }
  }

  _dodajLadowanie(v, dt, u, l) {
    const L = this._lad, d = L.dane, i = L.n, p = this._wylot, a = this._kier;
    if (i >= d.length) return;
    d[i] = p[0] + this.ctx.u.X + dt*v.x; d[i+1] = p[1] + this.ctx.u.Y + dt*v.y; d[i+2] = p[2] + dt*v.z;
    d[i+3] = a[0]; d[i+4] = a[1]; d[i+5] = a[2]; d[i+6] = u; d[i+7] = l;
    L.n += 8;
  }

  /** Superlasery w użyciu: stan działa i oś okrętu z ramy obrazu tej klatki. */
  _superlasery(okrety) {
    const L = this._laseryOsi; L.length = 0;
    for (let j = 0; j < okrety.length; j++) {
      const ok = okrety[j], D = ok.superlaser;
      if (!D?.stan.faza) continue;
      const w = this._laseryPula[L.length] ??= { stan: null, x: 1, y: 0, z: 0, wylot: 0, cewki: null }, R = ok.model.ramaM.R;
      w.stan = D.stan; w.x = R[0]; w.y = R[3]; w.z = R[6]; w.wylot = D.cfg.os[0]; w.cewki = D.cfg.cewki;
      L.push(w);
    }
    return L;
  }

  _ladowania(okrety, dt) {
    this._lad.n = 0;
    for (let j = 0; j < okrety.length; j++) {
      const ok = okrety[j], s = ok.deimos?.stan, w = ok.walka;
      if (!w) continue;               // pierwsza klatka przed migawką wież
      const v = ok.model.bodies[0].vel, def = w.def;
      if (s?.faza) {
        const R = ok.model.ramaM.R;
        this._kier[0] = R[0]; this._kier[1] = R[3]; this._kier[2] = R[6];
        const K = ok.deimos.cfg?.karta || DEIMOS.karta;   // Deimos supercapitalu albo Grot M-07
        for (let l = s.pary * K.barrelsPerShot; l < K.barrels; l++) {
          wylotDeimosa(ok, l, this._wylot);
          this._dodajLadowanie(v, dt, s.u, l);
        }
      }
      for (let i = 0; i < def.length; i++) {
        if (!w.ladowanie[i]) continue;
        ramaWiezy(ok, def[i], this._czop, this._os);
        const kod = w.bron[i].rodzaj !== RODZAJ.WIAZKA ? -1 : w.bron[i].id === 'tn_orbis_g' ? -3 : -2;
        for (let l = 0; l < w.bron[i].lufy; l++) {
          wylotLufy(def[i], w.yaw[i], w.pitch[i], l, this._czop, this._os, this._wylot, this._kier);
          this._dodajLadowanie(v, dt, w.ladowanie[i], kod);
        }
      }
    }
  }

  /** Przed renderem: wieże (rama obrazu tej klatki), rakiety (smugi, płomienie), pociski do WeaponFx na chwilę obrazu. */
  przedRenderem(czasObrazu, alpha, cam = null) {
    const ctx = this.ctx, fiz = ctx.fiz;
    this.wieze.klatka(fiz, this._obrazOkretu, czasObrazu, alpha, cam);
    const W = fiz.walka, n = W.n, dtO = czasObrazu - fiz.czas, L = this.lista, g = this._g2;
    if (cam && W && !this.rakietyStare) { try { this.rakiety.przedRenderem(czasObrazu, dtO, cam); } catch (e) { ctx.zglos?.(`rakiety: ${e?.stack || e}`); } }
    if (!WeaponFx.available) return;
    L.length = 0;
    for (let i = 0; i < n; i++) {
      if (W.bron[i] === this._biBomby) continue;      // bomby lotnicze maszyn rysuje obraz myśliwców (partia bomb)
      // rakiety okrętów rysuje `ObrazRakiet`; rakiety i torpedy MASZYN — tu (płomień receptury) + korpus obrazu myśliwców
      if (W.rodzaj[i] === RODZAJ.RAKIETA && !this.rakietyStare && this._rm[W.bron[i]] !== MASZ.RAKIETA) continue;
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
    this._ladowania(fiz.okrety, dtO);
    try { WeaponFx.sync(L, SimClock.sim + dtO, fiz.superbronie?.stan, ctx.u, this._lad, this._superlasery(fiz.okrety)); } catch (e) { ctx.zglos?.(`WeaponFx.sync: ${e?.stack || e}`); }
  }
}
