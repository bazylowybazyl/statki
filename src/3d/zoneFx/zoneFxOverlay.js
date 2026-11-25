// src/3d/zoneFx/zoneFxOverlay.js
//
// Efekty przejść strefy międzygwiezdnej — OBRAZ (three r183 WebGPU, TSL). Jeden materiał pełnoekranowy (graf RAZ na
// egzemplarz `ZoneFxOverlay`, wszystkie wartości w uniformach) + węzeł REFRAKCJI:
//
//   • CZOŁO BŁYSKU — światło wylewa się z kotwicy (statek albo cel: gwiazda układu, punkt kontaktu) i zakrywa kadr;
//     zakrycie piksela = 1 − smoothstep(R − miękkość, R, d), d = odległość od kotwicy w jednostkach kadru (0 — najbliższy
//     piksel kadru, 1 — najdalszy róg), metryka wydłużona wzdłuż kursu; w zerwaniu tunelu brzeg poszarpany w pasy
//     wzdłuż kursu. Barwa: biel-błękit skoku gracza (HDR) z udziałem barwy celu albo ciemna kurtyna (mapa).
//   • SMUGI TUNELU — trzy warstwy smug RÓWNOLEGŁYCH do kursu w osiach ekranu (bez punktu zbiegu — jak boki kadru
//     skoku gracza, reguła `warp-efekty`), płynące przeciw kursowi; długość i siła z uniformów, faza z czasu przejścia.
//   • BLASK GWIAZDY układu — rdzeń HDR i poświata w miejscu gwiazdy, promień z widoku (ly × zoom): przy 2000 px/ly
//     wypełnia kadr, przy zoomie lotu schodzi do znaku mapy.
//   • BLASK PRZY STATKU przed błyskiem (smuga światła wzdłuż kursu) i ALARM (winieta w barwie bandy, pod progiem bloomu).
//   • REFRAKCJA (`distortNode` — przesunięcie próbki w px bufora, osie ekranu): fala od kotwicy (sama refrakcja, bez
//     jasnego pierścienia) i ZERWANIE — pasy obrazu w poprzek kursu przesunięte w bok (smugi i mapa łamią się razem).
//
// Wyjście materiału: rgb „premultiplied” + alfa = zakrycie; mieszanie (One, OneMinusSrcAlpha): scena × (1 − zakrycie)
// + rgb. Siatka leży w scenie PRZED postem (bloom gry łapie emitery > 1), nie na warstwie nakładki HUD (ta jest bez
// bloomu). Moduł nie tworzy renderera, celów ani passów; nie czyta `window`, DOM ani `Math.random`.
//
// Wpięcie w grę (później): siatka w scenie strefy i w passie układu, wartości z `RenderWorld.zoneTransition`;
// refrakcja przez warstwę DIST — `createDistortMaterial()` (px w osiach sceny, gra próbkuje p − o).
import * as THREE from 'three/webgpu';
import {
  Fn, abs, clamp, dot, exp, float, floor, int, length, max, min, mix, positionGeometry, screenCoordinate, smoothstep, sqrt,
  step, uint, uniform, vec2, vec3, vec4
} from 'three/tsl';
import { ZONE_FX_FRONT } from './zoneFxLook.js';

/** Warstwy smug: szerokość kolumny [px CSS], okres wzdłuż kursu [px], długość (ułamek okresu przy pełnej długości),
 *  prędkość względna, pół-szerokość smugi [px], jasność, zajętość kolumn. Daleka — cienka i wolna, bliska — gruba i szybka. */
