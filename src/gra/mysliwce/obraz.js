// ============================================================
// NOWA GRA — OBRAZ MYŚLIWCÓW (strona): maszyny z migawki rdzenia (`fiz.mysliwce.lustro` — `src/okrety-szkielet/mysliwce/`)
// → dawne partie 3D (`src/3d/fighters/fighters3D.js`: jedna partia na rodzaj, modele z Blendera z `assets/fighters3d`,
// płomień dysz w barwie strony, malowanie piratów na czerwono) + KRESKI: wskazówka wysokości (od maszyny do płaszczyzny
// gry, krzyżyk u stopy, blednięcie w tłumie — dawna wskazówka z kanwy, teraz w 3D) i krótki ŚLAD za maszyną (czytelność
// z kamery zablokowanej, gdzie maszyna ma kilka pikseli). NAJMNIEJSZY ROZMIAR: promień maszyny na ekranie ≥ `minPx`
// (w perspektywie liczony z odległości od oka — dawny próg sprite'a działał tylko w ortho).
// Pozycja na chwilę obrazu: rekord kroku + v · (czas obrazu − czas kroku) (jak pociski walki). Wybuch maszyny — receptura
// trafienia rakiety maszyny (`WeaponFx.impact`) w punkcie śmierci.
// DUŻE LICZBY: partie stawiają się przy kamerze same (`sceneOriginNearCamera`); kreski — w grupie okrętów (początek fizyki)
// z `position` = punkt gracza w fizyce, bufor względem niego. Obraz nie zmienia wyniku gry.
// KRESKI OKRĘTÓW (2026-12-16, „dodac kreski do statkow”): ta sama siatka — kreska do płaszczyzny startu i znak kursu u stopy
// każdego okrętu z ramy obrazu (`kreski.js`, czysta część); bez dodatkowego rysunku, działa też bez maszyn.
// ============================================================
import * as THREE from 'three/webgpu';
import { Core3D } from '../../3d/core3d.js';
import { sharedFighters3D, FIGHTER_FRAME_KIND_MARS } from '../../3d/fighters/fighters3D.js';
import { loadFighterModels, fighterModelsEnabled, parseFighterModel } from '../../3d/fighters/fighterModels.js';
import { poziomDetalu, LOD_MASZYN } from '../../3d/okretySzkielet/lod.js';
import { wczytajLod } from '../lod.js';
import { createFighterFrame } from '../../render/blocks/fighterBlock.js';
import { WeaponFx } from '../../3d/weapons/weaponFx.js';
import { FX_LAYER_Z } from '../../3d/weapons/gpuFx.js';
import { ActiveCarrier } from '../../game/carrierVelocity.js';
import { SimClock } from '../../game/simClock.js';
import { POLA_MASZYNY, ZD_MYS, ZD_TYP, FLAGI_MASZYNY } from '../../okrety-szkielet/mysliwce/mysliwce.js';
import { fizykaNaGre, predkoscNaGre } from '../uklad.js';
import { ID_BRONI } from '../../okrety-szkielet/walka/walka.js';
import { RODZAJ } from '../../okrety-szkielet/walka/bronie.js';
import { MASTER_WEAPONS } from '../../data/weapons.js';
import { zbierzZakres } from '../../3d/zakresyWysylki.js';
import { yawZMacierzy } from '../uklad.js';
import { stronaInterfejsu } from '../interfejs/encje.js';
import { kreskaOkretu, napedBlokujeKreski, krokMnoznika, ODCINKI_OKRETU } from './kreski.js';
import { KRES, LOT_LOKALNY } from '../../game/planeta21/uklad.js';

const BI_BOMBY = ID_BRONI.indexOf('fighter_bomb');
/** Rakiety MASZYN (karta `mountType: 'fighter'`, rakieta / torpeda) — korpus w partii rakiet dawnego obrazu (indeks broni → promień). */
const PROMIEN_RAKIETY = new Float32Array(ID_BRONI.length);
for (let i = 0; i < ID_BRONI.length; i++) {
  const d = MASTER_WEAPONS[ID_BRONI[i]];
  if (d && d.mountType === 'fighter' && (d.category === 'rocket' || d.category === 'torpedo')) PROMIEN_RAKIETY[i] = ID_BRONI[i] === 'aerial_torpedo' ? 7 : ID_BRONI[i] === 'fighter_rocket' ? 5.6 : 4.5;
}

