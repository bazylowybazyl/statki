// NOWA GRA (krok 1, 2026-12-13): obraz okrętów na szkielecie w Core3D — kopia `dema/statki-szkielet/obraz/dysze3D.js` (demo zostaje
// bez zmian, ocenia w nim użytkownik). Zmiany względem dema opisane w `src/3d/okretySzkielet/obrazOkretow.js` i regule `gra-3d`.
// Demo „okręt na szkielecie z płytami” — DYSZE PIONOWE I BOCZNE w obrazie (lot 3D, 12-09: „Góra dół — silniki na
// górze (żeby pchały w dół), silniki na dole (żeby pchały do góry), boczne już mamy”).
//
// Struga = efekt dysz SIDE GRY (`src/3d/sideJets3D.js`): ten sam materiał (fragment — pióropusz próżniowy z dyskiem
// wylotu, rdzeniem i włóknami szumu `fxNoise.tile2D`), ten sam rekord instancji (`SideJetInternals.STRIDE / ATTRS`),
// ten sam automat zaworu (`stepSideJet`: impulsy PWM, zapłon, moc) i palety (`SIDE_JET_PALETTES`, Atlas — plazma).
// Jedyna zmiana: wierzchołek. Gra kładzie strugę w płaszczyźnie (kierunek tylko x, y — dysze SIDE leżą na burtach);
// tu kierunek ma pion (wolne pole `iJetF.w` = dz), a kwad obraca się wokół osi dyszy twarzą do kamery (oś × kierunek
// kamery, uniform `uKamera`) — struga w górę i w dół widoczna w kamerze pochylonej i swobodnej.
// Tuleja: mała ciemna obudowa z geometrii dema (walec), dopóki obudów nie ma w modelu (praca w Blenderze).
// Dysza jedzie z PŁYTĄ, na której stoi (poza płyty z `StanPlyt`), i gaśnie, gdy płyta odpadnie.
import * as THREE from 'three/webgpu';
import { Fn, attribute, cross, length, max, normalize, positionGeometry, select, uniform, varyingProperty, vec3, vec4 } from 'three/tsl';
import { SideJetInternals, SIDE_JET_TUNE as T, SIDE_JET_PALETTES, createSideJetState, stepSideJet } from '../sideJets3D.js';
import { fxNoise } from '../fx/noise.js';
import { STRUGA_LOTU } from '../../okrety-szkielet/lot.js';
import { POZA_FLOAT } from '../../okrety-szkielet/plyty/plyty.js';

const { makeJetMaterial, STRIDE, ATTRS } = SideJetInternals;
/** Paleta strug Atlasa (MAIN_EXHAUST_PALETTES: 1 — plazma). */
export const PALETA_DYSZ = 1;

/** Materiał strugi gry z wierzchołkiem 3D (kierunek z pionem, kwad do kamery). uKamera — kierunek patrzenia (świat). */
export function materialStrugi3D(uKamera) {
  const m = makeJetMaterial(fxNoise.tile2D());
  m.name = 'statkiSzkielet/dysze (SideJets 3D)';
  const A = attribute('iJetA', 'vec4'), B = attribute('iJetB', 'vec4'), F = attribute('iJetF', 'vec4');
  // te same varyingi co wierzchołek gry (nazwy — fragment gry je czyta)
  const vST = varyingProperty('vec4', 'vSjST'), vC = varyingProperty('vec4', 'vSjC'), vCore = varyingProperty('vec4', 'vSjCore');
  const vBody = varyingProperty('vec4', 'vSjBody'), vEdge = varyingProperty('vec3', 'vSjEdge');
  m.positionNode = Fn(() => {
    const q = positionGeometry.xy;
    const s = q.y.add(0.5).mul(1.12).sub(0.12);
    const t = q.x.mul(2.0);
    const dir = normalize(vec3(B.x, B.y, F.w)).toVar();
    const a0 = cross(dir, uKamera).toVar();
    const al = length(a0);
    // oś wzdłuż kierunku kamery (struga prosto w obiektyw) — szerokość w dowolnej prostopadłej
    const across = select(al.greaterThan(1e-3), a0.div(max(al, 1e-3)), normalize(cross(dir, vec3(0.0, 1.0, 0.001))));
    const p = A.xyz.add(dir.mul(s.mul(A.w))).add(across.mul(t.mul(B.z)));
    vST.assign(vec4(s, t, B.w.div(max(B.z, 1e-3)), 0.0));
    vC.assign(attribute('iJetC', 'vec4'));
    vCore.assign(attribute('iJetD', 'vec4'));
    vBody.assign(attribute('iJetE', 'vec4'));
    vEdge.assign(F.xyz);
    return p;
  })();
  return m;
}