export const ZONE_FX_STREAK_LAYERS = Object.freeze([
  Object.freeze({ w: 30, period: 1500, len: 0.5, speed: 0.55, half: 0.8, gain: 0.45, occ: 0.55, salt: 11 }),
  Object.freeze({ w: 54, period: 2200, len: 0.62, speed: 1.0, half: 1.1, gain: 0.8, occ: 0.48, salt: 23 }),
  Object.freeze({ w: 104, period: 3100, len: 0.74, speed: 1.75, half: 1.6, gain: 1.15, occ: 0.4, salt: 37 })
]);
/** Barwy: błysk skoku (biel-błękit, HDR), ciemna kurtyna mapy. */
export const ZONE_FX_COLORS = Object.freeze({
  flash: [1.75, 2.0, 2.5], dark: [0.002, 0.003, 0.006],
  /** Błysk z barwą celu: brzeg = barwa² × tintGain, wnętrze = barwa × hotTint + hot, szerokość brzegu (jedn. kadru). */
  tintGain: 1.6, hotTint: 1.3, hot: [1.25, 1.1, 0.95], rim: 0.4,
  /** Miękki blask gwiazdy (granica układu) — światło ze źródła, nie płaska zasłona: przy gwieździe JĄDRO (barwa ×
   *  softCore + 0,05 — na progu bloomu), dalej ŚRODEK (barwa^p × softGain + barwa × softLift — nasycony, pod progiem;
   *  p = 1 + softSat × najsłabsza składowa barwy: blada gwiazda ~3, mocno barwna ~1 — bez plamy czystej farby),
   *  przy czole BRZEG (barwa^(p+1) × softRim — ciemny, nasycony). Potęgi: ACES rozjaśnia i odbarwia półtony — blada barwa
   *  gwiazdy × 0,8 wychodziła kremową bielą na cały kadr („biała kurtyna”). `softCoreReach` — zasięg jądra w
   *  jednostkach drogi czoła (0 przy kotwicy … 1 w najdalszym rogu). */
  softCore: 1.0, softGain: 0.6, softLift: 0.06, softRim: 0.3, softCoreReach: 0.55, softSat: 2.7
});
/** Zerwanie: pasy w poprzek kursu [px CSS] — drobne (komórki) i grube. */
const SHEAR = Object.freeze({ fine: 74, fineAcross: 420, coarse: 230 });
/** Poszarpanie czoła: pasy wzdłuż kursu [px CSS] i zasięg (jednostki kadru). */
const JAG = Object.freeze({ fine: 38, coarse: 150, reach: 0.55 });
export const ZONE_FX_RENDER_ORDER = 100000;
/** Pas przy krawędzi kadru [px CSS], w którym refrakcja gaśnie — większy niż największe przesunięcie (30 px). */
export const ZONE_FX_EDGE_FADE = 48;

// lowbias32 na u32 (wejścia całkowite — wynik nie zależy od kompilatora).
const mix32 = (x) => {
  const h = x.toVar();
  h.assign(h.bitXor(h.shiftRight(uint(16))));
  h.assign(h.mul(uint(0x7feb352d)));
  h.assign(h.bitXor(h.shiftRight(uint(15))));
  h.assign(h.mul(uint(0x846ca68b)));
  h.assign(h.bitXor(h.shiftRight(uint(16))));
  return h;
};
/** Hasz 0…1 z komórki całkowitej (węzeł int) i soli (liczba JS) + ziarna przejścia (węzeł uint). */
const hash1 = (i, salt, seed) => float(mix32(uint(i).mul(uint(0x9e3779b1)).bitXor(uint(salt >>> 0)).bitXor(seed))).mul(1.0 / 4294967296.0);
const hash2 = (i, j, salt, seed) => float(mix32(uint(i).mul(uint(0x8da6b343)).bitXor(uint(j).mul(uint(0xd8163841))).bitXor(uint(salt >>> 0)).bitXor(seed))).mul(1.0 / 4294967296.0);

function newUniforms() {
  return {
    /** Bufor [px] i px bufora na px CSS. */
    res: uniform(new THREE.Vector2(1920, 1080)),
    px: uniform(1),
    /** Statek [px bufora, y w dół] i kurs na ekranie (jednostkowy, y w dół). */
    ship: uniform(new THREE.Vector2(960, 540)),
    dir: uniform(new THREE.Vector2(0, -1)),
    /** Czoło: kotwica xy [px bufora], promień R, wydłużenie. */
    front: uniform(new THREE.Vector4(960, 540, 0, 1)),
    /** Czoło: odległość najbliższego i najdalszego piksela kadru w metryce czoła [px bufora], poszarpanie, kurtyna równa. */
    frontB: uniform(new THREE.Vector4(0, 1000, 0, 0)),
    /** Ton (0 — błysk, 1 — ciemna kurtyna), udział barwy celu w błysku, blask przy statku, alarm. */
    tone: uniform(new THREE.Vector4(0, 0, 0, 0)),
    /** Smugi: siła, długość 0…1, faza [px CSS]; w — miękki blask zamiast błysku (0 / 1). */
    streak: uniform(new THREE.Vector4(0, 0, 0, 0)),
    /** Gwiazda: xy [px bufora], promień [px bufora], siła. */
    star: uniform(new THREE.Vector4(960, 540, 100, 0)),
    /** Fala refrakcji: środek xy [px bufora], promień [px bufora], amplituda [px bufora]. */
    ring: uniform(new THREE.Vector4(960, 540, 0, 0)),
    /** Zerwanie [px bufora]. */
    shear: uniform(0),
    tint: uniform(new THREE.Vector3(0.62, 0.8, 1.0)),
    /** Barwa nasycona miękkiego blasku: barwa^p, p = 1 + softSat × najsłabsza składowa (liczona w `apply`). */
    tintSat: uniform(new THREE.Vector3(0.3, 0.55, 1.0)),
    seed: uniform(0, 'uint')
  };
}