export const OBRAZ_MYSLIWCOW = {
  minPx: 5,              // najmniejszy promień maszyny na ekranie [px CSS]
  slad: { s: 0.07, jasn: 0.55, minV: 300 },          // ślad: długość w czasie lotu [s], jasność przy maszynie (HDR addytywnie)
  wysokosc: { alfa: 0.13, tlum: 12, minAlfa: 0.5, min: 15, stopa: 0.75 },   // dawna wskazówka: alfa, próg tłumu, |Δz| ≥ min
  barwy: { swoj: [0.24, 0.75, 1.0], wrog: [1.0, 0.29, 0.25] },
  // maszyna zostawiona w skoku gracza (`ZD_TYP.ZNIKNIECIE`): błysk (rekord GLINT) i mała fala refrakcji — kilka klatek, nie jedna
  znikniecie: { size: 70, life: 0.45, barwa: [1.6, 2.4, 4.0], fala: 140, falaLife: 0.4 }
};
/**
 * Maszyny z hangaru okrętu Marsa (flaga MARS rdzenia): rodzaj rdzenia (doktryna) → model Marsa i promień na ekranie.
 * Myśliwiec, przechwytujący i szturmowy — myśliwiec Marsa (promień myśliwca 12); bombowiec, torpedowiec i kanonierka —
 * bombowiec Marsa (promień bombowca 16). Promień maszyny w rdzeniu (trafienia) bez zmian.
 */
export const MASZYNY_MARSA = Object.freeze({
  rodzaj: Object.freeze([FIGHTER_FRAME_KIND_MARS.fighter, FIGHTER_FRAME_KIND_MARS.fighter, FIGHTER_FRAME_KIND_MARS.fighter,
    FIGHTER_FRAME_KIND_MARS.bomber, FIGHTER_FRAME_KIND_MARS.bomber, FIGHTER_FRAME_KIND_MARS.bomber]),
  promien: Object.freeze({ [FIGHTER_FRAME_KIND_MARS.fighter]: 12, [FIGHTER_FRAME_KIND_MARS.bomber]: 16 })
});
/** Okręty z kreską (gracz i pozostałe) — miejsce w buforze przed odcinkami maszyn. */
const MAKS_OKRETOW = 64;
const MAKS_ODC = 512 * 5 + MAKS_OKRETOW * ODCINKI_OKRETU;