function geometriaStrug(n) {
  const base = new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(base.index);
  g.setAttribute('position', base.getAttribute('position'));
  g.setAttribute('uv', base.getAttribute('uv'));
  const arr = new Float32Array(Math.max(1, n) * STRIDE);
  const buf = new THREE.InstancedInterleavedBuffer(arr, STRIDE, 1);
  for (const [name, offset] of ATTRS) g.setAttribute(name, new THREE.InterleavedBufferAttribute(buf, 4, offset));
  g.instanceCount = 0;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  return { g, arr, buf };
}

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
/**
 * Zawór pracy AUTOMATU (utrzymanie wysokości, hamowanie obrotu) z histerezą na wygładzonym sterze: otwiera się od `wl`,
 * zamyka poniżej `wyl`. Zgłoszenie 12-10 („silniki side włączają się / wyłączają”): w zakręcie `ster.pion` skakał co krok
 * 0,02 ↔ 0,09 (szum prędkości pionowej z fizyki), wygładzony ~0,05 — wokół progu zaworu gry (0,03): dysze dolne zapalały
 * się i gasły bez wejścia pilota. Wejście pilota (R / F, Q / E, A / D) omija histerezę — dysza rusza od razu.
 */
export const ZAWOR_AUTOMATU = Object.freeze({ wl: 0.12, wyl: 0.06 });
const _p = [0, 0, 0], _d = [0, 0, 0], _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0);

/**
 * Dysze jednego okrętu: rozstaw (układ modelu, `rozstawDysz` / rejestr), przypięcie do najbliższej płyty, stany zaworów.
 * okret — OkretSzkieletu (d.com, stan.M — środki płyt w ramie P0).
 */
export class DyszeOkretu {
  constructor(okret, rozstaw) {
    this.okret = okret;
    const com = okret.d.com, M = okret.stan.M;
    this.lista = [];
    const dodaj = (w, dx, dy, dz, grupa) => {
      const p = [w.x - com[0], w.y - com[1], w.z - com[2]];
      // płyta pod dyszą: najbliższy środek obiektu (rama P0)
      let o = -1, bd = Infinity;
      for (let i = 0; i < M.n; i++) {
        const ex = M.srodek[i * 3] - p[0], ey = M.srodek[i * 3 + 1] - p[1], ez = M.srodek[i * 3 + 2] - p[2];
        const q = ex * ex + ey * ey + ez * ez;
        if (q < bd) { bd = q; o = i; }
      }
      this.lista.push({ p, d: [dx, dy, dz], r: w.r || 12, grupa, plyta: o, stan: createSideJetState(), ster: 0, wl: false });
    };
    for (const w of rozstaw.pion || []) dodaj(w, 0, 0, w.nz, w.nz > 0 ? 'gora' : 'dol');
    for (const w of rozstaw.bok || []) dodaj(w, 0, w.ny, 0, w.x >= 0 ? (w.ny > 0 ? 'dziobL' : 'dziobP') : (w.ny > 0 ? 'rufaL' : 'rufaP'));
  }
  /**
   * Ciąg każdej dyszy z wejścia lotu: ster = { pion (−1 … 1, + w górę), bok (+ w lewo), obrot (+ przeciwnie do
   * zegara) } — przyspieszenia z modelu lotu w udziałach tabeli. Wygładzanie jak struga MAIN (`STRUGA_LOTU`).
   * wejscie — klawisze pilota (`ScenaSzkieletu.wejscie`): dysza grupy, którą pilot steruje wprost, pomija histerezę automatu.
   */
  steruj(ster, dt, wejscie = null) {
    const S = STRUGA_LOTU, Z = ZAWOR_AUTOMATU;
    for (const n of this.lista) {
      let cel = 0, pilot = false;
      // pion: w górę pchają dysze DOLNE (wydech w dół), w dół — GÓRNE
      if (n.grupa === 'dol') { cel = Math.max(0, ster.pion); pilot = !!wejscie?.gora; }
      else if (n.grupa === 'gora') { cel = Math.max(0, -ster.pion); pilot = !!wejscie?.dol; }
      else {
        pilot = !!(wejscie && (wejscie.lewo || wejscie.prawo || wejscie.bokL || wejscie.bokP));
        // bok: ciąg w lewo (+y) = wydech w prawo (−y); obrót CCW: dziób w lewo (wydech dziobu −y), rufa w prawo (+y)
        const ny = n.d[1];
        const bokCel = ster.bok > 0 ? (ny < 0 ? ster.bok : 0) : (ny > 0 ? -ster.bok : 0);
        const dziob = n.grupa === 'dziobL' || n.grupa === 'dziobP';
        const obr = ster.obrot;
        const obrCel = obr > 0 ? ((dziob ? ny < 0 : ny > 0) ? obr : 0) : ((dziob ? ny > 0 : ny < 0) ? -obr : 0);
        cel = Math.max(bokCel, obrCel);
      }
      cel = clamp01(cel);
      n.ster += (cel - n.ster) * (1 - Math.exp(-dt / (cel > n.ster ? S.narasta : S.opada)));
      n.wl = n.wl ? n.ster > Z.wyl : n.ster > Z.wl;
      // automat zaworu gry (impulsy PWM, zapłon, moc) — w kroku fizyki (60 Hz, powtarzalnie); obraz tylko czyta stan;
      // dysza na oderwanej płycie — zawór zamknięty
      const martwa = n.plyta >= 0 && this.okret.stan.stan[n.plyta] !== 0;
      stepSideJet(n.stan, martwa || !(n.wl || pilot) ? 0 : n.ster, dt);
    }
  }
}