export class ZoneFxOverlay {
  constructor() {
    this.U = newUniforms();
    this.material = this._buildMaterial();
    /** Przesunięcie próbki sceny [px bufora, osie ekranu: x w prawo, y w dół] — próbka z P + przesunięcie. */
    this.distortNode = this._buildDistort();
    this.meshes = [];
    this._distortMaterial = null;
  }

  // ── współrzędne kursu: (wzdłuż, w poprzek) [px CSS] względem statku ────────────────────────────────────────────────
  _course() {
    const U = this.U;
    const rel = screenCoordinate.xy.sub(U.ship).div(U.px);
    const a = dot(rel, U.dir);
    const v = dot(rel, vec2(U.dir.y.negate(), U.dir.x));
    return { a, v };
  }

  _buildMaterial() {
    const U = this.U;
    const mat = new THREE.NodeMaterial();
    mat.name = 'ZoneFx:nakladka';
    mat.transparent = true;
    mat.depthTest = false;
    mat.depthWrite = false;
    mat.forceSinglePass = true;
    mat.blending = THREE.CustomBlending;
    mat.blendEquation = THREE.AddEquation;
    mat.blendSrc = THREE.OneFactor;
    mat.blendDst = THREE.OneMinusSrcAlphaFactor;
    mat.blendSrcAlpha = THREE.OneFactor;
    mat.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
    mat.premultipliedAlpha = false;
    mat.vertexNode = vec4(positionGeometry.xy, 0.0, 1.0);
    mat.fragmentNode = Fn(() => {
      const P = screenCoordinate.xy.toVar();
      const c = this._course();
      const a = c.a.toVar();
      const v = c.v.toVar();
      const perp = vec2(U.dir.y.negate(), U.dir.x);

      // ── smugi tunelu ──
      const streaks = vec3(0.0).toVar();
      for (const L of ZONE_FX_STREAK_LAYERS) {
        const g = v.div(L.w).toVar();
        const col = floor(g).toVar();
        const ci = int(col);
        const h0 = hash1(ci, L.salt, U.seed);
        const h1 = hash1(ci, L.salt + 1, U.seed);
        const h2 = hash1(ci, L.salt + 2, U.seed).toVar();
        const h3 = hash1(ci, L.salt + 3, U.seed);
        const across = g.sub(col).sub(h1.mul(0.6).add(0.2)).mul(L.w / L.half);
        const prof = exp(across.mul(across).negate());
        const s0 = a.add(U.streak.z.mul(L.speed)).div(L.period).add(h3);
        const s = s0.sub(floor(s0));
        const len = max(U.streak.y.mul(L.len).mul(h2.mul(0.9).add(0.45)), 0.002);
        const k = s.div(len);
        const q = clamp(k.mul(float(1.0).sub(k)).mul(4.0), 0.0, 1.0);
        const on = step(h0, L.occ);
        const b = prof.mul(q).mul(q).mul(on).mul(h2.mul(h2).mul(1.7).add(0.3)).mul(L.gain);
        streaks.addAssign(mix(vec3(0.58, 0.76, 1.0), vec3(1.0, 0.97, 0.92), h1).mul(b));
      }
      // Oś kursu czytelna: przy statku smugi słabsze.
      const axis = smoothstep(18.0, 240.0, abs(v)).mul(0.72).add(0.28);
      const tintHot = U.tint.mul(1.5).add(0.25);
      const add = streaks.mul(mix(vec3(1.0), tintHot, 0.45)).mul(axis).mul(U.streak.x).toVar();

      // ── blask gwiazdy układu ──
      const rs = length(P.sub(U.star.xy)).div(max(U.star.z, 1.0));
      const core = exp(rs.mul(rs).mul(-3.0)).mul(2.6);
      const halo = exp(rs.mul(-2.2)).mul(0.34);
      // Szeroka poświata: gwiazda poza kadrem (za rufą przy 2000 px/ly) nadal świeci w kadr.
      const wide = exp(rs.mul(-0.5)).mul(0.11);
      add.addAssign(U.tint.mul(core.add(halo).add(wide)).add(vec3(core.mul(0.55))).mul(U.star.w));

      // ── blask przy statku przed błyskiem: smuga światła wzdłuż kursu ──
      const gl = exp(sqrt(a.mul(a).mul(1.0 / 36.0).add(v.mul(v))).mul(-1.0 / 46.0));
      add.addAssign(vec3(0.7, 0.85, 1.0).mul(gl).mul(U.tone.z).mul(2.4));

      // ── alarm: wąska winieta w barwie celu przy krawędziach kadru (pod progiem bloomu; barwa do kwadratu —
      //    jasna czerwień z zielenią po ACES wychodzi łososiowa) ──
      const e = max(abs(P.div(U.res).sub(0.5)).mul(2.0).sub(0.74), vec2(0.0)).div(0.26);
      const edge = clamp(length(e), 0.0, 1.0);
      add.addAssign(U.tint.mul(U.tint).mul(edge.mul(edge).mul(edge)).mul(U.tone.w).mul(0.27));

      // ── czoło błysku ──
      const q0 = P.sub(U.front.xy);
      const qa = dot(q0, U.dir).div(max(U.front.w, 0.05));
      const qp = dot(q0, perp);
      const m = sqrt(qa.mul(qa).add(qp.mul(qp)));
      const d0 = clamp(m.sub(U.frontB.x).div(max(U.frontB.y.sub(U.frontB.x), 1.0)), 0.0, 1.0);
      // Poszarpanie: pasy wzdłuż kursu sięgają dalej niż czoło (tylko w przód — pełne zakrycie zostaje pełne).
      const jf = hash1(int(floor(v.div(JAG.fine))), 71, U.seed);
      const jc = hash1(int(floor(v.div(JAG.coarse))), 73, U.seed);
      const d = d0.sub(jf.mul(0.45).add(jc.mul(0.55)).mul(JAG.reach).mul(U.frontB.z));
      const R = U.front.z;
      const lit = step(1e-4, R);
      const cov = max(float(1.0).sub(smoothstep(R.sub(ZONE_FX_FRONT.soft), R, d)).mul(lit), U.frontB.w).toVar();
      // Błysk w barwie celu: BRZEG czoła niesie barwę (do kwadratu — czysta, bez bieli: czerwień bandy zamiast
      // łososiowego różu), WNĘTRZE jest rozżarzone do bieli z odcieniem — pełne zakrycie to zawsze jasny kadr.
      const inner = smoothstep(0.0, ZONE_FX_COLORS.rim, R.sub(d));
      const base = vec3(...ZONE_FX_COLORS.flash);
      const rimCol = mix(base, U.tint.mul(U.tint).mul(ZONE_FX_COLORS.tintGain), U.tone.y);
      const hotCol = mix(base, U.tint.mul(ZONE_FX_COLORS.hotTint).add(vec3(...ZONE_FX_COLORS.hot)), U.tone.y);
      // Miękki blask gwiazdy (granica układu): jądro przy kotwicy → nasycony środek → ciemny brzeg czoła.
      // barwa nasycona liczona na CPU (`apply`: barwa^p, p z najsłabszej składowej) — w shaderze bez pow()
      const t3 = U.tintSat;
      const softMid = t3.mul(ZONE_FX_COLORS.softGain).add(U.tint.mul(ZONE_FX_COLORS.softLift));
      const softCore = U.tint.mul(ZONE_FX_COLORS.softCore).add(0.05);
      const softBody = mix(softCore, softMid, smoothstep(0.0, ZONE_FX_COLORS.softCoreReach, d0));
      const softCol = mix(t3.mul(U.tint).mul(ZONE_FX_COLORS.softRim), softBody, inner);
      const flashCol = mix(mix(rimCol, hotCol, inner), softCol, U.streak.w);
      const coverCol = mix(flashCol, vec3(...ZONE_FX_COLORS.dark), U.tone.x);
      const rgb = coverCol.mul(cov).add(add.mul(float(1.0).sub(cov)));
      return vec4(max(rgb, vec3(0.0)), cov);
    })();
    return mat;
  }

