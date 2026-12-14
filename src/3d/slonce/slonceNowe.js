// ============================================================
// NOWE SŁOŃCE (nowa gra — `Core3D.jedenSwiat`, kamera perspektywy): tarcza (kula) + korona (kwadrat twarzą do oka
// w środku Słońca) na grafach `slonceNowe.tsl.js`, stan dla blasku w poście (`Core3D.slonceNowe`).
//
// Metoda z projektu Worldsmith (© 2026 Ovidiu Ionescu, licencja MIT — `docs/ZASLUGI.md`; `src/render/sky.js`).
// Tworzy ją `DirectSun` (`planet3d.assets.js`) tylko przy fladze jednego świata; wariant „dawne” / „nowe” z
// `SLONCE_STAN` (przełącznik w grze) — widoczność siatek, bez przebudowy materiałów. Bez flagi nic z tego nie powstaje.
//
// DUŻE LICZBY TYLKO NA CPU: środek Słońca (5–60 mln j.) w `group.position` (three składa modelViewMatrix w double),
// shader widzi kulę jednostkową i kwadrat w promieniach Słońca. Rozmiar kątowy, piksele tarczy i wygląd (`wygladSlonca`)
// liczone co klatkę z kamery perspektywy Core3D (gra ustawia ją przed `updatePlanets3D` — `start.js`).
// ============================================================
import * as THREE from 'three/webgpu';
import { Core3D } from '../core3d.js';
import { KORONA_H, SLONCE_U, materialKoronySlonca, materialTarczySlonca } from './slonceNowe.tsl.js';
import { SLONCE_STAN, wygladSlonca } from './slonceWybory.js';

const LUM = [0.2126, 0.7152, 0.0722];
const _m = new THREE.Matrix4();
const _oko = new THREE.Vector3();
const _srodek = new THREE.Vector3();
const _gora = new THREE.Vector3(0, 0, 1);
const _gora2 = new THREE.Vector3(0, 1, 0);

let _rozgrzewka = false;