/** Partia strug wszystkich dysz (jeden rysunek) i tuleje (jeden rysunek). */
export class DyszeObraz {
  constructor(maks = 128) {
    this.maks = maks;
    this.uKamera = uniform(new THREE.Vector3(0, 0.64, -0.77));
    const { g, arr, buf } = geometriaStrug(maks);
    this.geo = g; this.dane = arr; this.bufor = buf;
    this.material = materialStrugi3D(this.uKamera);
    this.siatka = new THREE.Mesh(g, this.material);
    this.siatka.name = 'dysze: strugi';
    this.siatka.frustumCulled = false;
    this.siatka.renderOrder = 6;
    const mt = new THREE.MeshStandardNodeMaterial({ color: 0x23272d, metalness: 0.55, roughness: 0.55 });
    mt.name = 'statkiSzkielet/dysze (tuleja)';
    this.tuleje = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1.15, 1, 14, 1, true), mt, maks);
    this.tuleje.name = 'dysze: tuleje';
    this.tuleje.frustumCulled = false;
    this.tuleje.count = 0;
    mt.side = THREE.DoubleSide;
    this.n = 0; this.nT = 0;
    this.stat = { dysze: 0, strugi: 0, zgaszone: 0, maxWsp: 0 };
    // AGENT (krok 2 — dług FLOAT32, 2026-12-13): POCZĄTEK PUL ZA GRACZEM — strugi i tuleje piszą do buforów float32
    // współrzędne względem `pocz` (układ fizyki, co klatkę rama gracza), siatki stoją w `pocz` (macierz w double na CPU).
    // Bez tego okręt daleko od początku fizyki (Mars, Jowisz: miliony j.) miał strugi drgające o ~0,06–0,25 j.
    this.pocz = [0, 0, 0];
  }
  /** Początek klatki: kierunek kamery (świat) i początek pul (układ fizyki — zwykle rama gracza). */
  poczatek(kamFwd, ox = 0, oy = 0, oz = 0) {
    this.uKamera.value.set(kamFwd[0], kamFwd[1], kamFwd[2]);
    const P = this.pocz;
    if (P[0] !== ox || P[1] !== oy || P[2] !== oz) {
      P[0] = ox; P[1] = oy; P[2] = oz;
      this.siatka.position.set(ox, oy, oz); this.tuleje.position.set(ox, oy, oz);
      this.siatka.updateMatrixWorld(); this.tuleje.updateMatrixWorld();
    }
    this.stat.maxWsp = 0;
    this.n = 0; this.nT = 0;
    this.stat.dysze = 0; this.stat.strugi = 0; this.stat.zgaszone = 0;
  }
  /**
   * Dysze okrętu w tej klatce: rama — rama obrazu (pos, R: rama M → świat, interpolowana).
   * Pozycja dyszy = poza płyty pod nią (rama M) → rama obrazu. Płyta oderwana — dysza gaśnie (bez strugi i tulei).
   */
  dodaj(dysze, rama) {
    const ok = dysze.okret, stan = ok.stan, P = stan.poza, R = rama.R, pal = SIDE_JET_PALETTES[PALETA_DYSZ];
    for (const n of dysze.lista) {
      this.stat.dysze++;
      if (n.plyta >= 0 && stan.stan[n.plyta] !== 0) { this.stat.zgaszone++; continue; }
      const b = n.plyta * POZA_FLOAT;
      // rama P0 → rama M (poza płyty: wiersze R | t) → świat
      const px = n.p[0], py = n.p[1], pz = n.p[2], dx0 = n.d[0], dy0 = n.d[1], dz0 = n.d[2];
      const mx = P[b] * px + P[b + 1] * py + P[b + 2] * pz + P[b + 3];
      const my = P[b + 4] * px + P[b + 5] * py + P[b + 6] * pz + P[b + 7];
      const mz = P[b + 8] * px + P[b + 9] * py + P[b + 10] * pz + P[b + 11];
      const ex = P[b] * dx0 + P[b + 1] * dy0 + P[b + 2] * dz0, ey = P[b + 4] * dx0 + P[b + 5] * dy0 + P[b + 6] * dz0, ez = P[b + 8] * dx0 + P[b + 9] * dy0 + P[b + 10] * dz0;
      // względem początku pul (`pocz`) — małe liczby w buforze float32
      const pz0 = this.pocz;
      _p[0] = rama.pos[0] - pz0[0] + R[0] * mx + R[1] * my + R[2] * mz;
      _p[1] = rama.pos[1] - pz0[1] + R[3] * mx + R[4] * my + R[5] * mz;
      _p[2] = rama.pos[2] - pz0[2] + R[6] * mx + R[7] * my + R[8] * mz;
      { const a = Math.max(Math.abs(_p[0]), Math.abs(_p[1]), Math.abs(_p[2])); if (a > this.stat.maxWsp) this.stat.maxWsp = a; }
      _d[0] = R[0] * ex + R[1] * ey + R[2] * ez; _d[1] = R[3] * ex + R[4] * ey + R[5] * ez; _d[2] = R[6] * ex + R[7] * ey + R[8] * ez;
      const dl = Math.sqrt(_d[0] * _d[0] + _d[1] * _d[1] + _d[2] * _d[2]) || 1; _d[0] /= dl; _d[1] /= dl; _d[2] /= dl;
      const r = n.r;
      // tuleja: walec wzdłuż osi dyszy, wylot w punkcie dyszy
      if (this.nT < this.maks) {
        _q.setFromUnitVectors(_y, _v.set(_d[0], _d[1], _d[2]));
        _s.set(r * 1.25, r * 0.9, r * 1.25);
        _m4.compose(_v.set(_p[0] - _d[0] * r * 0.4, _p[1] - _d[1] * r * 0.4, _p[2] - _d[2] * r * 0.4), _q, _s);
        this.tuleje.setMatrixAt(this.nT++, _m4);
      }
      // rekord strugi jak `SideJets3D.push` (stan zaworu z kroku fizyki — `DyszeOkretu.steruj`)
      const st = n.stan, pilot = T.pilotBase;
      if (!(st.power > 0.003 || st.ignite > 0.01) || this.n >= this.maks) continue;
      const o = (this.n++) * STRIDE, d = this.dane;
      d[o] = _p[0]; d[o + 1] = _p[1]; d[o + 2] = _p[2]; d[o + 3] = r * (T.len0 + T.len1 * st.power + T.lenIgn * st.ignite);
      d[o + 4] = _d[0]; d[o + 5] = _d[1]; d[o + 6] = r * (T.w0 + T.w1 * st.power + T.wIgn * st.ignite); d[o + 7] = r;
      d[o + 8] = st.power; d[o + 9] = st.ignite; d[o + 10] = st.seed; d[o + 11] = st.time;
      d[o + 12] = pal.core[0]; d[o + 13] = pal.core[1]; d[o + 14] = pal.core[2]; d[o + 15] = T.gain;
      d[o + 16] = pal.body[0]; d[o + 17] = pal.body[1]; d[o + 18] = pal.body[2]; d[o + 19] = pilot;
      d[o + 20] = pal.edge[0]; d[o + 21] = pal.edge[1]; d[o + 22] = pal.edge[2]; d[o + 23] = _d[2];
      this.stat.strugi++;
    }
  }
  /** Koniec klatki: liczby instancji i wysyłka zapisanego zakresu. */
  koniec() {
    this.geo.instanceCount = this.n;
    this.siatka.visible = this.n > 0;
    if (this.n > 0) { this.bufor.clearUpdateRanges(); this.bufor.addUpdateRange(0, this.n * STRIDE); this.bufor.needsUpdate = true; }
    this.tuleje.count = this.nT;
    this.tuleje.visible = this.nT > 0;
    if (this.nT > 0) this.tuleje.instanceMatrix.needsUpdate = true;
  }
  /** Rozgrzewka: jedna instancja strugi i tulei widoczne na czas kompilacji. */
  doRozgrzewki() {
    this.geo.instanceCount = 1;
    const d = this.dane; d.fill(0, 0, STRIDE); d[3] = 10; d[4] = 1; d[6] = 5; d[7] = 3; d[8] = 0.5;
    this.bufor.needsUpdate = true;
    this.tuleje.count = 1; this.tuleje.setMatrixAt(0, new THREE.Matrix4()); this.tuleje.instanceMatrix.needsUpdate = true;
    this.siatka.visible = true; this.tuleje.visible = true;
  }
}