  _buildDistort() {
    const U = this.U;
    return Fn(() => {
      const P = screenCoordinate.xy.toVar();
      const c = this._course();
      const a = c.a.toVar();
      const v = c.v.toVar();
      const perp = vec2(U.dir.y.negate(), U.dir.x);
      // Fala: pochodna gaussa wokół promienia — pierścień soczewki (ściska przed sobą, rozciąga za sobą).
      const q = P.sub(U.ring.xy).toVar();
      const r = max(length(q), 1.0).toVar();
      const w = U.px.mul(56.0).add(U.ring.z.mul(0.11));
      const x = r.sub(U.ring.z).div(w);
      const ringOff = q.div(r).mul(x.mul(exp(x.mul(x).negate())).mul(2.33).mul(U.ring.w));
      // Zerwanie: komórki (pas w poprzek kursu × odcinek w bok) i grube pasy — każdy przesunięty w bok o hasz.
      const fi = int(floor(a.div(SHEAR.fine)));
      const fj = int(floor(v.div(SHEAR.fineAcross).add(float(0.37))));
      const k = hash2(fi, fj, 91, U.seed).sub(0.5).mul(1.2).add(hash1(int(floor(a.div(SHEAR.coarse))), 97, U.seed).sub(0.5).mul(0.8));
      // Przy samej krawędzi kadru przesunięcie gaśnie (próbka spoza kadru rozciąga albo odbija brzeg obrazu).
      const edgeD = min(min(P.x, U.res.x.sub(P.x)), min(P.y, U.res.y.sub(P.y)));
      const edgeK = clamp(edgeD.div(U.px.mul(ZONE_FX_EDGE_FADE)), 0.0, 1.0);
      return ringOff.add(perp.mul(k.mul(U.shear))).mul(edgeK);
    })();
  }

