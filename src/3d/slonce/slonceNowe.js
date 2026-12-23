// ============================================================
// NOWE SŁOŃCE (nowa gra — `Core3D.jedenSwiat`, kamera perspektywy): tarcza (kula) + korona (kwadrat twarzą do oka
// w środku Słońca) na grafach `slonceNowe.tsl.js`, stan dla blasku w poście (`Core3D.slonceNowe`).
//
// Według projektu Worldsmith (© 2026 Ovidiu Ionescu, licencja MIT — nota i pełny tekst licencji: `docs/ZASLUGI.md`;
// `src/render/sky.js`) — grafy przetłumaczone z GLSL w `slonceNowe.tsl.js`.
// Tworzy ją `DirectSun` (`planet3d.assets.js`) tylko przy fladze jednego świata; wariant „dawne” / „nowe” z
// `SLONCE_STAN` (przełącznik w grze) — widoczność siatek, bez przebudowy materiałów. Bez flagi nic z tego nie powstaje.
//
// DUŻE LICZBY TYLKO NA CPU: środek Słońca (5–60 mln j.) w `group.position` (three składa modelViewMatrix w double),
// shader widzi kulę jednostkową i kwadrat w promieniach Słońca. Rozmiar kątowy, piksele tarczy i wygląd (`wygladSlonca`)
// liczone co klatkę z kamery perspektywy Core3D (gra ustawia ją przed `updatePlanets3D` — `start.js`).
// ============================================================
import * as THREE from 'three/webgpu';
import { Core3D } from '../core3d.js';
import { KORONA_H, SLONCE_U, materialKoronySlonca, materialTarczySlonca, materialTlaZaSloncem } from './slonceNowe.tsl.js';
import { BARWY_SLONCA, SLONCE_STAN, SMUGI_TUNE, wygladSlonca } from './slonceWybory.js';
import { SLONCE_OD_OKA } from './zaSloncem.tsl.js';

const LUM = [0.2126, 0.7152, 0.0722];
const _m = new THREE.Matrix4();
const _oko = new THREE.Vector3();
const _srodek = new THREE.Vector3();
const _gora = new THREE.Vector3(0, 0, 1);
const _gora2 = new THREE.Vector3(0, 1, 0);

// Żywe egzemplarze (ponowne initPlanets3D tworzy nowy) — jeden wpis rozgrzewki bierze siatki wszystkich.
const _zywe = new Set();
let _rozgrzewka = false;
/** Okres zegara animacji [s]: szum nie jest okresowy, więc zawinięcie to przeskok granulacji, strug i protuberancji —
 * raz na dobę gry zamiast raz na godzinę; float32 przy 86 400 s · 0,018 (najszybsze tempo × czas) ma krok ~1e−4. */
export const OKRES_CZASU_SLONCA = 86400;

/**
 * Zasięg korony zewnętrznej i aureoli [h — promienie kątowe] do progu widoczności `prog` HDR (lustro grafu korony):
 * zewnętrzna 0,0052 · h^−3,1 · blask (równik × 1,35), aureola `aureola` / (40 · (h · kąt)² + 0,012).
 */
export function zasiegKorony(blask, aureola, kat, prog = 0.002) {
  const hZew = Math.pow(Math.max(1, 0.0052 * 1.35 * blask / prog), 1 / 3.1);
  const a2 = Math.max(0, aureola / prog - 0.012) / 40;
  const hAur = Math.sqrt(a2) / Math.max(1e-6, kat);
  return Math.max(hZew, hAur);
}