export class ObrazMysliwcow {
  constructor(ctx) {
    this.ctx = ctx;
    this.f3d = sharedFighters3D();
    this.ramka = createFighterFrame();
    this.lod = new Int8Array(this.ramka.cap);
    this.autoLod = new Int8Array(this.ramka.cap).fill(-1);
    this.kam = { x: 0, y: 0, zoom: 1 };
    this.stat = { maszyny: 0, odcinki: 0, odcinkiOkretow: 0, okretyZKreska: 0, wybuchy: 0, znikniecia: 0, ms: 0 };
    // kreski okrętów: płaszczyzna startu bez lustra maszyn (gracz przy starcie — jak interfejs), mnożnik skoku gracza
    this.zStartu = ctx.fiz?.gracz ? ctx.fiz.gracz.model.ramaM.o[2] : 0;
    this.mSkok = 1; this._tSkok = null;
    this._dOk = { x: 0, y: 0, z: 0, yaw: 0, dlugosc: 0, wys: 0, strona: 'neutralny', zniszczony: false };
    this._o = { x: 0, y: 0, z: 0 };
    this._ostZd = null;
    this.ukryj = { partie: false, kreski: false };     // narzędzia (A/B kosztu): partie maszyn i bomb, kreski
    this._g = [0, 0]; this._v = [0, 0];
    this._b = { vfxKey: 'fighter_rocket', weaponSize: 'S', type: 'rocket', vx: 0, vy: 0, ivx: 0, ivy: 0, z: 0, owner: null };
    this._h = { nx: 1, ny: 0, relVx: 0, relVy: 0, kind: 'space', entity: null };
    // kreski: odcinki (pozycja względem początku grupy, barwa addytywna)
    const geo = new THREE.BufferGeometry();
    this.poz = new Float32Array(MAKS_ODC * 6); this.kol = new Float32Array(MAKS_ODC * 6);
    this.aPoz = new THREE.BufferAttribute(this.poz, 3); this.aKol = new THREE.BufferAttribute(this.kol, 3);
    // wysyłka zakresami (`zakresyWysylki.js`): DynamicDrawUsage w WebGPU wysyła cały bufor przy każdym renderze
    geo.setAttribute('position', this.aPoz); geo.setAttribute('color', this.aKol);
    geo.setDrawRange(0, 0);
    const mat = new THREE.LineBasicNodeMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true });
    this.kreski = new THREE.LineSegments(geo, mat);
    this.kreski.name = 'Myśliwce: wysokość i ślad';
    this.kreski.frustumCulled = false;
    this.kreski.renderOrder = 5;
    ctx.okr3d.grupa.add(this.kreski);
  }

  async start() {
    // modele z Blendera (myśliwiec, przechwytujący, bombowiec, torpedowiec) przed rozgrzewką partii (wpis 'after' modułu obrazu)
    try {
      const { files } = await loadFighterModels({ enabled: fighterModelsEnabled(location.search) });
      await wczytajLod(files.filter(f => f.ok).map(f => f.kind),
        (k, l, ab) => this.f3d.addLod(k, l, parseFighterModel(ab)), this.ctx.S.uwagi);
    } catch (e) { this.ctx.zglos?.(`modele myśliwców: ${e?.message || e}`); }
    Core3D.warmup.add({ name: 'myśliwce: kreski wysokości i ślady', objects: () => [this.kreski], phase: 'loading', ortho: false });
  }

  /** Po kroku fizyki: zdarzenia rdzenia (śmierć → wybuch, zniknięcie w skoku → błysk). */
  poKroku() {
    const L = this.ctx.fiz.mysliwce?.lustro;
    if (!L || L === this._ostZd) return;
    this._ostZd = L;
    if (!L.nZd || !WeaponFx.available) return;
    const Z = L.zd, g = this._g;
    for (let k = 0; k < L.nZd; k++) {
      const o = k * ZD_MYS;
      const typ = Z[o];
      if (typ !== ZD_TYP.SMIERC && typ !== ZD_TYP.ZNIKNIECIE) continue;
      fizykaNaGre(this.ctx.u, Z[o + 1], Z[o + 2], g);
      const v = predkoscNaGre(Z[o + 4], Z[o + 5], this._v), b = this._b, h = this._h;
      b.vx = v[0]; b.vy = v[1]; b.ivx = v[0]; b.ivy = v[1]; b.z = Z[o + 3] - FX_LAYER_Z;
      ActiveCarrier.set({ vx: v[0], vy: v[1], t0: SimClock.sim, clock: 0, z: Z[o + 3] - FX_LAYER_Z });
      if (typ === ZD_TYP.SMIERC) {
        try { WeaponFx.impact(b, g[0], g[1], 1.4, h); } catch { /* receptura */ }
        this.stat.wybuchy++;
      } else {
        const E = OBRAZ_MYSLIWCOW.znikniecie, c = E.barwa;
        WeaponFx.glint(0, g[0], g[1], E.size, E.life, c[0], c[1], c[2]);
        WeaponFx.glint(1, g[0], g[1], E.fala, E.falaLife, c[0], c[1], c[2]);
        this.stat.znikniecia++;
      }
      ActiveCarrier.clear();
    }
  }

  /** Klatka: partie maszyn i kreski na chwilę obrazu. */
  przedRenderem(czasObrazu, cam) {
    const t0 = performance.now(), ctx = this.ctx, fiz = ctx.fiz, L = fiz.mysliwce?.lustro, R = this.ramka, u = ctx.u, T = OBRAZ_MYSLIWCOW;
    const n = L && L.dane ? L.n : 0;
    const dtO = Math.min(0, czasObrazu - fiz.czas);
    // próg rozmiaru: px CSS na jednostkę w odległości d = H / (2 d tg(fov / 2))
    const tg2 = 2 * Math.tan(((cam.fov || 50) * Math.PI / 180) / 2), H = cam.viewH || innerHeight;
    const ex = cam.position.x, ey = cam.position.y, ez = cam.position.z;
    const g = fiz.gracz, ob = g ? g.model.ramaM.o : null;
    const gx = ob ? ob[0] : 0, gy = ob ? ob[1] : 0, gz = ob ? ob[2] : 0;
    this.kreski.position.set(gx, gy, gz);
    const zPl = L && L.zRef != null ? L.zRef : this.zStartu;
    const P = this.poz, C = this.kol, D = L ? L.dane : null;
    // Poziom pośredni dotyczy kadłubów okrętów. Małe maszyny zachowują wtedy pełny model.
    const trybLod = ctx.okr3d?.trybLod === 0.5 ? 0 : (ctx.okr3d?.trybLod ?? -1);
    const kAlfa = n > T.wysokosc.tlum ? Math.max(T.wysokosc.minAlfa, Math.sqrt(T.wysokosc.tlum / n)) : 1;
    let m = 0, odc = this._kreskiOkretow(czasObrazu, gx, gy, gz, zPl);
    const odcOkr = odc;
    for (let i = 0; i < n && m < R.cap; i++) {
      const o = i * POLA_MASZYNY;
      const vx = D[o + 4], vy = D[o + 5], vz = D[o + 6];
      const x = D[o + 1] + vx * dtO, y = D[o + 2] + vy * dtO, z = D[o + 3] + vz * dtO;
      const X = u.X + x, Y = u.Y + y;
      const swoj = (D[o + 13] & FLAGI_MASZYNY.GRACZ) !== 0 || D[o + 10] === 1 || D[o + 10] === 2;
      const dx = X - ex, dy = Y - ey, dz = z - ez, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const rMin = T.minPx * d * tg2 / H;
      const mars = (D[o + 13] & FLAGI_MASZYNY.MARS) !== 0;
      const rodzaj = mars ? MASZYNY_MARSA.rodzaj[D[o + 9]] ?? FIGHTER_FRAME_KIND_MARS.fighter : D[o + 9];
      const r = mars ? MASZYNY_MARSA.promien[rodzaj] : rodzaj === 3 ? 16 : rodzaj === 5 ? 20 : rodzaj === 4 ? 15 : 12;
      R.x[m] = X; R.y[m] = -Y; R.z[m] = z;
      R.yaw[m] = -D[o + 7]; R.roll[m] = -D[o + 8]; R.pitch[m] = D[o + 15]; R.thrust[m] = D[o + 16];
      R.kind[m] = rodzaj; R.side[m] = swoj ? 1 : 0; R.paint[m] = (D[o + 13] & FLAGI_MASZYNY.PIRAT) ? 1 : 0;
      const seed = Math.imul(D[o] | 0, 2654435761);
      R.turret[m] = 0; R.cloak[m] = 1; R.radius[m] = r > rMin ? r : rMin;
      this.autoLod[m] = poziomDetalu(2 * R.radius[m] * H / Math.max(0.001, d * tg2),
        R.seed[m] === seed ? this.autoLod[m] : -1, LOD_MASZYN);
      this.lod[m] = trybLod >= 0 ? trybLod : this.autoLod[m];
      R.seed[m] = seed;
      m++;
      // kreski względem punktu gracza (fizyka)
      if (odc + 4 > MAKS_ODC) continue;
      const bx = x - gx, by = y - gy, bz = z - gz, kol = swoj ? T.barwy.swoj : T.barwy.wrog;
      const dzPl = z - zPl;
      if ((dzPl < 0 ? -dzPl : dzPl) >= T.wysokosc.min) {
        const a = T.wysokosc.alfa * kAlfa, fz = zPl - gz, s = R.radius[m - 1] * T.wysokosc.stopa;
        odc = this._odc(odc, bx, by, bz, bx, by, fz, kol, a, a);
        odc = this._odc(odc, bx - s, by, fz, bx + s, by, fz, kol, a, a);
        odc = this._odc(odc, bx, by - s, fz, bx, by + s, fz, kol, a, a);
      }
      const v = Math.sqrt(vx * vx + vy * vy + vz * vz);
      if (v > T.slad.minV) {
        const k = T.slad.s;
        odc = this._odc(odc, bx, by, bz, bx - vx * k, by - vy * k, bz - vz * k, kol, T.slad.jasn, 0);
      }
    }
    R.count = m;
    // bomby lotnicze w locie (pula walki lustra — bron `fighter_bomb`): partia bomb dawnego obrazu, lampka miga, przed upadkiem stała
    const W = fiz.walka;
    let nb = 0;
    if (W && BI_BOMBY >= 0) for (let i = 0; i < W.n && nb < R.bombCap; i++) {
      if (W.bron[i] !== BI_BOMBY) continue;
      const x = W.px[i] + W.vx[i] * dtO, y = W.py[i] + W.vy[i] * dtO, z = W.pz[i] + W.vz[i] * dtO;
      const X = u.X + x, Y = u.Y + y, dx = X - ex, dy = Y - ey, dz = z - ez, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const rMin = T.minPx * 0.5 * d * tg2 / H;
      R.bx[nb] = X; R.by[nb] = -Y; R.bz[nb] = z; R.bHeading[nb] = -Math.atan2(W.vy[i], W.vx[i]);
      R.bT[nb] = Math.min(1, W.wiek[i] / 0.6); R.bAge[nb] = W.wiek[i]; R.bSide[nb] = W.stronaP[i] === 3 ? 0 : 1; R.bRadius[nb] = 5 > rMin ? 5 : rMin;
      nb++;
    }
    R.bombCount = nb;
    // rakiety i torpedy maszyn w locie: korpus wzdłuż ruchu względem strzelca (jak smuga pocisku), dysza świeci
    let nm = 0;
    if (W) for (let i = 0; i < W.n && nm < R.missileCap; i++) {
      const pr = PROMIEN_RAKIETY[W.bron[i]];
      if (!(pr > 0) || W.rodzaj[i] !== RODZAJ.RAKIETA) continue;
      const x = W.px[i] + W.vx[i] * dtO, y = W.py[i] + W.vy[i] * dtO, z = W.pz[i] + W.vz[i] * dtO;
      const X = u.X + x, Y = u.Y + y, dx = X - ex, dy = Y - ey, dz = z - ez, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const rMin = T.minPx * 0.4 * d * tg2 / H, rx = W.vx[i] - W.ivx[i], ry = W.vy[i] - W.ivy[i], rz = W.vz[i] - W.ivz[i];
      R.mx[nm] = X; R.my[nm] = -Y; R.mz[nm] = z; R.mYaw[nm] = -Math.atan2(ry, rx); R.mPitch[nm] = Math.atan2(rz, Math.sqrt(rx * rx + ry * ry) || 1);
      R.mSide[nm] = W.stronaP[i] === 3 ? 0 : 1; R.mRadius[nm] = pr > rMin ? pr : rMin;
      nm++;
    }
    R.missileCount = nm;
    if (this.ukryj.partie) { R.count = 0; R.bombCount = 0; R.missileCount = 0; }
    if (this.ukryj.kreski) odc = 0;
    const kam = this.kam;
    kam.x = cam.x; kam.y = cam.y; kam.zoom = cam.zoom;
    this.f3d.update(R, kam, ctx.uklad?.SUN || null, this.lod);
    const geo = this.kreski.geometry;
    geo.setDrawRange(0, odc * 2);
    if (odc) {
      zbierzZakres(this.aPoz, 0, odc * 6); zbierzZakres(this.aKol, 0, odc * 6);
    }
    this.kreski.visible = odc > 0;
    this.stat.maszyny = m; this.stat.odcinki = odc; this.stat.odcinkiOkretow = this.ukryj.kreski ? 0 : odcOkr; this.stat.ms = performance.now() - t0;
  }

  /**
   * Kreski okrętów (gracz i pozostałe) od indeksu 0: rama obrazu tej klatki (`okr3d.obrazy` — chwila obrazu, jak
   * `daneOkretu` interfejsu), strona jak interfejs (`stronaInterfejsu`), w skoku / hipercruisie gracza gasną. Zwraca liczbę odcinków.
   */
  _kreskiOkretow(czasObrazu, gx, gy, gz, zPl) {
    const ctx = this.ctx, fiz = ctx.fiz, okr = ctx.okr3d;
    const dt = this._tSkok == null ? 0 : Math.min(0.1, Math.max(0, czasObrazu - this._tSkok));
    this._tSkok = czasObrazu;
    this.mSkok = krokMnoznika(this.mSkok, napedBlokujeKreski(fiz.napedStan) || fiz.torStan?.trzyma ? 0 : 1, dt);     // także na platformie toru, 3600 m pod płaszczyzną
    let k = 0, ile = 0;
    const L = fiz.okrety, obrazy = okr ? okr.obrazy : null;
    if (!L || !obrazy || !(this.mSkok > 0)) { this.stat.okretyZKreska = 0; return 0; }
    const d = this._dOk, o = this._o;
    o.x = gx; o.y = gy; o.z = gz;
    for (let i = 0; i < L.length && ile < MAKS_OKRETOW; i++) {
      const ok = L[i], ob = obrazy[i];
      if (!ob || ob.okret !== ok || !ob.rama) continue;          // okręt bez obrazu tej klatki (dodany przed synchronizacją)
      const gracz = ok === fiz.gracz;
      if (gracz && okr.pokazGracza === false) continue;
      // Gracz przechodzi na lokalny pion. Odcinek do ekliptyki miałby
      // nawet tysiące km i przecinał powierzchnię oraz chmury.
      let mnoznik = this.mSkok;
      if (gracz && fiz.atmosfera) {
        const t = Math.min(1,(fiz.atmosfera.h-LOT_LOKALNY)/(KRES-LOT_LOKALNY));
        if (t <= 0) continue;
        mnoznik *= t*t*(3-2*t);
      }
      const R = ob.rama, ob2 = ok.d.obrys;
      d.x = R.pos[0]; d.y = R.pos[1]; d.z = R.pos[2]; d.yaw = yawZMacierzy(R.R);
      d.dlugosc = ob2 ? ob2.x1 - ob2.x0 : 2 * (ok.d.promien || 100);
      d.wys = ob2 && Number.isFinite(ob2.z1 - ob2.z0) ? ob2.z1 - ob2.z0 : (ok.d.promien || 100) * 0.5;
      d.strona = gracz ? 'gracz' : stronaInterfejsu(ok.strona, ok.d.klucz);
      d.zniszczony = !!ok.zniszczony;
      const k1 = kreskaOkretu(this.poz, this.kol, k, MAKS_OKRETOW * ODCINKI_OKRETU, d, o, zPl, mnoznik);
      if (k1 > k) ile++;
      k = k1;
    }
    this.stat.okretyZKreska = ile;
    return k;
  }

  _odc(k, x0, y0, z0, x1, y1, z1, kol, a0, a1) {
    const P = this.poz, C = this.kol, o = k * 6;
    P[o] = x0; P[o + 1] = y0; P[o + 2] = z0; P[o + 3] = x1; P[o + 4] = y1; P[o + 5] = z1;
    C[o] = kol[0] * a0; C[o + 1] = kol[1] * a0; C[o + 2] = kol[2] * a0; C[o + 3] = kol[0] * a1; C[o + 4] = kol[1] * a1; C[o + 5] = kol[2] * a1;
    return k + 1;
  }

  poResecie() { this._ostZd = null; this.ramka.count = 0; this.autoLod.fill(-1); }
}