  /** Siatka pełnoekranowa nakładki (kilka siatek dzieli jeden materiał — po jednej na scenę). */
  createMesh() {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    mesh.name = 'ZoneFx:nakladka';
    mesh.frustumCulled = false;
    mesh.renderOrder = ZONE_FX_RENDER_ORDER;
    mesh.visible = false;
    this.meshes.push(mesh);
    return mesh;
  }

  /**
   * Materiał warstwy DIST gry: przesunięcie w px w osiach SCENY (x w prawo, y w górę), „uber” próbkuje UV +
   * (−o.x, +o.y) / rozmiar (`src/3d/tsl/postGry.js`, `layerOff`) — stąd o = (−sx, +sy) dla przesunięcia próbki
   * (sx, sy) w osiach ekranu. Demo stosuje `distortNode` wprost w swoim poście.
   */
  createDistortMaterial() {
    if (this._distortMaterial) return this._distortMaterial;
    const mat = new THREE.NodeMaterial();
    mat.name = 'ZoneFx:refrakcja';
    mat.transparent = true;
    mat.depthTest = false;
    mat.depthWrite = false;
    mat.forceSinglePass = true;
    mat.blending = THREE.CustomBlending;
    mat.blendEquation = THREE.AddEquation;
    mat.blendSrc = THREE.OneFactor;
    mat.blendDst = THREE.OneFactor;
    mat.premultipliedAlpha = false;
    mat.vertexNode = vec4(positionGeometry.xy, 0.0, 1.0);
    // B < 0: „uber” gry nie rozszczepia barw tej refrakcji (aberracja warstwy DIST ×0,12 robiła z łamanych smug tęczę;
    // demo jej nie ma) — src/3d/tsl/postGry.js, `cloakRefract`.
    mat.fragmentNode = Fn(() => {
      const d = this.distortNode.toVar();
      return vec4(d.x.negate(), d.y, step(1e-3, abs(d.x).add(abs(d.y))).mul(-0.01), 0.0);
    })();
    this._distortMaterial = mat;
    return mat;
  }