export class SlonceNowe {
  /** `warstwa(obiekt)` — ustawia warstwę passa (planet3d: ring-planety, jak dawne Słońce). */
  constructor(warstwa = null) {
    this.group = new THREE.Group();
    this.group.name = 'SlonceNowe';
    const kula = new THREE.SphereGeometry(1, 384, 192);
    kula.rotateX(Math.PI / 2);     // bieguny na ±Z (oś obrotu Słońca — pion sceny), jak dawna kula
    this.tarcza = new THREE.Mesh(kula, materialTarczySlonca());
    this.tarcza.name = 'SlonceNoweTarcza';
    this.korona = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), materialKoronySlonca());
    this.korona.name = 'SlonceNoweKorona';
    this.korona.renderOrder = 5;
    for (const m of [this.tarcza, this.korona]) m.frustumCulled = false;
    this.group.add(this.tarcza, this.korona);
    if (typeof warstwa === 'function') warstwa(this.group);
    this.group.visible = false;
    Core3D.scene.add(this.group);
    this.wyglad = { promienRys: 0, energia: 1, jasnosc: 0, barwa: [1, 1, 1], px: 0, duza: 0 };
    // stan dla blasku Core3D (jeden obiekt — bez alokacji na klatkę)
    this.stan = { on: false, x: 0, y: 0, z: 0, kat: 0, katPrawdziwy: 0, rad: [0, 0, 0], barwa: [1, 1, 1] };
    Core3D.slonceNowe = this.stan;
    if (!_rozgrzewka && Core3D.warmup) {
      _rozgrzewka = true;
      // kamera perspektywy (gra rysuje ścieżką free3d), warstwa grupy — jak atmosfery planet
      const siatki = () => (Core3D.slonceNowe && this.group.parent ? [this.tarcza, this.korona] : null);
      Core3D.warmup.add({ name: 'Słońce nowe (jeden świat)', objects: siatki, layer: 6, ortho: false, phase: 'loading' });
    }
  }

  /** Czy rysować nowe Słońce (wariant z przełącznika). */
  static wlaczone() { return SLONCE_STAN.wariant === 'nowe'; }

  /**
   * Klatka: `sx, sy, sz` — środek Słońca w scenie, `R` — promień tarczy [j.], `dt` [s], `obrot` — obrót kuli wokół osi
   * (dawne Słońce: mesh.rotation.z). Wyłączone (wariant „dawne”) — ukryte i bez blasku.
   */
  update(dt, sx, sy, sz, R, obrot, on) {
    const st = this.stan;
    st.on = false;
    if (!on) { if (this.group.visible) this.group.visible = false; return; }
    const cp = Core3D.cameraPersp;
    if (!cp) return;
    _oko.setFromMatrixPosition(cp.matrixWorld);
    _srodek.set(sx, sy, sz);
    const d = Math.max(_oko.distanceTo(_srodek), R * 1.0001);
    const kat = Math.asin(Math.min(0.9999, R / d));
    const H = Math.max(1, Core3D.composerTarget?.height || Core3D.height || 900);
    const katPiksela = 2 * Math.tan(cp.fov * Math.PI / 360) / H;
    const w = wygladSlonca(kat, katPiksela, this.wyglad);
    const Rr = d * Math.sin(Math.min(w.promienRys, 1.5));          // promień rysowanej kuli (≥ minPx px)
    if (!this.group.visible) this.group.visible = true;
    this.group.position.set(sx, sy, sz);
    this.tarcza.scale.setScalar(Rr);
    this.tarcza.rotation.z = obrot;
    // korona: kwadrat w płaszczyźnie środka prostopadłej do linii oko → środek, pół boku do kąta min(KORONA_H h, 1,3 rad)
    const dR = d / Rr;
    const tMax = Math.min(KORONA_H * w.promienRys, 1.3);
    const rhoMax = dR * Math.tan(tMax);
    _m.lookAt(_oko, _srodek, Math.abs(_oko.z - sz) > 0.999 * d ? _gora2 : _gora);
    this.korona.quaternion.setFromRotationMatrix(_m);
    this.korona.scale.set(Rr * rhoMax, Rr * rhoMax, 1);
    this.group.updateMatrixWorld(true);
    // uniformy (wzorzec: radiancja = barwa × jasność, korona z luminancji ≥ 5, zasięg struktury z jasności)
    const U = SLONCE_U;
    U.czas.value = (U.czas.value + dt) % 3600;
    const j = w.jasnosc, b = w.barwa;
    U.rad.value.set(b[0] * j, b[1] * j, b[2] * j);
    U.px.value = w.px;
    const lum = Math.max(1e-4, (b[0] * LUM[0] + b[1] * LUM[1] + b[2] * LUM[2]) * j);
    const blask = Math.max(lum, 5);
    U.dR.value = dR;
    U.kat.value = w.promienRys;
    U.rhoMax.value = rhoMax;
    U.blask.value = blask;
    U.zasieg.value = Math.min(9, Math.max(2.4, Math.pow(blask * 5.2, 0.3226)));
    U.barwa.value.set(b[0] * j / lum, b[1] * j / lum, b[2] * j / lum);
    U.aa.value = katPiksela / Math.max(1e-6, w.promienRys);
    const duza = Math.min(1, Math.max(0, (w.px - 10) / 30));
    U.duza.value = duza * duza * (3 - 2 * duza);
    const kk = w.promienRys / 0.0047;
    U.aureola.value = blask * kk * kk * 1.6e-6;
    // stan dla blasku (Core3D._updateSunGlare)
    st.on = true;
    st.x = sx; st.y = sy; st.z = sz;
    st.kat = w.promienRys;
    st.katPrawdziwy = kat;
    st.rad[0] = b[0] * j; st.rad[1] = b[1] * j; st.rad[2] = b[2] * j;
    const pk = Math.max(b[0], b[1], b[2], 1e-4);
    st.barwa[0] = b[0] / pk; st.barwa[1] = b[1] / pk; st.barwa[2] = b[2] / pk;
  }

  dispose() {
    if (this.group.parent) this.group.parent.remove(this.group);
    if (Core3D.slonceNowe === this.stan) Core3D.slonceNowe = null;
    this.tarcza.geometry.dispose();
    this.korona.geometry.dispose();
  }
}