export class SlonceNowe {
  /**
   * `warstwa(obiekt)` — ustawia warstwę passa (planet3d: ring-planety, jak dawne Słońce). `dawne` — siatki dawnego Słońca
   * (kula i korona `DirectSun`): przy wariancie „nowe” ukryte od pierwszej klatki, więc rozgrzewa je ten wpis (przełącznik
   * „dawne” nie kompiluje pipeline'u w klatce).
   */
  constructor(warstwa = null, dawne = []) {
    this.group = new THREE.Group();
    this.group.name = 'SlonceNowe';
    const kula = new THREE.SphereGeometry(1, 384, 192);
    kula.rotateX(Math.PI / 2);     // bieguny na ±Z (oś obrotu Słońca — pion sceny), jak dawna kula
    this.tarcza = new THREE.Mesh(kula, materialTarczySlonca());
    this.tarcza.name = 'SlonceNoweTarcza';
    this.korona = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), materialKoronySlonca());
    this.korona.name = 'SlonceNoweKorona';
    this.korona.renderOrder = 5;
    // tło za Słońcem: alfa „pusto” za płaszczyzną środka w zasięgu poświaty smug (materialTlaZaSloncem). W KAŻDYM passie
    // ciał (planety 3, poświaty 5, ring-planety 6 — jedna siatka na trzech warstwach): po nieprzezroczystych ciałach passa,
    // PIERWSZY wśród przezroczystych (`renderOrder` −1000) — pierścień Saturna, atmosfery i poświaty limbu rysują się
    // po nim i zostają zasłoną
    this.tloZa = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), materialTlaZaSloncem());
    this.tloZa.name = 'SlonceNoweTloZa';
    this.tloZa.renderOrder = -1000;
    this.group.add(this.tarcza, this.korona, this.tloZa);
    if (typeof warstwa === 'function') warstwa(this.group);
    Core3D.enablePlanet3D?.(this.tloZa);
    this.tloZa.layers.enable(5);
    this.tloZa.layers.enable(6);
    this.group.visible = false;
    Core3D.scene.add(this.group);
    this.wyglad = { promienRys: 0, energia: 1, jasnosc: 0, barwa: [1, 1, 1], px: 0, duza: 0 };
    // stan dla blasku Core3D (jeden obiekt — bez alokacji na klatkę)
    this.stan = { on: false, x: 0, y: 0, z: 0, kat: 0, katPrawdziwy: 0, rad: [0, 0, 0], barwa: [1, 1, 1], poKrzywej: 0 };
    Core3D.slonceNowe = this.stan;
    this.dawne = dawne.filter(Boolean);
    _zywe.add(this);
    if (!_rozgrzewka && Core3D.warmup) {
      _rozgrzewka = true;
      // kamera perspektywy (gra rysuje ścieżką free3d), warstwa ring-planet — jak atmosfery planet; nowe i dawne Słońce
      // wszystkich żywych egzemplarzy (siatki ukryte kompiluje rozgrzewka z odsłonięciem na czas wywołania)
      const siatki = () => (_zywe.size ? [..._zywe].flatMap((s) => [s.tarcza, s.korona, ...s.dawne]) : null);
      Core3D.warmup.add({ name: 'Słońce nowe i dawne (jeden świat)', objects: siatki, layer: 6, ortho: false, phase: 'loading' });
      for (const warstwaTla of [3, 5, 6]) {
        Core3D.warmup.add({ name: `Słońce nowe: tło za Słońcem (warstwa ${warstwaTla})`, objects: () => (_zywe.size ? [..._zywe].map((s) => s.tloZa) : null), layer: warstwaTla, ortho: false, phase: 'loading' });
      }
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
    SLONCE_OD_OKA.value.w = 0;
    if (!on) { if (this.group.visible) this.group.visible = false; return; }
    const cp = Core3D.cameraPersp;
    if (!cp) return;
    _oko.setFromMatrixPosition(cp.matrixWorld);
    _srodek.set(sx, sy, sz);
    SLONCE_OD_OKA.value.set(sx - _oko.x, sy - _oko.y, sz - _oko.z, 1);
    const d = Math.max(_oko.distanceTo(_srodek), R * 1.0001);
    const kat = Math.asin(Math.min(0.9999, R / d));
    const H = Math.max(1, Core3D.composerTarget?.height || Core3D.height || 900);
    const katPiksela = 2 * Math.tan(cp.fov * Math.PI / 360) / H;
    const w = wygladSlonca(kat, katPiksela, this.wyglad, SLONCE_STAN.barwa);
    const Rr = d * Math.sin(Math.min(w.promienRys, 1.5));          // promień rysowanej kuli (≥ minPx px)
    if (!this.group.visible) this.group.visible = true;
    this.group.position.set(sx, sy, sz);
    this.tarcza.scale.setScalar(Rr);
    this.tarcza.rotation.z = obrot;
    // korona: kwadrat w płaszczyźnie środka prostopadłej do linii oko → środek; pół boku = 1,2 × zasięg tego, co widać
    // (struktura do `zasieg`, korona zewnętrzna i aureola do progu 0,002 HDR), nie dalej niż `KORONA_H` h i 1,3 rad
    const j = w.jasnosc, b = w.barwa;
    const lum = Math.max(1e-4, (b[0] * LUM[0] + b[1] * LUM[1] + b[2] * LUM[2]) * j);
    const blask = Math.max(lum, 5);
    const zasieg = Math.min(9, Math.max(2.4, Math.pow(blask * 5.2, 0.3226)));
    const kk = w.promienRys / 0.0047;
    const aureola = blask * kk * kk * 1.6e-6;
    const hMax = Math.min(KORONA_H, 1.2 * Math.max(zasieg, zasiegKorony(blask, aureola, w.promienRys), 1.5));
    const dR = d / Rr;
    const tMax = Math.min(hMax * w.promienRys, 1.3);
    const rhoMax = dR * Math.tan(tMax);
    _m.lookAt(_oko, _srodek, Math.abs(_oko.z - sz) > 0.999 * d ? _gora2 : _gora);
    this.korona.quaternion.setFromRotationMatrix(_m);
    this.korona.scale.set(Rr * rhoMax, Rr * rhoMax, 1);
    // tło za Słońcem: pół boku = tarcza + zasięg mgiełki smug (pół wysokości kadru) z zapasem
    const tgPol = Math.tan(cp.fov * Math.PI / 360);
    const tTlo = Math.min(1.3, w.promienRys + Math.atan(1.1 * SMUGI_TUNE.mgielkaKoniec * tgPol));
    this.tloZa.quaternion.copy(this.korona.quaternion);
    const sTlo = d * Math.tan(tTlo);
    this.tloZa.scale.set(sTlo, sTlo, 1);
    this.group.updateMatrixWorld(true);
    // uniformy (wzorzec: radiancja = barwa × jasność, korona z luminancji ≥ 5, zasięg struktury z jasności)
    const U = SLONCE_U;
    U.czas.value = (U.czas.value + dt) % OKRES_CZASU_SLONCA;
    U.rad.value.set(b[0] * j, b[1] * j, b[2] * j);
    U.px.value = w.px;
    U.dR.value = dR;
    U.hMax.value = tMax / Math.max(1e-6, w.promienRys);
    U.kat.value = w.promienRys;
    U.rhoMax.value = rhoMax;
    U.blask.value = blask;
    U.zasieg.value = zasieg;
    U.barwa.value.set(b[0] * j / lum, b[1] * j / lum, b[2] * j / lum);
    U.aa.value = katPiksela / Math.max(1e-6, w.promienRys);
    const duza = Math.min(1, Math.max(0, (w.px - 10) / 30));
    U.duza.value = duza * duza * (3 - 2 * duza);
    U.aureola.value = aureola;
    // stan dla blasku (Core3D._updateSunGlare)
    st.on = true;
    st.x = sx; st.y = sy; st.z = sz;
    st.kat = w.promienRys;
    st.katPrawdziwy = kat;
    st.rad[0] = b[0] * j; st.rad[1] = b[1] * j; st.rad[2] = b[2] * j;
    const pk = Math.max(b[0], b[1], b[2], 1e-4);
    st.barwa[0] = b[0] / pk; st.barwa[1] = b[1] / pk; st.barwa[2] = b[2] / pk;
    st.poKrzywej = (BARWY_SLONCA[SLONCE_STAN.barwa] || BARWY_SLONCA.dzisiejsza).poKrzywej;
  }

  dispose() {
    _zywe.delete(this);
    if (this.group.parent) this.group.parent.remove(this.group);
    if (Core3D.slonceNowe === this.stan) Core3D.slonceNowe = null;
    this.tarcza.geometry.dispose();
    this.korona.geometry.dispose();
    this.tloZa.geometry.dispose();
  }
}