  /**
   * Stan klatki: rekord wyglądu (`zoneFxLook`) + widok.
   * @param {object} look — rekord z `zoneFxLook`
   * @param {{ width: number, height: number, pxScale?: number, shipX: number, shipY: number, anchorX?: number,
   *   anchorY?: number, dirX: number, dirY: number, starX?: number, starY?: number, starRadius?: number, seed?: number }} view
   *   — px CSS od lewego górnego rogu; `anchor` = cel czoła i fali (gwiazda układu, punkt kontaktu), `star` = gwiazda
   *   blasku (domyślnie kotwica), `starRadius` = promień blasku [px CSS] (ly × zoom).
   * @returns {boolean} czy nakładka rysuje
   */
  apply(look, view) {
    const U = this.U;
    const on = look.active > 0 && (look.frontR > 0 || look.flat > 0 || look.streak > 0 || look.star > 0 || look.glow > 0 || look.alarm > 0);
    for (const m of this.meshes) m.visible = on;
    const k = view.pxScale || 1;
    const W = view.width;
    const H = view.height;
    U.res.value.set(W * k, H * k);
    U.px.value = k;
    U.ship.value.set(view.shipX * k, view.shipY * k);
    let dx = view.dirX;
    let dy = view.dirY;
    const dl = Math.sqrt(dx * dx + dy * dy);
    if (dl > 1e-6) { dx /= dl; dy /= dl; } else { dx = 0; dy = -1; }
    U.dir.value.set(dx, dy);
    const ax = view.anchorX ?? view.shipX;
    const ay = view.anchorY ?? view.shipY;
    // Czoło: kotwica i zasięg kadru w jego metryce.
    const fx = view.shipX + (ax - view.shipX) * look.frontAnchor;
    const fy = view.shipY + (ay - view.shipY) * look.frontAnchor;
    const st = Math.max(0.05, look.frontStretch);
    const reach = frontReach(fx, fy, dx, dy, st, W, H, REACH);
    U.front.value.set(fx * k, fy * k, look.frontR, st);
    U.frontB.value.set(reach.min * k, reach.max * k, look.frontJag, look.flat);
    U.tone.value.set(look.tone, look.flashTint, look.glow, look.alarm);
    U.streak.value.set(look.streak, look.streakLen, look.streakPhase, look.soft || 0);
    U.star.value.set((view.starX ?? ax) * k, (view.starY ?? ay) * k, Math.max(1, (view.starRadius || 0) * k), look.star);
    const rx = view.shipX + (ax - view.shipX) * look.ringAnchor;
    const ry = view.shipY + (ay - view.shipY) * look.ringAnchor;
    const halfDiag = 0.5 * Math.sqrt(W * W + H * H);
    U.ring.value.set(rx * k, ry * k, look.ringR * halfDiag * k, look.ringAmp * k);
    U.shear.value = look.shear * k;
    U.tint.value.set(look.tintR, look.tintG, look.tintB);
    const tr = Math.max(1e-4, look.tintR);
    const tg = Math.max(1e-4, look.tintG);
    const tb = Math.max(1e-4, look.tintB);
    const sat = 1 + ZONE_FX_COLORS.softSat * Math.min(tr, tg, tb, 1);
    U.tintSat.value.set(Math.pow(tr, sat), Math.pow(tg, sat), Math.pow(tb, sat));
    U.seed.value = (view.seed >>> 0) || 0;
    return on;
  }

  /** Czy refrakcja ma w tej klatce zawartość (gra zgłasza wtedy warstwę DIST). */
  distortActive(look) {
    return look.active > 0 && (look.ringAmp > 0 || look.shear > 0);
  }
}

const REACH = { min: 0, max: 1 };
/**
 * Zasięg kadru w metryce czoła (wydłużonej `stretch` × wzdłuż kursu): odległość od kotwicy do najbliższego i
 * najdalszego punktu prostokąta kadru [px CSS]. Lustro wzoru shadera; czysta funkcja (test).
 */
export function frontReach(fx, fy, dx, dy, stretch, W, H, out = { min: 0, max: 1 }) {
  let mx = 0;
  let mn = Infinity;
  const inside = fx >= 0 && fx <= W && fy >= 0 && fy <= H;
  let px0 = 0;
  let py0 = 0;
  for (let i = 0; i <= 4; i++) {
    const cx = (i === 1 || i === 2) ? W : 0;
    const cy = (i === 2 || i === 3) ? H : 0;
    const qx = cx - fx;
    const qy = cy - fy;
    const ta = (qx * dx + qy * dy) / stretch;
    const tp = -qx * dy + qy * dx;
    if (i < 4) mx = Math.max(mx, Math.sqrt(ta * ta + tp * tp));
    if (i > 0) {
      // odległość początku układu od odcinka (px0, py0) – (ta, tp)
      const ex = ta - px0;
      const ey = tp - py0;
      const ee = ex * ex + ey * ey;
      const t = ee > 0 ? Math.max(0, Math.min(1, -(px0 * ex + py0 * ey) / ee)) : 0;
      const nx = px0 + ex * t;
      const ny = py0 + ey * t;
      mn = Math.min(mn, Math.sqrt(nx * nx + ny * ny));
    }
    px0 = ta;
    py0 = tp;
  }
  out.min = inside ? 0 : mn;
  out.max = Math.max(mx, out.min + 1);
  return out;
}
